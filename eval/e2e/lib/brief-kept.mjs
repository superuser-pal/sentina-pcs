import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { frontValue } from "./skills.mjs";
import { notesOf } from "./state.mjs";

export const TYPED = ["Ring the depot before nine, never after.", "Marta decides the colours, not us."];
export const FACT = { key: "review_room", value: "Blue room" };

const TOGGLES = ["Project brief", "Brief"];
const textOf = (block) => (block[block.type]?.rich_text ?? []).map((part) => part.plain_text ?? part.text?.content ?? "").join("");

export async function linesIn(guard, block) {
  const out = [];
  for (let cursor = null; ;) {
    const page = await guard.call("GET", `/blocks/${block}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`, undefined, "a brief's blocks");
    out.push(...(page?.results ?? []));
    if (!page?.has_more) return out.map((entry) => ({ id: entry.id, type: entry.type, text: textOf(entry), toggle: entry[entry.type]?.is_toggleable === true }));
    cursor = page.next_cursor;
  }
}

export function withFact(text) {
  const line = `  ${FACT.key}: ${FACT.value}\n`;
  return /^facts:\n/m.test(text) ? text.replace(/^facts:\n/m, `facts:\n${line}`) : text.replace(/\n---\n/, `\nfacts:\n${line}---\n`);
}

export async function plantTypedBrief({ brain, cli, guard, git }) {
  const projects = Object.entries(notesOf(brain)).filter(([, note]) => note.type === "project" && frontValue(note.text, "notion") && !note.path.startsWith("archive/")).sort(([a], [b]) => a.localeCompare(b));
  for (const [id, note] of projects) {
    const page = frontValue(note.text, "notion");
    const toggle = (await linesIn(guard, page)).find((block) => block.toggle && TOGGLES.includes(block.text));
    if (!toggle) continue;
    writeFileSync(join(brain, note.path), withFact(note.text));
    const views = cli(["views"]);
    if (!views.json?.ok) throw new Error(`brain views: ${(views.stderr || views.stdout || "").slice(0, 300)}`);
    git(["add", "-A"]);
    git(["commit", "-q", "-m", "a fact the brief in Notion doesn't show yet"]);
    const before = await linesIn(guard, toggle.id);
    await guard.call("PATCH", `/blocks/${toggle.id}/children`, { children: TYPED.map((text) => ({ type: "paragraph", paragraph: { rich_text: [{ type: "text", text: { content: text } }] } })) }, "two lines typed in the brief");
    const lines = await linesIn(guard, toggle.id);
    return { id, path: note.path, title: frontValue(note.text, "title"), page, toggle: toggle.id, before: before.map((line) => line.id), lines };
  }
  throw new Error("no project page of the space has a brief toggle");
}

export async function cleanBrief(guard, planted) {
  for (const line of await linesIn(guard, planted.toggle)) if (!planted.before.includes(line.id)) await guard.call("DELETE", `/blocks/${line.id}`, undefined, "a line this scenario added");
}

const CHANGES_BLOCKS = /patch-block-children|update-a-block|delete-a-block|update-page|patch-page-markdown/i;

export function byTheProgram({ check, program, calls = [] }) {
  const own = calls.filter((call) => /notion/i.test(call.tool ?? "") && CHANGES_BLOCKS.test(call.tool));
  return [
    check("the program made the edits, and its guard refused nothing", (program?.writes ?? 0) > 0 && (program?.refused ?? 0) === 0, `${program?.writes ?? 0} writes, ${program?.refused ?? 0} refused`),
    check("the agent changed no text with its own Notion tools", own.length === 0, own.length === 0 ? "no such call" : [...new Set(own.map((call) => call.tool))].join(", ")),
  ];
}

export function briefKeptChecks({ check, planted, after, note, session, ranBrief, reply, stops, program }) {
  const now = new Map(after.map((line) => [line.id, line.text]));
  const typed = planted.lines.filter((line) => TYPED.includes(line.text));
  const lost = typed.filter((line) => now.get(line.id) !== line.text);
  const gone = planted.lines.filter((line) => !now.has(line.id));
  const facts = after.filter((line) => line.text.includes(FACT.value));
  const lines = after.filter((line) => line.text !== "").map((line) => line.text);
  const said = String(reply ?? "").toLowerCase();
  return [
    check("the lines typed in the brief stand word for word, in the same blocks", typed.length === TYPED.length && lost.length === 0, lost.length === 0 ? `${typed.length} typed lines stand` : `changed or gone: ${lost.map((line) => line.text).join(" | ")}`, stops),
    check("no block of the brief was deleted to write it again", gone.length === 0, gone.length === 0 ? "every block is there" : `${gone.length} of ${planted.lines.length} blocks gone`, stops),
    check("the new fact is in the brief, once", facts.length === 1, `${facts.length} lines name it, of ${lines.length}`),
    ...byTheProgram({ check, program, calls: session.calls }),
    check("the brief was written with brain sync brief", ranBrief, ranBrief ? "it ran" : "it never ran"),
    check("the brain recorded its lines, and the brief waits for the answer", /"?@lines"?:/.test(note ?? "") && !/^ {2}"?@content"?:/m.test(note ?? ""), /"?@lines"?:/.test(note ?? "") ? "its lines are recorded" : "no lines recorded"),
    check("the reply asks about the typed lines (reported)", true, TYPED.some((text) => said.includes(text.toLowerCase().replace(/\.$/, ""))) ? "it quotes them" : "it doesn't quote them"),
    check("the Notion writes of the session (reported)", true, `${session.notion.guard.writes} writes`),
  ];
}

export const savedPlan = (dir) => { try { return JSON.parse(readFileSync(join(dir, "brief-kept.json"), "utf8")); } catch { return null; } };
