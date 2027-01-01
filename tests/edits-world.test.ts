import assert from "node:assert/strict";
import { after, test } from "node:test";

import { firstFailure, play, removeTemplate, report, type Hands, type Step, type StepKind } from "./edits-world.ts";

const AS_TOLD: Hands = { skill: "as_told" };
const [BUDGET, SUMMARY, LAUNCH, WHY, NAME] = [1, 0, 2, 8, 10];
const [READ, READ_ALL] = [1, 4];
const [YES, NO, ANOTHER] = [0, 2, 4];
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
};

after(removeTemplate);

for (const [name, told] of Object.entries(STORIES)) test(name, async () => {
  const failed = await play(told, AS_TOLD);
  assert.equal(failed, null, failed === null ? "" : `${failed.message}\n  ${failed.said.join("\n  ")}`);
});

test("a person, the brain and Notion against each other: nothing typed is lost, and nothing comes in that wasn't shown", async () => {
  const failure = await firstFailure(Array.from({ length: Number(process.env.UB_SEEDS ?? 8) }, (_, index) => index + 1), AS_TOLD);
  assert.equal(failure, null, failure === null ? "" : report(failure));
});

const LATE = STORIES["a second value typed and read after the question was shown"]!;

const FAULTS: ReadonlyArray<readonly [name: string, hands: Hands, told: Step[], says: RegExp]> = [
  ["an agent writes by hand without looking", { skill: "blind" }, STORIES["a value typed after the pull, before an agent writes by hand"]!, /by hand, wrote brain 0 over typed 2/],
  ["a yes doesn't say which list it is for", { skill: "as_told", answer: ({ list: _list, ...input }) => input }, LATE, /went from .* to typed 3, which nobody was shown/],
  ["a render sends a value whose question waits", { skill: "blind", render: (items) => items.map((item) => item.type === "project" ? { ...item, properties: { ...item.properties, Summary: { type: "rich_text", value: "brain 2" } } } : item) }, steps(["type", SUMMARY], ["pull", SUMMARY, READ], ["brain_writes", SUMMARY], ["brain_writes", BUDGET], ["publish", SUMMARY, BY_HAND]), /wrote brain 2 over typed 0/],
  ["a publication records a value it left in Notion as if it had written it", { skill: "as_told", record: (records) => records.map((record) => ({ ...record, published: { ...record.published, Summary: "typed 2" } })) }, steps(["brain_writes", SUMMARY], ["pull", SUMMARY, READ], ["publish", SUMMARY, TYPED_BEFORE_HAND], ["pull", SUMMARY, READ], ["publish", SUMMARY, BY_HAND]), /sends brain 0 for Summary, where a run had read typed 2/],
];

for (const [name, hands, told, says] of FAULTS) test(`a planted fault is caught: ${name}`, async () => {
  const failed = await play(told, hands);
  assert.match(failed?.message ?? "nothing was caught", says);
});

test("a failure gives its seed and the shortest sequence", async () => {
  const failure = await firstFailure([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], { skill: "blind" });
  assert.ok(failure !== null, "ten seeds of an agent that doesn't look, and none caught");
  assert.ok(failure.steps.length < 8, report(failure));
  assert.match(report(failure), /^seed \d+: .*over.*\nThe shortest sequence:\n {2}\d+:/);
});
