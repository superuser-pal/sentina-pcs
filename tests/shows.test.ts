import assert from "node:assert/strict";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { Socket } from "node:net";
import { join, posix } from "node:path";
import { test, type TestContext } from "node:test";

import { openBrain } from "../src/lib/brain.ts";
import { MODULES } from "../src/lib/modules.ts";
import { parseFrontmatter, serializeFrontmatter } from "../src/lib/frontmatter.ts";
import { PUBLISHED_TYPES, render } from "../src/lib/sync.ts";
import { Workspace } from "../src/lib/workspace.ts";
import { AREA, PROJECT, put } from "./answers-world.ts";
import { excludableDecision } from "./exclusion-fixture.ts";
import { brain as cli, fixtureCopy } from "./helpers.ts";

const REPO = join(import.meta.dirname, "..");
const NOW = "2026-12-10T09:00:00Z";
const SECRET = /lantern/i;
const RATE = "dec-cccc0001";
const RATE_PATH = "knowledge/decisions/lantern-rate.md";
const dates = { created: "2026-12-04", updated: "2026-12-04" };
const reviewed = { lifecycle: "reviewed", ...dates };
const page = (n: number) => `c9000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const toRate = (from: string) => `[The lantern rate](${posix.relative(posix.dirname(from), RATE_PATH)})`;

async function edit(dir: string, path: string, change: (attributes: Record<string, any>) => void, body: (text: string) => string = (text) => text): Promise<void> {
  const document = parseFrontmatter(await readFile(join(dir, path), "utf8"));
  change(document.attributes);
  document.body = body(document.body);
  await writeFile(join(dir, path), serializeFrontmatter(document));
}
const opened = async (dir: string) => Workspace.open(await openBrain({ brainFlag: dir, env: {} }));

async function config(dir: string, change: (config: any) => void): Promise<void> {
  const value = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  change(value);
  await writeFile(join(dir, "brain.json"), JSON.stringify(value, null, 2));
}

async function world(context: TestContext): Promise<string> {
  const dir = await fixtureCopy(context);
  const keys = ["domains", "areas", "goals", "key_results", "projects", "meetings", "people", "orgs", "documents", "inbox", "factories"];
  await config(dir, (value) => {
    value.notion.databases = Object.fromEntries(keys.map((key, index) => [key, `a1000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`]));
    value.modules = Object.fromEntries(MODULES.map((name) => [name, true]));
  });
  await put(dir, RATE_PATH, { id: RATE, type: "decision", title: "The lantern rate", summary: "The lantern rate is 90k.", assessment: "accepted", date: "2026-12-04", ...reviewed }, "Decided.\n");
  return dir;
}

let pages = 100;
async function publish(dir: string): Promise<void> {
  for (let round = 0; round < 3; round += 1) {
    const workspace = await opened(dir);
    for (const item of render(workspace, new Date(NOW)).items) {
      const note = workspace.get(item.id)!;
      await edit(dir, note.path, (a) => { a.notion ??= item.page_id ?? page(pages += 1); a.notion_published = { ...a.notion_published, ...item.published }; });
    }
  }
}

async function run(dir: string, id: string) { return cli(["sync", "shows", id, "--brain", dir, "--now", NOW, "--json"], join(dir, "..")); }
async function shows(dir: string, id = RATE): Promise<any> {
  const result = await run(dir, id);
  assert.equal(result.code, 0, result.stdout + result.stderr);
  return result.json.data;
}
const states = (data: any): Record<string, string> => Object.fromEntries(data.pages.map((one: any) => [one.id, one.state]));
const mark = (dir: string, path = RATE_PATH) => edit(dir, path, (a) => { a.reach = "local"; });

const REFERENCE = "ref-dddd0001";
const REFERENCE_PATH = "knowledge/references/launch-notes.md";
const reference = (dir: string, more: Record<string, unknown> = {}, body = `It is why we chose ${toRate(REFERENCE_PATH)}.\n`) =>
  put(dir, REFERENCE_PATH, { id: REFERENCE, type: "reference", title: "Launch notes", summary: "How we launch.", origin: "learned", ...reviewed, ...more }, body);

const HOLDERS: Record<string, { id: string; path: string; more?: Record<string, unknown>; textless?: true }> = {
  domain: { id: "dom-eeee0001", path: "domains/work.md" },
  area: { id: "area-eeee0002", path: "areas/shop.md" },
  goal: { id: "goal-eeee0003", path: "goals/grow.md", more: { status: "active" } },
  project: { id: "prj-eeee0004", path: "projects/stall/project.md" },
  person: { id: "per-eeee0005", path: "knowledge/people/ana.md" },
  org: { id: "org-eeee0006", path: "knowledge/orgs/shop.md" },
  reference: { id: "ref-eeee0007", path: "knowledge/references/stall.md", more: { origin: "learned" } },
  source: { id: "src-eeee0008", path: "sources/text/stall.md", more: { source_key: "text:stall", kind: "note", captured: NOW, content_hash: "d".repeat(64) } },
  meeting: { id: "mtg-eeee0009", path: "knowledge/meetings/stall.md", more: { date: "2026-12-04", notion: page(9) }, textless: true },
};

test("every type sync render publishes is found when it names the note, and a new one fails here until it is listed", async (context) => {
  assert.deepEqual(Object.keys(HOLDERS).sort(), [...PUBLISHED_TYPES].sort());
  const dir = await world(context);
  for (const [type, { id, path, more }] of Object.entries(HOLDERS)) await put(dir, path, { id, type, title: `Stall ${type} on ${RATE}`, summary: `Rests on ${RATE}.`, ...reviewed, ...more }, `Rests on ${toRate(path)}.\n`);
  const sent = render(await opened(dir), new Date(NOW)).items;
  await publish(dir);
  const found = await shows(dir);
  for (const [type, { id, textless }] of Object.entries(HOLDERS)) {
    assert.equal(states(found)[id], textless ? undefined : "shows", type);
    const item = sent.find((one) => one.id === id)!;
    assert.equal(JSON.stringify([item.properties, item.body, item.sections]).includes(RATE), textless !== true, `${type}: what is sent names the note`);
  }
  assert.doesNotMatch(JSON.stringify(found), SECRET, "a title that names it reads \"a note\"");
  assert.equal(found.pages.find((one: any) => one.id === HOLDERS.area!.id).title, "Stall area on a note");
  assert.equal(found.pages.length, Object.values(HOLDERS).filter((one) => one.textless !== true).length, "and no other page");
});

const viewOf = (kind: string, more: Record<string, unknown>) => ({ type: "view", title: `The ${kind}`, view_kind: kind, generated_from: [], generated_at: NOW, ...dates, ...more });
const VIEWS: Record<string, { on: string; path: string; more: Record<string, unknown> }> = {
  brief: { on: "prj-ffff0001", path: "projects/one/brief.md", more: { id: "vw-ffff0001", project: "prj-ffff0001" } },
  decision_log: { on: "prj-ffff0002", path: "projects/two/decision-log.md", more: { id: "vw-ffff0002", project: "prj-ffff0002" } },
  area_brief: { on: "area-ffff0003", path: "areas/briefs/three.md", more: { id: "vw-ffff0003", area: "area-ffff0003" } },
  area_read: { on: "area-ffff0004", path: "areas/briefs/four.read.md", more: { id: "vw-ffff0004", area: "area-ffff0004", as_of: NOW, by: "session", inputs: "e".repeat(64), read_from: [] } },
  report: { on: "vw-ffff0005", path: "reports/2026-12-05-where-we-are.md", more: { id: "vw-ffff0005", question: "Where are we?" } },
  weekly_review: { on: "vw-ffff0006", path: "reports/2026-12-07-weekly-review.md", more: { id: "vw-ffff0006", week: "2026-W50", window: { from: "2026-11-30T08:00:00Z", to: "2026-12-07T08:00:00Z" }, coverage: "complete", omitted: { clusters: 0, correction_targets: 0 }, counts: { actions: 0, doubtful: 0, cleaned: 0, targets: 0, queued: 0 } } },
  key_context: { on: "vw-ffff0007", path: "reports/what-your-brain-knows.md", more: { id: "vw-ffff0007" } },
};

test("every kind of view is found on the page that shows it, and a new one fails here until it is listed", async (context) => {
  const schema = JSON.parse(await readFile(join(REPO, "spec/schemas/note.schema.json"), "utf8"));
  const kinds = JSON.stringify(schema).match(/"view_kind":\{"enum":(\[[^\]]*"brief"[^\]]*"report"[^\]]*\])/)![1]!;
  assert.deepEqual(Object.keys(VIEWS).sort(), JSON.parse(kinds).sort());
  const dir = await world(context);
  for (const [id, path] of [["prj-ffff0001", "projects/one/project.md"], ["prj-ffff0002", "projects/two/project.md"], ["area-ffff0003", "areas/three.md"], ["area-ffff0004", "areas/four.md"]] as const) await put(dir, path, { id, type: path.startsWith("areas") ? "area" : "project", title: path, summary: "x", ...reviewed }, "x\n");
  await put(dir, "areas/briefs/four.md", viewOf("area_brief", { id: "vw-ffff0008", area: "area-ffff0004" }), "<!-- @generated:start -->\nNothing.\n<!-- @generated:end -->\n");
  for (const [kind, { path, more }] of Object.entries(VIEWS)) await put(dir, path, viewOf(kind, more), `<!-- @generated:start -->\n## Now\n- Rests on ${toRate(path)}.\n<!-- @generated:end -->\n`);
  await publish(dir);
  const found = await shows(dir);
  for (const [kind, { on }] of Object.entries(VIEWS)) assert.equal(states(found)[on], "shows", kind);
  assert.equal(found.pages.length, Object.keys(VIEWS).length, "and no other page");
  assert.doesNotMatch(JSON.stringify(found), SECRET);
});

