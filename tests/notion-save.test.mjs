import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { runCli } from "../src/cli.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { computeIntegrity } from "../src/lib/skills-snapshot.ts";
import { idIn, withoutSignatures } from "../src/lib/space-read.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";
import { madeUpNotion, rich, served } from "./made-up-notion.mjs";

const NOW = "2026-12-30T09:00:00Z";
const TOKEN = `ntn_${"Synthetic0Reader".repeat(3)}`;
const noWait = { sleep: async () => {}, clock: () => 0, interval: 0, timeout: 5_000, backoff: [1, 2], patience: 10_000 };
const paragraph = (said, children = []) => ({ type: "paragraph", rich_text: rich(said), children });
const title = (said) => ({ title: rich(said) });
const file = (name) => ({ name, type: "file", file: { url: `https://prod-files-secure.s3.us-west-2.amazonaws.com/space/${name}`, expiry_time: "2026-12-30T10:00:00.000Z" } });
const bare = (id) => id.replaceAll("-", "");

function space() {
  const notion = madeUpNotion();
  const home = notion.titled({ workspace: true }, "Home", [paragraph("Welcome"), { type: "bulleted_list_item", rich_text: rich("One"), children: [paragraph("Two", [paragraph("Three, four levels down")])] }, { type: "unsupported", block_type: "button" }]);
  const data = notion.titled({ page_id: home.id }, "Brain Data");
  const people = notion.database(data.id, "People", { Name: { title: {} } });
  const [peopleSource] = notion.sourcesOf(people);
  const everyone = Array.from({ length: 30 }, (_, n) => notion.row(peopleSource.id, { Name: title(`Person ${n + 1}`) }));
  const areas = notion.database(data.id, "Areas", { Name: { title: {} }, Summary: { rich_text: {} }, Status: { select: { options: [{ name: "Active" }, { name: "Paused" }] } }, People: { relation: { data_source_id: peopleSource.id } }, Files: { files: {} }, Score: { formula: { expression: "1" } } });
  const [areaSource] = notion.sourcesOf(areas);
  const work = notion.row(areaSource.id, { Name: title("Work"), Summary: { rich_text: rich("What I do") }, Status: { select: { name: "Active" } }, People: { relation: everyone.map(({ id }) => ({ id })) }, Files: { files: [file("plan.pdf")] } }, [paragraph("The brief I wrote"), { type: "file", caption: rich("The plan"), ...file("body.pdf"), type: "file" }]);
  notion.row(areaSource.id, { Name: title("Health"), Summary: { rich_text: rich("Sleep") }, Status: { select: { name: "Paused" } } });
  const garden = notion.row(areaSource.id, { Name: title("Garden"), Summary: { rich_text: rich("Kept away") } }, [], { is_archived: true });
  const template = notion.row(areaSource.id, { Name: title("New area") }, [paragraph("Write here")]);
  areaSource.templates = [template.id];
  const inside = notion.titled({ page_id: work.id }, "A page in a row", [paragraph("Deep text")]);
  const second = notion.source(areas, "Second source", { Name: { title: {} } });
  notion.row(second.id, { Name: title("From the second source") });
  const view = notion.database(home.id, "Areas on Home", {}, [areaSource.id]);
  return { notion, home, data, people, everyone, areas, areaSource, work, garden, template, inside, second, view };
}

