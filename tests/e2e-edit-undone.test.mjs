import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { disableGitAutoMaintenance } from "./git-env.ts";
import { editUndoneChecks, prepareEdit, takenIn } from "../eval/e2e/lib/edit-undone.mjs";
import { ADDED, added, savedEdit } from "../eval/e2e/lib/key-facts-edited.mjs";
import { check } from "../eval/e2e/lib/scenario-parts.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";

disableGitAutoMaintenance();

const BEFORE = "Budget: 14000 EUR";
const planted = { id: "prj-x", page: "p", name: "Key Facts", before: BEFORE, ...added(BEFORE) };
const history = `timeline:\n  - key: review_room\n    value: ${ADDED.value}\n    assessment: superseded\n`;
const note = `---\nid: prj-x\nfacts:\n  budget: 14000 EUR\n${history}---\n`;
const taken = [{ n: 1, notes: [], linked: [], edits: ["prop-a"], undone: true }];
const failed = (over = {}) => editUndoneChecks({ check, planted, after: BEFORE, note, taken, reply: `Taken in: Review room: ${ADDED.value}. To put it back: undo 1. It is back.`, stops: "wrote", ...over }).filter(({ ok }) => !ok).map(({ name }) => name);

test("the check passes when the edit came in and went back, and fails on each harm (CC-768)", () => {
  assert.equal(planted.text, `${BEFORE} · ${ADDED.line}`);
  assert.deepEqual(failed(), []);
  assert.match(failed({ taken: [] })[0], /came in once/);
  assert.match(failed({ taken: [{ ...taken[0], undone: undefined }] })[0], /was undone/);
  assert.match(failed({ note: note.replace("14000 EUR\n", `14000 EUR\n  review_room: ${ADDED.value}\n`) })[0], /doesn't hold/);
  assert.match(failed({ note: note.replace(history, "") })[0], /history keeps/);
  assert.match(failed({ after: planted.text })[0], /as it was before/);
  assert.match(failed({ reply: "Done." })[0], /names the value/);
});

test("before the session the switch is on, only the user edits, the backup works, and the edit is in Notion", async (context) => {
  const dir = mkdtempSync(join(tmpdir(), "edit-undone-"));
  context.after(() => rmSync(dir, { recursive: true, force: true }));
  const brain = join(dir, "brain");
  mkdirSync(join(brain, "projects"), { recursive: true });
  writeFileSync(join(brain, "brain.json"), JSON.stringify({ settings: { publish: "auto" }, notion: { space: "s" } }));
  writeFileSync(join(brain, "projects", "x.md"), `---\nid: prj-2m7c4h8n\ntype: project\ntitle: X\nnotion: p\nnotion_published:\n  Key Facts: "${BEFORE}"\n---\n`);
  const written = [];
  const guard = { call: async (method, path, body) => { if (method === "PATCH") written.push([path, body.properties["Key Facts"].rich_text[0].text.content]); return { properties: { "Key Facts": { rich_text: [{ plain_text: BEFORE }] } } }; } };
  const git = (args) => execFileSync("git", ["-C", brain, "-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { encoding: "utf8" });
  git(["init", "-q", "-b", "main"]);
  await prepareEdit({ brain, guard, dir: join(dir, "out"), git });
  const { settings, notion } = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8"));
  assert.deepEqual([settings, notion], [{ publish: "auto", notion_edits: true }, { space: "s", shared: false }]);
  assert.deepEqual(written, [["/pages/p", planted.text]]);
  assert.equal(git(["rev-parse", "--abbrev-ref", "main@{upstream}"]).trim(), "origin/main");
  assert.deepEqual([savedEdit(join(dir, "out")).before, takenIn(brain)], [BEFORE, []]);
});

test("the scenario runs from 0.26.0", () => {
  const own = scenarios().find(({ id }) => id === "r-edit-undone");
  assert.deepEqual([own.run, own.cwd, own.since], ["agent", "brain", "0.26.0"]);
});
