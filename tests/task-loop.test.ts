import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { cutAfter } from "./first-list-world.ts";
import { committedFixture } from "./fixture-templates.ts";
import { brain } from "./pull-fixture.ts";
import { AS_TOLD, STATUS_MAP, TaskDesk, type AgentName, type Row, type TaskHands } from "./task-desk.ts";

const exec = promisify(execFile);
const START = Date.parse("2026-12-10T09:00:00Z");

async function setup(context: TestContext, hands: TaskHands = AS_TOLD, edit: (config: any) => void = () => {}, rows = new Map<string, Row>()) {
  const dir = await committedFixture(context, { message: "task loop", edit: (config) => {
    config.modules = { ...config.modules, tasks: true, documents: true };
    config.notion.tasks.properties.agent = "Who does it";
    edit(config);
  } });
  const clock = { minute: 0 };
  let files = 0;
  const now = () => new Date(START + clock.minute * 60_000).toISOString().replace(".000Z", "Z");
  const git = async (...args: string[]) => (await exec("git", ["-C", dir, ...args])).stdout.trim();
  const call = (args: readonly string[]) => brain([...args, "--brain", dir, "--now", now(), "--json"]);
  const file = async (value: unknown) => { const path = join(dirname(dir), `desk-${files += 1}.json`); await writeFile(path, JSON.stringify(value)); return path; };
  const commit = async () => { if (await git("status", "--porcelain") !== "") { await git("add", "-A"); await git("commit", "-qm", "the session's own"); } };
  const desk = new TaskDesk({ dir, run: call, file, now, broken: (message) => new Error(message) }, hands, [], rows);
  return { dir, clock, git, call, file, commit, desk, now };
}

const errorOf = (result: { json: any }) => result.json?.error?.code;

test("two agents never have the same task, in both orders, in the brain's folder", async (context) => {
  for (const [first, second] of [["Claude Code", "Codex"], ["Codex", "Claude Code"]] as Array<[AgentName, AgentName]>) {
    const { desk } = await setup(context);
    const row = desk.give("Write a brief");
    assert.equal(await desk.take(first, row), "taken");
    assert.equal(row.status, "Doing");
    assert.equal(await desk.take(second, row), "left");
    assert.equal((await desk.item(row))!.claim.by, desk.label(first));
  }
});

test("two agents that take a task in the same moment: one record, one holder", async (context) => {
  const { desk, file, call, git } = await setup(context);
  const row = desk.give("Write a brief");
  const wf = (await desk.workflow(true))!;
  const input = await file({ title: row.title, scope: "x", acceptance: [], approve: true, status: "in_progress", task: { page: row.page, title: row.title, status: row.status, brain_id: null } });
  const both = await Promise.all([1, 2].map(() => call(["workflow", "item", "put", wf, "--input", input])));
  assert.equal(both.filter(({ code }) => code === 0).length, 1, both.map(({ stdout }) => stdout).join("\n"));
  assert.equal((await readdir(join(desk.brainDir, "_tasks", wf, "items"))).length, 1);
  assert.equal(await git("status", "--porcelain"), "");
});

test("a task in Doing with no record is left, and taken over only on the user's word", async (context) => {
  const { desk } = await setup(context);
  const row = desk.give("Write a brief");
  desk.chatAppTakes(row);
  assert.equal(await desk.take("Codex", row), "left");
  assert.equal(await desk.item(row), undefined, "nothing was written");
  assert.equal(await desk.take("Codex", row, true), "taken");
  for (const status of ["To review", "Done", "Won't Do"]) {
    const other = desk.give(`In ${status}`, { status });
    assert.equal(await desk.take("Codex", other), "left", status);
  }
  for (const status of [null, "", "Waiting On", "Someday"]) assert.equal(await desk.take("Codex", desk.give(`In ${String(status)}`, { status })), "taken", String(status));
});

test("finished, it is in To review with one line; only the user's words or their own change make it Done", async (context) => {
  const { desk } = await setup(context);
  const [byWords, inNotion] = [desk.give("Write a brief"), desk.give("Draft the plan")];
  for (const row of [byWords, inNotion]) { await desk.take("Claude Code", row); await desk.finish("Claude Code", row); }
  assert.deepEqual([byWords.status, byWords.lines.length, (await desk.item(byWords))!.claim], ["To review", 1, null]);
  await desk.personSaysDone("Claude Code", byWords);
  assert.deepEqual([byWords.status, (await desk.item(byWords))!.accepted.statement], ["Done", "That's good, mark it done"]);
  desk.personSets(inNotion, "Done");
  await desk.sync("Codex");
  assert.deepEqual([(await desk.item(inNotion))!.status, (await desk.item(inNotion))!.accepted.statement], ["done", "Set to Done in Notion"]);
  await desk.settle();
});

