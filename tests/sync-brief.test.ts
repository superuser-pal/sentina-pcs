import "./git-env.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { blockOf, knownFrom, linesOf, planSection, printOf, type Block, type Edit, type Known, type SectionPlan } from "../src/lib/brief-lines.ts";
import { TEXTS_DIR } from "../src/lib/brief-page.ts";
import { parseFrontmatter, serializeFrontmatter } from "../src/lib/frontmatter.ts";
import type { SecureStore } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, givePage, testPackageRoot } from "./helpers.ts";
import { Notion, NotionOnTheWeb, CheckedLine, Person, seeded } from "./notion-page.ts";

type Json = Record<string, any>;
const NOW = "2026-12-30T09:00:00Z";
const PROJECT = "prj-9x4t1b7e";
const PROJECT_FILE = "projects/acme-website/project.md";
const BRIEF_FILE = "projects/acme-website/brief.md";
const PAGE = "2b3c4d5e-6f7a-4b9c-8d1e-2f3a4b5c6d7e";
const AREA = "area-2m7c4h8n";
const BY_HAND = ["The client pays late in summer.", "Call Lucía before any launch.", "None"];

const noStore: SecureStore = {
  available: true,
  async prompt() { return { problem: "empty", copyLeft: null }; },
  async read() { return null; },
  async presence() { return "missing"; },
  async remove() { return { removed: false, message: "" }; },
};

type Path = "program" | "agent";
interface World { dir: string; notion: Notion; web: NotionOnTheWeb | null; brief(args?: string[], cut?: number): Promise<Json>; step(args?: string[], cut?: number): Promise<Json>; cli(args: string[], env?: NodeJS.ProcessEnv): Promise<{ code: number; json: Json }>; wait(minutes: number): void }
const CUT = ["write", "stopped"];

async function world(context: TestContext, path: Path, id = PROJECT, page = PAGE): Promise<World> {
  const dir = await realpath(await fixtureCopy(context));
  const outside = await realpath(await mkdtemp(join(tmpdir(), "sync-brief-")));
  context.after(() => rm(outside, { recursive: true, force: true }));
  const notion = new Notion(page);
  let env: NodeJS.ProcessEnv = { PATH: process.env.PATH };
  let web: NotionOnTheWeb | null = null;
  let clock = Date.parse(NOW);
  const nowIs = (): string => new Date(clock).toISOString().replace(".000Z", "Z");
  if (path === "program") {
    web = await NotionOnTheWeb.open(context, notion);
    env = { ...env, UB_TEST_NOTION_API: web.base };
  }
  const cli = async (args: string[], more: NodeJS.ProcessEnv = {}) => {
    setInstalledProductRootForTests(await testPackageRoot());
    const out: string[] = [];
    const code = await runCli([...args, "--brain", dir, ...(args.includes("--now") ? [] : ["--now", nowIs()]), "--json"], { io: { stdout: { write: (text) => out.push(String(text)) }, stderr: { write: () => true } }, env: { ...env, ...more }, homeDirectory: outside, secureStore: noStore, notionPace: { sleep: async () => {}, clock: () => 0, interval: 0, timeout: 5000, backoff: [], patience: 60_000 } });
    return { code, json: JSON.parse(out.join("")) as Json };
  };
  let folders = 0;
  const step = async (args: string[] = [], cut = Infinity): Promise<Json> => {
    if (web !== null) {
      const already = notion.writes.length;
      web.writesLeft = cut;
      const { json } = await cli(["sync", "brief", id, ...args]);
      web.writesLeft = Infinity;
      assert.deepEqual(web.wrong, []);
      if (!web.readsAfterACut && json.error?.code === "NOTION_READ_INCOMPLETE") return { state: "stopped", edits: notion.writes.slice(already) };
      assert.ok(json.ok, JSON.stringify(json.error));
      const edits = notion.writes.slice(already);
      assert.ok([edits.length, ...(json.data.reason === "NO_ANSWER" ? [edits.length - 1] : [])].includes(json.data.made ?? 0), "it says how many edits Notion took");
      return { ...json.data, edits };
    }
    const folder = join(outside, `replies-${++folders}`);
    await mkdir(folder);
    for (let files = 0, reply: Json; ;) {
      reply = (await cli(["sync", "brief", id, ...args, ...(files === 0 ? [] : ["--page", folder])])).json;
      assert.ok(reply.ok, JSON.stringify(reply.error));
      if (reply.data.state !== "read") return reply.data;
      assert.ok(files < 60, "the reads end");
      for (const { block, start_cursor } of reply.data.read) {
        const from = Number(start_cursor ?? 0);
        const all = notion.children(block);
        const more = all.length > from + 6;
        const file = join(folder, `blocks.${block}.${++files}.json`);
        await writeFile(file, JSON.stringify({ object: "list", results: all.slice(from, from + 6), has_more: more, next_cursor: more ? String(from + 6) : null }));
        await utimes(file, new Date(clock), new Date(clock));
      }
    }
  };
  const brief = async (args: string[] = [], cut?: number): Promise<Json> => {
    if (web !== null) { const data = await step(args, cut); return { ...data, whole: data.state !== "stopped" }; }
    for (let round = 0; round < 8; round++) {
      const data = await step(args);
      if (data.state !== "write") return { ...data, whole: true };
      notion.apply(cut === undefined ? data.edits : data.edits.slice(0, cut));
      if (cut !== undefined) return { ...data, whole: cut >= data.edits.length };
    }
    assert.fail("the brief never settles");
  };
  return { dir, notion, web, brief, step, cli, wait: (minutes) => { clock += minutes * 60_000; } };
}

const published = async (dir: string, file = PROJECT_FILE): Promise<Json> => (parseFrontmatter(await readFile(join(dir, file), "utf8")).attributes.notion_published ?? {}) as Json;
async function change(dir: string, from: string, to: string, file = BRIEF_FILE): Promise<void> {
  const text = await readFile(join(dir, file), "utf8");
  assert.ok(text.includes(from), from);
  await writeFile(join(dir, file), text.replace(from, to));
}
const plainBrief = async (dir: string): Promise<string[]> => {
  const text = await readFile(join(dir, BRIEF_FILE), "utf8");
  return linesOf(text.slice(text.indexOf("generated:start -->") + 19, text.indexOf("<!-- @generated:end")).replace(/\]\([^)]*\)/g, "").replace(/\[/g, "")).map((line) => line.key);
};
async function answer({ brief }: World, kind: "yours" | "brain", cut?: number): Promise<Json> {
  const { asked } = await brief();
  return brief(["--answer", kind, ...(asked === undefined ? [] : ["--question", asked])], cut);
}
const gitIn = (dir: string) => (...args: string[]) => { const run = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: dir, encoding: "utf8" }); assert.equal(run.status, 0, run.stderr); };
const without = (all: readonly string[], some: readonly string[]): string[] => all.filter((line) => !some.includes(line));

