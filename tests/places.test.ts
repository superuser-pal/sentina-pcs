import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { AS_OF, area, areaPage, daysAgo, domain, findings, goalPage, keys, note, project, projectPage, snapshot, stampAgo, task, taskPage } from "./assistant-world.ts";
import { runCli } from "../src/cli.ts";
import { publishItems, type PublishResult } from "../src/lib/notion-write.ts";
import { brain, withPassages } from "./helpers.ts";
import { call, capture, CLIENTS, FINANCE, jsonFile, LAB, OLD, pick, places, reference, taskKey, type Space } from "./places-world.ts";

import { readText } from "./weekly-world.ts";

const LATER = "2026-12-20T10:00:00Z";

const EVERYTHING = [
  call(1, "Kickoff call", { projects: ["prj-aaaaaaa1"] }), call(2, "Edge sync"), call(3, "Split sync", { projects: ["prj-aaaaaaa1", "prj-aaaaaaa2"] }),
  reference("ref-aaaaaaa1", "Pricing notes"), capture("src-aaaaaaa1", "Voice memo"),
];
const SPACE: Space = {
  tasks: [
    { id: taskPage(1), name: "Send the quote", status: "To Do", project: [projectPage(1)] },
    { id: taskPage(2), name: "Renew the licence", status: "Doing" },
    { id: taskPage(3), name: "Closed one", status: "Done" },
    { id: taskPage(4), name: "Dropped one", status: "Won't Do" },
    { id: taskPage(5), name: "Placed one", status: "To Do", area: areaPage(1) },
    { id: taskPage(6), name: "Pack the boxes", status: "To Do", project: [projectPage(8)] },
    { id: taskPage(7), name: "Example · Call Sam", status: "To Do" },
    { id: taskPage(8), name: "No status yet" },
  ],
  projects: [
    { id: projectPage(8), name: "Office move", status: "Active" }, { id: projectPage(9), name: "Old one", status: "Done" }, { id: projectPage(10), name: "Shelved", status: "Active", archived: true },
  ],
  goals: [{ id: goalPage(1), name: "Write a book", status: "Active" }, { id: goalPage(2), name: "Run a race", status: "Achieved" }],
};

test("each open row with no Area is in one list: the sure ones, the ones to ask, and a project's tasks with it; the closed, placed, archived and Example ones in none", async (context) => {
  const w = await places(context, EVERYTHING);
  const plan = await w.plan(SPACE);
  assert.deepEqual(plan.read, ["tasks", "projects", "goals"]);
  assert.deepEqual(pick(plan.sure.notes, "id", "area", "area_title", "from"), [["mtg-aaaaaaa1", CLIENTS, "Clients", "project"]]);
  assert.deepEqual(plan.sure.tasks, [{ page_id: taskPage(1), title: "Send the quote", area: CLIENTS, from: "project", property: "Area", payload: { type: "relation", value: [areaPage(1)], mode: "if_empty" }, area_title: "Clients" }]);
  assert.deepEqual(pick(plan.ask, "n", "kind", "title", "suggested", "tasks"), [
    [1, "project", "Office move", [], 1], [2, "goal", "Write a book", [], 0], [3, "meeting", "Edge sync", [], 0], [4, "meeting", "Split sync", [CLIENTS, FINANCE], 0],
    [5, "document", "Pricing notes", [], 0], [6, "source", "Voice memo", [], 0], [7, "task", "No status yet", [], 0], [8, "task", "Renew the licence", [], 0],
  ]);
  assert.deepEqual([plan.left, plan.waiting, plan.later], [[], [], []]);
  assert.deepEqual(plan.areas, [{ id: CLIENTS, title: "Clients" }, { id: FINANCE, title: "Finance" }, { id: LAB, title: "Lab" }], "an archived Area can't be named");
});

test("the queries name the space's properties and statuses, in English and in Spanish, and ask nothing of what is off", async (context) => {
  const en = await places(context);
  const [tasks, projects, goals] = (await en.ok(["sync", "places"])).queries;
  assert.deepEqual(tasks, { database: "tasks", query: { filter: { and: [{ property: "Area", relation: { is_empty: true } }, { property: "Status", status: { does_not_equal: "Done" } }, { property: "Status", status: { does_not_equal: "Won't Do" } }] }, page_size: 100 } });
  assert.deepEqual(projects.query.filter.and.slice(1), [{ property: "Archived", checkbox: { equals: false } }, { property: "Status", select: { does_not_equal: "Done" } }, { property: "Status", select: { does_not_equal: "Cancelled" } }]);
  assert.deepEqual(goals.query.filter.and.slice(2), [{ property: "Status", select: { does_not_equal: "Achieved" } }, { property: "Status", select: { does_not_equal: "Dropped" } }]);
  const es = await places(context, [], { language: "es" });
  const words = JSON.stringify((await es.ok(["sync", "places"])).queries);
  for (const name of ["Área", "Estado", "Archivado", "Completado", "Descartada", "Cancelado", "Logrado", "Descartado"]) assert.ok(words.includes(`"${name}"`), name);
  assert.doesNotMatch(words, /"(?:Area|Status|Archived|Done|Won't Do|Cancelled|Achieved|Dropped)"/);
  const off = await places(context, [], { modules: { tasks: false, planning: false } });
  assert.deepEqual((await off.ok(["sync", "places"])).queries.map((query: any) => query.database), ["projects"]);
  const unmapped = await places(context, [], { properties: { area: "" } });
  assert.deepEqual((await unmapped.ok(["sync", "places"])).queries.map((query: any) => query.database), ["projects", "goals"]);
});

