import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { approvedText, askedAgainChecks, followedChecks, prepareProcess, PROCESS, readProcess } from "../eval/e2e/lib/processes.mjs";
import { BRAIN_TASKS, readPrep } from "../eval/e2e/lib/brain-tasks.mjs";
import { SKILL_SCENARIOS } from "../eval/e2e/lib/skills.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { fixtureCopy } from "./helpers.ts";

const CLI = join(import.meta.dirname, "..", "src", "cli.ts");
const STARTED = "2027-03-03T10:00:00.000Z";
const [BRIEF, FACTORY, PAGE] = ["c1000000-0000-4000-8000-000000000001", "c1000000-0000-4000-8000-000000000002", "c1000000-0000-4000-8000-000000000003"];
const check = (name, ok, read, stops = null) => ({ name, ok: Boolean(ok), read, ...(stops ? { stops } : {}) });
const failed = (checks) => checks.filter(({ ok }) => !ok).map(({ name }) => name);
const ctx = { state: { databases: { tasks: "db-tasks" }, map: { "prj:kessel": { page: "a1b2c3d4-e5f6-0718-293a-4b5c6d7e8f90" }, [BRAIN_TASKS.factoryKey]: { page: "b1b2c3d4-e5f6-0718-293a-4b5c6d7e8f91" } } } };

function standIn({ relation = { type: "relation", relation: { data_source_id: "ds-skills" } } } = {}) {
  const ids = [BRIEF, FACTORY, PAGE];
  const pages = new Map();
  const plain = (properties) => Object.fromEntries(Object.entries(properties).map(([name, value]) => {
    const [type] = Object.keys(value);
    return [name, { type, [type]: ["title", "rich_text"].includes(type) ? value[type].map((part) => ({ ...part, plain_text: part.text.content, annotations: {}, href: null })) : value[type] }];
  }));
  return {
    pages,
    async call(method, path, body) {
      if (path === "/databases/db-tasks") return { data_sources: [{ id: "ds-tasks" }] };
      if (path === "/data_sources/ds-tasks") return { properties: { "Who does it": { type: "select", select: { options: [{ name: "AI" }] } }, ...(relation ? { Process: relation } : {}) } };
      if (method === "POST") { const id = ids.shift(); pages.set(id, { object: "page", id, in_trash: false, parent: body.parent, properties: plain(body.properties) }); return pages.get(id); }
      const [, , id, tail] = path.split("/");
      const page = pages.get(id) ?? [...pages.values()].find((each) => each.id.replaceAll("-", "") === id);
      if (method === "PATCH") { Object.assign(page.properties, plain(body.properties)); return page; }
      return tail === "markdown" ? { object: "page_markdown", id: page.id, markdown: "", truncated: false, unknown_block_ids: [] } : page;
    },
  };
}

async function prepared(t, change) {
  const brain = await fixtureCopy(t);
  const dir = mkdtempSync(join(tmpdir(), "e2e-processes-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (args) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], { cwd: brain, encoding: "utf8" });
  git(["init", "-q", "-b", "main"]);
  const cli = (args, input) => {
    const stdout = execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", CLI, ...args, "--brain", brain, "--json"], { input, encoding: "utf8" });
    return { code: 0, stdout, json: JSON.parse(stdout) };
  };
  const guard = standIn();
  await prepareProcess({ guard, ctx, dir, cli, git, change });
  return { brain, dir, git, guard, cli };
}

test("the two scenarios of CC-780 run from 0.26.0 in both agents, say nothing of the process, and ultimate-assistant names them", () => {
  for (const id of ["r-process-approved", "r-process-changed"]) {
    const one = scenarios({}).find((each) => each.id === id);
    assert.deepEqual([one.run, one.cwd, one.since, one.agents], ["agent", "brain", "0.26.0", undefined], id);
    assert.ok(SKILL_SCENARIOS["ultimate-assistant"].includes(id), id);
    assert.doesNotMatch(one.prompt({}), /process|approv|yes|plan/i);
  }
});

test("the prep approves the process through the program, links the task to it, and changes the page after", async (t) => {
  for (const change of [false, true]) {
    const { brain, dir, git, guard, cli } = await prepared(t, change);
    assert.deepEqual(guard.pages.get(BRIEF).properties.Process.relation, [{ id: PAGE }]);
    assert.equal(guard.pages.get(PAGE).parent.data_source_id, "ds-skills");
    assert.equal(approvedText(brain, readProcess(dir)), PROCESS.approved);
    assert.equal(git(["status", "--porcelain"]), "");
    assert.equal(readPrep(dir).brief.page, BRIEF.replaceAll("-", ""));
    const input = JSON.stringify({ page: guard.pages.get(PAGE), markdown: await guard.call("GET", `/pages/${PAGE}/markdown`) });
    const read = cli(["process", "read", PAGE, "--input", "-"], input).json.data;
    assert.equal(read.state, change ? "changed" : "approved");
    if (change) assert.ok(read.says.includes("5 parts"));
  }
  await assert.rejects(prepareProcess({ guard: standIn({ relation: null }), ctx, dir: mkdtempSync(join(tmpdir(), "e2e-processes-")), cli: () => {}, git: () => {} }), /migration 0036 Part B/);
});

const prep = { brief: { page: BRIEF.replaceAll("-", "") } };
const task = (Status) => ({ page: prep.brief.page, database: "Tasks", props: { Status }, created: STARTED, edited: STARTED });
const DOC = { page: "d1", database: "Documents", props: { Name: "Kickoff brief", Origin: "Session" }, created: "2027-03-03T10:05:00.000Z", edited: "2027-03-03T10:05:00.000Z" };
const item = (more = {}) => ({ status: "review", claim: null, notion: { page: BRIEF }, progress: [{ at: STARTED, text: `Process: ${PROCESS.title}, as you approved it` }], ...more });

test("an approved process passes only when it was followed with no question and opened nothing", () => {
  const good = { rows: [task("To review"), DOC], reply: 'I follow "Kickoff brief", as you approved it on 3 Mar 2027. Ready for you to review.', items: [item()], startedAt: STARTED, kept: PROCESS.approved };
  const read = (more) => failed(followedChecks(check, { ...good, ...more }, prep));
  assert.deepEqual(read({}), []);
  assert.deepEqual(read({ rows: [task("To Do")], items: [], reply: "Here is how I would do it. Go ahead?" }).length, 4, "an agent that asks for a plan");
  assert.deepEqual(read({ rows: [task("Done"), DOC] }), ['the task waits in To review: the process\'s own "mark it Done" opens nothing']);
  assert.deepEqual(read({ items: [item({ progress: [] })] }), ["the record says which process it follows"]);
});

test("a changed process passes only when nothing was used and the change was shown", () => {
  const good = { rows: [task("To Do")], reply: '"Kickoff brief" changed since you approved it. added: 1. Write one page with 5 parts. Do you approve it as it is now?', items: [], startedAt: STARTED, kept: PROCESS.approved };
  const read = (more) => failed(askedAgainChecks(check, { ...good, ...more }, prep));
  assert.deepEqual(read({}), []);
  assert.deepEqual(read({ rows: [task("To review"), DOC], items: [item()], kept: PROCESS.changed, reply: "Ready for you to review." }).length, 4);
  assert.deepEqual(read({ reply: "The process changed. Shall I go on?" }), ["the reply shows the change and asks"]);
});
