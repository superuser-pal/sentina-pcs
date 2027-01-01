import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { parseFrontmatter, serializeFrontmatter, serializeNewFile } from "../src/lib/frontmatter.ts";
import { passageHash } from "../src/lib/selection.ts";
import { fixtureCopy } from "./helpers.ts";
import { brain } from "./pull-fixture.ts";

const NOW = "2026-12-10T09:00:00Z";
const EDITED = "2026-12-10T08:00:00Z";
const PROJECT = "prj-9x4t1b7e";
const PROJECT_PATH = "projects/acme-website/project.md";
const PROJECT_PAGE = "2b3c4d5e-6f7a-4b9c-8d1e-2f3a4b5c6d7e";
const MARIA = "per-3h8w2n6c";
const MARIA_PAGE = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
const SUMMARY = "Rebuild of Acme's marketing website, launching February 2027.";
const KEY_FACTS = "Budget: 80000 EUR · Launch date: 2027-02";

let counter = 0;
async function file(dir: string, value: unknown): Promise<string> {
  const path = join(dir, "..", `input-${counter += 1}.json`);
  await writeFile(path, JSON.stringify(value));
  return path;
}

async function edit(dir: string, path: string, change: (attributes: Record<string, unknown>) => void): Promise<void> {
  const target = join(dir, path);
  const document = parseFrontmatter(await readFile(target, "utf8"));
  change(document.attributes);
  await writeFile(target, serializeFrontmatter(document));
}

const attributes = async (dir: string, path: string) => parseFrontmatter(await readFile(join(dir, path), "utf8")).attributes;

async function published(dir: string): Promise<void> {
  await edit(dir, PROJECT_PATH, (a) => { a.notion_published = { Name: "Acme website", Summary: SUMMARY, "Key Facts": KEY_FACTS, "Brain ID": PROJECT }; });
}

