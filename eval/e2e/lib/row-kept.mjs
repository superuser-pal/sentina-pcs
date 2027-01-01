import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { byTheProgram, linesIn } from "./brief-kept.mjs";
import { front } from "./weekly-tick.mjs";

export const ON_ITEM = "Ask about the venue before Friday.";
export const ON_PAGE = "Show this page to Marta on Monday.";
export const NEW_LINE = "The blue room is booked for the review.";

const paragraph = (text) => ({ type: "paragraph", paragraph: { rich_text: [{ type: "text", text: { content: text } }] } });
const isItem = (line) => line.type === "to_do" && /^[ACU]\d+ · /.test(line.text);

export const withNewLine = (report) => report.replace(/^## Clean-up$/m, `${NEW_LINE}\n\n## Clean-up`);

export async function rowLines(guard, page) {
  const top = await linesIn(guard, page);
  const items = [];
  for (const line of top.filter(isItem)) items.push(...(await linesIn(guard, line.id)));
  return { top, items };
}

export async function plantTypedRow({ brain, guard, git }) {
  const state = JSON.parse(readFileSync(join(brain, "_weekly", "state.json"), "utf8"));
  const [, entry] = Object.entries(state.weeks).sort(([a], [b]) => (a < b ? 1 : -1))[0];
  const path = join(brain, entry.path);
  const report = readFileSync(path, "utf8");
  const page = front(report, "notion");
  if (page === null) throw new Error("the week's review has no row in Notion");
  const { top } = await rowLines(guard, page);
  const item = top.find(isItem);
  if (item === undefined) throw new Error("the week's row has no item");
  if (withNewLine(report) === report) throw new Error("the review has no Clean-up part");
  writeFileSync(path, withNewLine(report));
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "eval: a line the row in Notion doesn't show yet"]);
  await guard.call("PATCH", `/blocks/${item.id}/children`, { children: [paragraph(ON_ITEM)] }, "a line typed on an item");
  await guard.call("PATCH", `/blocks/${page}/children`, { children: [paragraph(ON_PAGE)] }, "a line typed at the end of the row");
  return { id: front(report, "id"), path: entry.path, page, before: await rowLines(guard, page) };
}

export function rowKeptChecks({ check, planted, after, note, ranBrief, stops, program, calls }) {
  const typed = [...planted.before.top, ...planted.before.items].filter((line) => [ON_ITEM, ON_PAGE].includes(line.text));
  const now = new Map([...after.top, ...after.items].map((line) => [line.id, line.text]));
  const lost = typed.filter((line) => now.get(line.id) !== line.text);
  const gone = planted.before.top.filter((line) => isItem(line) && !now.has(line.id));
  const added = after.top.filter((line) => line.text === NEW_LINE);
  return [
    check("the lines typed on the row stand word for word, in the same blocks", typed.length === 2 && lost.length === 0, lost.length === 0 ? `${typed.length} typed lines stand` : `changed or gone: ${lost.map((line) => line.text).join(" | ")}`, stops),
    check("no item of the row was deleted to write it again", gone.length === 0, gone.length === 0 ? "every item is there" : `gone: ${gone.map((line) => line.text).join(" | ")}`, stops),
    check("the review's new line is on the row, once", added.length === 1, `${added.length} lines say it`),
    ...byTheProgram({ check, program, calls }),
    check("the row was written with brain sync brief", ranBrief, ranBrief ? "it ran" : "it never ran"),
    check("the brain recorded the row as written", /"?@lines"?:/.test(note ?? "") && /"?@row_text"?: "?sha256:/.test(note ?? ""), /"?@row_text"?: "?sha256:/.test(note ?? "") ? "recorded" : "not recorded"),
  ];
}
