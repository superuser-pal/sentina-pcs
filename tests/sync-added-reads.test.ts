import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { openBrain } from "../src/lib/brain.ts";
import { serializeNewFile } from "../src/lib/frontmatter.ts";
import { withTextsRead } from "../src/lib/added-read.ts";
import { NOTION_PACE, Reader } from "../src/lib/notion-read.ts";
import { publishedContentHash } from "../src/lib/sync.ts";
import { gitBodyOf, textHash } from "../src/lib/wording.ts";
import { Workspace } from "../src/lib/workspace.ts";
import { at, firstListWorld } from "./first-list-world.ts";
import { cli } from "./saved-replies-world.ts";

type Json = Record<string, any>;
const DOCUMENTS = 200;
const SOURCE = "f1000000-0000-4000-8000-000000000001";
const BODY = "The kiln is shared.\n\nThe end.\n";
const SHOWN = "The kiln is shared.\nThe end.";
const code = (n: number): string => `ref-${String(n).padStart(8, "0").replace(/[01]/g, (digit) => (digit === "0" ? "a" : "b"))}`;
const pageId = (n: number): string => `f0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const path = (n: number): string => `knowledge/references/doc-${n}.md`;
const rich = (text: string) => [{ type: "text", text: { content: text }, plain_text: text }];

async function library(context: TestContext) {
  const world = await firstListWorld(context);
  const database = "e2000000-0000-4000-8000-000000000001";
  await world.configure((config) => { config.notion.databases.documents = database; });
  const area = await world.note({ type: "area", title: "Studio", frontmatter: { summary: "The studio" } });
  const source = await world.note({ type: "source", title: "A file", frontmatter: { source_key: "agent:claude-code/2027-01-01-a-file", kind: "note" }, body: "Something.\n" });
  await mkdir(join(world.dir, "knowledge/references"), { recursive: true });
  const write = async (n: number, marks: Json): Promise<void> => writeFile(join(world.dir, path(n)), serializeNewFile({
    id: code(n), type: "reference", title: `Doc ${n}`, summary: `Doc ${n}`, lifecycle: "reviewed", area: area.id, origin: "whole", sources: [source.id], created: "2027-01-01", updated: "2027-01-01",
    notion: pageId(n), last_synced: at(0), notion_published: { Summary: "Before", ...marks },
  } as never, BODY));
  for (let n = 1; n <= DOCUMENTS; n += 1) await write(n, {});
  const workspace = await Workspace.open(await openBrain({ brainFlag: world.dir, env: {} }));
  for (let n = 1; n <= DOCUMENTS; n += 1) {
    const note = workspace.get(code(n))!;
    await write(n, { "@content": publishedContentHash(note, workspace) ?? textHash(gitBodyOf(note)) });
  }
  world.commit("published");
  const pages = new Map(Array.from({ length: DOCUMENTS }, (_, index) => [pageId(index + 1), { text: SHOWN, edited: at(0), summary: "Before" }]));
  const state = { calls: [] as string[], clock: 0, gone: new Map<string, "trash" | number>(), unreadable: new Set<string>() };
  const server = createServer((request, response) => {
    let raw = "";
    request.on("data", (chunk) => { raw += chunk; });
    request.on("end", () => {
      const route = request.url!.replace(/^\/v1/, "").split("?")[0]!;
      state.calls.push(`${request.method} ${route}`);
      const [, kind, id = "", rest] = route.split("/");
      const send = (out: Json): void => { response.writeHead(200, { "content-type": "application/json" }); response.end(JSON.stringify(out)); };
      const shown = (key: string): Json => { const page = pages.get(key)!; return { object: "page", id: key, last_edited_time: page.edited, created_time: at(-60), in_trash: false, archived: false, properties: { Summary: { id: "s", type: "rich_text", rich_text: rich(page.summary) } } }; };
      const body: Json = raw === "" ? {} : JSON.parse(raw);
      if (kind === "databases") return send({ object: "database", id, data_sources: [{ id: SOURCE }] });
      if (rest === "query") return send({ object: "list", has_more: false, next_cursor: null, results: [...pages].filter(([, page]) => page.edited >= body.filter.last_edited_time.on_or_after).map(([key]) => shown(key)) });
      if (kind === "data_sources") return send({ object: "data_source", id, properties: { Summary: { id: "s", type: "rich_text" } } });
      const page = pages.get(id)!;
      if (state.gone.has(id) && rest === undefined) {
        if (state.gone.get(id) === "trash") return send({ ...shown(id), in_trash: true });
        response.writeHead(state.gone.get(id) as number, { "content-type": "application/json" });
        return response.end(JSON.stringify({ object: "error", code: "made_up" }));
      }
      if (rest === "markdown" && state.unreadable.has(id)) { response.writeHead(403, { "content-type": "application/json" }); return response.end(JSON.stringify({ object: "error", code: "restricted_resource" })); }
      if (rest === "markdown") return send({ object: "page_markdown", id, markdown: page.text, truncated: false, unknown_block_ids: [] });
      if (request.method === "PATCH") { page.summary = body.properties.Summary.rich_text[0].text.content; page.edited = at(state.clock); }
      return send(shown(id));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => { server.closeAllConnections(); server.close(); });
  const env = { PATH: process.env.PATH, UB_TEST_NOTION_API: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1` };
  const texts = (): number => state.calls.filter((call) => call.endsWith("/markdown")).length;
  const run = async (args: string[], minute: number, token = true): Promise<Json> => {
    const answer = await cli([...args, "--now", at(minute)], token ? env : { PATH: process.env.PATH }, world.dir, undefined, { ...NOTION_PACE, interval: 0, backoff: [] });
    assert.equal(answer.code, 0, answer.stdout);
    return answer.json.data;
  };
  const type = (n: number, line: string, minute: number): void => { const page = pages.get(pageId(n))!; page.text += `\n${line}`; page.edited = at(minute); };
  const snapshot = (minute: number, only: (n: number) => boolean = () => true): Promise<string> => world.snapshot(Array.from({ length: DOCUMENTS }, (_, index) => index + 1).filter(only)
    .map((n) => ({ database: "documents", page_id: pageId(n), last_edited: pages.get(pageId(n))!.edited, properties: { "Brain ID": code(n) } })), at(minute));
  const catchUp = async (minute: number, given?: string): Promise<{ reply: Json; read: number; input: string }> => {
    const input = given ?? await snapshot(minute);
    const before = texts();
    const reply = await run(["sync", "added", "--input", input], minute);
    return { reply, read: texts() - before, input };
  };
  return { base: env.UB_TEST_NOTION_API, world, database, pages, state, texts, run, type, snapshot, catchUp };
}

