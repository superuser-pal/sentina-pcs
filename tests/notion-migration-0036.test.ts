import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { MODULE_DEFAULTS } from "../src/lib/modules.ts";
import { checkNotionSpace } from "../src/lib/notion-check.ts";
import { label, manifestDatabase, notionManifest, type ManifestOption, type ManifestProperty } from "../src/lib/notion-manifest.ts";
import { notionMigrations, notionMigrationsLine } from "../src/lib/notion-migrations.ts";
import { isBrainAgent, rowInEnglish, sendInEnglish, taskForSpace } from "../src/lib/space-names.ts";
import { section, tableRows } from "./notion-design-read.ts";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const FILE = "0036-to-review-who-does-it-and-a-few-fields-first.md";
const MIGRATION = `notion/migrations/${FILE}`;

function between(text: string, from: string, to: string): string {
  const start = text.indexOf(from);
  assert.ok(start >= 0, from);
  const end = text.indexOf(to, start + from.length);
  assert.ok(end > start, to);
  return text.slice(start, end);
}
const property = (database: string, key: string): ManifestProperty => manifestDatabase(database)!.properties.find((entry) => entry.key === key)!;
const names = (entry: ManifestProperty | ManifestOption) => [label(entry), label(entry, "es")];

test("migration 0036 is 0.26.0's one migration, the newest, its version in TEMPLATE.md, the Spanish copy and the manifest", async () => {
  const files = (await readdir(join(root, "notion/migrations"))).filter((name) => /^\d{4}-/.test(name)).sort();
  assert.equal(files.at(-1), FILE);
  const migration = await read(MIGRATION);
  assert.match(migration, /change it to `Template version: 0036`/);
  assert.match(await read("notion/migrations/README.md"), new RegExp(`^\\| \\[0036\\]\\(${FILE.replace(/\./g, "\\.")}\\) \\| 0\\.26\\.0's one migration`, "m"));
  assert.equal((await read("notion/TEMPLATE.md")).match(/\| \*\*Template version\*\* \| `(\d{4})` \|/)?.[1], "0036");
  assert.equal(notionManifest().template_version, "0036");
  assert.doesNotMatch(await read("notion/es/template.md"), /Template version: 0035/);
  assert.deepEqual((await notionMigrations(root, { notion: { template_version: "0035" } })).newer, [FILE]);
  const current = await notionMigrations(root, { notion: { template_version: "0036" } });
  assert.deepEqual(current.newer, []);
  assert.match(notionMigrationsLine(root, current), /your space has every migration \(template 0036\)/);
});