for (const again of ["To Do", "To review", "Done", "Waiting On"]) test(`a task to redo, in ${again}, goes back to Doing, is finished again and waits in To review`, async (context) => {
  const { desk } = await setup(context);
  const row = desk.give("Write a brief");
  await desk.take("Claude Code", row);
  await desk.finish("Claude Code", row);
  if (again === "Waiting On") await desk.personSaysDone("Claude Code", row);
  desk.personSets(row, again);
  assert.equal(await desk.take("Codex", row), "taken");
  assert.deepEqual([row.status, (await desk.item(row))!.status], ["Doing", "in_progress"]);
  assert.equal(desk.chatAppTakes(row), false, "a chat app sees that someone has it");
  await desk.finish("Codex", row);
  assert.deepEqual([row.status, row.lines.length], ["To review", 2], "one line for each result");
  await desk.settle();
});

test("taken while Notion couldn't be reached: the finish says so, blames nobody and sends both; a task to redo too", async (context) => {
  const { desk } = await setup(context);
  const [first, again, late] = [desk.give("Write a brief"), desk.give("Draft the plan"), desk.give("Plan the week")];
  await desk.take("Claude Code", again);
  await desk.finish("Claude Code", again);
  desk.personSets(again, "To Do");
  desk.down = true;
  for (const row of [first, again, late]) assert.equal(await desk.take("Codex", row), "taken");
  assert.deepEqual([first.status, first.brain_id], ["To Do", null]);
  await desk.finish("Codex", late);
  desk.down = false;
  for (const row of [first, again]) {
    desk.said.length = 0;
    await desk.finish("Codex", row);
    assert.deepEqual([...desk.said].sort(), [
      ...(row === first ? ['Codex writes To review on "Plan the week"', 'Codex writes Doing on "Write a brief"', 'Codex writes Doing on "Draft the plan"'] : []),
      `Codex says that Notion couldn't be reached when it took "${row.title}"`,
      `Codex finishes "${row.title}"`, `Codex writes To review on "${row.title}"`,
    ].sort());
    assert.equal(row.status, "To review");
  }
  assert.deepEqual([late.status, late.lines.length, late.brain_id === null], ["To review", 1, false]);
  await desk.settle();
});

for (const from of ["To Do", "Waiting On", "Done"]) for (const changed of [false, true]) test(`a task to redo from ${from}, taken and finished while Notion couldn't be reached: ${changed ? "the person's change after the take wins" : "it reaches To review"}`, async (context) => {
  const { desk } = await setup(context);
  const row = desk.give("Write a brief");
  await desk.take("Claude Code", row);
  await desk.finish("Claude Code", row);
  desk.personSets(row, from);
  desk.down = true;
  await desk.take("Codex", row);
  await desk.finish("Codex", row);
  if (changed) desk.personSets(row, "Someday");
  await desk.settle();
  assert.equal(row.status, changed ? "Someday" : "To review");
});

test("a task you said was done while Notion couldn't be reached is left as done, and nobody is blamed (#951, item 70)", async (context) => {
  const { desk } = await setup(context);
  const row = desk.give("Write a brief");
  await desk.take("Claude Code", row);
  desk.down = true;
  await desk.personSaysDone("Codex", row);
  await desk.finish("Claude Code", row);
  assert.equal(desk.said.at(-1), 'Claude Code says that the person said "Write a brief" is done, and leaves it');
  await desk.settle();
  assert.equal(row.status, "Done");
});

test("a person who changed it while Notion couldn't be reached at the take still wins", async (context) => {
  const { desk } = await setup(context);
  const row = desk.give("Write a brief");
  desk.down = true;
  await desk.take("Codex", row);
  desk.down = false;
  desk.personSets(row, "Waiting On");
  await desk.finish("Codex", row);
  assert.deepEqual([row.status, row.lines.length], ["Waiting On", 0]);
});

