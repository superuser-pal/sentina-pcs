import "./git-env.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import type { SecureStore } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { committedFixture } from "./fixture-templates.ts";
import { testPackageRoot } from "./helpers.ts";
import { ignoreRuns } from "./pull-fixture.ts";
import { Notion, NotionOnTheWeb } from "./notion-page.ts";

type Json = Record<string, any>;
const PAGE = "6f1e2d3c-4b5a-4987-8a6b-5c4d3e2f1a0b";
const FACTORY = "fac-7k2m9q4x";
const MINE = ["What should happen next here?", "My notes"];
const noStore: SecureStore = {
  available: true,
  async prompt() { return { problem: "empty", copyLeft: null }; },
  async read() { return null; },
  async presence() { return "missing"; },
  async remove() { return { removed: false, message: "" }; },
};

async function world(context: TestContext, { language = "en", publish = "auto", page = true } = {}) {
  const folder = await mkdtemp(join(tmpdir(), "factory-overview-"));
  context.after(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const plan = (text: string): Promise<void> => writeFile(join(folder, "PLAN.md"), text);
  await plan("- [x] Draw the board\n- [ ] Print the cards\n");
  const dir = await committedFixture(context, { message: "factory", edit: (config) => {
    config.modules = { ...config.modules, tasks: true, factories: true };
    config.notion.databases.factories = "a1000000-0000-4000-8000-0000000000fa";
    config.notion.tasks.properties.factory = "Factory";
    config.notion.language = language;
    config.settings = { ...config.settings, language, publish };
    config.factories = [{ id: FACTORY, name: "Workshop kit", path: folder, area: "area-2m7c4h8n", projects: [], plan: ["PLAN.md"], ...(page ? { notion: PAGE, published: { Name: "Workshop kit" } } : {}) }];
  } });
  const git = (...args: string[]): string => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" }).trim();
  await ignoreRuns(dir);
  git("add", ".gitignore");
  git("commit", "-qm", "Ignore the runs");
  const notion = new Notion(PAGE);
  const web = await NotionOnTheWeb.open(context, notion);
  let minute = 0;
  const input = join(folder, "..", `${folder.split(/[\\/]/).at(-1)}.json`);
  context.after(() => rm(input, { force: true }));
  const run = async (args: string[], env: NodeJS.ProcessEnv): Promise<{ code: number; json: Json }> => {
    setInstalledProductRootForTests(await testPackageRoot());
    const out: string[] = [];
    const now = new Date(Date.parse("2026-12-10T09:00:00Z") + minute * 60_000).toISOString().replace(".000Z", "Z");
    const code = await runCli([...args, "--brain", dir, "--now", now, "--json"], { io: { stdout: { write: (text) => out.push(String(text)) }, stderr: { write: () => true } }, env: { PATH: process.env.PATH, ...env }, homeDirectory: folder, secureStore: noStore, notionPace: { sleep: async () => {}, clock: () => 0, interval: 0, timeout: 5000, backoff: [], patience: 60_000 } });
    assert.deepEqual(web.wrong, []);
    return { code, json: JSON.parse(out.join("")) };
  };
  return {
    dir, notion, web, plan, run, git,
    later: (minutes: number): void => { minute += minutes; },
    publish: async (sentence = "A card game.", env: NodeJS.ProcessEnv = { UB_TEST_NOTION_API: web.base }) => {
      await writeFile(input, JSON.stringify({ by: "session", plan: sentence }));
      return run(["factory", "overview", FACTORY, "--input", input, "--publish"], env);
    },
    changed: async (): Promise<boolean> => (await run(["factory", "read", FACTORY], {})).json.data.changed,
    entry: async (): Promise<Json> => JSON.parse(await readFile(join(dir, "brain.json"), "utf8")).factories[0],
  };
}

for (const [language, heading, property] of [["en", "Overview", "Overview as of"], ["es", "Vista general", null]] as const) {
  test(`with the token the program writes the overview at the top of the Factory's page, its date on the row, and records it, ${language} (connected-workflows §9.1)`, async (context) => {
    const w = await world(context, { language });
    for (const name of MINE) w.notion.toggle(PAGE, name, ["Mine."]);
    const first = await w.publish();
    assert.equal(first.code, 0, JSON.stringify(first.json));
    assert.equal(first.json.data.state, "written");
    const [top, ...rest] = w.notion.inside.get(PAGE)!;
    assert.equal(w.notion.lineOf(top!), heading);
    assert.deepEqual(rest.map((id) => w.notion.lineOf(id)), MINE);
    assert.ok(w.notion.text(top!).some((line) => line.includes("Print the cards")), String(w.notion.text(top!)));
    const [[name, value]] = Object.entries(w.web.rows.get(PAGE)!) as [[string, Json]];
    assert.deepEqual(value, { date: { start: "2026-12-10T09:00:00Z", end: null } });
    if (property !== null) assert.equal(name, property);
    else assert.notEqual(name, "Overview as of");
    assert.equal((await w.entry()).overview.as_of, "2026-12-10T09:00:00Z");
    assert.match(w.git("log", "-1", "--format=%s"), /^factory: overview/);
    assert.equal(w.git("status", "--porcelain"), "");
    assert.equal(await w.changed(), false);
  });
}

test("a changed plan changes only its own lines, the same one writes nothing, and what is outside the toggle stays (connected-workflows §9.1)", async (context) => {
  const w = await world(context);
  const notes = w.notion.toggle(PAGE, "My notes", ["Mine."]);
  await w.publish();
  const overview = w.notion.inside.get(PAGE)![0]!;
  const ids = w.notion.ids(overview);
  w.later(60);
  const writes = w.notion.writes.length;
  const same = await w.publish();
  assert.deepEqual([same.json.data.state, same.json.data.unchanged, w.notion.writes.length], ["written", true, writes]);
  await w.plan("- [x] Draw the board\n- [x] Print the cards\n- [ ] Cut the box\n");
  assert.equal(await w.changed(), true);
  assert.equal((await w.publish()).json.data.state, "written");
  const now = w.notion.ids(overview);
  const planLine = [...ids.keys()].find((line) => line.startsWith("Plan:"))!;
  assert.equal(now.get(planLine), ids.get(planLine), "a line that reads the same keeps its block");
  assert.ok([...now.keys()].some((line) => line === "Next: Cut the box"), [...now.keys()].join("\n"));
  assert.equal([...now.keys()].some((line) => line === "Next: Print the cards"), false);
  assert.deepEqual(w.notion.text(notes), ["Mine."]);
});

test("a write cut at any edit records nothing, and the next one ends with each line once (connected-workflows §9.1)", async (context) => {
  const w = await world(context);
  for (const cut of [0, 1, 2]) {
    w.web.writesLeft = cut;
    await w.plan(`- [ ] Cut the box ${cut}\n- [x] Draw the board\n`);
    const stopped = await w.publish();
    assert.deepEqual([stopped.code, stopped.json.data.state], [1, "stopped"], `cut at ${cut}: ${JSON.stringify(stopped.json)}`);
    assert.equal(await w.changed(), true);
    w.web.writesLeft = Infinity;
    w.later(1);
    assert.equal((await w.publish()).json.data.state, "written");
    const lines = w.notion.text(w.notion.inside.get(PAGE)![0]!);
    assert.equal(new Set(lines).size, lines.length, lines.join("\n"));
    assert.equal(w.notion.inside.get(PAGE)!.length, 1);
    w.later(1);
  }
});

test("an edit with no answer waits, then goes on without writing it twice (0146)", async (context) => {
  const w = await world(context);
  let appends = 0;
  w.web.before = ({ edit }) => edit?.do === "append" && ++appends === 2 ? "never arrives" : undefined;
  assert.deepEqual((await w.publish()).json.data.reason, "NO_ANSWER");
  w.later(1);
  assert.deepEqual((await w.publish()).json.data.reason, "RECENT");
  w.later(11);
  assert.equal((await w.publish()).json.data.state, "written");
  const lines = w.notion.text(w.notion.inside.get(PAGE)![0]!);
  assert.equal(new Set(lines).size, lines.length);
});

test("with no token nothing is written or recorded and the reply says why; the plan can still be read (0199)", async (context) => {
  for (const [language, said] of [["en", /No Notion token is saved .* keeps its date/], ["es", /no tiene guardado un token de Notion.*conserva su fecha/]] as const) {
    const w = await world(context, { language });
    const refused = await w.publish("A card game.", {});
    assert.equal(refused.json.error.code, "NOTION_TOKEN_NOT_IN_USE");
    assert.match(refused.json.error.message, said);
    assert.equal(w.notion.writes.length, 0);
    assert.equal((await w.entry()).overview, undefined);
    assert.equal(await w.changed(), true, "the next run that can write it still sees it");
  }
});

test("what stops it before Notion: a scheduled run that may not publish, uncommitted changes, no page, and --written beside it", async (context) => {
  const w = await world(context, { publish: "ask" });
  const waits = await w.publish("A card game.", { UB_TEST_NOTION_API: w.web.base, UB_RUN_JOB: "catch-up" });
  assert.deepEqual([waits.code, waits.json.data.state, waits.json.data.reason], [0, "waits", "PUBLISH_ASK"]);
  await writeFile(join(w.dir, "loose.md"), "Loose.\n");
  assert.equal((await w.publish()).json.error.code, "DIRTY_TREE");
  assert.equal(w.notion.writes.length, 0);
  const none = await world(context, { page: false });
  assert.equal((await none.publish()).json.error.code, "USAGE");
  assert.equal((await none.run(["factory", "overview", FACTORY, "--input", "-", "--publish", "--written", "abc"], {})).json.error.code, "USAGE");
});
