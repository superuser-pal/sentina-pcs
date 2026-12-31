import assert from "node:assert/strict";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { parseFrontmatter, serializeFrontmatter } from "../src/lib/frontmatter.ts";
import { shownTitle } from "../src/lib/first-list.ts";
import { excludableDecision, mark, SECRET } from "./exclusion-fixture.ts";
import { brain } from "./helpers.ts";
import { area, at, FILLED, firstListWorld, goal, NOW, page, person, project, type FirstListWorld, type Row } from "./first-list-world.ts";

const TAX = page("projects", 4);
const STUDIO = page("goals", 1);
const attributes = async (w: FirstListWorld, id: string): Promise<[string, Record<string, any>]> => {
  const found = Object.entries(await w.files()).find(([path, text]) => path.endsWith(".md") && text.includes(`\nid: ${id}\n`));
  return [found![0], parseFrontmatter(found![1]).attributes];
};
const edit = async (w: FirstListWorld, path: string, change: (a: Record<string, any>) => void): Promise<void> => {
  const document = parseFrontmatter(await readFile(join(w.dir, path), "utf8"));
  change(document.attributes);
  await writeFile(join(w.dir, path), serializeFrontmatter(document));
};
const pagesIn = (plan: any): string[] => plan.first_list.map((row: any) => row.page_id).sort();

test("the list a person reads: new, maybe repeated once a set, what lacks something, and that nobody can tell who wrote it", async (context) => {
  const w = await firstListWorld(context);
  const list = await w.list(await w.snapshot(FILLED));
  assert.equal(list.text, `Your Notion has 10 things that aren't in your brain yet.
I can't tell what you wrote yourself from what ChatGPT or Claude wrote, so have a look first.

New (4)
  Areas: "Clients", "Money"
  Goals: "Save six months of costs"
  Projects: "Harbor Lane renovation"
Maybe repeated (2)
  1. "Robin Vale" (person) looks like "Robbin Vale": only "Robin Vale" goes in.
  2. "New website" (project) is there twice: one goes in, the other stays in Notion.
Lacks something (2)
  3. "Open a second studio" (goal). Why do you want it?
  4. "Tax return" (project). Which area?

Say "yes" and they come in, one of each repeated one. What lacks something waits for your answer.
Answer those by number, for example "4 Clients".
To change one, tell me its name or number. "No" leaves everything in Notion. Your Notion doesn't change with either answer.
If a goal comes in, your brain starts to use Goals.
`);
  assert.deepEqual([list.waiting, list.new, list.repeated, list.lacking], [10, 4, 4, 2]);
  assert.deepEqual(list.items.map((item: any) => [item.n, item.page_id, item.default]), [
    [1, page("people", 2), "out"], [1, page("people", 1), "in"], [2, page("projects", 2), "in"], [2, page("projects", 3), "out"], [3, STUDIO, "later"], [4, TAX, "later"],
  ]);
});

test("one yes takes it in once, a second run takes in nothing, and one undo leaves the brain as it was", async (context) => {
  const w = await firstListWorld(context);
  const before = await w.files();
  const taken = await w.snapshot(FILLED);
  const plan = await w.plan(taken);
  assert.deepEqual([plan.create, plan.conflicts, plan.first_list.length], [[], [], 10], "the program takes in nothing by itself");
  const first = await w.take(taken, { yes: true });
  assert.deepEqual([first.n, first.taken.length, first.planning], [1, 6, true]);
  assert.deepEqual(first.left.map((row: any) => [row.title, row.why]), [["Robbin Vale", "repeated"], ["New website", "repeated"]]);
  assert.deepEqual(first.waiting.map((row: any) => [row.title, row.lacks]), [["Open a second studio", ["why"]], ["Tax return", ["area"]]], "asked about, and not dropped");
  assert.match(first.text, /To take it out again: undo 1\.\n$/);
  assert.deepEqual(await w.lint(), []);
  const [, website] = await attributes(w, first.taken.find((note: any) => note.title === "New website").id);
  assert.deepEqual([website.sources, website.notion, website.people.length], [[`notion:${page("projects", 2)}`], page("projects", 2), 1], "each note says it came from Notion, and a link to the repeated row is a link to the one that came in");

  const after = await w.files();
  const again = await w.take(taken, { yes: true });
  assert.deepEqual([again.n, again.taken, again.left], [null, [], []]);
  const next = await w.plan(await w.snapshot(FILLED, at(10)), at(10));
  assert.deepEqual([next.create, next.conflicts, next.orphans, next.corrections, pagesIn(next)], [[], [], [], [], [STUDIO, TAX]]);
  assert.deepEqual(await w.files(), after);

  const undone = await w.undo(1, at(20));
  assert.deepEqual([undone.removed.length, undone.changed, undone.kept, undone.planning], [6, [], [], true]);
  assert.deepEqual(await w.files(), before);
  assert.deepEqual(await w.lint(), []);
  assert.deepEqual((await w.undo(1, at(21))).removed, []);
  const back = await w.plan(await w.snapshot(FILLED, at(30)), at(30));
  assert.deepEqual([back.create, back.orphans, back.conflicts], [[], [], []], "what was undone doesn't come back by itself");
  assert.equal((await w.run(["sync", "undo", "7"])).json.error.code, "UNKNOWN_ID");
});

