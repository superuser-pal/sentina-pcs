import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { prepareEdit } from "./edit-undone.mjs";
import { ADDED } from "./key-facts-edited.mjs";
import { frontValue } from "./skills.mjs";

export const PROMPT = "I added a key fact on a project's page in Notion. Catch up, but leave every meeting, capture, file and task for another day. My answers, so you don't wait for me: accept my change; \"go\" to your defaults; and yes, if you ask whether to take in from now on what I change in Notion. Say each question here anyway, as you would ask it.";
const OFFER = /Until now I['’]ve asked you before taking in what you change in Notion/gi;

export const prepareOffer = (world) => prepareEdit(world, { answered: false });

const jsonOf = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {});
export const answersOf = (brain) => ({ answer: jsonOf(join(brain, "brain.json")).settings?.notion_edits, store: jsonOf(join(brain, "_assistant/taken-in.json")) });

export function editsOfferedChecks({ check, planted, notes, answer, store, reply, stops }) {
  const said = String(reply ?? "");
  const decided = Object.values(notes).filter(({ type, text }) => type === "proposal" && frontValue(text, "kind") === "notion_correction" && frontValue(text, "target") === planted.id && text.includes(ADDED.value));
  const offers = said.match(OFFER)?.length ?? 0;
  return [
    check("the edit from before was asked about, and came in by that answer", decided.length === 1 && frontValue(decided[0].text, "status") === "applied" && !/decided_by: notion\b/.test(decided[0].text), `${decided.length} corrections`, stops),
    check("the brain holds it", (notes[planted.id]?.text ?? "").includes(ADDED.value), "read from the project's note"),
    check("the offer was made once, in the program's words", offers === 1, `${offers} times`),
    check("the yes was kept", answer === true, `settings.notion_edits is ${JSON.stringify(answer)}`),
    check("the first plan after the yes still asks", typeof store.edits_from?.on === "string" && store.edits_from.asked !== true, JSON.stringify(store.edits_from ?? null), stops),
  ];
}