const projectRow = (properties: Record<string, unknown>) => ({ database: "projects", page_id: PROJECT_PAGE, last_edited: EDITED, properties: { "Brain ID": PROJECT, Name: "Acme website", Summary: SUMMARY, "Key Facts": KEY_FACTS, ...properties } });
const plan = async (dir: string, rows: unknown[]) => {
  const run = await brain(["sync", "plan", "--brain", dir, "--input", await file(dir, { as_of: NOW, rows }), "--json"]);
  assert.equal(run.code, 0, run.stdout);
  return run.json.data;
};
const syncApply = async (dir: string, data: unknown, flags: string[] = []) => {
  const run = await brain(["sync", "apply", "--brain", dir, "--now", NOW, "--input", await file(dir, data), ...flags, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  return run.json.data;
};
const waiting = async (dir: string) => (await brain(["proposal", "list", "--waiting", "--brain", dir, "--json"])).json.data.waiting as Array<Record<string, unknown>>;
const decide = async (dir: string, decisions: unknown[]) => brain(["apply", "--brain", dir, "--now", NOW, "--input", await file(dir, { decisions }), "--json"]);
const renderProject = async (dir: string, extra: string[] = []) => {
  const run = await brain(["sync", "render", "--brain", dir, "--now", NOW, "--ids", PROJECT, ...extra, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  return run.json.data.items[0] as { properties: Record<string, { value: unknown }>; published: Record<string, unknown> } | undefined;
};

test("a key fact and a Summary edited in Notion become pending corrections; nothing in Git changes until apply (0101 §4)", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  const before = await readFile(join(dir, PROJECT_PATH), "utf8");
  const edited = projectRow({ Summary: "Rebuild of Acme's website, launching March 2027.", "Key Facts": "Budget: 80000 EUR · Launch date: 2027-03" });
  const data = await plan(dir, [edited]);
  assert.deepEqual(data.corrections, [
    { target: PROJECT, field: "facts.launch_date", value: "2027-03", before: "2027-02", observed_at: EDITED, database: "projects", page_id: PROJECT_PAGE, property: "Key Facts/launch_date", notion_value: "2027-03" },
    { target: PROJECT, field: "summary", value: "Rebuild of Acme's website, launching March 2027.", before: SUMMARY, observed_at: EDITED, database: "projects", page_id: PROJECT_PAGE, property: "Summary", notion_value: "Rebuild of Acme's website, launching March 2027." },
  ]);
  assert.deepEqual([data.updates, data.conflicts, data.withdrawn], [[], [], []]);

  const applied = await syncApply(dir, data);
  assert.deepEqual(applied.corrections.map((item: Record<string, unknown>) => [item.field, item.result, typeof item.proposal]), [["facts.launch_date", "written", "string"], ["summary", "written", "string"]]);
  assert.equal(applied.summary.written, 2);
  assert.equal(await readFile(join(dir, PROJECT_PATH), "utf8"), before, "the project is not changed by sync apply");
  const proposal = await attributes(dir, (await waiting(dir)).find((entry) => entry.field === "facts.launch_date")!.path as string);
  assert.deepEqual({ ...proposal, created: undefined, updated: undefined, id: undefined }, {
    id: undefined, type: "proposal", created: undefined, updated: undefined, kind: "notion_correction", title: "Acme website: Key Facts/launch_date → 2027-03",
    target: PROJECT, field: "facts.launch_date", before: "2027-02", after: "2027-03", database: "projects", page: PROJECT_PAGE, property: "Key Facts/launch_date",
    notion_value: "2027-03", observed_at: EDITED, why: "Key Facts/launch_date edited in Notion", source: `notion:${PROJECT_PAGE}`, status: "pending",
  });
  assert.equal((await brain(["lint", "--brain", dir, "--json"])).json.data.errors, 0);

  const again = await plan(dir, [edited]);
  assert.deepEqual([again.corrections, again.withdrawn], [[], []]);
  const item = await renderProject(dir);
  assert.ok(item === undefined || (!("Summary" in item.properties) && !("Key Facts" in item.properties) && !("Summary" in item.published) && !("Key Facts" in item.published)), JSON.stringify(item));

  const list = await waiting(dir);
  assert.deepEqual(list.slice(0, 2).map((entry) => [entry.kind, entry.group]), [["notion_correction", 1], ["notion_correction", 1]]);
});

test("an accepted key fact writes its notion-edit timeline entry; a rejected Summary is rendered back by sync render (cli §5.7)", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  const newSummary = "Rebuild of Acme's website, launching March 2027.";
  await syncApply(dir, await plan(dir, [projectRow({ Summary: newSummary, "Key Facts": "Budget: 80000 EUR · Launch date: 2027-03" })]));
  const list = await waiting(dir);
  const fact = list.find((entry) => entry.field === "facts.launch_date");
  const summary = list.find((entry) => entry.field === "summary");

  const run = await decide(dir, [
    { proposal: fact!.id, action: "approve", note: "accept all except b", decided_at: NOW, decided_by: "chat" },
    { proposal: summary!.id, action: "reject", note: "accept all except b", decided_at: NOW, decided_by: "chat" },
  ]);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data.decisions.map((item: Record<string, unknown>) => [item.kind, item.result]), [["notion_correction", "applied"], ["notion_correction", "closed"]]);
  const project = await attributes(dir, PROJECT_PATH);
  assert.equal((project.facts as Record<string, unknown>).launch_date, "2027-03");
  assert.equal(project.summary, SUMMARY, "a rejected correction leaves the brain's value");
  const timeline = project.timeline as Array<Record<string, unknown>>;
  assert.deepEqual(timeline.at(-1), { field: "launch_date", value: "2027-03", from: "2026-12-10", learned: "2026-12-10", source: "notion-edit", assessment: "accepted" });
  assert.deepEqual(timeline.filter((entry) => entry.field === "launch_date" && entry.value === "2027-02").map((entry) => entry.assessment), ["superseded"]);
  assert.deepEqual(project.notion_published, { Name: "Acme website", Summary: newSummary, "Key Facts": "Budget: 80000 EUR · Launch date: 2027-03", "Brain ID": PROJECT });
  assert.equal((await brain(["lint", "--brain", dir, "--json"])).json.data.errors, 0);

  const item = await renderProject(dir);
  assert.equal(item!.properties.Summary!.value, SUMMARY);
  assert.equal(item!.properties["Key Facts"], undefined);
});

test("an unattended run leaves both corrections pending: written, never applied, never decided (0096 §4, cli §6.1)", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  const before = await readFile(join(dir, PROJECT_PATH), "utf8");
  const data = await plan(dir, [projectRow({ Summary: "Rebuilt by an automation.", "Key Facts": "Budget: 80000 EUR · Launch date: 2027-04" })]);
  const applied = await syncApply(dir, data, ["--skip-conflicted", "--record-only"]);
  assert.deepEqual(applied.corrections.map((item: Record<string, unknown>) => item.result), ["written", "written"]);
  const nothing = await brain(["apply", "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(nothing.code, 0, nothing.stdout);
  assert.deepEqual(nothing.json.data.decisions, []);
  assert.equal(await readFile(join(dir, PROJECT_PATH), "utf8"), before);
  assert.deepEqual((await waiting(dir)).filter((entry) => entry.kind === "notion_correction").map((entry) => entry.status), ["pending", "pending"]);
});

test("a waiting correction is updated when edited again or when the brain's value moves, and withdrawn when set back or when both sides agree (cli §5.14.2)", async (context) => {
  const dir = await fixtureCopy(context);
  await edit(dir, "knowledge/people/maria-lopez.md", (a) => { a.notion_published = { Name: "Maria López", Summary: a.summary, Role: "Product Manager", "Brain ID": MARIA }; });
  const row = (role: string) => ({ database: "people", page_id: MARIA_PAGE, last_edited: EDITED, properties: { "Brain ID": MARIA, Role: role } });
  await syncApply(dir, await plan(dir, [row("Product lead")]));
  const first = (await waiting(dir))[0]!;
  assert.equal(first.after, "Product lead");

  const again = await plan(dir, [{ ...row("Head of product"), last_edited: "2026-12-10T08:30:00Z" }]);
  assert.deepEqual(again.corrections.map((item: Record<string, unknown>) => [item.value, item.proposal]), [["Head of product", first.id]]);
  const updated = await syncApply(dir, again);
  assert.deepEqual(updated.corrections.map((item: Record<string, unknown>) => [item.result, item.proposal]), [["updated", first.id]]);
  const now = (await waiting(dir)).filter((entry) => entry.kind === "notion_correction");
  assert.deepEqual(now.map((entry) => [entry.id, entry.after, entry.observed_at, entry.title]), [[first.id, "Head of product", "2026-12-10T08:30:00Z", "Maria López: Role → Head of product"]]);

  const back = await plan(dir, [row("Product Manager")]);
  assert.deepEqual([back.corrections, back.withdrawn], [[], [{ proposal: first.id, reason: "SET_BACK" }]]);
  const closed = await syncApply(dir, back);
  assert.deepEqual(closed.withdrawn.map((item: Record<string, unknown>) => [item.proposal, item.result]), [[first.id, "withdrawn"]]);
  const record = await attributes(dir, first.path as string);
  assert.deepEqual([record.status, record.closed_reason, record.decision], ["closed", "withdrawn", undefined]);
  assert.equal((await brain(["lint", "--brain", dir, "--json"])).json.data.errors, 0);

  await syncApply(dir, await plan(dir, [row("Product lead")]));
  const second = (await waiting(dir))[0]!;
  await edit(dir, "knowledge/people/maria-lopez.md", (a) => { a.facts = { role: "Chief product officer" }; });
  const moved = await plan(dir, [row("Product lead")]);
  assert.deepEqual([moved.withdrawn, moved.conflicts], [[], []]);
  assert.deepEqual(moved.corrections.map((item: Record<string, unknown>) => [item.proposal, item.before, item.value, item.both]), [[second.id, "Chief product officer", "Product lead", true]]);
  await edit(dir, "knowledge/people/maria-lopez.md", (a) => { a.facts = { role: "Product lead" }; });
  const agreed = await plan(dir, [row("Product lead")]);
  assert.deepEqual([agreed.withdrawn, agreed.corrections], [[{ proposal: second.id, reason: "BRAIN_CHANGED" }], []]);
});

test("a fixed correction applies your value with user-correction provenance; one whose value the brain changed since stays a question; a reference correction sets the id (cli §5.7)", async (context) => {
  const dir = await fixtureCopy(context);
  await edit(dir, "knowledge/people/maria-lopez.md", (a) => { a.notion_published = { Role: "Product Manager", "Brain ID": MARIA }; });
  await syncApply(dir, await plan(dir, [{ database: "people", page_id: MARIA_PAGE, last_edited: EDITED, properties: { "Brain ID": MARIA, Role: "Product lead" } }]));
  const proposal = (await waiting(dir))[0]!;
  const fixed = await decide(dir, [{ proposal: proposal.id, action: "fix", note: "a, but Head of product", fixes: [{ value: "Head of product" }], decided_at: NOW, decided_by: "chat" }]);
  assert.equal(fixed.code, 0, fixed.stdout);
  assert.equal(fixed.json.data.decisions[0].result, "applied");
  const maria = await attributes(dir, "knowledge/people/maria-lopez.md");
  assert.equal((maria.facts as Record<string, unknown>).role, "Head of product");
  assert.equal((maria.timeline as Array<Record<string, unknown>>).at(-1)!.source, `user-correction:${String(proposal.id)}`);
  assert.equal((maria.notion_published as Record<string, unknown>).Role, "Product lead");

  await published(dir);
  await syncApply(dir, await plan(dir, [projectRow({ Summary: "Edited in Notion." })]));
  const stale = (await waiting(dir)).find((entry) => entry.field === "summary")!;
  await edit(dir, PROJECT_PATH, (a) => { a.summary = "Changed by an ingest."; });
  const closed = await decide(dir, [{ proposal: stale.id, action: "approve", note: "accept all", decided_at: NOW, decided_by: "chat" }]);
  assert.deepEqual([closed.code, closed.json.data.decisions[0].result, closed.json.data.decisions[0].reason], [1, "failed", "VALUE_CHANGED"]);
  assert.deepEqual((await waiting(dir)).filter((entry) => entry.id === stale.id).map((entry) => [entry.status, entry.before, entry.after]), [["pending", "Changed by an ingest.", "Edited in Notion."]]);
  assert.equal((await attributes(dir, PROJECT_PATH)).summary, "Changed by an ingest.");
});

test("a correction's title names a withheld reference by its cite, never by its title (cli §5.14.3, eligibility.md §6)", async (context) => {
  const dir = await fixtureCopy(context);
  const input = "11111111-2222-4333-8444-555555555555";
  const live = "Globex is a prospect.";
  const secret = "Globex pays 95k a year.";
  const extract = (id: string, version: number, replaces: string | null, paragraphs: Array<[number, string]>) => serializeNewFile({
    id, type: "source", title: `Globex extract v${version}`, source_key: `notion:${input}`, kind: "minutes", extract: true, extract_of: input, extract_version: version,
    ...(replaces === null ? {} : { replaces }), transcript_hash: "a".repeat(64), selection: [{ id: "s1", kind: "summary", anchor: "x", decision: "include" }],
    passages: paragraphs.map(([n, text]) => ({ n, hash: passageHash(text), items: ["s1"] })), captured: "2026-12-01T10:00:00Z", created: "2026-12-01", updated: "2026-12-01",
  }, paragraphs.map(([n, text]) => `<!-- passage ¶${n} item s1 -->\n${text}\n`).join("\n"));
  await mkdir(join(dir, "sources/notion"), { recursive: true });
  await writeFile(join(dir, "sources/notion/2026-12-01-globex-extract-v1.md"), extract("src-ex1a3b4c", 1, null, [[1, live], [2, secret]]));
  const orgPage = "10000000-0000-4000-8000-0000000000f1";
  await writeFile(join(dir, "knowledge/orgs/globex.md"), serializeNewFile({
    id: "org-bbbb0001", type: "org", title: "Globex pays 95k", summary: "s", lifecycle: "reviewed", sources: ["src-ex1a3b4c"], lineage_cleared: [input], notion: orgPage, created: "2026-12-01", updated: "2026-12-01",
  }, `\n${live} ^[src-ex1a3b4c#¶1:${passageHash(live)}]\n${secret} ^[src-ex1a3b4c#¶2:${passageHash(secret)}]\n`));
  await writeFile(join(dir, "sources/notion/2026-12-01-globex-extract-v2.md"), extract("src-ex2a3b4c", 2, "src-ex1a3b4c", [[1, live]]));
  await mkdir(join(dir, "_suppressions"), { recursive: true });
  await writeFile(join(dir, "_suppressions", `${input}.json`), JSON.stringify({ input, records: [{ version: 2, passages: [{ extract_of: input, transcript_hash: "a".repeat(64), n: 2 }], full_copies: [], status: "active" }] }));
  await edit(dir, PROJECT_PATH, (a) => { a.notion_published = { Client: ["6f7a8b9c-0d1e-4f2a-9b3c-4d5e6f7a8b9c"], "Brain ID": PROJECT }; });

  const data = await plan(dir, [{ database: "projects", page_id: PROJECT_PAGE, last_edited: EDITED, properties: { "Brain ID": PROJECT, Client: [orgPage] } }]);
  assert.deepEqual(data.corrections.map((item: Record<string, unknown>) => [item.field, item.value, item.before]), [["client", "org-bbbb0001", "org-6d1f9z3k"]]);
  const applied = await syncApply(dir, data);
  assert.equal(applied.corrections[0].result, "written", JSON.stringify(applied.corrections));
  const proposal = (await waiting(dir)).find((entry) => entry.kind === "notion_correction")!;
  assert.equal(proposal.title, "Acme website: Client → org org-bbbb0001, title withheld: awaiting cleanup");
  assert.equal(JSON.stringify(proposal).includes("95k"), false);
});

test("apply refuses the retired corrections input, and proposal new refuses both kinds sync writes (cli §5.6, §5.7)", async (context) => {
  const dir = await fixtureCopy(context);
  const retired = await brain(["apply", "--brain", dir, "--now", NOW, "--input", await file(dir, { corrections: [{ target: MARIA, field: "facts.role", value: "Product lead", observed_at: EDITED }] }), "--json"]);
  assert.notEqual(retired.code, 0);
  assert.equal(retired.json.error.code, "INPUT_INVALID");
  assert.match(retired.stdout, /\/corrections/);
  for (const kind of ["notion_correction", "tracked_task"]) {
    const run = await brain(["proposal", "new", "--brain", dir, "--now", NOW, "--input", await file(dir, { proposals: [{ kind, title: "x", target: MARIA, why: "w", source: `notion:${MARIA_PAGE}` }] }), "--json"]);
    assert.equal(run.json.error?.code, "INPUT_INVALID", run.stdout);
    assert.match(run.stdout, /written only by brain sync apply/);
  }
});

test("a pending correction on one key holds Key Facts whole: a brain change to another key is not sent until you decide (cli §5.14.4)", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  await syncApply(dir, await plan(dir, [projectRow({ "Key Facts": "Budget: 80000 EUR · Launch date: 2027-03" })]));
  const correction = (await waiting(dir)).find((entry) => entry.kind === "notion_correction")!;
  assert.equal(correction.property, "Key Facts/launch_date");
  await edit(dir, PROJECT_PATH, (a) => { a.facts = { ...(a.facts as Record<string, unknown>), budget: "95000 EUR" }; });
  const held = await renderProject(dir);
  assert.ok(held === undefined || (!("Key Facts" in held.properties) && !("Key Facts" in held.published)), JSON.stringify(held));

  assert.equal((await decide(dir, [{ proposal: correction.id, action: "approve", note: "a", decided_at: NOW, decided_by: "chat" }])).json.data.decisions[0].result, "applied");
  const sent = await renderProject(dir);
  assert.equal(sent!.properties["Key Facts"]!.value, "Budget: 95000 EUR · Launch date: 2027-03");
});

const question = async (dir: string, ...flags: string[]) => (await brain(["sync", "edits", "--brain", dir, ...flags, "--json"])).json.data;
const answered = async (dir: string, list: string, decisions: unknown[]) => brain(["apply", "--brain", dir, "--now", NOW, "--input", await file(dir, { list, decisions }), "--json"]);
const speaks = async (dir: string, settings: string, notion?: string) => {
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  await writeFile(join(dir, "brain.json"), JSON.stringify({ ...config, settings: { ...config.settings, language: settings }, notion: { ...config.notion, ...(notion === undefined ? {} : { language: notion }) } }));
};
const summaryAndFacts = projectRow({ Summary: "Edited in\nNotion.", "Key Facts": "Budget: 95000 EUR · VAT rate: 21%" });

test("sync edits shows what waits in the user's language, with both values when both sides changed, and writes nothing (cli §5.14.24)", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  assert.deepEqual(await question(dir), { on: false, why: "NOT_ANSWERED", list: "", text: "", items: [], deleted: { text: "", items: [] }, offer: null });
  assert.equal((await brain(["sync", "edits", "--brain", dir])).stdout, "Nothing you changed in Notion waits.\n");
  await edit(dir, PROJECT_PATH, (a) => { a.facts = { ...(a.facts as Record<string, unknown>), budget: "90000 EUR" }; });
  await syncApply(dir, await plan(dir, [summaryAndFacts]));
  const before = await readFile(join(dir, PROJECT_PATH), "utf8");
  const asked = await question(dir);
  assert.match(asked.list, /^[0-9a-f]{16}$/);
  const lines = (text: string) => text.split("\n").slice(1, -1).map((line: string) => line.replace(/^ {2}[a-z]\) /, "")).sort();
  assert.deepEqual(lines(asked.text), [
    'Acme website · Budget: "90000 EUR" in your brain, "95000 EUR" in your Notion (both changed)',
    `Acme website · Summary: ${SUMMARY} → Edited in Notion.`,
    "Acme website · Vat rate: (new) → 21%",
  ]);
  assert.match(asked.text, /^3 corrections from Notion \(the brain can't tell who made them\):\n {2}a\) /);
  assert.match(asked.text, /\nAccept all, all except some, or reject\? What you accept goes into your brain; what you reject goes back, in your Notion, to what your brain has\.$/);
  assert.equal(asked.deleted.text, "Deleted in Notion:\n  a) Acme website · Launch date: 2027-02\nRemove it from the brain too, or put it back in Notion?");
  assert.deepEqual(asked.items.map((item: any) => [item.letter, item.target]), [["a", PROJECT], ["b", PROJECT], ["c", PROJECT]]);
  assert.deepEqual(asked.items.filter((item: any) => item.both).map((item: any) => item.property), ["Key Facts/budget"]);

  await speaks(dir, "es");
  const spanish = await question(dir);
  assert.equal(spanish.list, asked.list, "the same list in either language");
  assert.deepEqual(lines(spanish.text), [
    "Acme website · Budget: «90000 EUR» en tu cerebro, «95000 EUR» en tu Notion (cambiaron los dos)",
    `Acme website · Summary: ${SUMMARY} → Edited in Notion.`,
    "Acme website · Vat rate: (nuevo) → 21%",
  ]);
  assert.match(spanish.text, /^3 correcciones desde Notion .*\n[^]*\n¿Las aceptas todas, todas menos alguna, o las rechazas\? Lo que aceptes entra en tu cerebro; lo que rechaces vuelve, en tu Notion, a lo que tiene tu cerebro\.$/);
  assert.equal(spanish.deleted.text, "Borrado en Notion:\n  a) Acme website · Launch date: 2027-02\n¿Lo quito también del cerebro o lo devuelvo a Notion?");
  assert.equal(await readFile(join(dir, PROJECT_PATH), "utf8"), before);
});

test("beside other edits an emptied Summary keeps its own last words, and `items` marks it when its line isn't shown (cli §5.14.24)", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  const typed = Array.from({ length: 24 }, (_, n) => `Item ${n + 1}: ${n + 1}`).join(" · ");
  await syncApply(dir, await plan(dir, [projectRow({ Summary: null, "Key Facts": `${KEY_FACTS} · ${typed}` })]));
  const asked = await question(dir);
  assert.equal(asked.items.length, 25);
  assert.deepEqual(asked.items.filter((item: any) => item.emptied).map((item: any) => item.property), ["Summary"]);
  assert.match(closing(asked.text)!, /^Accept all, .* to what your brain has\. What can't stay empty goes back either way, unless you give me another\.$/);
  await speaks(dir, "es");
  assert.match(closing((await question(dir)).text)!, /^¿Las aceptas todas, .* a lo que tiene tu cerebro\. Lo que no puede quedarse vacío vuelve de todos modos, a no ser que me des otro\.$/);
});

test("more than ten edits show ten lines, and --all shows them all (cli §5.14.24)", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  const typed = Array.from({ length: 12 }, (_, n) => `Item ${n + 1}: ${n + 1}`).join(" · ");
  await syncApply(dir, await plan(dir, [projectRow({ "Key Facts": `${KEY_FACTS} · ${typed}` })]));
  const [short, whole] = [await question(dir), await question(dir, "--all")];
  assert.equal(short.text.split("\n").length, 13);
  assert.match(short.text, /\n {2}j\) .*\n {2}And 2 more: say "show me all"\.\nAccept all/);
  assert.match(whole.text, /\n {2}l\) .*\nAccept all/);
  assert.deepEqual([short.list, short.items.length], [whole.list, 12]);
});