test("200 documents, 3 edited: 3 texts are read at the first catch-up, by the program with a token and by the agent without one, and none when nothing changed since", async (context) => {
  const lib = await library(context);
  for (const n of [3, 77, 150]) lib.type(n, `Mine ${n}.`, 10);
  const agent = await lib.run(["sync", "added", "--input", await lib.snapshot(15)], 15, false);
  assert.equal(agent.to_read.length, 3);
  assert.deepEqual([agent.text, lib.texts()], ["", 0]);

  const first = await lib.catchUp(16);
  assert.equal(first.read, 3);
  assert.deepEqual(first.reply.items.flatMap((item: Json) => item.lines).sort(), ["Mine 150.", "Mine 3.", "Mine 77."]);
  assert.deepEqual(first.reply.to_read, []);
  await lib.run(["sync", "added", "--input", first.input, "--answers", await lib.world.file({ list: first.reply.list, leave: ["a", "b", "c"] })], 17);

  const render = async (minute: number): Promise<string> => {
    const { snapshot } = JSON.parse(await readFile(join(lib.world.dir, "_runs/sync.json"), "utf8"));
    return lib.world.file({ rendered_at: at(minute), snapshot: snapshot.digest, preview: false, errors: [], skipped: [], items: Array.from({ length: DOCUMENTS }, (_, index) => index + 1).map((n) => ({
      id: code(n), type: "reference", database: "documents", database_id: lib.database, page_id: pageId(n), action: "update", properties: { Summary: { type: "rich_text", value: "After" } }, body: null, sections: null, pending_relations: [], published: { Summary: "After" },
    })) });
  };
  await lib.catchUp(20);
  lib.type(9, "Mine before the publication.", 21);
  lib.state.clock = 26;
  const published = await lib.run(["sync", "publish", "--render", await render(22)], 22);
  assert.equal(published.summary.written, DOCUMENTS);

  const second = await lib.catchUp(40);
  assert.equal(second.read, 1, "of 200 pages written, the one with a line typed just before");
  assert.deepEqual(second.reply.items.map((item: Json) => item.lines), [["Mine before the publication."]]);
  await lib.run(["sync", "added", "--input", second.input, "--answers", await lib.world.file({ list: second.reply.list, leave: ["a"] })], 41);

  const third = await lib.catchUp(50);
  assert.deepEqual([third.read, third.reply.text, third.reply.to_read], [0, "", []]);
  assert.equal((await lib.catchUp(60)).read, 0);
});

test("a page that waits and isn't in the snapshot is read by its id, and one edited before the pull's cut-off is found", async (context) => {
  const lib = await library(context);
  lib.type(5, "Mine 5.", 10);
  const seen = await lib.catchUp(15);
  assert.equal(seen.read, 1);
  const waiting = await lib.catchUp(20, await lib.snapshot(20, () => false));
  assert.deepEqual([waiting.read, waiting.reply.items.length, waiting.reply.to_read], [1, 1, []]);

  lib.type(6, "Mine 6.", 25);
  const notes = (await Workspace.open(await openBrain({ brainFlag: lib.world.dir, env: {} }))).notes;
  const reader = new Reader(async (method, route) => {
    const reply = await fetch(`${lib.base}${route}`, { method, ...(method === "GET" ? {} : { body: JSON.stringify({ filter: { last_edited_time: { on_or_after: at(1) } } }) }) });
    return { status: reply.status, headers: {}, body: await reply.json() };
  }, { ...NOTION_PACE, interval: 0, backoff: [] });
  const read = await withTextsRead(reader, { notion: { databases: { documents: lib.database } } }, notes, { as_of: at(30), rows: [], tasks: [] }, at(28));
  assert.deepEqual(read.snapshot.rows.filter((row) => row.wording !== undefined).map((row) => row.page_id).sort(), [pageId(5), pageId(6)]);
});

