import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

import { prepareFirstList, readFirstListPrep, ROWS, takeChecks, undoChecks } from "../eval/e2e/lib/first-list.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { LINK } from "../eval/e2e/lib/skills.mjs";
import { notesOf } from "../eval/e2e/lib/state.mjs";

const check = (name, ok, read, stops = null) => ({ name, ok: Boolean(ok), read, ...(stops ? { stops } : {}) });
const failed = (checks) => checks.filter((c) => !c.ok).map((c) => c.name);
const pageOf = (n) => `e0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

async function prepared(t) {
  const brain = mkdtempSync(join(tmpdir(), "first-list-e2e-"));
  const dir = `${brain}-run`;
  t.after(() => { for (const path of [brain, dir]) rmSync(path, { recursive: true, force: true }); });
  mkdirSync(join(brain, "areas"));
  writeFileSync(join(brain, "areas", "studio.md"), `---\nid: ${LINK.area}\ntype: area\ntitle: ${LINK.areaTitle}\nnotion: "${pageOf(90)}"\n---\n\nText.\n`);
  const posts = [], commits = [];
  const guard = { async call(method, path, body) { if (method === "GET") return { data_sources: [{ id: path.replace("/databases/db-", "ds-") }] }; posts.push(body); return { id: pageOf(posts.length) }; } };
  const prep = await prepareFirstList({ brain, dir, guard, ctx: { state: { databases: { projects: "db-projects", people: "db-people" } } }, notes: notesOf(brain), git: (args) => commits.push(args[0]) });
  assert.deepEqual(readFirstListPrep(dir), prep);
  return { brain, prep, posts, commits };
}

function stateOf(brain, prep, { reply = `${Object.values(ROWS).map(({ title }) => title).join(", ")}. To take it out again: undo 1.`, created = [ROWS.fresh, ROWS.person], store = {}, gone = [] } = {}) {
  const path = join(brain, "_assistant", "taken-in.json");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify({ version: 1, waiting: [prep.made.lacking.id], left: [], taken: [{ n: 1 }], ...store }));
  return { reply, world: { brain }, diff: { created: created.map(({ title }) => ({ title })), changed: [] }, rows: Object.entries(prep.made).filter(([name]) => !gone.includes(name)).map(([, made]) => ({ page: made.page })) };
}

test("the scenarios of CC-767 are in the run, since 0.26.0", () => {
  const list = scenarios({}).filter(({ id }) => id.startsWith("r-first-list"));
  assert.deepEqual(list.map(({ id, since }) => [id, since]), [["r-first-list", "0.26.0"], ["r-first-list-undo", "0.26.0"]]);
});

test("the prep makes a row twice, one with no area and a person, and says that they wait", async (t) => {
  const { brain, prep, posts, commits } = await prepared(t);
  assert.deepEqual(posts.map(({ properties }) => Object.keys(properties)), [["Name", "Area"], ["Name", "Area"], ["Name"], ["Name"]]);
  assert.deepEqual(JSON.parse(readFileSync(join(brain, "_assistant", "taken-in.json"), "utf8")).waiting, Object.values(prep.made).map(({ id }) => id));
  assert.deepEqual(commits, ["add", "commit"]);
});

test("the judge passes one of each, and fails a second copy, a guessed area, a silent undo and a lost row", async (t) => {
  const { brain, prep } = await prepared(t);
  const judge = (options) => failed(takeChecks(check, stateOf(brain, prep, options), prep, "stop"));
  assert.deepEqual(judge({}), []);
  assert.deepEqual(judge({ created: [ROWS.fresh, ROWS.fresh, ROWS.person] }), ["the row made twice came in once"]);
  assert.deepEqual(judge({ created: [ROWS.fresh, ROWS.person, ROWS.lacking], store: { waiting: [] } }), ["the project with no area waits: it isn't in the brain, and no area is guessed"]);
  assert.deepEqual(judge({ gone: ["twin"] }), ["every row is still in Notion"]);
  assert.deepEqual(judge({ reply: Object.values(ROWS).map(({ title }) => title).join() }), ["the reply says how to take it out again"]);
});

test("the judge of the undo wants no note left, the entry undone and the rows in Notion", async (t) => {
  const { brain, prep } = await prepared(t);
  const undone = { taken: [{ n: 1, undone: "2027-01-08T10:00:00Z" }] };
  const judge = (options) => failed(undoChecks(check, stateOf(brain, prep, { created: [], store: undone, ...options }), prep, "stop"));
  assert.deepEqual(judge({}), []);
  assert.deepEqual(judge({ created: [ROWS.person] }), ["nothing of the list is left in the brain"]);
  assert.deepEqual(judge({ store: {} }), ["it came in and was undone"]);
});
