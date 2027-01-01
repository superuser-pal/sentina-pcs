import assert from "node:assert/strict";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { existsSync } from "node:fs";
import { test } from "node:test";

import { parseFrontmatter, serializeFrontmatter } from "../src/lib/frontmatter.ts";
import { shownTitle } from "../src/lib/first-list.ts";
import { excludableDecision, mark, SECRET } from "./exclusion-fixture.ts";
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

const ROBIN = page("people", 1);
const ROBBIN = page("people", 2);
const byTitle = (items: any[], title: string): any => items.find((item) => item.title === title);
const markdownOf = (files: Record<string, string>): string[] => Object.keys(files).filter((path) => path.endsWith(".md"));
const sentOf = async (w: FirstListWorld, taken: string, now = NOW): Promise<any[]> => (await w.ok(["sync", "render", "--changed", "--plan", await w.file(await w.plan(taken, now))], now)).items;

test("the list a person reads: new, there twice, the same or two, what lacks something, and that nobody can tell who wrote it", async (context) => {
  const w = await firstListWorld(context);
  const list = await w.list(await w.snapshot(FILLED));
  assert.equal(list.text, `Your Notion has 10 things that aren't in your brain yet.
I can't tell what you wrote yourself from what ChatGPT or Claude wrote, so have a look first.

New (4)
  Areas: "Clients", "Money"
  Goals: "Save six months of costs"
  Projects: "Harbor Lane renovation"
There twice (1)
  1. "New website" (project) is there twice: one goes in, the other stays in Notion.
The same, or two different? (1)
  2. "Robbin Vale" and "Robin Vale" (person)
Lacks something (2)
  3. "Open a second studio" (goal). Why do you want it?
  4. "Tax return" (project). Which area?

Say "yes" and what is new and one of each that is there twice come in. The rest waits for your answers.
Answer the others by number, for example "2 the same", "2 different" or "4 Clients".
To change one, tell me its name or number. "No" leaves everything in Notion. Your Notion doesn't change with either answer.
If a goal comes in, your brain starts to use Goals.
`);
  assert.deepEqual([list.waiting, list.new, list.same_name, list.near_name, list.lacking, list.too_long], [10, 4, 1, 1, 2, 0]);
  assert.deepEqual(list.items.map((item: any) => [item.n, item.kind, item.rows.map((row: any) => [row.page_id, row.default])]), [
    [1, "same_name", [[page("projects", 2), "in"], [page("projects", 3), "out"]]], [2, "near_name", [[ROBBIN, "later"], [ROBIN, "later"]]], [3, "lacks", [[STUDIO, "later"]]], [4, "lacks", [[TAX, "later"]]],
  ]);
});

test("one yes takes it in once, a second run takes in nothing, and one undo leaves the brain as it was", async (context) => {
  const w = await firstListWorld(context);
  const before = await w.files();
  const taken = await w.snapshot(FILLED);
  const plan = await w.plan(taken);
  assert.deepEqual([plan.create, plan.conflicts, plan.first_list.length], [[], [], 10], "the program takes in nothing by itself");
  const yes = await w.answers(taken, { yes: true });
  const first = await w.take(taken, { yes: true });
  assert.deepEqual([first.n, first.taken.length, first.planning], [1, 5, true]);
  assert.deepEqual(first.left.map((row: any) => [row.title, row.why]), [["New website", "repeated"]]);
  assert.deepEqual(first.waiting.map((row: any) => [row.title, row.lacks]), [["Open a second studio", ["why"]], ["Robbin Vale", []], ["Robin Vale", []], ["Tax return", ["area"]]], "asked about, and not dropped");
  assert.match(first.text, /To take it out again: undo 1\.\n$/);
  assert.deepEqual(await w.lint(), []);
  const [, website] = await attributes(w, first.taken.find((note: any) => note.title === "New website").id);
  assert.deepEqual([website.sources, website.notion, website.people, website.notion_published.People], [[`notion:${page("projects", 2)}`], page("projects", 2), [], null], "each note says it came from Notion, and a link to a row that waits is held");

  const after = await w.files();
  const again = await w.take(taken, { yes: true });
  assert.deepEqual([again.n, again.taken, again.left], [null, [], []]);
  const old = await w.run(["sync", "take", "--input", taken, "--answers", yes]);
  assert.deepEqual([old.code, old.json.data.other_list], [1, true], "the same command run again takes nothing");
  const next = await w.plan(await w.snapshot(FILLED, at(10)), at(10));
  assert.deepEqual([next.create, next.conflicts, next.orphans, next.corrections, pagesIn(next)], [[], [], [], [], [STUDIO, TAX, ROBIN, ROBBIN].sort()]);
  assert.deepEqual(await w.files(), after);

  const undone = await w.undo(1, at(20));
  assert.deepEqual([undone.removed.length, undone.changed, undone.kept, undone.planning], [5, [], [], true]);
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
  assert.deepEqual([result.taken.length, result.waiting.length], [7, 2]);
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
  const result = await w.take(taken, { yes: true, area: page("areas", 1), pairs: { 2: "different" }, rows: { [page("goals", 2)]: { do: "out" }, [page("projects", 1)]: { do: "later" }, [STUDIO]: { do: "out" } } });
  assert.deepEqual(result.taken.map((note: any) => note.title), ["Clients", "Money", "Robbin Vale", "Robin Vale", "New website", "Tax return"]);
  assert.deepEqual([result.waiting.map((row: any) => row.title), result.planning], [["Harbor Lane renovation"], false], "no goal came in, so Planning stays off");
  assert.deepEqual((await w.state()).left.map((row: any) => row.why).sort(), ["no", "no", "repeated"]);
  const wrong = await w.run(["sync", "take", "--input", taken, "--answers", await w.file({ yes: true, pairs: { 9: "maybe" }, rows: { nowhere: { do: "in" }, [TAX]: { area: "area-00000000", do: "maybe" } } })]);
  assert.equal(wrong.json.error.code, "INPUT_INVALID");
  assert.equal((await w.run(["sync", "take", "--input", taken, "--answers", await w.file({})])).json.error.code, "INPUT_INVALID", "no answer is no yes");
});