test("a Document under knowledge/ that links to the note is found beside the project's page, before the mark and until the next publish after it", async (context) => {
  const dir = await world(context);
  await reference(dir);
  await edit(dir, "projects/acme-website/decision-log.md", () => {}, (body) => body.replace("<!-- @generated:start -->", `<!-- @generated:start -->\n- ${toRate("projects/acme-website/decision-log.md")}`));
  await publish(dir);
  const before = await shows(dir);
  assert.deepEqual(before.own, []);
  assert.deepEqual(before.pages.map(({ id, title, state, local }: any) => [id, title, state, local]), [[REFERENCE, "Launch notes", "shows", false], [PROJECT, "Acme website", "shows", false]]);

  await mark(dir);
  assert.deepEqual(states(await shows(dir)), { [REFERENCE]: "may_show", [PROJECT]: "may_show" }, "marked, and not published yet");
  await publish(dir);
  assert.deepEqual((await shows(dir)).pages, [], "published without it");
});

test("a page whose text changed since it was sent may still show the note, by its text, by a link or by the Area", async (context) => {
  const dir = await world(context);
  await reference(dir);
  await edit(dir, RATE_PATH, (a) => { a.projects = [PROJECT]; });
  await publish(dir);
  assert.deepEqual(states(await shows(dir)), { [REFERENCE]: "shows" });
  await reference(dir, { notion: page(50), notion_published: { "@content": "sha256:old" } }, "Nothing here now.\n");
  for (const path of ["projects/acme-website/project.md", "areas/clients.md", "knowledge/orgs/acme.md"]) await edit(dir, path, (a) => { delete a.notion_published; });
  const after = await shows(dir);
  assert.deepEqual(states(after), { [AREA]: "may_show", [PROJECT]: "may_show" }, "the project it is in, and that project's Area");
  assert.equal(after.not_compared.unpublished, 2, "the reference and the org hold an older text, and nothing links them to the note");
});

