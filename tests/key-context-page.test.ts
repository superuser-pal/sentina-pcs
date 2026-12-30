import assert from "node:assert/strict";
import { appendFile, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { textHash } from "../src/lib/wording.ts";
import { NOTION_TEXT } from "../src/text/words.ts";
import { excludableDecision, mark, SECRET } from "./exclusion-fixture.ts";
import { approveNote, brain as cli, initCopy } from "./helpers.ts";
import { brain, pull } from "./pull-fixture.ts";

const NOW = "2027-01-10T09:00:00Z";
const PAGE = "reports/what-your-brain-knows.md";
const MAP = "agent:claude-code/2027-01-10-setup-seeding";
const page = (n: number): string => `b2000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const url = (n: number): string => `https://www.notion.so/${page(n).replaceAll("-", "")}`;
type Json = any;

async function newBrain(context: TestContext, language: "en" | "es" = "en"): Promise<string> {
  const home = await realpath(await mkdtemp(join(tmpdir(), "key-context-page-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const dir = join(home, "brain");
  assert.equal((await initCopy(dir, { now: NOW })).code, 0);
  await configure(dir, (config) => {
    config.owner.person = "per-4k7m2q9x";
    for (const [index, key] of ["areas", "projects", "meetings", "people", "inbox", "orgs", "documents"].entries()) config.notion.databases[key] = page(900 + index);
    if (language === "es") { config.settings = { ...config.settings, language }; config.notion.language = language; }
  });
  await appendFile(join(dir, "AGENTS.md"), "\nDrop folder: /tmp/drop\nLanguage: English\n");
  return dir;
}

async function configure(dir: string, change: (config: Json) => void): Promise<void> {
  const path = join(dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  change(config);
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
}

const inFile = async (dir: string, value: unknown): Promise<string> => {
  const folder = await mkdtemp(join(dir, "..", "in-"));
  await writeFile(join(folder, "in.json"), JSON.stringify(value));
  return join(folder, "in.json");
};

async function run(dir: string, args: string[], now = NOW): Promise<Json> {
  const done = await brain([...args, "--brain", dir, "--now", now, "--json"], join(dir, ".."));
  return { ...done.json, code: done.code };
}

async function noteNew(dir: string, notes: unknown[]): Promise<void> {
  const made = await run(dir, ["note", "new", "--input", await inFile(dir, { notes })]);
  assert.equal(made.code, 0, JSON.stringify(made));
  assert.deepEqual(made.data.skipped, []);
}

const person = (id: string, title: string, role: string, sources: string[] = [MAP], more: Json = {}) => ({
  type: "person", id, title, frontmatter: { summary: `${title}.`, sources, facts: { role }, timeline: [{ field: "role", value: role, from: "2027-01-10", learned: "2027-01-10", source: sources[0], assessment: "accepted" }], ...more }, body: `${title}.\n`,
});

async function map(dir: string, sources = ["src-7a2b3c4d"]): Promise<void> {
  await noteNew(dir, [
    { type: "source", id: "src-7a2b3c4d", title: "Setup: my work (owner ruling)", file_date: "2027-01-10", frontmatter: { source_key: MAP, kind: "note", summary: "What the user said." }, body: "I run a studio.\n" },
    person("per-4k7m2q9x", "Rosa Vidal", "Ceramist", sources),
    person("per-5k7m2q9x", "Ana Ríos", "Designer", sources),
    person("per-6k7m2q9x", "Luis Peña", "Accountant", sources),
    { type: "area", id: "area-2m7c4h8n", title: "Studio", frontmatter: { summary: "The studio and its classes.", sources }, body: "The studio.\n" },
    { type: "area", id: "area-3m7c4h8n", title: "Health", frontmatter: { summary: "Sleep and training.", sources }, body: "Health.\n" },
    { type: "project", id: "prj-9x4t1b7e", title: "Website relaunch", frontmatter: { summary: "The new site is live in March.", area: "area-2m7c4h8n", people: ["per-5k7m2q9x"], sources }, body: "The site.\n" },
  ]);
  for (const file of ["rosa-vidal", "ana-rios", "luis-pena"]) await approveNote(dir, `knowledge/people/${file}.md`);
}

const views = (dir: string, now = NOW): Promise<Json> => run(dir, ["views"], now);
const text = (dir: string): Promise<string> => readFile(join(dir, PAGE), "utf8");
const idOf = async (dir: string): Promise<string> => (await views(dir)).data.page.id;

async function publish(dir: string): Promise<{ id: string; body: string; now: string }> {
  const id = await idOf(dir);
  const later = "2027-01-10T09:05:00Z";
  const file = join(dir, "..", "first.json");
  const first = await run(dir, ["sync", "render", "--changed", "--first", "--output", file]);
  assert.equal(first.code, 0, JSON.stringify(first));
  const items = JSON.parse(await readFile(file, "utf8")).items as Json[];
  await record(dir, items.map((item, index) => ({ id: item.id, notion: page(index + 1), published: item.published })), later);
  const pending = await run(dir, ["sync", "render", "--pending", file], later);
  const item = pending.data.items.find((entry: Json) => entry.id === id);
  await record(dir, [{ id, notion: page(500), published: { ...item.published, "@notion_body": textHash(item.body) } }], later);
  return { id, body: item.body, now: later };
}

async function record(dir: string, records: Json[], now: string): Promise<void> {
  const done = await run(dir, ["sync", "record", "--input", await inFile(dir, { records: records.map((entry) => ({ synced_at: now, ...entry })) })], now);
  assert.equal(done.code, 0, JSON.stringify(done));
}

const wording = (body_markdown: string | null, more: Json = {}) => ({ accepted: false, accepted_at: null, page_edited_at: "2027-01-11T08:00:00Z", body_markdown, unconvertible: false, pending_revision: false, pending_refresh: false, ...more });

async function planned(dir: string, id: string, properties: Json, read: Json | undefined, now = "2027-01-11T09:00:00Z"): Promise<{ data: Json; file: string }> {
  const folder = await mkdtemp(join(dir, "..", "plan-"));
  const row = { database: "documents", page_id: page(500), last_edited: "2027-01-11T08:00:00Z", properties: { "Brain ID": id, ...properties }, ...(read === undefined ? {} : { wording: read }) };
  const pulled = await pull(dir, now, [row], join(folder, "snapshot.json"));
  assert.equal(pulled.code, 0, pulled.stdout);
  const plan = await run(dir, ["sync", "plan", "--input", join(folder, "snapshot.json")], now);
  assert.equal(plan.code, 0, JSON.stringify(plan));
  await writeFile(join(folder, "plan.json"), JSON.stringify(plan.data));
  return { data: plan.data, file: join(folder, "plan.json") };
}

const EN_MAP = `This is what your brain knows about you, made from your notes. It fills in as you work: "not started" only means that so far it holds your map and nothing else.

**Is something wrong or missing?** Tell your agent in Claude Code or Codex, for example: "that's wrong, I no longer look after Finances". It corrects the notes, and this page follows. If you write on this page, your brain doesn't change by itself: your words stay here, and in the next session your agent shows them to you and asks what to do.

*Last refreshed on 10 Jan 2027. Your agent refreshes this page in a session, when something on it has changed.*

## You

- [Rosa Vidal](ROSA), Ceramist

## Your Areas

- [Health](HEALTH) (not started): Sleep and training.
- [Studio](STUDIO) (not started): The studio and its classes.

## Your Projects

- [Website relaunch](SITE) (not started), in Studio: The new site is live in March.

## People

- [Ana Ríos](ANA), Designer: Website relaunch
- [Luis Peña](LUIS), Accountant

## Your rules

Not started. When you tell your agent how you always want something done, it appears here.

## Where each thing came from

- What you told your agent for your map, 10 Jan 2027: Rosa Vidal, Health, Studio, Website relaunch, Ana Ríos, Luis Peña
`;

test("with a map and nothing else the page is whole: every part, the map's people, and no part said as an error (key-layer.md §5.55.3, 0188 §10)", async (context) => {
  const dir = await newBrain(context);
  assert.equal((await views(dir)).data.page, null, "no page before there is a map");
  await map(dir);
  const made = await views(dir);
  assert.equal(made.code, 0, JSON.stringify(made));
  assert.ok(made.data.created.includes(PAGE));
  assert.deepEqual([made.data.page.path, made.data.page.url], [PAGE, null]);
  const { body } = await publish(dir);
  assert.equal(body.replace(/\]\(https:\/\/www\.notion\.so\/[0-9a-f]{32}\)/g, "](X)"), EN_MAP.replace(/\((?:ROSA|HEALTH|STUDIO|SITE|ANA|LUIS)\)/g, "(X)"), "every name links its page in the first publication");
  assert.doesNotMatch(body, /error|warning|missing:|None|undefined|null/i);
  assert.equal((await run(dir, ["lint"])).data.errors ?? 0, 0);
  assert.equal((await views(dir)).data.page.url, url(500));
});

for (const [form, sources] of [["ids", ["src-7a2b3c4d"]], ["source keys", [MAP]]] as const) {
  test(`a map whose notes list their source by ${form} says what came with it and names its people (schema.md §1, key-layer.md §5.55.3)`, async (context) => {
    const dir = await newBrain(context);
    await map(dir, [...sources]);
    await views(dir);
    const file = await text(dir);
    assert.match(file, /^- What you told your agent for your map, 10 Jan 2027: Rosa Vidal, Health, Studio, Website relaunch, Ana Ríos, Luis Peña$/m);
    assert.match(file, /^- \[Luis Peña\]/m, "a person in no active project is named, not counted");
    assert.doesNotMatch(file, /A session with your agent|other person/);
    assert.match(file, /^generated_from: .*src-7a2b3c4d/m);
  });
}

test("a source that stays on the computer is neither named nor dated, listed by id or by key", async (context) => {
  const dir = await newBrain(context);
  await map(dir);
  const key = "agent:claude-code/2027-01-12-kiln";
  await noteNew(dir, [
    { type: "source", id: "src-5d2n8v4c", title: "Kiln notes", file_date: "2027-01-12", frontmatter: { source_key: key, kind: "note", summary: "x" }, body: "Kiln.\n" },
    { type: "area", id: "area-4m7c4h8n", title: "Garden", frontmatter: { summary: "Beds.", sources: ["src-5d2n8v4c"] }, body: "Beds.\n" },
    { type: "area", id: "area-5m7c4h8n", title: "Workshop", frontmatter: { summary: "Tools.", sources: [key] }, body: "Tools.\n" },
  ]);
  const source = join(dir, "sources/text/2027-01-12-kiln-notes.md");
  await writeFile(source, (await readFile(source, "utf8")).replace(/^(id: .+)$/m, "$1\nreach: local"));
  await views(dir);
  const file = await text(dir);
  assert.match(file, /^- .+: Garden, Workshop$/m);
  assert.doesNotMatch(file, /Kiln|kiln|12 Jan 2027|A session with your agent/);
});

test("in Spanish the page, its title and the row's name are Spanish (language.md)", async (context) => {
  const dir = await newBrain(context, "es");
  await map(dir);
  await views(dir);
  const file = await text(dir);
  assert.match(file, /^title: Lo que sabe tu cerebro$/m);
  assert.deepEqual(file.match(/^## .+$/gm), ["## Tú", "## Tus Áreas", "## Tus Proyectos", "## Personas", "## Tus reglas", "## De dónde salió cada cosa"]);
  assert.match(file, /\(sin empezar\): Sleep and training\./);
  const id = await idOf(dir);
  const { data } = await run(dir, ["sync", "render", "--ids", id, "--preview"]);
  assert.equal(data.items[0].properties.Nombre.value, NOTION_TEXT.what_your_brain_knows.es);
  assert.match(data.items[0].body, /\*Actualizada por última vez el 10 ene 2027\./);

  await configure(dir, (config) => { config.settings.language = "en"; });
  await views(dir);
  const { data: mixed } = await run(dir, ["sync", "render", "--ids", id, "--preview"]);
  assert.equal(mixed.items[0].properties.Nombre.value, NOTION_TEXT.what_your_brain_knows.es, "the row keeps the space's name, which Home's view looks for");
  assert.match(mixed.items[0].body, /^This is what your brain knows[\s\S]*\*Last refreshed on 10 Jan 2027/);
});

test("a part fills when something besides the map belongs to it, and each thing says where it came from", async (context) => {
  const dir = await newBrain(context);
  await map(dir);
  await noteNew(dir, [
    { type: "source", id: "src-5d2n8v4c", title: "Kiln [notes]", file_date: "2027-01-12", frontmatter: { source_key: "agent:claude-code/2027-01-12-kiln", kind: "note", summary: "x", projects: ["prj-9x4t1b7e"] }, body: "Kiln.\n" },
    person("per-7k7m2q9x", "Eva Soto", "Printer", ["src-5d2n8v4c"]),
    person("per-8k7m2q9x", "Ivo Mas", "Printer", ["agent:codex/2027-01-13-session"]),
    { type: "project", id: "prj-8x4t1b7e", title: "Old fair", frontmatter: { summary: "Done.", area: "area-2m7c4h8n", notion: page(77), notion_fields: { as_of: NOW, status: "Done" }, sources: [`notion:${page(77)}`] }, body: "Done.\n" },
    { type: "area", id: "area-4m7c4h8n", title: "Garden", frontmatter: { summary: "Beds.", sources: [`notion:${page(78)}`] }, body: "Beds.\n" },
  ]);
  await approveNote(dir, "knowledge/people/eva-soto.md");
  const site = join(dir, "projects/website-relaunch/project.md");
  await writeFile(site, (await readFile(site, "utf8")).replace("  - per-5k7m2q9x\n", "  - per-5k7m2q9x\n  - per-7k7m2q9x\n").replace("people: [per-5k7m2q9x]", "people: [per-5k7m2q9x, per-7k7m2q9x]"));
  await appendFile(join(dir, "AGENTS.md"), "\nNever plan a firing on a Sunday.\n");
  assert.equal((await views(dir)).code, 0);
  const file = await text(dir);
  assert.match(file, /\[Studio\]\([^)]+\) \(filled\)/);
  assert.match(file, /\[Health\]\([^)]+\) \(not started\)/);
  assert.match(file, /\[Website relaunch\]\([^)]+\) \(filled\), in Studio/);
  assert.match(file, /^- And 1 project that isn't active now\.$/m);
  assert.match(file, /^- And 1 other person, in no active project or not reviewed yet\.$/m, "a draft is counted, not named");
  assert.match(file, /## Your rules\n\n- Never plan a firing on a Sunday\.\n\n## /, "setup's own lines aren't listed");
  assert.match(file, /^- \[Kiln \\\[notes\\\]\]\([^)]+\), 12 Jan 2027: Eva Soto$/m);
  assert.match(file, /^- Pages you made in Notion: Garden$/m);
  assert.match(file, /^- Your rules: what you asked your agent to always do$/m);
  assert.ok(!file.includes("Ivo Mas"));
});

test("nothing that stays on the computer is on the page, nor a word that something was left out (reach)", async (context) => {
  const dir = await newBrain(context);
  await map(dir);
  const local = ["knowledge/people/luis-pena.md", "areas/health.md"];
  await noteNew(dir, [{ type: "project", id: "prj-7x4t1b7e", title: "Narwhal deal", frontmatter: { summary: "Private.", area: "area-2m7c4h8n", people: ["per-6k7m2q9x"], sources: ["src-7a2b3c4d"] }, body: "Private.\n" }]);
  await views(dir);
  assert.match(await text(dir), /Narwhal/);
  for (const path of [...local, "projects/narwhal-deal/project.md"]) {
    const file = join(dir, path);
    await writeFile(file, (await readFile(file, "utf8")).replace(/^(id: .+)$/m, "$1\nreach: local"));
  }
  await appendFile(join(dir, "AGENTS.md"), "\nAsk before you touch [the deal](projects/narwhal-deal/project.md).\n");
  const id = await idOf(dir);
  const file = await text(dir);
  assert.doesNotMatch(file, /Narwhal|narwhal|Luis|Health|prj-7x4t1b7e|per-6k7m2q9x|area-3m7c4h8n|withheld|hidden/);
  assert.match(file, /^- Ask before you touch /m);
  const { data } = await run(dir, ["sync", "render", "--ids", id, "--preview"]);
  assert.doesNotMatch(JSON.stringify(data.items), /Narwhal|narwhal|Luis|Health/);
});

test("nothing the user excluded is on the page, and one made before the exclusion sends one sentence until brain views leaves it out (eligibility)", async (context) => {
  const dir = await newBrain(context);
  await map(dir);
  await mkdir(join(dir, "sources/notion"), { recursive: true });
  const { exclude } = await excludableDecision(dir, "src-7a2b3c4d", "prj-9x4t1b7e");
  const restricted = { body: `${SECRET} ${mark(2, SECRET)}\n` };
  await noteNew(dir, [
    { type: "area", id: "area-6m7c4h8n", title: "Narwhal deals", frontmatter: { summary: "Narwhal prices.", sources: ["src-7a2b3c4d"] }, ...restricted },
    { type: "project", id: "prj-6x4t1b7e", title: "Narwhal sale", frontmatter: { summary: "Narwhal buyers.", area: "area-2m7c4h8n", people: ["per-6k7m2q9x"], sources: ["src-7a2b3c4d"] }, ...restricted },
    { ...person("per-9k7m2q9x", "Narwhal Buyer", "Narwhal scout"), ...restricted },
  ]);
  await approveNote(dir, "knowledge/people/narwhal-buyer.md");
  const id = await idOf(dir);
  const sent = async (): Promise<Json> => (await run(dir, ["sync", "render", "--ids", id, "--preview"])).data.items[0];
  for (const shown of ["Narwhal deals", "Narwhal sale", "Narwhal Buyer"]) assert.ok((await sent()).body.includes(shown), shown);

  await exclude();
  const stale = await sent();
  assert.match(stale.body, /^Not shown for now: [^\n]+\n$/);
  assert.doesNotMatch(JSON.stringify(stale), /Narwhal/);

  await views(dir, "2027-01-12T09:00:00Z");
  const file = await text(dir);
  assert.doesNotMatch(file, /Narwhal|narwhal|area-6m7c4h8n|prj-6x4t1b7e|per-9k7m2q9x|withheld|hidden|excluded|other person|isn't active/);
  assert.match(file, /\[Studio\]/);
  const fresh = await sent();
  assert.match(fresh.body, /## Your Areas/);
  assert.doesNotMatch(JSON.stringify(fresh), /Narwhal/);
});

test("a page made before a note was kept on the computer sends one sentence in place of its text, and brain views gives it back", async (context) => {
  const dir = await newBrain(context);
  await map(dir);
  const { id } = await publish(dir);
  const file = join(dir, "areas/health.md");
  await writeFile(file, (await readFile(file, "utf8")).replace(/^(id: .+)$/m, "$1\nreach: local"));
  const stale = (await run(dir, ["sync", "render", "--ids", id, "--preview"])).data.items[0];
  assert.match(stale.body, /^Not shown for now: /);
  await views(dir, "2027-01-12T09:00:00Z");
  const fresh = (await run(dir, ["sync", "render", "--ids", id, "--preview"])).data.items[0];
  assert.match(fresh.body, /Last refreshed on 12 Jan 2027/);
  assert.doesNotMatch(fresh.body, /Health/);
});

test("it is a Documents row with Origin Report and no Area or Project, so it is never a row with no place, and Documents is all it needs (0188 §13)", async (context) => {
  const dir = await newBrain(context);
  await map(dir);
  const id = await idOf(dir);
  const item = (await run(dir, ["sync", "render", "--ids", id, "--preview"])).data.items[0];
  assert.deepEqual([item.database, item.action, item.sections], ["documents", "create", null]);
  assert.deepEqual(Object.fromEntries(Object.entries(item.properties).map(([name, property]) => [name, (property as Json).value])), { Name: NOTION_TEXT.what_your_brain_knows.en, Origin: "Report", "Brain ID": id });

  await configure(dir, (config) => { config.modules = { ...config.modules, reports: false }; });
  assert.equal((await run(dir, ["sync", "render", "--ids", id, "--preview"])).data.items.length, 1, "Reports off changes nothing");
  await configure(dir, (config) => { config.modules = { ...config.modules, documents: false }; });
  assert.deepEqual((await run(dir, ["sync", "render", "--ids", id, "--preview"])).data.errors, [{ id, reason: "MODULE_OFF" }]);
  assert.ok((await run(dir, ["sync", "render", "--changed", "--preview"])).data.items.every((entry: Json) => entry.id !== id));
  assert.ok((await text(dir)).includes("## Your Areas"), "the file is there for the session to show");
});

test("the first publication waits for the pages it links, and an unchanged brain writes the page once", async (context) => {
  const dir = await newBrain(context);
  await map(dir);
  const id = await idOf(dir);
  const first = await run(dir, ["sync", "render", "--changed", "--first"]);
  assert.deepEqual(first.data.skipped.filter((entry: Json) => entry.id === id), [{ id, reason: "LINKS_WAITING" }]);
  assert.ok(first.data.items.every((entry: Json) => entry.id !== id));
  await publish(dir);
  assert.deepEqual((await views(dir, "2027-01-20T09:00:00Z")).data.written, [], "a later day alone rewrites nothing");
  const { file } = await planned(dir, id, {}, undefined);
  const again = await run(dir, ["sync", "render", "--changed", "--plan", file], "2027-01-11T09:00:00Z");
  assert.ok(again.data.items.every((entry: Json) => entry.id !== id));
});

test("an edit made on the page is held, never overwritten nor taken in, until the session settles it and rewrites the page", async (context) => {
  const dir = await newBrain(context);
  await map(dir);
  const { id, body } = await publish(dir);
  const now = "2027-01-11T09:00:00Z";
  const candidates = (await run(dir, ["sync", "wording"])).data.candidates;
  assert.deepEqual(candidates, [{ id, kind: "page", page_id: page(500), notion_body: textHash(body) }]);
  assert.deepEqual((await planned(dir, id, {}, wording(body))).data.wording_held, [], "the text last read back is no edit");

  const area = join(dir, "areas/studio.md");
  const before = await readFile(area, "utf8");
  await writeFile(area, before.replace("The studio and its classes.", "The studio, its classes and its shop."));
  await views(dir, now);
  const edited = body.replace("Sleep and training.", "Sleep, training and food.");
  const { data, file } = await planned(dir, id, { "What to fix": "Luis is my brother", "Refresh asked": true }, wording(edited));
  assert.deepEqual(data.wording_held, [{ page_id: page(500), note: id, reason: "EDITED_IN_NOTION", accepted: false }]);
  assert.deepEqual([data.report_fixes, data.refresh_requests], [[{ page_id: page(500), report: id, text: "Luis is my brother" }], [{ page_id: page(500), report: id, wording_blocked: true }]]);
  assert.deepEqual([data.updates, data.corrections, data.accepted_wording], [[], [], []], "nothing typed there changes a note");

  const held = await run(dir, ["sync", "render", "--changed", "--plan", file], now);
  assert.deepEqual(held.data.skipped.filter((entry: Json) => entry.id === id), [{ id, reason: "WORDING_PENDING" }]);
  assert.ok(held.data.items.every((entry: Json) => entry.id !== id || entry.body === null));

  const rewritten = await run(dir, ["sync", "render", "--ids", id, "--plan", file, "--rewrite"], now);
  const [item] = rewritten.data.items;
  assert.match(item.body, /its classes and its shop\./);
  assert.deepEqual([item.properties["Refresh asked"].value, item.properties["What to fix"].value], [false, null]);
  assert.equal(typeof item.published["@git_body"], "string");
  assert.equal((await readFile(join(dir, "areas/health.md"), "utf8")).includes("food"), false);
});

test("--rewrite sends the page again though the brain didn't change, and is only for that page and with a plan", async (context) => {
  const dir = await newBrain(context);
  await map(dir);
  const { id, body } = await publish(dir);
  const now = "2027-01-11T09:00:00Z";
  for (const [read, reason] of [[wording(null, { unconvertible: true }), "UNCONVERTIBLE_BLOCK"], [wording(`${body}\nmine\n`), "EDITED_IN_NOTION"], [wording(body, { pending_refresh: true }), "EDITED_IN_NOTION"], [wording("", { accepted: true, accepted_at: now }), "EDITED_IN_NOTION"]] as const) {
    assert.equal((await planned(dir, id, {}, read)).data.wording_held[0].reason, reason);
  }
  const { file } = await planned(dir, id, {}, wording(`${body}\nmine\n`));
  const rewritten = await run(dir, ["sync", "render", "--ids", id, "--plan", file, "--rewrite"], now);
  assert.equal(rewritten.data.items[0].body, body);
  for (const args of [["--ids", "area-2m7c4h8n", "--plan", file, "--rewrite"], ["--changed", "--plan", file, "--rewrite"], ["--ids", `${id},area-2m7c4h8n`, "--plan", file, "--rewrite"]]) {
    assert.equal((await run(dir, ["sync", "render", ...args], now)).error.code, "USAGE", args.join(" "));
  }
  assert.equal((await cli(["sync", "render", "--ids", id, "--rewrite", "--brain", dir, "--json"])).json.error.code, "USAGE", "no plan");
});

test("--rewrite clears Refresh asked and What to fix only where the plan found them filled, so with Reports off, which never adds them, it sends neither (key-layer.md §5.55.3)", async (context) => {
  const dir = await newBrain(context);
  await map(dir);
  const { id, body } = await publish(dir);
  const now = "2027-01-11T09:00:00Z";
  const cleared = async (properties: Json): Promise<Json> => {
    const { file } = await planned(dir, id, properties, wording(`${body}\nmine\n`));
    const { data } = await run(dir, ["sync", "render", "--ids", id, "--plan", file, "--rewrite"], now);
    assert.equal(data.items[0].body, body);
    const { "Last Synced": _synced, ...sent } = data.items[0].properties;
    return Object.fromEntries(Object.entries(sent).map(([name, property]) => [name, (property as Json).value]));
  };
  for (const reports of [false, true]) {
    await configure(dir, (config) => { config.modules = { ...config.modules, reports }; });
    assert.deepEqual(await cleared({}), {}, `Reports ${reports ? "on" : "off"}`);
    assert.deepEqual(await cleared({ "Refresh asked": true }), { "Refresh asked": false });
    assert.deepEqual(await cleared({ "What to fix": "Luis left" }), { "What to fix": null }, "a text left from when Reports was on isn't asked about for ever");
  }
});

test("no render sees an edit made while the session asks, so the skill reads the page again just before each write and asks again when it changed (sync-accepted-wording.md §5.14.7)", async (context) => {
  const dir = await newBrain(context);
  await map(dir);
  const { id, body } = await publish(dir);
  const { file } = await planned(dir, id, {}, wording(`${body}\nmine\n\nand this, typed meanwhile\n`));
  const { data } = await run(dir, ["sync", "render", "--ids", id, "--plan", file, "--rewrite"], "2027-01-11T09:00:00Z");
  assert.deepEqual([data.items.length, data.skipped], [1, []], "a plan made after the second edit holds nothing either");

  const skill = await readFile(new URL("../.agents/skills/brain-sync/references/key-context-page.md", import.meta.url), "utf8");
  assert.doesNotMatch(skill, /`sync render` holds/);
  const section = (heading: string): string => skill.split(/^## /m).find((part) => part.startsWith(heading))!;
  const inOrder = (from: string, words: RegExp[]): void => {
    const places = words.map((word) => from.search(word));
    assert.ok(places.every((place, index) => place >= 0 && (index === 0 || place > places[index - 1]!)), `${words.join(" then ")}: ${places.join(", ")}`);
  };
  inOrder(section("Somebody edited the page"), [/--rewrite`/, /Read the page again, just before you write/, /What to fix/, /The same:\*\* write/, /Changed[^\n]*write nothing[^\n]*pull again[^\n]*step 1/]);
  inOrder(section("Publish it"), [/Read the page again, just before you write/, /`notion_body`/, /write nothing/, /Write its body/]);
});

test("a report's page is read again just before its refresh is made and before its body is written, and a changed one is left alone (sync-accepted-wording.md §5.14.7; CC-746)", async () => {
  const skill = (name: string) => readFile(new URL(`../.agents/skills/${name}`, import.meta.url), "utf8");
  const publish = (await skill("brain-sync/references/accepted-wording.md")).split(/^9\. \*\*Publish\.\*\*/m)[1]!.split(/^## /m)[0]!;
  const places = [/Read the page again, just before you write a body/, /before you refresh its report in Git/, /`notion_body`/, /Accepted not ticked and no proposal toggle/, /\*\*The same:\*\* write at once/, /write no body[^\n]*record nothing/].map((words) => publish.search(words));
  assert.ok(places.every((place, index) => place >= 0 && (index === 0 || place > places[index - 1]!)), places.join(", "));
  const report = await skill("brain-query/references/report.md");
  for (const [text, words] of [
    [report, /\*\*A refresh\*\* of a report that has a page in Notion starts there: read the page again, by brain-sync's "Accepted wording" step 9/],
    [report, /just before you write it, read the page again,\*\* and write nothing when it changed/],
    [await skill("brain-ingest/references/notion.md"), /\*\*read the page again first,\*\* and write nothing when it changed[^\n]*Otherwise replace the page content/],
  ] as const) assert.match(text, words);
});

test("the program leaves the page to the session, a file that isn't the page is never overwritten, and views of one project leave it alone", async (context) => {
  const dir = await newBrain(context);
  await map(dir);
  await mkdir(join(dir, "reports"), { recursive: true });
  await writeFile(join(dir, PAGE), "my own words\n");
  const refused = await views(dir);
  assert.deepEqual([refused.code, refused.data.errors], [1, [{ path: PAGE, reason: "MARKERS_INVALID" }]]);
  assert.equal(await text(dir), "my own words\n");
  await rm(join(dir, PAGE));
  const one = await run(dir, ["views", "--project", "prj-9x4t1b7e"]);
  assert.deepEqual([one.data.page, one.data.created.includes(PAGE)], [null, false]);
  const check = await run(dir, ["views", "--check"]);
  assert.deepEqual([check.code, check.data.page, check.data.created.includes(PAGE)], [1, null, true]);
});