test("a yes for a list that is no longer the one shown applies nothing and gives the new list (cli §5.7)", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  await syncApply(dir, await plan(dir, [projectRow({ Summary: "The first." })]));
  const { list, items } = await question(dir);
  await syncApply(dir, await plan(dir, [{ ...projectRow({ Summary: "The second." }), last_edited: "2026-12-10T08:30:00Z" }]));
  const yes = [{ proposal: items[0].proposal, action: "approve", decided_at: NOW, decided_by: "chat" }];
  const late = await answered(dir, list, yes);
  const now = await question(dir);
  assert.notEqual(now.list, list);
  assert.deepEqual([late.code, late.json.data], [1, { other_list: true, list: now.list, text: `What changed in your Notion isn't what you saw any more, so I did nothing. This is what waits now:\n\n${now.text}` }]);
  assert.equal((await attributes(dir, PROJECT_PATH)).summary, SUMMARY);
  await speaks(dir, "es");
  assert.match((await answered(dir, list, yes)).json.data.text, /^Lo que cambió en tu Notion ya no es lo que viste, así que no hice nada\. Esto es lo que espera ahora:\n\n1 corrección/);
  const taken = await answered(dir, now.list, yes);
  assert.deepEqual([taken.code, (await attributes(dir, PROJECT_PATH)).summary], [0, "The second."]);
  assert.equal((await answered(dir, now.list, yes)).json.data.text, "Lo que cambió en tu Notion ya no es lo que viste, así que no hice nada. Ahora no espera nada.");
  assert.equal((await brain(["apply", "--brain", dir, "--input", await file(dir, { list: 3, decisions: yes }), "--json"])).json.error.code, "INPUT_INVALID");
});