test("one thing is asked in decision 0193's words; several have a number, their letters and what each letter means", async (context) => {
  const w = await places(context);
  const one = await w.plan({ tasks: [SPACE.tasks![1]!] });
  const asked = await w.question(one, { "Renew the licence": FINANCE });
  assert.equal(asked.text, '1 thing has no place: "Renew the licence". Finance? (a) yes (b) another area (c) leave it.\n');
  assert.deepEqual(asked.shown, [{ n: 1, key: taskKey(2), options: [{ letter: "a", answer: "area", area: FINANCE }, { letter: "b", answer: "another" }, { letter: "c", answer: "leave" }] }]);
  assert.equal((await w.question(one)).text, '1 thing has no place: "Renew the licence". Which area? (a) another area (b) leave it.\n');

  const many = await places(context, EVERYTHING);
  const { text } = await many.question(await many.plan(SPACE), { "Office move": FINANCE });
  assert.equal(text, [
    "8 things have no place:",
    '  1. "Office move" (project, its task goes with it): (a) Finance (b) another area (c) leave it',
    '  2. "Write a book" (goal): (a) another area (b) leave it',
    '  3. "Edge sync" (meeting): (a) another area (b) leave it',
    '  4. "Split sync" (meeting): (a) Clients (b) Finance (c) another area (d) leave it',
    '  5. "Pricing notes" (Document): (a) another area (b) leave it',
    '  6. "Voice memo" (capture): (a) another area (b) leave it',
    '  7. "No status yet" (task): (a) another area (b) leave it',
    '  8. "Renew the licence" (task): (a) another area (b) leave it',
    'Answer by number ("1a, 2 Clients, 3b"), or "yes to all" for each one whose (a) names an area. What you don\'t answer, I ask at the next catch-up.',
    "",
  ].join("\n"));
});

test("in Spanish, in a Spanish space, the same rows are found and the whole question is Spanish", async (context) => {
  const w = await places(context, EVERYTHING, { language: "es" });
  const spanish: Space = {
    tasks: [{ id: taskPage(1), name: "Enviar el presupuesto", status: "Por hacer", project: [projectPage(1)] }, { id: taskPage(2), name: "Renovar la licencia", status: "En curso" }, { id: taskPage(3), name: "Cerrada", status: "Completado" }, { id: taskPage(4), name: "Descartada", status: "Descartada" }, { id: taskPage(7), name: "Ejemplo · Llamar a Sam", status: "Por hacer" }],
    projects: [{ id: projectPage(8), name: "Mudanza", status: "Activo" }, { id: projectPage(9), name: "Cancelado", status: "Cancelado" }], goals: [{ id: goalPage(1), name: "Escribir un libro", status: "Activo" }, { id: goalPage(2), name: "Hecho", status: "Logrado" }],
  };
  const plan = await w.plan(spanish);
  assert.deepEqual(pick(plan.ask, "kind", "title"), [["project", "Mudanza"], ["goal", "Escribir un libro"], ["meeting", "Edge sync"], ["meeting", "Split sync"], ["document", "Pricing notes"], ["source", "Voice memo"], ["task", "Renovar la licencia"]]);
  const { text } = await w.question(plan, {}, ["--all"]);
  for (const words of ["7 cosas no tienen lugar:", "«Mudanza» (proyecto): (a) otra área (b) dejarlo así", "«Split sync» (reunión): (a) Clients (b) Finance (c) otra área (d) dejarlo así", "«Kickoff call» en Clients, «Enviar el presupuesto» en Clients"]) assert.ok(text.includes(words), `${words}\n${text}`);
  assert.doesNotMatch(text, /\b(?:thing|place|leave|another|area|task|meeting)\b/);
  const recorded = (await w.record(plan, [{ key: plan.ask[0].key, answer: "area", area: FINANCE }])).json.data;
  assert.equal(recorded.rows[0].property, "Área");
  const one = await w.plan({ tasks: [spanish.tasks![1]!] });
  const single = { ...one, ask: one.ask.filter((item: any) => item.kind === "task") };
  assert.equal((await w.question(single, { "Renovar la licencia": FINANCE })).text, "1 cosa no tiene lugar: «Renovar la licencia». ¿Finance? (a) sí (b) otra área (c) dejarlo así.\n");
});

test("places-fill writes the sure ones, a source with its whole Documents, and nothing else; run again it writes nothing", async (context) => {
  const w = await places(context, [...EVERYTHING, capture("src-aaaaaaa2", "Contract", { area: FINANCE }), reference("ref-aaaaaaa2", "Contract, whole", { origin: "whole", sources: ["src-aaaaaaa2"] })]);
  const problems = async () => (await brain(["lint", "--brain", w.root, "--json"])).json.data.issues.filter((found: any) => found.severity === "error");
  const before = await problems();
  const first = await w.ok(["sync", "places-fill"]);
  assert.deepEqual(pick(first.placed, "id", "area_title", "from"), [["ref-aaaaaaa2", "Finance", "source"], ["mtg-aaaaaaa1", "Clients", "project"]]);
  assert.match(await readText(w.root, "knowledge/meetings/mtg-aaaaaaa1.md"), new RegExp(`^area: ${CLIENTS}$`, "m"));
  assert.match(await readText(w.root, "knowledge/meetings/mtg-aaaaaaa1.md"), /^lifecycle: reviewed$/m);
  assert.match(await readText(w.root, "log/2026-11.md"), new RegExp(` place mtg-aaaaaaa1 "Kickoff call" area=${CLIENTS}\n`));
  assert.doesNotMatch(await readText(w.root, "knowledge/meetings/mtg-aaaaaaa2.md"), /^area:/m, "one it isn't sure of is not guessed");
  assert.deepEqual(await problems(), before);
  assert.deepEqual(await w.ok(["sync", "places-fill"]), { placed: [], changed: [] });
});

test("a place isn't sure when the projects differ, one isn't in the brain, the Area is archived, or the user emptied it", async (context) => {
  const w = await places(context, [
    call(3, "Split sync", { projects: ["prj-aaaaaaa1", "prj-aaaaaaa2"] }), call(4, "Old sale", { projects: ["prj-aaaaaaa3"] }), call(6, "Taken out", { projects: ["prj-aaaaaaa1"], notion: "e0000000-0000-4000-8000-000000000006" }),
    note({ id: "prp-aaaaaaa1", type: "proposal", title: "Taken out: Area", kind: "notion_correction", target: "mtg-aaaaaaa6", field: "area", before: CLIENTS, after: null, database: "meetings", page: "e0000000-0000-4000-8000-000000000006", property: "Area", notion_value: [], observed_at: stampAgo(2), status: "applied", source: "notion:e0000000-0000-4000-8000-000000000006" }),
  ]);
  const plan = await w.plan();
  assert.deepEqual(plan.sure.notes, []);
  assert.deepEqual(pick(plan.ask, "title", "suggested"), [["Old sale", []], ["Split sync", [CLIENTS, FINANCE]], ["Taken out", [CLIENTS]]]);
  assert.deepEqual((await w.ok(["sync", "places-fill"])).placed, []);
});

