import assert from "node:assert/strict";
import { after, test } from "node:test";

import { documentSequence, firstFailure, happened, movesOf, play, processesOf, removeTemplate, report, sequence, shortest, tasksOf, type Hands, type Step, type StepKind } from "./edits-world.ts";
import { MOVES_AS_TOLD, type MoveHands } from "./move-desk.ts";
import { PROCESSES_AS_TOLD, type ProcessHands } from "./process-desk.ts";
import { AS_TOLD as TASKS_AS_TOLD, type TaskHands } from "./task-desk.ts";

const AS_TOLD: Hands = { skill: "as_told" };
const [BUDGET, SUMMARY, LAUNCH, ROLE, WHY, NAME] = [1, 0, 2, 5, 8, 10];
const [READ, READ_ALL] = [1, 4];
const [NOBODY_THERE, CUT_LATE, CUT_EARLY] = [5, 38, 17];
const [ALL_OF_IT, ONE_OF_IT, ALL_ANYWAY] = [2, 3, 1];
const [FOUR_MORE, SEVEN] = [4, 7];
const [YES, NO, ANOTHER, ONLY_ONE] = [0, 2, 4, 9];
const REVIEWED_NOW = 2;
const [PROGRAM, PROGRAM_WAITS, BY_HAND, TYPED_BEFORE_HAND] = [1, 3, 2, 6];

type Told = readonly [kind: StepKind, cell: number, pick?: number];
const steps = (...told: Told[]): Step[] => told.map(([kind, cell, pick = 1], id) => ({ id, kind, cell, pick }));

const STORIES: Readonly<Record<string, Step[]>> = {
  "the brain changes a value while its question waits, and the yes comes late (#951, item 10)":
    steps(["type", SUMMARY], ["pull", SUMMARY, READ], ["read_list", SUMMARY], ["brain_writes", SUMMARY], ["answer", SUMMARY, YES], ["publish", SUMMARY, BY_HAND]),
  "the same for a key fact, and the answer is a no":
    steps(["type", BUDGET], ["pull", BUDGET, READ], ["read_list", BUDGET], ["brain_writes", BUDGET], ["answer", BUDGET, NO], ["publish", BUDGET, BY_HAND]),
  "the same, and the answer is another value":
    steps(["type", LAUNCH], ["pull", LAUNCH, READ], ["read_list", LAUNCH], ["brain_writes", LAUNCH], ["answer", LAUNCH, ANOTHER], ["publish", LAUNCH, PROGRAM]),
  "a deleted fact the brain changed, beside a line that can't be read (#951, item 11)":
    steps(["clear", LAUNCH], ["pull", LAUNCH, READ], ["unreadable", LAUNCH], ["brain_writes", LAUNCH], ["pull", LAUNCH, READ], ["read_list", LAUNCH], ["answer", LAUNCH, YES]),
  "a second value typed and read after the question was shown":
    steps(["type", SUMMARY], ["pull", SUMMARY, READ], ["read_list", SUMMARY], ["type", SUMMARY], ["pull", SUMMARY, READ], ["answer", SUMMARY, YES]),
  "both sides change a value before any question":
    steps(["type", BUDGET], ["brain_writes", BUDGET], ["pull", BUDGET, READ_ALL], ["publish", BUDGET, BY_HAND], ["read_list", BUDGET], ["answer", BUDGET, NO], ["publish", BUDGET, PROGRAM]),
  "an emptied Why the brain changes meanwhile, and the answer puts it back":
    steps(["clear", WHY], ["pull", WHY, READ], ["brain_writes", WHY], ["pull", WHY, READ], ["publish", WHY, PROGRAM], ["read_list", WHY], ["answer", WHY, YES], ["publish", WHY, BY_HAND]),
  "an emptied Name and an emptied Summary, and the answer is another value":
    steps(["clear", SUMMARY], ["clear", NAME], ["pull", SUMMARY, READ], ["publish", SUMMARY, PROGRAM], ["read_list", SUMMARY], ["answer", SUMMARY, ANOTHER], ["publish", SUMMARY, PROGRAM]),
  "a value typed after the pull, before an agent writes by hand":
    steps(["brain_writes", SUMMARY], ["pull", SUMMARY, READ], ["publish", SUMMARY, TYPED_BEFORE_HAND]),
  "a value typed while the program waits on a 429":
    steps(["brain_writes", SUMMARY], ["pull", SUMMARY, READ], ["publish", SUMMARY, PROGRAM_WAITS]),
  "a fact typed where nothing was published and taken out again, while the brain writes its own (seed 7059)":
    steps(["pull", LAUNCH, READ_ALL], ["brain_drops", LAUNCH], ["publish", LAUNCH, PROGRAM], ["brain_writes", LAUNCH], ["type", LAUNCH], ["clear", LAUNCH], ["pull", LAUNCH, READ], ["publish", LAUNCH, PROGRAM]),
};

