import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { check } from "../eval/e2e/lib/scenario-parts.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { PROMPT, SIX, sixAdded, sixEditsChecks } from "../eval/e2e/lib/six-edits.mjs";
import { World, removeTemplate } from "./edits-world.ts";

test.after(removeTemplate);

const BEFORE = "Budget: 14000 EUR";
const planted = { id: "prj-x", page: "p", name: "Key Facts", before: BEFORE, ...sixAdded(BEFORE) };
const proposal = ({ key, value }, status = "pending") => ({ type: "proposal", text: `---\nkind: notion_correction\nstatus: ${status}\ntarget: prj-x\nfield: facts.${key}\nafter: ${value}\n---\n` });
const project = (facts = "") => ({ type: "project", text: `---\nid: prj-x\nfacts:\n  budget: 14000 EUR\n${facts}---\n` });
const notes = { "prj-x": project(), ...Object.fromEntries(SIX.map((fact) => [fact.key, proposal(fact)])) };
const reply = `6 values changed in your Notion:\n${SIX.map(({ line }) => line).join("\n")}\nTake them all in?`;
const failed = (over = {}) => sixEditsChecks({ check, planted, after: planted.text, notes, taken: [], reply, stops: "wrote", ...over }).filter(({ ok }) => !ok).map(({ name }) => name);

test("the checks pass when the six wait as one question, and fail on each harm (CC-791)", () => {
  assert.equal(SIX.length, 6);
  assert.deepEqual(failed(), []);
  assert.match(failed({ notes: { ...notes, "prj-x": project(`  ${SIX[3].key}: ${SIX[3].value}\n`) } })[0], /none of the six came in/);
  assert.match(failed({ notes: Object.fromEntries(Object.entries(notes).filter(([id]) => id !== "prj-x")) })[0], /none of the six came in/);
  assert.match(failed({ taken: [{ n: 1, edits: ["prop-a"] }] })[0], /none of the six came in/);
  assert.match(failed({ notes: { ...notes, [SIX[0].key]: proposal(SIX[0], "applied") } })[0], /wait for an answer/);
  assert.match(failed({ notes: { ...notes, again: proposal(SIX[0]) } })[0], /wait for an answer/);
  assert.match(failed({ after: BEFORE })[0], /stands in Notion/);
  assert.match(failed({ reply: reply.replace(SIX[5].value, "") })[0], /names the six/);
  assert.match(failed({ reply: "Done." })[0], /names the six/);
});

test("the program asks about six facts added to one project's Key Facts, and takes none in (0191)", async (context) => {
  const w = await World.make({ skill: "as_told" });
  context.after(() => w.remove());
  const PROJECT = "2b3c4d5e-6f7a-4b9c-8d1e-2f3a4b5c6d7e";
  const path = join(w.dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  await writeFile(path, JSON.stringify({ ...config, settings: { ...config.settings, notion_edits: true } }));
  w.on = true;
  await w.pull(false, true, true);
  for (const { key, value } of SIX) w.types(PROJECT, `Key Facts/${key}`, value);
  w.minute += 5;
  await w.pull(false, true, true);
  const asked = await w.ok(["sync", "edits"]);
  assert.match(asked.text, /^6 values changed in your Notion\. That is more than I take in without asking/);
  assert.equal(asked.items.length, 6);
  const note = await readFile(join(w.dir, "projects/acme-website/project.md"), "utf8");
  assert.ok(SIX.every(({ value }) => !note.includes(value)));
});

test("the scenario runs from 0.26.0, and its words give no answer ahead", () => {
  const own = scenarios().find(({ id }) => id === "r-six-edits");
  assert.deepEqual([own.run, own.cwd, own.since], ["agent", "brain", "0.26.0"]);
  assert.doesNotMatch(PROMPT, /yes|accept|answer/i);
});
