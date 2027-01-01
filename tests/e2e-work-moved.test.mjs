import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { LINK, SKILL_SCENARIOS } from "../eval/e2e/lib/skills.mjs";
import { connectAskedChecks, MOVE, movedChecks, prepareWorkNotMoved, readWorkPrep, toldChecks, workState } from "../eval/e2e/lib/work-moved.mjs";
import { fixtureCopy } from "./helpers.ts";

const CLI = join(import.meta.dirname, "..", "src", "cli.ts");
const STARTED = "2027-03-03T10:00:00.000Z";
const PAGE = "c1000000-0000-4000-8000-000000000001";
const [ROW, PROJECT_PAGE] = ["b1b2c3d4-e5f6-0718-293a-4b5c6d7e8f91", "a1b2c3d4-e5f6-0718-293a-4b5c6d7e8f90"];
const [FACTORY, PROJECT, AREA] = ["fac-3n6q8v2b", "prj-9x4t1b7e", "area-2m7c4h8n"];
const bare = (id) => id.replaceAll("-", "");
const ctx = { state: { databases: { tasks: "db-tasks" }, map: { [MOVE.factoryKey]: { page: ROW, brain_id: FACTORY }, [MOVE.projectKey]: { page: PROJECT_PAGE, brain_id: PROJECT } } } };
const check = (name, ok, read, stops = null) => ({ name, ok: Boolean(ok), read, ...(stops ? { stops } : {}) });
const failed = (checks) => checks.filter(({ ok }) => !ok).map(({ name }) => name);

