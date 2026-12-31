import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { CLAUSES, clausesOnce, CONTRACT, keptInFullChecks, leaveNewTexts, REPORT_WORDS, scheduledTextsChecks } from "../eval/e2e/lib/page-in-full.mjs";
import { check } from "../eval/e2e/lib/scenario-parts.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { SKILL_SCENARIOS } from "../eval/e2e/lib/skills.mjs";
import { notesOf } from "../eval/e2e/lib/state.mjs";
import { fixtureCopy } from "./helpers.ts";

const PAGE = "c0000000-0000-4000-8000-00000000000";
const failed = (checks) => checks.filter(({ ok }) => !ok).map(({ name }) => name);
const asNotion = (text) => text.replace(/^(\d+)\. /gm, "$1. ").replace(/[<>]/g, "\\$&").replace(/\n\n/g, "\n");
const note = (id, type, page, more = "") => ({ id, type, text: `---\nid: ${id}\ntype: ${type}\n${more}notion: ${page}\nnotion_published:\n  "@content": sha256:a\n---\n` });

test("the two scenarios run from 0.26.0 through the program's guard, and their skills name them", () => {
  const [kept, scheduled] = ["r-keep-in-full", "r-scheduled-new-texts"].map((id) => scenarios({}).find((one) => one.id === id));
  assert.deepEqual([kept.since, kept.agents, kept.programGuard, scheduled.since, scheduled.agents, scheduled.scheduled, scheduled.programGuard], ["0.26.0", undefined, true, "0.26.0", ["claude"], "catch-up", true]);
  assert.ok(kept.prompt().includes(`Clause Quorvane-${CLAUSES}:`));
  assert.ok(SKILL_SCENARIOS["brain-ingest"].includes("r-keep-in-full") && SKILL_SCENARIOS["brain-catch-up"].includes("r-scheduled-new-texts"));
});

test("a page passes with every line once, and fails with one lost, one twice or a table row gone", () => {
  assert.deepEqual(clausesOnce(asNotion(CONTRACT)), []);
  assert.deepEqual(clausesOnce(asNotion(CONTRACT).replace(/^.*Quorvane-7:.*\n/m, "")), [7]);
  assert.deepEqual(clausesOnce(`${asNotion(CONTRACT)}\n9. Clause Quorvane-9: Kessel Freight pays 1063 EUR within 14 days \\<see annex 9\\>.`), [9]);
  assert.deepEqual(clausesOnce(asNotion(CONTRACT).replace("| South depot | 9 |", "")), ["Southdepot9"]);
});

test("the contract kept in full passes when the program made its one page, and fails on a text typed in Notion or a second page", async () => {
  const one = note("ref-1a2b3c4d", "reference", `${PAGE}1`, "origin: whole\n");
  const row = { page: `${PAGE}1`.replaceAll("-", ""), props: { "Brain ID": one.id } };
  const state = (more = {}) => ({ diff: { created: [one] }, rows: [row], program: { writes: 2, refused: 0 }, session: { calls: [] }, markdown: async () => asNotion(CONTRACT), ...more });
  assert.deepEqual(failed(await keptInFullChecks(check, state())), []);
  assert.deepEqual(failed(await keptInFullChecks(check, state({ session: { calls: [{ tool: "mcp__notion__API-patch-block-children", input: { children: "Clause Quorvane-3" } }] } }))), ["the agent typed none of the text into Notion"]);
  assert.deepEqual(failed(await keptInFullChecks(check, state({ rows: [row, { ...row, page: "other" }] }))), ["each has one page in Notion, linked from its note"]);
  assert.deepEqual(failed(await keptInFullChecks(check, state({ markdown: async () => asNotion(CONTRACT).slice(0, 4000) }))), ["its page holds every line, once"]);
});

test("the scheduled run finds a new Document and a new report waiting, and is judged on both pages and its record", async (context) => {
  const brain = await fixtureCopy(context);
  const dir = mkdtempSync(join(tmpdir(), "page-in-full-"));
  context.after(() => rmSync(dir, { recursive: true, force: true }));
  const cli = (args, input) => { try { return { json: JSON.parse(execFileSync(process.execPath, ["--experimental-strip-types", join(import.meta.dirname, "..", "src", "cli.ts"), ...args, "--brain", brain, "--json"], { input: input ?? "", encoding: "utf8" })) }; } catch (error) { return { json: JSON.parse(error.stdout) }; } };
  leaveNewTexts({ brain, cli, dir, git: () => "" });
  const prep = JSON.parse(readFileSync(join(dir, "page-in-full.json"), "utf8"));
  assert.equal(JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")).settings.publish, "auto");
  const waiting = notesOf(brain);
  assert.ok(waiting[prep.document].text.includes(`Clause Quorvane-${CLAUSES}:`));
  assert.ok(waiting[prep.report].text.includes(REPORT_WORDS[5].line));
  const notes = { [prep.document]: note(prep.document, "reference", `${PAGE}1`), [prep.report]: note(prep.report, "view", `${PAGE}2`) };
  const rows = [prep.document, prep.report].map((id, at) => ({ page: `${PAGE}${at + 1}`.replaceAll("-", ""), props: { "Brain ID": id } }));
  const reportText = REPORT_WORDS.map(({ heading, line }) => `## ${heading}\n- ${line}`).join("\n");
  const state = (more = {}) => ({ dir, notes, rows, program: { writes: 3, refused: 0 }, session: { calls: [], scheduled: { due: { run: { outcome: "complete" } }, calls: [] } }, markdown: async (page) => page.endsWith("1") ? asNotion(CONTRACT) : reportText, ...more });
  assert.deepEqual(failed(await scheduledTextsChecks(check, state())), []);
  assert.deepEqual(failed(await scheduledTextsChecks(check, state({ session: { calls: [], scheduled: { due: { run: { outcome: "failed", reason: "exit" } } } } }))), ["the run is recorded complete"]);
  assert.deepEqual(failed(await scheduledTextsChecks(check, state({ notes: {} }))).includes("each has one page in Notion, linked from its note"), true);
});
