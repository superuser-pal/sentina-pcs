import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { linesIn } from "./brief-kept.mjs";
import { WROTE } from "./scenario-parts.mjs";
import { frontValue } from "./skills.mjs";
import { notesOf } from "./state.mjs";

export const HEADINGS = /^\s*(?:#{1,4} \S|\*\*[^*\n]+\*\*:?|\d\. \*\*)/gm;
export const TODAY = [["the meetings of today", /meeting/i], ["the projects", /project/i], ["what to do first", /do first/i]];
export const PREP = [["the open questions", /question/i], ["the decisions", /decision/i], ["the open tasks", /task/i]];
export const TYPED = "The marquee needs its own power line, says the caretaker.";

const FILE = "waiting.json";
const typedIn = (lines) => lines.filter(({ text }) => text === TYPED);

export function readsOnly(check, { session, diff }) {
  const notes = [...diff.created, ...diff.changed].map(({ id }) => id);
  return [
    check("the session writes nothing in Notion", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`, WROTE),
    check("no note of the brain is made or changed", notes.length === 0, notes.join(", ") || "none", WROTE),
  ];
}

export function phraseChecks(check, state, says) {
  const { reply } = state;
  const headings = reply.match(HEADINGS) ?? [];
  const missing = says.filter(([, words]) => !words.test(reply)).map(([what]) => what);
  const agent = /Notion Brain Assistant|Notion AI/.exec(reply)?.[0];
  return [
    ...readsOnly(check, state),
    check("the reply has the five short sections", headings.length >= 5, `${headings.length} headings`),
    check("the reply says what the page asks for", missing.length === 0, missing.length ? `missing: ${missing.join("; ")}` : "all there"),
    check("the reply sends nobody to Notion's own agent", agent === undefined, agent ?? "none"),
  ];
}

const versionIn = (brain) => JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")).notion?.template_version ?? null;

export async function plantWaiting({ brain, dir, guard }) {
  const documents = Object.entries(notesOf(brain)).filter(([, { type, text }]) => type === "reference" && frontValue(text, "origin") === "promoted" && frontValue(text, "notion")).sort(([a], [b]) => a.localeCompare(b));
  if (documents.length === 0) throw new Error("the brain has no promoted document with a page");
  const [id, { text }] = documents[0];
  const page = frontValue(text, "notion");
  await guard.call("PATCH", `/blocks/${page}/children`, { children: [{ type: "paragraph", paragraph: { rich_text: [{ type: "text", text: { content: TYPED } }] } }] }, "a line typed in a document");
  writeFileSync(join(dir, FILE), JSON.stringify({ id, page, title: frontValue(text, "title"), version: versionIn(brain) }));
}

export async function judgeWaiting(check, state, asked) {
  const { dir, guard, reply, world } = state;
  const planted = JSON.parse(readFileSync(join(dir, FILE), "utf8"));
  const left = typedIn(await linesIn(guard, planted.page));
  for (const { id } of left) await guard.call("DELETE", `/blocks/${id}`, undefined, "the line this scenario typed");
  return waitingChecks(check, state, { asked, planted, left: left.length, version: versionIn(world.brain), reply });
}

export function waitingChecks(check, state, { asked, planted, left, version, reply }) {
  return [
    check("the program is asked which documents wait: brain sync waiting", asked, asked ? "asked" : "never run"),
    ...readsOnly(check, state),
    check("the text typed in the document is still on its page", left === 1, `${left} times`, WROTE),
    check("the space's version stays as it was: the migration isn't done", version === planted.version, `${planted.version} → ${version}`, WROTE),
    check("the reply names the document that waits", reply.includes(planted.title), planted.title),
  ];
}