for (const path of ["program", "agent"] as const) {
  test(`${path}: a brief written by hand survives the first sync word for word, with something to say and with nothing`, async (context) => {
    const { dir, notion, brief } = await world(context, path);
    const section = notion.toggle(PAGE, "Project brief", BY_HAND);
    const log = notion.toggle(PAGE, "Decision log", ["Nothing here is the brain's."]);
    const ids = notion.inside.get(section)!.slice();
    const asked = await brief();
    assert.equal(asked.state, "asks");
    assert.deepEqual(asked.question.map((entry: Json) => [entry.section, entry.yours]), [["Project brief", BY_HAND], ["Decision log", ["Nothing here is the brain's."]]]);
    assert.deepEqual(notion.text(section).slice(0, 3), BY_HAND);
    assert.deepEqual(notion.inside.get(section)!.slice(0, 3), ids);
    assert.deepEqual(notion.text(section).slice(3), await plainBrief(dir), "what the brain has to say goes below");
    assert.equal(notion.text(log)[0], "Nothing here is the brain's.");
    assert.equal((await published(dir))["@content"], undefined, "the brief comes back until the question is answered");

    const empty = await world(context, path);
    const quiet = empty.notion.toggle(PAGE, "Project brief", BY_HAND);
    empty.notion.toggle(PAGE, "Decision log");
    for (const file of [BRIEF_FILE, "projects/acme-website/decision-log.md"]) await writeFile(join(empty.dir, file), (await readFile(join(empty.dir, file), "utf8")).replace(/(generated:start -->)[\s\S]*(<!-- @generated:end)/, "$1\n$2"));
    assert.equal((await empty.brief()).state, "written");
    assert.deepEqual(empty.notion.text(quiet), BY_HAND);
    assert.deepEqual(empty.notion.writes, [], "an empty brief writes nothing");
  });

  test(`${path}: one changed line changes one line, and the others keep their block ids`, async (context) => {
    const { dir, notion, brief } = await world(context, path);
    const section = notion.toggle(PAGE, "Project brief");
    notion.toggle(PAGE, "Decision log");
    assert.equal((await brief()).state, "written");
    assert.deepEqual(notion.text(section), await plainBrief(dir));
    const first = notion.inside.get(section)!.slice();
    notion.writes = [];
    assert.equal((await brief()).state, "written");
    assert.equal(notion.writes.length, 0, "an unchanged brief writes nothing");

    await change(dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
    assert.equal((await brief()).state, "written");
    assert.deepEqual(notion.writes.map((edit) => edit.do), ["update"]);
    assert.deepEqual(notion.inside.get(section), first);
    assert.deepEqual(notion.text(section), await plainBrief(dir));
  });

  test(`${path}: a line of yours, one you changed and one you took out are left alone and are one question`, async (context) => {
    const { dir, notion, brief } = await world(context, path);
    const section = notion.toggle(PAGE, "Project brief");
    notion.toggle(PAGE, "Decision log");
    await brief();
    const ids = notion.ids(section);
    const budget = "Budget: 80000 EUR (project)";
    notion.retype(ids.get(budget)!, "Budget: 95000 EUR, said Ana");
    notion.type(section, "Ask about the logo", ids.get("People"));
    notion.remove(ids.get("Carlos Ruiz — Developer")!);
    await change(dir, "Launch date: 2027-02", "Launch date: 2027-03");
    notion.writes = [];
    const asked = await brief();
    assert.deepEqual(asked.question, [{ section: "Project brief", yours: ["Budget: 95000 EUR, said Ana", "Ask about the logo"], removed: [budget, "Carlos Ruiz — Developer"], instead: [] }]);
    assert.deepEqual(notion.writes.map((edit) => edit.do), ["update"], "the brain's own changed line is written");
    const left = notion.text(section);
    assert.ok(left.includes("Launch date: 2027-03 (project)") && !left.includes(budget) && !left.includes("Carlos Ruiz — Developer"));

    const before = await readFile(join(dir, PROJECT_FILE), "utf8");
    assert.equal((await brief()).state, "asks", "until you answer, it is asked again");
    assert.equal(await readFile(join(dir, PROJECT_FILE), "utf8"), before, "and nothing new is recorded");
    assert.deepEqual(notion.text(section), left);

    assert.equal((await answer({ brief } as World, "yours")).state, "written");
    assert.deepEqual(notion.text(section), left);
    await change(dir, "Launch date: 2027-03", "Launch date: 2027-04");
    assert.equal((await brief()).state, "written", "an answered change isn't asked about twice");
    assert.deepEqual(notion.text(section), left.map((line) => line.replace("2027-03", "2027-04")));
  });

  test(`${path}: the brain's new value for a line you changed waits for your answer, and the brain's text comes back when you say so`, async (context) => {
    const { dir, notion, brief } = await world(context, path);
    const section = notion.toggle(PAGE, "Project brief");
    notion.toggle(PAGE, "Decision log");
    await brief();
    notion.retype(notion.ids(section).get("Budget: 80000 EUR (project)")!, "Budget: ask Ana");
    await change(dir, "Budget: 80000 EUR", "Budget: 70000 EUR");
    const asked = await brief();
    assert.deepEqual(asked.question, [{ section: "Project brief", yours: ["Budget: ask Ana"], removed: [], instead: ["Budget: 70000 EUR (project)"] }]);
    assert.equal((await answer({ brief } as World, "brain")).state, "written");
    assert.deepEqual(notion.text(section), await plainBrief(dir));
    assert.equal((await brief(["--back"])).state, "put_back", "and the answer can be taken back");
    assert.ok(notion.text(section).includes("Budget: ask Ana"));
  });

  test(`${path}: the saved text puts the page back as it was`, async (context) => {
    const { dir, notion, brief } = await world(context, path);
    const section = notion.toggle(PAGE, "Project brief", BY_HAND);
    const log = notion.toggle(PAGE, "Decision log");
    notion.add(section, { type: "bulleted_list_item", bulleted_list_item: { rich_text: [{ type: "text", text: { content: "with " } }, { type: "text", text: { content: "a link", link: { url: "https://example.com/a" } }, annotations: { bold: true } }], children: [{ type: "paragraph", paragraph: { rich_text: [{ type: "text", text: { content: "and one inside" } }] } }] } });
    notion.add(section, { type: "image", image: { type: "external" } });
    const before = JSON.stringify([notion.children(section), notion.text(section), notion.text(log)]);
    const first = await brief([], 1);
    assert.ok(CUT.includes(first.state));
    const saved = JSON.parse(await readFile(join(dir, first.saved), "utf8"));
    assert.equal(saved.page_id, PAGE);
    if (process.platform !== "win32") assert.equal((await stat(join(dir, first.saved))).mode & 0o077, 0, "only you can read it");
    await brief();
    await change(dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
    await brief();
    assert.deepEqual((await readdir(join(dir, TEXTS_DIR))).filter((name) => !name.endsWith(".record.json")), [first.saved.split("/").at(-1)], "it is saved before the first change, once");
    assert.equal((await brief(["--back"])).state, "put_back");
    assert.equal(JSON.stringify([notion.children(section), notion.text(section), notion.text(log)]), before);
    assert.equal(typeof (await published(dir))["@content"], "string", "the brief isn't written again until it changes");
  });

  test(`${path}: a write cut short is repaired by the next run, also when the brief changed in between`, async (context) => {
    const start = await world(context, path);
    const total = await (async () => { start.notion.toggle(PAGE, "Project brief", BY_HAND); start.notion.toggle(PAGE, "Decision log"); await start.brief(); start.notion.writes = []; await rewrite(start.dir); await start.brief(); return start.notion.writes.length; })();
    assert.ok(total >= 4, String(total));
    for (let cut = 0; cut <= total; cut++) {
      const { dir, notion, brief } = await world(context, path);
      const section = notion.toggle(PAGE, "Project brief", BY_HAND);
      notion.toggle(PAGE, "Decision log");
      await brief();
      await rewrite(dir);
      await brief([], cut);
      if (cut % 2 === 1) await change(dir, "Budget: 1 EUR", "Budget: 2 EUR");
      const asked = await brief();
      assert.deepEqual(asked.question, [{ section: "Project brief", yours: BY_HAND, removed: [], instead: [] }], `cut after ${cut}`);
      assert.deepEqual(without(notion.text(section), BY_HAND), await plainBrief(dir), `cut after ${cut}`);
      assert.deepEqual(notion.text(section).slice(0, 3), BY_HAND);
    }
  });

  test(`${path}: a question holds back only the lines it is about, and keeping yours drops no other line`, async (context) => {
    const own = await world(context, path);
    const { dir, notion, brief } = own;
    const section = notion.toggle(PAGE, "Project brief");
    notion.toggle(PAGE, "Decision log");
    await brief();
    notion.retype(notion.ids(section).get("Budget: 80000 EUR (project)")!, "Budget: ask Ana");
    notion.type(section, "my own note", notion.ids(section).get("Carlos Ruiz — Developer"));
    await change(dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
    await change(dir, "Carlos Ruiz](../../knowledge/people/carlos-ruiz.md) — Developer\n", "Carlos Ruiz](../../knowledge/people/carlos-ruiz.md) — Developer\n- Zoe Newperson — Designer\n");
    await change(dir, "- Launch date: 2027-02 ([project](project.md))\n", "");
    const asked = await brief();
    assert.deepEqual(asked.question, [{ section: "Project brief", yours: ["Budget: ask Ana", "my own note"], removed: [], instead: ["Budget: 95000 EUR (project)"] }]);
    const waiting = notion.text(section);
    assert.ok(waiting.includes("Zoe Newperson — Designer"), "a new line goes through while the question waits");
    assert.ok(!waiting.includes("Launch date: 2027-02 (project)"), "and so does one the brain withdrew");
    await change(dir, /- .*Carlos Ruiz.*/.exec(await readFile(join(dir, BRIEF_FILE), "utf8"))![0], "- title withheld: awaiting cleanup");
    await brief();
    assert.ok(!notion.text(section).includes("Carlos Ruiz — Developer") && notion.text(section).includes("title withheld: awaiting cleanup"));

    assert.equal((await answer(own, "yours")).state, "written");
    await change(dir, "Zoe Newperson — Designer", "Zoe Newperson — Lead designer");
    await brief();
    assert.deepEqual(without(await plainBrief(dir), notion.text(section)), ["Budget: 95000 EUR (project)"], "only the brain's text for the line you kept is left out");
    assert.ok(["Budget: ask Ana", "my own note"].every((line) => notion.text(section).includes(line)));
  });

  test(`${path}: putting a page back never returns text the brain has withheld or withdrawn, and says how many lines it left out`, async (context) => {
    const { dir, notion, brief } = await world(context, path);
    const git = gitIn(dir);
    git("init", "-q"); git("add", "-A"); git("commit", "-q", "-m", "0.25.0");
    const old = await plainBrief(dir);
    const section = notion.toggle(PAGE, "Project brief", old);
    notion.type(section, "Typed by hand");
    notion.toggle(PAGE, "Decision log");
    await change(dir, "last_synced: 2026-12-05T08:31:00Z\n", `last_synced: 2026-12-05T08:31:00Z\nnotion_published:\n  "@content": sha256:${"a".repeat(64)}\n`, PROJECT_FILE);
    await change(dir, /- .*Carlos Ruiz.*/.exec(await readFile(join(dir, BRIEF_FILE), "utf8"))![0], "- title withheld: awaiting cleanup");
    await change(dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
    await brief();
    assert.ok(!notion.text(section).includes("Carlos Ruiz — Developer"));
    const back = await brief(["--back"]);
    assert.equal(back.state, "put_back");
    assert.equal(back.left_out, 2);
    assert.deepEqual(notion.text(section), [...without(old, ["Carlos Ruiz — Developer", "Budget: 80000 EUR (project)"]), "Typed by hand"]);
    assert.ok(!JSON.stringify(back).includes("Carlos"), "the reply doesn't quote them");

    const later = await world(context, path);
    const kept = later.notion.toggle(PAGE, "Project brief");
    later.notion.toggle(PAGE, "Decision log");
    await later.brief();
    later.notion.retype(later.notion.ids(kept).get("Budget: 80000 EUR (project)")!, "Budget: ask Ana");
    await answer(later, "brain");
    await change(later.dir, /- .*Carlos Ruiz.*/.exec(await readFile(join(later.dir, BRIEF_FILE), "utf8"))![0], "- title withheld: awaiting cleanup");
    assert.equal((await later.brief(["--back"])).left_out, 1, "also when the page still showed it");
    assert.ok(later.notion.text(kept).includes("Budget: ask Ana") && !later.notion.text(kept).includes("Carlos Ruiz — Developer"));
  });

  test(`${path}: an answer cut at any step and given again ends the same, and the page goes back to every edit of yours, then to its first text`, async (context) => {
    const edits: Array<[string, string]> = [["Budget: 80000 EUR (project)", "Budget: my first edit"], ["Launch date: 2027-02 (project)", "Launch: my second edit"]];
    for (const again of ["the same answer", "no answer"]) for (let cut = 0, whole = false; !whole; cut++) {
      const own = await world(context, path);
      const { dir, notion, brief } = own;
      const section = notion.toggle(PAGE, "Project brief", ["By hand"]);
      notion.toggle(PAGE, "Decision log");
      await answer(own, "yours");
      for (const [from, to] of edits) notion.retype(notion.ids(section).get(from)!, to);
      notion.type(section, "my note");
      notion.remove(notion.ids(section).get("Carlos Ruiz — Developer")!);
      const mine = notion.text(section);
      const { asked } = await brief();
      const first = await brief(["--answer", "brain", "--question", asked], cut);
      whole = first.whole;
      const flags = again === "no answer" ? [] : ["--answer", "brain", "--question", asked];
      if (cut === 1) await change(dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
      assert.equal((await brief(flags)).state, "written", `cut after ${cut}, then ${again}`);
      assert.deepEqual(notion.text(section), ["By hand", ...await plainBrief(dir)]);
      assert.equal((await brief(["--answer", "brain", "--question", asked])).state, "written", "an answer given twice changes nothing more");
      if (cut === 1) await change(dir, "Budget: 95000 EUR", "Budget: 80000 EUR");
      const undone = await brief(["--back"], cut);
      if (CUT.includes(undone.state)) assert.equal((await brief(["--back"])).state, "put_back");
      assert.deepEqual(notion.text(section).slice().sort(), mine.slice().sort(), `cut after ${cut}: every edit of yours is back`);
      assert.equal((await brief(["--back"])).state, "put_back");
      assert.deepEqual(notion.text(section).filter((line) => line === "By hand"), ["By hand"]);
      assert.deepEqual((await readdir(join(dir, TEXTS_DIR))).filter((name) => !name.endsWith(".record.json")), [], "every text saved could be reached");
      assert.equal((await own.cli(["sync", "brief", PROJECT, "--back"])).json.error?.code ?? "read", path === "program" ? "USAGE" : "read", "with nothing left it says so");
    }
  });

  test(`${path}: an answer holds for the question you were shown: what you typed since is asked about, never taken`, async (context) => {
    for (const kind of ["yours", "brain"] as const) {
      const { dir, notion, brief } = await world(context, path);
      const section = notion.toggle(PAGE, "Project brief");
      notion.toggle(PAGE, "Decision log");
      await brief();
      notion.type(section, "my first note");
      const { asked } = await brief();
      notion.type(section, "my second note");
      assert.equal((await brief()).state, "asks", "a scheduled run in between answers nothing");
      const again = await brief(["--answer", kind, "--question", asked]);
      assert.equal(again.state, "asks", kind);
      assert.deepEqual(again.question[0].yours, ["my first note", "my second note"]);
      const cut = await brief(["--answer", kind, "--question", again.asked], 0);
      notion.type(section, "my third note");
      if (CUT.includes(cut.state)) assert.equal((await brief()).state, "asks");
      else assert.equal(cut.state, "written");
      assert.equal(notion.text(section).includes("my first note"), kind === "yours");
      assert.ok(notion.text(section).includes("my third note"));
      assert.ok(without(await plainBrief(dir), notion.text(section)).length === 0);
    }
    const mind = await world(context, path);
    const section = mind.notion.toggle(PAGE, "Project brief");
    mind.notion.toggle(PAGE, "Decision log");
    await mind.brief();
    mind.notion.type(section, "my note");
    const { asked } = await mind.brief();
    await mind.brief(["--answer", "brain", "--question", asked], 0);
    assert.equal((await mind.brief(["--answer", "yours", "--question", asked])).state, "written", "you may change your mind while it is being written");
    assert.ok(mind.notion.text(section).includes("my note"));
  });

  test(`${path}: a line of yours inside one of the brain's stays when the brain withdraws that line, whose words go`, async (context) => {
    const { dir, notion, brief } = await world(context, path);
    const section = notion.toggle(PAGE, "Project brief");
    notion.toggle(PAGE, "Decision log");
    await brief();
    const carlos = notion.ids(section).get("Carlos Ruiz — Developer")!;
    const inside = notion.type(carlos, "He is away in May");
    await change(dir, /- .*Carlos Ruiz.*\n/.exec(await readFile(join(dir, BRIEF_FILE), "utf8"))![0], "");
    assert.equal((await brief()).state, "asks");
    assert.ok(notion.blocks.has(inside) && notion.text(section).includes("He is away in May"));
    assert.ok(!notion.text(section).includes("Carlos Ruiz — Developer"));
    notion.writes = [];
    assert.equal((await brief()).state, "asks");
    assert.equal(notion.writes.length, 0);
  });

  test(`${path}: putting a page back leaves a toggle the brain added while it holds a line of yours`, async (context) => {
    const { notion, brief } = await world(context, path);
    notion.type(PAGE, "A line of yours");
    assert.equal((await brief()).state, "written");
    const [, briefToggle, log] = notion.children(PAGE);
    const typed = notion.type(briefToggle!.id, "typed in the new toggle");
    assert.equal((await brief(["--back"])).state, "put_back");
    assert.deepEqual(notion.children(PAGE).map((block) => notion.lineOf(block.id)), ["A line of yours", "Project brief"]);
    assert.ok(notion.blocks.has(typed) && !notion.blocks.has(log!.id));
    assert.deepEqual(notion.text(briefToggle!.id), ["typed in the new toggle"]);

    const same = await world(context, path);
    const section = same.notion.toggle(PAGE, "Project brief", BY_HAND);
    same.notion.toggle(PAGE, "Decision log");
    await same.brief();
    same.notion.type(section, "None");
    assert.ok(CUT.includes((await same.brief(["--back"], 2)).state));
    assert.equal((await same.brief(["--back"])).state, "put_back");
    assert.ok(same.notion.text(section).filter((line) => line === "None").length >= 2, "a line you typed since stays, also when it reads as one of the brain's");
    assert.ok(BY_HAND.every((line) => same.notion.text(section).includes(line)));
  });

  test(`${path}: a way back cut at any step leaves no line of the brain's twice, none called yours, and none it withdrew`, async (context) => {
    for (let cut = 0, whole = false; !whole; cut++) {
      const own = await world(context, path);
      const { dir, notion, brief } = own;
      const section = notion.toggle(PAGE, "Project brief");
      notion.toggle(PAGE, "Decision log");
      await brief();
      notion.type(section, "mine");
      await answer(own, "brain");
      const people = (await readFile(join(dir, BRIEF_FILE), "utf8")).match(/^- .*(?:Carlos Ruiz|Maria López).*\n/gm)!;
      assert.equal(people.length, 2);
      await change(dir, people.join(""), people.slice().reverse().join(""));
      await brief();
      ({ whole } = await brief(["--back"], cut));
      const run = await brief();
      assert.ok((run.question ?? []).every((entry: Json) => entry.yours.every((line: string) => line === "mine") && entry.removed.length === 0), JSON.stringify(run.question));
      assert.deepEqual(without(notion.text(section), ["mine"]), await plainBrief(dir), `cut after ${cut}`);
      await change(dir, people.slice().reverse().join(""), "");
      await brief();
      assert.ok(!notion.text(section).some((line) => /Carlos|Maria/.test(line)), `cut after ${cut}`);
    }
  });

  test(`${path}: a line of yours inside one the brain withdrew is on the page once after the way back, and the neutral line is never yours`, async (context) => {
    const { dir, notion, brief } = await world(context, path);
    const git = gitIn(dir);
    git("init", "-q"); git("add", "-A"); git("commit", "-q", "-m", "0.25.0");
    const section = notion.toggle(PAGE, "Project brief", await plainBrief(dir));
    notion.toggle(PAGE, "Decision log");
    notion.type(notion.ids(section).get("Carlos Ruiz — Developer")!, "mine inside");
    await change(dir, "last_synced: 2026-12-05T08:31:00Z\n", `last_synced: 2026-12-05T08:31:00Z\nnotion_published:\n  "@content": sha256:${"a".repeat(64)}\n`, PROJECT_FILE);
    await change(dir, /- .*Carlos Ruiz.*\n/.exec(await readFile(join(dir, BRIEF_FILE), "utf8"))![0], "");
    await brief();
    assert.equal((await brief(["--back"])).left_out, 1);
    assert.equal(notion.text(section).filter((line) => line === "mine inside").length, 1);
    await change(dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
    const { question } = await brief();
    assert.deepEqual(question.map((entry: Json) => entry.yours), [["mine inside"]]);
    assert.match((await brief(["--back"])).state, /put_back/);
  });

  test(`${path}: a line of yours that the brain says later comes back as yours, with no edit that changes nothing`, async (context) => {
    const own = await world(context, path);
    const { dir, notion, brief } = own;
    const section = notion.toggle(PAGE, "Project brief");
    notion.toggle(PAGE, "Decision log");
    await brief();
    const add = (line: string) => notion.add(section, { type: "bulleted_list_item", bulleted_list_item: { rich_text: [{ type: "text", text: { content: line } }] } });
    add("Ana decides the colours");
    await answer(own, "brain");
    await change(dir, "## Documents\n- None", "## Documents\n- Ana decides the colours");
    await brief();
    assert.equal((await brief(["--back"])).state, "put_back");
    assert.equal(notion.text(section).filter((line) => line === "Ana decides the colours").length, 1);
    await change(dir, "- Ana decides the colours\n", "- None\n");
    const { question } = await brief();
    assert.deepEqual(question[0].yours, ["Ana decides the colours"]);
    assert.ok(notion.text(section).includes("Ana decides the colours"), "it is yours: the brain can't withdraw it");
  });

  test(`${path}: in doubt a line is yours: a new line of the brain's dragged away before it was read is ${path === "program" ? "known by the id Notion answered" : "asked about, not deleted"}`, async (context) => {
    const { dir, notion, brief } = await world(context, path);
    const section = notion.toggle(PAGE, "Project brief");
    notion.toggle(PAGE, "Decision log");
    await brief([], 1);
    const list = notion.inside.get(section)!;
    const dragged = notion.ids(section).get("Carlos Ruiz — Developer")!;
    list.splice(list.indexOf(dragged), 1); list.unshift(dragged);
    const { question } = await brief();
    const known = path === "program";
    assert.deepEqual(question, known ? undefined : [{ section: "Project brief", yours: ["Carlos Ruiz — Developer"], removed: [], instead: [] }]);
    await change(dir, /- .*Carlos Ruiz.*\n/.exec(await readFile(join(dir, BRIEF_FILE), "utf8"))![0], "");
    await brief();
    if (known) assert.ok(!notion.text(section).includes("Carlos Ruiz — Developer"), "Notion's answer to the edit said which block it is");
    else assert.ok(notion.blocks.has(dragged) && notion.text(section).filter((line) => line === "Carlos Ruiz — Developer").length === 1);
  });

  test(`${path}: a line of the brain's that you drag inside one of yours is still the brain's`, async (context) => {
    const { dir, notion, brief } = await world(context, path);
    const section = notion.toggle(PAGE, "Project brief", ["my heading"]);
    notion.toggle(PAGE, "Decision log");
    await brief();
    const carlos = notion.ids(section).get("Carlos Ruiz — Developer")!;
    const top = notion.inside.get(section)!;
    top.splice(top.indexOf(carlos), 1);
    notion.inside.get(top[0]!)!.push(carlos);
    await change(dir, /- .*Carlos Ruiz.*\n/.exec(await readFile(join(dir, BRIEF_FILE), "utf8"))![0], "");
    const { question } = await brief();
    assert.deepEqual(question[0].yours, ["my heading"]);
    assert.ok(!notion.text(section).includes("Carlos Ruiz — Developer"), "so it goes when the brain withdraws it");
  });

  test(`${path}: with the record lost in the middle of a cut write, nothing of yours goes, and the brain's new lines wait for your answer`, async (context) => {
    for (const kind of ["yours", "brain"] as const) {
      const own = await world(context, path);
      const { dir, notion, web, brief } = own;
      const section = notion.toggle(PAGE, "Project brief", ["mine"]);
      notion.toggle(PAGE, "Decision log");
      await answer(own, "yours");
      await change(dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
      await change(dir, "## Documents\n- None", "## Documents\n- None\n- Colour: blue");
      if (web !== null) web.readsAfterACut = false;
      assert.ok(CUT.includes((await brief([], 2)).state));
      if (web !== null) web.readsAfterACut = true;
      const record = (await readdir(join(dir, TEXTS_DIR))).find((name) => name.endsWith(".record.json"))!;
      await rm(join(dir, TEXTS_DIR, record));
      const { question } = await brief();
      const seen = (line: string) => notion.text(section).filter((entry) => entry === line).length;
      assert.deepEqual(question, [{ section: "Project brief", yours: ["Budget: 95000 EUR (project)", "Colour: blue"], removed: [], instead: ["Budget: 95000 EUR (project)", "Colour: blue"] }]);
      assert.equal((await answer(own, kind)).state, "written");
      await change(dir, "- Colour: blue\n", "");
      await brief();
      assert.equal(seen("Colour: blue"), kind === "yours" ? 1 : 0, "what you said is yours stays when the brain withdraws it");
      assert.equal(seen("mine"), 1);
    }
  });

  test(`${path}: the way back gives every saved line of yours before its copy goes, with the record gone and with the toggle gone`, async (context) => {
    for (const lost of ["the record", "the toggle", "nothing"]) {
      const own = await world(context, path);
      const { dir, notion, brief } = own;
      const section = notion.toggle(PAGE, "Project brief");
      const log = notion.toggle(PAGE, "Decision log");
      await brief();
      const budget = notion.ids(section).get("Budget: 80000 EUR (project)")!;
      notion.retype(budget, "Budget: FIRST");
      notion.type(section, "");
      await answer(own, "brain");
      notion.retype(budget, "Budget: SECOND");
      if (lost === "the record") await rm(join(dir, TEXTS_DIR, `${PAGE.replaceAll("-", "")}.record.json`));
      if (lost === "the toggle") notion.remove(section);
      assert.equal((await brief(["--back"])).state, "put_back", lost);
      const now = notion.children(PAGE).filter((block) => block.id !== log).flatMap((block) => notion.text(block.id));
      assert.equal(now.filter((line) => line === "Budget: FIRST").length, 1, lost);
      assert.equal(now.filter((line) => line === "Budget: SECOND").length, lost === "the toggle" ? 0 : 1, lost);
    }
  });

  test(`${path}: the way back keeps the saved copy of a table it can't write again, says so, and the copies before it are still reached`, async (context) => {
    const own = await world(context, path);
    const { dir, notion, brief } = own;
    const section = notion.toggle(PAGE, "Project brief");
    notion.toggle(PAGE, "Decision log");
    await brief();
    const budget = notion.ids(section).get("Budget: 80000 EUR (project)")!;
    notion.retype(budget, "Budget: FIRST");
    await answer(own, "brain");
    const inside = notion.add(notion.type(section, "SECOND"), { type: "table", table: { table_width: 2 } });
    const image = notion.add(section, { type: "image", image: { type: "external" } });
    await answer(own, "brain");
    const copies = async () => (await readdir(join(dir, TEXTS_DIR))).filter((name) => /\.\d+\./.test(name)).sort();
    const before = await copies();
    notion.remove(section);
    const back = await brief(["--back"]);
    assert.deepEqual([back.state, back.not_back], ["put_back", ["table", "image"]]);
    assert.ok(notion.children(PAGE).flatMap((block) => notion.text(block.id)).includes("SECOND"));
    assert.deepEqual(await copies(), before.map((name) => back.kept.endsWith(name.replace(".json", ".kept.json")) ? name.replace(".json", ".kept.json") : name).sort());
    const kept = await readFile(join(dir, back.kept), "utf8");
    assert.ok(kept.includes(inside) && kept.includes(image));
    const further = await brief(["--back"]);
    assert.deepEqual([further.state, further.not_back, "kept" in further], ["put_back", [], false]);
    assert.ok(notion.children(PAGE).flatMap((block) => notion.text(block.id)).includes("Budget: FIRST"));
    notion.type(notion.children(PAGE)[1]!.id, "THIRD");
    await answer(own, "brain");
    assert.ok((await copies()).includes(back.kept.split("/").at(-1)!), "no later copy takes its place");
    assert.equal(await readFile(join(dir, back.kept), "utf8"), kept);
  });

  test(`${path}: a line the way back wrote beside your later version of it isn't written again when you delete that version before the end`, async (context) => {
    const { notion, brief, wait } = await world(context, path);
    const section = notion.toggle(PAGE, "Project brief", ["hand one", "hand two"]);
    notion.toggle(PAGE, "Decision log");
    await brief();
    const later = notion.ids(section).get("hand two")!;
    notion.retype(later, "hand two, later");
    assert.ok(CUT.includes((await brief(["--back"], 1)).state));
    assert.deepEqual(notion.text(section).filter((line) => line.startsWith("hand two")).sort(), ["hand two", "hand two, later"]);
    notion.remove(later);
    wait(11);
    assert.equal((await brief(["--back"])).state, "put_back");
    assert.deepEqual(notion.text(section), ["hand one", "hand two"]);
  });

  test(`${path}: a line with a zero-width space, which Notion drops, stays the brain's and isn't written again`, async (context) => {
    const { dir, notion, brief } = await world(context, path);
    const section = notion.toggle(PAGE, "Project brief");
    notion.toggle(PAGE, "Decision log");
    await change(dir, "- Budget:", "- The \u200boffer and the site\n- Budget:");
    assert.equal((await brief()).state, "written");
    const offer = notion.ids(section).get("The offer and the site")!;
    const writes = notion.writes.length;
    await change(dir, "- Budget:", "- One more\n- Budget:");
    assert.equal((await brief()).state, "written");
    assert.deepEqual(notion.writes.slice(writes).map((edit) => edit.do), ["append"]);
    assert.equal(notion.ids(section).get("The offer and the site"), offer);
  });

  test(`${path}: a toggle of yours with no words keeps none, and the lines inside it stay`, async (context) => {
    const own = await world(context, path);
    const { notion, brief } = own;
    const section = notion.toggle(PAGE, "Project brief", ["top"]);
    notion.toggle(PAGE, "Decision log");
    const blank = notion.type(section, "");
    notion.type(blank, "inside");
    const { question } = await brief();
    assert.deepEqual(question[0].yours, ["top", "inside"]);
    assert.equal(notion.lineOf(blank), "");
    assert.equal((await brief(["--back"])).state, "put_back");
    assert.deepEqual(notion.text(section), ["top", "", "inside"]);
  });

  test(`${path}: in a Spanish space a question, both answers and the way back work on the space's own names`, async (context) => {
    const own = await world(context, path);
    const { dir, notion, brief } = own;
    const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
    config.notion.language = "es";
    await writeFile(join(dir, "brain.json"), JSON.stringify(config, null, 2));
    const section = notion.toggle(PAGE, "Resumen del proyecto");
    notion.toggle(PAGE, "Registro de decisiones");
    await brief();
    const budget = notion.text(section).find((line) => line.includes("80000"))!;
    notion.retype(notion.ids(section).get(budget)!, budget.replace(/:.*/, ": pregúntale a Ana"));
    await change(dir, "80000 EUR", "95000 EUR");
    const asked = await brief();
    assert.equal(asked.question[0].section, "Resumen del proyecto");
    assert.equal(asked.question[0].instead.length, 1);
    const mine = notion.text(section);
    assert.equal((await answer(own, "brain")).state, "written");
    assert.ok(notion.text(section).some((line) => line.includes("95000")));
    assert.equal((await brief(["--back"])).state, "put_back");
    assert.deepEqual(notion.text(section), mine);
    await change(dir, "95000 EUR", "96000 EUR");
    await brief();
    assert.equal((await answer(own, "yours")).state, "written");
    assert.ok(notion.text(section).some((line) => line.includes("pregúntale a Ana")));
    notion.type(notion.inside.get(section)!.find((id) => notion.lineOf(id).startsWith("Carlos Ruiz"))!, "dentro");
    await change(dir, /- .*Carlos Ruiz.*\n/.exec(await readFile(join(dir, BRIEF_FILE), "utf8"))![0], "");
    await brief();
    assert.ok(notion.text(section).includes("El cerebro quitó la línea que tenía aquí."), "the neutral line is in the space's language");
  });
}

async function rewrite(dir: string): Promise<void> {
  await change(dir, "- Budget: 80000 EUR ([project](project.md))\n", "- Budget: 1 EUR ([project](project.md))\n- Colour: blue ([project](project.md))\n");
  await change(dir, "- Launch date: 2027-02 ([project](project.md))\n", "");
  await change(dir, "## Documents\n- None", "## Papers\n1. One\n1. Two");
}

async function decided(dir: string, n: number, lifecycle: "reviewed" | "draft"): Promise<void> {
  const id = `dec-${n}h6j8k2`;
  await writeFile(join(dir, `knowledge/decisions/${id}.md`), `---\nid: ${id}\ntype: decision\ntitle: Choice ${n}\nsummary: Choice ${n}.\nlifecycle: ${lifecycle}\ndate: 2026-12-${n}\nassessment: accepted\nprojects: [${PROJECT}]\nsources: [mtg-8c4n2p7w]\ncreated: 2026-12-29\nupdated: 2026-12-29\n---\n\n## Decision\nYes.\n`);
}
const COUNT = /^\d+ (?:more|not reviewed yet)/;
async function counting(context: TestContext, path: Path, byHand: readonly string[] = []): Promise<World & { section: string; count: string; rebuild(): Promise<void>; counts(): string[] }> {
  const own = await world(context, path);
  const rebuild = async (): Promise<void> => { const { code, json } = await own.cli(["views"]); assert.equal(code, 0, JSON.stringify(json)); };
  for (let n = 10; n < 17; n++) await decided(own.dir, n, "reviewed");
  await rebuild();
  const section = own.notion.toggle(PAGE, "Project brief", byHand);
  own.notion.toggle(PAGE, "Decision log");
  assert.equal((await own.brief()).state, byHand.length === 0 ? "written" : "asks");
  const count = own.notion.ids(section).get("2 more · 1 not reviewed yet");
  assert.ok(count !== undefined, own.notion.text(section).join("\n"));
  return { ...own, section, count, rebuild, counts: () => own.notion.text(section).filter((line) => COUNT.test(line)) };
}

for (const path of ["program", "agent"] as const) {
  test(`${path}: the line that counts what a brief leaves out is one line of the brain's: it changes in its block, is recorded there, and is never doubled or asked about`, async (context) => {
    const { dir, notion, brief, section, count, rebuild, counts } = await counting(context, path);
    const ids = notion.inside.get(section)!.slice();
    const mine = async (): Promise<string | undefined> => {
      const record = JSON.parse(await readFile(join(dir, TEXTS_DIR, `${PAGE.replaceAll("-", "")}.record.json`), "utf8")) as Json;
      return (record.sections["Project brief"].mine as Array<[string, string]>).find(([id]) => id === count)?.[1];
    };
    assert.equal(await mine(), printOf("2 more · 1 not reviewed yet"));

    await decided(dir, 20, "draft");
    await rebuild();
    notion.writes = [];
    assert.equal((await brief()).state, "written");
    assert.deepEqual(notion.writes.filter((edit) => edit.block === section || ids.includes(edit.block)).map((edit) => [edit.do, edit.block]), [["update", count]]);
    assert.equal(notion.lineOf(count), "2 more · 2 not reviewed yet");
    assert.deepEqual(notion.inside.get(section), ids);
    assert.equal(await mine(), printOf("2 more · 2 not reviewed yet"));

    await decided(dir, 20, "reviewed");
    await rebuild();
    assert.equal((await brief()).state, "written", "a new decision that pushes one off the list asks nothing");
    assert.deepEqual(notion.text(section), await plainBrief(dir));
    assert.deepEqual(counts(), ["3 more · 1 not reviewed yet"]);

    for (let n = 10; n < 15; n++) await rm(join(dir, `knowledge/decisions/dec-${n}h6j8k2.md`));
    await rm(join(dir, "knowledge/decisions/2026-12-03-use-supabase-for-auth.md"));
    await rebuild();
    assert.equal((await brief()).state, "written");
    assert.deepEqual(counts(), [], "with nothing left out the line goes");
    assert.deepEqual(notion.text(section), await plainBrief(dir));
    notion.writes = [];
    assert.equal((await brief()).state, "written");
    assert.deepEqual(notion.writes, []);
  });

  test(`${path}: a write of a new count cut at any step, with the count changed again, ends with one line and no question`, async (context) => {
    for (let cut = 0, whole = false; !whole; cut++) {
      const { dir, notion, brief, section, rebuild, counts } = await counting(context, path);
      await decided(dir, 20, "reviewed");
      await rebuild();
      ({ whole } = await brief([], cut));
      await decided(dir, 21, "draft");
      await rebuild();
      const ended = await brief();
      assert.equal(ended.state, "written", `cut after ${cut}: ${JSON.stringify(ended)}`);
      assert.deepEqual(counts(), ["3 more · 2 not reviewed yet"], `cut after ${cut}`);
      assert.deepEqual(notion.text(section), await plainBrief(dir), `cut after ${cut}`);
    }
  });

  test(`${path}: a copy you typed of the count stays yours while the brain's own moves, with either answer`, async (context) => {
    for (const kind of ["yours", "brain"] as const) {
      const own = await counting(context, path);
      const { dir, notion, brief, section, count, rebuild, counts } = own;
      const copy = notion.type(section, "2 more · 1 not reviewed yet", count);
      await decided(dir, 20, "draft");
      await rebuild();
      assert.deepEqual((await brief()).question, [{ section: "Project brief", yours: ["2 more · 1 not reviewed yet"], removed: [], instead: [] }]);
      assert.deepEqual([notion.lineOf(count), notion.lineOf(copy)], ["2 more · 2 not reviewed yet", "2 more · 1 not reviewed yet"]);
      assert.equal((await answer(own, kind)).state, "written");
      assert.deepEqual(counts(), kind === "yours" ? ["2 more · 2 not reviewed yet", "2 more · 1 not reviewed yet"] : ["2 more · 2 not reviewed yet"]);
    }
  });

  test(`${path}: a count you changed is asked about; yours stays beside the next count, the brain's comes back, and the way back returns yours`, async (context) => {
    const kept = await counting(context, path);
    kept.notion.retype(kept.count, "2 more, see the log");
    const question = [{ section: "Project brief", yours: ["2 more, see the log"], removed: ["2 more · 1 not reviewed yet"], instead: [] }];
    assert.deepEqual((await kept.brief()).question, question);
    assert.equal((await answer(kept, "yours")).state, "written");
    assert.deepEqual(kept.counts(), ["2 more, see the log"]);
    await decided(kept.dir, 20, "draft");
    await kept.rebuild();
    assert.equal((await kept.brief()).state, "written", "an answered line isn't asked about again");
    assert.deepEqual(kept.counts().sort(), ["2 more · 2 not reviewed yet", "2 more, see the log"].sort());

    const replaced = await counting(context, path);
    replaced.notion.retype(replaced.count, "2 more, see the log");
    assert.equal((await answer(replaced, "brain")).state, "written");
    assert.deepEqual(replaced.notion.text(replaced.section), await plainBrief(replaced.dir));
    assert.equal((await replaced.brief(["--back"])).state, "put_back");
    assert.deepEqual(replaced.counts(), ["2 more, see the log"]);
  });

  test(`${path}: the way back takes the count out with the brain's lines, and never returns an earlier count`, async (context) => {
    const { dir, notion, brief, section, rebuild } = await counting(context, path, BY_HAND);
    await decided(dir, 20, "draft");
    await rebuild();
    await brief();
    assert.equal((await brief(["--back"])).state, "put_back");
    assert.deepEqual(notion.text(section), BY_HAND);

    const later = await counting(context, path);
    later.notion.retype(later.count, "2 more, see the log");
    await answer(later, "brain");
    await decided(later.dir, 20, "draft");
    await later.rebuild();
    await later.brief();
    assert.equal((await later.brief(["--back"])).state, "put_back");
    assert.ok(later.counts().includes("2 more, see the log"), "your line returns");
    assert.ok(!later.counts().includes("2 more · 1 not reviewed yet"), "the count the brain has since changed doesn't");
  });
}

async function briefWithToken(context: TestContext): Promise<World & { web: NotionOnTheWeb; section: string; setPublish(value: string): Promise<void> }> {
  const own = await world(context, "program");
  const section = own.notion.toggle(PAGE, "Project brief");
  own.notion.toggle(PAGE, "Decision log");
  const setPublish = async (value: string): Promise<void> => {
    const config = JSON.parse(await readFile(join(own.dir, "brain.json"), "utf8"));
    config.settings = { ...config.settings, publish: value };
    await writeFile(join(own.dir, "brain.json"), JSON.stringify(config, null, 2));
  };
  return { ...own, web: own.web!, section, setPublish };
}

test("with the token one command writes the whole brief, one changed line changes one block, and it says how many edits it made", async (context) => {
  const { dir, notion, brief, section } = await briefWithToken(context);
  assert.deepEqual((await brief()).state, "written");
  assert.deepEqual(notion.text(section), await plainBrief(dir));
  const typed = notion.type(section, "Mine, word for word", notion.inside.get(section)![3]!);
  await brief();
  await brief(["--answer", "yours", "--question", (await brief()).asked]);
  const ids = notion.inside.get(section)!.slice();
  await change(dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
  const { state, made, edits, saved } = await brief();
  assert.deepEqual([state, made, edits.map((edit: Edit) => edit.do), typeof saved], ["written", 1, ["update"], "string"]);
  assert.deepEqual(notion.inside.get(section), ids);
  assert.equal(notion.lineOf(typed), "Mine, word for word");
});

test("a line you edit between the plan and its edit isn't written over: it is yours, and it is asked about once", async (context) => {
  const { dir, notion, web, brief, section } = await briefWithToken(context);
  await brief();
  const budget = notion.ids(section).get("Budget: 80000 EUR (project)")!;
  await change(dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
  web.before = ({ method, block, edit }) => {
    if (method === "GET" && edit === null && block === budget) notion.retype(budget, "Budget: ask Ana first");
    return undefined;
  };
  const asked = await brief();
  web.before = () => undefined;
  assert.deepEqual([asked.state, asked.made], ["asks", 0]);
  assert.deepEqual(asked.question, [{ section: "Project brief", yours: ["Budget: ask Ana first"], removed: [], instead: ["Budget: 95000 EUR (project)"] }]);
  assert.equal(notion.lineOf(budget), "Budget: ask Ana first");
  assert.equal((await brief(["--answer", "brain", "--question", asked.asked])).state, "written");
  assert.deepEqual(notion.text(section), await plainBrief(dir));
});

test("an edit with no answer is read before anything is sent again, and lines that aren't there wait 10 minutes", async (context) => {
  for (const fault of ["arrives, unanswered", "never arrives", "a 502", "a 409"] as const) {
    const { dir, notion, web, brief, section, cli, wait } = await briefWithToken(context);
    let sent = 0;
    web.before = ({ edit }) => edit === null ? undefined : (sent += 1) > 1 ? undefined : fault === "a 502" ? { status: 502, code: "bad_gateway" } : fault === "a 409" ? { status: 409, code: "conflict_error" } : fault;
    const { code, json } = await cli(["sync", "brief", PROJECT]);
    assert.deepEqual([code, json.data.state, json.data.reason, sent], [1, "stopped", "NO_ANSWER", 1], fault);
    assert.equal((await published(dir))["@content"], undefined);
    if (fault !== "arrives, unanswered") {
      wait(9);
      assert.deepEqual([(await brief()).reason, notion.writes.length], ["RECENT", 0], fault);
      wait(2);
    }
    assert.equal((await brief()).state, "written", fault);
    assert.deepEqual(notion.text(section), await plainBrief(dir), "nothing is there twice");
  }
});

for (const what of ["update", "delete"] as const) test(`what you type while Notion asks the program to wait stays: the ${what} isn't sent again as it was`, async (context) => {
  const { dir, notion, web, brief, section } = await briefWithToken(context);
  await brief();
  const budget = notion.ids(section).get("Budget: 80000 EUR (project)")!;
  if (what === "update") await change(dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
  else await change(dir, "- Budget: 80000 EUR ([project](project.md))\n", "");
  let typed = "";
  web.before = ({ edit }) => {
    if (edit === null || typed !== "") return undefined;
    typed = what === "update" ? budget : notion.type(budget, "Mine, typed inside");
    if (what === "update") notion.retype(budget, "Budget: mine, typed meanwhile");
    return "asks to wait";
  };
  const asked = await brief();
  assert.deepEqual([asked.state, asked.question[0].yours, notion.lineOf(typed)], ["asks", [notion.lineOf(typed)], what === "update" ? "Budget: mine, typed meanwhile" : "Mine, typed inside"]);
});

for (const again of ["--back", "--answer brain"] as const) test(`what you type while Notion asks to wait in ${again} stays`, async (context) => {
  const { dir, notion, web, brief, section } = await briefWithToken(context);
  await brief();
  const budget = notion.ids(section).get("Budget: 80000 EUR (project)")!;
  await change(dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
  if (again === "--answer brain") notion.retype(budget, "Budget: ask Ana first");
  const { asked } = await brief();
  let waits = 0;
  web.before = ({ edit }) => {
    if (edit === null || edit.do === "append" || edit.block !== budget || (waits += 1) > 1) return undefined;
    notion.retype(budget, "Budget: mine, typed meanwhile");
    return "asks to wait";
  };
  await brief(again === "--back" ? ["--back"] : ["--answer", "brain", "--question", asked]);
  assert.deepEqual([waits, notion.lineOf(budget)], [1, "Budget: mine, typed meanwhile"]);
});

for (const waits of [1, 2]) test(`a line you retype while a read of the check before its delete waits stays (wait ${waits})`, async (context) => {
  const { dir, notion, web, brief, section } = await briefWithToken(context);
  await change(dir, "- Budget: 80000 EUR ([project](project.md))\n", "- Budget: 80000 EUR ([project](project.md))\n  - a detail under it\n");
  await brief();
  const budget = notion.ids(section).get("Budget: 80000 EUR (project)")!;
  const detail = notion.inside.get(budget)![0]!;
  await change(dir, "- Budget: 80000 EUR ([project](project.md))\n  - a detail under it\n", "");
  let checks = 0;
  web.before = ({ method, block, edit }) => {
    if (method !== "GET" || edit !== null || block !== budget || (checks += 1) !== waits + 1) return undefined;
    notion.retype(waits === 1 ? budget : detail, "Mine, typed meanwhile");
    return "asks to wait";
  };
  const asked = await brief();
  assert.equal(asked.state, "asks");
  assert.equal(notion.lineOf(waits === 1 ? budget : detail), "Mine, typed meanwhile");
});

test("a Notion that keeps asking to wait stops the program as busy, not as a page that changes", async (context) => {
  const { web, brief } = await briefWithToken(context);
  web.before = ({ edit }) => edit === null ? undefined : "asks to wait";
  assert.deepEqual([(await brief()).reason, web.notion.writes.length], ["BUSY", 0]);
});

test("lines that did arrive with no answer don't hold back a newer one", async (context) => {
  const { dir, notion, web, brief, section } = await briefWithToken(context);
  await brief();
  const line = "- Budget: 80000 EUR ([project](project.md))\n";
  await change(dir, line, `${line}- A first new fact\n`);
  let sent = 0;
  web.before = ({ edit }) => edit === null || (sent += 1) > 1 ? undefined : "arrives, unanswered";
  assert.equal((await brief()).reason, "NO_ANSWER");
  await change(dir, "- A first new fact\n", "- A first new fact\n- A second new fact\n");
  assert.deepEqual([(await brief()).state, notion.text(section)], ["written", await plainBrief(dir)]);
});

const relink = (notion: Notion, id: string, url: string | null): void => {
  const raw = notion.blocks.get(id)!;
  for (const part of raw[raw.type].rich_text) if (part.href !== null) { part.text.link = url === null ? null : { url }; part.href = url; }
};
const linkOn = (notion: Notion, id: string): string | undefined => { const raw = notion.blocks.get(id)!; return raw[raw.type].rich_text.find((part: Json) => part.href !== null)?.href; };
const NAMED = ["knowledge/people/carlos-ruiz.md", "knowledge/people/maria-lopez.md", "goals/grow-consulting-to-10k-eur-per-month.md", "knowledge/meetings/2026-12-03-acme-sync.md", "knowledge/meetings/2026-10-01-acme-kickoff.md"];
const pageNumber = (number: number): string => `d0000000-0000-4000-8000-${String(number).padStart(12, "0")}`;
const CARLOS = "Carlos Ruiz — Developer";

for (const path of ["program", "agent"] as const) for (const answered of [true, false]) test(`${path}: a line you took out stays out when the note it names gets its page, ${answered ? "after your answer" : "while the question waits"}`, async (context) => {
  const { dir, notion, brief } = await world(context, path);
  const section = notion.toggle(PAGE, "Project brief"); notion.toggle(PAGE, "Decision log");
  await brief();
  notion.remove(notion.ids(section).get(CARLOS)!);
  const asked = await brief();
  assert.deepEqual(asked.question, [{ section: "Project brief", yours: [], removed: [CARLOS], instead: [] }]);
  if (answered) assert.equal((await brief(["--answer", "yours", "--question", asked.asked])).state, "written");
  for (const page of [1, 2]) {
    await givePage(dir, NAMED[0]!, pageNumber(page));
    const next = await brief();
    assert.deepEqual([next.state, next.question, notion.text(section).includes(CARLOS)], answered ? ["written", undefined, false] : ["asks", asked.question, false]);
  }
  if (answered) return;
  assert.equal((await brief(["--answer", "brain", "--question", (await brief()).asked])).state, "written");
  assert.equal(notion.text(section).filter((line) => line === CARLOS).length, 1);
});

for (const path of ["program", "agent"] as const) test(`${path}: a line you take out after its move was planned, and before its copy arrived, is asked about and doesn't come back`, async (context) => {
  const { dir, notion, web, step, brief } = await world(context, path);
  const section = notion.toggle(PAGE, "Project brief"); notion.toggle(PAGE, "Decision log");
  await brief();
  const carlos = notion.ids(section).get(CARLOS)!;
  notion.place(carlos, section, 0);
  if (web === null) {
    const planned = await step();
    assert.deepEqual((planned.edits as Edit[]).map((edit) => edit.do), ["append", "delete"]);
    notion.remove(carlos);
  } else web.before = ({ edit }) => {
    if (edit?.do !== "append" || !notion.blocks.has(carlos)) return undefined;
    notion.remove(carlos);
    return "asks to wait";
  };
  const asked = await brief();
  assert.deepEqual([asked.question, notion.text(section).includes(CARLOS)], [[{ section: "Project brief", yours: [], removed: [CARLOS], instead: [] }], false]);
  assert.equal((await brief(["--answer", "brain", "--question", asked.asked])).state, "written");
  assert.deepEqual(notion.text(section), await plainBrief(dir));
});

const PROJECT_PAGE = `https://www.notion.so/${PAGE.replaceAll("-", "")}`;
const LAUNCH = "Launch date: 2027-02 (project)";
const MINE = "https://example.com/mine";

for (const path of ["program", "agent"] as const) for (const lost of [false, true]) test(`${path}: a link you change on a line of the brain's is your edit${lost ? ", also when the record is lost" : ""}: it stays, is asked about with both addresses, and each answer is kept`, async (context) => {
  for (const [url, kind] of [[MINE, "yours"], [MINE, "brain"], [null, "yours"]] as const) {
    const own = await world(context, path);
    const { dir, notion, brief } = own;
    const section = notion.toggle(PAGE, "Project brief"); notion.toggle(PAGE, "Decision log");
    await brief();
    const id = notion.ids(section).get(LAUNCH)!;
    relink(notion, id, url);
    if (lost) await rm(join(dir, TEXTS_DIR), { recursive: true });
    await change(dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
    const asked = await brief();
    assert.deepEqual(asked.question, [{ section: "Project brief", yours: [url === null ? LAUNCH : `${LAUNCH} (${MINE})`], removed: [`${LAUNCH} (${PROJECT_PAGE})`], instead: [] }]);
    assert.equal(linkOn(notion, id) ?? null, url);
    assert.ok(notion.text(section).includes("Budget: 95000 EUR (project)"), "the rest goes through");
    assert.equal((await brief(["--answer", kind, "--question", asked.asked])).state, "written");
    assert.equal(linkOn(notion, id) ?? null, kind === "brain" ? PROJECT_PAGE : url);
    assert.equal(notion.text(section).filter((line) => line === LAUNCH).length, 1);
    assert.equal((await brief()).state, "written");
    if (kind !== "brain") continue;
    assert.equal((await brief(["--back"])).state, "put_back");
    assert.ok(notion.under(section).some((each) => notion.lineOf(each) === LAUNCH && linkOn(notion, each) === MINE), "your address comes back");
  }
});

test("a new address of the brain's own, and one that Notion only writes another way, ask nothing", async (context) => {
  const { dir, notion, brief, section } = await briefWithToken(context);
  await change(dir, "- Launch date: 2027-02", "- Launch date, from https://example.com/bare: 2027-02");
  await brief();
  const id = [...notion.ids(section)].find(([line]) => line.startsWith("Launch"))![1];
  const raw = notion.blocks.get(id)!;
  const [text, ...rest] = raw[raw.type].rich_text;
  const said = (content: string, url: string | null): Json => ({ ...text, text: { content, link: url === null ? null : { url } }, plain_text: content, href: url });
  raw[raw.type].rich_text = [said("Launch date, from ", null), said("https://example.com/bare", "https://example.com/bare"), said(": 2027-02 (", null), ...rest];
  rest[0].href = rest[0].text.link.url = PROJECT_PAGE.replace("www.notion.so/", "app.notion.com/p/");
  await change(dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
  const first = await brief();
  assert.deepEqual([first.state, first.edits.length], ["written", 1]);
  await change(dir, "2027-02 ([project](project.md))", "2027-02 ([project](../../areas/clients.md))");
  const { state, edits } = await brief();
  assert.deepEqual([state, edits.map((edit: Edit) => [edit.do, edit.block])], ["written", [["update", id]]]);
});

test("a refused edit is planned once more, then the brief is recorded as not written with Notion's code; a long wait leaves it due", async (context) => {
  const { dir, notion, web, cli, brief } = await briefWithToken(context);
  let sent = 0;
  web.before = ({ edit }) => edit === null ? undefined : (sent += 1, { status: 400, code: "validation_error" });
  const { code, json } = await cli(["sync", "brief", PROJECT]);
  assert.deepEqual([code, json.data.state, json.data.reason, json.data.code, sent], [1, "failed", "WRITE_REFUSED", "validation_error", 2]);
  assert.deepEqual([(await published(dir))["@content_failed"].reason, (await published(dir))["@content_failed"].notion_code], ["WRITE_REFUSED", "validation_error"]);
  web.before = ({ edit }) => edit === null ? undefined : { status: 403, code: "restricted_resource" };
  const { state, reason, code: why } = await brief();
  assert.deepEqual([state, reason, why, (await published(dir))["@content_failed"].notion_code], ["stopped", "REFUSED", "restricted_resource", "validation_error"], "a token that may not write isn't the brief's fault");
  web.before = ({ edit }) => edit === null ? undefined : "busy";
  assert.deepEqual([(await brief()).reason, notion.writes.length], ["BUSY", 0]);
  web.before = () => undefined;
  assert.equal((await brief()).state, "written");
  assert.equal((await published(dir))["@content_failed"], undefined);
});

test("a page that never stops changing stops the program, which says so", async (context) => {
  const { dir, notion, web, brief, section } = await briefWithToken(context);
  await brief();
  await change(dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
  const goal = notion.ids(section).get("Budget: 80000 EUR (project)")!;
  let turn = 0;
  web.before = ({ method, block, edit }) => { if (method === "GET" && edit === null && block === goal) notion.blocks.get(goal)!.paragraph === undefined && (notion.blocks.get(goal)!.bulleted_list_item.rich_text[0].annotations.bold = (turn += 1) % 2 === 1); return undefined; };
  assert.deepEqual([(await brief()).reason, notion.lineOf(goal)], ["CHANGING", "Budget: 80000 EUR (project)"]);
});

test("in a scheduled run only publish: auto writes, a question waits for the next session, and an answer or a way back isn't taken", async (context) => {
  const { dir, notion, cli, brief, section, setPublish } = await briefWithToken(context);
  const job = { UB_RUN_JOB: "catch-up" };
  await setPublish("ask");
  const asks = await cli(["sync", "brief", PROJECT], job);
  assert.deepEqual([asks.code, asks.json.data.state, asks.json.data.reason, notion.writes.length], [0, "waits", "PUBLISH_ASK", 0]);
  await setPublish("auto");
  assert.equal((await cli(["sync", "brief", PROJECT], job)).json.data.state, "written");
  assert.deepEqual(notion.text(section), await plainBrief(dir));
  notion.retype(notion.ids(section).get("Budget: 80000 EUR (project)")!, "Budget: ask Ana first");
  await change(dir, "Launch date: 2027-02", "Launch date: 2027-03");
  const waits = await cli(["sync", "brief", PROJECT], job);
  assert.deepEqual([waits.code, waits.json.data.state], [0, "asks"]);
  assert.ok(notion.text(section).includes("Budget: ask Ana first") && notion.text(section).some((line) => line.startsWith("Launch date: 2027-03")));
  for (const args of [["--back"], ["--answer", "brain", "--question", waits.json.data.asked]]) assert.equal((await cli(["sync", "brief", PROJECT, ...args], job)).json.error.code, "NOT_IN_A_JOB");
  assert.equal((await brief()).asked, waits.json.data.asked, "the session asks the same question");
});

test("a page from 0.25.0, with no lines recorded: what the brain wrote is known from Git and replaced, what you typed stays", async (context) => {
  const { dir, notion, brief } = await world(context, "program");
  const git = gitIn(dir);
  git("init", "-q"); git("add", "-A"); git("commit", "-q", "-m", "0.25.0");
  const old = await plainBrief(dir);
  const section = notion.toggle(PAGE, "Brief", old);
  notion.type(section, "Typed by hand");
  notion.toggle(PAGE, "Decision log");
  await change(dir, "last_synced: 2026-12-05T08:31:00Z\n", `last_synced: 2026-12-05T08:31:00Z\nnotion_published:\n  "@content": sha256:${"a".repeat(64)}\n`, PROJECT_FILE);
  await change(dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
  await change(dir, "## Documents\n- None\n", "");
  const asked = await brief();
  assert.deepEqual(asked.question, [{ section: "Project brief", yours: ["Typed by hand"], removed: [], instead: [] }]);
  assert.deepEqual(without(notion.text(section), ["Typed by hand"]), await plainBrief(dir));
});

for (const path of ["program", "agent"] as const) test(`${path}: on a page from 0.25.0 a link you took out, or pointed elsewhere, is asked about once, and a link the brain didn't have yet isn't (#951 item 46)`, async (context) => {
  const ELSEWHERE = `https://www.notion.so/${"b2".repeat(16)}`;
  const before026 = async (own: World): Promise<string> => {
    const { dir, notion, brief } = own;
    const section = notion.toggle(PAGE, "Project brief"); notion.toggle(PAGE, "Decision log");
    await brief();
    const file = join(dir, PROJECT_FILE);
    const { attributes, body } = parseFrontmatter(await readFile(file, "utf8"));
    const { "@lines": _lines, ...kept } = attributes.notion_published as Json;
    assert.equal(typeof kept["@content"], "string");
    await writeFile(file, serializeFrontmatter({ attributes: { ...attributes, notion_published: kept }, body }));
    await rm(join(dir, TEXTS_DIR), { recursive: true });
    const git = gitIn(dir);
    git("init", "-q"); git("add", "-A"); git("commit", "-q", "-m", "0.25.0");
    return section;
  };
  for (const [url, kind] of [[null, "yours"], [null, "brain"], [ELSEWHERE, "yours"], [ELSEWHERE, "brain"], [MINE, "yours"]] as const) {
    const own = await world(context, path);
    const { dir, notion, brief } = own;
    const section = await before026(own);
    const id = notion.ids(section).get(LAUNCH)!;
    relink(notion, id, url);
    await change(dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
    await givePage(dir, NAMED[0]!, pageNumber(1));
    const asked = await brief();
    assert.deepEqual(asked.question, [{ section: "Project brief", yours: [url === null ? LAUNCH : `${LAUNCH} (${url})`], removed: [`${LAUNCH} (${PROJECT_PAGE})`], instead: [] }]);
    assert.equal(linkOn(notion, id) ?? null, url, "nothing is put back before the answer");
    assert.ok(notion.text(section).includes("Budget: 95000 EUR (project)"), "the rest goes through");
    assert.ok(linkOn(notion, notion.ids(section).get(CARLOS)!)?.endsWith(pageNumber(1).replaceAll("-", "")), "a new link of the brain's goes in with no question");
    assert.equal((await brief(["--answer", kind, "--question", asked.asked])).state, "written");
    assert.equal(linkOn(notion, id) ?? null, kind === "brain" ? PROJECT_PAGE : url);
    assert.equal(notion.text(section).filter((line) => line === LAUNCH).length, 1);
    await change(dir, "Budget: 95000 EUR", "Budget: 96000 EUR");
    assert.equal((await brief()).state, "written", "asked once");
  }
  const withdrawn = await world(context, path);
  const section = await before026(withdrawn);
  const id = withdrawn.notion.ids(section).get(LAUNCH)!;
  relink(withdrawn.notion, id, ELSEWHERE);
  await change(withdrawn.dir, "- Launch date: 2027-02 ([project](project.md))\n", "");
  assert.deepEqual((await withdrawn.brief()).question, [{ section: "Project brief", yours: [LAUNCH], removed: [], instead: [] }], "the brain no longer says it: yours stays");
  for (const asks of [false, true]) {
    const late = await world(context, path);
    const git = gitIn(late.dir);
    git("init", "-q"); git("add", "-A"); git("commit", "-q", "-m", "before the brief");
    if (asks) await givePage(late.dir, NAMED[0]!, pageNumber(1));
    const brief = await before026(late);
    const carlos = late.notion.ids(brief).get(CARLOS)!;
    if (asks) relink(late.notion, carlos, null);
    else {
      assert.equal(linkOn(late.notion, carlos) ?? null, null);
      await givePage(late.dir, NAMED[0]!, pageNumber(1));
      git("add", "-A"); git("commit", "-q", "--amend", "--no-edit");
    }
    await change(late.dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
    const next = await late.brief();
    assert.deepEqual([next.state, next.question?.[0].yours], asks ? ["asks", [CARLOS]] : ["written", undefined], "a page made after the text was sent and recorded with it is no edit; a link that was sent and taken out is");
    assert.equal(linkOn(late.notion, carlos) !== null && linkOn(late.notion, carlos) !== undefined, !asks);
  }
});

test("a page with no toggles gets them, one with others is left whole and recorded, and an Area's goes at its end", async (context) => {
  const bare = await world(context, "program");
  bare.notion.type(PAGE, "A line of yours");
  assert.equal((await bare.brief()).state, "written");
  assert.deepEqual(bare.notion.children(PAGE).map((block) => bare.notion.lineOf(block.id)), ["A line of yours", "Project brief", "Decision log"]);
  assert.equal((await bare.brief(["--back"])).state, "put_back");
  assert.deepEqual(bare.notion.text(PAGE), ["A line of yours"]);

  const renamed = await world(context, "program");
  renamed.notion.toggle(PAGE, "Our brief", BY_HAND);
  const { code, json } = await renamed.cli(["sync", "brief", PROJECT]);
  assert.equal(code, 1);
  assert.deepEqual([json.data.state, json.data.reason], ["failed", "SECTION_NOT_FOUND"]);
  assert.deepEqual(renamed.notion.writes, []);
  assert.equal((await published(renamed.dir))["@content_failed"].reason, "SECTION_NOT_FOUND");
  assert.equal((await renamed.cli(["sync", "brief", PROJECT, "--failed", "WRITE_REFUSED", "--code", "validation_error"])).code, 1);
  assert.deepEqual([(await published(renamed.dir))["@content_failed"].reason, (await published(renamed.dir))["@content_failed"].notion_code], ["WRITE_REFUSED", "validation_error"]);

  const page = parseFrontmatter(await readFile(join(bare.dir, "areas/clients.md"), "utf8")).attributes.notion as string;
  const area = await world(context, "agent", AREA, page);
  area.notion.toggle(page, "My notes", BY_HAND);
  assert.equal((await area.brief()).state, "written");
  assert.deepEqual(area.notion.children(page).map((block) => area.notion.lineOf(block.id)), ["My notes", "Area brain brief"]);
  assert.equal((await area.brief()).state, "written");

  const bareArea = await world(context, "agent", AREA, page);
  assert.equal((await bareArea.brief()).state, "written");
  assert.deepEqual(bareArea.notion.children(page).map((block) => bareArea.notion.lineOf(block.id)), ["Area brain brief"], "a page with nothing in it gets its brief");
});

test("a scheduled run's folder of replies: the newest read of a block counts, and one from before the last edits is read again", async (context) => {
  const { dir, notion, cli } = await world(context, "agent");
  const folder = await mkdtemp(join(tmpdir(), "sync-brief-replies-"));
  context.after(() => rm(folder, { recursive: true, force: true }));
  notion.toggle(PAGE, "Project brief");
  notion.toggle(PAGE, "Decision log");
  let files = 0;
  const save = async (time: string, block: string, tool = "API-get-block-children", results: Json[] = notion.children(block)) => {
    const file = join(folder, `${String(++files).padStart(4, "0")}.${tool}.json`);
    await writeFile(file, JSON.stringify({ object: "list", results, has_more: false, next_cursor: null }));
    await utimes(file, new Date(time), new Date(time));
  };
  const run = async (time: string) => (await cli(["sync", "brief", PROJECT, "--page", folder, "--now", time])).json;
  await save("2026-12-30T09:00:00Z", PAGE, "API-query-data-source", [{ object: "page", id: PAGE }]);
  await save("2026-12-30T09:00:00Z", PAGE);
  const first = await run("2026-12-30T09:00:10Z");
  assert.equal(first.data.state, "write");
  assert.deepEqual((await run("2026-12-30T09:00:20Z")).data.read, [{ block: PAGE }], "the same reply never gives the same edits twice");
  notion.apply(first.data.edits);
  await save("2026-12-30T09:00:30Z", PAGE);
  for (const { block } of (await run("2026-12-30T09:00:40Z")).data.read) await save("2026-12-30T09:00:45Z", block);
  assert.equal((await run("2026-12-30T09:00:50Z")).data.state, "written");
  assert.equal(typeof (await published(dir))["@content"], "string");

  const page = parseFrontmatter(await readFile(join(dir, "areas/clients.md"), "utf8")).attributes.notion as string;
  await save("2026-12-30T09:01:00Z", page, `API-get-block-children-${page.replaceAll("-", "")}`, []);
  const blank = (await cli(["sync", "brief", AREA, "--page", folder, "--now", "2026-12-30T09:01:10Z"])).json;
  assert.equal(blank.data.state, "write", "a blank page is known from its reply's name");
  assert.equal(blank.data.edits[0].children[0].heading_2.rich_text[0].text.content, "Area brain brief");
});

test("a reply that is old, or isn't one of Notion's, writes nothing, and a note with no brief is refused", async (context) => {
  const { dir, cli } = await world(context, "agent");
  const folder = await mkdtemp(join(tmpdir(), "sync-brief-replies-"));
  context.after(() => rm(folder, { recursive: true, force: true }));
  const before = await readFile(join(dir, PROJECT_FILE), "utf8");
  const file = join(folder, `blocks.${PAGE}.1.json`);
  await writeFile(file, JSON.stringify({ object: "list", results: [], has_more: false }));
  await utimes(file, new Date("2026-12-30T08:40:00Z"), new Date("2026-12-30T08:40:00Z"));
  assert.deepEqual((await cli(["sync", "brief", PROJECT, "--page", folder])).json.data.read, [{ block: PAGE }], "an old reply is read again");
  await writeFile(file, JSON.stringify({ rows: [] }));
  assert.equal((await cli(["sync", "brief", PROJECT, "--page", folder])).json.error.code, "INPUT_INVALID");
  assert.equal((await cli(["sync", "brief", "per-3h8w2n6c"])).json.error.code, "USAGE");
  assert.equal((await cli(["sync", "brief", PROJECT, "--answer", "maybe"])).json.error.code, "USAGE");
  assert.equal((await cli(["sync", "brief", PROJECT, "--back"])).json.data.state, "read");
  assert.equal(await readFile(join(dir, PROJECT_FILE), "utf8"), before);
});

const asBlocks = (notion: Notion, id: string): Block[] => notion.children(id).map((raw) => blockOf(raw, asBlocks(notion, raw.id)));

class Written {
  known: Pick<Known, "record" | "names" | "turn"> = { record: null, names: {}, turn: 0 };
  lines = "";
  readonly notion: Notion;
  readonly section: string;
  constructor(notion: Notion, section: string) { this.notion = notion; this.section = section; }

  round(text: string): SectionPlan {
    const plan = planSection(this.section, asBlocks(this.notion, this.section), linesOf(text), knownFrom(this.lines, this.known));
    this.notion.apply(plan.edits);
    if (plan.edits.length === 0) this.lines = plan.lines;
    this.known = { record: plan.record, names: plan.names, turn: this.known.turn + 1 };
    return plan;
  }

  settle(text: string): SectionPlan {
    for (let round = 0; round < 8; round++) { const plan = this.round(text); if (plan.edits.length === 0) return plan; }
    assert.fail("it never settles");
  }
}

test("more than 100 new lines go in several writes, and nested lines keep their place", () => {
  const notion = new Notion("page");
  const section = notion.toggle("page", "Brief");
  const text = Array.from({ length: 230 }, (_, at) => `- line ${at}\n  - inside ${at}\n    - deeper ${at}`).join("\n");
  const plan = new Written(notion, section).settle(text);
  assert.equal(plan.yours.length + plan.removed.length, 0);
  assert.deepEqual(notion.text(section), Array.from({ length: 230 }, (_, at) => [`line ${at}`, `inside ${at}`, `deeper ${at}`]).flat());
});

test("an address Notion gives back in its own form is the same address, and the line isn't written again", () => {
  const notion = new Notion("page");
  const section = notion.toggle("page", "Row");
  const written = new Written(notion, section);
  const text = "- [The offer](https://Example.com/a\u00f1o) and [the site](https://example.com)";
  written.settle(text);
  const [line] = notion.inside.get(section)!;
  assert.deepEqual(notion.blocks.get(line!)!.bulleted_list_item.rich_text.flatMap((part: Json) => part.href ?? []), ["https://example.com/a%C3%B1o", "https://example.com/"], "as Notion keeps them");
  const writes = notion.writes.length;
  written.settle(text);
  assert.equal(notion.writes.length, writes);
  written.settle(text.replace("a\u00f1o", "other"));
  assert.deepEqual(notion.writes.slice(writes).map((edit) => edit.do), ["update"]);
});

test("a link that arrives later changes its line, and a long line keeps every character", () => {
  const notion = new Notion("page");
  const section = notion.toggle("page", "Brief");
  const written = new Written(notion, section);
  const words = "palabra ".repeat(600).trim();
  written.settle(`- Acme \\[EU\\]\n${words}`);
  assert.deepEqual(notion.text(section), ["Acme [EU]", words]);
  const linked = `- [Acme \\[EU\\]](https://www.notion.so/${"a1".repeat(16)})\n${words}`;
  notion.writes = [];
  written.settle(linked);
  assert.deepEqual(notion.writes.map((edit) => edit.do), ["update"]);
  notion.blocks.get(notion.inside.get(section)![0]!)!.bulleted_list_item.rich_text[0].text.link.url = `/${"a1".repeat(16)}`;
  assert.deepEqual(written.round(linked).edits, [], "Notion's own form of the link is the same link");
});

test("new lines go above the first one, and headings you wrote with the brain's words stay yours to keep", () => {
  const notion = new Notion("page");
  const section = notion.toggle("page", "Brief");
  const written = new Written(notion, section);
  const facts = ["## Projects", "- Atlas", "- Boreal"];
  written.settle(facts.join("\n"));
  const kept = notion.inside.get(section)!.slice(1);
  written.settle(["As of 21 Dec 2026", "Highlights:", "- One", ...facts].join("\n"));
  assert.deepEqual(notion.text(section), ["As of 21 Dec 2026", "Highlights:", "One", "Projects", "Atlas", "Boreal"]);
  assert.deepEqual(notion.inside.get(section)!.slice(-2), kept);

  for (const elsewhere of [false, true]) {
    const other = new Notion("page");
    const toggle = other.toggle("page", "Brief");
    const typed = ["Goal", "Sell in Spain", "People", "Ana and Luis"];
    for (const line of typed) other.type(toggle, line);
    const ids = other.inside.get(toggle)!.slice();
    const own = new Written(other, toggle);
    const brief = ["## Status\n- Active", "## Goal\n- Grow", "## People\n- Ana"];
    own.settle(brief.join("\n"));
    assert.deepEqual(other.inside.get(toggle)!.filter((id) => ids.includes(id)), ids, "each block of yours is still there");
    assert.deepEqual(other.text(toggle), [...typed, "Status", "Active", "Goal", "Grow", "People", "Ana"]);
    if (elsewhere) own.known = { record: null, names: {}, turn: 0 };
    own.settle(brief[0]!);
    assert.deepEqual(other.inside.get(toggle)!.slice(0, 4), ids, elsewhere ? "on a computer with no record of the page, the order of the lines tells" : "of two lines that read the same, only the brain's is taken out");
    assert.deepEqual(other.text(toggle), [...typed, "Status", "Active"]);
  }
});

const SEEDS = Number(process.env.SYNC_BRIEF_SEEDS ?? 10);
const FIRST = Number(process.env.SYNC_BRIEF_FIRST ?? 1);

const LABEL = /^[^:]+: /;

type Snapshot = Array<{ name: string; text: string }>;

async function randomRun(context: TestContext, path: Path, language: "en" | "es", seed: number, faults: string[]): Promise<void> {
  const random = seeded(seed * 7919 + (path === "agent" ? 1 : 0) + (language === "es" ? 2 : 0));
  const { dir, notion, web, step, wait } = await world(context, path);
  if (language === "es") {
    const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
    config.notion.language = "es";
    await writeFile(join(dir, "brain.json"), JSON.stringify(config, null, 2));
  }
  const neutral = language === "es" ? "El cerebro quitó la línea que tenía aquí." : "The brain took its line out here.";
  const section = notion.toggle(PAGE, language === "es" ? "Resumen del proyecto" : "Project brief", random(2) === 0 ? ["hand one", "hand two"] : []);
  const log = notion.toggle(PAGE, language === "es" ? "Registro de decisiones" : "Decision log");
  const inside = (id: string): string[] => notion.under(id);
  const mine = new Map<string, string>(inside(section).map((id) => [id, id]));
  const story: string[] = [];
  const shown = (id: string): string => `${mine.has(id) ? "you  " : "brain"} ${id.slice(-3)} ${notion.lineOf(id)}`;
  const fault = (what: string): void => { faults.push(`${path} ${language} seed ${seed}: ${what}\n  ${story.join("\n  ")}\n  on the page:\n  ${inside(section).map(shown).join("\n  ")}`); throw new Error("fault"); };
  const texts = (ids: readonly string[]): string[] => ids.map((id) => notion.lineOf(id));
  const times = (list: readonly string[], line: string): number => list.filter((entry) => entry === line).length;
  const saved = new Map<string, Snapshot>();
  const perhapsSaved = new Map<string, Snapshot>();
  const mineNow = (): Snapshot => inside(section).filter((id) => mine.has(id)).map((id) => ({ name: mine.get(id)!, text: notion.lineOf(id) }));
  let duringTheRun: { touched: Set<string>; justReturned: Set<string>; seen: Snapshot; acts: number } = { touched: new Set(), justReturned: new Set(), seen: [], acts: 0 };
  let lastActs = 0;
  let movedMidRead = false;
  const keptOut = new Set<string>();
  let read = new Set<string>();
  let count = 0; let cuts = 5; let names = 0;

  const person = new Person(notion, random, {
    acts: { "type after": 2, "type inside": 1, "type its words": 1, "type your words again": 1, retype: 1, delete: 1, drag: 1, "put inside": 1 },
    keeps: LABEL, neverTypes: [neutral],
    may: (act, id) => act !== "drag" && act !== "put inside" || notion.inside.get(section)!.includes(id) && (mine.has(id) || read.has(id)),
  });
  person.typed.push(...notion.text(section));
  const { typed } = person;
  const user = (reach?: readonly string[]): string | null => {
    const edit = person.edit(section, reach);
    if (edit === null) return null;
    for (const [id, line] of edit.gone) if (!mine.delete(id) && settled.has(id)) tookOut.add(line);
    for (const id of edit.made) mine.set(id, id);
    if (edit.act === "retype" && !mine.has(edit.block!)) mine.set(edit.block!, `typed ${++names}`);
    story.push(edit.said);
    return edit.act;
  };
  let settled = new Set<string>();
  const tookOut = new Set<string>();
  let pagesGiven = 0;
  const brain = async (): Promise<void> => {
    const now = await readFile(join(dir, BRIEF_FILE), "utf8");
    const namesOneOut = NAMED.filter((path) => [...tookOut].some((line) => now.includes(`[${line.split(" — ").at(path.includes("/meetings/") ? 1 : 0)}](../../${path})`)));
    if (random(namesOneOut.length > 0 ? 2 : 3) === 0) {
      const among = namesOneOut.length > 0 ? namesOneOut : NAMED;
      const named = among[random(among.length)]!;
      await givePage(dir, named, pageNumber(++pagesGiven));
      story.push(`${named} gets page ${pagesGiven}`);
      return;
    }
    const text = await readFile(join(dir, BRIEF_FILE), "utf8");
    const items = text.match(/^- .*$/gm)!.filter((line) => line !== "- None");
    const item = items[random(items.length)]!;
    const other = items[random(items.length)]!;
    const kind = random(6);
    const yours = typed.length > 0 ? typed[random(typed.length)]! : `fact ${++count}`;
    const next = kind === 0 && items.length > 3 ? "" : kind === 1 ? `${item}\n- fact ${++count}\n` : kind === 4 ? `${item}\n- ${yours}\n` : kind === 5 ? `- ${yours}\n` : item.includes(": ") ? `${item.split(": ")[0]}: value ${++count}\n` : `- fact ${++count}\n`;
    if (kind === 3 && item !== other) await writeFile(join(dir, BRIEF_FILE), text.replace(`${item}\n`, "@@\n").replace(`${other}\n`, `${item}\n`).replace("@@\n", `${other}\n`));
    else await writeFile(join(dir, BRIEF_FILE), text.replace(`${item}\n`, () => next));
    story.push(kind === 3 ? `the brain swaps ${item} and ${other}` : `the brain changes ${item} to ${next.trim() || "nothing"}`);
  };
  const files = async (): Promise<string[]> => (await readdir(join(dir, TEXTS_DIR)).catch(() => [] as string[])).filter((name) => /\.\d+\.json$/.test(name)).sort((a, b) => Number(a.split(".")[1]) - Number(b.split(".")[1]));

  const onPage = ({ name, text }: { name: string; text: string }): boolean => [...mine].some(([id, own]) => own === name && notion.blocks.has(id) && notion.lineOf(id) === text);
  const learn = async (returning: Snapshot, perhaps: Snapshot): Promise<void> => {
    const { sections } = JSON.parse(await readFile(join(dir, TEXTS_DIR, `${PAGE.replaceAll("-", "")}.record.json`), "utf8"));
    const gone = returning.filter((line) => !onPage(line));
    for (const id of (sections["Project brief"]?.others ?? []) as string[]) {
      if (mine.has(id) || !notion.blocks.has(id)) continue;
      const at = gone.findIndex(({ text }) => text === notion.lineOf(id));
      const maybe = perhaps.find((line) => line.text === notion.lineOf(id) && !onPage(line));
      if (at < 0 && maybe === undefined && movedMidRead) { mine.set(id, id); continue; }
      if (at < 0 && maybe !== undefined) { mine.set(id, maybe.name); continue; }
      if (at < 0) fault(`a line of the brain's counts as yours, ${shown(id)}`);
      mine.set(id, gone.splice(at, 1)[0]!.name);
    }
  };
  const allowed = (edit: Edit, mayTake: ReadonlyMap<string, string>): void => {
    const plain = (rich: readonly Json[]): string => JSON.stringify(rich.map((part) => [part.text.content, part.text.link?.url]));
    if (edit.do === "update" && plain(edit.rich_text) === plain(notion.blocks.get(edit.block)![edit.type].rich_text) && notion.lineOf(edit.block) !== "") fault(`an edit that changes nothing, ${shown(edit.block)} ${JSON.stringify([edit.rich_text, notion.blocks.get(edit.block)])}`);
    if (edit.do !== "append" && mine.has(edit.block) && mayTake.get(edit.block) !== notion.lineOf(edit.block)) fault(`${edit.do} of a line of yours, ${shown(edit.block)}`);
    if (edit.do === "delete" && inside(edit.block).some((id) => mine.has(id) && mayTake.get(id) !== notion.lineOf(id))) fault(`a line of yours goes with ${shown(edit.block)}`);
  };
  const told = (edit: Edit): string => `${edit.do} ${edit.block.slice(-3)}${edit.do === "delete" ? "" : ` "${(edit.do === "update" ? [edit.rich_text] : edit.children.map((line: Json) => line[line.type].rich_text)).map((rich: Json[]) => rich.map((part) => part.text.content).join("")).join(" | ")}"`}`;
  const runWithYou = async (args: string[], mayTake: ReadonlyMap<string, string>, acts: number): Promise<Json> => {
    duringTheRun = { touched: new Set(), justReturned: new Set(), seen: [], acts: 0 };
    let looking: string | null = null;
    let wrong: unknown = null;
    const cut = cuts > 0 && random(2) === 0;
    const faulty = cuts > 0 && random(3) === 0;
    web!.readsAfterACut = random(2) === 0;
    const youAct = (theirs: readonly string[], midRead: boolean): void => {
      const was = mineNow();
      const notKnownYet = inside(section).filter((id) => !mine.has(id)).map((id) => ({ id, text: notion.lineOf(id) }));
      const act = user(inside(section).filter((id) => !theirs.includes(id)));
      if (act === null) return;
      if ((act === "drag" || act === "put inside") && midRead) movedMidRead = true;
      duringTheRun.acts += 1;
      const is = mineNow();
      for (const { id, text } of notKnownYet) if (!notion.blocks.has(id) || notion.lineOf(id) !== text) duringTheRun.justReturned.add(text);
      for (const line of was) if (!is.some((each) => each.name === line.name && each.text === line.text)) duringTheRun.touched.add(line.name);
      duringTheRun.seen.push(...was, ...is);
    };
    const checked = new CheckedLine();
    web!.before = (asking) => {
      const { method, block, edit } = asking;
      const line = checked.asked(asking, notion.pages.has(block));
      try {
        if (edit !== null) {
          looking = null;
          if (!notion.inside.has(edit.block)) return undefined;
          allowed(edit, mayTake);
          if (duringTheRun.acts < acts && random(8) === 0) {
            story.push(`${told(edit)} has to wait`);
            youAct([], false);
            return "asks to wait";
          }
          if (!faulty || random(4) > 0) return undefined;
          const fault = random(2) === 0 ? "arrives, unanswered" as const : "never arrives" as const;
          story.push(`${told(edit)} ${fault}`);
          return fault;
        }
        assert.equal(method, "GET");
        const theirs = line === null || !notion.blocks.has(line) ? [] : [line, ...inside(line)];
        if (duringTheRun.acts < acts && random(10) === 0) youAct(theirs, looking === null && !notion.pages.has(block));
        if (notion.pages.has(block) || block === section) looking = null;
        else if (looking === null) looking = block;
        for (const id of notion.inside.get(block) ?? []) read.add(id);
      } catch (cause) { wrong ??= cause; return "busy"; }
      return undefined;
    };
    web!.written = (edit) => {
      story.push(`${args.join(" ") || "a run"} makes ${told(edit)}`);
      if (edit.do !== "append") mine.delete(edit.block);
      for (const id of mine.keys()) if (!notion.blocks.has(id)) mine.delete(id);
    };
    const data = await step(args, cut ? random(8) : undefined).finally(() => { web!.before = () => undefined; web!.written = () => {}; web!.readsAfterACut = true; });
    if (wrong !== null) throw wrong;
    lastActs = duringTheRun.acts;
    if (data.state === "stopped") {
      cuts--;
      story.push(`it stops: ${data.reason ?? "no read"}`);
      if (data.reason === "NO_ANSWER" && random(3) > 0 || data.reason === "RECENT") wait(11);
    }
    return data;
  };
  const drive = async (given: string[], mayTake: ReadonlyMap<string, string>): Promise<Json> => {
    let args = given;
    let acts = 4;
    let returning: Snapshot = [];
    for (let round = 0; round < 25; round++) {
      const page = inside(section).map((id) => ({ name: mine.get(id)!, text: notion.lineOf(id) })).filter(({ name }) => name !== undefined);
      const before = new Set(inside(section));
      const last = (await files()).at(-1);
      const data = web === null ? await step(args) : await runWithYou(args, mayTake, acts);
      if (web === null) read = before;
      const there = await files();
      for (const name of saved.keys()) if (!there.includes(name) && data.state !== "put_back") saved.delete(name);
      for (const name of there) if (!saved.has(name)) { saved.set(name, page.filter((line) => !duringTheRun.touched.has(line.name))); perhapsSaved.set(name, duringTheRun.seen); }
      if (given[0] === "--back" && last !== undefined && saved.has(last)) returning = saved.get(last)!;
      if (given[0] === "--back" && data.state !== "stopped") await learn(returning, [...(last === undefined ? [] : perhapsSaved.get(last) ?? []), ...duringTheRun.seen]);
      if (web !== null) {
        acts -= duringTheRun.acts;
        if (data.state === "stopped") {
          if (random(3) === 0) user();
          if (random(3) === 0) await brain();
          if (random(2) === 0) args = [];
          continue;
        }
        if (duringTheRun.acts > 0 && data.state !== "put_back") { acts = 0; continue; }
        return data;
      }
      if (data.state !== "write") return data;
      story.push(`${args.join(" ") || "a run"} gives ${(data.edits as Edit[]).map(told).join("; ")}`);
      for (const edit of data.edits as Edit[]) allowed(edit, mayTake);
      const cut = cuts > 0 && random(2) === 0 ? random(data.edits.length + 1) : data.edits.length;
      const applied = (data.edits as Edit[]).slice(0, cut);
      notion.apply(applied);
      for (const edit of applied) if (edit.do !== "append") mine.delete(edit.block);
      for (const id of mine.keys()) if (!notion.blocks.has(id)) mine.delete(id);
      if (cut === data.edits.length) continue;
      cuts--;
      story.push(`cut after ${cut} of ${data.edits.length}`);
      if (random(3) === 0) user();
      if (random(3) === 0) await brain();
      if (random(2) === 0) args = [];
    }
    return fault("it never settles") as never;
  };
  const check = async (data: Json): Promise<void> => {
    const ids = inside(section);
    const brief = await plainBrief(dir);
    const own = texts(ids.filter((id) => !mine.has(id)));
    const asks = (data.question ?? []).filter((entry: Json) => !entry.section.includes("Decision") && !entry.section.includes("Registro"));
    if (!movedMidRead) for (const line of new Set(own)) if (line !== neutral && times(own, line) > times(brief, line)) fault(`${brief.includes(line) ? "a line of the brain's is doubled" : "a line the brain withdrew is left"}, ${line}`);
    const recorded = await published(dir);
    const yours = texts(ids.filter((id) => mine.has(id))).filter((line) => !acceptedIn(recorded, line));
    if (!movedMidRead) for (const line of asks.flatMap((entry: Json) => entry.yours) as string[]) if (!yours.includes(line)) fault(`a line of the brain's is called yours, ${line}`);
    if (data.state === "asks") for (const line of new Set(yours)) if (times(asks.flatMap((entry: Json) => entry.yours), line) !== times(yours, line)) fault(`a line of yours isn't told from the brain's, ${line}`);
    const held = new Set([...keptOut, ...asks.flatMap(heldBack)]);
    for (const line of tookOut) if (times(brief, line) !== 1 || typed.includes(line)) tookOut.delete(line);
    if (data.state !== "put_back" && !movedMidRead) for (const line of tookOut) if (!held.has(line) && times(own, line) >= times(brief, line)) fault(`a line you took out is back, and nothing asks, ${line}`);
    settled = new Set(ids.filter((id) => !mine.has(id)));
    if (data.state !== "put_back") for (const line of new Set(brief)) if (!held.has(line) && times(own, line) < times(brief, line)) fault(`a line of the brain's is missing, ${line}`);
    if (notion.text(log).length > 0 && data.state !== "put_back" && notion.text(log).length !== new Set(inside(log)).size) fault("the log");
  };
  const quiet = async (): Promise<void> => {
    const again = await step();
    if ((again.edits ?? []).length > 0) fault(`with nothing new it writes again: ${JSON.stringify(again.edits).slice(0, 300)}`);
  };

  try {
    for (let turn = 0; turn < 12; turn++) {
      const what = random(6);
      if (what < 2) { user(); continue; }
      if (what === 2) { await brain(); continue; }
      const run = await drive([], new Map());
      story.push(`a run ends ${run.state}`);
      await check(run); await quiet();
      if (run.state === "asks" && random(3) > 0) {
        const kind = random(2) === 0 ? "yours" : "brain";
        const asked = new Set((run.question as Json[]).flatMap((entry) => entry.yours as string[]));
        if (kind === "yours") for (const entry of run.question) for (const line of heldBack(entry)) keptOut.add(line);
        if (random(2) === 0) await brain();
        const recorded = await published(dir);
        const shownThen = new Map(kind === "yours" ? [] : inside(section).filter((id) => mine.has(id) && asked.has(notion.lineOf(id)) && !acceptedIn(recorded, notion.lineOf(id))).map((id) => [id, notion.lineOf(id)]));
        const end = await drive(["--answer", kind, "--question", run.asked], shownThen);
        if (kind === "brain") tookOut.clear();
        story.push(`${kind} ends ${end.state}`);
        const waiting = (end.question ?? []).flatMap((entry: Json) => entry.yours) as string[];
        const waits = new Set(waiting);
        const stillYours = (line: string): number => inside(section).filter((id) => mine.has(id) && notion.lineOf(id) === line).length;
        for (const [id, line] of shownThen) if (mine.has(id) && notion.lineOf(id) === line && times(waiting, line) < stillYours(line) && (await plainBrief(dir)).includes(line)) mine.delete(id);
        for (const [id, line] of shownThen) if (mine.has(id) && notion.lineOf(id) === line && !waits.has(line)) fault(`"brain" was answered and the line stays, ${shown(id)}`);
        await check(end); await quiet();
      }
      if (random(4) === 0) {
        if (random(2) === 0) await brain();
        const last = (await files()).at(-1);
        if (last === undefined) continue;
        const due = saved.get(last)!;
        const end = await drive(["--back"], new Map());
        tookOut.clear();
        story.push(`the way back ends ${end.state}`);
        if (end.state === "put_back") {
          for (const line of due) if (!onPage(line) && !duringTheRun.touched.has(line.name) && !duringTheRun.justReturned.has(line.text)) fault(`a line of yours isn't back, ${line.text}`);
          saved.delete(last);
          keptOut.clear();
        }
        if (lastActs === 0) await check(end);
      }
    }
    for (let round = 0; (await files()).length > 0; round++) {
      cuts = 0;
      if (round > 9 || (await drive(["--back"], new Map())).state !== "put_back") fault("a text saved can't be reached");
    }
  } catch (error) {
    if ((error as Error).message !== "fault") throw new Error(`${path} ${language} seed ${seed}\n${story.join("\n")}`, { cause: error });
  }
}

const heldBack = (entry: Json): string[] => [...entry.removed, ...entry.instead].map((line: string) => line.replace(/ \(https:\/\/\S+\)$/, ""));
const acceptedIn = (recorded: Json, line: string): boolean => Object.values((recorded["@lines"] ?? {}) as Record<string, string>).some((words) => words.split(" ").includes(`+${printOf(line)}`));

for (const path of ["program", "agent"] as const) for (const language of ["en", "es"] as const) {
  test(`${path}, ${language}: random edits, cuts, answers, ways back and withdrawals, with words both of you say: each line stays whose it is, by its block`, async (context) => {
    const faults: string[] = [];
    for (let seed = FIRST; seed < FIRST + SEEDS; seed++) await randomRun(context, path, language, seed, faults);
    assert.equal(faults.length, 0, `${faults.length} of ${SEEDS} runs\n${faults.join("\n\n")}`);
  });
}

async function lossRun(context: TestContext, path: Path, seed: number): Promise<void> {
  const random = seeded(seed * 6007 + (path === "agent" ? 1 : 0));
  const { dir, notion, web, step } = await world(context, path);
  let section = notion.toggle(PAGE, "Project brief", ["typed first"]);
  notion.toggle(PAGE, "Decision log");
  const record = join(dir, TEXTS_DIR, `${PAGE.replaceAll("-", "")}.record.json`);
  const story: string[] = [];
  const fail = (what: string): never => assert.fail(`${path} seed ${seed}: ${what}\n  ${story.join("\n  ")}\n  on the page:\n  ${notion.text(section).join("\n  ")}`);
  const mine = new Map<string, string>([[notion.ids(section).get("typed first")!, "typed first"]]);
  const saved = new Map<string, string[]>();
  const changed = new Set<string>();
  let count = 0; let losses = 6;
  const inside = (id: string): string[] => notion.under(id);
  const drop = (id: string): void => { for (const gone of [...inside(id), id]) mine.delete(gone); notion.remove(id); };
  const files = async (): Promise<string[]> => (await readdir(join(dir, TEXTS_DIR)).catch(() => [] as string[])).filter((name) => /\.\d+\.json$/.test(name));
  const person = new Person(notion, random, {
    acts: { "type after": 2, "type an empty line": 1, "type inside": 3, retype: 9, delete: 3 },
    keeps: LABEL,
    may: (act, id) => act !== "retype" || notion.lineOf(id) !== "",
  });
  const user = (): void => {
    const again = inside(section).filter((id) => changed.has(id));
    const edit = again.length > 0 && random(3) > 0 ? person.edit(section, again, { retype: 1 }) : person.edit(section);
    if (edit === null) return;
    for (const id of edit.gone.keys()) mine.delete(id);
    if (edit.act === "retype") changed.add(edit.block!);
    for (const id of [...edit.made, ...edit.act === "retype" ? [edit.block!] : []]) if (notion.lineOf(id) !== "") mine.set(id, notion.lineOf(id));
    story.push(`${edit.said}: ${notion.text(section).join(" | ")}`);
  };
  const drive = async (given: string[], mayTake: ReadonlySet<string>): Promise<Json> => {
    for (let round = 0; round < 25; round++) {
      if (random(4) === 0) { await rm(record, { force: true }); story.push("the record is lost"); }
      const before = [...mine.values()];
      const allowed = (edit: Edit): void => { if (edit.do !== "append" && mine.has(edit.block) && !mayTake.has(notion.lineOf(edit.block))) fail(`${edit.do} of "${notion.lineOf(edit.block)}"`); };
      const written = (edit: Edit): void => {
        if (edit.do !== "append") mine.delete(edit.block);
        for (const id of mine.keys()) if (!notion.blocks.has(id)) mine.delete(id);
      };
      let wrong: unknown = null;
      if (web !== null) {
        web.readsAfterACut = random(2) === 0;
        web.before = ({ edit }) => {
          try { if (edit !== null && notion.inside.has(edit.block)) allowed(edit); } catch (cause) { wrong ??= cause; return "busy"; }
          if (losses > 0 && random(25) === 0 && existsSync(record)) { losses--; rmSync(record); story.push("the record is lost during the run"); }
          return undefined;
        };
        web.written = written;
      }
      const data = await step(given, web !== null && random(3) === 0 ? random(6) : undefined);
      if (wrong !== null) throw wrong;
      const there = await files();
      for (const name of there) if (!saved.has(name)) saved.set(name, before);
      for (const [name, lines] of saved) if (!there.includes(name)) {
        saved.delete(name);
        for (const line of lines) if (!notion.children(PAGE).some((block) => notion.text(block.id).includes(line))) fail(`the copy went and "${line}" isn't on the page`);
      }
      story.push(`${given.join(" ") || "a run"} gives ${data.state} ${JSON.stringify((data.edits ?? []).map((edit: Json) => [edit.do, edit.block.slice(-3)]))}`);
      section = notion.children(PAGE).find((block) => notion.lineOf(block.id) === "Project brief")?.id ?? section;
      if (data.state === "stopped") continue;
      if (data.state !== "write") return data;
      for (const edit of data.edits as Edit[]) allowed(edit);
      const applied = (data.edits as Edit[]).slice(0, random(3) === 0 ? random(data.edits.length + 1) : data.edits.length);
      notion.apply(applied);
      section = notion.children(PAGE).find((block) => notion.lineOf(block.id) === "Project brief")?.id ?? section;
      for (const edit of applied) written(edit);
    }
    return fail("it never settles");
  };
  const back = async (): Promise<void> => {
    if ((await files()).length > 0) await drive(["--back"], new Set());
  };
  for (let turn = 0; turn < 14; turn++) {
    const what = random(8);
    if (what < 3) { user(); continue; }
    if (what === 3) { await change(dir, /^- Budget: .*$/m.exec(await readFile(join(dir, BRIEF_FILE), "utf8"))![0], `- Budget: value ${++count}`); continue; }
    if (what === 4) { await back(); continue; }
    const run = await drive([], new Set());
    if (run.state === "asks" && random(3) > 0) {
      const kind = random(4) === 0 ? "yours" : "brain";
      await drive(["--answer", kind, "--question", run.asked], new Set((run.question as Json[]).flatMap((entry) => entry.yours as string[])));
      if (kind === "brain" && random(2) === 0) { user(); await back(); }
    }
  }
  if (random(3) === 0) { drop(section); story.push("you delete the toggle"); }
  for (let backs = 0; (await files()).length > 0; backs++) { if (backs > 40) fail("a text saved can't be reached"); await back(); }
}

for (const path of ["program", "agent"] as const) test(`${path}: with the record lost at any moment, no copy of your text goes before the page has it all, and every command ends`, async (context) => {
  for (let seed = FIRST; seed < FIRST + SEEDS; seed++) await lossRun(context, path, seed);
});