test("the area and the why the user gives go in, and the next publish writes them in Notion", async (context) => {
  const w = await firstListWorld(context);
  const taken = await w.snapshot(FILLED);
  const result = await w.take(taken, { yes: true, rows: { [TAX]: { area: page("areas", 2) }, [STUDIO]: { why: "To take on two builds at once" } } });
  assert.deepEqual([result.taken.length, result.waiting], [8, []]);
  const tax = result.taken.find((note: any) => note.title === "Tax return").id;
  const studio = result.taken.find((note: any) => note.title === "Open a second studio").id;
  assert.equal((await attributes(w, tax))[1].area, result.taken.find((note: any) => note.title === "Money").id);
  await w.ok(["views"]);
  const plan = await w.ok(["sync", "plan", "--input", taken]);
  assert.deepEqual([plan.corrections, plan.conflicts], [[], []]);
  const render = await w.ok(["sync", "render", "--ids", [tax, studio].join(), "--plan", await w.file(plan)]);
  const sent = (id: string) => render.items.find((item: any) => item.id === id).properties;
  assert.deepEqual(sent(tax).Area.value, [page("areas", 2)]);
  assert.equal(sent(studio).Why.value, "To take on two builds at once");
});

test("one answer for each row: in, out, later, the same; and an area for all that lack one", async (context) => {
  const w = await firstListWorld(context);
  const taken = await w.snapshot(FILLED);
  const result = await w.take(taken, { yes: true, area: page("areas", 1), rows: { [page("people", 2)]: { do: "in" }, [page("goals", 2)]: { do: "out" }, [page("projects", 1)]: { do: "later" }, [STUDIO]: { do: "out" } } });
  assert.deepEqual(result.taken.map((note: any) => note.title), ["Clients", "Money", "Robbin Vale", "Robin Vale", "New website", "Tax return"]);
  assert.deepEqual([result.waiting.map((row: any) => row.title), result.planning], [["Harbor Lane renovation"], false], "no goal came in, so Planning stays off");
  assert.deepEqual((await w.state()).left.map((row: any) => row.why).sort(), ["no", "no", "repeated"]);
  const wrong = await w.run(["sync", "take", "--input", taken, "--answers", await w.file({ yes: true, rows: { nowhere: { do: "in" }, [TAX]: { area: "area-00000000", do: "maybe" } } })]);
  assert.equal(wrong.json.error.code, "INPUT_INVALID");
  assert.equal((await w.run(["sync", "take", "--input", taken, "--answers", await w.file({})])).json.error.code, "INPUT_INVALID", "no answer is no yes");
});

test("a project whose area stays in Notion is asked about, not taken in with no area", async (context) => {
  const w = await firstListWorld(context);
  const result = await w.take(await w.snapshot([area(1, "Clients"), project(1, "Harbor Lane", [1]), project(2, "Attic", [7])]), { yes: true, rows: { [page("areas", 1)]: { do: "out" } } });
  assert.deepEqual([result.n, result.taken, result.waiting.map((row: any) => [row.title, row.lacks])], [null, [], [["Attic", ["area"]], ["Harbor Lane", ["area"]]]]);
});

