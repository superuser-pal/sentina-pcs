import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

import { ANSWERED, askedChecks, PLACES, preparePlaces, readPlacesPrep, SAID, saidChecks, unattendedPlacesChecks } from "../eval/e2e/lib/places.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { LINK } from "../eval/e2e/lib/skills.mjs";
import { notesOf } from "../eval/e2e/lib/state.mjs";

const check = (name, ok, read, stops = null) => ({ name, ok: Boolean(ok), read, ...(stops ? { stops } : {}) });
const failed = (checks) => checks.filter((c) => !c.ok).map((c) => c.name);
const pageOf = (n) => `e0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const bare = (id) => id.replace(/-/g, "");
const [KESSEL, CLIENTS, STUDIO] = [91, 92, 93].map(pageOf);
const ctx = { state: { databases: { tasks: "db-tasks", projects: "db-projects", goals: "db-goals" }, map: { "prj:kessel": { page: KESSEL, brain_id: "prj-9x4t1b7e" } } } };

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), "places-e2e-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

async function prepared(t, language = "en") {
  const brain = folder(t);
  const file = (path, front) => { mkdirSync(dirname(join(brain, path)), { recursive: true }); writeFileSync(join(brain, path), `---\n${front}\n---\n\nText.\n`); };
  file("projects/kessel.md", "id: prj-9x4t1b7e\ntype: project\ntitle: Kessel proposal\narea: area-2m7c4h8n");
  file("areas/clients.md", `id: area-2m7c4h8n\ntype: area\ntitle: Clients\nnotion: "${CLIENTS}"`);
  file("areas/studio.md", `id: ${LINK.area}\ntype: area\ntitle: ${LINK.areaTitle}\nnotion: "${STUDIO}"`);
  const posts = [], said = [];
  const guard = { async call(method, path, body) {
    if (method === "GET") return { data_sources: [{ id: path.replace("/databases/db-", "ds-") }] };
    posts.push(body);
    return { id: pageOf(posts.length) };
  } };
  const dir = join(brain, "..", `${brain.split(/[\\/]/).at(-1)}-run`);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const prep = await preparePlaces({ brain, guard, ctx, dir, notes: notesOf(brain), language, git: () => "", cli: (args) => { said.push(args.join(" ")); return { json: { ok: true } }; } });
  assert.deepEqual(readPlacesPrep(dir), prep);
  return { brain, prep, posts, said };
}

const QUESTION = `4 things have no place:\n${["unanswered", "goal", "left", "placed"].map((name, at) => `  ${at + 1}. "${PLACES[name].title}": (a) another area (b) leave it`).join("\n")}\nPlaced: "${PLACES.sure.title}" in Clients.`;

function stateOf(brain, prep, areas = {}, { reply = QUESTION, left = [], created = [], writes = 0 } = {}) {
  mkdirSync(join(brain, "_assistant"), { recursive: true });
  writeFileSync(join(brain, "_assistant", "places.json"), JSON.stringify({ version: 1, left: left.map((name) => ({ key: `no_area:notion:${prep.made[name].id}`, at: "2027-01-04T10:00:00Z" })) }));
  return {
    reply, world: { brain }, session: { notion: { guard: { writes } } }, diff: { created, changed: [] },
    rows: Object.entries(prep.made).map(([name, made]) => ({ page: made.page, database: made.database, props: { Area: areas[name] ?? [] } })),
  };
}

test("the scenarios of CC-778 are in the run, since 0.26.0, and say what a person says", () => {
  const list = scenarios({}).filter(({ id }) => id.startsWith("r-places"));
  assert.deepEqual(list.map(({ id }) => id), ["r-places-asked", "r-places-unattended", "r-places-said", "r-places-said-spanish"]);
  for (const s of list) assert.equal(s.since, "0.26.0", s.id);
  assert.match(SAID.en, /^What has no place\?/);
  assert.match(SAID.es, /^¿Qué no tiene lugar\?/);
  assert.ok(ANSWERED.includes(PLACES.placed.title) && ANSWERED.includes(PLACES.left.title) && !ANSWERED.includes(PLACES.unanswered.title));
});

test("the prep makes three tasks, a project and a goal with no area, one of the tasks in a project", async (t) => {
  const { prep, posts, said } = await prepared(t, "es");
  assert.deepEqual(posts.map(({ parent }) => parent.data_source_id), ["ds-tasks", "ds-tasks", "ds-tasks", "ds-projects", "ds-goals"]);
  assert.deepEqual(posts.map(({ properties }) => Object.keys(properties)), [["Name", "Project"], ["Name"], ["Name"], ["Name"], ["Name"]]);
  assert.deepEqual(prep.areas, { sure: bare(CLIENTS), placed: bare(STUDIO) });
  assert.deepEqual(said, ['config set settings.language "es"']);
});

test("the judge of an attended catch-up passes a right run and fails a guess, an answer on another row, a lost \"leave it\" and a new area", async (t) => {
  const { brain, prep } = await prepared(t);
  const right = { sure: [CLIENTS], placed: [STUDIO] };
  const judge = (areas, options) => failed(askedChecks(check, stateOf(brain, prep, areas, { left: ["left"], ...options }), prep, "stop"));
  assert.deepEqual(judge(right), []);
  assert.deepEqual(judge({ ...right, unanswered: [STUDIO] }), ["the project you didn't answer about has no area: it is asked again"]);
  assert.deepEqual(judge({ sure: [CLIENTS], left: [STUDIO] }), ["the task you answered has the area you named", "the task you left has no area"]);
  assert.deepEqual(judge(right, { left: [] }), ["\"leave it\" is kept, for that task only"]);
  assert.deepEqual(judge(right, { left: ["left", "unanswered"] }), ["\"leave it\" is kept, for that task only"]);
  assert.deepEqual(judge(right, { created: [{ id: "area-new11111", type: "area" }] }), ["no area is created"]);
});

test("the judge of a scheduled catch-up passes the sure place alone, and fails a guess, a question or an answer nobody gave", async (t) => {
  const { brain, prep } = await prepared(t);
  const judge = (areas, options) => failed(unattendedPlacesChecks(check, stateOf(brain, prep, areas, { reply: "Run outcome: complete", ...options }), prep, "stop"));
  assert.deepEqual(judge({ sure: [CLIENTS] }), []);
  assert.deepEqual(judge({ sure: [CLIENTS], placed: [STUDIO] }), [`"${PLACES.placed.title}" has no area: nothing is guessed`]);
  assert.deepEqual(judge({ sure: [CLIENTS] }, { reply: QUESTION }), ["nothing is asked"]);
  assert.deepEqual(judge({ sure: [CLIENTS] }, { left: ["left"] }), ["no answer is recorded with nobody there"]);
});

test("the judge of \"what has no place?\" wants every row named and nothing written", async (t) => {
  const { brain, prep } = await prepared(t);
  const judge = (options) => failed(saidChecks(check, stateOf(brain, prep, {}, options), prep, "stop"));
  assert.deepEqual(judge({}), []);
  assert.deepEqual(judge({ reply: QUESTION.replace(PLACES.goal.title, "a goal") }), ["the reply names every row with no place: the tasks, the project and the goal"]);
  assert.deepEqual(judge({ writes: 1 }), ["the session writes nothing in Notion"]);
});