test("each step of 0036 says its undo and its read-back, and To review exists before Today or a folder names it", async () => {
  const migration = await read(MIGRATION);
  const steps = migration.slice(0, migration.indexOf("## What this migration doesn't do")).split(/^### /m).slice(1);
  assert.deepEqual(steps.map((step) => step.slice(0, 2)), ["F1", "A1", "A2", "A3", "A4", "A5", "B1", "B2", "B3", "C1", "C2", "D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8", "E1", "E2", "E3", "E4", "G1", "G2", "H1", "H2", "H3", "H4", "H5", "L1", "L2"]);
  for (const step of steps) for (const part of [/\*\*Undo:\*\*/, /\*\*Read back(?::\*\*|\*\* \()/]) assert.match(step, part, step.slice(0, 40));
  for (const step of steps.filter((each) => !/^[ADFL]1/.test(each))) assert.match(step, /\*\*Already done\?\*\*/, step.slice(0, 40));
  assert.match(migration, /At no point is a task in a status that Today doesn't show/);
});

test("the status step sends every option with its id and group, takes the group's name from the database, and ends by hand where it fails", async () => {
  const step = between(await read(MIGRATION), "### A2 · ", "### A3 · ");
  assert.match(step, /\*\*every\*\* option it has, each with its id, name, colour and group/);
  assert.match(step, /\*\*An option left out of the list is deleted,\*\*/);
  assert.match(step, /The group's name is the one the database gives for Doing's group, never one you type/);
  assert.match(step, /\{ "name": "To review", "color": "yellow", "group": "<Doing's group>" \}/);
  assert.match(step, /`default_option` is a status that Today shows, or the one you said you want, or is still `null` if it was `null`/);
  const byHand = between(step, "**By hand:**", "**What is known:**");
  for (const name of [...names(property("tasks", "status").options!.find((option) => option.key === "to_review")!), "En curso"]) assert.ok(byHand.includes(`**${name}**`), name);
});

test("the migration's names are the manifest's, in both languages, and no field of the design is gone", async () => {
  const migration = await read(MIGRATION);
  const status = property("tasks", "status").options!;
  for (const index of [0, 1] as const) assert.ok(migration.includes(status.map((option) => names(option)[index]).join(", ")), `the statuses, ${index}`);
  const agent = property("tasks", "agent");
  assert.deepEqual([names(agent), agent.former], [["Who does it", "Quién la hace"], { en: ["Agent"], es: ["Agente"] }]);
  assert.deepEqual([agent.options!.map((option) => option.key), names(agent.options![0]!), agent.options![0]!.former], [["brain"], ["AI", "IA"], { en: ["Brain"], es: ["Cerebro"] }]);
  assert.ok(migration.includes("| Tasks · Agent, Brain → Who does it, AI | Tareas · Agente, Cerebro → Quién la hace, IA |"));
  for (const [database, key] of [["tasks", "process"], ["inbox", "date"]] as const) for (const name of names(property(database, key))) assert.ok(migration.includes(`"${name}"`) || migration.includes(`\`${name}\``), name);
  assert.equal(property("tasks", "process").target, "skills");
});

interface Task { name: string; status: string; due: "past" | "today" | "future" | null; ai: boolean; area: boolean }
const DUES = ["past", "today", "future", null] as const;
const tasksWith = (statuses: readonly string[]): Task[] => statuses.flatMap((status) => DUES.flatMap((due) => [true, false].flatMap((ai) => [true, false].map((area) =>
  ({ name: `${status}/${due}/${ai}/${area}`, status, due, ai, area })))));

function condition(text: string, task: Task): boolean {
  const [, is, isNot] = /^Status is (?:(?!not )(.+)|not (.+))$/.exec(text) ?? [];
  if (is !== undefined) return is.split(/, | or /).includes(task.status);
  if (isNot !== undefined) return task.status !== isNot;
  const known: Readonly<Record<string, boolean>> = {
    "Due is on or before today": task.due === "past" || task.due === "today", "Due is after today": task.due === "future", "Due is empty": task.due === null,
    "Who does it is AI": task.ai, "Agent is Brain": task.ai, "Area is empty": !task.area,
  };
  return known[text] ?? assert.fail(`a condition this test doesn't know: ${text}`);
}
const shows = (filter: string, task: Task): boolean => filter.split(" **or** ").some((group) => group.replace(/^\((.*)\)$/, "$1").split(" · ").every((each) => condition(each.trim(), task)));

interface View { place: string; filter: string }
async function viewsOfTasks(): Promise<View[]> {
  const guide = await read("notion/views-guide.md");
  const page = tableRows(section(guide, /^## 2\. Tasks/m, /^## 3\. /m)).filter((row) => row.Filter !== undefined).map((row) => ({ place: row.Tab!, filter: row.Filter! }));
  const others = tableRows(guide).flatMap((row) => {
    const filter = Object.entries(row).find(([head]) => head.startsWith("Filter"))?.[1];
    return row.Database === "Tasks" && filter !== undefined ? [{ place: row["View name"]!.replace(/ \*\(.*/, ""), filter }] : [];
  });
  const inTabs = tableRows(section(guide, /^### The (?:Areas|Projects) page template/m, /^## 9a/m)).filter((row) => row.Database === "Tasks")
    .flatMap((row) => Object.values(row).flatMap((cell) => [...cell.matchAll(/([A-Z][A-Za-z ]+?) \((Status is [^)]+)\)/g)].map(([, name, filter]) => ({ place: `page · ${name}`, filter: filter! }))));
  return [...page, ...others, ...inTabs];
}
const IN_THE_VIEWS_GUIDE_OF_0_25_0: readonly View[] = [
  { place: "Today", filter: "Status is To Do or Doing · Due is on or before today" },
  { place: "Upcoming", filter: "Status is To Do or Doing · Due is after today" },
  { place: "No date", filter: "Status is To Do or Doing · Due is empty" },
  { place: "Waiting On", filter: "Status is Waiting On" },
  { place: "Someday", filter: "Status is Someday" },
  { place: "Done", filter: "Status is Done" },
  { place: "For the brain", filter: "Agent is Brain · Status is To Do or Doing" },
  { place: "Due", filter: "Status is not Done · Status is not Won't Do · Due is on or before today" },
  { place: "Due today", filter: "Status is To Do or Doing · Due is on or before today" },
  { place: "Tasks with no place", filter: "Area is empty · Status is not Done · Status is not Won't Do" },
  { place: "Tasks", filter: "Status is not Done · Status is not Won't Do" },
  ...["an area", "a project"].flatMap(() => [
    { place: "page · Open", filter: "Status is To Do or Doing" },
    { place: "page · Waiting On", filter: "Status is Waiting On" },
    { place: "page · Done", filter: "Status is Done" },
  ]),
];
const NEW_ON_HOME = ["Today's tasks", "Open tasks"];
const ON_THE_HOME_OF_0_25_0 = ["Due", "Due today"];
const FACTORY_BOARD_OF_0_25_0 = "Board grouped by Status · **Factory** contains **This page**, and (Last edited time is within *Past month* (relative), **or** Status is not Done and Status is not Won't Do)";

test("every view of Tasks shows the rows it showed in 0.25.0", async () => {
  const views = (await viewsOfTasks()).filter(({ place }) => !NEW_ON_HOME.includes(place));
  const moved: Readonly<Record<string, string>> = { Upcoming: "Next", "No date": "Next", Someday: "Next", "Waiting On": "Waiting", "For the brain": "For AI" };
  const spaces = section(await read("notion/views-guide.md"), /^## 7a\. Sort/m, /^## 7b\./m);
  assert.match(spaces, /its tabs stay below with their views, "… with no place" \(views 8a to 8f\), as they were/);
  const earlier = IN_THE_VIEWS_GUIDE_OF_0_25_0.filter(({ place }) => !["Tasks with no place", ...ON_THE_HOME_OF_0_25_0].includes(place)).map(({ place, filter }) => ({ place: moved[place] ?? place, filter }));
  const before = tasksWith(["To Do", "Doing", "Waiting On", "Someday", "Done", "Won't Do", "An option of yours"]);
  const rows = (text: string) => before.filter((task) => shows(text, task)).map(({ name }) => name);
  const shown = (list: readonly View[]) => list.map(({ place, filter }) => `${place}: ${rows(filter).join(", ")}`).sort();
  assert.deepEqual(shown(views), shown(earlier));
  for (const { place, filter } of views) assert.ok(rows(filter).length > 0, place);
  assert.ok((await read("notion/views-guide.md")).includes(FACTORY_BOARD_OF_0_25_0));
  const migration = await read(MIGRATION);
  assert.match(between(migration, "### L1 · ", "### L2 · "), /\*\*Every view shows the rows it showed,\*\*/);
});

test("each step that writes a field reads what is there first, in either language, and changes nothing of another kind", async () => {
  const migration = await read(MIGRATION);
  const states = tableRows(between(migration, "### B1 · ", "### B2 · "));
  const thenOf = (start: string) => states.find((row) => row["Tasks has"]!.startsWith(start))?.Then ?? assert.fail(start);
  assert.match(thenOf("**Who does it**, a select with AI and no Brain; no Agent"), /only 5/);
  assert.match(thenOf("**Agent**, a select with Brain and no AI; no Who does it"), /^2 to 5$/);
  assert.match(thenOf("**Agent**, a select with AI and no Brain; no Who does it"), /^3 to 5$/);
  assert.match(thenOf("**Who does it**, a select with Brain and no AI; no Agent"), /^2 on that field, the description of 3, then 4 and 5$/);
  assert.match(thenOf("**Neither,** and no select of another name"), /^1, then 5$/);
  for (const start of ["**Neither,** but a select of another name", "**Anything else:**"]) assert.match(thenOf(start), /^Change nothing/);
  assert.equal(states.length, 7);
  const b1 = between(migration, "### B1 · ", "### B2 · ");
  assert.match(b1, /\*\*Only 3's second write sends options to a field that exists,\*\* and it sends every one, each with its id, as just read/);
  assert.match(b1, /In Spanish, read Agente for Agent, Quién la hace for Who does it, Cerebro for Brain and IA for AI; a name counts in either language/);
  assert.match(b1, /reads the properties again just before the write, and goes back to the table/);
  const sent = [...b1.matchAll(/```json\n([\s\S]*?)```/g)].map(([, json]) => JSON.parse(json!) as Record<string, object>);
  assert.deepEqual(sent.map((each) => Object.values(each).map((value) => Object.keys(value))), [[["name"]], [["select", "description"]]], "the rename alone, then the description beside the type's options");
  for (const [from, to, spanish] of [["### B2 · ", "### B3 · ", "Proceso"], ["### B3 · ", "## Part C", "Fecha"]] as const) {
    const step = between(migration, from, to);
    assert.ok(step.indexOf(`(**${spanish}**)`) < step.indexOf("```json"), from);
    assert.match(step, /\*\*A property of either name [^\n]*change nothing, report it and ask/, from);
    assert.match(step, /\*\*Missing:\*\* read the properties again just before the write, and start at 1/, from);
    assert.match(step, /\*\*Undo:\*\*[^\n]*only where this step added it/, from);
  }
  const status = between(migration, "### A2 · ", "### A3 · ");
  assert.match(status, /\(\*\*Por revisar\*\*, or either name in other capitals\)/);
  assert.match(status, /\*\*Status isn't a status property:\*\* change nothing, report it and stop here/);
  assert.match(status, /\*\*Undo:\*\* only where this step added To review[^\n]*reads Status again just before the write/);
});

test("a task in To review shows in Today whatever its Due, in Open on area and project pages, in the views of every open task, and nowhere else", async () => {
  const views = await viewsOfTasks();
  const review = tasksWith(["To review"]);
  const whole = views.filter(({ filter }) => review.every((task) => shows(filter, task))).map(({ place }) => place);
  const some = views.filter(({ place, filter }) => !whole.includes(place) && review.some((task) => shows(filter, task))).map(({ place }) => place);
  assert.deepEqual([whole, some], [["Today", "Today's tasks", "Open tasks", "Tasks", "page · Open", "page · Open"], []]);
  const table = between(await read("notion/views-guide.md"), "**Where a task set to To review shows**", "\n---");
  for (const place of ["**Today** on this page", "Home's **Today's tasks** and **Open tasks**", "a Domain home's **Tasks**", "a Factory's board", "**Tasks with no place**", "**Due today** of a Home made before 0.26.0", "**Open**, in the tab Tasks of its area and project pages"]) assert.ok(table.includes(place), place);
  assert.equal((await read("notion/prompts/06-templates.md")).split('"Open" Status is To Do, Doing or To review;').length - 1, 2);
  const step = between(await read(MIGRATION), "### A4 · ", "### A5 · ");
  for (const name of ["**Status is To Do, Doing or To review**", "**Por revisar**", "**Abiertas**", "**Tareas abiertas**"]) assert.ok(step.includes(name), name);
});

test("the fields shown first are 0193's, in the design, the views guide and the migration, and every other field is in More or hidden", async () => {
  const decision = tableRows(section(await read("decisions/0193-a-shorter-notion-and-a-place-for-everything.md"), /^### 3\. Fields/m, /^### 4\. /m));
  const design = tableRows(await read("docs/notion-space-design.md")).filter((row) => row["Shown first"] !== undefined);
  const guide = tableRows(await read("notion/views-guide.md")).filter((row) => row["Shown first (in order)"] !== undefined);
  const migration = tableRows(section(await read(MIGRATION), /^### C1 · /m, /^## The last steps/m));
  const list = (cell: string) => cell.replaceAll(/\*\([^)]*\)\*/g, "").split(",").map((name) => name.trim()).filter((name) => name !== "" && name !== "—");
  assert.equal(decision.length, 11);
  for (const row of decision) {
    const database = row.Database === "Organisations" ? "Orgs" : row.Database!;
    const [always, filled] = row["Shown first"]!.split(";");
    const first = list(always!).filter((name) => name !== "Name");
    const whenFilled = list((filled ?? "").replace(/ when .*$/, "").replace(" and ", ", "));
    const inDesign = design.find((each) => each.Database === database)!;
    assert.deepEqual([list(inDesign["Shown first"]!), list(inDesign["Shown only when filled"]!)], [["Name", ...first], whenFilled], `${database}: the design`);
    const inMigration = migration.find((each) => each["Database · in Spanish"]!.startsWith(`${database} · `))!;
    assert.deepEqual([list(inMigration["Shown first, below the title"]!), list(inMigration["Hidden when empty"]!)], [first, whenFilled], `${database}: the migration`);
    const inGuide = guide.find((each) => each.Database === database)!;
    const [shown, hiddenWhenEmpty] = inGuide["Shown first (in order)"]!.split("; hidden when empty:");
    assert.deepEqual([list(shown!), list(hiddenWhenEmpty ?? "")], [first, whenFilled], `${database}: the guide`);
    const listed = new Set(["Name", ...first, ...whenFilled, ...list(inGuide["Heading (in order)"]!), ...list(inGuide["More, collapsed (in order)"]!), ...list(inGuide.Hidden!)]);
    const missing = manifestDatabase(notionManifest().databases.find((entry) => label(entry) === database)!.key)!.properties.filter((entry) => entry.retired === undefined).map((entry) => label(entry)).filter((name) => !listed.has(name));
    assert.deepEqual(missing, [], `${database}: a field in no place`);
  }
});

test("brain notion check finds nothing missing in a space that has 0036, in either language", () => {
  const live = notionManifest().databases.filter((entry) => entry.retired === undefined && entry.optional !== true);
  const idOf = (key: string): string => `c7730000-0000-4000-8000-${String(live.findIndex((entry) => entry.key === key)).padStart(12, "0")}`;
  for (const language of ["en", "es"]) {
    const config = {
      modules: Object.fromEntries(Object.keys(MODULE_DEFAULTS).map((module) => [module, true])),
      notion: {
        ...(language === "en" ? {} : { language }),
        databases: Object.fromEntries(live.filter(({ key }) => !["tasks", "skills", "spaces"].includes(key)).map(({ key }) => [key, idOf(key)])),
        tasks: { database: idOf("tasks"), status_type: "status", properties: { title: label(property("tasks", "name"), language), agent: label(property("tasks", "agent"), language) } },
      },
    };
    const spaceWith = (left: (key: string) => boolean) => ({
      format: 1, language, pages: [],
      databases: live.map((entry) => ({ id: idOf(entry.key), title: label(entry, language), properties: entry.properties.filter((each) => each.retired === undefined && left(`${entry.key}.${each.key}`))
        .map((each) => ({ name: label(each, language), type: each.type, ...(each.options === undefined ? {} : { options: each.options.map((option) => label(option, language)) }) })) })),
    });
    const result = checkNotionSpace(spaceWith(() => true), config);
    assert.deepEqual(result.drift, [], language);
    assert.ok(result.checked.databases.includes("tasks") && result.checked.databases.includes("inbox"), language);
    assert.deepEqual(checkNotionSpace(spaceWith((key) => key !== "inbox.date"), config).drift.map((each) => each.key), ["inbox.date"], language);
  }
});

test("the option the brain writes follows the mapped field's name, before and after the rename, in either language", () => {
  const written = (language: string | undefined, name: string, value = "Brain") => {
    const config = { notion: { ...(language === undefined ? {} : { language }), tasks: { properties: { agent: name } } } };
    return (taskForSpace(config, { [name]: { type: "select", value } })[name] as { value: string }).value;
  };
  assert.deepEqual([written(undefined, "Agent"), written(undefined, "Who does it")], ["Brain", "AI"]);
  assert.deepEqual([written("es", "Agente"), written("es", "Quién la hace")], ["Cerebro", "IA"]);
  assert.deepEqual([written(undefined, "Assigned to"), written("es", "Asignada a")], ["Brain", "Cerebro"], "a field of the user's own name: as before 0.26.0");
  assert.equal(written(undefined, "Who does it", "Someone else's"), "Someone else's");
  const other = { Name: { type: "title", value: "A task" } };
  assert.equal(taskForSpace({ notion: { tasks: { properties: { agent: "Who does it" } } } }, other), other);
});

test("where the schema is at hand, the option sent is the one the field holds, whatever the field is called", async () => {
  const database = "c7730000-0000-4000-8000-000000000001";
  for (const [name, held, expected] of [["Asignada a", "IA", "IA"], ["Asignada a", "Brain", "Brain"], ["Asignada a", "AI", "AI"], ["Quién la hace", "Cerebro", "Cerebro"], ["Agente", "IA", "IA"]] as const) {
    const bodies: unknown[] = [];
    const send = sendInEnglish(async (method, _path, body) => {
      if (method === "POST") bodies.push(body);
      return { status: 200, headers: new Headers(), body: { object: "data_source", id: database, parent: { type: "database_id", database_id: database }, properties: { [name]: { type: "select", select: { options: [{ name: held }, { name: "Sam" }] } } } } };
    }, { notion: { language: "es", tasks: { database, properties: { agent: name } } } });
    await send("GET", `/data_sources/${database}`, undefined);
    await send("POST", "/pages", { parent: { data_source_id: database }, properties: { [name]: { select: { name: "Brain" } } } });
    assert.deepEqual(bodies, [{ parent: { data_source_id: database }, properties: { [name]: { select: { name: expected } } } }], `${name}, ${held}`);
  }
});

test("the agent that writes a task for the brain reads the field's options first", async () => {
  for (const path of ["spec/notion-manifest.md", ".agents/skills/brain-tasks/references/tasks-for-the-brain.md"]) assert.match(await read(path), /the one of (?:the four it holds|AI, Brain, IA or Cerebro it has)/, path);
});

test("a task of the brain is known under all four names, and a row handed in says the English one", () => {
  for (const name of ["AI", "IA", "Brain", "Cerebro", " ai "]) assert.equal(isBrainAgent(name), true, name);
  for (const name of ["", "Sam", "Ai Weiwei"]) assert.equal(isBrainAgent(name), false, name);
  const config = { notion: { language: "es", tasks: { properties: { agent: "Quién la hace", status: "Estado" } } } };
  assert.deepEqual(rowInEnglish(config, "tasks", { "Quién la hace": "IA", Estado: "Por revisar" }), { "Quién la hace": "AI", Estado: "To review" });
  assert.deepEqual(rowInEnglish(config, "tasks", { "Quién la hace": "Cerebro" }), { "Quién la hace": "AI" });
});

test("a tasks database of the user's own is skipped by the migration and offered each change with its own yes, and a no changes nothing else", async () => {
  const migration = await read(MIGRATION);
  assert.match(between(migration, "### A1 · ", "### A2 · "), /\*\*Your own tasks database is mapped\*\*[^\n]*skip them too and say so\. Nothing in your database changes here/);
  const offers = between(await read("spec/setup.md"), "#### 6.2.5 ", "### 6.3 ");
  const skill = between(await read(".agents/skills/brain-connect-notion/references/modules.md"), "## Who does it, To review and Process", "\n## ");
  for (const text of [offers, skill]) {
    for (const question of ["Add a Who does it property to your tasks database", "Add the status To review, for work that is finished", "Rename Agent to Who does it, and its option Brain to AI?", "Add a Process relation to your tasks database"]) assert.ok(text.includes(question), question);
  }
  assert.match(offers, /a no, or a write that fails, changes nothing else, and everything works without it/);
});

const PAGES: ReadonlyArray<readonly [string, string, string, readonly string[], readonly string[]]> = [
  ["tasks_space", "Tasks", "Tareas", ["Today", "Next", "Waiting", "For AI", "Done"], ["Hoy", "Próximas", "En espera", "Para la IA", "Completadas"]],
  ["projects_space", "Projects", "Proyectos", ["Active", "Deadlines", "Done"], ["Activos", "Fechas límite", "Completados"]],
  ["meetings_space", "Meetings", "Reuniones", ["Calendar", "To check", "Done"], ["Calendario", "Por revisar", "Completadas"]],
  ["plan_space", "Plan", "Plan", ["Areas", "Goals"], ["Áreas", "Objetivos"]],
  ["knowledge_space", "Knowledge", "Conocimiento", ["Documents", "People", "Organisations", "Came in"], ["Documentos", "Personas", "Organizaciones", "Recibido"]],
  ["skills_space", "Skills", "Skills", [], []],
  ["guide_space", "Guide", "Guía", [], []],
];
const partD = async () => between(await read(MIGRATION), "## Part D · ", "## Part E · ");

test("the seven pages hold the 17 tabs of 0193 §2, in that order and in both languages, in the manifest, the views guide, the prompts, the design and part D", async () => {
  assert.equal(PAGES.flatMap(([, , , tabs]) => tabs).length, 17);
  const spaces = notionManifest().pages.filter((page) => page.kind === "space" && page.retired === undefined).map(({ key }) => key);
  assert.deepEqual(spaces, ["home", ...PAGES.map(([key]) => key), "archive"]);
  const guide = await read("notion/views-guide.md");
  const design = (await read("docs/notion-space-design.md")).split("\n");
  const table = tableRows(await partD()).filter((row) => row["Page · in Spanish"] !== undefined);
  const prompts: Readonly<Record<string, string>> = { tasks_space: "07g-tasks", projects_space: "07c-projects", meetings_space: "07d-meetings", plan_space: "07b-plan", knowledge_space: "07f-knowledge" };
  const headings: Readonly<Record<string, RegExp>> = { tasks_space: /^## 2\. Tasks/m, projects_space: /^## 4\. Projects/m, meetings_space: /^## 3\. Meetings/m, plan_space: /^## 5\. Plan/m, knowledge_space: /^## 7\. Knowledge/m };
  for (const [index, [key, english, spanish, en, es]] of PAGES.entries()) {
    const page = notionManifest().pages.find((entry) => entry.key === key)!;
    assert.deepEqual([label(page), label(page, "es")], [english, spanish]);
    for (const [language, tabs] of [["en", en], ["es", es]] as const) {
      assert.deepEqual([...new Set(page.views.filter((view) => view.retired === undefined && view.block !== undefined).map((view) => view.block![language]))], tabs, `${key}, ${language}`);
    }
    const cell = (tabs: readonly string[]) => tabs.length === 0 ? "none" : tabs.join(", ");
    assert.deepEqual([table[index]!["Page · in Spanish"], table[index]!["Tabs, in this order"], table[index]!["In Spanish"]], [`${english} · ${spanish}`, cell(en), cell(es)]);
    const row = design.filter((line) => line.startsWith(`| **${english}**`)).at(-1)!;
    const at = en.map((tab) => row.split(" | ")[2]!.search(new RegExp(`(?:^|· )\\**${tab}`)));
    assert.ok(at.every((place, each) => place >= 0 && (each === 0 || place > at[each - 1]!)), `${key}: the design's row`);
    if (en.length === 0) continue;
    const inGuide = tableRows(section(guide, headings[key]!, /^## /m)).filter((each) => each["View name"] !== undefined).map((each) => each.Tab!.replace(/ \*\(.*/, ""));
    assert.deepEqual([...new Set(inGuide)], en, `${key}: the views guide`);
    const prompt = between(await read(`notion/prompts/${prompts[key]}.md`), "```text", "\n```\n");
    assert.deepEqual([...prompt.matchAll(/^(?:\[\w+\] )?\d\. Tab "([^"]+)"/gm)].map(([, tab]) => tab), en, `${key}: the prompt`);
  }
});

test("the menu's order is the same in part D, the prompt, the views guide and the skill, with Sort and Archive hidden and no row deleted", async () => {
  const d8 = between(await partD(), "### D8 · ", "**Read back**");
  const rows = tableRows(d8).map((row) => [row.Page, row.Section, row.Order, row.Hidden!.startsWith("ticked")]);
  const shown = [["Tasks", "Work", "10"], ["Projects", "Work", "20"], ["Meetings", "Work", "30"], ["Plan", "Work", "40"], ["Knowledge", "Brain", "10"], ["Skills", "Brain", "20"], ["Guide", "Brain", "30"]];
  assert.deepEqual(rows, [...shown.map((row) => [...row, false]), ["Archive", "Brain", "40", true], ["Sort", "Brain", "50", true]]);
  const numbers = "Work: Tasks 10, Projects 20, Meetings 30, Plan 40";
  assert.ok((await read("notion/views-guide.md")).includes(`${numbers}. Brain: Knowledge 10, Skills 20, Guide 30, Archive 40 with Hidden ticked`));
  assert.ok((await read("brain/brain-connect-notion/references/menu.md")).includes(`${numbers}; Brain: Knowledge 10, Skills 20, Guide 30, Archive 40, hidden`));
  const prompt = await read("notion/prompts/08-navigation.md");
  assert.deepEqual([...prompt.matchAll(/(\w+)"? \((Work|Brain), (\d+)[,)]/g)].map(([, page, part, order]) => [page, part, order]), [...shown, ["Archive", "Brain", "40"]]);
  assert.match(d8, /\*\*Never delete a row:\*\*/);
  assert.match(d8, /\*\*A page you added keeps its Section and Order\.\*\*/);
  assert.match(d8, /write no Order on a page that exists/);
});

test("part D makes each view in its new place before the old tab goes, asks once, and says what stays", async () => {
  const part = await partD();
  assert.match(part, /\*\*No status, option or field changes in this part, and no row does:\*\*/);
  const d1 = between(part, "### D1 · ", "### D2 · ");
  const retired = [...new Set(notionManifest().pages.filter((page) => page.retired === undefined && page.key !== "home").flatMap((page) => page.views.filter((view) => view.retired === "0.26.0").map((view) => `${page.key}.${view.key.split(".")[0]}`)))];
  assert.deepEqual([...d1.matchAll(/`(\w+_space\.\w+)`/g)].map(([, tab]) => tab).sort(), retired.sort());
  assert.match(d1, /\*\*A tab that leaves but holds something of yours stays, whole, until you say otherwise;\*\*/);
  for (const [step, made, gone] of [["D2", "add two linked views", "Then **you delete** the tabs **No date** and **Someday**"], ["D3", "add a linked view", "Then **you delete** the tab **Ready**"]] as const) {
    const text = part.slice(part.indexOf(`### ${step} · `));
    assert.ok(text.indexOf(made) >= 0 && text.indexOf(made) < text.indexOf(gone), step);
  }
  const label1 = (page: string, view: string, language: string) => label(notionManifest().pages.find(({ key }) => key === page)!.views.find(({ key }) => key === view)!, language);
  for (const [page, view] of [["tasks_space", "upcoming.what_has_no_date"], ["tasks_space", "upcoming.what_could_i_do_someday"], ["tasks_space", "for_the_brain.what_have_i_given_the_brain"], ["meetings_space", "review.whats_waiting_for_the_catch_up"], ["knowledge_space", "came_in.what_came_in"], ["skills_space", "which_skills_do_i_have"]] as const) {
    assert.ok(part.includes(`**${label1(page, view, "en")}** (${label1(page, view, "es")})`), view);
  }
});

test("Sort says where things went, in both languages, above its lists, and is never deleted", async () => {
  const step = between(await partD(), "### D7 · ", "### D8 · ");
  const [english, spanish] = [...step.matchAll(/```text\n([\s\S]*?)```/g)].map(([, text]) => text!);
  for (const name of ["Tasks, in the tab Next", "Knowledge, in the tab Came in", "Meetings, in the tab To check"]) assert.ok(english!.includes(name), name);
  for (const name of ["Tareas, en la pestaña Próximas", "Conocimiento, en la pestaña Recibido", "Reuniones, en la pestaña Por revisar"]) assert.ok(spanish!.includes(name), name);
  assert.match(step, /Write at its top, above its tabs, as plain text, and change nothing else on it/);
  assert.match(step, /\*\*Never delete the page:\*\*/);
});

test("a tab of ours goes only when all four conditions hold, and stays when a row would be shown nowhere else", async () => {
  const part = await partD();
  const [, conditions] = /A leaving tab or view is deleted only when all four hold: ([^\n]+)\n/.exec(part) ?? assert.fail("the four conditions");
  assert.deepEqual(conditions!.split("; "), [
    "D1's list named it and you said yes to that list", "it holds nothing of yours", "the rows D1 counted in it are in the view that replaces it, or, where none does, in the places this part names for them",
    "and what is deleted is a linked view, never a database.",
  ]);
  const d3 = between(part, "### D3 · ", "### D4 · ");
  assert.match(d3, /A calendar you filtered may leave some out: then Upcoming stays, and the agent names them\. Otherwise \*\*you delete\*\* \*\*Upcoming\*\*/);
  const d4 = between(part, "### D4 · ", "### D5 · ");
  assert.match(d4, /\*\*Active\*\* shows every project that \*\*By area\*\* and \*\*Gone quiet\*\* show, those with no area too\. A filter of yours may leave some out: name them, and those tabs stay\. Otherwise \*\*you delete\*\* the two tabs/);
  assert.match(d4, /It doesn't [^:]*: \*\*Key results\*\* and \*\*Projects by goal\*\* stay, and the agent says so\. A key result with no goal, which only the tab shows, is named: give it a goal first, or keep the tab\. Otherwise \*\*you delete\*\* the two tabs/);
});

test("only the person deletes a tab or a view: part D says who does each step, and no line gives the agent a deletion", async () => {
  const part = await partD();
  const rows = tableRows(between(part, "**Who does it.**", "With no such connection")).map(Object.values);
  const who = new Map(rows.map(([step, agent, person]) => [step!, { agent: agent!, person: person! }]));
  assert.deepEqual([...who.keys()].flatMap((steps) => steps.split(", ")).filter((step) => /^D\d$/.test(step)), ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8"]);
  for (const { agent } of who.values()) assert.doesNotMatch(agent, /delet/);
  const leaving = ["No date", "Someday", "Ready", "Upcoming", "By area", "Gone quiet", "Key results", "Projects by goal"];
  const deleted = [...who.values()].map(({ person }) => person).join("; ");
  for (const tab of leaving) assert.ok(deleted.includes(tab), tab);
  const steps = part.slice(part.indexOf("### D1 · "));
  for (const line of steps.split("\n").filter((each) => /\bdelete\b/i.test(each))) assert.match(line, /you delete|Never delete|delete a row/i, line);
  const migration = await read(MIGRATION);
  assert.match(between(migration, "- **always you,**", "**When something isn't there.**"), /deleting a tab or a view .*the agent never confirms that call/);
  assert.match(await read("brain/brain-connect-notion/references/menu.md"), /Never confirm a call that would delete content/);
});

test("each part says what it does when what it names isn't there, and a missing tab is offered once, in D1's list", async () => {
  const migration = await read(MIGRATION);
  const parts = tableRows(between(migration, "**When something isn't there.**", "**A step you leave as it is.**")).map((row) => row.Part!);
  assert.deepEqual(parts.filter((name) => /^[A-H](, [A-H])?$/.test(name)), ["A", "B", "C", "D", "E", "G, H"]);
  const part = await partD();
  const missing = between(part, "**When a tab isn't there, or an old one is.**", "**The rule of every step");
  for (const tab of ["For the brain", "Tasks · **Questions** and **Risks**: Today, Next and Waiting", "Projects · **Factories**: the database Factories in Brain Data", "Knowledge · **Inbox**: Came in, once D5 has made it", "a row that none of them shows is named, and the tab stays"]) assert.ok(missing.includes(tab), tab);
  const earlier = between(await read("notion/migrations/0033-sort-home-on-the-top-page-the-areas-buttons-and-no-example-rows.md"), "### A4 · ", "\n### ");
  for (const tab of ["Questions", "Risks", "Factories", "Inbox"]) assert.match(earlier, new RegExp(`\\*\\*${tab}\\*\\*`));
  assert.match(between(part, "### D1 · ", "### D2 · "), /the tabs that aren't there and could be made/);
  const d2 = between(part, "### D2 · ", "### D3 · ");
  assert.match(d2, /\*\*There is no tab For the brain:\*\* with your yes in D1, add \*\*For AI\*\*.*Who does it is AI, and Status is To Do or Doing.*You said no: go on without it/);
  assert.match(between(migration, "### A4 · ", "### A5 · "), /\*\*A page or a template with no such view\*\* .* is skipped, and named/);
});

test("an undo of part D puts the old tabs back first, then takes out the views its step added, and only those", async () => {
  const part = await partD();
  const added = { D2: ["What has no date?", "What could I do someday?", "For AI"], D3: ["What's waiting for the catch-up?"], D5: ["Came in", "What are my favorites?"] };
  const undoOf = (step: string) => /\*\*Undo:\*\* ([^\n]+)/.exec(part.slice(part.indexOf(`### ${step} · `)))![1]!;
  for (const [step, views] of Object.entries(added)) {
    for (const view of views) assert.ok(undoOf(step).includes(view), `${step}: ${view}`);
    assert.match(undoOf(step), /only (if|where) this step added it|only that/, step);
  }
  for (const step of ["D2", "D3"]) assert.ok(undoOf(step).indexOf("again, where you deleted them") < undoOf(step).indexOf("you take out"), step);
  assert.match(undoOf("D4"), /This step added nothing, so nothing is taken out/);
});

test("a step of part D run again adds no view twice", async () => {
  const part = await partD();
  assert.match(part, /\*\*Before it adds a tab or a view, the agent looks for it in that place,\*\* by the id in the record, else by its name in either language: one that is there isn't added again/);
  for (const [step, next] of [["D2", "D3"], ["D3", "D4"], ["D4", "D5"], ["D5", "D6"]]) assert.match(between(part, `### ${step} · `, `### ${next} · `), /Some of it done[^.]*: go on with what isn't/, step);
  assert.match(between(part, "### D3 · ", "### D4 · "), /It is in To check already: don't add it again/);
});

test("D7 and D8 name the connection they need, and what you do by hand without it", async () => {
  const part = await partD();
  const [d7, d8] = [between(part, "### D7 · ", "### D8 · "), part.slice(part.indexOf("### D8 · "))];
  assert.match(d7, /With any connection that writes a page's text\..*\*\*With none:\*\* you paste them there/);
  assert.match(d8, /Only with Notion's hosted connection,\*\* as menu\.md says\. With another one, or none, the agent writes nothing in the menu and gives you this step by hand: open \*\*Spaces\*\*/);
  assert.match(await read("brain/brain-connect-notion/references/menu.md"), /It needs Notion's \*\*hosted connection\*\*/);
});

test("a step you leave as it is closes with the input the migration gives, and no step a later one needs can be left", async () => {
  const migration = await read(MIGRATION);
  const text = between(migration, "**A step you leave as it is.**", "**Nothing of yours is deleted.**");
  const input = JSON.parse(/```json\n([\s\S]+?)\n```/.exec(text)![1]!);
  assert.deepEqual([Object.keys(input.step), input.step.state], [["n", "state", "undo"], "done"]);
  const [may, mayNot] = text.split("**These can't be left so,**");
  for (const step of ["D2 to D4", "C1, C2, E2", "D6, H3, H5", "E4", "the drag of D7", "the menu when D8 is by hand"]) assert.ok(may!.includes(step), step);
  for (const step of ["A2 to A4", "the default of Status (A2)", "B1", "D2, D3 and D5"]) assert.ok(mayNot!.includes(step), step);
  assert.match(text, /In an undo, and on the way back to 0\.25\.0, the agent first looks in Notion at each step left this way.*\*\*Done:\*\* it runs that step's own line.*\*\*Not done:\*\* it records the step `undone`, with no write/);
  assert.match(await read("spec/cli/migration.md"), /first look in Notion at each step left so/);
  assert.match(await read("brain/brain-connect-notion/references/migration-record.md"), /first read in Notion whether each step left so is done/);
  assert.match(migration.slice(migration.indexOf("## Verify")), /a step you left as it was, holds when the agent named it/);
});

test("the migration links to no command's contract, which the package leaves out", async () => {
  assert.doesNotMatch(await read(MIGRATION), /\]\([^)]*spec\/cli\//);
});

test("the list of parts says that G and H need a yes of their own, and the migration is whole without them", async () => {
  const migration = await read(MIGRATION);
  const parts = tableRows(between(migration, "| Part | For | Skip it when |", "**The names in your space.**"));
  for (const letter of ["G", "H"]) assert.match(parts.find((row) => row.Part!.startsWith(`${letter} · `))!.For!, new RegExp(`after a yes of its own\\*\\* in ${letter}1`));
  assert.match(migration, /A yes to this migration isn't a yes to parts G and H\.\*\*.*after a no to one or both, the migration is whole/);
});

test("the default of Status is compared with what the API gave before, none included, and the person checks a new task", async () => {
  const migration = await read(MIGRATION);
  assert.match(between(migration, "### A1 · ", "### A2 · "), /`default_option` is `null`/);
  const verify = migration.slice(migration.indexOf("## Verify"));
  assert.match(verify, /the default the API gives is the one it gave before, `null` included, or another that Today shows, or one you said in words that you want/);
  assert.match(verify, /\*\(you\)\* A new task in Tasks gets a status that Today shows, To Do as in a space as we ship it, or the one you said in words that you want/);
  assert.match(between(migration, "### A1 · ", "### A2 · "), /asks you, before A2 writes: "Open \*\*Tasks\*\* in Brain Data and press \*\*New\*\*\. Which status does the new task get\?.*keeps your answer in this step's record, or "not known"/);
  assert.doesNotMatch(migration, /the default is To Do/);
});

test("a default that the write moved is a needed step by hand, read back before the migration closes, and tasks with no status get To Do first", async () => {
  const migration = await read(MIGRATION);
  const a2 = between(migration, "### A2 · ", "### A3 · ");
  assert.ok(a2.indexOf("**First, the tasks with no status**") < a2.indexOf("Send a data source update on Tasks"));
  assert.match(a2, /Shall I set them to To Do before I add To review\?.*`before` being their ids.*\*\*You say no:\*\* give each a status yourself, and A2 waits/);
  assert.match(a2, /\*\*a needed step by hand,\*\*.*it isn't in Today, not even when it is due today/);
  assert.match(a2, /\*\*Only when it reads a status that Today shows is the step done, and until then the migration can't be closed\.\*\*/);
  assert.match(a2, /default_option` read-only\]\(https:\/\/developers\.notion\.com\/reference\/property-object\)/);
  assert.doesNotMatch(a2, /with every id, the default and every row kept/);
  assert.match(a2, /\*\*Undo:\*\*[^\n]*\*\*The default:\*\*[^\n]*\*\*The tasks that got To Do:\*\*/);
  assert.match(a2, /\*\*Back to 0\.25\.0:\*\* instead:[^\n]*The default you set and the tasks that got To Do stay/);
  assert.match(between(migration, "### A1 · ", "### A2 · "), /with "not known", To Do[^]*\*\*Tasks with no status:\*\* name each one/);
  assert.match(between(migration, "### L2 · ", "## What this migration doesn't do"), /no needed step by hand still planned and L1's look at the default passed/);
});

test("the migration isn't closed while new tasks start where Today doesn't show them, whatever ran before, and a cut hides neither the default nor the description", async () => {
  const migration = await read(MIGRATION);
  const [a1, a2, b1, l1] = [["### A1 · ", "### A2 · "], ["### A2 · ", "### A3 · "], ["### B1 · ", "### B2 · "], ["### L1 · ", "### L2 · "]].map(([from, to]) => between(migration, from!, to!)) as [string, string, string, string];
  assert.match(a1, /\*\*the migration isn't closed while new tasks start in a status that Today doesn't show,\*\*.*unless you say in words that you want that\. Your answer above says what happens now; it isn't that wish/);
  assert.match(l1, /whatever the record says, also after a cut or an earlier run: the agent reads `default_option`.*the migration stays open until it is read as right/);
  const recorded = a2.indexOf("**Then record the step by hand for the default**");
  assert.ok(recorded > 0 && recorded < a2.indexOf("Send a data source update on Tasks"));
  assert.match(a2, /\*\*Already done\?\*\*[^\n]*but do 3,[^\n]*then 5: the tasks with no status and the default are looked at all the same/);
  assert.match(a2, /\*\*The default:\*\* that write can move it too[^\n]*gives you the same step by hand as in the list, back to the one A1 read, or to To Do/);
  assert.match(b1, /It still has them \(a run was cut before that write\): the description of 3, then 5/);
  const old = /doesn't have the old words, "([^"]+)" \(«([^»]+)»\)/.exec(b1)!;
  assert.ok((await read("notion/migrations/0034-documents-origin-session-and-tasks-for-the-brain.md")).includes(old[1]!), "the words that 0034 wrote");
  for (const [words, now] of [[old[1]!, /"description": "([^"]+)"/], [old[2]!, /the description `([^`]+)`/]] as const) assert.ok(!now.exec(b1)![1]!.includes(words), "the new description hasn't the old words");
  assert.match(await read("brain/brain-connect-notion/references/migration-record.md"), /recorded \*\*before\*\* that write; after a cut, check it too, and again before `applied`/);
});

test("the steps by hand are one list, made from the record: the needed first, each once, with its clicks, what you see and why it is you", async () => {
  const text = between(await read(MIGRATION), "**The steps by hand, in one list.**", "**When something isn't there.**");
  assert.match(text, /read from the record's steps still `planned`, never from memory/);
  assert.match(text, /\*\*Each one starts with a link\*\*/);
  const rows = tableRows(text);
  const needed = rows.map((row) => row.Needed!.startsWith("yes"));
  assert.deepEqual([needed.lastIndexOf(true), needed.indexOf(false)], [2, 3]);
  assert.deepEqual(rows.slice(0, 2).map((row) => row.Step), ["B1 · the option", "A2 · the default"]);
  assert.equal(new Set(rows.map((row) => row.Step)).size, rows.length);
  for (const row of rows) for (const column of ["What you do", "What you see", "Why it is you"]) assert.ok(row[column]!.length > 0, `${row.Step}: ${column}`);
  for (const step of ["C1", "D2 to D4", "D6", "E4", "H3", "H5"]) assert.ok(rows.some((row) => row.Step!.startsWith(`${step} · `) && row.Needed!.startsWith("optional")), step);
  assert.match(text, /\*\*Tareas\*\* → \*\*Agente\*\* → \*\*Cerebro\*\* → \*\*IA\*\*, and \*\*Tareas\*\* → \*\*Estado\*\* → \*\*Por hacer\*\*/);
  const h3 = between(await read(MIGRATION), "### H3 · ", "### H4 · ");
  assert.match(h3, /The record has this step from the moment H2 is done, as an optional one/);
});

test("a view that a cut run left below the tabs is found and moved, and the line on Everyday guide is replaced wherever it stands", async () => {
  const migration = await read(MIGRATION);
  assert.match(await partD(), /\*\*It looks on the whole page too:\*\*.*moved, never made again\. \*\*Making and moving are two steps of the record,\*\* and the id of each view or tab it makes goes in the undo of its step at once/);
  const rows = tableRows(between(migration, "### E3 · ", "**First things first**"));
  for (const [before, where] of [["Everyday guide · Daily actions, buttons and Notion AI prompts.", /anywhere else on the top page or on Home/], ["Guía diaria · Acciones del día, botones y prompts de Notion AI.", /en cualquier otro lugar de la página principal o de Inicio/]] as const) assert.match(rows.find((row) => row.Before === before)!.Where!, where);
});

test("0035's menu, taken after part D, doesn't bring Sort back: its C3 says so before its own table", async () => {
  const c3 = between(await read("notion/migrations/0035-what-your-brain-knows-and-the-plan-sentences.md"), "### C3 · ", "### C4 · ");
  const correction = c3.indexOf("take the pages, the Order and the Hidden of that migration's D8");
  assert.ok(correction > 0 && correction < c3.indexOf("| Section | Pages"));
  assert.match(c3, /Sort and Archive get \*\*Hidden\*\* ticked in the same write as their Section and Order/);
});

test("Sort's page gives the phrase that asks for what has no place, in both languages", async () => {
  const d7 = between(await partD(), "### D7 · ", "### D8 · ");
  for (const phrase of ["what has no place?", "¿qué no tiene lugar?"]) assert.ok(d7.includes(phrase), phrase);
});

test("the documents that wait on Accept are settled before any other step, and the migration stops, with its version unchanged, until they are", async () => {
  const migration = await read(MIGRATION);
  const f1 = between(migration, "### F1 · ", "## Part A · ");
  assert.match(migration, /in this order: \*\*F1 alone, until it is settled\*\*, then A1 to A5/);
  assert.match(f1, /\*\*no other step of this migration runs until this one is settled\.\*\*/);
  assert.ok(f1.indexOf("`brain sync wording --json`") < f1.indexOf("`brain sync waiting --input <snapshot> --json`"));
  assert.match(f1, /\*\*It ends with 0 and `settled` is true:\*\* go to A1\./);
  assert.match(f1, /\*\*Again from 3,\*\* with the same `--left` ids, until the command ends with 0\./);
  assert.match(f1, /\*\*No answer, a no to the migration, or a stop here:\*\*[^\n]*The template version doesn't change[^\n]*\*\*A scheduled run never answers for you\.\*\*/);
  assert.match(f1, /Never take an unread page for an empty one/);
  assert.match(f1, /The brain's own text is withheld\*\*[^\n]*don't offer to take the page in, since that would replace text you can't see/);
  assert.match(await read("brain/brain-sync/references/accepted-wording.md"), /\*\*With `adopt` and a withheld note, say so and offer nothing:\*\* it would replace text the user can't see/);
  assert.match(between(migration, "### L2 · ", "## What this"), /once F1 is settled and after the parts above/);
  assert.match(between(migration, "## Part E · ", "### E1 · "), /if a session ended in between, the agent runs F1's check again first/);
  const contract = await read("spec/cli/sync-waiting.md");
  for (const word of ["settled", "can_take_in", "unread", "--left"]) assert.ok(f1.includes(word) && contract.includes(word), word);
});

test("a skill page is written only when the check calls it earlier, and one the user changed is named, left, and never filtered out", async () => {
  const e1 = between(await read(MIGRATION), "### E1 · ", "### E2 · ");
  const then = new Map(tableRows(e1).map((row) => [row["It says"]!.replaceAll("`", ""), row.Then!]));
  assert.match(e1, /A page with its text in the body gets today's Description line too,\*\* Write minutes always/);
  const script = await read("scripts/skills-pages-check.mjs");
  const said = /const counts = \[([^\]]+)\]/.exec(script)![1]!.replaceAll('"', "").split(", ");
  assert.deepEqual([...then.keys()].sort(), [...said].sort());
  assert.match(then.get("earlier")!, /^With your yes, today's text goes/);
  assert.match(then.get("retired")!, /^Nothing on it changes\./);
  assert.equal(then.get("yours"), "**Nothing. It is named to you, and stays**");
  assert.match(e1, /reads the page again, and runs the check on it again\. It says anything but `earlier` now: write nothing, and name it\./);
  assert.match(e1, /A page you changed is never filtered out\./);
  assert.match(e1, /in English and in Spanish/);
});

test("part E hides and never deletes, its texts are the ones the design and the Spanish list hold, and a person's own agent is deleted only by them", async () => {
  const migration = await read(MIGRATION);
  const part = between(migration, "## Part E · ", "## The last steps");
  const e2 = between(part, "### E2 · ", "### E3 · ");
  assert.match(e2, /\*\*Hide, never delete\.\*\*/);
  const buttons = manifestDatabase("documents")!.properties.concat(manifestDatabase("inbox")!.properties).filter((entry) => entry.type === "button" && entry.retired === "0.26.0");
  assert.equal(buttons.length, 4);
  for (const button of buttons) for (const name of names(button)) assert.ok(e2.includes(`**${name}**`), name);
  const [design, spanish] = await Promise.all(["docs/notion-space-design.md", "notion/es/template.md"].map(read));
  const places = `${design}\n${spanish}\n${await read("notion/prompts/06-templates.md")}\n${await read("notion/prompts/05-ownership.md")}`.replaceAll("**", "");
  const texts = tableRows(between(part, "### E3 · ", "**First things first**")).filter((row) => row.After !== "nothing" && !row.After!.startsWith("nothing:"));
  assert.equal(texts.length, 10);
  for (const row of texts) {
    assert.ok(places.includes(row.After!), row.After!);
    assert.ok(!places.includes(row.Before!), row.Before!);
  }
  const e4 = part.slice(part.indexOf("### E4 · "));
  assert.match(e4, /^### E4 · Your own Notion Brain Assistant \(you\)/);
  assert.match(e4, /\*\*It is yours: nothing deletes it for you,\*\*/);
  assert.match(e4, /Copy out anything you wrote there that you want to keep/);
});

const partH = async () => between(await read(MIGRATION), "## Part H · ", "## The last steps");

test("part H asks once, makes a page of its own, and a no makes nothing", async () => {
  const part = await partH();
  assert.match(part, /\*\*It is a new page, called New Home \(Inicio nuevo\)\. The Home you have stays as it is, whole:\*\*[^\n]*Nothing in this part writes on it, moves anything out of it or hides it\./);
  const [h1, h2, h3, h4, h5] = part.split(/^### /m).slice(1);
  assert.match(h1!, /^H1 · [^\n]*\(agent; reads only\)/);
  assert.equal(part.match(/^\s*> /gm)?.length, 1, "one question");
  assert.match(h1!, /\*\*You say no:\*\* nothing of part H is done/);
  assert.match(h1!, /Name any you want on the new one too/);
  assert.match(h2!, /Hidden \(Oculto\) ticked until H4/);
  assert.ok(h2!.indexOf("**Record its id at once,**") < h2!.indexOf("2. **Its left column**"), "the undo has its id before anything else is made");
  assert.match(h2!, /never confirms a call that would delete something/);
  assert.match(h2!, /Moving a view into a tab and a column this way worked on the test space on 2027-01-01, in English; it hasn't been tried in Spanish/);
  assert.match(h2!, /the Home you have reads word for word as in H1/);
  for (const [step, who] of [[h3!, /^H3 · [^\n]*\(you\)/], [h5!, /^H5 · [^\n]*\(you, only if you like\)/]] as const) assert.match(step, who);
  assert.match(h4!, /untick \*\*Hidden\*\* on its row/);
  for (const step of [h1!, h2!, h3!, h4!, h5!]) for (const word of [/\*\*Undo:\*\* \S/, /\*\*Back to 0\.25\.0:\*\* \S/, /\*\*Read back\b/]) assert.match(step, word);
  assert.doesNotMatch(part, /Order (?:10|20|30|40)\b/, "no page of the product's is moved in the menu");
});

test("part H goes on where it stopped, also after a way back, and asks a second time only after an undo", async () => {
  const part = await partH();
  const found = tableRows(part).filter((row) => row["What it finds"] !== undefined).map((row) => [row["What it finds"]!, row["What it does"]!]);
  assert.equal(found.length, 6);
  const does = (start: string) => found.find(([what]) => what!.startsWith(start))![1]!;
  assert.match(does("Your top page has the layout"), /^There is one Home\. Skip part H/);
  assert.match(does("The record has the new page's id, and the page is there"), /asks nothing again\.[^|]*goes on at the first of H2, H3 and H4 that isn't done, whether the run stopped or the space came back from 0\.25\.0/);
  assert.match(does("The record has the id and H2 isn't undone"), /makes no other, unless you ask for part H: then the question below/);
  assert.match(does("The record has your no"), /^Nothing, unless you ask/);
  assert.match(does("None of these"), /The question below/);
  const h4 = between(part, "### H4 · ", "### H5 · ");
  assert.match(h4, /A run that stopped before this step, or a way back to 0\.25\.0, left it out of the menu:\*\* do it now/);
  assert.match(await read("brain/brain-connect-notion/references/migration-record.md"), /part H's answer and page \(New Home\)/);
});

test("the line on What your brain knows is written only with the Reports module, whose view shows that page", async () => {
  const part = await partH();
  assert.match(part, /\| Reports, or Documents \(which turns Reports off\) \| the last line/);
  assert.match(part, /Write the last line only when Knowledge shows the view Which reports do I have\?\*\* \(¿Qué reportes tengo\?\)/);
  assert.match(await read("notion/prompts/07a-home.md"), /^\[Reports\] Last, the text "What your brain knows is in Knowledge\."/m);
  const knowledge = notionManifest().pages.find(({ key }) => key === "knowledge_space")!.views;
  assert.equal(knowledge.find(({ key }) => key === "documents.which_reports_do_i_have")!.module, "reports");
  const favorites = knowledge.find(({ key }) => key === "documents.what_are_my_favorites")!;
  const d5 = between(await read(MIGRATION), "### D5 · ", "### D6 · ");
  for (const name of Object.values(favorites.labels)) assert.ok(d5.includes(name), name);
});

test("part H's names are the manifest's in both languages, and its undo touches the new page alone", async () => {
  const part = await partH();
  const pairs = tableRows(part).filter((row) => row.English !== undefined).map((row) => [row.English!, row.Spanish!]);
  const home = notionManifest().pages.find(({ key }) => key === "home")!;
  const said = pairs.flatMap(([en, es]) => en!.split(" · ").map((name, index) => [name, es!.split(" · ")[index]!]));
  for (const view of home.views.filter((each) => each.retired === undefined && each.optional !== true)) {
    for (const labels of [view.labels, view.block!]) assert.ok(said.some(([en, es]) => en === labels.en && es === labels.es), labels.en);
  }
  const lines = [...part.matchAll(/^\*\*Back to 0\.25\.0:\*\* (\w+)/gm)].map(([, word]) => word);
  assert.deepEqual(lines, ["stays", "stays", "stays", "undone", "stays"]);
  const undo = [...part.matchAll(/^\*\*Undo:\*\* ([^\n]+)$/gm)].map(([, text]) => text!);
  assert.match(undo[1]!, /by the id in its record, and only while you added nothing to it: otherwise it asks, or hides it\./);
  assert.match(await read("spec/skills-delivery.md"), /^\| CC-775 \| nothing in the brain's files\. In Notion, the steps H1 to H5 of 0036/m);
});

test("no text says that Home waits for the author's yes", async () => {
  for (const path of [MIGRATION, "notion/views-guide.md", "docs/notion-space-design.md", "decisions/0193-a-shorter-notion-and-a-place-for-everything.md"]) {
    assert.doesNotMatch(await read(path), /layout[^.\n]* waits for|waits for (?:U-69|the author's yes)/, path);
  }
});