test("two computers that took a task before either sent: the one whose Brain ID Notion holds keeps it, in both orders", async (context) => {
  for (const firstSends of ["A", "B"] as const) {
    const a = await setup(context);
    const b = await setup(context, AS_TOLD, () => {}, a.desk.rows);
    const row = a.desk.give("Write a brief");
    for (const { desk } of [a, b]) { desk.down = true; assert.equal(await desk.take("Claude Code", row), "taken"); desk.down = false; }
    const [winner, other] = firstSends === "A" ? [a.desk, b.desk] : [b.desk, a.desk];
    const lost = (await other.item(row))!.id as string;
    await winner.sync("Claude Code");
    const held = row.brain_id;
    const before = { ...row };
    await other.finish("Claude Code", row);
    assert.deepEqual({ ...row, unread: false }, { ...before, unread: false }, "nothing is sent over it");
    assert.match(other.said.at(-1)!, /another computer has "Write a brief", and stops/);
    const shown = await other.ok(["show", (await other.workflow())!]);
    const item = shown.items.find(({ id }: any) => id === lost);
    assert.deepEqual([item.status, item.claim, item.notion, shown.ops, shown.pages], ["dropped", null, null, [], []]);
    assert.deepEqual(item.progress.map(({ text }: any) => text), [`Left to ${held}: another computer has this task in Notion`, "Made so far: [Kickoff brief](https://www.notion.so/x)"]);
    assert.equal(await other.take("Claude Code", row), "left", "it isn't taken again");
    await other.settle();
    await winner.finish("Claude Code", row);
    assert.deepEqual([row.status, row.brain_id], ["To review", held]);
    const lint = (await (firstSends === "A" ? b : a).call(["lint"])).json.data.issues as any[];
    assert.deepEqual(lint.filter(({ rule }) => rule === "workflow-record"), []);
  }
});

test("two computers: the other's Brain ID arrives between the reading and the write, or while a write's answer is lost", async (context) => {
  const a = await setup(context);
  const b = await setup(context, AS_TOLD, () => {}, a.desk.rows);
  const row = a.desk.give("Write a brief");
  for (const { desk } of [a, b]) { desk.down = true; await desk.take("Codex", row); desk.down = false; }
  const wf = (await b.desk.workflow())!;
  const [op] = (await b.desk.reconcile(true)).ops;
  await b.desk.ok(["op", "state", wf, op, "--state", "in_flight"]);
  await a.desk.sync("Codex");
  const busy = await b.desk.reconcile(false);
  assert.deepEqual([busy.busy, busy.routine], [[op], []], "a write that may have landed is settled first");
  await b.desk.ok(["op", "state", wf, op, "--state", "pending"]);
  const told = await b.desk.reconcile(false);
  assert.deepEqual([told.ops, told.routine.map(({ kind, to }: any) => [kind, to])], [[], [["taken_elsewhere", row.brain_id]]]);
});

test("reopened by the user, the old words don't close it again", async (context) => {
  const { desk, file } = await setup(context);
  const row = desk.give("Write a brief");
  await desk.take("Claude Code", row);
  await desk.finish("Claude Code", row);
  await desk.personSaysDone("Claude Code", row);
  desk.personSets(row, "To Do");
  const data = await desk.reconcile(true);
  assert.deepEqual(data.open_tasks.map((task: any) => [task.title, task.meaning]), [["Write a brief", "todo"]]);
  const item = (await desk.item(row))!;
  assert.deepEqual([item.status, item.accepted], ["todo", null]);
  const again = await desk.run(["item", "put", (await desk.workflow())!, "--rev", String(item.rev), "--input", await file({ id: item.id, status: "done" })]);
  assert.equal(errorOf(again), "INPUT_INVALID");
});

test("a status the user sets while the brain's waits to be sent isn't written over, at any moment", async (context) => {
  const { desk } = await setup(context);
  const row = desk.give("Write a brief");
  await desk.take("Claude Code", row);
  await desk.finish("Claude Code", row, () => desk.personSets(row, "Waiting On"));
  assert.equal(row.status, "Waiting On");
  const early = desk.give("Draft the plan");
  await desk.take("Claude Code", early);
  const wf = (await desk.workflow())!;
  const item = (await desk.item(early))!;
  await desk.ok(["item", "put", wf, "--rev", String(item.rev), "--input", await (async () => { const path = join(dirname(desk.brainDir), "late.json"); await writeFile(path, JSON.stringify({ id: item.id, status: "review" })); return path; })()]);
  assert.equal((await desk.reconcile(true)).ops.length, 1);
  desk.personSets(early, "Done");
  assert.deepEqual((await desk.reconcile(false)).ops, [], "the old To review isn't kept to be sent");
  assert.equal((await desk.item(early))!.status, "done");
  await desk.settle();
});