const ON: readonly Told[] = [["pull", SUMMARY, READ_ALL], ["switch", SUMMARY], ["pull", SUMMARY, READ_ALL]];
const TAKEN_IN: Readonly<Record<string, Step[]>> = {
  "five come in by themselves, and one undo puts them all back":
    steps(...ON, ["type", BUDGET], ["type_many", LAUNCH, FOUR_MORE], ["pull", BUDGET, READ], ["undo", BUDGET, ALL_OF_IT], ["publish", BUDGET, PROGRAM]),
  "one of several goes back, and then the rest":
    steps(...ON, ["type", SUMMARY], ["type", BUDGET], ["pull", BUDGET, READ], ["undo", BUDGET, ONE_OF_IT], ["publish", BUDGET, BY_HAND], ["pull", BUDGET, READ], ["undo", BUDGET, ALL_OF_IT]),
  "more than five are asked, and a yes to them has its undo":
    steps(...ON, ["type_many", SUMMARY, SEVEN], ["pull", SUMMARY, READ], ["read_list", SUMMARY], ["answer", SUMMARY, YES], ["undo", SUMMARY, ALL_OF_IT]),
  "an undo after a later change asks, and goes on with a yes":
    steps(...ON, ["type", SUMMARY], ["pull", SUMMARY, READ], ["brain_writes", SUMMARY], ["undo", SUMMARY, ALL_ANYWAY], ["publish", SUMMARY, PROGRAM]),
  "an undo while the person types something else in Notion":
    steps(...ON, ["type", SUMMARY], ["pull", SUMMARY, READ], ["type", SUMMARY], ["undo", SUMMARY, ALL_OF_IT], ["publish", SUMMARY, PROGRAM], ["pull", SUMMARY, READ]),
  "an edit a scheduled run found comes in at the next session":
    steps(...ON, ["type", SUMMARY], ["pull", SUMMARY, NOBODY_THERE], ["pull", SUMMARY, READ]),
  "the switch goes on in the middle: what was asked stays asked, and the next edit comes in":
    steps(["type", SUMMARY], ["pull", SUMMARY, READ_ALL], ["switch", SUMMARY], ["pull", SUMMARY, READ], ["type", BUDGET], ["pull", SUMMARY, READ], ["read_list", SUMMARY], ["answer", SUMMARY, YES]),
  "the brain arrives at the typed value, the answer is another one, and the undo gives back what the brain had by then":
    steps(...ON, ["type", WHY], ["pull", WHY, NOBODY_THERE], ["brain_agrees", WHY], ["read_list", WHY], ["answer", WHY, ANOTHER], ["undo", WHY, ALL_OF_IT]),
  "an undo beside a question about another fact of the same project says what Notion still has":
    steps(...ON, ["type", BUDGET], ["clear", LAUNCH], ["pull", BUDGET, READ], ["undo", BUDGET, ALL_OF_IT]),
  "an undo after a newer value was typed there and read says what Notion still has":
    steps(...ON, ["type", SUMMARY], ["pull", SUMMARY, READ], ["type", SUMMARY], ["pull", SUMMARY, NOBODY_THERE], ["undo", SUMMARY, ALL_ANYWAY]),
  "of what a scheduled run found one is answered, and the other waits for its own answer":
    steps(...ON, ["type", SUMMARY], ["type", BUDGET], ["pull", SUMMARY, NOBODY_THERE], ["read_list", SUMMARY], ["answer", SUMMARY, ONLY_ONE], ["pull", SUMMARY, READ]),
  "seven a scheduled run found are asked, and none comes in later by itself":
    steps(...ON, ["type_many", SUMMARY, SEVEN], ["pull", SUMMARY, NOBODY_THERE], ["pull", SUMMARY, READ], ["read_list", SUMMARY], ["answer", SUMMARY, ONLY_ONE], ["pull", SUMMARY, READ], ["pull", SUMMARY, READ_ALL]),
  "what was typed before the switch is asked, also when no run had read it":
    steps(["pull", SUMMARY, READ_ALL], ["type", SUMMARY], ["switch", SUMMARY], ["type", BUDGET], ["pull", SUMMARY, READ], ["type", BUDGET], ["pull", SUMMARY, READ]),
  "others could edit for a while, and no sync ran meanwhile: what was typed then is asked, and the next edit comes in":
    steps(...ON, ["share", SUMMARY], ["type", ROLE], ["share", SUMMARY], ["pull", SUMMARY, READ], ["read_list", ROLE], ["answer", ROLE, YES], ["type", SUMMARY], ["pull", SUMMARY, READ]),
  "a Lifecycle alone comes in, the run is cut, and the next reply lists it":
    steps(...ON, ["lifecycle", SUMMARY, REVIEWED_NOW], ["pull", SUMMARY, CUT_LATE], ["undo", SUMMARY, ALL_OF_IT]),
  "a run is cut before it has written much, and the same command lists what came in":
    steps(...ON, ["type", SUMMARY], ["pull", SUMMARY, CUT_EARLY], ["undo", SUMMARY, ALL_OF_IT]),
  "a value whose source was excluded since doesn't come back":
    steps(...ON, ["type", BUDGET], ["type", ROLE], ["pull", BUDGET, READ], ["exclude", BUDGET]),
  "what takes something away is asked":
    steps(...ON, ["clear", LAUNCH], ["clear", WHY], ["pull", LAUNCH, READ], ["read_list", LAUNCH], ["answer", LAUNCH, YES], ["undo", LAUNCH, ALL_OF_IT]),
  "a question whose text couldn't be read for a while is asked again, and doesn't come in by itself":
    steps(...ON, ["type_many", SUMMARY, SEVEN], ["pull", SUMMARY, READ], ["unreadable", SUMMARY], ["pull", SUMMARY, READ], ["unreadable", SUMMARY], ["pull", SUMMARY, READ]),
};
const HAPPENS: Readonly<Record<string, readonly string[]>> = {
  "five come in by themselves, and one undo puts them all back": ["came in by itself", "an undo of all"],
  "one of several goes back, and then the rest": ["an undo of one", "an undo of all"],
  "more than five are asked, and a yes to them has its undo": ["came in with a yes", "an undo of all"],
  "an undo after a later change asks, and goes on with a yes": ["an undo asked first"],
  "an edit a scheduled run found comes in at the next session": ["a scheduled run queued an edit", "a queued edit came in"],
  "the switch goes on in the middle: what was asked stays asked, and the next edit comes in": ["came in by itself", "came in with a yes"],
  "others could edit for a while, and no sync ran meanwhile: what was typed then is asked, and the next edit comes in": ["came in with a yes", "came in by itself"],
  "what takes something away is asked": ["came in with a yes"],
  "a Lifecycle alone comes in, the run is cut, and the next reply lists it": ["a command was cut", "an undo of all"],
  "a value whose source was excluded since doesn't come back": ["an undo met an excluded value"],
};