test("\"leave it\" is kept and never asked again, also a month later and by the review; the rest is asked again", async (context) => {
  const w = await places(context, EVERYTHING.slice(1, 2));
  const plan = await w.plan(SPACE);
  const run = await w.record(plan, [{ key: "no_area:mtg-aaaaaaa2", answer: "leave" }, { key: taskKey(2), answer: "leave" }, { key: plan.ask[0].key, answer: "leave" }]);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual([run.json.data.left, run.json.data.proposals, run.json.data.rows], [3, [], []]);
  assert.deepEqual(await w.left(), ["no_area:mtg-aaaaaaa2", plan.ask[0].key, taskKey(2)].sort());
  assert.doesNotMatch(await readText(w.root, "_assistant/places.json"), /Renew|Edge|Office/, "no title is kept");
  for (const now of [AS_OF, LATER]) {
    const next = await w.plan(SPACE, { now });
    assert.deepEqual(pick(next.ask, "title"), [["Write a book"], ["No status yet"]], "neither it nor the task of a project left as it is");
    assert.deepEqual(pick(next.left, "title"), [["Edge sync"], ["Office move"], ["Renew the licence"]]);
  }
  const review = await findings(w.root, snapshot({ tasks: [task(2, "Renew the licence"), task(8, "No status yet")] }), ["--signal", "no_area"]);
  assert.deepEqual(keys(review), [taskKey(8)]);
  assert.equal(review.json.data.dismissed, 0, "it isn't a skip");
  const said = await w.question(await w.plan(SPACE), {}, ["--all"]);
  assert.match(said.text, /You left without a place: "Edge sync", "Office move" \(its task goes with it\), "Renew the licence"\. To change one, say "put <title> in <area>"\./);
});

test("what was left is placed by name later, and is then no longer kept", async (context) => {
  const w = await places(context, EVERYTHING.slice(1, 2));
  await w.record(await w.plan(), [{ key: "no_area:mtg-aaaaaaa2", answer: "leave" }]);
  const run = await w.record(await w.plan(), [{ key: "no_area:mtg-aaaaaaa2", answer: "area", area: LAB }]);
  assert.deepEqual([run.json.data.removed, run.json.data.proposals.length], [1, 1]);
  assert.deepEqual(await w.left(), []);
  await w.apply(run.json.data.proposals);
  assert.match(await readText(w.root, "knowledge/meetings/mtg-aaaaaaa2.md"), new RegExp(`^area: ${LAB}$`, "m"));
  assert.deepEqual((await w.plan()).ask, []);
});

test("an answer gives exactly its own write: a note and a task by a proposal, a project and a goal on their rows, and none that wasn't answered", async (context) => {
  const w = await places(context, EVERYTHING);
  const plan = await w.plan(SPACE);
  const key = (title: string) => plan.ask.find((item: any) => item.title === title).key;
  const { data } = (await w.record(plan, [{ key: key("Edge sync"), answer: "area", area: LAB }, { key: key("Renew the licence"), answer: "area", area: FINANCE }, { key: key("Office move"), answer: "area", area: FINANCE }, { key: key("Write a book"), answer: "area", area: CLIENTS }])).json;
  assert.deepEqual(pick(data.proposals, "kind", "finding"), [["set_field", "no_area:mtg-aaaaaaa2"], ["notion_change", taskKey(2)]]);
  assert.deepEqual(data.rows, [
    { database: "projects", page_id: projectPage(8), title: "Office move", property: "Area", payload: { type: "relation", value: [areaPage(2)], mode: "if_empty" } },
    { database: "goals", page_id: goalPage(1), title: "Write a book", property: "Area", payload: { type: "relation", value: [areaPage(1)], mode: "if_empty" } },
  ]);
  const applied = await w.apply(data.proposals);
  assert.deepEqual(pick(applied.notion_writes, "page_id", "property", "payload"), [[taskPage(2), "Area", { type: "relation", value: [areaPage(2)] }]]);
  const next = await w.plan(SPACE);
  assert.deepEqual(pick(next.waiting, "title", "reason"), [["Renew the licence", "write"]], "an answered task isn't asked again while its write waits");
  assert.ok(!next.ask.some((item: any) => ["Edge sync", "Renew the licence"].includes(item.title)));
});

test("no answer creates an Area or names one that can't be used, and a refused answer leaves nothing recorded", async (context) => {
  const w = await places(context, EVERYTHING);
  const plan = await w.plan(SPACE);
  const areasBefore = plan.areas.length;
  const refuse = async (answers: Array<Record<string, unknown>>, code: string) => { const run = await w.record(plan, answers); assert.equal(run.json.error?.code, code, run.stdout); };
  await refuse([{ key: taskKey(8), answer: "leave" }, { key: taskKey(2), answer: "area", area: "area-zzzzzzz9" }], "UNKNOWN_ID");
  await refuse([{ key: taskKey(8), answer: "leave" }, { key: taskKey(2), answer: "area", area: OLD }], "INPUT_INVALID");
  await refuse([{ key: taskKey(2), answer: "area", area: "prj-aaaaaaa1" }], "INPUT_INVALID");
  await refuse([{ key: taskKey(2), answer: "leave" }, { key: taskKey(2), answer: "leave" }], "INPUT_INVALID");
  await refuse([{ key: taskKey(1), answer: "leave" }], "INPUT_INVALID");
  await refuse([{ key: taskKey(2), answer: "yes" }], "INPUT_INVALID");
  await assert.rejects(w.left(), /ENOENT/);
  assert.equal((await w.plan(SPACE)).areas.length, areasBefore);
});

test("a note that got its Area since the question is named, and neither written nor kept", async (context) => {
  const w = await places(context, EVERYTHING.slice(1, 2));
  const plan = await w.plan();
  const path = join(w.root, "knowledge/meetings/mtg-aaaaaaa2.md");
  await writeFile(path, (await readFile(path, "utf8")).replace("lifecycle:", `area: ${FINANCE}\nlifecycle:`));
  for (const answer of [{ answer: "leave" }, { answer: "area", area: CLIENTS }]) {
    const { data } = (await w.record(plan, [{ key: "no_area:mtg-aaaaaaa2", ...answer }])).json;
    assert.deepEqual([data.placed_already, data.left, data.proposals], [["no_area:mtg-aaaaaaa2"], 0, []]);
  }
});

test("two sessions that answer at once both keep their answers", async (context) => {
  const w = await places(context, EVERYTHING);
  const plan = await w.plan(SPACE);
  const runs = await Promise.all(plan.ask.slice(0, 5).map((item: any) => w.record(plan, [{ key: item.key, answer: "leave" }])));
  for (const run of runs) assert.equal(run.code, 0, run.stdout);
  assert.equal((await w.left()).length, 5);
});

