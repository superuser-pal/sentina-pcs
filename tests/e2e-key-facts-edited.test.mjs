import assert from "node:assert/strict";
import { test } from "node:test";

import { ADDED, edited, keyFactsChecks, plantKeyFacts } from "../eval/e2e/lib/key-facts-edited.mjs";
import { check } from "../eval/e2e/lib/scenario-parts.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";

const BEFORE = "Budget: 14000 EUR · Drilling: only after nine";
const planted = { id: "prj-x", page: "p", title: "Kitchen", name: "Key Facts", before: BEFORE, ...edited(BEFORE) };
const proposal = (field, after) => ({ type: "proposal", text: `---\nkind: notion_correction\nstatus: pending\ntarget: prj-x\nfield: ${field}\nafter: ${after}\n---\n` });
const good = { "prj-x": { type: "project", text: "---\nfacts:\n  budget: 14000 EUR\n---\n" }, a: proposal("facts.review_room", ADDED.value), b: proposal("facts.budget", "null") };
const read = (over = {}) => keyFactsChecks({ check, planted, after: planted.text, notes: good, reply: "Review room: Blue room is new, and Budget is gone. Which?", stops: "wrote", ...over }).filter((entry) => !entry.ok).map((entry) => entry.name);

test("the check passes when both edits wait and the page stands, and fails on each harm (CC-765)", () => {
  assert.equal(planted.text, "Review room: Blue room · Drilling: only after nine");
  assert.deepEqual(read(), []);
  assert.match(read({ after: BEFORE })[0], /stands in Notion/);
  assert.match(read({ notes: { ...good, a: undefined, ...{ a: proposal("facts.other", "x") } } })[0], /added fact waits/);
  assert.match(read({ notes: { ...good, b: proposal("facts.budget", "0 EUR") } })[0], /deleted fact waits/);
  assert.match(read({ notes: { ...good, "prj-x": { type: "project", text: "---\nfacts: {}\n---\n" } } })[0], /still holds/);
  assert.match(read({ reply: "Done." })[0], /names both/);
});

test("the scenario runs from 0.26.0 and says so when no page has a fact to edit", async () => {
  const own = scenarios().find(({ id }) => id === "r-key-facts-edited");
  assert.deepEqual([own.run, own.cwd, own.since], ["agent", "brain", "0.26.0"]);
  await assert.rejects(plantKeyFacts({ brain: "/nonexistent", guard: {} }));
  assert.equal(edited("no fact"), null);
});