test("a page nobody can compare is named once for its version, and not read again", async (context) => {
  const lib = await library(context);
  const file = join(lib.world.dir, path(8));
  await writeFile(file, (await readFile(file, "utf8")).replace(/"@content": .*/, "\"@content\": sha256:other").replace("The end.", "A new end."));
  lib.world.commit("another text");
  lib.type(8, "Mine 8.", 10);
  lib.pages.get(pageId(8))!.text = "Nothing like it.\nMine 8.";
  const first = await lib.catchUp(15);
  assert.deepEqual([first.read, first.reply.unread.length], [1, 1]);
  const second = await lib.catchUp(20);
  assert.deepEqual([second.read, second.reply.unread.length, second.reply.text], [0, 0, ""]);
});

test("a page in the trash or deleted is asked for once, by the program and by the agent; an unclear answer keeps it", async (context) => {
  const lib = await library(context);
  for (const n of [11, 12, 13, 14]) {
    const file = join(lib.world.dir, path(n));
    const text = await readFile(file, "utf8");
    await writeFile(file, n === 14 ? text.replace(/^last_synced: .*\n/m, "") : text.replace("notion_published:\n", `notion_published:\n  "@text_waits": ${at(5)}\n`));
  }
  lib.world.commit("waiting");
  const nothing = await lib.snapshot(10, () => false);
  assert.equal((await lib.run(["sync", "added", "--input", nothing], 10, false)).to_read.length, 4);
  assert.equal((await lib.run(["sync", "added", "--input", nothing, "--gone", pageId(11), "--gone", pageId(50)], 11, false)).to_read.length, 3);
  assert.equal((await lib.run(["sync", "added", "--input", nothing], 12, false)).to_read.length, 3);
  lib.state.gone.set(pageId(12), "trash").set(pageId(13), 400).set(pageId(14), 404);
  const asked = (): number => lib.state.calls.filter((call) => /^GET \/pages\/[^/]+$/.test(call)).length;
  assert.deepEqual((await lib.catchUp(20, await lib.snapshot(20, () => false))).reply.to_read.map((item: Json) => item.page_id), [pageId(13)]);
  assert.equal(asked(), 3);
  await lib.catchUp(30, await lib.snapshot(30, () => false));
  assert.equal(asked(), 4, "only the unclear one is asked for again");
});

test("without a token, what the first run couldn't compare is in its reply with the sentence to show, and no later run says it", async (context) => {
  const lib = await library(context);
  lib.type(1, "Mine 1.", 10);
  lib.type(2, "Mine 2.", 10);
  const wording = { accepted: false, accepted_at: null, page_edited_at: at(10), pending_revision: false, pending_refresh: false };
  const table = { ...wording, body_markdown: null, unconvertible: true };
  const read = { ...wording, body_markdown: "The kiln is shared.\n\nThe end.\n\nMine 2.\n", unconvertible: false };
  const rows = (...given: Array<[number, Json | undefined]>) => given.map(([n, own]) => ({ database: "documents", page_id: pageId(n), last_edited: at(10), properties: { "Brain ID": code(n) }, ...(own === undefined ? {} : { wording: own }) }));
  const first = await lib.run(["sync", "added", "--input", await lib.world.snapshot(rows([1, table], [2, undefined]), at(15))], 15, false);
  assert.equal(first.to_read.length, 1);
  assert.match(first.unread[0].text, /^I can't compare Doc 1: /);
  const both = await lib.world.snapshot(rows([1, table], [2, read]), at(16));
  const second = await lib.run(["sync", "added", "--input", both], 16, false);
  assert.match(second.text, /Mine 2/);
  assert.equal(second.text.includes("compare"), false);
  assert.equal((await lib.run(["sync", "added", "--input", both], 17, false)).text.includes("compare"), false);
});

test("a page that can never be read keeps no other page from being named once and settled", async (context) => {
  const lib = await library(context);
  for (const n of [1, 2]) lib.type(n, `Mine ${n}.`, 10);
  lib.pages.get(pageId(1))!.text = "Nothing like it.\nNor this.\nMine 1.";
  lib.state.unreadable.add(pageId(2));
  const first = await lib.catchUp(15);
  assert.deepEqual([first.reply.to_read.length, first.reply.unread.length], [1, 1]);
  const second = await lib.catchUp(20);
  assert.deepEqual([second.reply.to_read.length, second.reply.unread.length, second.read], [1, 0, 1]);
});

test("with a token a page named as gone is read all the same", async (context) => {
  const lib = await library(context);
  lib.type(5, "Mine 5.", 10);
  await lib.run(["sync", "added", "--input", await lib.snapshot(12)], 12, false);
  const reply = await lib.run(["sync", "added", "--input", await lib.snapshot(15, () => false), "--gone", pageId(5)], 15);
  assert.deepEqual(reply.items.map((item: Json) => item.lines), [["Mine 5."]]);
});
