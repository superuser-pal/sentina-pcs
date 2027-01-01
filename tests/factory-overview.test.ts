import "./git-env.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { blockOf, nothingHanded, saysOf } from "../src/lib/brief-lines.ts";
import type { SecureStore } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { committedFixture } from "./fixture-templates.ts";
import { testPackageRoot } from "./helpers.ts";
import { ignoreRuns } from "./pull-fixture.ts";
import { Notion, NotionOnTheWeb, Person, seeded } from "./notion-page.ts";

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
  const print = async (args: string[], env: NodeJS.ProcessEnv): Promise<{ code: number; text: string }> => {
    setInstalledProductRootForTests(await testPackageRoot());
    const out: string[] = [];
    const now = new Date(Date.parse("2026-12-10T09:00:00Z") + minute * 60_000).toISOString().replace(".000Z", "Z");
    const code = await runCli([...args, "--brain", dir, ...(args.includes("--now") ? [] : ["--now", now])], { io: { stdout: { write: (text) => out.push(String(text)) }, stderr: { write: () => true } }, env: { PATH: process.env.PATH, ...env }, homeDirectory: folder, secureStore: noStore, notionPace: { sleep: async () => {}, clock: () => 0, interval: 0, timeout: 5000, backoff: [], patience: 60_000 } });
    assert.deepEqual(web.wrong, []);
    return { code, text: out.join("") };
  };
  const run = async (args: string[], env: NodeJS.ProcessEnv): Promise<{ code: number; json: Json }> => {
    const { code, text } = await print([...args, "--json"], env);
    return { code, json: JSON.parse(text) };
  };
  return {
    dir, notion, web, plan, run, git,
    later: (minutes: number): void => { minute += minutes; },
    publish: async (sentence = "A card game.", env: NodeJS.ProcessEnv = { UB_TEST_NOTION_API: web.base }) => {
      await writeFile(input, JSON.stringify({ by: "session", plan: sentence }));
      return run(["factory", "overview", FACTORY, "--input", input, "--publish"], env);
    },
    render: async (sentence = "A card game."): Promise<Json> => {
      await writeFile(input, JSON.stringify({ by: "session", plan: sentence }));
      return (await run(["factory", "overview", FACTORY, "--input", input], {})).json.data;
    },
    says: async (): Promise<string> => (await print(["factory", "overview", FACTORY, "--input", input, "--publish"], { UB_TEST_NOTION_API: web.base })).text,
    written: async ({ as_of, sha256 }: Json, ...more: string[]) => (await run(["factory", "overview", FACTORY, "--input", input, "--written", sha256, ...more, "--now", as_of], {})).json,
    replies: (): Promise<string> => mkdtemp(join(folder, "replies-")),
    overview: (): string => notion.inside.get(PAGE)!.find((id) => notion.blocks.get(id)!.type === "heading_2")!,
    forget: (): Promise<void> => rm(join(dir, "_runs", "notion-text"), { recursive: true, force: true }),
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

const PLANS = ["- [x] Draw the board\n- [ ] Print the cards\n", "- [x] Draw the board\n- [x] Print the cards\n- [ ] Cut the box\n", "- [ ] Cut the box\n- [ ] Test it\n"];
const starting = (lines: readonly string[], label: string): string[] => lines.filter((line) => line.startsWith(label));

for (const [where, elsewhere] of [["on the same computer", false], ["on another one", true]] as const) {
  test(`what you type in the Overview stays, under a line of the brain's too, and a line you change is yours, ${where} (0113 §6, 0203)`, async (context) => {
    const w = await world(context);
    await w.publish();
    const ids = w.notion.ids(w.overview());
    const after = w.notion.type(w.overview(), "Ask the printer first.", ids.get("Next: Print the cards")!);
    const nested = w.notion.type(ids.get("Next: Print the cards")!, "He is away on Monday.");
    const plan = [...ids.keys()].find((line) => line.startsWith("Plan:"))!;
    w.notion.retype(ids.get(plan)!, "Plan: a card game for four.");
    for (const text of PLANS.slice(1)) {
      if (elsewhere) await w.forget();
      await w.plan(text);
      w.later(60);
      assert.equal((await w.publish()).json.data.state, "written");
      assert.equal(w.notion.lineOf(after), "Ask the printer first.");
      assert.equal(w.notion.lineOf(nested), "He is away on Monday.");
      const lines = w.notion.text(w.overview());
      assert.deepEqual(starting(lines, "Plan:"), ["Plan: a card game for four."], "the line you changed isn't written again beside yours");
      assert.deepEqual([starting(lines, "As of").length, starting(lines, "Next:").length], [1, 1], lines.join("\n"));
    }
    await w.publish("A card game with a board.");
    assert.equal(starting(w.notion.text(w.overview()), "Plan:").length, 2, "a plan that says something else is written, beside yours");
  });
}

test("a line you delete stays out until it says something else, and comes back when it does (0203)", async (context) => {
  const w = await world(context);
  await w.publish();
  const next = (): string[] => starting(w.notion.text(w.overview()), "Next:");
  w.notion.remove(w.notion.ids(w.overview()).get("Next: Print the cards")!);
  w.later(60);
  await w.publish("A card game, again.");
  assert.deepEqual(next(), []);
  for (const at of [1, 0]) {
    await w.plan(PLANS[at]!);
    w.later(60);
    await w.publish();
    assert.deepEqual(next(), [at === 1 ? "Next: Cut the box" : "Next: Print the cards"]);
  }
});

test("an unchanged Overview whose toggle or lines you deleted is written again with its own date (#951 item 66)", async (context) => {
  const w = await world(context);
  await w.publish();
  const text = w.notion.text(w.overview());
  for (const gone of [() => [w.overview()], () => w.notion.inside.get(w.overview())!.slice()]) {
    for (const id of gone()) w.notion.remove(id);
    w.web.rows.clear();
    w.later(60);
    const { json } = await w.publish();
    assert.deepEqual([json.data.state, json.data.unchanged, json.data.as_of], ["written", true, "2026-12-10T09:00:00Z"]);
    assert.ok(json.data.made > 0);
    assert.doesNotMatch(json.data.human ?? "", /already says/);
    assert.deepEqual(w.notion.text(w.overview()), text);
    assert.deepEqual(w.web.rows.get(PAGE)!["Overview as of"], { date: { start: "2026-12-10T09:00:00Z", end: null } });
    assert.equal((await w.entry()).overview.as_of, "2026-12-10T09:00:00Z");
  }
});

test("an Overview the agent or 0.25.0 wrote is replaced when it is whole, and kept with what was typed when it isn't (0203)", async (context) => {
  for (const typed of [false, true]) {
    const w = await world(context);
    const before = await w.render();
    w.notion.toggle(PAGE, "Overview", before.markdown.trim().split("\n"));
    assert.equal((await w.written(before)).ok, true);
    const old = w.notion.text(w.overview());
    if (typed) w.notion.type(w.overview(), "Ask the printer first.");
    await w.plan(PLANS[1]!);
    w.later(60);
    const { json } = await w.publish();
    assert.equal(json.data.kept_earlier, typed);
    assert.deepEqual((await w.entry()).published["@lines"].Overview.split(" ").some((word: string) => word.startsWith("+")), typed);
    const lines = w.notion.text(w.overview());
    assert.equal(lines.filter((line) => line.startsWith("As of")).length, typed ? 2 : 1);
    if (typed) for (const line of [...old, "Ask the printer first."]) assert.ok(lines.includes(line), line);
    assert.equal(starting(lines, "Plan:").length, 1, "a line that says the same isn't written twice");
    await w.plan(PLANS[2]!);
    w.later(60);
    assert.equal((await w.publish()).json.data.kept_earlier, false, "it is said once");
  }
});

async function byHand(w: Awaited<ReturnType<typeof world>>): Promise<Json> {
  const render = await w.render();
  let folder = await w.replies();
  for (let round = 0, files = 0; round < 20; round++) {
    const { data } = await w.written(render, "--page", folder);
    if (data.state === "written") return data;
    if (data.state === "write") { w.notion.apply(data.edits); folder = await w.replies(); continue; }
    for (const { block } of data.read) await writeFile(join(folder, `blocks.${block}.${++files}.json`), JSON.stringify({ object: "list", results: w.notion.children(block), has_more: false, next_cursor: null }));
  }
  return assert.fail("it never settles");
}

test("older lines that were left are told once by the run that ends, by hand and after a cut at any write (0203)", async (context) => {
  for (const cut of ["by hand", 1, 2] as const) {
    const w = await world(context);
    const before = await w.render();
    w.notion.toggle(PAGE, "Overview", [...before.markdown.trim().split("\n"), "Mine."]);
    await w.written(before);
    await w.plan(PLANS[1]!);
    w.later(60);
    if (cut !== "by hand") {
      w.web.writesLeft = cut - 1;
      assert.equal((await w.publish()).json.data.state, "stopped");
      w.web.writesLeft = Infinity;
      w.later(1);
    }
    const end = async (): Promise<Json> => cut === "by hand" ? byHand(w) : (await w.publish()).json.data;
    assert.equal((await end()).kept_earlier, true, String(cut));
    assert.equal(starting(w.notion.text(w.overview()), "As of").length, 2);
    await w.plan(PLANS[2]!);
    w.later(60);
    assert.equal((await end()).kept_earlier, false, "once");
  }
});

test("an agent with no token makes the same edits by hand, and what was typed stays (0203)", async (context) => {
  const w = await world(context);
  assert.equal((await byHand(w)).unchanged, false);
  const typed = w.notion.type(w.overview(), "Ask the printer first.");
  await w.plan(PLANS[1]!);
  w.later(60);
  await byHand(w);
  assert.equal(w.notion.lineOf(typed), "Ask the printer first.");
  assert.deepEqual(starting(w.notion.text(w.overview()), "Next:"), ["Next: Cut the box"]);
  assert.equal(w.web.rows.size, 0);
  const misused = await w.run(["factory", "overview", FACTORY, "--input", "-", "--page", "x"], {});
  assert.equal(misused.json.error.code, "USAGE");
});

test("what it says of older lines it can't tell from yours is in the brain's language", async (context) => {
  for (const [language, heading, said] of [["en", "Overview", /older lines I can't tell from yours, so I left them\. Delete in Notion/], ["es", "Vista general", /líneas anteriores que no distingo de las tuyas, así que las dejé\. Borra en Notion/]] as const) {
    const w = await world(context, { language });
    const before = await w.render();
    w.notion.toggle(PAGE, heading, [...before.markdown.trim().split("\n"), "Mine."]);
    await w.written(before);
    await w.plan(PLANS[1]!);
    w.later(60);
    assert.match(await w.says(), said);
    await w.plan(PLANS[2]!);
    w.later(60);
    assert.doesNotMatch(await w.says(), said);
  }
});

async function story(context: TestContext, seed: number, planted = false): Promise<string[]> {
  const w = await world(context);
  const random = seeded(seed);
  await w.publish();
  const person = new Person(w.notion, random, { acts: { "type after": 3, "type inside": 2, "type an empty line": 1, retype: 2, delete: 1, drag: 1, "put inside": 1 }, keeps: /^/ });
  const yours = new Map<string, string>();
  const lost: string[] = [];
  const told: string[] = [];
  for (let round = 0; round < 8; round++) {
    for (let edits = random(3); edits >= 0; edits--) {
      const edit = person.edit(w.overview());
      if (edit === null) continue;
      told.push(edit.said);
      for (const id of edit.gone.keys()) yours.delete(id);
      for (const id of [...edit.made, ...edit.act === "retype" ? [edit.block!] : []]) if (w.notion.lineOf(id) !== "") yours.set(id, w.notion.lineOf(id));
    }
    await w.plan(PLANS[random(PLANS.length)]!);
    w.later(20);
    if (random(4) === 0) await w.forget();
    if (planted) await callItTheBrains(w);
    w.web.writesLeft = random(3) === 0 ? random(3) : Infinity;
    const first = await w.publish();
    w.web.writesLeft = Infinity;
    told.push(`publish ${round}: ${first.json.data.state}`);
    if (first.json.data.state !== "written") { w.later(20); assert.equal((await w.publish()).json.data.state, "written"); }
    for (const [id, line] of yours) if (!w.notion.blocks.has(id) || w.notion.lineOf(id) !== line) lost.push(`${line}\n  ${told.join("\n  ")}`);
    if (lost.length > 0) return lost;
    const heads = w.notion.text(w.overview()).filter((line) => line.startsWith("As of") && ![...yours.values()].includes(line));
    assert.equal(heads.length, 1, told.join("\n"));
  }
  return lost;
}

async function callItTheBrains(w: Awaited<ReturnType<typeof world>>): Promise<void> {
  const folder = join(w.dir, "_runs", "notion-text");
  for (const name of await readdir(folder).catch(() => [])) if (name.endsWith(".record.json")) {
    const record = JSON.parse(await readFile(join(folder, name), "utf8"));
    const mine = w.notion.under(w.overview()).filter((id) => w.notion.lineOf(id) !== "").map((id) => [id, saysOf(blockOf(w.notion.blocks.get(id)!, []))]);
    await writeFile(join(folder, name), JSON.stringify({ ...record, sections: { Overview: { mine, others: [], handed: nothingHanded() } } }));
  }
}

test("whatever you do in the Overview, and wherever a write is cut, no line of yours is lost (0203)", async (context) => {
  for (let seed = 1; seed <= 12; seed++) assert.deepEqual(await story(context, seed), [], `seed ${seed}`);
});

test("the same run finds a planted fault: the brain takes your lines for its own", async (context) => {
  for (let seed = 1; seed <= 4; seed++) if ((await story(context, seed, true)).length > 0) return;
  assert.fail("no story lost a line");
});