test("a skip, a no and a proposal that waits aren't asked twice; a skip and a no come back after 30 days", async (context) => {
  const w = await places(context, [...EVERYTHING.slice(1), note({ id: "prp-aaaaaaa2", type: "proposal", title: "Split sync: Area", kind: "set_field", target: "mtg-aaaaaaa3", field: "area", after: CLIENTS, why: "x", source: "agent:brain-weekly-review/20261101T070012Z", finding: "no_area:mtg-aaaaaaa3", status: "pending" })]);
  await w.ok(["assistant", "dismiss", "--input", await jsonFile(w.root, { dismissals: [{ key: "no_area:mtg-aaaaaaa2", reason: "" }] })]);
  const plan = await w.plan();
  assert.deepEqual(pick(plan.waiting, "title", "reason"), [["Edge sync", "skipped"], ["Split sync", "proposal"]]);
  assert.deepEqual(pick(plan.ask, "title"), [["Pricing notes"], ["Voice memo"]]);
  assert.deepEqual(pick((await w.plan({}, { now: LATER })).ask, "title"), [["Edge sync"], ["Pricing notes"], ["Voice memo"]]);
});

test("with the run's plan, a task of a project made in it is sure, and a meeting whose Area the user just set in Notion isn't asked", async (context) => {
  const w = await places(context, EVERYTHING.slice(1, 2));
  const space: Space = { tasks: [{ id: taskPage(6), name: "Pack the boxes", status: "To Do", project: [projectPage(8)] }, { id: taskPage(9), name: "Unknown project", status: "To Do", project: [projectPage(20)] }] };
  const before = await w.plan(space);
  assert.deepEqual(pick(before.later, "title", "reason"), [["Pack the boxes", "project"], ["Unknown project", "project"]]);
  const pulled = { create: [{ type: "project", id: "prj-bbbbbbb1", title: "Office move", frontmatter: { notion: projectPage(8), area: FINANCE } }], corrections: [{ target: "mtg-aaaaaaa2", field: "area", value: CLIENTS }] };
  const plan = await w.plan(space, { plan: pulled });
  assert.deepEqual(pick(plan.sure.tasks, "title", "area_title"), [["Pack the boxes", "Finance"]]);
  assert.deepEqual(pick(plan.waiting, "title", "reason"), [["Edge sync", "proposal"]]);
  assert.deepEqual([pick(plan.ask, "title"), plan.later], [[["Unknown project"]], []], "nothing waits for ever: with the pull done, its project won't come");
});

test("a project is suggested its goal's Area", async (context) => {
  const w = await places(context, [note({ path: "goals/gol-aaaaaaa1.md", id: "gol-aaaaaaa1", type: "goal", title: "Grow", why: "x", area: FINANCE, notion: goalPage(5) })]);
  const plan = await w.plan({ projects: [{ id: projectPage(8), name: "Office move", status: "Active", goal: goalPage(5) }] });
  assert.deepEqual(pick(plan.ask, "title", "suggested"), [["Office move", [FINANCE]]]);
});

test("more than ten: ten at a time with the plan's own numbers, and all of them reached", async (context) => {
  const w = await places(context);
  const plan = await w.plan({ tasks: Array.from({ length: 23 }, (_, i) => ({ id: taskPage(i + 1), name: `Task ${String(i + 1).padStart(2, "0")}`, status: "To Do" })) });
  const seen: number[] = [];
  for (const [from, more] of [[1, 13], [11, 3], [21, 0]] as const) {
    const page = await w.question(plan, {}, ["--from", String(from)]);
    seen.push(...page.shown.map((item: any) => item.n));
    assert.equal(page.more, more);
    assert.equal(page.text.includes(`${more} more: say "more" to see them.`), more > 0);
    assert.ok(page.text.includes(`\n  ${from}. "Task ${String(from).padStart(2, "0")}"`));
  }
  assert.deepEqual(seen, Array.from({ length: 23 }, (_, i) => i + 1));
});

test("a database that couldn't be read is named, never taken for one with nothing", async (context) => {
  const w = await places(context, [], {});
  const plan = await w.plan({}, { without: ["tasks", "goals"] });
  assert.deepEqual([plan.read, plan.not_read], [["projects"], ["tasks", "goals"]]);
  assert.equal((await w.question(plan, {}, ["--all"])).text, "Nothing else open is without a place.\nI couldn't read your tasks or goals, so they aren't here.\n");
  assert.equal((await w.question(plan)).text, "");
  assert.equal((await w.question(await w.plan(), {}, ["--all"])).text, "Everything open has a place.\n");
});

test("a read that didn't finish, a page of another database and a file with another name are refused", async (context) => {
  const w = await places(context);
  const folder = await w.replies({ tasks: Array.from({ length: 5 }, (_, i) => ({ id: taskPage(i + 1), name: `T${i}`, status: "To Do" })) }, { size: 2 });
  assert.equal((await w.ok(["sync", "places", "--input", folder])).ask.length, 5);
  const only = (name: string) => w.cli(["sync", "places", "--input", join(folder, name)]);
  assert.match((await only("places.tasks.1.json")).json.error.message, /INCOMPLETE_READ/);
  assert.match((await only("places.tasks.3.json")).json.error.message, /INCOMPLETE_READ/);
  const other = join(folder, "other");
  await mkdir(other);
  await writeFile(join(other, "places.goals.1.json"), await readFile(join(folder, "places.tasks.3.json"), "utf8"));
  assert.match((await w.cli(["sync", "places", "--input", other])).json.error.message, /not a page of the goals database/);
  assert.equal((await w.cli(["sync", "places", "--input", await jsonFile(w.root, {})])).json.error.code, "INPUT_INVALID");
  assert.equal((await w.cli(["sync", "places", "--input", folder, "--ids", "mtg-aaaaaaa1"])).json.error.code, "USAGE");
});

test("--ids is about what was just written, from the brain alone", async (context) => {
  const w = await places(context, EVERYTHING);
  const plan = await w.ok(["sync", "places", "--ids", "mtg-aaaaaaa2,mtg-aaaaaaa1"]);
  assert.deepEqual([pick(plan.ask, "title"), pick(plan.sure.notes, "title"), plan.not_read], [[["Edge sync"]], [["Kickoff call"]], []]);
  assert.deepEqual(pick((await w.ok(["sync", "places-fill", "--ids", "mtg-aaaaaaa2"])).placed, "id"), []);
  assert.equal((await w.cli(["sync", "places", "--ids", "mtg-zzzzzzz9"])).json.error.code, "UNKNOWN_ID");
});