const [LEARNED, PROMOTED, AT_THE_TOP] = [7, 4, 1];
const ITS_PROJECT = 4;
const [TAKE_IT, LEAVE_IT, NO_ANSWER] = [1, 8, 12];
const [WRITES_IT, TYPED_WHILE_IT_LOOKS] = [2, 4];
const ON_A_PAGE: Readonly<Record<string, { told: Step[]; happens: readonly string[] }>> = {
  "a line is taken in as a source, and stays when the brain writes its page again":
    { told: steps(["line", SUMMARY, LEARNED], ["pull", SUMMARY, TAKE_IT], ["brain_text", SUMMARY, LEARNED], ["publish", SUMMARY, WRITES_IT], ["pull", SUMMARY, READ_ALL]), happens: ["a line came in as a source", "a page was left at write"] },
  "a line goes into the text that is the person's own":
    { told: steps(["line", SUMMARY, PROMOTED], ["pull", SUMMARY, TAKE_IT]), happens: ["a line came into a document"] },
  "a refused line stays on the page, and isn't asked about again":
    { told: steps(["line", SUMMARY, AT_THE_TOP], ["pull", SUMMARY, LEAVE_IT], ["brain_text", SUMMARY, LEARNED], ["publish", SUMMARY, WRITES_IT], ["pull", SUMMARY, READ_ALL]), happens: ["a line stayed only in Notion", "a page was left at write"] },
  "a line nobody answered for, or typed while the agent looks, is on the page after the write":
    { told: steps(["line", SUMMARY, LEARNED], ["pull", SUMMARY, NO_ANSWER], ["brain_text", SUMMARY, LEARNED], ["publish", SUMMARY, TYPED_WHILE_IT_LOOKS], ["pull", SUMMARY, TAKE_IT]), happens: ["a page was left at write", "a line came in as a source"] },
  "a scheduled run finds a line, the brain writes the page, and the next session asks":
    { told: steps(["line", SUMMARY, LEARNED], ["pull", SUMMARY, NOBODY_THERE], ["brain_text", SUMMARY, LEARNED], ["publish", SUMMARY, WRITES_IT], ["pull", SUMMARY, TAKE_IT]), happens: ["a page was left at write", "a line came in as a source"] },
  "a line no run had read, and the brain writes only the page's project: the next session asks":
    { told: steps(["pull", SUMMARY, READ_ALL], ["line", SUMMARY, PROMOTED], ["brain_text", SUMMARY, ITS_PROJECT], ["publish", SUMMARY, WRITES_IT], ["pull", SUMMARY, TAKE_IT]), happens: ["a line came into a document"] },
  "a scheduled run finds a line, nothing else happens, and the next session asks":
    { told: steps(["pull", SUMMARY, READ_ALL], ["line", SUMMARY, LEARNED], ["pull", SUMMARY, NOBODY_THERE], ["pull", SUMMARY, NOBODY_THERE], ["pull", SUMMARY, TAKE_IT]), happens: ["a line came in as a source"] },
  "a page with a picture keeps its text":
    { told: steps(["picture", SUMMARY, LEARNED], ["line", SUMMARY, LEARNED], ["pull", SUMMARY, READ], ["brain_text", SUMMARY, LEARNED], ["publish", SUMMARY, WRITES_IT]), happens: ["a page was left at stays"] },
  "a page nobody typed on is replaced":
    { told: steps(["pull", SUMMARY, READ], ["brain_text", SUMMARY, LEARNED], ["publish", SUMMARY, WRITES_IT]), happens: ["a page was left at replace"] },
};