test("a Document whose body is written in Notion can't be told, unless its title names the note", async (context) => {
  const dir = await world(context);
  for (const origin of ["promoted", "session"]) {
    await reference(dir, { origin, notion: page(51) });
    await publish(dir);
    assert.deepEqual(states(await shows(dir)), { [REFERENCE]: "cant_tell" }, origin);
    await reference(dir, { origin, notion: page(51) }, "Nothing here.\n");
    await publish(dir);
    const silent = await shows(dir);
    assert.deepEqual([silent.pages, silent.not_compared.written_in_notion], [[], 1], origin);
    await reference(dir, { origin, notion: page(51), title: `Why ${RATE}` });
    await publish(dir);
    assert.deepEqual(states(await shows(dir)), { [REFERENCE]: "shows" }, origin);
  }
});

test("a draft Document that already has a page is found, its own or another's, whatever its origin", async (context) => {
  const dir = await world(context);
  for (const origin of ["promoted", "session"]) {
    const draft = { origin, lifecycle: "draft", notion: page(52) };
    await reference(dir, draft);
    assert.deepEqual(states(await shows(dir)), { [REFERENCE]: "cant_tell" }, `${origin}, not published since`);
    await publish(dir);
    assert.deepEqual(states(await shows(dir)), { [REFERENCE]: "cant_tell" }, origin);
    await reference(dir, draft, "Nothing here.\n");
    await publish(dir);
    const silent = await shows(dir);
    assert.deepEqual([silent.pages, silent.not_compared.written_in_notion], [[], 1], `${origin}, that doesn't name it`);
    await reference(dir, { ...draft, title: `Why ${RATE}` });
    await publish(dir);
    assert.deepEqual(states(await shows(dir)), { [REFERENCE]: "shows" }, `${origin}, by its title`);
  }
  await reference(dir, { origin: "promoted", promoted_from: RATE, lifecycle: "draft", notion: page(52) });
  await publish(dir);
  assert.deepEqual((await shows(dir)).own, [{ id: REFERENCE, type: "reference", page_id: page(52) }], "made from the note");
  await reference(dir, { origin: "session", lifecycle: "draft" });
  assert.deepEqual((await shows(dir)).pages, [], "a draft never published has no page");
});