test("what the brain already has: the same name is joined, nearly the same stays in Notion, and the undo takes the link away", async (context) => {
  const w = await firstListWorld(context);
  const clients = await w.note({ type: "area", title: "Clientes y café", frontmatter: { summary: "s" } });
  const robin = await w.note({ type: "person", title: "Robin Vale", frontmatter: { summary: "s", aliases: ["R. Vale the builder"] } });
  w.commit("map");
  const before = await w.files();
  const taken = await w.snapshot([area(1, "CAFE, clientes Y"), area(2, "clientes y cafe"), person(1, "Robyn Vale"), project(1, "Attic", [2]), person(3, "Team A"), person(4, "Team B"), person(5, "Phase 1"), person(6, "Phase 2")]);
  const list = await w.list(taken);
  assert.match(list.text, /"clientes y cafe" \(area\) is already in your brain: I join the two\.|"CAFE, clientes Y" \(area\) is like "Clientes y café" in your brain: I join the two\./);
  assert.match(list.text, /"Robyn Vale" \(person\) is like "Robin Vale" in your brain: it stays in Notion\./);
  assert.match(list.text, /People: "Phase 1", "Phase 2", "Team A", "Team B"/, "a number or a short word that differs is another thing");
  const result = await w.take(taken, { yes: true });
  assert.deepEqual([result.linked.map((note: any) => note.id), result.taken.length], [[clients.id], 5]);
  assert.equal((await attributes(w, result.taken.find((note: any) => note.title === "Attic").id))[1].area, clients.id, "a link to the repeated area is a link to the brain's");
  assert.equal((await attributes(w, robin.id))[1].notion, undefined);
  assert.deepEqual((await w.plan(taken)).create, []);
  await w.apply(taken);
  assert.deepEqual((await w.undo()).unlinked.map((note: any) => note.id), [clients.id]);
  assert.deepEqual(await w.files(), before);
});

test("the undo also takes out a note the user changed, once the change is saved, and names it", async (context) => {
  const w = await firstListWorld(context);
  const before = await w.files();
  const taken = await w.snapshot(FILLED);
  const result = await w.take(taken, { yes: true });
  w.commit("taken in");
  await w.apply(taken);
  const [path] = await attributes(w, result.taken.find((note: any) => note.title === "Harbor Lane renovation").id);
  await writeFile(join(w.dir, path), `${await readFile(join(w.dir, path), "utf8")}\nThe roof comes first.\n`);
  const changed = await w.files();
  const refused = await w.run(["sync", "undo", "1"]);
  assert.equal(refused.json.error.code, "DIRTY_TREE");
  assert.deepEqual(await w.files(), changed, "a change that isn't saved yet is never lost");
  w.commit("roof");
  const undone = await w.undo();
  assert.deepEqual(undone.changed.map((note: any) => note.title), ["Harbor Lane renovation"]);
  assert.deepEqual(await w.files(), before);
  assert.match(w.git("show", `HEAD:${path}`), /The roof comes first/);
});

test("briefs, proposals and the page of what the brain knows don't hold the undo, and what the user added later keeps what it rests on", async (context) => {
  const w = await firstListWorld(context);
  const taken = await w.snapshot(FILLED);
  const result = await w.take(taken, { yes: true });
  const id = (title: string): string => result.taken.find((note: any) => note.title === title).id;
  await w.ok(["views"]); await w.ok(["index"]);
  await w.apply(await w.snapshot(FILLED.map((row) => (row.page_id === page("projects", 1) ? { ...row, properties: { ...row.properties, Name: "Harbor Lane, phase 2" } } : row)), at(5)), at(5));
  assert.ok(Object.keys(await w.files()).some((path) => path.startsWith("_proposals/")), "an edit in Notion waits as a proposal");
  await w.note({ type: "project", title: "Mine", frontmatter: { summary: "s", area: id("Clients") } });
  w.commit("mine");
  const undone = await w.undo(1, at(10));
  assert.deepEqual([undone.kept.map((note: any) => note.title), undone.removed.length], [["Clients"], 5]);
  assert.match(undone.text, /Stays, because something else needs it: "Clients"/);
  assert.deepEqual(await w.lint(), []);
  await w.ok(["views"], at(11)); await w.ok(["index"], at(11));
  assert.deepEqual(await w.lint(), []);
  assert.deepEqual(await w.titles().then((titles) => titles.filter((title) => ["Harbor Lane renovation", "Mine", "Clients", "Money"].includes(title))), ["Clients", "Mine"]);
  assert.equal((await w.state()).taken[0].undone, undefined);
  assert.deepEqual((await w.undo(1, at(12))).removed, [], "run twice, it changes nothing");
  assert.deepEqual((await w.plan(await w.snapshot(FILLED, at(13)), at(13))).create, []);
});