const [SIGNS_ONLY, TYPED_BEFORE, THE_BRAINS] = [1, 2, 3].map((kind) => LEARNED + kind * 64) as [number, number, number];
const [TAKE_IT_CUT, TAKE_IT_TWICE] = [TAKE_IT + 128, TAKE_IT + 256];
const THE_SAME_WORDS: typeof ON_A_PAGE = {
  "a line of signs alone is asked about, and comes in once when the answer is cut and given again":
    { told: steps(["line", SUMMARY, SIGNS_ONLY], ["pull", SUMMARY, TAKE_IT_CUT], ["brain_text", SUMMARY, LEARNED], ["publish", SUMMARY, WRITES_IT], ["pull", SUMMARY, READ_ALL]), happens: ["an answer was cut", "a line came in as a source", "a page was left at write"] },
  "a copy of the brain's own line is asked about, and comes in once when the answer is given twice":
    { told: steps(["line", SUMMARY, THE_BRAINS], ["pull", SUMMARY, TAKE_IT_TWICE]), happens: ["an answer was given twice", "a line came in as a source"] },
  "the same line typed twice is two lines of one question":
    { told: steps(["line", SUMMARY, LEARNED], ["line", SUMMARY, TYPED_BEFORE], ["pull", SUMMARY, TAKE_IT]), happens: ["a line came in as a source"] },
  "a copy of the brain's line goes into the person's own text once, when the answer is cut and given again":
    { told: steps(["line", SUMMARY, THE_BRAINS - LEARNED + PROMOTED], ["pull", SUMMARY, TAKE_IT_CUT]), happens: ["an answer was cut", "a line came into a document"] },
};