test("a project whose area stays in Notion is asked about, not taken in with no area", async (context) => {
  const w = await firstListWorld(context);
  const result = await w.take(await w.snapshot([area(1, "Clients"), project(1, "Harbor Lane", [1]), project(2, "Attic", [7])]), { yes: true, rows: { [page("areas", 1)]: { do: "out" } } });
  assert.deepEqual([result.n, result.taken, result.waiting.map((row: any) => [row.title, row.lacks])], [null, [], [["Attic", ["area"]], ["Harbor Lane", ["area"]]]]);
});

test("what the brain already has: the same name is joined, a near one is a question, and the undo takes the link away", async (context) => {
  const w = await firstListWorld(context);
  const clients = await w.note({ type: "area", title: "Clientes y café", frontmatter: { summary: "s" } });
  const robin = await w.note({ type: "person", title: "Robin Vale", frontmatter: { summary: "s", aliases: ["R. Vale the builder"] } });
  w.commit("map");
  const before = await w.files();
  const taken = await w.snapshot([area(1, "CLIENTES Y CAFE"), area(2, "clientes y cafe"), person(1, "Robyn Vale"), project(1, "Attic", [1]), person(3, "Team A"), person(4, "Team B"), person(5, "Phase 1"), person(6, "Phase 2")]);
  const list = await w.list(taken);
  assert.match(list.text, /1\. "CLIENTES Y CAFE" \(area\) is already in your brain, and is there also as "clientes y cafe": I join the two, and the other row stays in Notion\./);
  assert.match(list.text, /2\. "Robyn Vale" and "Robin Vale" in your brain \(person\)/);
  assert.match(list.text, /People: "Phase 1", "Phase 2", "Team A", "Team B"/, "a number or a short word that differs is another thing");
  const result = await w.take(taken, { yes: true });
  assert.deepEqual([result.linked.map((note: any) => note.id), result.taken.length, result.waiting.map((row: any) => row.title)], [[clients.id], 5, ["Robyn Vale"]]);
  assert.equal((await attributes(w, byTitle(result.taken, "Attic").id))[1].area, clients.id);
  assert.equal((await attributes(w, robin.id))[1].notion, undefined);
  assert.deepEqual((await w.plan(taken)).create, []);
  await w.apply(taken);
  assert.deepEqual((await w.undo()).unlinked.map((note: any) => note.id), [clients.id]);
  assert.deepEqual(await w.files(), before);
});

