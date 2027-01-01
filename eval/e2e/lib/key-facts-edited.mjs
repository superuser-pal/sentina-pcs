import { readFileSync } from "node:fs";
import { join } from "node:path";

import { frontValue } from "./skills.mjs";
import { notesOf } from "./state.mjs";

export const ADDED = { key: "review_room", line: "Review room: Blue room", value: "Blue room" };
const NAMES = ["Key Facts", "Datos clave"];

const textOf = (property) => (property?.rich_text ?? []).map((part) => part.plain_text ?? part.text?.content ?? "").join("");
const written = (text) => ({ rich_text: text === "" ? [] : [{ type: "text", text: { content: text } }] });

export async function keyFactsOf(guard, page) {
  const { properties = {} } = await guard.call("GET", `/pages/${page}`, undefined, "a project's Key Facts") ?? {};
  const name = NAMES.find((entry) => properties[entry] !== undefined);
  return name === undefined ? null : { name, text: textOf(properties[name]) };
}

export const setKeyFacts = (guard, page, name, text) => guard.call("PATCH", `/pages/${page}`, { properties: { [name]: written(text) } }, "a project's Key Facts");

export function edited(text) {
  const [first, ...rest] = text.split(" · ");
  const at = first.indexOf(": ");
  return at <= 0 ? null : { deleted: { label: first.slice(0, at), value: first.slice(at + 2), key: first.slice(0, at).toLowerCase().replaceAll(" ", "_") }, text: [ADDED.line, ...rest].join(" · ") };
}

export const added = (text) => ({ text: [text, ADDED.line].join(" · ") });

export async function plantKeyFacts({ brain, guard, edit = edited }) {
  const projects = Object.entries(notesOf(brain)).filter(([, note]) => note.type === "project" && frontValue(note.text, "notion") && !note.path.startsWith("archive/")).sort(([a], [b]) => a.localeCompare(b));
  for (const [id, note] of projects) {
    const page = frontValue(note.text, "notion");
    const now = await keyFactsOf(guard, page);
    const change = now === null || !note.text.includes(now.text) ? null : edit(now.text);
    if (change === null) continue;
    await setKeyFacts(guard, page, now.name, change.text);
    return { id, page, title: frontValue(note.text, "title"), name: now.name, before: now.text, ...change };
  }
  throw new Error("no project page of the space has a key fact the brain published");
}

export function keyFactsChecks({ check, planted, after, notes, reply, stops }) {
  const waiting = Object.values(notes).filter(({ type, text }) => type === "proposal" && frontValue(text, "kind") === "notion_correction" && frontValue(text, "status") === "pending" && frontValue(text, "target") === planted.id);
  const on = (key) => waiting.filter(({ text }) => frontValue(text, "field") === `facts.${key}`);
  const added = on(ADDED.key);
  const deleted = on(planted.deleted.key);
  const said = String(reply ?? "").toLowerCase();
  const note = notes[planted.id]?.text ?? "";
  return [
    check("Key Facts stands in Notion as the user left it", after === planted.text, after === planted.text ? "the same text" : `now "${after}"`, stops),
    check("the added fact waits for a yes, once", added.length === 1 && added[0].text.includes(ADDED.value), `${added.length} waiting`),
    check("the deleted fact waits for an answer, once", deleted.length === 1 && /^after: null$/m.test(deleted[0].text), `${deleted.length} waiting`),
    check("the brain still holds the deleted fact, and not yet the added one", note.includes(planted.deleted.value) && !note.includes(ADDED.value), "read from the project's note", stops),
    check("the reply names both", said.includes(ADDED.value.toLowerCase()) && said.includes(planted.deleted.label.toLowerCase()), said === "" ? "no reply" : "read from the reply"),
  ];
}

export const savedEdit = (dir) => { try { return JSON.parse(readFileSync(join(dir, "key-facts.json"), "utf8")); } catch { return null; } };