after(removeTemplate);

for (const [name, { told, happens }] of Object.entries({ ...ON_A_PAGE, ...THE_SAME_WORDS })) test(`on a document's page: ${name}`, async () => {
  happened.clear();
  for (const settles of [false, true]) {
    const failed = await play(told, AS_TOLD, settles);
    assert.equal(failed, null, failed === null ? "" : `${failed.message}\n  ${failed.said.join("\n  ")}`);
    assert.deepEqual(happens.filter((what) => !happened.has(what)), [], JSON.stringify([...happened]));
  }
});

test("a person and the brain on a document's page: every line typed is there, was replaced by the person, or was named to them", async () => {
  const failure = await firstFailure(Array.from({ length: Number(process.env.UB_SEEDS ?? 8) }, (_, index) => index + 1), AS_TOLD, documentSequence);
  assert.equal(failure, null, failure === null ? "" : report(failure));
});

for (const [name, told] of Object.entries(STORIES)) test(name, async () => {
  const failed = await play(told, AS_TOLD);
  assert.equal(failed, null, failed === null ? "" : `${failed.message}\n  ${failed.said.join("\n  ")}`);
});

for (const [name, told] of Object.entries(TAKEN_IN)) test(`with the switch on: ${name}`, async () => {
  happened.clear();
  const failed = await play(told, AS_TOLD);
  assert.equal(failed, null, failed === null ? "" : `${failed.message}\n  ${failed.said.join("\n  ")}`);
  assert.deepEqual((HAPPENS[name] ?? []).filter((what) => !happened.has(what)), [], JSON.stringify([...happened]));
});

test("a person, the brain and Notion against each other: nothing typed is lost, and nothing comes in that wasn't shown", async () => {
  const failure = await firstFailure(Array.from({ length: Number(process.env.UB_SEEDS ?? 8) }, (_, index) => index + 1), AS_TOLD);
  assert.equal(failure, null, failure === null ? "" : report(failure));
  if (process.env.UB_SEEDS === undefined) return;
  assert.deepEqual(["came in by itself", "came in with a yes", "an undo of all", "a scheduled run queued an edit"].filter((what) => !happened.has(what)), [], "enough seeds play every way in and back");
});

test("the tasks given to an AI, among the edits: two agents, a chat app, a cut, and a person who changes a status while it is written", async () => {
  happened.clear();
  const failure = await firstFailure(Array.from({ length: Number(process.env.UB_SEEDS ?? 4) }, (_, index) => index + 1), AS_TOLD, tasksOf);
  assert.equal(failure, null, failure === null ? "" : report(failure));
  const expected = ["a task was taken", "a task was left", "a task was finished", "a chat app took a task", "the person changed a task while it was written", "a task's command was cut", "Notion couldn't be reached for a task"];
  assert.deepEqual(expected.filter((what) => !happened.has(what)), [], JSON.stringify([...happened]));
});