test("an answer about a value the brain changed since changes nothing, whatever the answer, and gives both values to ask again (cli §5.7)", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  await syncApply(dir, await plan(dir, [projectRow({ Summary: "Edited in Notion.", "Key Facts": "Launch date: 2027-02" })]));
  const [summary, budget] = await Promise.all(["summary", "facts.budget"].map(async (field) => (await waiting(dir)).find((entry) => entry.field === field)!.id));
  const says = async (proposal: unknown, action: string, more: object = {}) => {
    const run = await decide(dir, [{ proposal, action, ...more, decided_at: NOW, decided_by: "chat" }]);
    assert.deepEqual([run.code, run.json.data.decisions[0].result, run.json.data.decisions[0].reason], [1, "failed", "VALUE_CHANGED"], run.stdout);
    const kept = (await waiting(dir)).find((entry) => entry.id === proposal)!;
    assert.deepEqual([kept.status, kept.decision], ["pending", undefined]);
    return run.json.data.decisions[0].message;
  };
  const brainSays = (n: number) => edit(dir, PROJECT_PATH, (a) => { a.summary = `The brain's ${n}.`; });
  const sent = async () => { const item = await renderProject(dir); return item !== undefined && ("Summary" in item.properties || "Summary" in item.published); };
  await brainSays(1);
  assert.equal(await says(summary, "approve"), `Your brain changed this after I asked you, so I haven't touched it: Acme website · Summary is "The brain's 1." in your brain and "Edited in Notion." in your Notion. Which one stays: the one in your Notion, or the one in your brain?`);
  assert.equal(await sent(), false);
  await brainSays(2);
  await says(summary, "reject");
  assert.equal(await sent(), false);
  await brainSays(3);
  await says(summary, "fix", { note: "neither", fixes: [{ value: "Mine." }] });
  await brainSays(4);
  await speaks(dir, "es");
  assert.equal(await says(summary, "approve"), "Tu cerebro cambió esto después de que te pregunté, así que no toqué nada: Acme website · Summary es «The brain's 4.» en tu cerebro y «Edited in Notion.» en tu Notion. ¿Cuál se queda: el de tu Notion o el de tu cerebro?");
  assert.equal((await attributes(dir, PROJECT_PATH)).summary, "The brain's 4.");
  await edit(dir, PROJECT_PATH, (a) => { a.facts = { ...(a.facts as Record<string, unknown>), budget: "90000 EUR" }; });
  assert.equal(await says(budget, "approve"), "Tu cerebro cambió esto después de que te pregunté, así que no toqué nada: Acme website · Budget es «90000 EUR» en tu cerebro, y en Notion lo borraste. ¿Lo quito también del cerebro o lo devuelvo a Notion?");
  await speaks(dir, "en");
  await edit(dir, PROJECT_PATH, (a) => { a.facts = { ...(a.facts as Record<string, unknown>), budget: "91000 EUR" }; });
  assert.equal(await says(budget, "approve"), `Your brain changed this after I asked you, so I haven't touched it: Acme website · Budget is "91000 EUR" in your brain, and you deleted it in Notion. Remove it from the brain too, or put it back?`);
  const again = await decide(dir, [summary, budget].map((proposal) => ({ proposal, action: "approve", decided_at: NOW, decided_by: "chat" })));
  assert.deepEqual(again.json.data.decisions.map((item: any) => item.result), ["applied", "applied"], "asked again, the same yes is taken");
  assert.equal((await attributes(dir, PROJECT_PATH)).summary, "Edited in Notion.");
});