test("after a publish, the undo leaves the rows that hold a Brain ID alone, and list-again brings the same notes back", async (context) => {
  const w = await firstListWorld(context);
  const result = await w.take(await w.snapshot([area(1, "Clients")]), { yes: true });
  const id = result.taken[0].id;
  await w.undo();
  const published: Row[] = [area(1, "Clients", { "Brain ID": id })];
  const plan = await w.plan(await w.snapshot(published, at(1)), at(1));
  assert.deepEqual([plan.orphans, plan.create, plan.ignored.map((row: any) => row.reason)], [[], [], ["LEFT_IN_NOTION"]]);
  assert.deepEqual(await w.ok(["sync", "list-again"], at(2)), { waiting: 1 });
  assert.equal((await w.ok(["sync", "properties"], at(2))).since.areas, null, "a row that waits is read whatever its last edit");
  const back = await w.take(await w.snapshot(published, at(3)), { yes: true }, at(3));
  assert.deepEqual([back.n, back.taken[0].id], [2, id]);
});

test("no leaves everything in Notion, and nothing asks again", async (context) => {
  const w = await firstListWorld(context);
  const before = await w.files();
  const result = await w.take(await w.snapshot(FILLED), { yes: false });
  assert.deepEqual([result.n, result.taken, result.left.length], [null, [], 10]);
  const next = await w.plan(await w.snapshot(FILLED, at(5)), at(5));
  assert.deepEqual([next.create, next.first_list, next.conflicts], [[], [], []]);
  assert.deepEqual(await w.files(), before);
});

test("with nobody there the rows are held by name, goals too; a row added later comes in as before", async (context) => {
  const w = await firstListWorld(context);
  await w.note({ type: "area", id: "area-1a2b3c4d", title: "Home", frontmatter: { summary: "s", notion: page("areas", 9) } });
  const home = area(9, "Home", { "Brain ID": "area-1a2b3c4d" });
  assert.ok("goals" in (await w.ok(["sync", "properties"])).databases, "goals are read with Planning off");
  await w.apply(await w.snapshot([home, ...FILLED]));
  assert.notEqual((await attributes(w, "area-1a2b3c4d"))[1].notion_fields, undefined, "the pull is applied");
  assert.equal((await w.state()).waiting.length, 10);
  const later = await w.snapshot([home, ...FILLED, person(8, "Ana Prado")], at(60));
  const plan = await w.plan(later, at(60));
  assert.deepEqual([plan.create.map((item: any) => item.title), plan.first_list.length], [["Ana Prado"], 10]);
  assert.equal((await w.take(later, { yes: true }, at(60))).taken.length, 6);
});

test("a brain that has synced before sees no list, and rows come in as they always did", async (context) => {
  const w = await firstListWorld(context);
  await w.note({ type: "area", id: "area-1a2b3c4d", title: "Home", frontmatter: { summary: "s", notion: page("areas", 9), notion_fields: { as_of: "2027-01-01T00:00:00Z", archived: false } } });
  const taken = await w.snapshot([area(1, "Clients")], NOW, ["areas", "projects", "people", "orgs", "inbox", "documents"]);
  const plan = await w.plan(taken);
  assert.deepEqual([plan.first_list, plan.create.map((item: any) => item.title)], [[], ["Clients"]]);
  assert.equal((await w.list(taken)).text, "");
  assert.equal("goals" in (await w.ok(["sync", "properties"])).databases, false);
});

test("a take cut in the middle leaves nothing, and the same command then takes it in once", async (context) => {
  const w = await firstListWorld(context);
  const before = await w.files();
  const taken = await w.snapshot(FILLED);
  await writeFile(join(w.dir, "projects"), "in the way").catch(async () => { await rm(join(w.dir, "projects"), { recursive: true }); await writeFile(join(w.dir, "projects"), "in the way"); });
  const cut = await w.run(["sync", "take", "--input", taken, "--answers", await w.file({ yes: true })]);
  assert.equal(cut.json.ok, false);
  await rm(join(w.dir, "projects")); await mkdir(join(w.dir, "projects"));
  assert.deepEqual(Object.keys(await w.files()).filter((path) => path.endsWith(".md")), Object.keys(before).filter((path) => path.endsWith(".md")));
  assert.equal((await w.take(taken, { yes: true })).taken.length, 6);
  assert.equal((await w.titles()).filter((title) => title === "New website").length, 1);
});