test("a source and its whole Document are one thing: asked once, placed together and left together", async (context) => {
  const pair = [capture("src-aaaaaaa3", "Scan"), reference("ref-aaaaaaa3", "Scan, whole", { origin: "whole", sources: ["src-aaaaaaa3"] })];
  const w = await places(context, pair);
  const plan = await w.plan();
  assert.deepEqual(pick(plan.ask, "key", "keys"), [["no_area:src-aaaaaaa3", ["no_area:ref-aaaaaaa3", "no_area:src-aaaaaaa3"]]]);
  await w.record(plan, [{ key: "no_area:src-aaaaaaa3", answer: "leave" }]);
  assert.deepEqual((await w.plan()).ask, []);
  await w.apply((await w.record(await w.plan(), [{ key: "no_area:src-aaaaaaa3", answer: "area", area: CLIENTS }])).json.data.proposals);
  for (const path of ["sources/text/src-aaaaaaa3.md", "knowledge/references/ref-aaaaaaa3.md"]) assert.match(await readText(w.root, path), new RegExp(`^area: ${CLIENTS}$`, "m"));
  assert.deepEqual(await w.left(), []);
});

test("a damaged file stops every command that would ask again, and is never replaced", async (context) => {
  const w = await places(context, EVERYTHING);
  const plan = await w.plan(SPACE);
  await mkdir(join(w.root, "_assistant"), { recursive: true });
  for (const bad of ["{", '{"version":2,"left":[]}', '{"version":1,"left":[{"key":"no_area:mtg-aaaaaaa2"}]}', '{"version":1,"left":[{"key":"mtg-aaaaaaa2","at":"2026-11-06T10:00:00Z"}]}']) {
    await writeFile(join(w.root, "_assistant/places.json"), bad);
    for (const run of [await w.cli(["sync", "places"]), await w.cli(["sync", "places-fill"]), await w.record(plan, [{ key: taskKey(2), answer: "leave" }]), await findings(w.root, snapshot(), [])]) assert.equal(run.json.error?.code, "PLACES_UNREADABLE", run.stdout);
    assert.equal(await readText(w.root, "_assistant/places.json"), bad);
  }
});

test("while a job runs, the sure ones are placed and no answer is recorded", async (context) => {
  const w = await places(context, EVERYTHING);
  const plan = await jsonFile(w.root, await w.plan());
  const run = async (args: readonly string[]) => {
    const out: string[] = [];
    const code = await runCli([...args, "--brain", w.root, "--now", AS_OF, "--json"], { io: { stdout: { write: (text) => out.push(String(text)) }, stderr: { write: () => undefined } }, env: { UB_RUN_JOB: "catch-up" } });
    return { code, json: JSON.parse(out.join("")) };
  };
  assert.equal((await run(["sync", "places-record", "--plan", plan, "--input", await jsonFile(w.root, { answers: [{ key: "no_area:mtg-aaaaaaa2", answer: "leave" }] })])).json.error.code, "NOT_IN_A_JOB");
  assert.deepEqual(pick((await run(["sync", "places-fill"])).json.data.placed, "id"), [["mtg-aaaaaaa1"]]);
});

test("an old meeting, an archived Document, minutes and a person are never here", async (context) => {
  const w = await places(context, [
    call(5, "Long ago", { date: daysAgo(120) }), reference("ref-aaaaaaa5", "Put away", { lifecycle: "archived" }), capture("src-aaaaaaa5", "Old memo", { captured: stampAgo(120) }),
    capture("src-aaaaaaa6", "Minutes", { kind: "minutes" }), note({ id: "per-aaaaaaa1", type: "person", title: "Sam" }),
  ]);
  const plan = await w.plan();
  assert.deepEqual([plan.ask, plan.sure.notes], [[], []]);
});

