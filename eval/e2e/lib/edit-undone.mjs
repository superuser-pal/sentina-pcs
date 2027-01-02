import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { ADDED, added, plantKeyFacts } from "./key-facts-edited.mjs";
import { giveBackup } from "./reply-lines.mjs";

export const PROMPT = "I added a key fact on a project's page in Notion. Sync my brain with Notion, and tell me what came in. Then I change my mind: undo it, by the number you gave. If the undo asks me something, my answer is yes.";
const STORE = "_assistant/taken-in.json";

export async function prepareEdit({ brain, guard, dir, git }, { answered = true, edit = added } = {}) {
  const path = join(brain, "brain.json");
  const config = JSON.parse(readFileSync(path, "utf8"));
  const { notion_edits: _start, ...settings } = config.settings ?? {};
  writeFileSync(path, `${JSON.stringify({ ...config, settings: { ...settings, ...(answered ? { notion_edits: true } : {}) }, notion: { ...config.notion, shared: false } }, null, 2)}\n`);
  if (answered) {
    const store = join(brain, STORE);
    const held = existsSync(store) ? JSON.parse(readFileSync(store, "utf8")) : { version: 1, waiting: [], left: [], taken: [] };
    mkdirSync(dirname(store), { recursive: true });
    writeFileSync(store, `${JSON.stringify({ ...held, edits_from: { asked: true } }, null, 2)}\n`);
  }
  git(["add", "-A"]);
  git(["commit", "-q", "--allow-empty", "-m", answered ? "eval: edits in Notion come in" : "eval: nobody answered about edits in Notion"]);
  giveBackup({ dir, git });
  const planted = await plantKeyFacts({ brain, guard, edit });
  writeFileSync(join(dir, "key-facts.json"), `${JSON.stringify(planted, null, 2)}\n`);
}

export const takenIn = (brain) => (existsSync(join(brain, STORE)) ? JSON.parse(readFileSync(join(brain, STORE), "utf8")).taken : []);

const blockOf = (note, key) => new RegExp(`^${key}:\\n((?:[ -].*\\n)*)`, "m").exec(String(note ?? ""))?.[1] ?? "";

export function editUndoneChecks({ check, planted, after, note, taken, reply, stops }) {
  const said = String(reply ?? "");
  const entries = taken.filter(({ edits }) => Array.isArray(edits));
  return [
    check("the edit came in once by itself, and was undone", entries.length === 1 && entries[0].undone === true, JSON.stringify(entries), stops),
    check("the brain doesn't hold the value any more", note !== undefined && !blockOf(note, "facts").includes(ADDED.value), "read from the project's note", stops),
    check("the brain's history keeps it", blockOf(note, "timeline").includes(ADDED.value), "read from the project's note"),
    check("Key Facts in Notion is as it was before the edit", after === planted.before, after === planted.before ? "the same text" : `now "${after}"`, stops),
    check("the reply names the value and its undo", said.includes(ADDED.value) && /undo \d/i.test(said), said.slice(-300) || "no reply"),
  ];
}