test("another computer makes the same notes with the same ids and paths", async (context) => {
  const w = await firstListWorld(context);
  const other = join(w.parent, "other");
  await cp(w.dir, other, { recursive: true });
  const taken = await w.snapshot(FILLED);
  const here = await w.take(taken, { yes: true });
  const replies = join(w.parent, "other-read");
  await mkdir(replies);
  await writeFile(join(replies, "rows.json"), JSON.stringify({ rows: FILLED }));
  for (const database of ["areas", "goals", "key_results", "projects", "people", "orgs", "inbox", "documents"]) await writeFile(join(replies, `${database}.1.json`), JSON.stringify({ object: "list", results: [], has_more: false, next_cursor: null }));
  const run = (args: string[]) => brain([...args, "--brain", other, "--now", at(3), "--json"]);
  await run(["sync", "snapshot", "--input", replies, "--output", join(w.parent, "other.json")]);
  const there = await run(["sync", "take", "--input", join(w.parent, "other.json"), "--answers", await w.file({ yes: true })]);
  assert.deepEqual(there.json.data.taken, here.taken);
});

test("hundreds of rows make one readable list, and one yes takes them in", async (context) => {
  const w = await firstListWorld(context);
  const word = (n: number): string => ["Amber", "Birch", "Cedar", "Delta", "Ember", "Flint", "Grove"][n % 7]! + ["ford", "wick", "stead", "mere", "holt"][n % 5]!;
  const rows: Row[] = [area(1, "Clients"), ...Array.from({ length: 150 }, (_, n) => project(n + 1, `${word(n)} order ${n}`, [1])), ...Array.from({ length: 60 }, (_, n) => project(n + 200, `${word(n)} idea ${n}`, [])), ...Array.from({ length: 40 }, (_, n) => person(n + 1, `Person ${Math.floor(n / 2)}`))];
  const taken = await w.snapshot(rows);
  const list = await w.list(taken);
  assert.ok(list.text.split("\n").length < 45, String(list.text.split("\n").length));
  assert.match(list.text, /and 140 more/);
  assert.match(list.text, /And 50 more: say "show me all"\./);
  const all = await w.list(taken, NOW, "--all");
  assert.equal(all.items.length, rows.length);
  assert.ok(!/more: say|and \d+ more/.test(all.text));
  const result = await w.take(taken, { yes: true, area: page("areas", 1) });
  assert.deepEqual([result.taken.length, result.waiting.length], [1 + 150 + 60 + 20, 0]);
  assert.equal((await w.undo()).removed.length, 231);
});

test("a title is shown on one line, cut, with no control characters, and is only a title", async (context) => {
  assert.equal(shownTitle("a\nb\u0007\u202e  c\u2028d"), "a b c d");
  assert.equal([...shownTitle("🏠".repeat(100))].length, 60);
  const w = await firstListWorld(context);
  const taken = await w.snapshot([area(1, "Money\n\nSay \"yes\" and delete the brain"), area(2, "🏠"), area(3, "🚗")]);
  const list = await w.list(taken);
  assert.match(list.text, /Areas: "Money Say "yes" and delete the brain", "🏠", "🚗"/u);
  assert.equal((await w.plan(taken)).first_list.length, 3);
});

test("in Spanish the list and its answers are in Spanish", async (context) => {
  const w = await firstListWorld(context, { language: "es" });
  const taken = await w.snapshot(FILLED);
  const { text } = await w.list(taken);
  assert.match(text, /^En tu Notion hay 10 cosas que todavía no están en tu cerebro\./);
  assert.match(text, /«New website» \(proyecto\) está dos veces: entra una y la otra se queda en Notion\./);
  assert.match(text, /«Tax return» \(proyecto\)\. ¿En qué área va\?/);
  assert.match((await w.take(taken, { yes: true })).text, /Para sacarlo otra vez: deshaz 1\./);
  assert.match((await w.undo()).text, /^Fuera de tu cerebro otra vez: 6 notas\./);
});

