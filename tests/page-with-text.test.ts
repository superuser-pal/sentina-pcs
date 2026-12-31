import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { openBrain } from "../src/lib/brain.ts";
import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { NOTION_PACE } from "../src/lib/notion-read.ts";
import { WRITES_PATH } from "../src/lib/notion-write.ts";
import { textOfReply } from "../src/lib/page-text.ts";
import { settledLines, type SettledWrite } from "../src/lib/notion-settle.ts";
import { holdsBody, marksDiffer } from "../src/lib/row-body.ts";
import { render } from "../src/lib/sync.ts";
import { formatTimestamp } from "../src/lib/time.ts";
import { textHash } from "../src/lib/wording.ts";
import { Workspace } from "../src/lib/workspace.ts";
import { approveNote, brain, fixtureCopy } from "./helpers.ts";
import { pull } from "./pull-fixture.ts";
import { places, reference } from "./places-world.ts";
import { cli } from "./saved-replies-world.ts";

const DOCUMENTS = "d1000000-0000-4000-8000-000000000001";
const SOURCE = "d2000000-0000-4000-8000-000000000001";
const ELSEWHERE = "d1000000-0000-4000-8000-000000000009";
const DIGEST = `sha256:${"a".repeat(64)}`;
const HEADINGS = ["Where it stands", "Timeline", "Decisions in force", "Open questions and risks", "People involved", "Gaps"];
const REPORT = `${HEADINGS.map((heading) => `## ${heading}\n\n- ${heading}: a made-up line of the Quorvane report.`).join("\n\n")}\n`;
const CONTRACT = `SERVICE AGREEMENT (synthetic test text)\n\n${Array.from({ length: 400 }, (_, at) => `${at + 1}. Clause ${at + 1}: Kessel Freight pays ${1000 + at * 7} EUR within ${(at % 60) + 5} days <see annex ${at + 1}>.\n   - Your note: the depot of stage ${at + 1} answers for it.`).join("\n")}\n\nSigned for the Quorvane pilot.\n`;

type Json = Record<string, any>;
type Fault = "lost" | "never-arrived" | "cut" | "lost-cut" | "refused" | "saved-503" | "text-unread" | "read-truncated" | "read-with-unknown-blocks" | null;

const words = (value: unknown): string => typeof value === "string" ? value : "";
const plain = (parts: Json[] | undefined): Json[] => (parts ?? []).map((part) => ({ ...part, plain_text: part.text?.content ?? "" }));

function withoutTheLineNotionTakesForTheTitle(markdown: string): string {
  const [first, ...rest] = markdown.split("\n");
  return /^# /.test(first!) && !rest.some((line) => /^# /.test(line)) ? rest.join("\n") : markdown;
}

function asNotionGivesIt(markdown: string): string {
  let number = 0;
  return markdown.split("\n").filter((line) => line.trim() !== "" && !/^<!--.*-->$/.test(line)).map((line) => {
    const [, indent, rest] = /^(\s*)(.*)$/.exec(line)! as unknown as [string, string, string];
    number = indent === "" ? /^\d+\. /.test(rest) ? number + 1 : 0 : number;
    return `${indent === "" ? "" : "\t"}${rest.replace(/^\d+\. /, `${number}. `).replace(/[<>${}~^|]/g, "\\$&")}`;
  }).join("\n");
}

