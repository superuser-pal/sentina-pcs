import "./git-env.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, utimes, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { blockOf, knownFrom, linesOf, planSection, type Block, type Edit } from "../src/lib/brief-lines.ts";
import { TEXTS_DIR } from "../src/lib/brief-page.ts";
import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import type { SecureStore } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

type Json = Record<string, any>;
const NOW = "2026-12-30T09:00:00Z";
const PROJECT = "prj-9x4t1b7e";
const PROJECT_FILE = "projects/acme-website/project.md";
const BRIEF_FILE = "projects/acme-website/brief.md";
const PAGE = "2b3c4d5e-6f7a-4b9c-8d1e-2f3a4b5c6d7e";
const AREA = "area-2m7c4h8n";
const BY_HAND = ["The client pays late in summer.", "Call Lucía before any launch.", "None"];

class Notion {
  made = 0;
  writes: Edit[] = [];
  readonly blocks = new Map<string, Json>();
  readonly inside = new Map<string, string[]>();

  constructor(page: string) { this.inside.set(page, []); }

  add(parent: string, given: Json, after: string | null = null): string {
    const id = `b0000000-0000-4000-8000-${String(++this.made).padStart(12, "0")}`;
    const { children = [], ...own } = structuredClone(given[given.type]);
    for (const part of own.rich_text ?? []) {
      part.plain_text = part.plain_text ?? part.text?.content ?? "";
      part.annotations = { bold: false, italic: false, strikethrough: false, underline: false, code: false, color: "default", ...part.annotations };
      part.href = part.text?.link?.url ?? null;
    }
    this.blocks.set(id, { object: "block", id, type: given.type, parent: parent === [...this.inside.keys()][0] ? { type: "page_id", page_id: parent } : { type: "block_id", block_id: parent }, in_trash: false, [given.type]: own });
    const list = this.inside.get(parent) ?? [];
    list.splice(after === null ? list.length : list.indexOf(after) + 1, 0, id);
    this.inside.set(parent, list);
    this.inside.set(id, []);
    for (const child of children) this.add(id, child);
    return id;
  }

  toggle(page: string, name: string, lines: readonly string[] = []): string {
    const id = this.add(page, { type: "heading_2", heading_2: { rich_text: [{ type: "text", text: { content: name } }], is_toggleable: true } });
    for (const line of lines) this.type(id, line);
    return id;
  }

  type(parent: string, text: string, after: string | null = null): string {
    return this.add(parent, { type: "paragraph", paragraph: { rich_text: [{ type: "text", text: { content: text } }] } }, after);
  }

  retype(id: string, text: string): void {
    const block = this.blocks.get(id)!;
    block[block.type].rich_text = [{ type: "text", text: { content: text }, plain_text: text }];
  }

  remove(id: string): void {
    for (const list of this.inside.values()) if (list.includes(id)) list.splice(list.indexOf(id), 1);
    this.blocks.delete(id);
  }

  children(id: string): Json[] {
    return (this.inside.get(id) ?? []).map((child) => ({ ...this.blocks.get(child)!, has_children: (this.inside.get(child) ?? []).length > 0 }));
  }

  apply(edits: readonly Edit[]): void {
    for (const edit of edits) {
      this.writes.push(edit);
      if (edit.do === "delete") { assert.ok(this.blocks.has(edit.block)); this.remove(edit.block); }
      else if (edit.do === "update") {
        const block = this.blocks.get(edit.block)!;
        assert.equal(block.type, edit.type, "Notion doesn't change a block's type");
        block[edit.type].rich_text = edit.rich_text.map((part: Json) => ({ ...part, plain_text: part.text?.content ?? "", href: part.text?.link?.url ?? null }));
      } else {
        assert.ok(edit.children.length > 0 && edit.children.length <= 100, "Notion takes at most 100 children");
        let after = edit.after;
        for (const child of edit.children) after = this.add(edit.block, child as Json, after);
      }
    }
  }

  text(id: string): string[] {
    return this.children(id).flatMap((block) => [(block[block.type].rich_text ?? []).map((part: Json) => part.plain_text).join(""), ...this.text(block.id)]);
  }

