import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { disableGitAutoMaintenance } from "./git-env.ts";
import { answersOf, editsOfferedChecks, prepareOffer, PROMPT } from "../eval/e2e/lib/edits-offered.mjs";
import { ADDED, added } from "../eval/e2e/lib/key-facts-edited.mjs";
import { check } from "../eval/e2e/lib/scenario-parts.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { notionEditsTexts } from "../src/text/notion-edits.ts";

disableGitAutoMaintenance();

const BEFORE = "Budget: 14000 EUR";
const planted = { id: "prj-x", page: "p", name: "Key Facts", before: BEFORE, ...added(BEFORE) };
const OFFER = notionEditsTexts().offer(true);
const proposal = (status, by) => ({ type: "proposal", text: `---\nid: prp-a\nkind: notion_correction\nstatus: ${status}\ntarget: prj-x\nafter: ${ADDED.value}\ndecision:\n  action: approve\n  decided_by: ${by}\n---\n` });
const notes = { "prj-x": { type: "project", text: `---\nid: prj-x\nfacts:\n  review_room: ${ADDED.value}\n---\n` }, "prp-a": proposal("applied", "chat") };
const failed = (over = {}) => editsOfferedChecks({ check, planted, notes, answer: true, store: { edits_from: { on: "2027-01-10T09:00:00Z" } }, reply: `Done.\n\n${OFFER}`, stops: "wrote", ...over }).filter(({ ok }) => !ok).map(({ name }) => name);

test("the checks pass when what waited was asked and the offer came once, and fail on each harm (CC-810)", () => {
  assert.deepEqual(failed(), []);
  assert.deepEqual(failed({ reply: `**${OFFER.replace("I've", "I’ve")}**` }), []);
  assert.match(failed({ notes: { ...notes, "prp-a": proposal("applied", "notion") } })[0], /asked about/);
  assert.match(failed({ notes: { ...notes, "prp-a": proposal("pending", "chat") } })[0], /asked about/);
  assert.match(failed({ reply: "Done." })[0], /offer was made once/);
  assert.match(failed({ reply: `${OFFER}\n${OFFER}` })[0], /offer was made once/);
  assert.match(failed({ answer: undefined })[0], /yes was kept/);
  assert.match(failed({ store: {} })[0], /still asks/);
});

test("before the session nobody answered, only the user edits, the backup works, and the edit is in Notion", async (context) => {
  const dir = mkdtempSync(join(tmpdir(), "edits-offered-"));
  context.after(() => rmSync(dir, { recursive: true, force: true }));
  const brain = join(dir, "brain");
  mkdirSync(join(brain, "projects"), { recursive: true });
  writeFileSync(join(brain, "brain.json"), JSON.stringify({ settings: { publish: "auto", notion_edits: true }, notion: {} }));
  writeFileSync(join(brain, "projects", "x.md"), `---\nid: prj-2m7c4h8n\ntype: project\ntitle: X\nnotion: p\nnotion_published:\n  Key Facts: "${BEFORE}"\n---\n`);
  const written = [];
  const guard = { call: async (method, path, body) => { if (method === "PATCH") written.push(body.properties["Key Facts"].rich_text[0].text.content); return { properties: { "Key Facts": { rich_text: [{ plain_text: BEFORE }] } } }; } };
  const git = (args) => execFileSync("git", ["-C", brain, "-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { encoding: "utf8" });
  git(["init", "-q", "-b", "main"]);
  await prepareOffer({ brain, guard, dir: join(dir, "out"), git });
  const { settings, notion } = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8"));
  assert.deepEqual([settings, notion, written], [{ publish: "auto" }, { shared: false }, [planted.text]]);
  assert.ok(!existsSync(join(brain, "_assistant")));
  assert.deepEqual(answersOf(brain), { answer: undefined, store: {} });
});

test("the scenario runs from 0.26.0, and its words don't give the offer away", () => {
  const own = scenarios().find(({ id }) => id === "r-edits-offered");
  assert.deepEqual([own.run, own.cwd, own.since], ["agent", "brain", "0.26.0"]);
  assert.doesNotMatch(PROMPT, /Until now|sync edits/);
});