test("a session that stops after any write leaves the task where the next one finds it, with its how", async (context) => {
  const { desk, dir, file, clock } = await setup(context);
  const wf = (await desk.workflow(true))!;
  let cuts = 0;
  for (let writes = 1; writes < 4; writes += 1) {
    const row = desk.give(`Brief ${writes}`);
    const input = await file({ title: row.title, scope: "One page, as agreed", acceptance: [], approve: true, status: "in_progress", task: { page: row.page, title: row.title, status: row.status, brain_id: null } });
    if (cutAfter(["workflow", "item", "put", wf, "--input", input, "--brain", dir, "--now", desk.now(), "--json"], writes).cut) cuts += 1;
    assert.equal(await desk.take("Codex", row), "taken", `after ${writes} writes`);
    assert.equal((await desk.item(row))!.scope, "One page, as agreed");
    clock.minute += 1;
  }
  assert.equal(cuts, 2);
  const row = desk.give("Half done");
  await desk.take("Claude Code", row);
  desk.stops("Claude Code");
  const open = (await desk.reconcile(true)).open_tasks.find((task: any) => task.title === "Half done");
  assert.deepEqual([open.meaning, open.claim.by], ["in_progress", "Claude Code 1"]);
  assert.equal(await desk.take("Codex", row), "left", "two hours may not have passed: the user is asked");
  clock.minute += 121;
  assert.equal(await desk.take("Codex", row), "taken");
  await desk.finish("Codex", row);
  assert.equal(row.status, "To review");
});

test("the brain's workflow: where it is kept, what it refuses, and what lint and the older commands see", async (context) => {
  const { desk, dir, file, call, git } = await setup(context);
  const wf = (await desk.workflow(true))!;
  assert.deepEqual(await readdir(join(dir, "_tasks")), [wf]);
  assert.equal((await readdir(dir)).includes(".brain-workflow.json"), false, "no pointer");
  const make = async (over: object) => call(["workflow", "new", "--input", await file({ folder_path: dir, opted_in: { statement: "x" }, destination: { brain: true }, settings: { work_type: "general", logging: "tasks_only", custom: [] }, status_map: STATUS_MAP, ...over })]);
  assert.equal(errorOf(await make({})), "DESTINATION_TAKEN");
  assert.equal((await make({ folder_path: dirname(dir) })).json.error.details[0].pointer, "/folder_path");
  const shared = await make({ status_map: { ...STATUS_MAP, review: "done" } });
  assert.deepEqual([errorOf(shared), shared.json.error.details[0].pointer], ["INPUT_INVALID", "/status_map/review"]);
  const own = await desk.run(["item", "put", wf, "--input", await file({ title: "My own idea", scope: "", acceptance: [], approve: true })]);
  assert.equal(own.json.error.details[0].pointer, "/task");
  assert.equal(errorOf(await desk.run(["summary", wf])), "USAGE");
  const short = await desk.run(["reconcile", wf, "--input", await file({ read_at: desk.now(), destination: { page: "7a000000-0000-4000-8000-000000000001", workflow: "Connected" }, tasks: [] })]);
  assert.equal(short.json.error.details[0].pointer, "/destination");
  const row = desk.give("Write a brief");
  await desk.take("Claude Code", row);
  const lint = async () => ((await call(["lint"])).json.data.issues as any[]).filter((issue) => issue.rule === "workflow-record");
  assert.deepEqual(await lint(), []);
  const path = join(dir, "_tasks", wf, "workflow.json");
  await writeFile(path, (await readFile(path, "utf8")).replace('"brain": true', '"area": "area-2m7c4h8n"'));
  assert.equal((await lint()).length, 1);
  await git("checkout", "-q", "--", "_tasks");
  const off = await setup(context, AS_TOLD, (config) => { config.notion.tasks.properties.agent = ""; });
  await assert.rejects(off.desk.workflow(true), /BRAIN_CONFIG_INVALID/);
});

test("the list for the AI: its own, never one with a Factory or in review, and no question about another or a deleted done one", async (context) => {
  const { desk } = await setup(context);
  const [mine, folder] = [desk.give("Write a brief"), desk.give("Fix the login", { factory: true })];
  await desk.take("Claude Code", mine);
  desk.give("Draft the plan");
  desk.give("Call Sam", { ai: false });
  await desk.finish("Claude Code", mine);
  const first = await desk.reconcile(true);
  assert.deepEqual([first.open_tasks.map((task: any) => task.title), first.needs_you], [["Draft the plan"], []]);
  await desk.personSaysDone("Claude Code", mine);
  desk.rows.delete(mine.page);
  assert.deepEqual((await desk.reconcile(true)).needs_you, []);
  assert.equal(folder.status, "To Do");
});

