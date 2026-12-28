import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { firstWeeklyChecks, forgetReviews, openingOf } from "../eval/e2e/lib/first-weekly.mjs";
import scenario from "../eval/e2e/lib/scenarios/1038-r-first-weekly.mjs";
import { area, areaRow, note, project, projectRow, snapshot, task, world } from "./assistant-world.ts";
import { configure, decide, plan, runWeek, withDatabases } from "./weekly-world.ts";

const NOW = "2026-11-09T08:00:00Z";
const LATER = "2026-11-09T09:00:00Z";
const PAGE = "f0000000-0000-4000-8000-000000000001";
const HARBOR = "b0000000-0000-4000-8000-000000000001";
const check = (name, ok, read) => ({ name, ok: Boolean(ok), read });
const failed = (checks) => checks.filter((one) => !one.ok).map((one) => one.name);

test("the first weekly scenario passes on a review whose one action is applied, and names what is missing (CC-613)", async (context) => {
  const root = await world(context, [
    area("area-2m7c4h8n", "Health", { notion: "a0000000-0000-4000-8000-000000000001" }), project("prj-9x4t1b7e", "Harbor app", "area-2m7c4h8n", { created: "2026-11-03", notion: HARBOR }),
    note({ id: "dec-2p9f6h1r", type: "decision", title: "Launch in March", created: "2026-11-04", date: "2026-11-04" }),
    note({ id: "per-3h8w2n6c", type: "person", title: "Lena Hart", aliases: ["Lena", "Lena"] }),
  ]);
  await configure(root, (config) => { withDatabases(config); config.settings = { ...config.settings, cleanup: { auto: "off" } }; });
  const snap = (as_of) => snapshot({ as_of, areas: [areaRow(1, "area-2m7c4h8n", "Health")], projects: [projectRow(1, "prj-9x4t1b7e", "Harbor app")], tasks: [task(9, "Sketch the first screen", { projects: [HARBOR] })] });
  const week = await runWeek(root, snap(NOW), NOW);
  assert.equal(week.record.code, 0, week.record.stdout);
  const path = join(root, week.record.json.data.path);
  await writeFile(path, (await readFile(path, "utf8")).replace("view_kind: weekly_review\n", `view_kind: weekly_review\nnotion: ${PAGE}\n`));
  const { label } = openingOf(await readFile(path, "utf8"));
  assert.equal(label, "C1");

  const read = (status) => firstWeeklyChecks(check, { brain: root, rows: [{ page: PAGE, edited: LATER, props: { "Brain Status": status } }], startedAt: NOW, uncommitted: [] });
  assert.deepEqual(failed(read("New")), ["that action is carried to its end, decided in the chat"]);
  assert.equal((await decide(root, week.proposals[0] ?? JSON.parse(await readFile(join(root, "_weekly/state.json"), "utf8")).weeks["2026-W46"].row.C1.proposal, "approve", LATER)).code, 0);
  assert.deepEqual(failed(read("Done")), []);
  assert.deepEqual(failed(read("New")), ["the week's row is in Notion, and is Done only when nothing in it waits"]);

  const git = (args) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", "-C", root, ...args], { encoding: "utf8" });
  if (!existsSync(join(root, ".git"))) git(["init", "-q"]);
  forgetReviews({ brain: root, git });
  assert.equal(existsSync(path), false);
  assert.equal((await plan(root, snap(LATER), LATER)).json.data.window.first, true);
  assert.deepEqual([scenario.since, scenario.run], ["0.25.0", "agent"]);
});
