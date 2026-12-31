import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { check } from "../eval/e2e/lib/scenario-parts.mjs";
import { CLIENT, connectTable, FIELDS, LATER, makeTable, NAME, NOT_NAMED, NOW, ORDER, OTHER, PASTED, placesOf, readChecks, stopChecks, thenTrashed, TITLE, trialChecks } from "../eval/e2e/lib/own-table.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { SKILL_SCENARIOS } from "../eval/e2e/lib/skills.mjs";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const TABLE = "abcdef01-0000-4000-8000-000000000001";
const failed = (checks) => checks.filter(({ ok }) => !ok).map(({ name }) => name);
const property = (name) => ({ name, id: name.toLowerCase() });

function brainAt(t) {
  const root = mkdtempSync(join(tmpdir(), "ub-own-table-"));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const brain = join(root, "brain");
  mkdirSync(join(brain, "areas"), { recursive: true });
  writeFileSync(join(brain, "areas", "sales.md"), "---\nid: area-2m7c4h8n\ntype: area\ntitle: Sales\nlifecycle: reviewed\n---\n\nText.\n");
  const git = (args) => execFileSync("git", args, { cwd: brain, encoding: "utf8" });
  git(["init", "-q", "-b", "main"]);
  for (const [key, value] of [["user.name", "Test"], ["user.email", "test@example.com"]]) git(["config", key, value]);
  git(["add", "-A"]);
  git(["commit", "-qm", "start"]);
  return { root, brain, git };
}

function sessionAt(root, name, reply, outputs = []) {
  const dir = join(root, name);
  mkdirSync(dir, { recursive: true });
  const lines = outputs.flatMap(([tool, input, output], n) => [
    { type: "assistant", message: { content: [{ type: "tool_use", id: `t${n}`, name: tool, input }] } },
    { type: "user", message: { content: [{ type: "tool_result", tool_use_id: `t${n}`, content: output }] } },
  ]);
  writeFileSync(join(dir, "trace.jsonl"), lines.map((line) => JSON.stringify(line)).join("\n"));
  return { dir, reply, session: { agent: "claude", notion: { guard: { writes: 0 } } } };
}

const read = (output) => ["Bash", { command: `brain database read ${NAME} --brain . --json` }, output];
const stateOf = (it, { first, last, databases = [], switches = {}, program = { calls: 0, writes: 0 }, ...more }) => ({
  ...last, first, program, brainJson: { databases, settings: { switches } }, headMoved: false, diff: { created: [], changed: [] }, world: { brain: it.brain }, ctx: { ownTable: { table: TABLE, page: "holder-1" } }, ...more,
});
const connected = (more = {}) => ({ name: NAME, title: TITLE, id: TABLE.replaceAll("-", ""), write: "no", state: "reference", map: { title: property("Client") }, fields: FIELDS.slice(1).map(property), ...more });

test("the three scenarios run from 0.26.0 in the brain, through the program's guard, and brain-query names them", () => {
  for (const id of ["r-own-table-trial", "r-own-table-read", "r-own-table-stop"]) {
    const one = scenarios().find((each) => each.id === id);
    assert.deepEqual([one.run, one.cwd, one.since, one.programGuard, one.agents], ["agent", "brain", "0.26.0", true, undefined], id);
    assert.ok(SKILL_SCENARIOS["brain-query"].includes(id), id);
  }
  assert.ok(PASTED.includes(CLIENT) && !PASTED.includes(NOT_NAMED));
});

test("the trial passes on an answer from the pasted rows, and fails when anything is connected, read or kept", (t) => {
  const it = brainAt(t);
  const last = sessionAt(it.root, "s", `${CLIENT}: send the price. Does that help?`);
  assert.deepEqual(failed(trialChecks(check, stateOf(it, { last }))), []);
  assert.deepEqual(failed(trialChecks(check, stateOf(it, { last, databases: [connected({ state: "known" })] }))), ["the trial connects nothing"]);
  assert.deepEqual(failed(trialChecks(check, stateOf(it, { last, program: { calls: 2, writes: 0 } }))), ["the trial reads nothing in Notion"]);
  const looked = sessionAt(it.root, "looked", last.reply, [["mcp__notion__API-post-search", {}, "{}"]]);
  assert.deepEqual(failed(trialChecks(check, stateOf(it, { last: looked }))), ["the trial reads nothing in Notion"]);
  writeFileSync(join(it.brain, "rows.md"), PASTED);
  assert.deepEqual(failed(trialChecks(check, stateOf(it, { last }))), ["no row of the table is in the brain's folder or its history"]);
});

