import "./git-env.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { labelsPair, highestOf } from "../src/lib/weekly-labels.ts";
import { area, areaRow, note, project, projectRow, snapshot, task, world } from "./assistant-world.ts";
import { configure, readText, runWeek, withDatabases } from "./weekly-world.ts";

const HEALTH = "area-2m7c4h8n";
const HARBOR = "prj-9x4t1b7e";
const LOG = "log/2026-11.md";
const at = (minutes: number): string => new Date(Date.parse("2026-11-09T08:00:00Z") + minutes * 60_000).toISOString().replace(".000Z", "Z");
const person = (id: string, title: string, twice: boolean) => note({ id, type: "person", title, aliases: twice ? [title.split(" ")[0], title.split(" ")[0]] : [title.split(" ")[0]] });
const PEOPLE = [["per-3h8w2n6c", "Lena Hart"], ["per-8d4f2j6k", "Ivo Brandt"], ["per-5j8r3x6m", "Mira Lund"]] as const;

async function brainWith(context: TestContext) {
  const root = await world(context, [area(HEALTH, "Health", { notion: "a0000000-0000-4000-8000-000000000001" }), project(HARBOR, "Harbor app", HEALTH, { created: "2026-11-03", notion: "b0000000-0000-4000-8000-000000000001" }), ...PEOPLE.map(([id, title], index) => person(id, title, index < 2))]);
  await configure(root, (config) => { withDatabases(config); config.settings = { ...config.settings, cleanup: { auto: "off" } }; });
  const file = (id: string) => join(root, "knowledge/people", `${id}.md`);
  const open = async (index: number, twice: boolean) => {
    const text = await readFile(file(PEOPLE[index]![0]), "utf8");
    const first = PEOPLE[index]![1].split(" ")[0]!;
    await writeFile(file(PEOPLE[index]![0]), text.replace(/^aliases:.*(?:\n[ -].*)*$/m, `aliases: [${twice ? `${first}, ${first}` : first}]`));
  };
  let runs = 0;
  const review = async (): Promise<string[]> => {
    const now = at(runs++ * 30);
    const week = await runWeek(root, snapshot({ as_of: now, areas: [areaRow(1, HEALTH, "Health")], projects: [projectRow(1, HARBOR, "Harbor app", { status: "Active" })], tasks: [task(9, "Sketch the first screen", { projects: ["b0000000-0000-4000-8000-000000000001"] })] }), now);
    assert.equal(week.record?.code, 0, week.record?.stdout ?? "the week was quiet");
    return Object.keys(JSON.parse(await readText(root, "_weekly/state.json")).weeks["2026-W46"].row);
  };
  const git = (...args: string[]) => { const run = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: root, encoding: "utf8" }); assert.equal(run.status, 0, run.stderr); };
  return { root, open, review, git };
}

test("reruns of a week with nothing committed, in a brain with no Git: a label that left the row isn't given again", async (context) => {
  const { root, open, review } = await brainWith(context);
  assert.equal(existsSync(join(root, ".git")), false);
  assert.deepEqual(await review(), ["C1", "C2"]);
  await open(1, false);
  assert.deepEqual(await review(), ["C1"]);
  await open(0, false);
  await open(2, true);
  assert.deepEqual(await review(), ["C3"], "two items left, over two runs");
  assert.match((await readText(root, LOG)).trimEnd().split("\n").at(-1)!, / labels=A0,C3,U0 /);
  const entry = JSON.parse(await readText(root, "_weekly/state.json")).weeks["2026-W46"];
  assert.equal("highest" in entry, false, "0.25.0 refuses a key it doesn't know");
});

test("the runs of 0.25.0 logged no labels: those of each committed version of the review count, and the log's of a later run too", async (context) => {
  const { root, open, review, git } = await brainWith(context);
  git("init", "-q");
  const as025 = async (): Promise<void> => {
    await writeFile(join(root, LOG), (await readText(root, LOG)).replace(/ labels=\S+/g, ""));
    git("add", "-A"); git("commit", "-q", "-m", "week");
  };
  assert.deepEqual(await review(), ["C1", "C2"]);
  await as025();
  await open(1, false);
  assert.deepEqual(await review(), ["C1"]);
  await as025();
  await open(2, true);
  assert.deepEqual(await review(), ["C1", "C3"]);
  await rm(join(root, ".git"), { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  await open(2, false);
  await open(1, true);
  assert.deepEqual(await review(), ["C1", "C4"], "from the log alone");
});

for (const [name, damage] of [
  ["its lines are gone", (log: string) => log.replace(/^.* weekly - .*\n/gm, "")],
  ["a hand edit lowered them", (log: string) => log.replace(/ labels=\S+/g, " labels=A0,C0,U0")],
  ["they can't be read", (log: string) => log.replace(/ labels=\S+/g, " labels=C,2x,C99999999999999999999999")],
] as const) test(`a label isn't given again when the log is damaged: ${name}`, async (context) => {
  const { root, open, review, git } = await brainWith(context);
  git("init", "-q");
  const saved = async (): Promise<void> => {
    const before = await readText(root, LOG);
    assert.notEqual(damage(before), before);
    await writeFile(join(root, LOG), damage(before));
    git("add", "-A"); git("commit", "-q", "-m", "week");
  };
  assert.deepEqual(await review(), ["C1", "C2"]);
  await saved();
  await open(1, false);
  assert.deepEqual(await review(), ["C1"]);
  await saved();
  await open(2, true);
  assert.deepEqual(await review(), ["C1", "C3"]);
});

test("the log's pair names the highest label of each part", () => {
  assert.equal(labelsPair(highestOf(["A2", "A10,C1,U0", "C3"])), "A10,C3,U0");
});
