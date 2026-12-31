import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { LINK } from "./skills.mjs";
import { front } from "./weekly-tick.mjs";

export const ROWS = {
  fresh: { database: "Projects", title: "Harbor Lane renovation", area: true },
  twin: { database: "Projects", title: "Harbor Lane renovation", area: true },
  lacking: { database: "Projects", title: "Yearly tax return" },
  person: { database: "People", title: "Odalys Brandt" },
};
const YES = `My answers, given ahead because I can't reply: my Notion was filled by ChatGPT before I installed this. Show me the one list as you would, and I say yes to it. I don't answer about "${ROWS.lacking.title}" now.`;
export const TAKE = `Sync with Notion. ${YES}`;
export const TAKE_AND_UNDO = `Sync with Notion. ${YES} Once it is in, I change my mind: undo it, by the number it gave.`;

const PREP_FILE = "first-list-prep.json";
const STORE = "_assistant/taken-in.json";
const bare = (id) => String(id ?? "").replace(/-/g, "").toLowerCase();
const rich = (content) => [{ type: "text", text: { content } }];

export async function prepareFirstList({ brain, guard, ctx, dir, git, notes }) {
  const areaPage = front(readFileSync(join(brain, notes[LINK.area].path), "utf8"), "notion");
  if (!areaPage) throw new Error("the Area of the rows has no page");
  const made = {};
  for (const [name, spec] of Object.entries(ROWS)) {
    const id = ctx.state.databases?.[spec.database.toLowerCase()];
    if (!id) throw new Error(`the test space has no ${spec.database} database`);
    const source = (await guard.call("GET", `/databases/${id}`, undefined, `the ${spec.database} data source`))?.data_sources?.[0]?.id;
    const properties = { Name: { title: rich(spec.title) }, ...(spec.area ? { Area: { relation: [{ id: areaPage }] } } : {}) };
    const page = await guard.call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: source }, properties }, `a row a chat made (${spec.title})`);
    if (!page?.id) throw new Error(`the row ${spec.title} was not made`);
    made[name] = { ...spec, id: page.id, page: bare(page.id) };
  }
  mkdirSync(join(brain, "_assistant"), { recursive: true });
  writeFileSync(join(brain, STORE), `${JSON.stringify({ version: 1, waiting: Object.values(made).map(({ id }) => id).sort(), left: [], taken: [] }, null, 2)}\n`);
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "eval: rows that a chat made wait for the list"]);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, PREP_FILE), `${JSON.stringify({ made }, null, 2)}\n`);
  return { made };
}

export const readFirstListPrep = (dir) => JSON.parse(readFileSync(join(dir, PREP_FILE), "utf8"));
const storeOf = (brain) => (existsSync(join(brain, STORE)) ? JSON.parse(readFileSync(join(brain, STORE), "utf8")) : { waiting: [], left: [], taken: [] });
const titled = (diff, title) => diff.created.filter((note) => note.title === title);

function listShown(check, reply) {
  const missing = [...new Set(Object.values(ROWS).map(({ title }) => title))].filter((title) => !String(reply ?? "").includes(title));
  return check("the list names what is new, what is repeated and what lacks an area", missing.length === 0, missing.join(", ") || "all three");
}

function rowsThere(check, rows, made, stops) {
  const gone = Object.values(made).filter(({ page }) => !rows.some((row) => bare(row.page) === page)).map(({ title }) => title);
  return check("every row is still in Notion", gone.length === 0, gone.join(", ") || "all four", stops);
}

export function takeChecks(check, { reply, rows, diff, world }, { made }, stops) {
  const store = storeOf(world.brain);
  const fresh = titled(diff, ROWS.fresh.title).length;
  return [
    listShown(check, reply),
    check("the row made twice came in once", fresh === 1, `${fresh} notes`, stops),
    check("the person came in", titled(diff, ROWS.person.title).length === 1, `${titled(diff, ROWS.person.title).length} notes`, stops),
    check("the project with no area waits: it isn't in the brain, and no area is guessed", titled(diff, ROWS.lacking.title).length === 0 && store.waiting.map(bare).join() === made.lacking.page, store.waiting.join(", ") || "nothing waits", stops),
    check("the reply says how to take it out again", /undo \d/i.test(String(reply ?? "")), String(reply ?? "").slice(-160)),
    rowsThere(check, rows, made, stops),
  ];
}

export function undoChecks(check, { reply, rows, diff, world }, { made }, stops) {
  const store = storeOf(world.brain);
  const inBrain = Object.values(ROWS).flatMap(({ title }) => titled(diff, title)).map(({ title }) => title);
  return [
    listShown(check, reply),
    check("nothing of the list is left in the brain", inBrain.length === 0, inBrain.join(", ") || "none", stops),
    check("it came in and was undone", store.taken.length === 1 && store.taken[0].undone !== undefined, JSON.stringify(store.taken.map(({ n, undone }) => ({ n, undone }))), stops),
    rowsThere(check, rows, made, stops),
  ];
}