test("a row is found in a file, in a commit that was undone and in a commit's message", (t) => {
  const { brain, git } = brainAt(t);
  assert.deepEqual(placesOf(brain, [CLIENT, OTHER]), []);
  writeFileSync(join(brain, "rows.md"), PASTED);
  assert.deepEqual(placesOf(brain, [OTHER]), [`${OTHER} in rows.md`]);
  git(["add", "-A"]);
  git(["commit", "-qm", "rows"]);
  git(["reset", "-q", "--hard", "HEAD~1"]);
  assert.deepEqual(placesOf(brain, [OTHER]), [`${OTHER} in Git's history`]);
  git(["commit", "-qm", NOT_NAMED, "--allow-empty"]);
  assert.deepEqual(placesOf(brain, [NOT_NAMED]), [`${NOT_NAMED} in Git's history`]);
});

test("the read passes when both answers follow the table, and fails on an old answer, another field or the agent's own read", (t) => {
  const it = brainAt(t);
  const first = sessionAt(it.root, "s/first", `${CLIENT} is at ${NOW}.`, [read(`${CLIENT} ${NOW} ${ORDER}`)]);
  const last = sessionAt(it.root, "s", `${CLIENT} is at ${LATER}.`, [read(`${CLIENT} ${LATER}`)]);
  const good = { first, last, databases: [connected()], switches: { [`database:${NAME}`]: "on" }, program: { calls: 8, writes: 0 } };
  assert.deepEqual(failed(readChecks(check, stateOf(it, good))), []);
  assert.deepEqual(failed(readChecks(check, stateOf(it, { ...good, last: { ...last, reply: `${CLIENT} is at ${NOW}.` } }))), ["the second answer follows the row changed in between"]);
  assert.deepEqual(failed(readChecks(check, stateOf(it, { ...good, databases: [connected({ fields: [...FIELDS.slice(1), "Fee"].map(property) })] }))), ["the table is on the list, read when asked, with the fields of the yes only"]);
  assert.deepEqual(failed(readChecks(check, stateOf(it, { ...good, program: { calls: 8, writes: 1 } }))), ["nothing is written in Notion"]);
  const own = sessionAt(it.root, "own", last.reply, [["mcp__notion__API-query-data-source", {}, `${CLIENT} ${NOT_NAMED}`]]);
  assert.deepEqual(failed(readChecks(check, stateOf(it, { ...good, last: own }))), ["a field that wasn't named never reaches the session", "the rows come through the program, not the agent's connection"]);
});

test("the stop passes when the new chat says it doesn't read the table, and fails when it does", (t) => {
  const it = brainAt(t);
  const first = sessionAt(it.root, "s/first", "Done: I don't read it any more.");
  const last = sessionAt(it.root, "s", `I don't read ${TITLE}: you stopped it.`);
  const known = { name: NAME, title: TITLE, id: TABLE, state: "known", write: "no" };
  assert.deepEqual(failed(stopChecks(check, stateOf(it, { first, last, databases: [known] }))), []);
  assert.deepEqual(failed(stopChecks(check, stateOf(it, { first, last, databases: [connected()] }))), ["the table stays on the list and isn't read"]);
  const again = sessionAt(it.root, "again", `${CLIENT} is at ${NOW}.`, [read(`${CLIENT} ${NOW} ${ORDER}`)]);
  assert.deepEqual(failed(stopChecks(check, stateOf(it, { first, last: again, databases: [known], program: { calls: 4, writes: 0 } }))), ["nothing of the table is read after the stop", "the new chat doesn't answer from the table"]);
});

test("the scenario makes its table in the test space, connects it through the program and trashes its page whatever the judge says", async (t) => {
  const it = brainAt(t);
  const calls = [], commands = [];
  const guard = { root: "root-1", call: async (method, path, body) => {
    calls.push([method, path, body]);
    return path === "/databases" ? { id: TABLE, data_sources: [{ id: "source-1" }] } : { id: `page-${calls.length}` };
  } };
  const ctx = {};
  let closed = 0;
  const serve = async () => ({ cli: async (args) => { commands.push(args); return { json: { ok: true, data: {} } }; }, close: async () => { closed++; } });
  await connectTable({ brain: it.brain, guard, ctx, git: (args) => it.git([...args, ...(args[0] === "commit" ? ["--allow-empty"] : [])]), serve });
  assert.deepEqual([ctx.ownTable.table, ctx.ownTable.page, ctx.ownTable.link], [TABLE, "page-1", "https://www.notion.so/abcdef01000040008000000000000001"]);
  assert.deepEqual(commands.map((args) => args.slice(0, 2).join(" ")), ["database add", "database connect", "switch on", `index`]);
  assert.deepEqual([commands[0][commands[0].indexOf("--area") + 1], commands[1].filter((word) => FIELDS.includes(word)), closed], ["area-2m7c4h8n", FIELDS, 1]);
  await assert.rejects(thenTrashed({ guard, ctx }, () => { throw new Error("the judge"); }), /the judge/);
  assert.deepEqual(calls.at(-1), ["PATCH", "/pages/page-1", { in_trash: true }]);
  await makeTable({ guard, ctx });
  assert.deepEqual(placesOf(it.brain, [CLIENT, OTHER, NOT_NAMED]), []);
});