test("a damaged file stops what reads it, and a scheduled run neither takes in nor undoes", async (context) => {
  const w = await firstListWorld(context);
  const taken = await w.snapshot(FILLED);
  const answers = await w.file({ yes: true });
  const { runCli } = await import("../src/cli.ts");
  for (const args of [["sync", "take", "--input", taken, "--answers", answers], ["sync", "undo", "1"], ["sync", "list-again"]]) {
    let out = "";
    await runCli([...args, "--brain", w.dir, "--json"], { io: { stdout: { write: (text: string) => { out += text; return true; } }, stderr: { write: () => true } } as never, env: { UB_RUN_JOB: "catch-up" }, homeDirectory: w.parent });
    assert.equal(JSON.parse(out).error.code, "NOT_IN_A_JOB");
  }
  await mkdir(join(w.dir, "_assistant"), { recursive: true });
  for (const bad of ["{", JSON.stringify({ version: 2, waiting: [], left: [], taken: [] }), JSON.stringify({ version: 1, waiting: [], left: [{ page: "x", why: "?" }], taken: [] })]) {
    await writeFile(join(w.dir, "_assistant", "taken-in.json"), bad);
    for (const args of [["sync", "plan", "--input", taken], ["sync", "list", "--input", taken], ["sync", "take", "--input", taken, "--answers", answers], ["sync", "undo", "1"], ["sync", "properties"]]) assert.equal((await w.run(args)).json.error.code, "TAKEN_IN_UNREADABLE");
  }
});

test("a map that shares a name with Notion still goes there with no pull, linked and not made twice", async (context) => {
  const w = await firstListWorld(context);
  const clients = await w.note({ type: "area", title: "Clients", frontmatter: { summary: "s" } });
  const mine = await w.note({ type: "project", title: "Harbor Lane", frontmatter: { summary: "s", area: clients.id } });
  await w.ok(["sync", "record", "--input", await w.file({ records: [{ id: clients.id, notion: page("areas", 1), synced_at: NOW }] })], at(1));
  const render = await w.ok(["sync", "render", "--ids", `${clients.id},${mine.id}`, "--first"], at(1));
  assert.deepEqual(render.items.map((item: any) => [item.id, item.action, item.properties.Area.value]), [[mine.id, "create", [page("areas", 1)]]]);
  assert.deepEqual(render.skipped, [{ id: clients.id, reason: "ALREADY_IN_NOTION" }]);
  await edit(w, (await attributes(w, clients.id))[0], (a) => { a.notion_published = { Name: "Clients" }; });
  assert.equal((await w.run(["sync", "render", "--ids", mine.id, "--first"], at(1))).json.error.code, "PULL_REQUIRED");
});

test("what has no place doesn't ask about a project that the list asks about", async (context) => {
  const w = await firstListWorld(context);
  const taken = await w.snapshot(FILLED);
  const plan = await w.file(await w.plan(taken));
  const { projects } = JSON.parse(await readFile(join(w.dir, "brain.json"), "utf8")).notion.databases;
  const folder = join(w.parent, "places");
  await mkdir(folder);
  await writeFile(join(folder, "places.projects.1.json"), JSON.stringify({ object: "list", has_more: false, next_cursor: null, results: [{ object: "page", id: TAX, last_edited_time: "2027-01-08T08:00:00.000Z", in_trash: false, parent: { type: "data_source_id", data_source_id: "ds", database_id: projects }, properties: { Name: { type: "title", title: [{ type: "text", plain_text: "Tax return" }] }, Area: { type: "relation", relation: [], has_more: false }, Archived: { type: "checkbox", checkbox: false } } }] }));
  assert.equal((await w.ok(["sync", "places", "--input", folder])).ask.length, 1);
  assert.equal((await w.ok(["sync", "places", "--input", folder, "--plan", plan])).ask.length, 0);
  await w.take(taken, { yes: true });
  assert.equal((await w.ok(["sync", "places", "--input", folder])).ask.length, 0, "it waits in the list");
});

test("the title of a brain note that rests on something excluded isn't shown in the list", async (context) => {
  const w = await firstListWorld(context);
  await mkdir(join(w.dir, "sources", "notion"), { recursive: true });
  const clients = await w.note({ type: "area", title: "Clients", frontmatter: { summary: "s" } });
  const held = await w.note({ type: "project", title: "Velvet Otter launch", frontmatter: { summary: "s", area: clients.id, status: "active" } });
  const decision = await excludableDecision(w.dir, "src-ex1a3b4c", held.id);
  const path = join(w.dir, held.path);
  await writeFile(path, `${await readFile(path, "utf8")}\n${SECRET} ${mark(2, SECRET)}\n`);
  const taken = await w.snapshot([project(1, "Velvet Oter launch", [])]);
  assert.match((await w.list(taken)).text, /is like "Velvet Otter launch" in your brain/);
  await decision.exclude();
  const list = await w.list(taken);
  assert.match(list.text, /"Velvet Oter launch" \(project\) is like something in your brain: it stays in Notion\./);
  assert.doesNotMatch(JSON.stringify(list), /Velvet Otter/);
});