async function setUp(context, made = space()) {
  const served_ = await served(made.notion, context);
  const dir = await realpath(await fixtureCopy(context));
  const path = join(dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  config.notion.databases = { areas: made.areas.id, people: made.people.id };
  config.notion.tasks = { ...config.notion.tasks, database: made.tasks?.id ?? made.people.id };
  await writeFile(path, JSON.stringify(config, null, 2));
  const out = await realpath(await mkdtemp(join(tmpdir(), "notion-save-")));
  context.after(() => rm(out, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  setInstalledProductRootForTests(await testPackageRoot());
  const run = async (args, { json = true, env = { UB_TEST_NOTION_API: served_.base }, ...rest } = {}) => {
    const printed = [];
    const errors = [];
    const code = await runCli([...args, "--brain", dir, "--now", NOW, ...(json ? ["--json"] : [])], { io: { stdout: { write: (value) => printed.push(value) }, stderr: { write: (value) => errors.push(value) } }, env: { PATH: process.env.PATH, ...env }, homeDirectory: out, notionPace: noWait, ...rest });
    return { code, text: printed.join("") + errors.join(""), json: json ? JSON.parse(printed.join("")) : null };
  };
  let files = 0;
  const save = async (options = {}, more = []) => {
    const output = join(out, `saved-${files += 1}.json`);
    const result = await run(["notion", "save", "--output", output, ...more], options);
    return { ...result, output, file: existsSync(output) ? JSON.parse(await readFile(output, "utf8")) : null };
  };
  const compare = (output, options) => run(["notion", "compare", "--input", output], options);
  return { ...made, served: served_, dir, path, config, out, run, save, compare };
}

const titles = (list, kind) => list.filter((each) => kind === undefined || each.kind === kind).map((each) => each.title).sort();
const pageOf = (saved, id) => saved.pages.find((each) => each.id === bare(id));

test("save reads every page, database, source, row, template and archived row to its last page, and compare finds nothing different", async (context) => {
  const it = await setUp(context);
  const { code, file: saved, json, output } = await it.save();
  assert.equal(code, 0, JSON.stringify(json));
  assert.equal(saved.complete, true);
  assert.deepEqual(saved.unread, []);
  assert.equal(saved.scope, "space");
  assert.deepEqual(saved.roots, [{ id: bare(it.home.id), kind: "page", above: "workspace" }]);
  assert.deepEqual(titles(saved.pages, "page"), ["A page in a row", "Brain Data", "Home"]);
  assert.equal(titles(saved.pages, "row").length, 34);
  for (const name of ["Garden", "From the second source", "Person 30"]) assert.ok(titles(saved.pages, "row").includes(name), name);
  assert.deepEqual(titles(saved.pages, "template"), ["New area"]);
  assert.deepEqual(titles(saved.sources), ["Areas", "People", "Second source"]);
  assert.deepEqual(json.data.counts, { databases: 2, data_sources: 3, linked_views: 1, rows: 34, pages: 3, templates: 1, files: 2, not_given: 1, text_gaps: 0 });
  assert.deepEqual(json.data.outside, []);

  const work = pageOf(saved, it.work.id);
  assert.deepEqual(work.object.properties.People.relation.map(({ id }) => id), it.everyone.map(({ id }) => id), "a relation of 30, past the 25 a row gives");
  assert.equal(work.object.properties.People.has_more, false);
  assert.match(work.text, /The brief I wrote/);
  assert.match(pageOf(saved, it.home.id).text, /Three, four levels down/);
  assert.equal(pageOf(saved, it.garden.id).object.is_archived, true);
  assert.equal(saved.databases.find(({ id }) => id === bare(it.view.id)).views_of[0].source, bare(it.areaSource.id));
  assert.deepEqual(saved.not_given.map(({ type, title: on }) => [type, on]), [["button", "Home"]]);
  assert.deepEqual(saved.files.map(({ name }) => name).sort(), ["body.pdf", "plan.pdf"]);
  assert.doesNotMatch(await readFile(output, "utf8"), /Signature|expiry_time/);
  if (process.platform !== "win32") assert.equal((await stat(output)).mode & 0o777, 0o600);
  assert.ok(it.served.calls.every(({ method, path }) => method === "GET" || (method === "POST" && /\/query(\?|$)/.test(path))), "only reads");

  const compared = await it.compare(output);
  assert.equal(compared.code, 0, compared.text);
  assert.equal(compared.json.data.same, true);
  assert.equal(compared.json.data.compared, saved.pages.length + saved.databases.length + saved.sources.length);
  assert.ok(it.served.calls.every(({ method, path }) => method === "GET" || /\/query(\?|$)/.test(path)));
});

test("a page, a database, a value, a text and a field that went are each found, and a field made again empty isn't taken for the old one", async (context) => {
  const it = await setUp(context);
  const { output } = await it.save();
  it.inside.in_trash = true;
  it.people.in_trash = true;
  it.work.properties.Status.select = { id: "x", name: "Paused", color: "default" };
  it.notion.childrenOf(it.work.id)[0].paragraph.rich_text = rich("Another brief");
  it.notion.answer("PATCH", `/data_sources/${it.areaSource.id}`, { properties: { Summary: null } });
  const { code, json: { data } } = await it.compare(output);
  assert.equal(code, 1);
  assert.equal(data.same, false);
  assert.deepEqual(data.missing.filter(({ kind }) => kind !== "row").map(({ kind, title: name }) => `${kind} ${name}`).sort(), ["data_source People", "database People", "page A page in a row"]);
  assert.equal(data.missing.filter(({ kind }) => kind === "row").length, 30);
  assert.deepEqual(data.added, []);
  const changed = Object.fromEntries(data.changed.map((each) => [`${each.kind} ${each.title}`, each]));
  assert.deepEqual(changed["data_source Areas"].fields, [{ name: "Summary", change: "missing" }]);
  assert.deepEqual(changed["row Work"].fields, [{ name: "Status", change: "changed" }]);
  assert.ok(changed["row Work"].parts.includes("text"));
  assert.equal(changed["row Health"], undefined, "a field that went is told once, on its data source");

  it.inside.in_trash = false;
  it.people.in_trash = false;
  it.work.properties.Status.select = { id: "y", name: "Active", color: "default" };
  it.notion.childrenOf(it.work.id)[0].paragraph.rich_text = rich("The brief I wrote");
  it.notion.answer("PATCH", `/data_sources/${it.areaSource.id}`, { properties: { Summary: { rich_text: {} } } });
  const empty = await it.compare(output);
  assert.deepEqual(empty.json.data.changed.map((each) => each.title).sort(), ["Garden", "Health", "Work"]);
  assert.ok(empty.json.data.changed.every((each) => each.fields[0].name === "Summary" && each.fields[0].change === "changed"));

  it.notion.answer("PATCH", `/data_sources/${it.areaSource.id}`, { properties: { Summary: null } });
  it.notion.restoreField(it.areaSource.id, "Summary");
  const back = await it.compare(output);
  assert.equal(back.json.data.same, true, back.text);
});

test("a page and a database made again from the file have new ids and are matched by their place; two rows with one title aren't guessed", async (context) => {
  const it = await setUp(context);
  const { output, file: saved } = await it.save();
  it.inside.in_trash = true;
  const text = pageOf(saved, it.inside.id).text;
  const again = it.notion.answer("POST", "/pages", { parent: { type: "page_id", page_id: it.work.id }, properties: { title: title("A page in a row") }, markdown: text }).body;
  const { json: { data }, code } = await it.compare(output);
  assert.equal(code, 0, JSON.stringify(data));
  assert.notEqual(again.id, it.inside.id);

  const [first, other] = it.everyone;
  for (const each of [first, other]) each.in_trash = true;
  for (let n = 0; n < 2; n += 1) it.notion.row(first.parent.data_source_id, { Name: title("Person 1") });
  const twice = (await it.compare(output)).json.data;
  assert.deepEqual([twice.missing.length, twice.added.length], [2, 2]);
});

const FAILURES = [
  ["a page the token can't open", ({ inside }, call) => call.path === `/pages/${bare(inside.id)}`, 404, "page", "not_shared"],
  ["a page's blocks", ({ work }, call) => call.path.startsWith(`/blocks/${bare(work.id)}/children`), 502, "blocks", "notion_error"],
  ["the second page of a list of blocks", ({ home }, call) => call.path.startsWith(`/blocks/${bare(home.id)}/children`) && call.path.includes("start_cursor"), 400, "blocks", "refused"],
  ["a database", ({ people }, call, seen) => call.path === `/databases/${bare(people.id)}` && seen > 1, 404, "database", "not_shared"],
  ["a data source that isn't the first", ({ second }, call) => call.path === `/data_sources/${bare(second.id)}`, 403, "data_source", "not_shared"],
  ["the rows' second page", ({ everyone }, call) => call.path.startsWith(`/data_sources/${bare(everyone[0].parent.data_source_id)}/query`) && call.body.start_cursor !== undefined && call.body.archive_status === undefined, 400, "rows", "refused"],
  ["the archived rows", (_, call) => call.body?.archive_status === "archived", 400, "archived_rows", "refused"],
  ["the templates", ({ areaSource }, call) => call.path.startsWith(`/data_sources/${bare(areaSource.id)}/templates`), 500, "templates", "notion_error"],
  ["a long relation", (_, call) => call.path.includes("/properties/") && call.path.includes("start_cursor"), 404, "field", "not_shared"],
];

test("whatever Notion doesn't give is named, the file says it isn't complete, and a comparison never calls it the same", async (context) => {
  for (const [name, matches, status, what, why] of FAILURES) await context.test(name, async (inner) => {
    const it = await setUp(inner);
    let seen = 0;
    it.served.change = (call) => {
      if (/^\/databases\//.test(call.path) && call.path.endsWith(bare(it.people.id))) seen += 1;
      return matches(it, call, seen) ? { status, body: { object: "error", status, code: "forced" } } : null;
    };
    const { code, file: saved, json, output } = await it.save();
    assert.equal(code, 1, JSON.stringify(json));
    assert.equal(json.data.complete, false);
    assert.equal(saved.complete, false);
    assert.ok(saved.unread.some((each) => each.what === what && each.why === why), JSON.stringify(saved.unread));
    it.served.change = null;
    const compared = await it.compare(output);
    assert.equal(compared.json.data.same, false);
    assert.equal(compared.code, 1);
    assert.deepEqual(compared.json.data.missing, []);
  });
});

test("a reply that is cut short without an error is not complete either", async (context) => {
  const CUT = [
    ["more promised, no next page", (reply) => ({ ...reply, body: { ...reply.body, has_more: true, next_cursor: null } }), /\/children/],
    ["no list", (reply) => ({ ...reply, body: { object: "list" } }), /\/templates/],
    ["Notion's own limit", (reply) => ({ ...reply, body: { ...reply.body, has_more: false, request_status: { type: "incomplete" } } }), /\/children/],
    ["fewer values than the row gave", (reply) => ({ ...reply, body: { ...reply.body, results: reply.body.results.slice(0, 1), has_more: false } }), /\/properties\//],
    ["the archived rows' selector ignored", (_, call, it) => it.notion.answer("POST", call.path, { ...call.body, archive_status: undefined }), /\/query/, (call) => call.body.archive_status === "archived"],
  ];
  for (const [name, cut, path, only = () => true] of CUT) await context.test(name, async (inner) => {
    const it = await setUp(inner);
    it.served.change = (call, usual) => path.test(call.path) && only(call) ? cut(usual(), call, it) : null;
    const { code, file: saved } = await it.save();
    assert.equal(code, 1);
    assert.equal(saved.complete, false);
    assert.notEqual(saved.unread.length, 0);
  });
});

test("a last page that isn't the last is named, whichever way Notion says so, with nothing else missing", async (context) => {
  const it = await setUp(context);
  const LAST = [
    [{ has_more: false, request_status: { type: "incomplete" } }, "too_many"],
    [{ has_more: true, next_cursor: null }, "notion_error"],
    [{ has_more: undefined }, "notion_error"],
  ];
  for (const [more, why] of LAST) {
    it.served.change = (call, usual) => call.path.startsWith(`/blocks/${bare(it.inside.id)}/children`) ? { ...usual(), body: { ...usual().body, ...more } } : null;
    const { code, file: saved } = await it.save();
    assert.equal(code, 1, JSON.stringify(more));
    assert.deepEqual(saved.unread.map((each) => [each.what, each.title, each.why]), [["blocks", "A page in a row", why]]);
  }
  it.served.change = (call, usual) => call.path.startsWith(`/blocks/${bare(it.inside.id)}/children`) ? { ...usual(), body: { ...usual().body, results: [null, ...usual().body.results] } } : null;
  assert.deepEqual((await it.save()).file.unread.map(({ what }) => what), ["blocks"], "an entry that is no block");
  const query = `/data_sources/${bare(it.areaSource.id)}/query`;
  it.served.change = (call, usual) => call.path.startsWith(query) && usual().body.has_more === false ? { ...usual(), body: { ...usual().body, has_more: undefined } } : null;
  assert.deepEqual((await it.save()).file.unread.map(({ what }) => what), ["rows", "archived_rows"]);
});

test("a page, a database or a data source in the trash is named and not saved as if it were there", async (context) => {
  const it = await setUp(context);
  for (const [path, what, list, id] of [[`/pages/${bare(it.inside.id)}`, "page", "pages", it.inside.id], [`/data_sources/${bare(it.second.id)}`, "data_source", "sources", it.second.id]]) {
    it.served.change = (call, usual) => call.path === path ? { ...usual(), body: { ...usual().body, in_trash: true } } : null;
    const { code, file: saved } = await it.save();
    assert.equal(code, 1);
    assert.deepEqual(saved.unread.map((each) => [each.what, each.id, each.why]), [[what, bare(id), "in_trash"]]);
    assert.ok(!saved[list].some((each) => each.id === bare(id)));
  }
});

test("a field its database has and a row doesn't give is named once, and a value Notion couldn't work out is named", async (context) => {
  const it = await setUp(context);
  it.work.properties.Score.formula = { type: "unsupported", unsupported: {} };
  const computed = await it.save();
  assert.equal(computed.code, 0);
  assert.deepEqual(computed.file.not_given.filter(({ field }) => field !== undefined).map(({ title: name, field, type }) => [name, field, type]), [["Work", "Score", "formula"]]);
  it.served.change = (call, usual) => {
    if (!call.path.startsWith(`/data_sources/${bare(it.areaSource.id)}/query`)) return null;
    const reply = usual();
    for (const row of reply.body.results) delete row.properties.Summary;
    return reply;
  };
  const { code, file: saved } = await it.save();
  assert.equal(code, 1);
  assert.deepEqual(saved.unread.map(({ what, field, why }) => [what, field, why]), [["field", "Summary", "notion_error"]]);
});

test("a read that Notion stops halfway leaves no file, and says so", async (context) => {
  const STOPS = [["no answer", () => ({ hang: true }), null], ["a 429 that never ends", () => ({ status: 429, headers: { "retry-after": "9999" }, body: {} }), 429], ["one failure after another", () => ({ status: 503, body: {} }), 503]];
  for (const [name, stop, status] of STOPS) await context.test(name, async (inner) => {
    const it = await setUp(inner);
    let calls = 0;
    it.served.change = () => (calls += 1) > 40 ? stop() : null;
    const { code, file: saved, json } = await it.save();
    assert.equal(code, 3, JSON.stringify(json));
    assert.equal(json.error.code, "NOTION_READ_INCOMPLETE");
    assert.equal(json.error.details.status, status);
    assert.equal(saved, null);
    assert.deepEqual(await readdir(it.out), []);
  });
});

test("a passing failure is waited out and the file is complete", async (context) => {
  const it = await setUp(context);
  let calls = 0;
  it.served.change = () => (calls += 1) % 7 === 0 ? { status: calls % 2 === 0 ? 503 : 429, headers: { "retry-after": "1" }, body: {} } : null;
  const { code, json } = await it.save();
  assert.equal(code, 0, JSON.stringify(json.data?.unread));
  assert.ok(json.data.notion.retries > 0);
});

test("a database the brain knows that no page shows is read on its own, and the file isn't complete", async (context) => {
  const it = await setUp(context);
  it.served.change = (call, usual) => {
    if (!call.path.startsWith(`/blocks/${bare(it.data.id)}/children`)) return null;
    const reply = usual();
    return { ...reply, body: { ...reply.body, results: reply.body.results.filter((each) => each.id !== it.people.id) } };
  };
  const { file: saved, code } = await it.save();
  assert.equal(code, 1);
  assert.deepEqual(saved.unread.map(({ why, title: name }) => [why, name]), [["not_in_place", "people"]]);
  assert.ok(titles(saved.pages, "row").includes("Person 30"));
});

test("the Tasks database somewhere else is saved alone, and a view of a database outside is named", async (context) => {
  const made = space();
  const elsewhere = made.notion.titled({ workspace: true }, "My other pages", [paragraph("Not the brain's")]);
  const tasks = made.notion.database(elsewhere.id, "My tasks", { Name: { title: {} } });
  made.notion.row(made.notion.sourcesOf(tasks)[0].id, { Name: title("Call Marta") });
  const clients = made.notion.database(elsewhere.id, "Clients", { Name: { title: {} } });
  made.notion.database(made.home.id, "Clients on Home", {}, [made.notion.sourcesOf(clients)[0].id]);
  const it = await setUp(context, { ...made, tasks });
  const { code, file: saved, json } = await it.save();
  assert.equal(code, 0, JSON.stringify(json));
  assert.ok(titles(saved.pages, "row").includes("Call Marta"));
  assert.ok(!titles(saved.pages).includes("My other pages"));
  assert.deepEqual(json.data.outside.map(({ title: name }) => name), ["Clients"]);
});

test("a database a relation points to, or one you keep, is named when it isn't in the file", async (context) => {
  const made = space();
  const elsewhere = made.notion.titled({ workspace: true }, "My other pages");
  const [offers] = made.notion.sourcesOf(made.notion.database(elsewhere.id, "Offers", { Name: { title: {} } }));
  made.notion.database(made.data.id, "Deals", { Name: { title: {} }, Offer: { relation: { data_source_id: offers.id } } });
  const it = await setUp(context, made);
  const kept = (title, id, more = {}) => ({ name: title.toLowerCase(), title, app: "notion", id, state: "reference", ...more });
  await writeFile(it.path, JSON.stringify({ ...it.config, databases: [kept("Books", "d".repeat(32)), kept("Areas again", it.areas.id), kept("Old", "e".repeat(32), { state: "ignored" }), kept("Sheet", "a.csv", { app: "file" })] }, null, 2));
  const { json } = await it.save();
  assert.deepEqual(json.data?.outside.map(({ title: name }) => name).sort(), ["Books", "Deals: Offer"], JSON.stringify(json.error));
  assert.deepEqual((await it.save({}, ["--page", it.home.id])).json.data.outside.map(({ title: name }) => name), ["Deals: Offer"]);
});

test("a parent the token can't open ends the way up, and a parent that fails stops the read", async (context) => {
  const it = await setUp(context);
  it.home.hidden = true;
  const { file: saved } = await it.save();
  assert.deepEqual(saved.roots, [{ id: bare(it.data.id), kind: "page", above: "not_shared" }]);
  it.home.hidden = false;
  it.served.change = (call) => call.path === `/pages/${bare(it.home.id)}` ? { status: 500, body: {} } : null;
  const failed = await it.save();
  assert.equal(failed.code, 3);
  assert.equal(failed.file, null);
});

const under = (page) => page.blocks.map(({ type }) => type);

test("every block is in the file, whatever the Markdown says, nested ones with what holds them", async (context) => {
  const made = space();
  const said = ["???", "Yes", "Yes and no"].map((each) => made.notion.block(made.inside.id, paragraph(each)));
  made.notion.block(made.inside.id, { type: "bookmark", url: "https://example.com/atlas", caption: [] });
  made.notion.block(made.inside.id, { type: "table", table_width: 1, children: [{ type: "table_row", cells: [rich("A cell")] }] });
  made.notion.block(made.inside.id, { type: "unsupported", block_type: "form", children: [paragraph("Inside a form")] });
  const it = await setUp(context, made);
  it.served.change = (call, usual) => call.path.startsWith(`/pages/${bare(made.inside.id)}/markdown`) ? { ...usual(), body: { ...usual().body, markdown: "Yes and no" } } : null;
  const { file: saved, code, output } = await it.save();
  assert.equal(code, 0);
  const page = pageOf(saved, made.inside.id);
  assert.deepEqual(under(page), ["paragraph", "paragraph", "paragraph", "paragraph", "bookmark", "table", "table_row", "unsupported", "paragraph"]);
  assert.deepEqual(page.blocks.slice(1, 4).map((block) => block.paragraph.rich_text[0].plain_text), ["???", "Yes", "Yes and no"]);
  const [table, row] = page.blocks.slice(5, 7);
  assert.equal(row.parent.block_id, table.id);
  assert.equal(row.table_row.cells[0][0].plain_text, "A cell");
  assert.deepEqual(saved.not_given.find(({ type }) => type === "form")?.title, "A page in a row");
  assert.deepEqual(under(pageOf(saved, it.home.id)).filter((type) => /^child_/.test(type)), ["child_page", "child_database"], "the place of a page and a database among the blocks");

  assert.equal((await it.compare(output)).json.data.same, true);
  said[0].paragraph.rich_text = rich("!!!");
  const { data } = (await it.compare(output)).json;
  assert.deepEqual(data.changed.map(({ title: name, parts }) => [name, parts]), [["A page in a row", ["text"]]], "a change the Markdown doesn't show");
});

test("a page saved without its Markdown, or with part of it, is named and counted; its blocks make the file complete", async (context) => {
  const it = await setUp(context);
  const whole = await it.save();
  assert.deepEqual([whole.file.text_gaps, whole.json.data.counts.text_gaps], [[], 0]);
  const GAPS = [[() => ({ status: 400, body: {} }), "refused"], [() => ({ status: 500, body: {} }), "notion_error"], [() => ({ hang: true }), "no_answer"], [(usual) => ({ ...usual(), body: { ...usual().body, markdown: "Welcome", truncated: true } }), "truncated"]];
  for (const [answer, why] of GAPS) {
    it.served.change = (call, usual) => call.path.startsWith(`/pages/${bare(it.home.id)}/markdown`) ? answer(usual) : null;
    const { code, json, file: saved, output } = await it.save();
    assert.equal(code, 0, why);
    assert.deepEqual(saved.text_gaps.map((gap) => [gap.title, gap.why]), [["Home", why]]);
    assert.deepEqual([json.data.counts.text_gaps, json.data.text_gaps.length], [1, 1]);
    assert.equal(pageOf(saved, it.home.id).text, why === "truncated" ? "Welcome" : null);
    assert.ok(JSON.stringify(pageOf(saved, it.home.id).blocks).includes("Three, four levels down"));
    it.served.change = null;
    assert.equal((await it.compare(output)).json.data.same, true, "the blocks are compared, not the Markdown one read lacks");
  }
  it.served.change = (call) => call.path.startsWith(`/pages/${bare(it.home.id)}/markdown`) ? { status: 400, body: {} } : null;
  assert.match((await it.save({ json: false })).text, /- "Home": Notion didn't give its text as Markdown/);
});

test("Markdown that fails page after page, or a 429 that never ends on it, stops the read with no file", async (context) => {
  const it = await setUp(context);
  for (const answer of [{ status: 500, body: {} }, { hang: true }, { status: 429, headers: { "retry-after": "9999" }, body: {} }]) {
    it.served.change = (call) => call.path.includes("/markdown") ? answer : null;
    const { code, json, file: saved } = await it.save();
    assert.deepEqual([code, json.error?.code, saved], [3, "NOTION_READ_INCOMPLETE", null], JSON.stringify(answer));
  }
});

test("a meeting's notes and transcript are read from the blocks it names", async (context) => {
  const made = space();
  const parts = made.notion.titled({ workspace: true }, "Parts");
  const transcript = made.notion.block(parts.id, { ...paragraph(""), children: [paragraph("Marta: we start on Monday")] });
  made.notion.block(made.inside.id, { type: "meeting_notes", title: rich("Kick-off"), children_: true });
  const own = made.notion.childrenOf(made.inside.id).at(-1);
  own.meeting_notes = { title: rich("Kick-off"), children: { transcript_block_id: transcript.id } };
  const it = await setUp(context, made);
  const { file: saved } = await it.save();
  assert.ok(JSON.stringify(pageOf(saved, it.inside.id)).includes("we start on Monday"));
});

test("the file is refused in this brain, in another, under a folder of one and through a link into one, before Notion is called", async (context) => {
  const it = await setUp(context);
  const other = join(it.out, "other");
  await mkdir(join(other, "sources"), { recursive: true });
  await writeFile(join(other, "brain.json"), "{}");
  const folders = [it.dir, join(it.dir, "knowledge"), other, join(other, "sources")];
  if (process.platform !== "win32") { await symlink(join(other, "sources"), join(it.out, "link")); folders.push(join(it.out, "link")); }
  for (const folder of folders) {
    const output = join(folder, "notion.json");
    const { code, json } = await it.run(["notion", "save", "--output", output]);
    assert.equal(code, 5, folder);
    assert.equal(json.error.code, "OUTSIDE_ROOT");
    assert.equal(existsSync(output), false);
  }
  if (process.platform !== "win32") {
    await symlink(it.out, join(it.out, "again"));
    assert.equal((await it.save({}, ["--output", join(it.out, "again", "linked.json")])).code, 0, "a link to a folder that is no brain's");
    assert.equal(existsSync(join(it.out, "linked.json")), true);
    it.served.calls.length = 0;
  }
  await writeFile(join(it.out, "there.json"), "mine");
  for (const [output, code] of [[join(it.out, "there.json"), "USAGE"], ["notion.json", "USAGE"], [join(it.out, "none", "notion.json"), "USAGE"]]) assert.equal((await it.run(["notion", "save", "--output", output])).json.error.code, code);
  assert.equal(await readFile(join(it.out, "there.json"), "utf8"), "mine");
  assert.equal(it.served.calls.length, 0);
});

test("--page saves only that page and what is under it, from its link", async (context) => {
  const it = await setUp(context);
  const { code, file: saved, output } = await it.save({}, ["--page", `https://www.notion.so/Work-${bare(it.work.id)}?pvs=4`]);
  assert.equal(code, 0);
  assert.equal(saved.scope, "page");
  assert.deepEqual(titles(saved.pages), ["A page in a row", "Work"]);
  assert.equal((await it.compare(output)).json.data.same, true);
  assert.equal((await it.save({}, ["--page", "my page"])).json.error.code, "USAGE");
  assert.equal((await it.save({}, ["--page", "f".repeat(32)])).json.error.code, "NOTION_READ_INCOMPLETE");
  assert.equal(idIn(it.work.id), bare(it.work.id));
  const peek = `https://www.notion.so/ws/${bare(it.areas.id)}?v=${"a".repeat(32)}&p=${bare(it.work.id)}&pm=s`;
  assert.deepEqual(titles((await it.save({}, ["--page", peek])).file.pages), ["A page in a row", "Work"], "the page a database shows beside it, not the database");
  assert.equal(idIn(`https://www.notion.so/ws/${bare(it.areas.id)}?v=${"a".repeat(32)}`), bare(it.areas.id));
});

test("without the token there is no other path, and a refused token stops the read; it is in no output", async (context) => {
  const it = await setUp(context);
  const store = (value) => ({ available: true, async prompt() { return { problem: "empty", copyLeft: null }; }, async read() { return value; }, async presence() { return value === null ? "missing" : "saved"; }, async remove() { return { removed: false, message: "" }; } });
  const without = await it.save({ env: {}, secureStore: store(null) });
  assert.deepEqual([without.code, without.json.error.code, without.file], [3, "NOTION_TOKEN_NOT_IN_USE", null]);
  let calls = 0;
  it.served.change = () => (calls += 1) > 5 ? { status: 401, body: { code: "unauthorized" } } : null;
  const refused = await it.save();
  assert.deepEqual([refused.code, refused.json.error.code, refused.file], [3, "NOTION_TOKEN_REFUSED", null]);
  assert.ok(![without.text, refused.text].some((text) => text.includes(TOKEN)));
});

async function everyFile(root) {
  const entries = (await readdir(root, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
  return Object.fromEntries(await Promise.all(entries.map(async (entry) => [join(entry.parentPath, entry.name), createHash("sha256").update(await readFile(join(entry.parentPath, entry.name))).digest("hex")])));
}

test("a brain of another version is saved and compared, and no file of it changes, also with a refused token or a taking in that was cut (CC-794)", async (context) => {
  const it = await setUp(context);
  const shipped = JSON.parse(await readFile(join(await testPackageRoot(), ".agents/skills/snapshot.json"), "utf8"));
  await writeFile(join(it.dir, "skills.lock.json"), JSON.stringify({ format: 1, installed_by: "0.1.0", snapshot: { ...shipped, cli: ">=0.1.0 <0.2.0", integrity: computeIntegrity(shipped.skills) } }));
  await mkdir(join(it.dir, "_assistant"), { recursive: true });
  const cut = { version: 1, command: "take", n: 1, exclusions: "none", at: NOW, steps: [{ path: "knowledge/left.md", was: null, after: "Left\n" }], log: [], data: { text: "Taken in" } };
  await writeFile(join(it.dir, "_assistant", "taken-in-unfinished.json"), JSON.stringify(cut));
  assert.equal((await it.run(["query", "--candidates", "x"])).json.error.code, "SKILLS_INCOMPATIBLE");
  const before = await everyFile(it.dir);
  const saved = await it.save();
  assert.equal(saved.code, 0, saved.text);
  assert.equal(saved.json.data.complete, true);
  const compared = await it.compare(saved.output);
  assert.equal(compared.json.data.same, true, compared.text);
  assert.deepEqual(await everyFile(it.dir), before);
  it.served.change = () => ({ status: 401, body: { code: "unauthorized" } });
  assert.equal((await it.save()).json.error.code, "NOTION_TOKEN_REFUSED");
  assert.equal((await it.compare(saved.output)).json.error.code, "NOTION_TOKEN_REFUSED");
  assert.deepEqual(await everyFile(it.dir), before, "a refused token is noted by the next command, not here");
});

const broken = (saved) => [
  { roots: [{}] }, { roots: [] }, { roots: [{ ...saved.roots[0], id: "../users" }] }, { pages: [{ ...saved.pages[0], object: undefined }, ...saved.pages.slice(1)] }, { pages: [{ ...saved.pages[0], blocks: undefined }] },
  { databases: [{ ...saved.databases[0], views_of: [{}] }] }, { sources: [{ ...saved.sources[0], title: 1 }] }, { sources: [{ ...saved.sources[0], default_template: undefined }] }, { unread: [{ what: "other" }], complete: false }, { complete: false }, { text_gaps: undefined },
].map((change) => [JSON.stringify({ ...saved, ...change }), "INPUT_INVALID"]);

test("a file cut short or of another kind is refused, and Notion isn't called", async (context) => {
  const it = await setUp(context);
  const { output } = await it.save();
  it.served.calls.length = 0;
  const whole = await readFile(output, "utf8");
  const wrong = join(it.out, "wrong.json");
  for (const [text, code] of [[whole.slice(0, -200), "INPUT_UNREADABLE"], ["{}", "INPUT_INVALID"], [JSON.stringify({ ...JSON.parse(whole), pages: undefined }), "INPUT_INVALID"], [JSON.stringify({ ...JSON.parse(whole), format: 2 }), "INPUT_INVALID"], ...broken(JSON.parse(whole))]) {
    await writeFile(wrong, text);
    assert.equal((await it.compare(wrong)).json.error.code, code);
  }
  assert.equal(it.served.calls.length, 0);
});

test("what a person reads leads with whether it is complete, in English and Spanish", async (context) => {
  const it = await setUp(context);
  const { text, output } = await it.save({ json: false });
  assert.match(text, /^Complete: every page, row and field of your space that the brain's token opens was read\./);
  assert.match(text, /Not in it: 2 attached files\./);
  assert.match(text, /This isn't a full backup of your Notion\..*export your Notion by hand, with its files, from Notion's settings\.\n$/);
  assert.ok((await it.save()).json.data.left_out.includes("attached_files"));
  assert.match((await it.compare(output, { json: false })).text, /^The same: \d+ parts compared, no difference\.\n$/);
  it.served.change = (call) => call.path === `/pages/${bare(it.inside.id)}` ? { status: 404, body: {} } : null;
  assert.match((await it.save({ json: false })).text, /^NOT COMPLETE: 1 part of your Notion couldn't be read\..*\n- page "A page in a row": not shared/);
  await writeFile(it.path, JSON.stringify({ ...it.config, settings: { ...it.config.settings, language: "es" } }, null, 2));
  const enEspanol = (await it.save({ json: false })).text;
  assert.match(enEspanol, /^NO ESTÁ COMPLETO: no se pudo leer 1 parte de tu Notion\..*\n- página «A page in a row»: no está compartida/);
  assert.match(enEspanol, /No es una copia de seguridad completa de tu Notion\..*exporta también tu Notion a mano, con sus archivos/);
  assert.match((await it.compare(output, { json: false })).text, /^Ninguna diferencia en las \d+ partes comparadas, pero no se pudo comparar todo\./);
});

test("an address of Notion's file store loses its signature, any other address stays", () => {
  const signed = "https://prod-files-secure.s3.us-west-2.amazonaws.com/a/b.pdf?X-Amz-Signature=1&amp;x=2";
  const found = [];
  assert.equal(withoutSignatures(`<file src="${signed}">x</file> https://example.com/?q=1`, (address) => found.push(address)), '<file src="https://prod-files-secure.s3.us-west-2.amazonaws.com/a/b.pdf">x</file> https://example.com/?q=1');
  assert.equal(found.length, 1);
});

test("the same is never said when either read isn't complete, though nothing differs", async (context) => {
  const it = await setUp(context);
  const archivedPeople = (call) => call.path.startsWith(`/data_sources/${bare(it.everyone[0].parent.data_source_id)}/query`) && call.body.archive_status === "archived" ? { status: 400, body: {} } : null;
  const whole = await it.save();
  it.served.change = archivedPeople;
  const now = (await it.compare(whole.output)).json.data;
  const partial = await it.save();
  it.served.change = null;
  const file = (await it.compare(partial.output)).json.data;
  for (const [data, complete] of [[now, { file: true, now: false }], [file, { file: false, now: true }]]) assert.deepEqual([data.same, data.complete, data.missing, data.added, data.changed, data.not_compared], [false, complete, [], [], [], []]);
});

test("what the file couldn't read is not called new", async (context) => {
  const it = await setUp(context);
  it.served.change = (call) => call.path === `/data_sources/${bare(it.second.id)}` ? { status: 403, body: {} } : null;
  const { output } = await it.save();
  it.served.change = null;
  const { data } = (await it.compare(output)).json;
  assert.deepEqual(data.added, []);
  assert.deepEqual(data.not_compared.map(({ title: name, why }) => [name, why]).sort(), [["From the second source", "unread_in_file"], ["Second source", "unread_in_file"]]);
});

test("a row put in the archive and a page moved elsewhere are found", async (context) => {
  const it = await setUp(context);
  const { output } = await it.save();
  it.everyone[4].is_archived = true;
  it.served.change = (call, usual) => {
    const [from, to] = [`/blocks/${bare(it.work.id)}/children`, `/blocks/${bare(it.data.id)}/children`];
    if (call.path === `${from}?page_size=100`) return { status: 200, body: { object: "list", results: it.notion.childrenOf(it.work.id).filter(({ object }) => object === "block"), has_more: false, next_cursor: null } };
    if (!call.path.startsWith(to) || usual().body.has_more) return null;
    const reply = usual();
    return { ...reply, body: { ...reply.body, results: [...reply.body.results, { object: "block", id: it.inside.id, type: "child_page", has_children: true, child_page: { title: "A page in a row" } }] } };
  };
  const { data } = (await it.compare(output)).json;
  assert.deepEqual(data.changed.filter(({ parts }) => !parts.includes("text")).map(({ title: name, parts }) => [name, parts]).sort(), [["A page in a row", ["place"]], ["Person 5", ["archived"]]]);
});

test("the Spanish summary of what differs agrees in number", async (context) => {
  const it = await setUp(context);
  await writeFile(it.path, JSON.stringify({ ...it.config, settings: { ...it.config.settings, language: "es" } }, null, 2));
  const { output } = await it.save();
  it.inside.in_trash = true;
  it.everyone[2].properties.Name.title = rich("Otra");
  const one = (await it.compare(output, { json: false })).text;
  assert.match(one, /^Diferente: 1 parte que ya no está en Notion, 0 nuevas y \d+ cambiadas?\./);
  it.everyone[3].in_trash = true;
  assert.match((await it.compare(output, { json: false })).text, /^Diferente: 2 partes que ya no están en Notion, /);
});

const NOTIONS_OWN = ["expiry_time", "url", "id", "type", "object", "last_edited_time", "created_time", "created_by", "parent", "file", "properties", "results", "has_more", "in_trash", "title", "rich_text", "cells", "caption", "page_id", "why", "request_id", "constructor", "toString"];

test("fields and options named like Notion's own keys are saved, and a change in any of them is found", async (context) => {
  const made = space();
  const table = made.notion.database(made.data.id, "Imported", { Name: { title: {} }, ...Object.fromEntries(NOTIONS_OWN.map((name) => [name, { rich_text: {} }])), Pick: { select: { options: NOTIONS_OWN.map((name) => ({ name })) } } });
  const [source] = made.notion.sourcesOf(table);
  const row = made.notion.row(source.id, { Name: title("One"), ...Object.fromEntries(NOTIONS_OWN.map((name) => [name, { rich_text: rich(`My ${name}`) }])), Pick: { select: { name: "expiry_time" } } });
  const it = await setUp(context, made);
  const { code, file: saved, output } = await it.save();
  assert.equal(code, 0);
  const held = pageOf(saved, row.id).object.properties;
  assert.deepEqual(Object.keys(held), ["Name", ...NOTIONS_OWN, "Pick"]);
  for (const name of NOTIONS_OWN) assert.equal(held[name].rich_text[0].plain_text, `My ${name}`);
  const columns = saved.sources.find(({ id }) => id === bare(source.id)).object.properties;
  assert.deepEqual([Object.keys(columns).length, columns.Pick.select.options.map(({ name }) => name)], [NOTIONS_OWN.length + 2, NOTIONS_OWN]);
  assert.equal((await it.compare(output)).json.data.same, true);

  for (const name of NOTIONS_OWN) row.properties[name].rich_text = rich(`Another ${name}`);
  row.properties.Pick.select = { id: "z", name: "id", color: "default" };
  const values = (await it.compare(output)).json.data.changed;
  assert.deepEqual(values.map(({ title: on, fields }) => [on, fields.map(({ name, change }) => `${name} ${change}`)]), [["One", [...NOTIONS_OWN, "Pick"].map((name) => `${name} changed`)]]);

  it.notion.answer("PATCH", `/data_sources/${source.id}`, { properties: Object.fromEntries(NOTIONS_OWN.map((name) => [name, null])) });
  source.properties.Pick.select.options = source.properties.Pick.select.options.filter(({ name }) => name !== "last_edited_time");
  const gone = (await it.compare(output)).json.data.changed;
  const columnsGone = gone.find(({ title: on }) => on === "Imported");
  assert.deepEqual(gone.find(({ title: on }) => on === "One").fields.map(({ name }) => name), ["Pick"], "a field that went is told once, on its data source");
  assert.deepEqual(columnsGone.fields.map(({ name, change }) => `${name} ${change}`), [...NOTIONS_OWN.map((name) => `${name} missing`), "Pick changed"]);
});

test("only Notion's own files lose their signature: an address you wrote stays as it is, in a field and in a block", async (context) => {
  const made = space();
  const mine = "https://prod-files-secure.s3.us-west-2.amazonaws.com/mine/a.pdf?X-Amz-Signature=typed";
  const link = `https://www.notion.so/Work-${bare(made.work.id)}?v=1#part`;
  const table = made.notion.database(made.data.id, "Links", { Name: { title: {} }, Where: { url: {} } });
  const [source] = made.notion.sourcesOf(table);
  const typed = made.notion.row(source.id, { Name: title("Typed"), Where: { url: "https://example.com/?signature=1" } });
  const linked = made.notion.row(source.id, { Name: title("Linked"), Where: { url: link } });
  made.notion.block(made.inside.id, { type: "callout", rich_text: rich("Look"), icon: file("face.png") });
  const it = await setUp(context, made);
  it.served.change = (call, usual) => {
    const reply = usual();
    for (const row of call.path.startsWith(`/data_sources/${bare(source.id)}/query`) ? reply.body.results : []) if (row.id === typed.id) row.properties.Where.url = mine;
    return reply;
  };
  const { file: saved, output } = await it.save();
  assert.equal(pageOf(saved, typed.id).object.properties.Where.url, mine);
  assert.equal(pageOf(saved, linked.id).object.properties.Where.url, link);
  const icon = pageOf(saved, it.inside.id).blocks.at(-1).callout.icon;
  assert.deepEqual(icon.file, { url: "https://prod-files-secure.s3.us-west-2.amazonaws.com/space/face.png" });
  assert.ok(saved.files.some(({ name }) => name === "face.png"));
  assert.equal((await it.compare(output)).json.data.same, true);
  linked.properties.Where.url = link.replace("v=1", "v=2");
  assert.deepEqual((await it.compare(output)).json.data.changed.map(({ title: on, fields }) => [on, fields]), [["Linked", [{ name: "Where", change: "changed" }]]], "another view of the same page");
});

test("a description, of a database, a data source or an option, is compared", async (context) => {
  const it = await setUp(context);
  const { output } = await it.save();
  it.areas.description = rich("What I look after");
  it.areaSource.description = rich("Mine");
  it.areaSource.properties.Status.select.options[0].description = "In use";
  assert.deepEqual((await it.compare(output)).json.data.changed.map(({ kind, title: on, parts, fields }) => [kind, on, parts, fields.map(({ name }) => name)]), [["database", "Areas", ["description"], []], ["data_source", "Areas", ["description"], ["Status"]]]);
});

test("a database that lists no data source is a linked view when Notion says whose rows it shows, and unread when it doesn't", async (context) => {
  const made = space();
  const elsewhere = made.notion.titled({ workspace: true }, "My other pages");
  const clients = made.notion.database(elsewhere.id, "Clients", { Name: { title: {} } });
  const [clientSource] = made.notion.sourcesOf(clients);
  const outside = made.notion.database(made.home.id, "Untitled", {}, [clientSource.id]);
  const it = await setUp(context, made);
  const { code, file: saved, json, output } = await it.save();
  assert.equal(code, 0, JSON.stringify(json.data?.unread));
  assert.deepEqual([json.data.counts.databases, json.data.counts.linked_views], [2, 2]);
  assert.deepEqual(saved.databases.find(({ id }) => id === bare(it.view.id)).views_of, [{ source: bare(it.areaSource.id), title: "Areas", database: bare(it.areas.id) }]);
  assert.deepEqual(json.data.outside.map(({ title: name }) => name), ["Clients"], "a view of a database that isn't in the file is named");
  assert.equal((await it.compare(output)).json.data.same, true);
  assert.match((await it.save({ json: false })).text, /Not in it: 2 linked views, which only show the rows of another database\./);

  const viewOf = (own) => it.notion.answer("GET", `/views?database_id=${own.id}`).body.results[0].id;
  const UNSURE = [
    ["no list of its views", (call) => call.path.startsWith(`/views?database_id=${bare(outside.id)}`) ? { status: 400, body: {} } : null],
    ["a list with nothing in it", (call) => call.path.startsWith(`/views?database_id=${bare(outside.id)}`) ? { status: 200, body: { object: "list", results: [], has_more: false, next_cursor: null } } : null],
    ["a view that can't be opened", (call) => call.path === `/views/${bare(viewOf(outside))}` ? { status: 404, body: {} } : null],
    ["one view told and another not", (call) => call.path.startsWith(`/views?database_id=${bare(outside.id)}`) ? { status: 200, body: { object: "list", results: [{ object: "view", id: viewOf(it.view) }, { object: "view", id: "f".repeat(32) }], has_more: false, next_cursor: null } } : null],
    ["a list of its views that is cut", (call) => call.path.startsWith(`/views?database_id=${bare(outside.id)}`) ? { status: 200, body: { object: "list", results: [{ object: "view", id: viewOf(it.view) }], has_more: true, next_cursor: null } } : null],
    ["a dashboard alone", (call, usual) => call.path === `/views/${bare(viewOf(outside))}` ? { status: 200, body: { ...usual().body, type: "dashboard", data_source_id: null } } : null],
  ];
  for (const [name, change] of UNSURE) {
    it.served.change = change;
    const unsure = await it.save();
    assert.equal(unsure.code, 1, name);
    assert.deepEqual(unsure.file.unread.map((each) => [each.what, each.id, each.why]), [["database", bare(outside.id), "no_source"]], name);
  }
  it.served.change = (call) => call.path === `/data_sources/${bare(clientSource.id)}` ? { status: 404, body: {} } : null;
  assert.deepEqual((await it.save()).file.unread.map((each) => [each.what, each.why]), [["data_source", "not_shared"]], "whose rows they are can't be told");
});

test("a database with rows of its own that lists no data source is found through its view, and its rows are saved", async (context) => {
  const it = await setUp(context);
  it.served.change = (call, usual) => call.path === `/databases/${bare(it.areas.id)}` ? { ...usual(), body: { ...usual().body, data_sources: [] } } : null;
  const { file: saved, code } = await it.save();
  assert.equal(code, 0, JSON.stringify(saved?.unread));
  assert.ok(["Work", "Health", "Garden", "From the second source"].every((name) => titles(saved.pages, "row").includes(name)));
  assert.deepEqual(saved.databases.find(({ id }) => id === bare(it.areas.id)).views_of, []);
  const alone = await it.save({}, ["--page", it.areas.id]);
  assert.equal(alone.code, 0, JSON.stringify(alone.file?.unread));
  assert.deepEqual(titles(alone.file.pages, "row"), ["From the second source", "Garden", "Health", "Work"]);
  assert.equal((await it.compare(alone.output)).json.data.same, true);
});

test("a copy of a synced block that gives nothing is read from its original, whatever Notion says of it, and named with its page when the original gives nothing either", async (context) => {
  const made = space();
  const original = made.notion.block(made.home.id, { type: "synced_block", synced_from: null, children: [paragraph("The menu", [paragraph("Inside the menu")])] });
  const copy = made.notion.block(made.inside.id, { type: "synced_block", synced_from: { type: "block_id", block_id: original.id } });
  const it = await setUp(context, made);
  const gone = { status: 404, body: { code: "object_not_found" } };
  const empty = { status: 200, body: { object: "list", results: [], has_more: false, next_cursor: null } };
  const at = (block) => `/blocks/${bare(block.id)}/children`;
  const answers = (says, ofCopy, ofOriginal = null, theOriginal = null, from = original.id) => (call, usual) => {
    if (call.path.startsWith(at(copy))) return ofCopy;
    if (call.path.startsWith(at(original))) return ofOriginal;
    if (call.path === `/blocks/${bare(original.id)}`) return theOriginal;
    if (!call.path.startsWith(`/blocks/${bare(made.inside.id)}/children`)) return null;
    const reply = usual();
    for (const block of reply.body.results) if (block.id === copy.id) { block.has_children = says; block.synced_block = { synced_from: { type: "block_id", block_id: from } }; }
    return reply;
  };
  const WAYS = [[true, gone], [false, gone], [true, empty], [false, empty]];
  for (const [says, ofCopy] of WAYS) {
    const way = `has_children ${says}, ${ofCopy.status}`;
    it.served.change = answers(says, ofCopy);
    const { code, file: saved, output } = await it.save();
    assert.equal(code, 0, `${way}: ${JSON.stringify(saved?.unread)}`);
    assert.match(JSON.stringify(pageOf(saved, made.inside.id).blocks), /The menu.*Inside the menu/, way);
    assert.equal((await it.compare(output)).json.data.same, true, way);

    const named = async (change, why) => {
      it.served.change = change;
      const lost = await it.save();
      assert.equal(lost.code, 1, way);
      assert.deepEqual(lost.file.unread.filter(({ id }) => id === bare(copy.id)).map((each) => [each.what, each.title, each.inside, each.why]), [["blocks", "A page in a row", bare(made.inside.id), why]], way);
    };
    await named(answers(says, ofCopy, gone), "original_not_shared");
    await named(answers(says, ofCopy, empty, gone), "original_not_shared");
    await named(answers(says, ofCopy, empty), "notion_error");
    await named(answers(says, ofCopy, null, null, ""), "original_not_shared");
  }
  it.served.change = answers(false, gone, gone);
  assert.match((await it.save({ json: false })).text, /- part of the page "A page in a row": it holds a synced block whose original the brain's token can't open; share/);
  for (const child of made.notion.childrenOf(original.id)) child.in_trash = true;
  it.served.change = answers(false, empty);
  assert.equal((await it.save()).code, 0, "an original with nothing in it");
});

test("a copy of a synced block whose list stops partway keeps what came and is named, though its original can be read", async (context) => {
  const made = space();
  const original = made.notion.block(made.home.id, { type: "synced_block", synced_from: null, children: [paragraph("First of the menu"), paragraph("Last of the menu")] });
  const copy = made.notion.block(made.inside.id, { type: "synced_block", synced_from: { type: "block_id", block_id: original.id } });
  const it = await setUp(context, made);
  const [first] = made.notion.childrenOf(original.id);
  for (const [status, why] of [[500, "notion_error"], [400, "refused"], [404, "original_not_shared"]]) {
    it.served.change = (call) => {
      if (!call.path.startsWith(`/blocks/${bare(copy.id)}/children`)) return null;
      return call.path.includes("start_cursor") ? { status, body: { code: "stopped" } } : { status: 200, body: { object: "list", results: [first], has_more: true, next_cursor: "second" } };
    };
    const { code, file: saved } = await it.save();
    assert.equal(code, 1, `${status}`);
    assert.equal(saved.complete, false, `${status}`);
    assert.deepEqual(saved.unread.map((each) => [each.what, each.id, each.title, each.inside, each.why]), [["blocks", bare(copy.id), "A page in a row", bare(made.inside.id), why]], `${status}`);
    const kept = JSON.stringify(pageOf(saved, made.inside.id).blocks);
    assert.match(kept, /First of the menu/, `${status}`);
    assert.doesNotMatch(kept, /Last of the menu/, `${status}`);
  }
});

test("which template is a data source's default is saved and compared, and a list that doesn't say isn't whole", async (context) => {
  const it = await setUp(context);
  const none = await it.save();
  assert.equal(none.file.sources.find(({ title: name }) => name === "Areas").default_template, null);
  it.areaSource.default_template = it.template.id;
  assert.deepEqual((await it.compare(none.output)).json.data.changed.map(({ title: name, parts }) => [name, parts]), [["Areas", ["default_template"]]]);
  const { file: saved, output } = await it.save();
  assert.equal(saved.sources.find(({ title: name }) => name === "Areas").default_template, bare(it.template.id));
  assert.equal((await it.compare(output)).json.data.same, true);
  it.served.change = (call, usual) => {
    if (!call.path.includes("/templates")) return null;
    const reply = usual();
    for (const each of reply.body.templates) delete each.is_default;
    return reply;
  };
  assert.deepEqual((await it.save()).file.unread.map(({ what, why }) => [what, why]), [["templates", "notion_error"]]);
});

test("a block that says it holds more, and gives nothing, is named", async (context) => {
  const it = await setUp(context);
  const [, list] = it.notion.childrenOf(it.home.id);
  it.served.change = (call) => call.path.startsWith(`/blocks/${bare(list.id)}/children`) ? { status: 200, body: { object: "list", results: [], has_more: false, next_cursor: null } } : null;
  const { code, file: saved } = await it.save();
  assert.equal(code, 1);
  assert.deepEqual(saved.unread.map(({ what, id, why }) => [what, id, why]), [["blocks", bare(list.id), "notion_error"]]);
});