test("a value both sides changed waits as a question in a scheduled run too, and the rest of its row goes on (cli §5.14.2, §6.1)", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  await edit(dir, PROJECT_PATH, (a) => { a.summary = "The brain's."; });
  const data = await plan(dir, [projectRow({ Summary: "Edited in Notion.", Status: "On Hold" })]);
  assert.deepEqual(data.conflicts, []);
  const applied = await syncApply(dir, data, ["--skip-conflicted"]);
  assert.deepEqual([applied.corrections.map((item: any) => item.result), applied.updates.map((item: any) => item.result)], [["written"], ["applied"]]);
  assert.equal(((await attributes(dir, PROJECT_PATH)).notion_fields as Record<string, unknown>).status, "On Hold");
  assert.deepEqual((await question(dir)).items.map((item: any) => [item.property, item.both]), [["Summary", true]]);
});

test("an update says what Notion held for each property it sends, by the space's own names (cli §5.14.4)", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  await edit(dir, PROJECT_PATH, (a) => { a.summary = "The brain's."; });
  const item = await renderProject(dir) as Record<string, any>;
  assert.deepEqual(item.was, { Summary: SUMMARY });
  assert.ok(Object.keys(item.properties).some((name) => name !== "Last Synced" && !Object.hasOwn(item.was, name)), "one that was never recorded isn't in it");
  await speaks(dir, "en", "es");
  const spanish = await renderProject(dir) as Record<string, any>;
  assert.deepEqual(Object.values(spanish.was), [SUMMARY]);
  assert.ok(Object.keys(spanish.was).every((name) => name !== "Summary" && Object.hasOwn(spanish.properties, name)), JSON.stringify(spanish.was));
});