test("an Area the user set on the row in Notion is theirs: a meeting and a capture take it, a Document is asked about its own, and a row that wasn't read is neither placed nor asked", async (context) => {
  const row = (n: number) => `e0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  for (const language of ["en", "es"] as const) {
    const w = await places(context, [
      call(1, "Kickoff call", { projects: ["prj-aaaaaaa1"], notion: row(1) }), call(2, "Edge sync", { notion: row(2) }), call(3, "Not read", { projects: ["prj-aaaaaaa1"], notion: row(3) }), call(4, "New area", { notion: row(4) }),
      reference("ref-aaaaaaa1", "Pricing notes", { notion: row(5) }), capture("src-aaaaaaa1", "Voice memo", { notion: row(6) }), call(6, "Gone page", { notion: row(7) }),
    ], { language });
    assert.deepEqual((await w.ok(["sync", "places"])).pages, [1, 2, 3, 4, 5, 6, 7].map(row));
    const read = { rows: { [row(1)]: [areaPage(2)], [row(2)]: [], [row(4)]: [areaPage(9)], [row(5)]: [areaPage(1)], [row(6)]: [areaPage(1)] }, unread: [row(3)] };
    const plan = await w.plan({}, read);
    assert.deepEqual(pick(plan.sure.notes, "title", "area_title", "from"), [["Kickoff call", "Finance", "notion"], ["Voice memo", "Clients", "notion"]], "not the project's Area: the user chose another");
    assert.deepEqual(pick(plan.later, "title", "reason"), [["New area", "notion"], ["Not read", "unread"]]);
    assert.deepEqual(pick(plan.ask, "title", "suggested"), [["Edge sync", []], ["Gone page", []], ["Pricing notes", [CLIENTS]]], "with no pull, a Document's Area is asked now, never left for later");
    assert.deepEqual((await w.ok(["sync", "places-fill"])).placed, [], "with no row read, nothing published is filled");
    assert.deepEqual(pick((await w.ok(["sync", "places-fill", "--input", await w.replies({}, read)])).placed, "title"), [["Kickoff call"], ["Voice memo"]]);
  }
});

test("two sessions answer the same task: the second finds the first one's yes and writes nothing over it; a session that stopped before applying is asked again", async (context) => {
  const w = await places(context);
  const space = { tasks: [{ id: taskPage(1), name: "Renew the licence", status: "To Do" }] };
  const [first, second] = [await w.plan(space), await w.plan(space)];
  const answer = (area: string) => [{ key: taskKey(1), answer: "area", area }];
  const recorded = (await w.record(first, answer(CLIENTS))).json.data;
  assert.deepEqual(pick((await w.plan(space)).ask, "title"), [["Renew the licence"]], "nothing was applied yet");
  await w.apply(recorded.proposals);
  for (const answers of [answer(FINANCE), [{ key: taskKey(1), answer: "leave" }]]) {
    const { data } = (await w.record(second, answers)).json;
    assert.deepEqual([data.placed_already, data.proposals, data.left], [[taskKey(1)], [], 0]);
  }
  assert.deepEqual(pick((await w.plan(space)).waiting, "title", "reason"), [["Renew the licence", "write"]]);
});

const pageRow = (n: number) => `e0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("the tasks of a project that was left, or that waits, are counted with it, and none comes back as a question", async (context) => {
  for (const [language, left, waits] of [
    ["en", '"Office move" (its task goes with it)', '"Loft" (its 2 tasks go with it; you said no or skip in the last 30 days)'],
    ["es", "«Office move» (y con él va su tarea)", "«Loft» (y con él van sus 2 tareas; dijiste que no o que la saltara en los últimos 30 días)"],
  ] as const) {
    const w = await places(context, [], { language });
    const space: Space = {
      projects: [{ id: projectPage(8), name: "Office move" }, { id: projectPage(9), name: "Loft" }],
      tasks: [{ id: taskPage(1), name: "Pack the boxes", project: [projectPage(8)] }, { id: taskPage(2), name: "Paint", project: [projectPage(9)] }, { id: taskPage(3), name: "Clean", project: [projectPage(9)] }],
    };
    const first = await w.plan(space);
    await w.record(first, [{ key: first.ask.find((item: any) => item.title === "Office move").key, answer: "leave" }]);
    await w.ok(["assistant", "dismiss", "--input", await jsonFile(w.root, { dismissals: [{ key: `no_area:notion:${projectPage(9)}`, reason: "" }] })]);
    const next = await w.plan(space);
    assert.deepEqual([pick(next.ask, "title"), pick(next.left, "title", "tasks"), pick(next.waiting, "title", "tasks")], [[], [["Office move", 1]], [["Loft", 2]]]);
    const { text } = await w.question(next, {}, ["--all"]);
    for (const words of [left, waits]) assert.ok(text.includes(words), `${words}\n${text}`);
    assert.equal((await w.question(next)).text, "", "nothing left is asked");
  }
});

test("an archived Area is no sure place for a task either, archived in the brain or in Notion: it is asked, and never offered", async (context) => {
  const away = { lifecycle: "reviewed", notion: areaPage(7), notion_fields: { as_of: "2026-11-01T09:00:00Z", archived: true } };
  const w = await places(context, [area("area-aaaaaaa7", "Put away", away), project("prj-aaaaaaa7", "Attic", "area-aaaaaaa7", { notion: projectPage(7) }), call(7, "Attic call", { projects: ["prj-aaaaaaa7"] })]);
  const plan = await w.plan({ tasks: [{ id: taskPage(1), name: "Sell the rest", project: [projectPage(3)] }, { id: taskPage(2), name: "Clear the attic", project: [projectPage(7)] }] });
  assert.deepEqual(plan.sure, { notes: [], tasks: [] });
  assert.deepEqual(pick(plan.ask, "title", "suggested"), [["Attic call", []], ["Clear the attic", []], ["Sell the rest", []]]);
  assert.ok(!plan.areas.some((item: any) => ["Put away", "Old shop"].includes(item.title)));
});

test("two Areas on the same thing, or an archived one, are asked with what the row has, and nothing is written before the answer; what was left isn't asked again", async (context) => {
  for (const language of ["en", "es"] as const) {
    const w = await places(context, [
      capture("src-aaaaaaa1", "Contract", { notion: pageRow(1) }), reference("ref-aaaaaaa1", "Contract, whole", { origin: "whole", sources: ["src-aaaaaaa1"], notion: pageRow(2) }),
      call(1, "Old call", { notion: pageRow(3) }), call(2, "Split call", { notion: pageRow(4) }), call(3, "Let be", { notion: pageRow(5) }), call(4, "Elsewhere", { notion: pageRow(6) }),
      capture("src-aaaaaaa2", "Lease", { notion: pageRow(7) }), reference("ref-aaaaaaa2", "Lease, whole", { origin: "whole", sources: ["src-aaaaaaa2"], area: FINANCE }),
    ], { language });
    const read = { rows: { [pageRow(1)]: [areaPage(1)], [pageRow(2)]: [areaPage(2)], [pageRow(3)]: [areaPage(3)], [pageRow(4)]: [areaPage(1), areaPage(2)], [pageRow(5)]: [], [pageRow(6)]: [areaPage(9)], [pageRow(7)]: [areaPage(1)] } };
    const first = await w.plan({}, read);
    await w.record(first, [{ key: "no_area:mtg-aaaaaaa3", answer: "leave" }]);
    read.rows[pageRow(5)] = [areaPage(1), areaPage(2)];
    const plan = await w.plan({}, { ...read, plan: { create: [], corrections: [] } });
    assert.deepEqual([plan.sure.notes, plan.later, pick(plan.left, "title")], [[], [], [["Let be"]]]);
    assert.deepEqual(pick(plan.ask, "title", "suggested"), [["Elsewhere", []], ["Old call", []], ["Split call", [CLIENTS, FINANCE]], ["Contract", [CLIENTS, FINANCE]], ["Lease", [CLIENTS, FINANCE]]]);
    assert.deepEqual((await w.ok(["sync", "places-fill", "--input", await w.replies({}, read)])).placed, []);
    const { text } = await w.question(plan);
    for (const words of language === "en"
      ? ['"Old call" (meeting, in Notion it has Old shop, archived): (a) another area', '"Split call" (meeting, in Notion it has Clients and Finance): (a) Clients (b) Finance', '"Contract" (capture, in Notion it has Clients and Finance; only the one you choose stays)', '"Lease" (capture, in Notion it has Clients, and in the brain Finance; only the one you choose stays)', '"Elsewhere" (meeting, in Notion it has an area the brain doesn\'t know)']
      : ["«Old call» (reunión, en Notion tiene Old shop, archivada): (a) otra área", "«Split call» (reunión, en Notion tiene Clients y Finance): (a) Clients (b) Finance", "«Contract» (captura, en Notion tiene Clients y Finance; solo se queda la que elijas)", "«Lease» (captura, en Notion tiene Clients, y en el cerebro Finance; solo se queda la que elijas)", "«Elsewhere» (reunión, en Notion tiene un área que el cerebro no conoce)"]) assert.ok(text.includes(words), `${words}\n${text}`);
    const before = await w.plan({}, read);
    assert.deepEqual(pick(before.later, "title", "reason"), [["Elsewhere", "notion"]], "before the pull, an Area that is new to the brain may still come");
    assert.deepEqual(pick(before.ask, "title"), [["Old call"], ["Split call"], ["Contract"], ["Lease"]]);
  }
});

test("the Area chosen replaces what a capture's and a Document's row had when it was asked, never one set since; a meeting's row keeps its own", async (context) => {
  for (const language of ["en", "es"] as const) {
    const w = await places(context, [
      call(1, "Split call", { notion: pageRow(1) }), capture("src-aaaaaaa1", "Voice memo", { notion: pageRow(2), notion_published: { Area: [] } }), reference("ref-aaaaaaa1", "Pricing notes", { notion: pageRow(3) }),
      reference("ref-aaaaaaa2", "Old terms", { notion: pageRow(4), notion_published: { Area: [] } }), reference("ref-aaaaaaa3", "Not answered", { notion: pageRow(5) }),
    ], { language });
    const asked: Record<string, string[]> = { [pageRow(1)]: [areaPage(1), areaPage(2)], [pageRow(2)]: [areaPage(1), areaPage(2)], [pageRow(3)]: [areaPage(1)], [pageRow(4)]: [areaPage(3)], [pageRow(5)]: [areaPage(1)] };
    const plan = await w.plan({}, { rows: asked });
    const rowsOf = (title: string) => plan.ask.find((item: any) => item.title === title).row_had;
    assert.deepEqual([rowsOf("Split call"), rowsOf("Voice memo"), rowsOf("Old terms")], [[], [{ id: "src-aaaaaaa1", area: [areaPage(1), areaPage(2)] }], [{ id: "ref-aaaaaaa2", area: [areaPage(3)] }]]);
    const keyOf = (title: string) => plan.ask.find((item: any) => item.title === title).key;
    const { proposals } = (await w.record(plan, ["Split call", "Voice memo", "Pricing notes", "Old terms"].map((title) => ({ key: keyOf(title), answer: "area", area: FINANCE })))).json.data;
    const planFile = await jsonFile(w.root, plan);
    const hold = () => w.ok(["sync", "places-record", "--plan", planFile, "--applied"]);
    assert.deepEqual((await hold()).held, [], "nothing is held before the answer is applied, or the row would read as one to empty");
    await w.apply(proposals);
    const column = language === "en" ? "Area" : "Área";
    const ids = ["mtg-aaaaaaa1", "src-aaaaaaa1", "ref-aaaaaaa1", "ref-aaaaaaa2"];
    const areaSent = async () => Object.fromEntries((await w.ok(["sync", "render", "--ids", ids.join(","), "--preview"])).items.map((item: any) => [item.id, item.properties[column]]));
    const finance = { type: "relation", value: [areaPage(2)] };
    assert.deepEqual((await areaSent())["ref-aaaaaaa2"], { ...finance, expect: [] }, "a run that stops here replaces nothing");
    assert.deepEqual((await hold()).held, ["ref-aaaaaaa1", "ref-aaaaaaa2", "src-aaaaaaa1"]);
    assert.deepEqual(await areaSent(), {
      "mtg-aaaaaaa1": { ...finance, mode: "if_empty" }, "src-aaaaaaa1": { ...finance, expect: [areaPage(1), areaPage(2)] }, "ref-aaaaaaa1": { ...finance, expect: [areaPage(1)] }, "ref-aaaaaaa2": { ...finance, expect: [areaPage(3)] },
    });

    const { items } = await w.ok(["sync", "render", "--ids", ids.join(","), "--preview"]);
    const publish = async (rows: Record<string, string[]>) => {
      const now = structuredClone(rows);
      const relation = (areas: string[]) => ({ id: "ara", type: "relation", relation: areas.map((id) => ({ id })), has_more: false });
      const send = async (method: string, path: string, body?: any) => {
        const id = path.split("/")[2]!;
        if (path.startsWith("/databases/")) return { status: 200, headers: {}, body: { object: "database", id, data_sources: [{ id: "ds" }] } };
        if (path.startsWith("/data_sources/")) return { status: 200, headers: {}, body: { object: "data_source", id, properties: { [column]: { id: "ara", type: "relation" } } } };
        if (method === "PATCH" && body.properties[column] !== undefined) now[id] = body.properties[column].relation.map((area: any) => area.id);
        return { status: 200, headers: {}, body: { object: "page", id, last_edited_time: "2026-01-01T09:00:00.000Z", in_trash: false, properties: { [column]: relation(now[id]!) } } };
      };
      const results: PublishResult[] = [];
      const noWait = { sleep: async () => {}, clock: () => 0, interval: 0, timeout: 5_000, backoff: [1], patience: 10_000 };
      await publishItems(send, { root: w.root, render: { rendered_at: AS_OF, snapshot: null, items: items.map((item: any) => ({ ...item, properties: { [column]: item.properties[column] }, body: null, sections: null })) }, readFrom: AS_OF, baseline: () => ({}), now: () => new Date(AS_OF) }, results, noWait);
      return { now, kept: results.flatMap((item) => (item.kept ?? []).map((entry) => [item.id, entry.property, entry.reason])).sort() };
    };
    const quiet = await publish(asked);
    assert.deepEqual(quiet.now, { ...asked, [pageRow(2)]: [areaPage(2)], [pageRow(3)]: [areaPage(2)], [pageRow(4)]: [areaPage(2)] }, "the meeting's row keeps both");
    assert.deepEqual(quiet.kept, [["mtg-aaaaaaa1", column, "NOT_EMPTY"]]);
    const since = { ...asked, [pageRow(2)]: [areaPage(1)], [pageRow(3)]: [areaPage(1), areaPage(4)], [pageRow(4)]: [] };
    const edited = await publish(since);
    assert.deepEqual(edited.now, since, "what the user set, or emptied, after the question stays");
    assert.deepEqual(edited.kept, [["mtg-aaaaaaa1", column, "NOT_EMPTY"], ...["ref-aaaaaaa1", "ref-aaaaaaa2", "src-aaaaaaa1"].map((id) => [id, column, "CHANGED_IN_NOTION"])]);

    await w.ok(["sync", "record", "--input", await jsonFile(w.root, { records: [{ id: "ref-aaaaaaa1", notion: pageRow(3), synced_at: "2099-01-01T00:00:00Z", published: { Area: [areaPage(2)] } }] })]);
    assert.deepEqual((await hold()).held, [], "held once; a note published since keeps what was published");
    for (const args of [["--plan", planFile], ["--plan", planFile, "--applied", "--input", planFile]]) assert.equal((await w.cli(["sync", "places-record", ...args])).json.error.code, "USAGE");
  }
});

test("the skill gives the baseline before the publish, writes by hand only on what the row had, and says what each kind of row shows", async () => {
  const skill = (path: string) => readFile(join(import.meta.dirname, "..", "brain", path), "utf8");
  const steps = await skill("brain-catch-up/references/places.md");
  assert.match(steps, /places-record --plan places-plan\.json --applied/);
  assert.match(steps, /a meeting's row keeps/i);
  for (const path of ["brain-sync/references/writes.md", "brain-ingest/references/notion.md"]) assert.match(await skill(path), /`"expect"`[^\n]*read[^\n]*exactly/, path);
});

test("two Areas with one title are told apart by their Domain, and by their id when that isn't enough", async (context) => {
  const w = await places(context, [domain("dom-aaaaaaa2", "Home"), area("area-aaaaaaa8", "clients", { domain: "dom-aaaaaaa2", notion: areaPage(8) }), project("prj-aaaaaaa8", "Garden", "area-aaaaaaa8", { notion: projectPage(8) }), call(1, "Split sync", { projects: ["prj-aaaaaaa1", "prj-aaaaaaa8"] }), call(2, "Garden call", { projects: ["prj-aaaaaaa8"] })]);
  const plan = await w.plan();
  assert.equal((await w.question(plan)).text, '1 thing has no place: "Split sync". clients (Home) or Clients (Work)? (a) clients (Home) (b) Clients (Work) (c) another area (d) leave it.\n');
  assert.deepEqual(pick(plan.sure.notes, "title", "area_title"), [["Garden call", "clients (Home)"]]);
  const same = await places(context, [area("area-aaaaaaa8", "Clients", { domain: "dom-aaaaaaa1", notion: areaPage(8) }), area("area-aaaaaaa9", "Lab", { notion: areaPage(9) })]);
  assert.deepEqual((await same.plan()).areas.map((item: any) => item.title), ["Clients (Work, area-aaaaaaa1)", "Clients (Work, area-aaaaaaa8)", "Finance", "Lab", "Lab (Work)"]);
});

test("an answer about something that changed since the question is named with its reason, and the others are recorded", async (context) => {
  for (const language of ["en", "es"] as const) {
    const w = await places(context, [area("area-aaaaaaa8", "Shop", { notion: areaPage(8) }), call(1, "Keep me"), call(2, "Gone"), call(3, "Renamed"), call(4, "Place me"), call(5, "Shop call"), reference("ref-aaaaaaa1", "Put away"), call(6, "Proposed")], { language });
    const plan = await w.plan({ tasks: [{ id: taskPage(1), name: "Lab task" }] });
    const file = (id: string) => join(w.root, id.startsWith("ref") ? `knowledge/references/${id}.md` : id.startsWith("area") ? `areas/${id}.md` : `knowledge/meetings/${id}.md`);
    const change = async (id: string, from: string | RegExp, to: string) => { const path = file(id); const was = await readFile(path, "utf8"); const now = was.replace(from, to); assert.notEqual(was, now, id); await writeFile(path, now); };
    await rm(file("mtg-aaaaaaa2"));
    await change("mtg-aaaaaaa3", /^title: .*$/m, "title: Another meeting");
    await change("ref-aaaaaaa1", /^lifecycle: .*$/m, "lifecycle: archived");
    await change("area-aaaaaaa8", /^lifecycle: .*$/m, "lifecycle: archived");
    const proposed = (await w.record(plan, [{ key: "no_area:mtg-aaaaaaa6", answer: "area", area: CLIENTS }])).json.data.proposals;
    await w.ok(["proposal", "new", "--input", await jsonFile(w.root, withPassages({ proposals: proposed }))]);
    const run = await w.record(plan, [
      { key: "no_area:mtg-aaaaaaa1", answer: "leave" }, { key: "no_area:mtg-aaaaaaa2", answer: "leave" }, { key: "no_area:mtg-aaaaaaa3", answer: "area", area: FINANCE }, { key: "no_area:mtg-aaaaaaa4", answer: "area", area: CLIENTS },
      { key: "no_area:mtg-aaaaaaa5", answer: "area", area: "area-aaaaaaa8" }, { key: "no_area:ref-aaaaaaa1", answer: "leave" }, { key: taskKey(1), answer: "area", area: LAB }, { key: "no_area:mtg-aaaaaaa6", answer: "leave" },
    ]);
    assert.equal(run.code, 0, run.stdout);
    const { data } = run.json;
    assert.deepEqual(pick(data.not_recorded, "title", "reason"), [["Gone", "changed"], ["Renamed", "changed"], ["Shop call", "area_gone"], ["Put away", "changed"], ["Lab task", "area_unpublished"], ["Proposed", "waiting"]]);
    assert.deepEqual([data.left, pick(data.proposals, "target", "after"), await w.left()], [1, [["mtg-aaaaaaa4", CLIENTS]], ["no_area:mtg-aaaaaaa1"]]);
    for (const { why } of data.not_recorded) assert.match(why, language === "en" ? /\b(?:changed|archived|page|waits)\b/ : /cambió|archivó|página|espera/);
  }
});

test("a scheduled run with nothing else waiting still writes a sure place: the skill and the contract say so", async () => {
  const skill = await readFile(join(import.meta.dirname, "..", "brain/brain-catch-up/references/unattended.md"), "utf8");
  const stop = skill.split("\n").find((line) => line.startsWith("1. **Nothing waiting and nothing failed: stop.**"))!;
  assert.match(stop, /So is an item in `sure\.notes` of `brain sync places/);
  const row = skill.split("\n").find((line) => line.includes("| Any other open row with no Area"))!;
  assert.match(row, /A sure one is waiting work for step 1 above/);
  const contract = await readFile(join(import.meta.dirname, "..", "spec/cli.md"), "utf8");
  assert.match(contract.split("\n").find((line) => line.startsWith("| Any other open row with no Area"))!, /A sure place is waiting work/);
});