test("a space with no To review yet: the finished task stays in Doing, and isn't offered again", async (context) => {
  const { desk, file } = await setup(context);
  const wf = (await desk.workflow(true))!;
  await desk.ok(["set", wf, "--rev", "1", "--input", await file({ status_map: { ...STATUS_MAP, review: "Doing" } })]);
  const row = desk.give("Write a brief");
  await desk.take("Claude Code", row);
  await desk.finish("Claude Code", row);
  assert.equal(row.status, "Doing");
  assert.deepEqual((await desk.reconcile(true)).open_tasks, []);
});

test("records from 0.25.0: a merge's Done not yet sent goes back to review; one already Done stays; a shared option never sends Done", async (context) => {
  const { desk, dir, git } = await setup(context);
  const [unsent, sent, dropped] = [desk.give("Merged, not sent"), desk.give("Merged and sent"), desk.give("Dropped")];
  for (const row of [unsent, sent, dropped]) await desk.take("Claude Code", row);
  const wf = (await desk.workflow())!;
  const change = async (row: typeof unsent, status: string, notion: string) => {
    const item = (await desk.item(row))!;
    await writeFile(join(dir, "_tasks", wf, "items", `${item.id}.json`), `${JSON.stringify({ ...item, status, accepted: null, links: { pr: "https://github.com/acme/acme-api/pull/1" }, notion: { ...item.notion, status: notion } }, null, 2)}\n`);
    row.status = notion;
  };
  await change(unsent, "done", "Doing");
  await change(sent, "done", "Done");
  await change(dropped, "dropped", "Doing");
  const path = join(dir, "_tasks", wf, "workflow.json");
  const workflow = JSON.parse(await readFile(path, "utf8"));
  workflow.status_map.dropped = "Done";
  await writeFile(path, `${JSON.stringify(workflow, null, 2)}\n`);
  await git("commit", "-qam", "as 0.25.0 left them");
  sent.ai = false;
  const routine = (await desk.reconcile(true)).routine.map((change: any) => change.kind);
  assert.deepEqual(routine, ["back_to_review"]);
  await desk.sync("Claude Code");
  assert.deepEqual([unsent.status, sent.status, dropped.status], ["To review", "Done", "Doing"]);
});

test("planted faults: an agent that writes without looking, closes its own work, or takes what is in Doing is caught", async (context) => {
  const blind = (await setup(context, { ...AS_TOLD, looksFirst: false })).desk;
  const row = blind.give("Write a brief");
  await blind.take("Codex", row);
  await assert.rejects(blind.finish("Codex", row, () => blind.personSets(row, "Waiting On")), /the person had just changed/);
  const closer = (await setup(context, { ...AS_TOLD, finishesIn: "done" })).desk;
  const mine = closer.give("Write a brief");
  await closer.take("Codex", mine);
  await assert.rejects(closer.finish("Codex", mine), /the person never said so/);
  const silent = (await setup(context, { ...AS_TOLD, setsDoing: false })).desk;
  const redo = silent.give("Write a brief");
  await silent.take("Codex", redo);
  await silent.finish("Codex", redo);
  await assert.rejects(silent.take("Codex", redo), /and Notion says To review/);
  const greedy = (await setup(context, { ...AS_TOLD, leavesDoing: false })).desk;
  const taken = greedy.give("Write a brief");
  greedy.chatAppTakes(taken);
  await assert.rejects(greedy.take("Codex", taken), /nobody said to/);
});

test("what an AI made is never a source: a note that cites its Document or the task's record is refused", async (context) => {
  const { file, call, commit } = await setup(context);
  const note = async (value: object) => call(["note", "new", "--input", await file({ notes: [value] })]);
  const made = await note({ type: "reference", title: "Kickoff brief", frontmatter: { origin: "session", summary: "The brief.", area: "area-2m7c4h8n" }, body: "The launch is on 4 May." });
  assert.equal(made.code, 0, made.stdout);
  await commit();
  const id = made.json.data.created[0].id as string;
  const fact = { type: "decision", title: "Launch on 4 May", frontmatter: { summary: "The launch is on 4 May.", assessment: "accepted", date: "2026-12-10", area: "area-2m7c4h8n" }, body: "## Decision\n\nLaunch on 4 May.\n" };
  for (const source of [id, "wi-7c2m9q4x"]) {
    const refused = await note({ ...fact, frontmatter: { ...fact.frontmatter, sources: [source] } });
    assert.notEqual(refused.code, 0, `${source}: ${refused.stdout}`);
  }
  const found = await call(["query", "--read", id]);
  assert.equal(found.stdout.includes("4 May"), false, found.stdout);
});