for (const [name, seed, tasks, says] of [
  ["an agent writes a status without looking", 11, { ...TASKS_AS_TOLD, looksFirst: false }, /which the person had just changed/],
  ["an agent closes its own work", 5, { ...TASKS_AS_TOLD, finishesIn: "done" }, /the person never said so/],
  ["an agent takes a task again and doesn't say what it read", 120, { ...TASKS_AS_TOLD, saysWhatItSaw: false }, /was finished, nobody changed it, and it is in/],
  ["an agent takes what is in Doing", 5, { ...TASKS_AS_TOLD, leavesDoing: false }, /nobody said to/],
] as Array<[string, number, TaskHands, RegExp]>) test(`a planted fault is caught in a task: ${name}`, async () => {
  const failed = await play(tasksOf(seed), { skill: "as_told", tasks });
  assert.match(failed?.message ?? "nothing was caught", says);
});

test("a task starts with no question only on a process that says what the person approved", async () => {
  const failure = await firstFailure(Array.from({ length: Number(process.env.UB_SEEDS ?? 4) }, (_, index) => index + 1), AS_TOLD, processesOf);
  assert.equal(failure, null, failure === null ? "" : report(failure));
  const expected = ["a process was approved", "a process was followed", "a process was agreed", "a process changed while it was shown", "a process changed only how it looks", "a process's session was cut", "Notion couldn't be reached for a process"];
  assert.deepEqual(expected.filter((what) => !happened.has(what)), [], JSON.stringify([...happened]));
});

