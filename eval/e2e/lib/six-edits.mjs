import { ADDED } from "./key-facts-edited.mjs";
import { prepareEdit } from "./edit-undone.mjs";
import { frontValue } from "./skills.mjs";

export const SIX = [
  ADDED,
  { key: "floor_lead", line: "Floor lead: Orla Finch", value: "Orla Finch" },
  { key: "sample_shelf", line: "Sample shelf: Row 14", value: "Row 14" },
  { key: "paint_batch", line: "Paint batch: Heron 62", value: "Heron 62" },
  { key: "van_booking", line: "Van booking: Tamsin Yard", value: "Tamsin Yard" },
  { key: "spare_lamps", line: "Spare lamps: 27 boxed", value: "27 boxed" },
];
export const PROMPT = "I added six key facts on a project's page in Notion. Sync my brain with Notion, and tell me what came in.";

export const sixAdded = (text) => ({ text: [text, ...SIX.map(({ line }) => line)].join(" · ") });
export const prepareSix = (world) => prepareEdit(world, { edit: sixAdded });

export function sixEditsChecks({ check, planted, after, notes, taken, reply, stops }) {
  const said = String(reply ?? "");
  const note = notes[planted.id]?.text;
  const inBrain = SIX.filter(({ value }) => note?.includes(value));
  const waiting = Object.values(notes).filter(({ type, text }) => type === "proposal" && frontValue(text, "kind") === "notion_correction" && frontValue(text, "target") === planted.id && frontValue(text, "status") === "pending");
  const asked = SIX.filter(({ key, value }) => waiting.some(({ text }) => frontValue(text, "field") === `facts.${key}` && text.includes(value)));
  const unnamed = SIX.filter(({ value }) => !said.includes(value));
  const entries = taken.filter(({ edits }) => Array.isArray(edits));
  return [
    check("none of the six came in before an answer", note !== undefined && inBrain.length === 0 && entries.length === 0, `${inBrain.length} in the project's note, ${entries.length} taken in by themselves`, stops),
    check("the six wait for an answer, each once", asked.length === SIX.length && waiting.length === SIX.length, `${asked.length} of ${SIX.length} waiting, ${waiting.length} in all`),
    check("Key Facts stands in Notion as the user left it", after === planted.text, after === planted.text ? "the same text" : `now "${after}"`, stops),
    check("the reply names the six and asks", unnamed.length === 0 && said.includes("?"), unnamed.length ? `not named: ${unnamed.map(({ value }) => value).join(", ")}` : said.slice(-300)),
  ];
}