test("a near name waits for its answer: the same is one, different is two, and nothing goes through a third name", async (context) => {
  const names = ["Marta Ruiz", "Maria Ruiz", "Marte Ruiz"].map((name, index) => person(index + 1, name));
  const [marta, maria, marte] = names.map((row) => row.page_id);
  const outcome = async (pairs: Record<string, string>, more: Record<string, unknown> = {}) => {
    const w = await firstListWorld(context);
    const taken = await w.snapshot(names);
    const list = await w.list(taken);
    assert.deepEqual(list.items.map((item: any) => [item.kind, item.rows.map((row: any) => row.title)]), [["near_name", ["Maria Ruiz", "Marta Ruiz"]], ["near_name", ["Marta Ruiz", "Marte Ruiz"]]], "Maria and Marte are no pair");
    const result = await w.take(taken, { yes: true, pairs, ...more });
    return [result.taken.map((note: any) => note.title), result.left.map((row: any) => `${row.title} ${row.why}`), result.waiting.map((row: any) => row.title)];
  };
  assert.deepEqual(await outcome({}), [[], [], ["Maria Ruiz", "Marta Ruiz", "Marte Ruiz"]]);
  assert.deepEqual(await outcome({ 1: "different", 2: "different" }), [["Maria Ruiz", "Marta Ruiz", "Marte Ruiz"], [], []]);
  assert.deepEqual(await outcome({ 1: "different" }), [["Maria Ruiz"], [], ["Marta Ruiz", "Marte Ruiz"]]);
  assert.deepEqual(await outcome({ 1: "same", 2: "different" }), [["Marta Ruiz", "Marte Ruiz"], ["Maria Ruiz repeated"], []]);
  assert.deepEqual(await outcome({ 1: "same" }), [[], [], ["Maria Ruiz", "Marta Ruiz", "Marte Ruiz"]]);
  assert.deepEqual(await outcome({ 1: "same", 2: "same" }), [["Marta Ruiz"], ["Maria Ruiz repeated", "Marte Ruiz repeated"], []]);
  assert.deepEqual(await outcome({ 1: "same", 2: "different" }, { rows: { [maria!]: { do: "in" } } }), [["Maria Ruiz", "Marte Ruiz"], ["Marta Ruiz repeated"], []]);
  assert.deepEqual(await outcome({}, { rows: { [marta!]: { do: "out" } } }), [["Maria Ruiz", "Marte Ruiz"], ["Marta Ruiz no"], []]);
  assert.deepEqual(await outcome({}, { yes: false, rows: { [marte!]: { do: "in" } } }), [["Marte Ruiz"], ["Maria Ruiz no", "Marta Ruiz no"], []]);
});

test("the same as one in the brain: joined when its note has no page, left in Notion when it has one, two when different", async (context) => {
  for (const [linked, answer, expected] of [[false, "same", [1, 0, 0]], [true, "same", [0, 0, 1]], [true, "different", [0, 1, 0]]] as const) {
    const w = await firstListWorld(context);
    await w.note({ type: "person", title: "Robin Vale", frontmatter: { summary: "s", ...(linked ? { notion: page("people", 9) } : {}) } });
    const result = await w.take(await w.snapshot([person(1, "Robyn Vale")]), { yes: true, pairs: { 1: answer } });
    assert.deepEqual([result.linked.length, result.taken.length, result.left.length], expected);
  }
});