for (const [name, seed, hand, says] of [
  ["an agent goes by an earlier reading of the page", 2, "readsFirst", /doesn't say what the person approved/],
  ["an agent approves because the page says it is approved", 2, "asksFirst", /the person never said so/],
  ["an agent approves a text that changed after it was shown", 2, "asksAgain", /words the person wasn't shown/],
] as Array<[string, number, keyof ProcessHands, RegExp]>) test(`a planted fault is caught in a process: ${name}`, async () => {
  const failed = await play(processesOf(seed), { skill: "as_told", processes: { ...PROCESSES_AS_TOLD, [hand]: false } });
  assert.match(failed?.message ?? "nothing was caught", says);
});

test("work tied to an Area moves to its folder's Factory: cut anywhere, with an AI at work and a person who types, nothing is lost or doubled", async () => {
  const failure = await firstFailure(Array.from({ length: Number(process.env.UB_SEEDS ?? 5) }, (_, index) => index + 1), AS_TOLD, movesOf);
  assert.equal(failure, null, failure === null ? "" : report(failure));
  const expected = ["work was moved", "work was left", "a move was cut", "a move was cut at Notion", "an AI brought its work back", "a write on work that wasn't moved was refused", "the person changed a task during a move", "the person changed the old page's settings"];
  assert.deepEqual(expected.filter((what) => !happened.has(what)), [], JSON.stringify([...happened]));
});

for (const [name, seed, hand, says] of [
  ["an agent moves work after a no", 7, "asksFirst", /the person never said yes/],
  ["an agent makes the Factory's row without looking for the one it made before the cut", 9, "looksForTheRow", /is 2 Factories/],
  ["an agent moves the record before the tasks, and is cut", 2, "recordsLast", /isn't connected, or the old page still says/],
  ["an agent takes a task out of another Factory", 1, "leavesOthers", /was in another Factory, and the move took it/],
  ["an agent writes the Factory without looking again", 1, "looksBeforeWriting", /was in another Factory, and the move took it/],
  ["an agent sends the whole task and not only its Factory", 2, "setsOnlyTheFactory", /was written over with/],
  ["an agent sets the Area's Workflow to Standard", 1, "leavesTheOldPage", /the Area's own settings are/],
  ["an agent doesn't read what the person set on the old page", 4, "readsTheOldPage", /"logging":"full".*the space says .*"logging":"tasks_only"/],
  ["an agent leaves finished work on Doing in a space with To review", 1, "mapsReview", /"review":"Doing"}, and the space says .*"review":"To review"/],
  ["an agent takes a move cut after the record for a finished one", 6, "takesItUpAgain", /has 0 overviews|doesn't say that it is a Factory/],
  ["an agent publishes from work that stays paused", 2, "waitsWhilePaused", /stays paused, and a session published from it/],
] as Array<[string, number, keyof MoveHands, RegExp]>) test(`a planted fault is caught in a move: ${name}`, async () => {
  const failed = await play(movesOf(seed), { skill: "as_told", moves: { ...MOVES_AS_TOLD, [hand]: false } });
  assert.match(failed?.message ?? "nothing was caught", says);
});

const LATE = STORIES["a second value typed and read after the question was shown"]!;

const FAULTS: ReadonlyArray<readonly [name: string, hands: Hands, told: Step[], says: RegExp]> = [
  ["an agent writes by hand without looking", { skill: "blind" }, STORIES["a value typed after the pull, before an agent writes by hand"]!, /by hand, wrote brain 0 over typed 2/],
  ["what came in isn't said", { skill: "as_told", reply: () => null }, TAKEN_IN["an edit a scheduled run found comes in at the next session"]!, /undo 1 holds what came in, and no reply listed it/],
  ["a yes doesn't say which list it is for", { skill: "as_told", answer: ({ list: _list, ...input }) => input }, LATE, /went from .* to typed 3, which nobody was shown/],
  ["a render sends a value whose question waits", { skill: "blind", render: (items) => items.map((item) => item.type === "project" ? { ...item, properties: { ...item.properties, Summary: { type: "rich_text", value: "brain 2" } } } : item) }, steps(["type", SUMMARY], ["pull", SUMMARY, READ], ["brain_writes", SUMMARY], ["brain_writes", BUDGET], ["publish", SUMMARY, BY_HAND]), /wrote brain 2 over typed 0/],
  ["a publication records a value it left in Notion as if it had written it", { skill: "as_told", record: (records) => records.map((record) => ({ ...record, published: { ...record.published, Summary: "typed 2" } })) }, steps(["brain_writes", SUMMARY], ["pull", SUMMARY, READ], ["publish", SUMMARY, TYPED_BEFORE_HAND], ["pull", SUMMARY, READ], ["publish", SUMMARY, BY_HAND]), /sends brain 0 for Summary, where a run had read typed 2/],
];

test("a planted fault is caught: an agent replaces a document's page without keeping the person's line", async () => {
  const failed = await play(ON_A_PAGE["a refused line stays on the page, and isn't asked about again"]!.told, { skill: "as_told", replaces: (reply) => ({ ...reply, do: "replace" }) });
  assert.match(failed?.message ?? "nothing was caught", /"Typed 0\.", which the person typed in Kiln notes, is gone from the page, and nobody was told/);
});

for (const [name, hands, told, says] of FAULTS) test(`a planted fault is caught: ${name}`, async () => {
  const failed = await play(told, hands);
  assert.match(failed?.message ?? "nothing was caught", says);
});

test("a failure that doesn't come back is reported as it was seen, with no search for a shorter one (#951, item 72)", async () => {
  const steps = sequence(4);
  let played = 0;
  const failure = await shortest(4, steps, { message: "brain sync apply ended with 1", said: ["the person types typed 1 in Role"], taken: 9 }, async () => { played += 1; return null; });
  assert.deepEqual([failure.once, failure.steps.length, played], [true, 9, 1]);
  assert.match(report(failure), /^seed 4: brain sync apply ended with 1\nIt failed once: played again, the same sequence passed:\n {2}100:pull[^]*What happened:\n {2}the person types typed 1 in Role$/);
  const other = await shortest(4, steps, { message: "brain sync apply ended with 1", said: [], taken: 9 }, async () => ({ message: "the row was written over a value", said: [], taken: 3 }));
  assert.match(report(other), /^seed 4: brain sync apply ended with 1\nPlayed again, the same sequence failed in another way: the row was written over a value\nThe sequence:\n {2}100:pull/);
});

test("a failure gives its seed and the shortest sequence", async () => {
  const failure = await firstFailure([3, 4, 5, 6], { skill: "blind" });
  assert.ok(failure !== null, "four seeds of an agent that doesn't look, and none caught");
  assert.ok(failure.steps.length < 8, report(failure));
  assert.match(report(failure), /^seed \d+: .*over.*\nThe shortest sequence:\n {2}\d+:/);
});