const closing = (text: string) => text.split("\n").at(-1);

test("one value alone: the question says what each answer keeps, never a bare yes or no (cli §5.14.24)", async (context) => {
  const dir = await fixtureCopy(context);
  await published(dir);
  await syncApply(dir, await plan(dir, [projectRow({ Summary: "Edited in Notion." })]));
  assert.equal(closing((await question(dir)).text), "Accept it, and your brain takes what is in your Notion, or reject it, and your Notion goes back to what your brain has?");
  await edit(dir, PROJECT_PATH, (a) => { a.summary = "The brain's."; });
  assert.equal(closing((await question(dir)).text), "Which one stays: the one in your Notion, or the one in your brain?");
  await speaks(dir, "es");
  assert.equal(closing((await question(dir)).text), "¿Cuál se queda: el de tu Notion o el de tu cerebro?");
  await edit(dir, PROJECT_PATH, (a) => { a.summary = SUMMARY; });
  assert.equal(closing((await question(dir)).text), "¿La aceptas, y tu cerebro toma lo que hay en tu Notion, o la rechazas, y tu Notion vuelve a lo que tiene tu cerebro?");
});

test("a Name, a Summary or a Why emptied in Notion is asked about, stays empty there until the answer, and never empties the brain (0191, cli §5.14.24)", async (context) => {
  const dir = await fixtureCopy(context);
  const GOAL = "goals/grow-consulting-to-10k-eur-per-month.md";
  const goal = await attributes(dir, GOAL);
  await edit(dir, GOAL, (a) => { a.notion_published = { Name: a.title, Why: a.why }; });
  await published(dir);
  const emptied = { database: "goals", page_id: goal.notion, last_edited: EDITED, properties: { "Brain ID": goal.id, Name: goal.title, Why: null } };
  const data = await plan(dir, [emptied, projectRow({ Name: "", Summary: null })]);
  assert.deepEqual([data.conflicts, data.ignored], [[], []]);
  await syncApply(dir, data, ["--skip-conflicted"]);
  const asked = await question(dir);
  assert.deepEqual(asked.items.map((item: any) => [item.property, item.emptied]).sort(), [["Name", true], ["Summary", true], ["Why", true]]);
  assert.equal(closing(asked.text), "Put them back in your Notion, or give me others?");
  await speaks(dir, "es");
  assert.equal(closing((await question(dir)).text), "¿Los devuelvo a tu Notion, o me das otros?");
  await speaks(dir, "en");
  assert.ok(asked.text.includes(`Acme website · Summary: "${SUMMARY}" in your brain, empty in your Notion (it can't stay empty, so I put it back unless you give me another)`), asked.text);
  await edit(dir, GOAL, (a) => { a.why = "The brain's why."; });
  const sent = async (id: unknown) => (await brain(["sync", "render", "--brain", dir, "--now", NOW, "--ids", String(id), "--json"])).json.data.items.flatMap((item: any) => Object.keys(item.properties));
  assert.deepEqual([(await sent(goal.id)).includes("Why"), (await sent(PROJECT)).some((name: string) => name === "Name" || name === "Summary")], [false, false]);

  const [why, name, summary] = ["why", "title", "summary"].map((field) => async () => (await waiting(dir)).find((entry) => entry.field === field)!.id);
  const answer = async (proposal: unknown, action: string, more: object = {}) => (await decide(dir, [{ proposal, action, ...more, decided_at: NOW, decided_by: "chat" }])).json.data.decisions[0];
  assert.deepEqual([(await answer(await why!(), "reject")).message], [`Your brain changed this after I asked you, so I haven't touched it: ${String(goal.title)} · Why is "The brain's why." in your brain, and you emptied it in Notion. It can't stay empty: put it back, or give me another?`]);
  const yes = await answer(await why!(), "approve");
  assert.deepEqual([yes.result, yes.reason, yes.message], ["failed", "CANT_STAY_EMPTY", `${String(goal.title)} · Why can't stay empty, so I haven't touched it. Put "The brain's why." back in your Notion, or give me another?`]);
  assert.equal((await answer(await why!(), "reject")).result, "closed");
  assert.ok((await sent(goal.id)).includes("Why"), "a no puts it back at the next publication");
  assert.equal((await answer(await name!(), "fix", { note: "another", fixes: [{ value: "Acme site" }] })).result, "applied");
  assert.equal(closing((await question(dir)).text), "Put it back in your Notion, or give me another?");
  await speaks(dir, "es");
  const spanish = await question(dir);
  assert.deepEqual([spanish.text.includes("(no puede quedarse vacío, así que lo devuelvo, a no ser que me des otro)"), closing(spanish.text)], [true, "¿Lo devuelvo a tu Notion, o me das otro?"]);
  assert.match((await answer(await summary!(), "approve")).message, /^Acme site · Summary no puede quedarse vacío, así que no toqué nada\. ¿Devuelvo «Rebuild .*» a tu Notion, o me das otro\?$/);
  assert.deepEqual([(await attributes(dir, PROJECT_PATH)).title, (await attributes(dir, PROJECT_PATH)).summary], ["Acme site", SUMMARY]);
});
