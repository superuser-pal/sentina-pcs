import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { runCli } from "../src/cli.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { blocksLeftOut, idIn, withoutSignatures } from "../src/lib/space-read.ts";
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
  assert.deepEqual(json.data.counts, { databases: 2, data_sources: 3, rows: 34, pages: 3, templates: 1, files: 2, not_given: 1 });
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

test("Markdown that leaves something out, or doesn't come, loses nothing: its blocks are kept whole", async (context) => {
  const made = space();
  made.notion.block(made.inside.id, { type: "bookmark", url: "https://example.com/atlas", caption: [] });
  const it = await setUp(context, made);
  const { file: saved, code } = await it.save();
  assert.equal(code, 0);
  assert.deepEqual(pageOf(saved, it.inside.id).apart.map(({ type }) => type), ["bookmark"]);

  it.served.change = (call) => call.path.startsWith(`/pages/${bare(it.inside.id)}/markdown`) ? { status: 400, body: {} } : null;
  const without = await it.save();
  assert.equal(without.code, 0);
  const page = pageOf(without.file, it.inside.id);
  assert.equal(page.text, null);
  assert.deepEqual(page.apart.map(({ type }) => type), ["paragraph", "bookmark"]);
  it.served.change = (call, usual) => call.path.startsWith(`/pages/${bare(it.home.id)}/markdown`) ? { ...usual(), body: { ...usual().body, markdown: "Welcome", truncated: true } } : null;
  const cut = await it.save();
  assert.ok(JSON.stringify(pageOf(cut.file, it.home.id).apart).includes("Three, four levels down"));
});

test("blocks are looked for in the Markdown in their order, so a repeated text that is missing once is kept", () => {
  const said = (text) => ({ type: "paragraph", paragraph: { rich_text: rich(text) } });
  assert.deepEqual(blocksLeftOut("Call *Marta*\nSend it", [said("Call Marta"), said("Send it")]), []);
  assert.equal(blocksLeftOut("Call Marta", [said("Call Marta"), said("Call Marta")]).length, 1);
  assert.equal(blocksLeftOut("x", [{ type: "breadcrumb", breadcrumb: {} }]).length, 1);
  assert.equal(blocksLeftOut("x", [{ type: "divider", divider: {} }]).length, 0);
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

test("a file cut short or of another kind is refused, and Notion isn't called", async (context) => {
  const it = await setUp(context);
  const { output } = await it.save();
  it.served.calls.length = 0;
  const whole = await readFile(output, "utf8");
  const wrong = join(it.out, "wrong.json");
  for (const [text, code] of [[whole.slice(0, -200), "INPUT_UNREADABLE"], ["{}", "INPUT_INVALID"], [JSON.stringify({ ...JSON.parse(whole), pages: undefined }), "INPUT_INVALID"], [JSON.stringify({ ...JSON.parse(whole), format: 2 }), "INPUT_INVALID"]]) {
    await writeFile(wrong, text);
    assert.equal((await it.compare(wrong)).json.error.code, code);
  }
  assert.equal(it.served.calls.length, 0);
});

test("what a person reads leads with whether it is complete, in English and Spanish", async (context) => {
  const it = await setUp(context);
  const { text, output } = await it.save({ json: false });
  assert.match(text, /^Complete: everything Notion gives a program was read\./);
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