test("a page of a part that is off, and a page of another local note, may still show it", async (context) => {
  const dir = await world(context);
  await reference(dir);
  await put(dir, "knowledge/people/nadia-lantern.md", { id: "per-cccc0002", type: "person", title: "Nadia Lantern", summary: `Asked for ${RATE}.`, ...reviewed }, "x\n");
  await publish(dir);
  await config(dir, (value) => { value.modules.documents = false; });
  await mark(dir, "knowledge/people/nadia-lantern.md");
  const found = await shows(dir);
  assert.deepEqual(states(found), { "per-cccc0002": "may_show", [REFERENCE]: "may_show" });
  assert.deepEqual(found.pages.filter((one: any) => one.local).map((one: any) => [one.id, one.title]), [["per-cccc0002", null]]);
  assert.doesNotMatch(JSON.stringify(found), SECRET, "no name of a local note is printed");
});

test("its own pages are the note's, those of the same text, and a question's task", async (context) => {
  const dir = await world(context);
  await put(dir, "sources/text/lantern-call.md", { id: "src-cccc0003", type: "source", title: "Lantern transcript", source_key: "text:lantern", kind: "minutes", captured: NOW, content_hash: "c".repeat(64), notion: page(60) }, "Talk.\n");
  await put(dir, "knowledge/meetings/lantern-call.md", { id: "mtg-cccc0004", type: "meeting", title: "Lantern call", summary: "x", date: "2026-12-04", source: "src-cccc0003", notion: page(61), ...reviewed }, "Talk.\n");
  await put(dir, "knowledge/questions/lantern-when.md", { id: "que-cccc0005", type: "question", title: "When is the lantern lit?", summary: "x", kind: "question", notion: page(62), task: page(63), ...reviewed }, "x\n");
  await edit(dir, RATE_PATH, (a) => { a.notion = page(64); });
  await publish(dir);
  assert.deepEqual((await shows(dir, "mtg-cccc0004")).own, [{ id: "mtg-cccc0004", type: "meeting", page_id: page(61) }, { id: "src-cccc0003", type: "source", page_id: page(60) }]);
  assert.deepEqual((await shows(dir, "que-cccc0005")).own, [{ id: "que-cccc0005", type: "task", page_id: page(63) }]);
  assert.deepEqual((await shows(dir)).own, [], "a decision's old page is archived");
});

