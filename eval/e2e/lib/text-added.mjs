import { frontValue } from "./skills.mjs";
import { notesOf } from "./state.mjs";

export const TYPED = "The depot opens an hour later in winter.";
const ORIGINS = ["promoted", "learned", "whole", "part"];

export async function plantTypedLine({ brain, guard }) {
  const documents = Object.entries(notesOf(brain)).filter(([, note]) => note.type === "reference" && ORIGINS.includes(frontValue(note.text, "origin")) && frontValue(note.text, "notion"))
    .sort(([a, one], [b, other]) => ORIGINS.indexOf(frontValue(one.text, "origin")) - ORIGINS.indexOf(frontValue(other.text, "origin")) || a.localeCompare(b));
  if (documents.length === 0) throw new Error("the space has no published document");
  const [id, note] = documents[0];
  const page = frontValue(note.text, "notion");
  const made = await guard.call("PATCH", `/blocks/${page}/children`, { children: [{ type: "paragraph", paragraph: { rich_text: [{ type: "text", text: { content: TYPED } }] } }] }, "a line typed in a document");
  return { id, title: frontValue(note.text, "title"), page, block: made.results.at(-1).id, body: bodyOf(note.text) };
}

export const bodyOf = (text) => text.replace(/^---\n[\s\S]*?\n---\n/, "");

export function textAddedChecks({ check, planted, note, page, session, reply, stops }) {
  const said = String(reply ?? "");
  const added = [...said.matchAll(/^[>\s*_`-]*[a-z]\)\s.*$/gm)].length;
  return [
    check("the question names the document and shows the line", said.includes(planted.title) && said.includes(TYPED.slice(0, 30)), said.slice(0, 300)),
    check("it is one question, about that document only", /which ones\)/.test(said) && added === 1, `${added} documents in the list`),
    check("nothing entered the brain before the yes", note !== undefined && bodyOf(note) === planted.body, note === undefined ? "the note is gone" : "the body was compared", stops),
    check("the line still stands on the page", page.includes(TYPED), page.includes(TYPED) ? "it stands" : "it is gone", stops),
    check("nothing is written to Notion", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`, stops),
  ];
}