  ids(id: string): Map<string, string> {
    return new Map(this.children(id).map((block) => [this.lineOf(block.id), block.id]));
  }

  lineOf(id: string): string {
    const block = this.blocks.get(id)!;
    return (block[block.type].rich_text ?? []).map((part: Json) => part.plain_text).join("");
  }
}

const noStore: SecureStore = {
  available: true,
  async prompt() { return { problem: "empty", copyLeft: null }; },
  async read() { return null; },
  async presence() { return "missing"; },
  async remove() { return { removed: false, message: "" }; },
};

type Path = "program" | "agent";
interface World { dir: string; notion: Notion; brief(args?: string[], cut?: number): Promise<Json>; step(args?: string[]): Promise<Json>; cli(args: string[], env?: NodeJS.ProcessEnv): Promise<{ code: number; json: Json }> }

async function world(context: TestContext, path: Path, id = PROJECT, page = PAGE): Promise<World> {
  const dir = await realpath(await fixtureCopy(context));
  const outside = await realpath(await mkdtemp(join(tmpdir(), "sync-brief-")));
  context.after(() => rm(outside, { recursive: true, force: true }));
  const notion = new Notion(page);
  let env: NodeJS.ProcessEnv = { PATH: process.env.PATH };
  if (path === "program") {
    const server = createServer((request, response) => {
      const url = new URL(request.url ?? "", "http://stand.in");
      const block = /\/blocks\/([^/]+)\/children$/.exec(url.pathname)?.[1];
      assert.equal(request.method, "GET", "the program writes no page body (0169)");
      const all = block === undefined ? [] : notion.children(block);
      const from = Number(url.searchParams.get("start_cursor") ?? 0);
      const more = all.length > from + 5;
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ object: "list", results: all.slice(from, from + 5), has_more: more, next_cursor: more ? String(from + 5) : null }));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    context.after(() => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }));
    env = { ...env, UB_TEST_NOTION_API: `http://127.0.0.1:${(server.address() as { port: number }).port}/v1` };
  }
  const cli = async (args: string[]) => {
    setInstalledProductRootForTests(await testPackageRoot());
    const out: string[] = [];
    const code = await runCli([...args, "--brain", dir, ...(args.includes("--now") ? [] : ["--now", NOW]), "--json"], { io: { stdout: { write: (text) => out.push(String(text)) }, stderr: { write: () => true } }, env, homeDirectory: outside, secureStore: noStore, notionPace: { sleep: async () => {}, clock: () => 0, interval: 0, timeout: 5000, backoff: [], patience: 0 } });
    return { code, json: JSON.parse(out.join("")) as Json };
  };
  let folders = 0;
  const step = async (args: string[] = []): Promise<Json> => {
    if (path === "program") { const { json } = await cli(["sync", "brief", id, ...args]); assert.ok(json.ok, JSON.stringify(json.error)); return json.data; }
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
        await utimes(file, new Date(NOW), new Date(NOW));
      }
    }
  };
  const brief = async (args: string[] = [], cut?: number): Promise<Json> => {
    for (let round = 0; round < 8; round++) {
      const data = await step(args);
      if (data.state !== "write") return data;
      notion.apply(cut === undefined ? data.edits : data.edits.slice(0, cut));
      if (cut !== undefined) return data;
    }
    assert.fail("the brief never settles");
  };
  return { dir, notion, brief, step, cli };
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

    assert.equal((await brief(["--answer", "yours"])).state, "written");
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
    assert.equal((await brief(["--answer", "brain"])).state, "written");
    assert.deepEqual(notion.text(section), await plainBrief(dir));
    assert.equal((await brief(["--back"])).state, "put_back", "and the answer can be taken back");
    assert.ok(notion.text(section).includes("Budget: ask Ana"));
  });

  test(`${path}: the saved text puts the page back as it was`, async (context) => {
    const { dir, notion, brief, step } = await world(context, path);
    const section = notion.toggle(PAGE, "Project brief", BY_HAND);
    const log = notion.toggle(PAGE, "Decision log");
    notion.add(section, { type: "bulleted_list_item", bulleted_list_item: { rich_text: [{ type: "text", text: { content: "with " } }, { type: "text", text: { content: "a link", link: { url: "https://example.com/a" } }, annotations: { bold: true } }], children: [{ type: "paragraph", paragraph: { rich_text: [{ type: "text", text: { content: "and one inside" } }] } }] } });
    notion.add(section, { type: "image", image: { type: "external" } });
    const before = JSON.stringify([notion.children(section), notion.text(section), notion.text(log)]);
    const first = await step();
    assert.equal(first.state, "write");
    const saved = JSON.parse(await readFile(join(dir, first.saved), "utf8"));
    assert.equal(saved.page_id, PAGE);
    if (process.platform !== "win32") assert.equal((await stat(join(dir, first.saved))).mode & 0o077, 0, "only you can read it");
    await brief();
    await change(dir, "Budget: 80000 EUR", "Budget: 95000 EUR");
    await brief();
    assert.deepEqual((await readdir(join(dir, TEXTS_DIR))).filter((name) => !name.endsWith(".sent.json")), [first.saved.split("/").at(-1)], "it is saved before the first change, once");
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
}

async function rewrite(dir: string): Promise<void> {
  await change(dir, "- Budget: 80000 EUR ([project](project.md))\n", "- Budget: 1 EUR ([project](project.md))\n- Colour: blue ([project](project.md))\n");
  await change(dir, "- Launch date: 2027-02 ([project](project.md))\n", "");
  await change(dir, "## Documents\n- None", "## Papers\n1. One\n1. Two");
}

test("a page from 0.25.0, with no lines recorded: what the brain wrote is known from Git and replaced, what you typed stays", async (context) => {
  const { dir, notion, brief } = await world(context, "program");
  const git = (...args: string[]) => { const run = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: dir, encoding: "utf8" }); assert.equal(run.status, 0, run.stderr); };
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

test("more than 100 new lines go in several writes, and nested lines keep their place", () => {
  const notion = new Notion("page");
  const section = notion.toggle("page", "Brief");
  const text = Array.from({ length: 230 }, (_, at) => `- line ${at}\n  - inside ${at}\n    - deeper ${at}`).join("\n");
  let lines = "";
  const sent = new Set<string>();
  for (let round = 0; ; round++) {
    assert.ok(round < 8);
    const plan = planSection(section, asBlocks(notion, section), linesOf(text), knownFrom(lines, sent));
    plan.sent.forEach((print) => sent.add(print));
    if (plan.edits.length === 0) { lines = plan.lines; assert.equal(plan.yours.length + plan.removed.length, 0); break; }
    notion.apply(plan.edits);
  }
  assert.deepEqual(notion.text(section), Array.from({ length: 230 }, (_, at) => [`line ${at}`, `inside ${at}`, `deeper ${at}`]).flat());
});

test("a link that arrives later changes its line, and a long line keeps every character", () => {
  const notion = new Notion("page");
  const section = notion.toggle("page", "Brief");
  const write = (text: string, lines = "") => { const plan = planSection(section, asBlocks(notion, section), linesOf(text), knownFrom(lines)); notion.apply(plan.edits); return plan; };
  const words = "palabra ".repeat(600).trim();
  write(`- Acme \\[EU\\]\n${words}`);
  assert.deepEqual(notion.text(section), ["Acme [EU]", words]);
  const linked = `- [Acme \\[EU\\]](https://www.notion.so/${"a1".repeat(16)})\n${words}`;
  const held = write(linked).lines;
  assert.deepEqual(notion.writes.slice(1).map((edit) => edit.do), ["update"]);
  notion.blocks.get(notion.inside.get(section)![0]!)!.bulleted_list_item.rich_text[0].text.link.url = `/${"a1".repeat(16)}`;
  assert.deepEqual(write(linked, held).edits, [], "Notion's own form of the link is the same link");
});

test("new lines go above the first one, and headings you wrote with the brain's words stay yours to keep", () => {
  const notion = new Notion("page");
  const section = notion.toggle("page", "Brief");
  const settle = (text: string, lines = "", theirs = new Set<string>()): string => {
    const sent = new Set<string>();
    for (let round = 0; round < 6; round++) {
      const plan = planSection(section, asBlocks(notion, section), linesOf(text), knownFrom(lines, sent, new Set(), theirs));
      plan.sent.forEach((print) => sent.add(print));
      if (plan.edits.length === 0) return plan.lines;
      notion.apply(plan.edits);
    }
    assert.fail("it never settles");
  };
  const facts = ["## Projects", "- Atlas", "- Boreal"];
  const lines = settle(facts.join("\n"));
  const kept = notion.inside.get(section)!.slice(1);
  settle(["As of 21 Dec 2026", "Highlights:", "- One", ...facts].join("\n"), lines);
  assert.deepEqual(notion.text(section), ["As of 21 Dec 2026", "Highlights:", "One", "Projects", "Atlas", "Boreal"]);
  assert.deepEqual(notion.inside.get(section)!.slice(-2), kept);

  for (const id of notion.inside.get(section)!.slice()) notion.remove(id);
  const typed = ["Goal", "Sell in Spain", "People", "Ana and Luis"];
  for (const line of typed) notion.type(section, line);
  const ids = notion.inside.get(section)!.slice();
  const written = settle("## Status\n- Active\n\n## Goal\n- Grow\n\n## People\n- Ana", "", new Set(ids));
  assert.deepEqual(notion.inside.get(section)!.filter((id) => ids.includes(id)), ids, "each block of yours is still there");
  assert.deepEqual(ids.map((id) => notion.lineOf(id)), typed);
  assert.deepEqual(notion.text(section).slice(4), ["Status", "Active", "Goal", "Grow", "People", "Ana"]);
  settle("## Status\n- Active", written);
  for (const line of typed) assert.ok(notion.text(section).includes(line), "two lines that read the same, one of them yours: neither is taken out");
});

test("whatever you do to a brief and wherever a write stops, your lines stay and the brain's settle", () => {
  let seed = 764;
  const random = (below: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % below; };
  for (let run = 0; run < 400; run++) {
    const notion = new Notion("page");
    const section = notion.toggle("page", "Brief");
    const facts = Array.from({ length: 6 }, (_, at) => `fact ${at}`);
    let lines = "";
    let sent = new Set<string>(); let dropped = new Set<string>();
    const yours = new Set<string>();
    const text = () => ["## Status", ...facts.map((fact) => `- ${fact}`), "## Goal", "- None", "## People", "- None"].join("\n");
    for (let turn = 0; turn < 5; turn++) {
      for (let round = 0; ; round++) {
        assert.ok(round < 8, `run ${run} settles`);
        const plan = planSection(section, asBlocks(notion, section), linesOf(text()), knownFrom(lines, sent, dropped));
        if (plan.edits.length === 0) { lines = plan.lines; sent = new Set(); dropped = new Set(); break; }
        plan.sent.forEach((print) => sent.add(print)); plan.dropped.forEach((print) => dropped.add(print));
        const cut = random(3) === 0 ? random(plan.edits.length + 1) : plan.edits.length;
        notion.apply(plan.edits.slice(0, cut));
        if (cut < plan.edits.length && random(2) === 0) facts[random(facts.length)] = `fact ${run}.${turn}.${round} cut`;
      }
      for (const line of yours) assert.ok(notion.text(section).includes(line), `run ${run}: ${line} is still there`);
      assert.ok(notion.text(section).includes("Status"));
      const blocks = notion.inside.get(section)!;
      const typed = `yours ${run}.${turn}`;
      if (random(2) === 0) { notion.type(section, typed, blocks[random(blocks.length)]!); yours.add(typed); }
      if (random(3) === 0) {
        const id = blocks[random(blocks.length)]!;
        if (/^fact/.test(notion.lineOf(id))) { notion.retype(id, `${typed} edited`); yours.add(`${typed} edited`); }
      }
      facts[random(facts.length)] = `fact ${run}.${turn}`;
      if (random(3) === 0) facts.splice(random(facts.length), 0, `new fact ${run}.${turn}`);
    }
  }
});