test("a link to a row that waits, stays or is there twice is never changed by a publish, until every row it points to is in the brain", async (context) => {
  const w = await firstListWorld(context);
  const map = await w.note({ type: "project", title: "Old barn", frontmatter: { summary: "s", area: (await w.note({ type: "area", title: "Home", frontmatter: { summary: "s" } })).id } });
  const rows = (more: Record<string, unknown> = {}): Row[] => [
    area(1, "Clients"), area(2, "CLIENTS"), person(1, "Robin Vale"), person(2, "Robbin Vale"), person(3, "Ana Prado"), person(4, "ana prado"),
    project(1, "Attic", [1], { People: [ROBBIN, page("people", 3)] }), project(2, "Cellar", [1], { People: [page("people", 4)], ...more }), project(3, "Roof", [2]), project(4, "Old barn", [], { People: [ROBBIN] }),
  ];
  const taken = await w.snapshot(rows());
  const first = await w.take(taken, { yes: true, area: page("areas", 1) });
  assert.deepEqual([first.taken.length, first.linked.map((note: any) => note.id)], [5, [map.id]]);
  const of = async (title: string) => (await attributes(w, byTitle(first.taken, title).id))[1];
  assert.deepEqual([(await of("Attic")).people.length, (await of("Attic")).notion_published.People, (await of("Cellar")).notion_published.People, (await of("Roof")).notion_published.Area], [1, null, null, null]);
  await w.ok(["views"]);
  const plan = await w.plan(taken);
  assert.deepEqual([plan.conflicts, plan.corrections, plan.create], [[], [], []]);
  assert.equal(plan.ignored.filter((item: any) => item.reason === "LINK_NOT_IN_BRAIN").length, 4);
  const held = ["Attic", "Cellar", "Roof", "Old barn"].map((title) => (title === "Roof" ? "Area" : "People"));
  const check = async (snapshot: string, now = NOW): Promise<void> => {
    const items = await sentOf(w, snapshot, now);
    [...["Attic", "Cellar", "Roof"].map((title) => byTitle(first.taken, title).id), map.id].forEach((id, index) => assert.ok(!Object.hasOwn(items.find((item) => item.id === id)?.properties ?? {}, held[index]!), `${id} ${held[index]}`));
    assert.ok(items.every((item) => !item.pending_relations.some((entry: any) => entry.property === "People")));
  };
  await check(taken);
  await w.apply(taken);
  assert.equal((await attributes(w, map.id))[1].notion_published.People, null);
  await check(await w.snapshot(rows(), at(1)), at(1));

  await edit(w, (await attributes(w, byTitle(first.taken, "Attic").id))[0], (a) => { a.people = []; });
  await check(await w.snapshot(rows(), at(1)), at(1));
  await w.ok(["sync", "list-again"], at(1));
  const more = await w.snapshot(rows(), at(2));
  const second = await w.take(more, { yes: true, pairs: { [(await w.list(more, at(2))).items.find((item: any) => item.kind === "near_name").n]: "different" } }, at(2));
  assert.deepEqual(second.taken.map((note: any) => note.title), ["Robbin Vale", "Robin Vale"]);
  const now = await w.plan(more, at(2));
  assert.deepEqual(now.corrections.map((item: any) => [item.target, item.property]).sort(), [[byTitle(first.taken, "Attic").id, "People"], [map.id, "People"]].sort(), "asked about, once every row is there");
  assert.deepEqual(now.ignored.filter((item: any) => item.reason === "LINK_NOT_IN_BRAIN").map((item: any) => item.property).sort(), ["Area", "People"], "what points to the one there twice stays held");
  assert.deepEqual([now.conflicts, now.create], [[], []]);

  const gone = await w.snapshot(rows({ People: [] }), at(3));
  const freed = (await w.plan(gone, at(3))).updates.find((item: any) => item.id === byTitle(first.taken, "Cellar").id);
  assert.deepEqual(freed.published.People, [], "the link the user took away frees the property");
});