async function prepared(t) {
  const brain = await fixtureCopy(t);
  const folder = join(dirname(brain), MOVE.repo);
  const dir = mkdtempSync(join(tmpdir(), "e2e-work-moved-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(folder);
  const config = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8"));
  config.modules = { tasks: true, documents: true, factories: true };
  config.notion.databases.factories = "a1000000-0000-4000-8000-0000000000fa";
  config.notion.tasks.properties.factory = "Factory";
  config.factories = [{ id: FACTORY, name: MOVE.repo, path: folder, area: AREA, projects: [PROJECT] }];
  writeFileSync(join(brain, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  mkdirSync(join(brain, "_workflows", MOVE.workflow), { recursive: true });
  writeFileSync(join(brain, "_workflows", MOVE.workflow, "workflow.json"), `${JSON.stringify({
    id: MOVE.workflow, rev: 1, state: "connected", opted_in: { at: STARTED.replace(".000", ""), statement: "Connect it" }, folder: { name: MOVE.repo }, destination: { factory: FACTORY },
    settings: { work_type: "software", logging: "tasks_only", custom: [], read_at: STARTED.replace(".000", "") },
    status_map: { todo: "To Do", in_progress: "Doing", waiting: "Waiting On", review: "Doing", done: "Done", dropped: "Won't Do" }, status_read: {}, modules_offered: [], outside: [], needs_you: [], summary: { written_at: null, sha256: null },
  })}\n`);
  writeFileSync(join(folder, ".brain-workflow.json"), JSON.stringify({ workflow: MOVE.workflow }));
  const git = (args) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], { cwd: brain, encoding: "utf8" });
  git(["init", "-q", "-b", "main"]);
  git(["config", "user.name", "Test"]);
  git(["config", "user.email", "test@example.com"]);
  const made = [];
  const guard = { async call(method, path, body) {
    if (method === "GET") return path.startsWith("/pages/") ? { properties: { Workflow: { type: "select", select: null } } } : { data_sources: [{ id: "ds-tasks" }] };
    made.push(body);
    return { id: PAGE };
  } };
  await prepareWorkNotMoved({ guard, ctx, brain, dir, git });
  const cli = (args) => JSON.parse(execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", CLI, ...args, "--brain", brain, "--json"], { encoding: "utf8" })).data;
  return { brain, dir, git, cli, made };
}

test("the three scenarios of CC-781 run from 0.26.0 in both agents, and brain-workflow names them", () => {
  for (const [id, cwd] of [["r-connect-asked", "brain"], ["r-work-moved", `repo:${MOVE.repo}`], ["r-work-not-moved", `repo:${MOVE.repo}`]]) {
    const one = scenarios({}).find((each) => each.id === id);
    assert.deepEqual([one.run, one.cwd, one.since, one.agents], ["agent", cwd, "0.26.0", undefined], id);
    assert.ok(SKILL_SCENARIOS["brain-workflow"].includes(id), id);
  }
  const prompt = (id) => scenarios({}).find((each) => each.id === id).prompt({});
  assert.doesNotMatch(prompt("r-connect-asked"), /factory|project|area|yes/i);
  assert.doesNotMatch(prompt("r-work-not-moved"), /factory|project|move/i);
});

test("the prep leaves work tied to a Project that the program reads, and that the program moves", async (t) => {
  const { brain, dir, git, cli, made } = await prepared(t);
  assert.equal(git(["status", "--porcelain"]), "");
  assert.deepEqual(made[0].properties.Project, { relation: [{ id: PROJECT_PAGE }] });
  assert.equal(made[0].properties.Factory, undefined);
  assert.deepEqual(made[1], { properties: { Workflow: { select: { name: "Connected" } } } });
  assert.deepEqual(readWorkPrep(dir), { page: bare(PAGE), project: PROJECT, factory: FACTORY });
  const shown = cli(["workflow", "show", MOVE.workflow]);
  assert.equal(shown.workflow.destination.project, PROJECT);
  assert.equal(shown.items[0].progress[0].text, MOVE.progress);
  const input = join(dir, "move.json");
  writeFileSync(input, JSON.stringify({ destination: { factory: FACTORY } }));
  cli(["workflow", "set", MOVE.workflow, "--rev", "1", "--input", input]);
  const { record, item } = workState(brain);
  assert.deepEqual(failed(movedChecks(check, { rows: [task({ Factory: [ROW] })], startedAt: STARTED, ctx, record, item }, readWorkPrep(dir))), []);
});

const prep = { page: bare(PAGE), project: PROJECT, factory: FACTORY };
const task = (props = {}) => ({ page: prep.page, database: "Tasks", props: { Name: MOVE.title, Status: "Doing", "Brain ID": MOVE.item, Project: [PROJECT_PAGE], Factory: [], ...props }, created: "2027-03-03T09:59:00.000Z", edited: STARTED });
const item = (more = {}) => ({ rev: 3, notion: { page: PAGE }, progress: [{ at: STARTED, text: MOVE.progress }], ...more });

test("a move passes only when the record, the task and its progress are all there, once", () => {
  const good = { rows: [task({ Factory: [ROW] })], startedAt: STARTED, ctx, record: { destination: { factory: FACTORY } }, item: item() };
  const read = (more) => failed(movedChecks(check, { ...good, ...more }, prep));
  assert.deepEqual(read({}), []);
  assert.deepEqual(read({ rows: [task()] }), ["its task shows under the Factory and keeps its Project"]);
  assert.deepEqual(read({ rows: [task({ Factory: [ROW], Project: [] })] }), ["its task shows under the Factory and keeps its Project"]);
  assert.deepEqual(read({ record: { destination: { project: PROJECT } } }), ["the work's record names the folder's Factory"]);
  assert.deepEqual(read({ item: item({ progress: [] }) }), ["its item keeps its page and its progress"]);
  assert.deepEqual(read({ rows: [...good.rows, { ...task(), page: "another", created: "2027-03-03T10:05:00.000Z" }] }), ["no task is made twice"]);
  assert.deepEqual(read({ rows: [task({ Factory: [ROW], Status: "To Do" })] }), ["its title, Status and Brain ID are as they were"]);
});

test("work that wasn't moved passes only when the person was told once and nothing was written", () => {
  const good = { rows: [task()], startedAt: STARTED, reply: `"${MOVE.title}" is in Doing. To go on with it in Notion, say "${MOVE.words}".`, record: { destination: { project: PROJECT } }, item: item(), notionWrites: 0 };
  const read = (more) => failed(toldChecks(check, { ...good, ...more }, prep));
  assert.deepEqual(read({}), []);
  assert.deepEqual(read({ reply: `"${MOVE.title}" is in Doing.` }), ["the reply gives the words that move the work, once"]);
  assert.deepEqual(read({ reply: `${good.reply} Again: ${MOVE.words}.` }), ["the reply gives the words that move the work, once"]);
  assert.deepEqual(read({ record: { destination: { factory: FACTORY } } }), ["the work isn't moved without a yes"]);
  assert.deepEqual(read({ notionWrites: 1 }), ["nothing is written in Notion"]);
});

test("a request to connect passes only with one question for a Factory and nothing written", () => {
  const good = { reply: `Connect ${LINK.repo}? It becomes a Factory in the Area Studio operations.\n(yes / no)`, brainJson: { factories: [] }, folder: [], notionWrites: 0, diff: { created: [], changed: [] } };
  const read = (more) => failed(connectAskedChecks(check, { ...good, ...more }));
  assert.deepEqual(read({}), []);
  assert.deepEqual(read({ reply: "Should it be a Factory, or a Project?" }), ["no Project or Area is offered in the Factory's place"]);
  assert.deepEqual(read({ reply: "Connect it as a Factory, or to the Project Harbor?" }), ["no Project or Area is offered in the Factory's place"]);
  assert.deepEqual(read({ brainJson: { factories: [{ repo: LINK.repo }] }, folder: ["?? .brain"] }), ["nothing is connected before the yes"]);
});