test("a project is named by its folder, never by another project's project.md, and a relation to it isn't a page that shows it", async (context) => {
  const dir = await world(context);
  await put(dir, "projects/stall/project.md", { id: "prj-eeee0004", type: "project", title: "Stall", summary: "x", ...reviewed }, "x\n");
  await reference(dir, { projects: ["prj-eeee0004"] }, "See [Acme](../../projects/acme-website/project.md).\n");
  await put(dir, "knowledge/references/stall.md", { id: "ref-dddd0002", type: "reference", title: "Stall plan", summary: "x", origin: "learned", ...reviewed }, "See [Stall](../../projects/stall/project.md).\n");
  await publish(dir);
  const found = await shows(dir, "prj-eeee0004");
  assert.deepEqual(states(found), { "ref-dddd0002": "shows" });
  assert.deepEqual(found.own.map((one: any) => one.id), ["prj-eeee0004"]);
});

test("a Factory's overview, whose text the brain doesn't keep, is counted as not compared", async (context) => {
  const dir = await world(context);
  await config(dir, (value) => { value.factories = [{ id: "fac-aaaa0001", name: "Workshop", path: "/tmp/workshop", notion: page(70), overview: { as_of: NOW, by: "session", folder: "x", tasks: "x" } }]; });
  const found = await shows(dir);
  assert.equal(found.not_compared.factories, 1);
});

async function tree(dir: string): Promise<Array<[string, string]>> {
  const files = (await readdir(dir, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name)).sort();
  return Promise.all(files.map(async (file) => [file, await readFile(file, "utf8")] as [string, string]));
}

test("an excluded Document that links to it is given by the title its page has, never its own", async (context) => {
  const dir = await world(context);
  const { note, exclude } = await excludableDecision(dir, "mtg-8c4n2p7w", PROJECT, false, "reference");
  await edit(dir, note.path, (a) => { a.lifecycle = "reviewed"; a.summary = `Rests on ${RATE}.`; });
  await publish(dir);
  assert.equal((await shows(dir)).pages.find((one: any) => one.id === note.id).title, "Pricing call");
  await exclude();
  const found = await shows(dir);
  assert.doesNotMatch(JSON.stringify(found), /Pricing call/);
  assert.match(found.pages.find((one: any) => one.id === note.id).title, /title withheld/);
  assert.equal(states(found)[note.id], "may_show");
});

test("it writes nothing and opens no connection, with a token saved or not, and refuses an id that isn't there", async (context) => {
  const dir = await world(context);
  await reference(dir);
  await publish(dir);
  const reached: string[] = [];
  const { connect } = Socket.prototype;
  const { fetch } = globalThis;
  const before = await tree(dir);
  Socket.prototype.connect = function refuse() { reached.push("socket"); throw new Error("no network in this test"); } as typeof connect;
  globalThis.fetch = (() => { reached.push("fetch"); throw new Error("no network in this test"); }) as typeof fetch;
  try {
    assert.deepEqual(states(await shows(dir)), { [REFERENCE]: "shows" });
    const human = await cli(["sync", "shows", RATE, "--brain", dir, "--now", NOW], join(dir, ".."));
    assert.equal(human.stdout, "Launch notes: shows it\n");
    const unknown = await run(dir, "dec-00000000");
    assert.deepEqual([unknown.code, unknown.json.error.code], [4, "UNKNOWN_ID"]);
    assert.equal((await cli(["sync", "shows", "--brain", dir, "--json"], join(dir, ".."))).json.error.code, "USAGE");
  } finally {
    Socket.prototype.connect = connect;
    globalThis.fetch = fetch;
  }
  assert.deepEqual(reached, []);
  assert.deepEqual(await tree(dir), before);
});

test("a brain that isn't in Notion has no page to name", async (context) => {
  const dir = await world(context);
  await config(dir, (value) => { delete value.notion; });
  await reference(dir);
  for (const { path } of (await opened(dir)).notes) await edit(dir, path, (a) => { delete a.notion; delete a.task; });
  assert.deepEqual(await shows(dir), { note: RATE, own: [], pages: [], not_compared: { unpublished: 0, written_in_notion: 0, factories: 0 } });
});