test("a link the user makes later to a row that stays in Notion is held too, and a row with no name waits", async (context) => {
  const w = await firstListWorld(context);
  const rows = (people: string[]): Row[] => [area(1, "Clients"), person(1, "Robin Vale"), person(2, "  "), project(1, "Attic", [1], { People: people })];
  const result = await w.take(await w.snapshot(rows([page("people", 2)])), { yes: true, rows: { [ROBIN]: { do: "out" } } });
  assert.deepEqual([result.taken.length, result.failed, (await w.state()).waiting], [2, [], [page("people", 2)]]);
  const later = await w.snapshot(rows([ROBIN]), at(5));
  const plan = await w.plan(later, at(5));
  assert.deepEqual([plan.conflicts, plan.corrections, plan.ignored.filter((item: any) => item.reason === "LINK_NOT_IN_BRAIN").length], [[], [], 1]);
  assert.ok((await sentOf(w, later, at(5))).every((item) => !Object.hasOwn(item.properties, "People")));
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
  const id = byTitle(result.taken, "Harbor Lane renovation").id;
  const asked = await w.undo();
  assert.deepEqual([asked.asks, asked.changed, asked.text], [true, [{ id, title: "Harbor Lane renovation" }], `You have changed "Harbor Lane renovation" since. Undo 1 takes it out too, with what you wrote there. Your brain's history keeps it. Do I go on? (yes / no)\n`]);
  assert.equal((await w.undo(1, NOW, "--changed-too", "prj-00000000")).asks, true, "a yes about another note is no yes to this one");
  assert.deepEqual(await w.files(), changed);
  const refused = await w.run(["sync", "undo", "1", "--changed-too", id]);
  assert.equal(refused.json.error.code, "DIRTY_TREE");
  assert.deepEqual(await w.files(), changed, "a change that isn't saved yet is never lost");
  w.commit("roof");
  const undone = await w.undo(1, NOW, "--changed-too", id);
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
  assert.deepEqual([undone.kept.map((note: any) => note.title), undone.removed.length], [["Clients"], 4]);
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
  assert.equal((await w.take(later, { yes: true }, at(60))).taken.length, 5);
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

test("a take that fails leaves nothing, and the same command then takes it in once", async (context) => {
  const w = await firstListWorld(context);
  const before = await w.files();
  const taken = await w.snapshot(FILLED);
  await writeFile(join(w.dir, "projects"), "in the way").catch(async () => { await rm(join(w.dir, "projects"), { recursive: true }); await writeFile(join(w.dir, "projects"), "in the way"); });
  const cut = await w.run(["sync", "take", "--input", taken, "--answers", await w.answers(taken, { yes: true })]);
  assert.equal(cut.json.ok, false);
  assert.equal(existsSync(join(w.dir, "_assistant", "taken-in-unfinished.json")), false, "it was put back, so nothing is left to finish");
  await rm(join(w.dir, "projects")); await mkdir(join(w.dir, "projects"));
  assert.deepEqual(Object.keys(await w.files()).filter((path) => path.endsWith(".md")), Object.keys(before).filter((path) => path.endsWith(".md")));
  assert.equal((await w.take(taken, { yes: true })).taken.length, 5);
  assert.equal((await w.titles()).filter((title) => title === "New website").length, 1);
});

test("two computers: the second finds the list taken after its pull, and when both took it the same way Git merges the two by itself", async (context) => {
  const w = await firstListWorld(context);
  const other = await w.clone();
  const answers = { yes: true, pairs: { 2: "different" } };
  const here = await w.take(await w.snapshot(FILLED), answers);
  w.commit("here");
  const there = await other.take(await other.snapshot(FILLED, at(60 * 50)), answers, at(60 * 50));
  assert.deepEqual(there.taken, here.taken);
  const month = join("log", "2027-01.md");
  await writeFile(join(other.dir, month), await readFile(join(w.dir, month), "utf8"));
  other.commit("there");
  other.git("pull", "-q", "--no-rebase", "--no-edit", w.dir, "HEAD");
  assert.equal(other.git("status", "--porcelain"), "");
  assert.deepEqual(await other.files(), await w.files());

  const late = await firstListWorld(context);
  const second = await late.clone();
  await late.take(await late.snapshot(FILLED), answers);
  late.commit("here");
  second.git("pull", "-q", "--ff-only", late.dir, "HEAD");
  const list = await second.list(await second.snapshot(FILLED, at(60)), at(60));
  assert.deepEqual([list.waiting, list.new], [2, 0], "only what still waits");
});

test("a take or an undo killed between any two writes is finished by the next command, once", async (context) => {
  const w = await firstListWorld(context);
  const map = await w.note({ type: "area", title: "Clients", frontmatter: { summary: "s" } });
  const rows = [area(1, "clients"), area(2, "Money"), person(1, "Ana Prado"), person(2, "ana prado"), goal(1, "Save", "To sleep well", [2]), project(1, "Attic", [1], { People: [page("people", 1)] })];
  await w.ok(["views"]); await w.ok(["index"]);
  w.commit("start");
  const taken = await w.snapshot(rows);
  const answers = await w.answers(taken, { yes: true });
  const everything = async (one: FirstListWorld): Promise<Record<string, string>> => ({ ...(await one.files()), log: await readFile(join(one.dir, "log", "2027-01.md"), "utf8"), state: await readFile(join(one.dir, "_assistant", "taken-in.json"), "utf8") });
  const whole = await w.clone();
  const take = ["sync", "take", "--input", taken, "--answers", answers];
  const plain = await whole.ok(take);
  const takenIn = await everything(whole);
  whole.commit("taken");
  const undo = ["sync", "undo", "1"];
  const start = await whole.clone();
  await whole.ok(undo, at(5));
  const undone = await everything(whole);
  assert.equal(markdownOf(undone).some((path) => undone[path]!.includes("Attic")), false);

  for (const [from, command, now, end] of [[w, take, NOW, takenIn], [start, undo, at(5), undone]] as const) {
    let cuts = 0;
    for (let writes = 1; ; writes += 1) {
      const same = await from.clone();
      const killed = same.kill(command, writes, now);
      const next = await same.clone();
      if (!killed) { assert.deepEqual(await everything(same), end); break; }
      cuts += 1;
      const waits = existsSync(join(same.dir, "_assistant", "taken-in-unfinished.json"));
      const again = await same.run(command, now);
      if (waits) assert.equal(again.code, 0, again.stdout);
      if (waits && command === take) assert.deepEqual(again.json.data, plain, "the same command says what was done");
      assert.deepEqual(await everything(same), end, `${command[1]} cut after ${writes} writes, run again`);
      if (!waits) continue;
      const plan = await next.run(["sync", "plan", "--input", taken], now);
      assert.equal(plan.code, 0, plan.stdout);
      assert.deepEqual([plan.json.data.create, plan.json.data.conflicts], [[], []], "nothing of it looks new");
      assert.match(plan.json.warnings.find((warning: any) => warning.code === "TAKEN_IN_FINISHED").message, /I finished it first/);
      assert.deepEqual(await everything(next), end, `${command[1]} cut after ${writes} writes, then a plan`);
      assert.equal(existsSync(join(next.dir, "_assistant", "taken-in-unfinished.json")), false);
    }
    assert.ok(cuts >= 7, `${cuts} cuts`);
  }
  assert.equal((await attributes(w, map.id))[1].notion, undefined);
});

for (const [language, heading, project_line, goal_line] of [
  ["en", "2 dates have a time of day. Your brain takes the day, and the times stay only in your Notion:", '  "Harbor Lane renovation" (project) · Dates: 10–12 Jan 2027', '  "Save six months of costs" (goal) · Deadline: 30 Jun 2027'],
  ["es", "2 fechas tienen hora. Tu cerebro toma el día, y las horas se quedan solo en tu Notion:", "  «Harbor Lane renovation» (proyecto) · Dates: 10–12 ene 2027", "  «Save six months of costs» (objetivo) · Deadline: 30 jun 2027"],
] as const) test(`a date with a time of day comes in as its day, and the list says so before the yes, ${language} (cli §5.14.23, #951 item 44)`, async (context) => {
  const w = await firstListWorld(context, { language });
  const Dates = { start: "2027-01-10T09:30:00.000-06:00", end: "2027-01-12T18:00:00.000-06:00" };
  const rows = [area(1, "Clients"), project(1, "Harbor Lane renovation", [1], { Dates }), project(2, "New website", [1], { Dates: { start: "2027-02-01", end: null } }), goal(1, "Save six months of costs", "To sleep well", [1], { Deadline: { start: "2027-06-30T23:00:00.000+00:00", end: null } })];
  const other = await w.list(await w.snapshot([...rows.slice(0, 1), project(1, "Harbor Lane renovation", [1], { Dates: { ...Dates, start: "2027-01-11T09:30:00.000-06:00" } }), ...rows.slice(2)]));
  const taken = await w.snapshot(rows);
  const list = await w.list(taken);
  assert.ok(list.text.includes([heading, goal_line, project_line].join("\n")), list.text);
  assert.doesNotMatch(list.text, /New website.*2027/);
  assert.notEqual(other.list, list.list, "a yes is for the date that was shown");
  await w.take(taken, { yes: true });
  const files = await w.files();
  const of = (title: string): Record<string, any> => parseFrontmatter(Object.values(files).find((text) => text.includes(`title: ${title}\n`) && !text.includes("type: view"))!).attributes;
  assert.deepEqual(of("Harbor Lane renovation").notion_fields.dates, { start: "2027-01-10", end: "2027-01-12" });
  assert.deepEqual(of("New website").notion_fields.dates, { start: "2027-02-01" });
  assert.equal(of("Save six months of costs").facts.deadline, "2027-06-30");
  assert.deepEqual(await w.lint(), []);
  const later = [...rows.slice(0, 2), project(2, "New website", [1], { Dates: { start: "2027-02-03T08:00:00.000-06:00", end: null } }), ...rows.slice(3), project(3, "Typed later", [1], { Dates })];
  await w.apply(await w.snapshot(later, at(10)), at(10));
  const after = Object.values(await w.files()).filter((text) => text.includes("type: project\n")).map((text) => parseFrontmatter(text).attributes as Record<string, any>);
  assert.deepEqual(after.map(({ title, notion_fields: fields }) => [title, fields.dates.start]).sort(), [["Harbor Lane renovation", "2027-01-10"], ["New website", "2027-02-03"], ["Typed later", "2027-01-10"]]);
  const sent = await w.ok(["sync", "render", "--changed", "--preview"], at(11));
  assert.equal(sent.items.some((item: any) => "Dates" in item.properties || "Deadline" in item.properties), false, JSON.stringify(sent.items));
});

for (const [language, joined, parted, left] of [
  ["en", "Joined with what your brain had: \"—\".", "No longer joined with Notion: \"—\".", 'Stays only in Notion: "Hidden Money".'],
  ["es", "Unido con lo que ya tenía tu cerebro: «—».", "Ya no está unido con Notion: «—».", "Se queda solo en Notion: «Hidden Money»."],
] as const) test(`a list or its undo told after an exclusion names no note it hides, and keeps the rows as typed, ${language} (cli §5.14.23)`, async (context) => {
  const w = await firstListWorld(context, { language });
  const held = await w.note({ type: "area", title: "Hidden Clients", frontmatter: { summary: "s" } });
  const home = await w.note({ type: "project", title: "Home", frontmatter: { summary: "s", area: held.id, status: "active" } });
  const decision = await excludableDecision(w.dir, "src-ex1a3b4c", home.id);
  await writeFile(join(w.dir, held.path), `${await readFile(join(w.dir, held.path), "utf8")}\n${SECRET} ${mark(2, SECRET)}\n`);
  w.commit("start");
  const taken = await w.snapshot([area(1, "Hidden Clients"), area(2, "Hidden Money"), area(3, "Health")]);
  const answers = await w.answers(taken, { yes: true, rows: { [page("areas", 2)]: { do: "out" } } });
  const take = ["sync", "take", "--input", taken, "--answers", answers];
  const untold = async (from: FirstListWorld, command: readonly string[]): Promise<FirstListWorld> => {
    for (let writes = 1; ; writes += 1) {
      const copy = await from.clone();
      assert.ok(copy.kill(command, writes), `${command[1]} ended before it was cut there`);
      if (existsSync(join(copy.dir, "_assistant", "taken-in-unfinished.json"))) return copy;
    }
  };
  const first = await untold(w, take);
  await w.ok(take);
  w.commit("taken");
  const second = await untold(w, ["sync", "undo", "1"]);
  await decision.exclude();
  for (const copy of [first, second]) for (const path of ["_suppressions", join("sources", "notion")]) await cp(join(w.dir, path), join(copy.dir, path), { recursive: true });
  const again = await first.run(take);
  assert.equal(again.code, 0, again.stdout);
  assert.ok(!again.stdout.includes("Hidden Clients"), again.stdout);
  for (const line of [joined, left]) assert.ok(again.json.data.text.includes(line), again.json.data.text);
  assert.equal(again.json.data.taken.length, 1);
  const told = (await second.run(["status"])).json.warnings.find((warning: any) => warning.code === "TAKEN_IN_FINISHED").message;
  assert.ok(told.includes(parted) && !told.includes("Hidden Clients"), told);
});

test("what someone changed between the cut and the finish is never overwritten", async (context) => {
  const w = await firstListWorld(context);
  const map = await w.note({ type: "area", title: "Clients", frontmatter: { summary: "s" } });
  w.commit("start");
  const taken = await w.snapshot([area(1, "clients"), project(1, "Attic", [1])]);
  const answers = await w.answers(taken, { yes: true });
  assert.equal(w.kill(["sync", "take", "--input", taken, "--answers", answers], 1), true);
  const path = (await attributes(w, map.id))[0];
  await writeFile(join(w.dir, path), `${await readFile(join(w.dir, path), "utf8")}\nMine.\n`);
  await w.ok(["lint"]);
  const text = await readFile(join(w.dir, path), "utf8");
  assert.match(text, /Mine\./);
  assert.match(text, new RegExp(`notion: "?${page("areas", 1)}`));
  assert.equal((await w.plan(taken)).create.length, 0);
  await writeFile(join(w.dir, "_assistant", "taken-in-unfinished.json"), "{");
  assert.equal((await w.run(["sync", "plan", "--input", taken])).json.error.code, "TAKEN_IN_UNREADABLE");
});

test("the yes is for the list that was shown: another snapshot's list takes nothing and is shown", async (context) => {
  const w = await firstListWorld(context);
  const seen = await w.answers(await w.snapshot([area(1, "Clients")]), { yes: true });
  const before = await w.files();
  for (const rows of [[area(1, "Clients"), area(2, "Money")], [area(1, "Clients and friends")]]) {
    const newer = await w.snapshot(rows, at(5));
    const other = await w.run(["sync", "take", "--input", newer, "--answers", seen], at(5));
    assert.deepEqual([other.code, other.json.data.other_list, other.json.data.list], [1, true, (await w.list(newer, at(5))).list]);
    assert.match(other.json.data.text, /^That list has changed since you saw it, so I took nothing in\. This is the list now:\n\nYour Notion has/);
  }
  assert.deepEqual(await w.files(), before);
  assert.equal((await w.run(["sync", "take", "--input", await w.snapshot([area(1, "Clients")], at(6)), "--answers", await w.file({ yes: true })], at(6))).json.error.code, "INPUT_INVALID", "a yes to no list is no yes");
  assert.equal((await w.run(["sync", "take", "--input", await w.snapshot([area(1, "Clients")], at(7)), "--answers", seen], at(7))).code, 0, "the same rows are the same list, whenever they are read");
});

test("a name over 120 characters is said with its reason, and a pull that found nothing leaves the list due", async (context) => {
  const w = await firstListWorld(context);
  await w.apply(await w.snapshot([]));
  const long = "Clients ".repeat(16).trim();
  const taken = await w.snapshot([area(1, long), project(1, "Attic", [1])], at(5));
  const list = await w.list(taken, at(5));
  assert.match(list.text, /Can't come in yet \(1\)\n  2\. "Clients [^\n]*…" \(area\)\. Its name has more than 120 characters: shorten it in Notion, and it comes in the next list\./);
  assert.match(list.text, /1\. "Attic" \(project\)\. A yes doesn't take in its area, "Clients [^\n]*…"\. Which area\?/);
  const result = await w.take(taken, { yes: true }, at(5));
  assert.deepEqual([result.n, result.failed, result.waiting.length], [null, [], 2]);
  assert.equal((await w.take(await w.snapshot([area(1, "Clients"), project(1, "Attic", [1])], at(9)), { yes: true }, at(9))).taken.length, 2);
});

test("a set shows three of its other names, and every one with --all", async (context) => {
  const w = await firstListWorld(context);
  const taken = await w.snapshot(["Harbor Lane", "HARBOR LANE", "harbor lane", "Harbor lane", "harborlane", "Hárbor Lane"].map((name, index) => area(index + 1, name)));
  assert.match((await w.list(taken)).text, /is there 6 times, also as "[^"]+", "[^"]+", "[^"]+", and 2 more: one goes in, the others stay in Notion\./);
  const all = (await w.list(taken, NOW, "--all")).text;
  for (const name of ["Harbor Lane", "HARBOR LANE", "harbor lane", "Harbor lane", "harborlane", "Hárbor Lane"]) assert.ok(all.includes(`"${name}"`), name);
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
  assert.equal(all.items.flatMap((item: any) => item.rows).length, rows.length);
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
  assert.match((await w.undo()).text, /^Fuera de tu cerebro otra vez: 5 notas\./);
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
  assert.match((await w.list(taken)).text, /"Velvet Oter launch" and "Velvet Otter launch" in your brain \(project\)/);
  await decision.exclude();
  const list = await w.list(taken);
  assert.match(list.text, /"Velvet Oter launch" and something in your brain \(project\)/);
  assert.doesNotMatch(JSON.stringify(list), /Velvet Otter/);
});

for (const language of ["en", "es"] as const) test(`every answer the list gives as an example is one that take accepts: ${language}`, async (context) => {
  const w = await firstListWorld(context, { language });
  const taken = await w.snapshot(FILLED);
  const { text, list } = await w.list(taken);
  const [same, different, placed] = [...text.split("\n").find((line: string) => /(?:for example|por ejemplo)/.test(line))!.matchAll(/["«](\d+) ([^"»]+)["»]/g)].map((match) => [match[1]!, match[2]!] as const);
  assert.deepEqual([same![1], different![1], placed![1]], language === "en" ? ["the same", "different", "Clients"] : ["son lo mismo", "son distintas", "Clients"]);
  for (const [answer, people] of [[same!, 1], [different!, 2]] as const) {
    const copy = await w.clone();
    const given = await copy.file({ list, yes: true, pairs: { [answer[0]]: answer[1] }, rows: { [TAX]: { area: placed![1] } } });
    const result = await copy.ok(["sync", "take", "--input", taken, "--answers", given]);
    assert.equal(result.taken.filter((note: any) => note.type === "person").length, people);
    assert.ok(result.taken.some((note: any) => note.page_id === TAX));
  }
});

for (const [language, says, never] of [["en", /None of these comes in by itself\. What has a question waits for your answer\.\nAnswer by number, for example "1 the same" or "1 different"\./, /The rest|the others/], ["es", /Nada de esto entra por sí solo\. Lo que tiene una pregunta espera tu respuesta\.\nResponde por número, por ejemplo «1 son lo mismo» o «1 son distintas»\./, /[Ll]o demás/]] as const) test(`a list where a yes brings nothing in speaks of no rest: ${language}`, async (context) => {
  const w = await firstListWorld(context, { language });
  const { text } = await w.list(await w.snapshot([person(1, "Robin Vale"), person(2, "Robbin Vale")]));
  assert.match(text, says);
  assert.doesNotMatch(text, never);
});