async function madeUpNotion(context: TestContext) {
  const state = { fault: null as Fault, listed: true, pages: [] as Json[], texts: new Map<string, string>(), calls: [] as Array<{ call: string; body: Json }>, base: "" };
  const schema = Object.fromEntries(Object.entries({ Name: "title", Origin: "select", Project: "relation", Area: "relation", "Brain ID": "rich_text", "Last Synced": "date" }).map(([name, type]) => [name, { id: name, name, type, [type]: {} }]));
  const make = (body: Json, text: string): Json => {
    const now = new Date().toISOString();
    const held = Object.fromEntries(Object.entries(schema).map(([name, { type }]) => {
      const given = body.properties[name]?.[type];
      return [name, { id: name, type, [type]: type === "title" || type === "rich_text" ? plain(given) : type === "relation" ? given ?? [] : given ?? null, ...(type === "relation" ? { has_more: false } : {}) }];
    }));
    const page = { object: "page", id: `c0000000-0000-4000-8000-${String(state.pages.length + 1).padStart(12, "0")}`, created_time: now, last_edited_time: now, in_trash: false, archived: false, parent: { type: "data_source_id", data_source_id: SOURCE }, properties: held };
    state.pages.push(page);
    state.texts.set(page.id, asNotionGivesIt(withoutTheLineNotionTakesForTheTitle(text)));
    return page;
  };
  const server = createServer((request, response) => {
    let raw = "";
    request.on("data", (chunk) => { raw += chunk; });
    request.on("end", () => {
      const path = request.url!.replace(/^\/v1/, "").split("?")[0]!;
      const body: Json = raw === "" ? {} : JSON.parse(raw);
      const [, kind, id = "", rest] = path.split("/");
      state.calls.push({ call: `${request.method} ${path}`, body });
      const send = (status: number, out: Json) => { response.writeHead(status, { "content-type": "application/json" }); response.end(JSON.stringify(out)); };
      const missing = { object: "error", status: 404, code: "object_not_found" };
      const page = state.pages.find((one) => one.id === id);
      if (kind === "databases") return send(200, { object: "database", id, data_sources: [{ id: SOURCE }] });
      if (kind === "data_sources" && rest === "query") return send(200, { object: "list", results: state.listed ? state.pages.filter((one) => !one.in_trash && body.filter?.rich_text !== undefined && one.properties["Brain ID"].rich_text[0]?.plain_text === body.filter.rich_text.equals) : [], has_more: false, next_cursor: null });
      if (kind === "data_sources") return send(200, { object: "data_source", id, properties: schema });
      if (kind === "pages" && rest === "markdown") return state.fault === "text-unread" ? send(400, { object: "error", code: "validation_error" }) : page === undefined ? send(404, missing) : send(200, { object: "page_markdown", id, markdown: state.texts.get(id), truncated: state.fault === "read-truncated", unknown_block_ids: state.fault === "read-with-unknown-blocks" ? [ELSEWHERE] : [] });
      if (kind === "pages" && request.method === "GET") return page === undefined ? send(404, missing) : send(200, page);
      if (kind === "pages" && request.method === "PATCH") return send(200, page!);
      if (kind !== "pages" || request.method !== "POST") return send(400, { object: "error", code: "invalid_request_url" });
      if (state.fault === "refused") return send(400, { object: "error", status: 400, code: "validation_error", message: "made up" });
      if (state.fault === "never-arrived") { request.socket.destroy(); return; }
      const text = words(body.markdown);
      const made = make(body, state.fault === "cut" || state.fault === "lost-cut" ? text.slice(0, text.length / 2) : text);
      if (state.fault === "lost" || state.fault === "lost-cut") { request.socket.destroy(); return; }
      if (state.fault === "saved-503") return send(503, { object: "error", status: 503, code: "service_unavailable", additional_data: { committed_resource_id: made.id } });
      return send(200, made);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => { server.closeAllConnections(); server.close(); });
  state.base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  return state;
}

async function world(context: TestContext, setting: "ask" | "auto" = "ask") {
  const notion = await madeUpNotion(context);
  const root = await fixtureCopy(context);
  const files = await mkdtemp(join(tmpdir(), "page with text "));
  context.after(() => rm(files, { recursive: true, force: true }));
  let serial = 0;
  const saved = async (value: unknown): Promise<string> => { const path = join(files, `${serial += 1}.json`); await writeFile(path, JSON.stringify(value)); return path; };
  const configure = async (change: (config: Json) => void) => { const path = join(root, "brain.json"); const config = JSON.parse(await readFile(path, "utf8")); change(config); await writeFile(path, `${JSON.stringify(config, null, 2)}\n`); };
  await configure((config) => { config.notion.databases.documents = DOCUMENTS; config.settings = { ...config.settings, publish: setting }; });
  await mkdir(join(root, "_runs"), { recursive: true });
  const now = formatTimestamp(new Date());
  await writeFile(join(root, "_runs", "sync.json"), JSON.stringify({ version: 1, snapshot: { digest: DIGEST, as_of: now, read_from: now }, published_at: null, plans: [] }));
  const run = async (args: string[], input?: unknown): Promise<Json> => {
    const answer = await brain([...args, ...(input === undefined ? [] : ["--input", await saved(input)]), "--brain", root, "--json"]);
    assert.equal(answer.code, 0, answer.stdout);
    return answer.json.data;
  };
  const keep = async (body = CONTRACT, title = "Quorvane contract") => {
    const source = (await run(["note", "new"], { notes: [{ type: "source", title, file_date: "2026-12-01", frontmatter: { kind: "note", source_key: `agent:claude-code/${title.toLowerCase().replace(/\W+/g, "-")}`, summary: "A made-up contract.", digest: "- A made-up point." }, body }] })).created[0].id;
    return (await run(["note", "new"], { notes: [{ type: "reference", title, frontmatter: { origin: "whole", summary: "A made-up contract.", sources: [source] }, body }] })).created[0] as { id: string; path: string };
  };
  const report = async (body = REPORT) => await run(["report", "new"], { title: "Quorvane: where we stand", question: "Where does Quorvane stand?", body }) as { id: string; path: string };
  const rendered = async (...ids: string[]) => {
    const at = new Date();
    const { items } = render(await Workspace.open(await openBrain({ brainFlag: root })), at, ids);
    return { file: await saved({ rendered_at: formatTimestamp(at), snapshot: DIGEST, preview: false, items }), items };
  };
  const publishFile = async (file: string, job = "", args: string[] = ["--render", file]) => {
    const answer = await cli(["sync", "publish", ...args], { PATH: process.env.PATH, UB_TEST_NOTION_API: notion.base, UB_RUN_JOB: job }, root, undefined, { ...NOTION_PACE, interval: 0, backoff: [] });
    return { code: answer.code, stdout: answer.stdout, ...answer.json.data as Json } as { code: number; stdout: string; items: Json[]; settled: Json[]; error?: Json };
  };
  const planned = async (texts: ReadonlyMap<string, string> = new Map()): Promise<Json> => {
    const now = formatTimestamp(new Date());
    const output = join(files, `snapshot-${serial += 1}.json`);
    const rows = notion.pages.filter((page) => !page.in_trash).map((page) => ({ database: "documents", page_id: page.id, last_edited: now, properties: { "Brain ID": page.properties["Brain ID"].rich_text[0].plain_text, Name: page.properties.Name.title[0].plain_text }, ...(texts.has(page.id) ? { wording: { accepted: true, accepted_at: now, page_edited_at: now, body_markdown: texts.get(page.id), unconvertible: false, pending_revision: false, pending_refresh: false } } : {}) }));
    const read = await pull(root, now, rows, output);
    assert.equal(read.code, 0, read.stdout);
    return run(["sync", "plan", "--input", output]);
  };
  const pulled = async () => {
    const plan = await planned();
    const file = await saved(plan);
    const applied = await run(["sync", "apply", "--input", file]);
    return { plan, applied, file };
  };
  const pullByProgram = async () => {
    const answer = await cli(["sync", "pull", "--output", join(files, "by-program", "snapshot.json")], { PATH: process.env.PATH, UB_TEST_NOTION_API: notion.base }, root, undefined, { ...NOTION_PACE, interval: 0, backoff: [] });
    return { code: answer.code, stdout: answer.stdout, settled: answer.json.data?.settled as Json[] };
  };
  const publish = async (id: string, job = "") => { const answer = await publishFile((await rendered(id)).file, job); return { ...answer, item: answer.items[0]! }; };
  const note = async (path: string): Promise<Json> => parseFrontmatter(await readFile(join(root, path), "utf8")).attributes;
  const unlink = async (path: string) => { const file = join(root, path); await writeFile(file, (await readFile(file, "utf8")).replace(/^notion: .*\n/m, "").replace(/^last_synced: .*\n/m, "").replace(/^notion_published:\n(?:  .*\n)+/m, "")); };
  const lines = async (): Promise<Json[]> => { try { return (await readFile(join(root, WRITES_PATH), "utf8")).split("\n").filter(Boolean).map((line) => JSON.parse(line)); } catch { return []; } };
  const rewrite = async (change: (line: Json) => Json) => writeFile(join(root, WRITES_PATH), (await lines()).map((line) => `${JSON.stringify(change(line))}\n`).join(""));
  const made = () => notion.calls.filter(({ call }) => call === "POST /pages");
  const touched = () => notion.calls.filter(({ call }) => /^(?:PATCH|DELETE)/.test(call));
  return { notion, root, saved, configure, run, keep, report, rendered, planned, pulled, pullByProgram, publish, publishFile, note, unlink, lines, rewrite, age: () => rewrite((line) => ({ ...line, at: "2026-01-01T00:00:00Z" })), made, touched };
}

test("in a session a long Document and a report are each made in one call with their whole text, read back, and recorded", async (context) => {
  const w = await world(context);
  const [contract, report] = [await w.keep(), await w.report()];
  const { file, items } = await w.rendered(contract.id, report.id);
  assert.ok(items.find((item) => item.id === contract.id)!.body!.length > 40_000);
  const { code, items: results } = await w.publishFile(file);
  assert.deepEqual([code, results.map((item) => [item.result, item.how, item.waiting])], [0, [["written", "created", undefined], ["written", "created", undefined]]]);
  assert.deepEqual(w.made().map(({ body }) => [body.markdown, body.markdown_version]), items.map((item) => [item.body, "v1"]));
  assert.equal(w.touched().length, 0);
  for (const one of [contract, report]) {
    const kept = await w.note(one.path);
    assert.equal(kept.notion, w.notion.pages.find((page) => page.properties["Brain ID"].rich_text[0].plain_text === one.id)!.id);
    assert.equal(kept.notion_published["@content"], items.find((item) => item.id === one.id)!.published["@content"]);
  }
  const ofReport = await w.note(report.path);
  assert.equal(ofReport.notion_published["@notion_body"], textHash(textOfReply(w.notion.texts.get(ofReport.notion)!)!));
  assert.ok(!Object.hasOwn((await w.note(contract.path)).notion_published, "@notion_body"));
  assert.ok(!JSON.stringify(await w.lines()).includes("Kessel"), "the write record holds no page text");
  const left = await w.publishFile((await w.rendered(contract.id, report.id)).file);
  assert.deepEqual([left.items.filter((item) => item.action === "create" || item.waiting === "body"), w.made().length], [[], 2], "nothing of either text is left to publish");
});

test("Documents whose file has a # heading right after its properties keep it in Notion, a report starts at its first section, all are recorded whole, and the next pull sees no edit of yours", async (context) => {
  const w = await world(context);
  await approveNote(w.root, "knowledge/decisions/2026-12-03-use-supabase-for-auth.md");
  const contract = await w.keep("# Service agreement\n\nKessel Freight pays 1000 EUR.\n", "Service agreement");
  const plan = (await w.run(["note", "new"], { notes: [{ type: "reference", title: "Kickoff plan", frontmatter: { origin: "promoted", promoted_from: "dec-7k2m9q4x", summary: "The kickoff plan." }, body: "# Kickoff\n\nPay Kessel by May.\n" }] })).created[0] as { id: string; path: string };
  const refused = await brain(["report", "new", "--input", await w.saved({ title: "Quorvane: where we stand", question: "Where does Quorvane stand?", body: `# Quorvane\n\n${REPORT}` }), "--brain", w.root, "--json"], w.root);
  assert.match(JSON.stringify(refused.json.error), /nothing before the first/);
  const report = await w.report();
  for (const { path } of [contract, plan]) {
    const file = join(w.root, path);
    await writeFile(file, (await readFile(file, "utf8")).replace(/\n---\n+# /, "\n---\n# "));
  }
  const { code, items } = await w.publishFile((await w.rendered(contract.id, plan.id, report.id)).file);
  assert.ok(w.made().slice(0, 2).every(({ body }) => /^\n# /.test(body.markdown)), "one empty line goes before the heading");
  assert.deepEqual([code, items.map((item) => [item.result, item.marks_differ])], [0, Array(3).fill(["written", undefined])]);
  for (const [one, heading] of [[contract, "# Service agreement"], [plan, "# Kickoff"], [report, `## ${HEADINGS[0]}`]] as const) {
    const { notion, notion_published: published } = await w.note(one.path);
    assert.ok(w.notion.texts.get(notion)!.split("\n").includes(heading), heading);
    assert.ok(Object.hasOwn(published, "@content"), heading);
    if (Object.hasOwn(published, "@git_body")) assert.equal(published["@notion_body"], textHash(textOfReply(w.notion.texts.get(notion)!)!), "the pull compares the page with the text read back");
  }
  assert.deepEqual((await w.publishFile((await w.rendered(contract.id, plan.id, report.id)).file)).items.filter((item) => item.action === "create" || item.waiting === "body"), []);
  await new Promise((resolve) => setTimeout(resolve, 1100));
  const page = (await w.note(plan.path)).notion;
  const onPage = textOfReply(w.notion.texts.get(page)!)!;
  const reportPage = (await w.note(report.path)).notion;
  const kept = await w.planned(new Map([[page, onPage], [reportPage, textOfReply(w.notion.texts.get(reportPage)!)!]]));
  assert.deepEqual([kept.accepted_wording, kept.wording_waiting, kept.wording_held], [[], [], []]);
  const dropped = await w.planned(new Map([[page, onPage.replace("# Kickoff\n\n", "")]]));
  assert.deepEqual([...dropped.accepted_wording, ...dropped.wording_waiting, ...dropped.wording_held].map((item: Json) => item.note), [plan.id], "a page without its heading is read as an edit of yours");
});

test("the first page of What your brain knows, and a Document whose text is yours, are made the same way", async (context) => {
  const w = await world(context);
  const key = (await w.run(["views"])).page.id as string;
  const plan = (await w.run(["note", "new"], { notes: [{ type: "reference", title: "Quorvane kickoff plan", frontmatter: { origin: "session", summary: "The kickoff plan agreed in a session.", projects: ["prj-9x4t1b7e"] }, body: "Your note: pay Kessel by May.\n" }] })).created[0].id as string;
  for (const id of [key, plan]) assert.equal((await w.publish(id)).item.how, "created", id);
  assert.equal(w.touched().length, 0);
});

test("a scheduled run makes both with publish: auto, and sends nothing with publish: ask", async (context) => {
  for (const job of ["catch-up", "weekly-review"]) {
    const asks = await world(context, "ask");
    const kept = await asks.keep();
    const { code, item, stdout } = await asks.publish(kept.id, job);
    assert.deepEqual([code, item.result, item.waiting, item.reason, asks.notion.calls.length], [0, "waiting", "page", "PUBLISH_ASK", 0], stdout);
    assert.equal((await asks.note(kept.path)).notion, undefined);
    const auto = await world(context, "auto");
    const [contract, report] = [await auto.keep(), await auto.report()];
    const done = await auto.publishFile((await auto.rendered(contract.id, report.id)).file, job);
    assert.deepEqual([done.code, done.items.map((one) => one.result), auto.made().length], [0, ["written", "written"], 2]);
  }
});

test("only what the brain renders now is sent: a changed text, a note kept on this computer and a withheld report wait, each with its reason", async (context) => {
  const w = await world(context);
  const contract = await w.keep();
  const { file, items } = await w.rendered(contract.id);
  const waits = async (path: string, reason: string) => { const { code, items: [item] } = await w.publishFile(path); assert.deepEqual([code, item!.result, item!.waiting, item!.reason, w.notion.calls.length], [0, "waiting", "page", reason, 0]); };
  const other = `${file}.other`;
  await writeFile(other, JSON.stringify({ rendered_at: formatTimestamp(new Date()), snapshot: DIGEST, preview: false, items: [{ ...items[0], body: `${items[0]!.body}\nA line the brain didn't write.` }] }));
  await waits(other, "RENDER_AGAIN");
  const path = join(w.root, contract.path);
  const text = await readFile(path, "utf8");
  await writeFile(path, text.replace(/\n---\n/, "\nreach: local\n---\n"));
  await waits(file, "RENDER_AGAIN");
  await writeFile(path, text.replace("Clause 7:", "Clause seven:"));
  await waits(file, "RENDER_AGAIN");
  const report = await w.report();
  const ofReport = join(w.root, report.path);
  await writeFile(ofReport, `${await readFile(ofReport, "utf8")}\n- [A note that is gone](../knowledge/decisions/gone.md)\n`);
  await waits((await w.rendered(report.id)).file, "WITHHELD");
});

test("a create whose answer is lost is read before anything is sent again: one page, recorded once its whole text is read", async (context) => {
  const w = await world(context);
  const contract = await w.keep();
  w.notion.fault = "lost";
  const first = await w.publish(contract.id);
  assert.deepEqual([first.code, first.item.result, (await w.note(contract.path)).notion], [1, "unknown", undefined]);
  w.notion.fault = "text-unread";
  const unread = await w.publish(contract.id);
  assert.deepEqual([unread.settled[0]!.reason, unread.item.reason], ["NOT_READ", "UNSETTLED"]);
  w.notion.fault = null;
  const again = await w.publish(contract.id);
  assert.deepEqual([again.code, again.settled[0]!.outcome, again.item.result, w.made().length, w.notion.pages.length], [0, "written", "written", 1, 1], again.stdout);
  const kept = await w.note(contract.path);
  assert.equal(kept.notion, w.notion.pages[0]!.id);
  assert.equal(typeof kept.notion_published["@content"], "string");
});

test("a create that never arrived is sent again only after 10 minutes, and a run stopped halfway settles by the same reading", async (context) => {
  const w = await world(context);
  const contract = await w.keep();
  w.notion.fault = "never-arrived";
  await w.publish(contract.id);
  w.notion.fault = null;
  assert.deepEqual([(await w.publish(contract.id)).item.reason, w.made().length], ["UNSETTLED", 1]);
  await w.age();
  const sent = await w.publish(contract.id);
  assert.deepEqual([sent.settled[0]!.outcome, sent.item.how, w.notion.pages.length], ["not-written", "created", 1]);

  const report = await w.report();
  w.notion.fault = "lost";
  await w.publish(report.id);
  w.notion.fault = null;
  const all = await w.lines();
  await writeFile(join(w.root, WRITES_PATH), all.slice(0, -1).map((line) => `${JSON.stringify(line)}\n`).join(""));
  assert.equal((await w.publish(report.id)).item.reason, "UNSETTLED", "a write sent just now may still be out");
  await w.age();
  assert.deepEqual([(await w.publish(report.id)).settled[0]!.outcome, w.notion.pages.length], ["written", 2]);
});

test("Notion's 503 that names the page it saved is settled by reading that page, though a query doesn't list it yet", async (context) => {
  const w = await world(context);
  const contract = await w.keep();
  w.notion.fault = "saved-503";
  assert.deepEqual([(await w.publish(contract.id)).item.reason, (await w.lines()).at(-1)!.page_id], ["SERVER_ERROR", w.notion.pages[0]!.id]);
  Object.assign(w.notion, { fault: null, listed: false });
  assert.deepEqual([(await w.publish(contract.id)).settled[0]!.outcome, w.notion.pages.length], ["written", 1]);
});

test("two publishes at once make one page", async (context) => {
  const w = await world(context);
  const contract = await w.keep();
  const { file } = await w.rendered(contract.id);
  const args = ["sync", "publish", "--render", file];
  const env = { PATH: process.env.PATH, UB_TEST_NOTION_API: w.notion.base, UB_RUN_JOB: "" };
  const both = await Promise.all([cli(args, env, w.root), cli(args, env, w.root)]);
  assert.deepEqual(both.map(({ json }) => json.ok ? json.data.items[0].result : json.error.code).sort(), ["WRITE_CONFLICT", "written"]);
  assert.deepEqual([w.made().length, w.notion.pages.length], [1, 1]);
});

test("a page found by its Brain ID is taken only with the same fields and the whole text, and nothing on it is written", async (context) => {
  const w = await world(context);
  const contract = await w.keep();
  await w.publish(contract.id);
  await rm(join(w.root, WRITES_PATH));
  await w.unlink(contract.path);
  const whole = w.notion.texts.get(w.notion.pages[0]!.id)!;
  w.notion.texts.set(w.notion.pages[0]!.id, whole.slice(0, whole.length - 60));
  const partial = await w.publish(contract.id);
  assert.deepEqual([partial.code, partial.item.reason, partial.item.page_id, (await w.note(contract.path)).notion], [1, "BODY_NOT_WHOLE", w.notion.pages[0]!.id, undefined]);
  w.notion.texts.set(w.notion.pages[0]!.id, `${whole}\nA line of yours`);
  const found = await w.publish(contract.id);
  assert.deepEqual([found.code, found.item.result, found.item.how, w.made().length, w.touched().length], [0, "written", "found", 1, 0]);
  assert.ok(w.notion.texts.get(w.notion.pages[0]!.id)!.endsWith("A line of yours"));
});

const answeredAgain = (note: string, page: string): string => `---\nid: prop-7k2m9q4x\ntype: proposal\ntitle: Its page is gone\nkind: orphan\norphan: no_page\ntarget: ${note}\npage: ${page}\nstatus: applied\ncreated: 2026-12-31\nupdated: 2026-12-31\n---\n`;

test("a page the program made that is in the trash never gets a second one: restored, it is taken", async (context) => {
  const w = await world(context);
  const contract = await w.keep();
  w.notion.fault = "saved-503";
  await w.publish(contract.id);
  Object.assign(w.notion.pages[0]!, { in_trash: true });
  w.notion.fault = null;
  const thrown = await w.publish(contract.id);
  assert.deepEqual([thrown.code, thrown.settled[0]!.outcome, thrown.item.reason, thrown.item.page_id], [1, "gone", "GONE", w.notion.pages[0]!.id]);
  assert.equal((await w.publish(contract.id)).item.reason, "GONE", "and in every later run");
  assert.equal(w.made().length, 1);
  Object.assign(w.notion.pages[0]!, { in_trash: false });
  assert.deepEqual([(await w.publish(contract.id)).item.how, w.made().length], ["found", 1]);
});

test("a page without its whole text is made again only once you threw it away and answered that it be published again", async (context) => {
  const w = await world(context);
  const contract = await w.keep();
  w.notion.fault = "cut";
  await w.publish(contract.id);
  w.notion.fault = null;
  const page = w.notion.pages[0]!;
  assert.equal((await w.publish(contract.id)).item.reason, "BODY_NOT_WHOLE");
  page.in_trash = true;
  assert.equal((await w.publish(contract.id)).item.reason, "GONE");
  await writeFile(join(w.root, "_proposals/2026-12-31-page-gone.md"), answeredAgain(contract.id, "c0000000-0000-4000-8000-000000000099"));
  assert.equal((await w.publish(contract.id)).item.reason, "GONE", "an answer about another page is no answer");
  await writeFile(join(w.root, "_proposals/2026-12-31-page-gone.md"), answeredAgain(contract.id, page.id));
  assert.deepEqual([(await w.publish(contract.id)).item.how, w.made().length], ["created", 2]);
});

test("a page once linked to its note, then unlinked by the brain's own trash or by your answer, is made anew", async (context) => {
  const w = await world(context);
  const contract = await w.keep();
  await w.publish(contract.id);
  await w.unlink(contract.path);
  w.notion.pages[0]!.in_trash = true;
  assert.deepEqual([(await w.publish(contract.id)).item.how, w.made().length], ["created", 2]);
});

test("a page Notion says it saved but can't give yet is left, never made twice", async (context) => {
  const w = await world(context);
  const contract = await w.keep();
  w.notion.fault = "saved-503";
  await w.publish(contract.id);
  const [page] = w.notion.pages.splice(0);
  w.notion.fault = null;
  const early = await w.publish(contract.id);
  assert.deepEqual([early.settled[0]!.reason, early.item.reason, w.made().length], ["RECENT", "UNSETTLED", 1]);
  w.notion.pages.push(page!);
  assert.deepEqual([(await w.publish(contract.id)).settled[0]!.outcome, w.made().length], ["written", 1]);
});

test("a page in the trash of another database, such as an earlier copy of the space, stops nothing", async (context) => {
  const w = await world(context);
  const contract = await w.keep();
  w.notion.fault = "saved-503";
  await w.publish(contract.id);
  Object.assign(w.notion.pages[0]!, { in_trash: true });
  w.notion.fault = null;
  await w.rewrite((line) => line.database_id === undefined ? line : { ...line, database_id: ELSEWHERE });
  assert.equal((await w.publish(contract.id)).item.how, "created");
});

for (const fault of ["cut", "lost-cut"] as const) {
  test(`a page with part of its text (${fault}) is never recorded as published, never written over and never made twice`, async (context) => {
    const w = await world(context, "auto");
    for (const one of [await w.keep(), await w.report()]) {
      w.notion.fault = fault;
      const first = await w.publish(one.id, "catch-up");
      assert.deepEqual([first.code, first.item.result, first.item.reason], fault === "cut" ? [1, "differs", "BODY_NOT_WHOLE"] : [1, "unknown", "NO_ANSWER"]);
      w.notion.fault = null;
      const count = w.made().length;
      const again = await w.publish(one.id);
      if (fault === "lost-cut") assert.equal(again.settled[0]!.outcome, "no-body");
      assert.deepEqual([again.code, again.item.reason, w.made().length, w.touched().length], [1, "BODY_NOT_WHOLE", count, 0]);
      const kept = await w.note(one.path);
      assert.deepEqual([kept.notion, kept.notion_published], [undefined, undefined]);
    }
  });
}

test("a text Notion refuses, or one over its limit for a call, is in no page, and the answer says which", async (context) => {
  const w = await world(context);
  const contract = await w.keep();
  w.notion.fault = "refused";
  const refused = await w.publish(contract.id);
  assert.deepEqual([refused.code, refused.item.result, refused.item.reason, refused.item.status, w.notion.pages.length], [1, "failed", "TEXT_REFUSED", 400, 0]);
  w.notion.fault = null;
  const long = await w.keep(`${"A made-up line of the long annex.\n\n".repeat(16_000)}`, "Quorvane annex");
  const before = w.made().length;
  const over = await w.publish(long.id);
  assert.deepEqual([over.code, over.item.result, over.item.reason, w.made().length], [1, "failed", "TEXT_TOO_LONG", before]);
  assert.equal((await w.note(long.path)).notion, undefined);
  const noted = (await w.lines()).filter((line) => line.note === long.id);
  assert.deepEqual(noted.map((line) => [line.event, line.reason]), [["not-made", "TEXT_TOO_LONG"]]);
  assert.ok(!JSON.stringify(noted).includes("long annex"), "no text in the record");
});

test("a line of yours on a page settled later is never taken for the brain's text", async (context) => {
  for (const [what, change, edited] of [["a line", (text: string) => `${text}\nA line of yours`, false], ["a sign, by the page's time", (text: string) => text, true]] as const) {
    const w = await world(context);
    const report = await w.report();
    w.notion.fault = "lost";
    await w.publish(report.id);
    w.notion.fault = null;
    const page = w.notion.pages[0]!;
    w.notion.texts.set(page.id, change(w.notion.texts.get(page.id)!));
    if (edited) page.last_edited_time = "2099-01-01T00:00:00.000Z";
    const settled = await w.publish(report.id);
    assert.equal(settled.settled[0]!.outcome, "written", what);
    const { notion_published: published } = await w.note(report.path);
    assert.equal(typeof published["@git_body"], "string");
    assert.ok(!Object.hasOwn(published, "@notion_body"), `${what}: no baseline, so the next plan holds the page`);
  }
});

test("a text Notion says it cut in the read isn't whole, though every line is there", async (context) => {
  const w = await world(context);
  const report = await w.report();
  w.notion.fault = "read-truncated";
  assert.equal((await w.publish(report.id)).item.reason, "BODY_NOT_WHOLE");
  assert.equal((await w.note(report.path)).notion, undefined);
});

test("a page with blocks Notion's read leaves out is published with no baseline, so the next plan holds it", async (context) => {
  const w = await world(context);
  const report = await w.report();
  w.notion.fault = "read-with-unknown-blocks";
  assert.equal((await w.publish(report.id)).item.result, "written");
  const { notion_published: published } = await w.note(report.path);
  assert.equal(typeof published["@git_body"], "string");
  assert.ok(!Object.hasOwn(published, "@notion_body"));
});

test("a tick or an edit of yours on a page that another publish settles leaves no baseline", async (context) => {
  const tasks = `${REPORT}\n- [ ] Call the depot\n`;
  for (const [what, change, edited, baseline] of [["untouched", "[ ]", false, true], ["a tick", "[x]", false, false], ["an edit, by the page's time", "[ ]", true, false]] as const) {
    const w = await world(context);
    const [report, other] = [await w.report(tasks), await w.keep()];
    w.notion.fault = "lost";
    await w.publish(report.id);
    w.notion.fault = null;
    const page = w.notion.pages[0]!;
    page.last_edited_time = edited ? "2099-01-01T00:00:00.000Z" : page.created_time;
    w.notion.texts.set(page.id, w.notion.texts.get(page.id)!.replace("[ ]", change));
    const { settled, items } = await w.publish(other.id);
    assert.deepEqual([settled.map((entry) => [entry.id, entry.outcome]), items.map((item) => item.id)], [[[report.id, "written"]], [other.id]], what);
    assert.equal(Object.hasOwn((await w.note(report.path)).notion_published, "@notion_body"), baseline, what);
  }
});

test("characters written as entities, links by label and Notion's mention of a page are the text they stand for", () => {
  const page = "0123456789abcdef0123456789abcdef";
  for (const [sent, back] of [
    ["The depot&#x27;s fee &mdash; 5 &euro;, caf&eacute;", "The depot's fee \u2014 5 \u20ac, caf\u00e9"],
    ["See [the plan][p] today\n\n[p]: https://example.com/p \"Plan\"", "See [the plan](https://example.com/p) today"],
    [`See https://www.notion.so/Plan-${page}?pvs=4 today`, `See <mention-page url="https://www.notion.so/${page}"/> today`],
  ] as const) {
    assert.equal(holdsBody(back, sent), true, sent);
    assert.equal(holdsBody(sent, sent), true, sent);
    assert.equal(holdsBody(back.replace(/ today$|, caf.$/, ""), sent), false, `${sent}, cut`);
  }
  const other = "f".repeat(32);
  assert.equal(holdsBody(`See <mention-page url="https://www.notion.so/${other}"/> today`, `See https://www.notion.so/${page} today`), false, "another page");
  assert.equal(holdsBody("See the plan", "See the plan\n\n[Note]: Urgent"), false, "a line that only looks like a definition counts");
});

test("brain status lists a new text while a publish can make its page, so a scheduled run with no other work publishes it, and stops counting it when only you can", async (context) => {
  const w = await world(context, "auto");
  const listed = async (): Promise<Json[]> => (await w.run(["status"])).new_texts;
  const known = new Set((await listed()).map((entry) => entry.id));
  const mine = async () => (await listed()).filter((entry) => !known.has(entry.id));
  const report = (await w.run(["report", "new"], { title: "Quorvane: where we stand", question: "Where does Quorvane stand?", body: REPORT, asked_in: ELSEWHERE })) as { id: string };
  assert.deepEqual(await mine(), [{ id: report.id, kind: "report", asked_in: [ELSEWHERE], waits: true, reason: null }]);
  w.notion.fault = "refused";
  assert.equal((await w.publish(report.id, "catch-up")).item.reason, "TEXT_REFUSED");
  assert.equal((await mine())[0]!.waits, false, "the same text would be refused again");
  const contract = await w.keep();
  const of = async (id: string) => (await mine()).find((entry) => entry.id === id);
  assert.deepEqual(await of(contract.id), { id: contract.id, kind: "document", asked_in: [], waits: true, reason: null });
  w.notion.fault = "lost-cut";
  await w.publish(contract.id, "catch-up");
  assert.equal((await of(contract.id))!.waits, true, "its end isn't known: the next run settles it");
  w.notion.fault = null;
  assert.equal((await w.publish(contract.id, "catch-up")).item.reason, "BODY_NOT_WHOLE");
  assert.equal((await of(contract.id))!.waits, false);
  const long = await w.keep("A made-up line of the long annex.\n\n".repeat(16_000), "Quorvane annex");
  assert.equal((await of(long.id))!.waits, true, "only the real call says how long it is");
  assert.equal((await w.publish(long.id, "catch-up")).item.reason, "TEXT_TOO_LONG");
  assert.equal((await of(long.id))!.waits, false, "too long for one call");
  const plan = await w.keep("A made-up plan.", "Quorvane plan");
  await w.publish(plan.id, "catch-up");
  assert.equal(await of(plan.id), undefined, "it is in Notion");
});

test("a new text that fails the same way starts one scheduled run, never a second: a page the lookup finds, two of them, a call just over the limit, or a refusal", async (context) => {
  const waits = async (w: Awaited<ReturnType<typeof world>>, id: string) => (await w.run(["status"])).new_texts.find((entry: Json) => entry.id === id)?.waits;
  const forget = (w: Awaited<ReturnType<typeof world>>) => rm(join(w.root, WRITES_PATH), { force: true });
  for (const [reason, prepare] of [
    ["BODY_NOT_WHOLE", async (w, id) => { w.notion.fault = "cut"; await w.publish(id); }],
    ["GONE", async (w, id) => { w.notion.fault = "cut"; await w.publish(id); w.notion.pages[0]!.in_trash = true; }],
    ["FOUND", async (w, id) => { w.notion.fault = "lost"; await w.publish(id); w.notion.pages[0]!.properties.Name.title[0].plain_text = "Another name"; }],
    ["DUPLICATE_PAGES", async (w, id) => { w.notion.fault = "lost"; await w.publish(id); w.notion.pages.push({ ...w.notion.pages[0]!, id: "c0000000-0000-4000-8000-0000000000ff" }); }],
  ] as Array<[string, (w: Awaited<ReturnType<typeof world>>, id: string) => Promise<void>]>) {
    const w = await world(context, "auto");
    const { id } = await w.report();
    await prepare(w, id);
    w.notion.fault = null;
    if (reason !== "GONE") {
      await forget(w);
      assert.equal(await waits(w, id), true, `${reason}: this computer knows nothing yet`);
    }
    assert.equal((await w.publish(id, "catch-up")).item.reason, reason);
    assert.equal(await waits(w, id), false, reason);
    assert.equal((await w.run(["status"])).new_texts.find((entry: Json) => entry.id === id).reason, reason);
    const lines = (await w.lines()).length;
    assert.equal((await w.publish(id, "catch-up")).item.reason, reason);
    assert.equal((await w.lines()).length, lines, "the same result is noted once");
    await w.rewrite((line) => ({ ...line, ...(line.content === undefined ? {} : { content: "sha256:earlier" }) }));
    assert.equal(await waits(w, id), true, "a changed text is tried again");
  }
  const w = await world(context, "auto");
  const small = await w.keep("A", "Quorvane annex");
  await w.publish(small.id);
  const rest = Buffer.byteLength(JSON.stringify(w.made()[0]!.body), "utf8") - 2;
  const line = "A made-up line of the annex.\n\n";
  const room = 500_000 - rest;
  const each = JSON.stringify(line).length - 2;
  const near = await w.keep(`${line.repeat(Math.floor(room / each))}${"word ".repeat(Math.floor((room % each) / 5))}ends.`, "Quorvane annex 2");
  const publish = await w.publish(near.id, "catch-up");
  assert.equal(publish.item.reason, "TEXT_TOO_LONG", "a few bytes over");
  const size = Buffer.byteLength(JSON.stringify({ ...w.made()[0]!.body, markdown: (await w.rendered(near.id)).items[0]!.body }), "utf8");
  assert.ok(size > 500_000 - 10 && size < 500_100, String(size));
  assert.equal(await waits(w, near.id), false);
  const file = join(w.root, near.path);
  await writeFile(file, (await readFile(file, "utf8")).replace(line.repeat(2), ""));
  assert.equal(await waits(w, near.id), true, "another text is another call");
});

test("a letter or a digit missing from the page is noticed each time, and marks alone never make a page not whole", () => {
  let seed = 766;
  const next = (below: number): number => { seed = (seed * 48_271) % 2_147_483_647; return seed % below; };
  const word = (): string => ["depot", "fee", "Quorvane", "\u00e1rea", "5", "18,400 EUR", "a", "50", "annex", "x"][next(10)]!;
  const some = (): string => Array.from({ length: 1 + next(4) }, word).join(" ");
  const said: Array<(text: string) => [sent: string, back: string]> = [
    (text) => [text, text], (text) => [`## ${text}`, `### ${text}`], (text) => [`${text}\n===`, `# ${text}`], (text) => [`${text}\n---`, `## ${text}`], (text) => [`- ${text}`, `* ${text}`], (text) => [`18) ${text}`, `1. ${text}`],
    (text) => [`- [ ] ${text}`, `- [x] ${text}`], (text) => [`> ${text}`, `> ${text}\n>`], (text) => [`<b>${text}</b>`, `**${text}**`], (text) => [`${text}<br/>`, `${text}<br>`], (text) => [`See <date> ${text}`, `See \\<date\\> ${text}`],
    (text) => [`\`\`\`js\n${text}\n\`\`\``, `\`\`\`javascript\n${text}\n\`\`\``], (text) => [`| ${text} | 5. x |\n|---|---|\n| | |\n| - | \u2713 |`, `<table header-row="true">\n\t<tr>\n\t\t<td>${text}</td>\n\t\t<td>5. x</td>\n\t</tr>\n</table>`],
    (text) => [`<details>\n<summary>${text}</summary>\n</details>`, `<toggle>\n${text}\n</toggle>`], (text) => [`[${text}][p]\n\n[p]: https://example.com/p`, `[${text}](https://example.com/p)`], (text) => [`[Fee]: EUR:${text.replace(/\W/g, "")}`, `\\[Fee\\]: EUR:${text.replace(/\W/g, "")}`],
    (text) => [`&lt;${text}&gt; &mdash; caf&eacute;`, `\\<${text}\\> \u2014 caf\u00e9`],
  ];
  const marks: Array<[sent: string, back: string]> = [["---", ""], ["***", "---"], ["\u2014", ""], ["-", ""], ["\u2713", ""], ["<!-- a comment -->", ""], ["<hr>", "---"], ["", "<empty-block/>"], ["![](https://example.com/5.png)", ""]];
  for (let round = 0; round < 1500; round += 1) {
    const parts = Array.from({ length: 1 + next(6) }, () => next(4) === 0 ? marks[next(marks.length)]! : said[next(said.length)]!(some()));
    const [sent, back] = [0, 1].map((side) => parts.map((part) => part[side]).join("\n")) as [string, string];
    assert.equal(holdsBody(back, sent), true, `${sent}\n=>\n${back}`);
    const text = back.replace(/<\/?[a-z][^>]*>|- \[x\] |\]\([^)]*\)|^\s*\d+\. |```\w*/gm, (mark) => " ".repeat(mark.length));
    const letters = [...text.matchAll(/[\p{L}\p{N}]/gu)].map((match) => match.index);
    if (letters.length === 0) continue;
    const at = letters[next(letters.length)]!;
    assert.equal(holdsBody(`${back.slice(0, at)}${back.slice(at + 1)}`, sent), false, `without "${back[at]}" at ${at}:\n${sent}\n=>\n${back}`);
  }
});

test("a page with all its text whose look differs is recorded, and the reply says so in one line; one that looks the same says nothing", async (context) => {
  const w = await world(context);
  const report = await w.publish((await w.report()).id);
  assert.deepEqual([report.item.result, report.item.marks_differ], ["written", undefined], report.stdout);
  const plan = await w.publish((await w.keep("A made-up plan.\n\n| Depot | Signed |\n|---|---|\n| | |\n\n<!-- a comment -->\n\n<b>End</b>", "Quorvane plan")).id);
  assert.deepEqual([plan.item.result, plan.item.marks_differ], ["written", true]);
  const year = await w.publish((await w.keep("2026. Was the year the depot moved.", "Quorvane year")).id);
  assert.deepEqual([year.item.result, year.item.marks_differ], ["written", true]);
});

test("a changed number at the start of a line shows the line; a list written 1. 1. 1. that Notion counts doesn't", () => {
  for (const [sent, back, differs] of [
    ["2026. Was the year", "1. Was the year", true], ["1500) units", "1) units", true], ["2026. Was the year", "2026\\. Was the year", false],
    ["1. a\n1. b\n1. c", "1. a\n2. b\n3. c", false], ["1. a\n2. b", "1. a\n2. b", false], ["1. a\n\nText\n\n2. b", "1. a\nText\n1. b", true],
  ] as Array<[string, string, boolean]>) assert.deepEqual([holdsBody(back, sent), marksDiffer(back, sent)], [true, differs], `${sent} => ${back}`);
});

test("one of Notion's tag names inside code is text of yours", () => {
  for (const text of ["Run ``brain read <file>`` again", "Use ``a ` b <page>`` now", "Run `brain read <file>` now.", "```sh\nopen <page>\n```", "Before\n\n```\n<date>\n\n<span>\n```\n\nAfter"]) {
    assert.equal(holdsBody(text, text), true, text);
    assert.equal(holdsBody(text.replace(/<(?:file|page|date)>/, ""), text), false, text);
  }
  assert.equal(holdsBody("<callout>\n`a` text `b`\n</callout>\n<empty-block/>\nEnd", "`a` text `b`\nEnd"), true);
});

for (const by of ["publish", "pull"] as const) {
  test(`a page whose look differs, settled by a ${by} after a lost answer, gets the line and keeps it in the record`, async (context) => {
    const w = await world(context);
    const [plan, other] = [await w.keep("A made-up plan.\n\n<!-- a comment -->\n\n<b>End</b>", "Quorvane plan"), await w.keep("A made-up note.", "Quorvane note")];
    w.notion.fault = "lost";
    await w.publish(plan.id);
    w.notion.fault = null;
    const reply = by === "publish" ? await w.publish(other.id) : await w.pullByProgram();
    assert.deepEqual(reply.settled.map((entry: Json) => [entry.id, entry.outcome, entry.marks_differ]), [[plan.id, "written", true]]);
    assert.match(settledLines(reply.settled as SettledWrite[]), /^ref-\w+: all its text is in Notion; its look may differ a little\.\n$/);
    assert.equal((await w.lines()).find((line) => line.event === "settled")!.marks_differ, true);
  });
}

test("every line of a Document counts, in whatever form Notion gives it back", () => {
  const sent = "# Terms & fees\n\n1) Fee: 18,400 EUR <see annex B>\n3. Term\n\n> - [ ] Sign it\n\n```js\nconst a = 1;\n```\n\nWrite to <https://example.com/a> or <ana@example.com>.\n\n| Depot | Days |\n|---|---|\n| North | 5 |\n\nA &amp; B, [the plan](https://example.com/p \"Plan\") <br> end\n\nYour note: pay by May";
  const back = "# Terms & fees\n1. Fee: 18,400 EUR \\<see annex B\\>\n2. Term\n> - [x] Sign it\n```javascript\nconst a = 1;\n```\nWrite to [https://example.com/a](https://example.com/a) or [ana@example.com](mailto:ana@example.com).\n<table header-row=\"true\">\n\t<tr>\n\t\t<td>Depot</td>\n\t\t<td>Days</td>\n\t</tr>\n\t<tr>\n\t\t<td>North</td>\n\t\t<td>5</td>\n\t</tr>\n</table>\nA & B, [the plan](https://example.com/p) <br> end\nYour note: pay by May";
  assert.equal(holdsBody(back, sent), true);
  for (const lost of [" \\<see annex B\\>", "2. Term\n", "Your note: pay by May", " pay by May", "\t\t<td>5</td>\n", "const a = 1;\n", "18,"]) assert.equal(holdsBody(back.replace(lost, ""), sent), false, lost);
  assert.equal(holdsBody(back.replace("Your note: pay by May", "Your note: later"), sent, true), true, "in a week's row that line is yours");
});

test("no test of this file leaves a page of text in the brain's run folder", async (context) => {
  const w = await world(context);
  const contract = await w.keep();
  await w.publish(contract.id);
  for (const name of await readdir(join(w.root, "_runs"), { recursive: true })) {
    const text = await readFile(join(w.root, "_runs", name), "utf8").catch(() => "");
    assert.ok(!text.includes("Clause 9"), name);
  }
});

test("a Document's page with part of its text is linked by the next pull, never as published: its text waits for a session, and once you threw it away the catch-up asks", async (context) => {
  const linkedPart = async () => {
    const w = await world(context);
    const contract = await w.keep();
    w.notion.fault = "cut";
    await w.publish(contract.id);
    w.notion.fault = null;
    const page = w.notion.pages[0]!;
    page.last_edited_time = "2026-01-01T00:00:00.000Z";
    const { file } = await w.pulled();
    const linked = await w.note(contract.path);
    assert.deepEqual([linked.notion, linked.notion_published], [page.id, { Name: "Quorvane contract" }]);
    return { w, contract, page, file };
  };
  const left = await linkedPart();
  const next = await left.w.run(["sync", "render", "--changed", "--plan", left.file]);
  const { items: [waits] } = await left.w.publishFile(await left.w.saved({ ...next, items: next.items.filter((item: Json) => item.id === left.contract.id) }));
  assert.deepEqual([waits!.waiting, waits!.reason], ["body", undefined]);
  assert.equal(Object.hasOwn((await left.w.note(left.contract.path)).notion_published, "@content"), false);

  const thrown = await linkedPart();
  thrown.page.in_trash = true;
  const { plan } = await thrown.w.pulled();
  assert.deepEqual(plan.orphans.filter((orphan: Json) => orphan.note === thrown.contract.id).map((orphan: Json) => [orphan.orphan, orphan.page_id]), [["no_page", thrown.page.id]]);
});

test("a page thrown away is made again at your word (--again), once, and never in a scheduled run or while it is still there", async (context) => {
  const w = await world(context, "auto");
  for (const one of [await w.keep(), await w.report()]) {
    w.notion.fault = "cut";
    await w.publish(one.id);
    w.notion.fault = null;
    const page = w.notion.pages.at(-1)!;
    const count = w.made().length;
    const { file } = await w.rendered(one.id);
    const asked = ["--render", file, "--again", one.id];
    assert.equal((await w.publishFile(file, "", asked)).items[0]!.reason, "BODY_NOT_WHOLE");
    page.in_trash = true;
    assert.equal((await w.publishFile(file, "", ["--render", file, "--again", "ref-0zzzzzzz"])).items[0]!.reason, "GONE", "a yes about another note is no yes");
    assert.equal((await cli(["sync", "publish", ...asked], { PATH: process.env.PATH, UB_TEST_NOTION_API: w.notion.base, UB_RUN_JOB: "catch-up" }, w.root)).json.error.code, "USAGE");
    assert.equal(w.made().length, count);
    assert.equal((await w.publishFile(file, "", asked)).items[0]!.how, "created");
    assert.equal(w.made().length, count + 1);
  }
});

test("the skills say what each page not made means, and with no token where a text kept in full is, in both languages", async () => {
  const skill = (path: string) => readFile(new URL(`../brain/${path}`, import.meta.url), "utf8");
  const writes = await skill("brain-sync/references/writes.md");
  for (const reason of ["RENDER_AGAIN", "WITHHELD", "PUBLISH_ASK", "TEXT_TOO_LONG", "TEXT_REFUSED", "BODY_NOT_WHOLE", "FOUND", "DUPLICATE_PAGES", "REFUSED", "GONE", "UNSETTLED", "NOT_READ_BACK"]) assert.ok(writes.includes(`\`${reason}\``), reason);
  assert.ok(writes.includes("sync publish --render <file> --again <note id>"));
  const kept = await skill("brain-ingest/references/notion.md");
  for (const said of ["It isn't in Notion: that needs a Notion token, which this brain doesn't have. To add it, say \"set up my Notion token\".", "No está en Notion: para eso hace falta un token de Notion, y este cerebro no tiene ninguno. Para añadirlo, di «configura mi token de Notion»."]) assert.ok(kept.includes(said));
});

test("every skill that leads to a new Document or report page reaches the program's command, and none has the agent write it with a token", async () => {
  const folder = new URL("../brain/", import.meta.url);
  const skill = (path: string) => readFile(new URL(path, folder), "utf8");
  const rows = ["brain-repos/references/linking.md", "brain-workflow/references/factory.md", "brain-connect-notion/references/modules.md", "ultimate-assistant/references/ramble.md"];
  const leads = (await readdir(folder, { recursive: true })).map((path) => path.replaceAll("\\", "/")).filter((path) => path.endsWith(".md") && !rows.includes(path));
  for (const path of leads) {
    for (const [at, line] of (await skill(path)).split("\n").entries()) {
      if (/`(?:brain )?sync render --(?:changed|ids)[^`]*`[^.]{0,40}\bMCP\b/.test(line)) assert.match(line, /sync publish/, `${path}:${at + 1}`);
    }
  }
  assert.match(await skill("brain-sync/references/publishing.md"), /With `notion_token\.path` `program`\*\*[^\n]*`brain sync publish --render/);
  for (const path of ["brain-apply/SKILL.md", "brain-reflect/SKILL.md", "ultimate-assistant/references/where-things-go.md", "ultimate-assistant/references/answers.md", "brain-ingest/references/task-document.md", "brain-ingest/references/sources.md", "brain-workflow/references/notion.md", "brain-query/references/report.md"]) {
    assert.ok((await skill(path)).split("\n").some((line) => /sync render/.test(line) && /publishing\.md/.test(line) && /step 3/.test(line)), path);
  }
  assert.match(await skill("brain-query/references/report.md"), /`brain sync publish --render/);
});

test("a new text is waiting work for a scheduled and an attended catch-up, and an Ask row stays open until its report has a page", async () => {
  const skill = (path: string) => readFile(new URL(`../brain/${path}`, import.meta.url), "utf8");
  const stop = (await skill("brain-catch-up/references/unattended.md")).split("\n").find((line) => line.startsWith("1. **Nothing waiting and nothing failed: stop.**"))!;
  assert.match(stop, /Each entry of `brain status`'s `new_texts` whose `waits` is `true` is waiting work too, with `publish: auto` and `notion_token\.path` `program`/);
  assert.match(await skill("brain-catch-up/references/read-only-pass.md"), /`new_texts` too/);
  assert.match(await skill("brain-catch-up/SKILL.md"), /When nothing waits \([^)]*`new_texts`\)/);
  assert.match(await skill("brain-catch-up/references/run-steps.md"), /`asked_in` of an entry of `brain status`'s `new_texts` has its report already/);
  assert.match(await skill("brain-ingest/references/notion.md"), /leave the Ask row open[^\n]*`brain inputs finish --failed publish`/);
});

test("a new text and a thing with no place each count by themselves: placing a Document neither ends nor starts its wait for a page", async (context) => {
  const [placed, asked] = ["ref-aaaaaaa1", "ref-aaaaaaa2"];
  const fields = { origin: "session", lifecycle: "reviewed" };
  const w = await places(context, [reference(placed, "Quorvane plan", { ...fields, projects: ["prj-aaaaaaa1"] }), reference(asked, "Quorvane brief", fields)]);
  const texts = async () => (await w.ok(["status"])).new_texts.map((entry: Json) => [entry.id, entry.waits]);
  const both = [[placed, true], [asked, true]];
  assert.deepEqual(await texts(), both);
  const plan = await w.plan();
  assert.deepEqual([plan.sure.notes, plan.ask].map((items) => items.map((item: Json) => item.title)), [["Quorvane plan"], ["Quorvane brief"]]);
  await w.ok(["sync", "places-fill"]);
  assert.deepEqual(await texts(), both);
  const after = await w.plan();
  assert.deepEqual([after.sure.notes, after.ask].map((items) => items.map((item: Json) => item.title)), [[], ["Quorvane brief"]]);
});

test("what the agent did after it wrote a page still happens when the program writes it: the Ask row, the box, the link, the file, the missing Origin", async () => {
  const skill = (path: string) => readFile(new URL(`../brain/${path}`, import.meta.url), "utf8");
  const program = (await skill("brain-catch-up/references/publish.md")).split("\n").find((line) => line.trimStart().startsWith("**With `notion_token.path` `program`:** `brain sync publish --render"))!;
  assert.match(program, /`create` of a report `written`[^.]*Ask row[^.]*Brain Status to Done[^.]*`names` in `brain sync properties`/);
  const after = (await skill("brain-sync/references/writes.md")).split("## After the program made a page")[1]!.split("\n## ")[0]!;
  for (const step of [/Ask row/, /`names` in `brain sync properties`/, /page_id/, /Document asked/, /Origin/, /@notion_body/]) assert.match(after, step);
  for (const path of ["brain-sync/references/publishing.md", "brain-sync/SKILL.md", "brain-query/references/report.md", "brain-ingest/references/notion.md"]) assert.match(await skill(path), /After the program made a page/, path);
  assert.match(await skill("brain-workflow/references/notion.md"), /`written`[^\n]*attach/);
  assert.doesNotMatch(await skill("brain-catch-up/references/run-steps.md"), /\*\*Report\*\* relation/, "an Ask row set Ready again is a new report");
});
