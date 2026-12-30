import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { MODULE_DEFAULTS } from "../src/lib/modules.ts";
import { checkNotionSpace } from "../src/lib/notion-check.ts";
import { label, manifestDatabase, notionManifest, type ManifestOption, type ManifestProperty } from "../src/lib/notion-manifest.ts";
import { notionMigrations, notionMigrationsLine } from "../src/lib/notion-migrations.ts";
import { isBrainAgent, rowInEnglish, taskForSpace } from "../src/lib/space-names.ts";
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
  assert.deepEqual(steps.map((step) => step.slice(0, 2)), ["A1", "A2", "A3", "A4", "A5", "B1", "B2", "B3", "C1", "L1", "L2"]);
  for (const step of steps) for (const part of [/\*\*Undo:\*\*/, /\*\*Read back(?::\*\*|\*\* \()/]) assert.match(step, part, step.slice(0, 40));
  for (const step of steps.filter((each) => !/^[AL]1/.test(each))) assert.match(step, /\*\*Already done\?\*\*/, step.slice(0, 40));
  assert.match(migration, /At no point is a task in a status that Today doesn't show/);
});

test("the status step sends every option with its id and group, takes the group's name from the database, and ends by hand where it fails", async () => {
  const step = between(await read(MIGRATION), "### A2 · ", "### A3 · ");
  assert.match(step, /\*\*every\*\* option it has, each with its id, name, colour and group/);
  assert.match(step, /\*\*An option left out of the list is deleted,\*\*/);
  assert.match(step, /The group's name is the one the database gives for Doing's group, never one you type/);
  assert.match(step, /\{ "name": "To review", "color": "yellow", "group": "<Doing's group>" \}/);
  assert.match(step, /the default is To Do \(the one A1 kept\)/);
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
const AS_IN_0035: Readonly<Record<string, string>> = {
  Today: "Status is To Do or Doing · Due is on or before today", "page · Open": "Status is To Do or Doing", "For the brain": "Agent is Brain · Status is To Do or Doing",
};

test("every view of Tasks shows the rows it showed before the migration", async () => {
  const views = await viewsOfTasks();
  assert.ok(views.length >= 12, views.map(({ place }) => place).join(", "));
  const before = tasksWith(["To Do", "Doing", "Waiting On", "Someday", "Done", "Won't Do", "An option of yours"]);
  for (const { place, filter } of views) {
    const rows = (text: string) => before.filter((task) => shows(text, task)).map(({ name }) => name);
    assert.deepEqual(rows(filter), rows(AS_IN_0035[place] ?? filter), place);
    assert.ok(rows(filter).length > 0, place);
  }
  const migration = await read(MIGRATION);
  assert.match(between(migration, "### L1 · ", "### L2 · "), /\*\*Every view shows the rows it showed,\*\*/);
});

test("a task in To review shows in Today whatever its Due, in Open on area and project pages, in the views of every open task, and nowhere else", async () => {
  const views = await viewsOfTasks();
  const review = tasksWith(["To review"]);
  const whole = views.filter(({ filter }) => review.every((task) => shows(filter, task))).map(({ place }) => place);
  const some = views.filter(({ place, filter }) => !whole.includes(place) && review.some((task) => shows(filter, task))).map(({ place }) => place);
  assert.deepEqual([whole, some], [["Today", "Tasks", "page · Open", "page · Open"], ["Due", "Tasks with no place"]]);
  const table = between(await read("notion/views-guide.md"), "**Where a task set to To review shows**", "\n---");
  for (const place of ["**Today** on this page", "Home's **Due** in the Areas tab", "a Domain home's **Tasks**", "a Factory's board", "**Tasks with no place**", "Home's **Due today**", "**Open**, in the tab Tasks of its area and project pages"]) assert.ok(table.includes(place), place);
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

test("the option the brain writes is the one the mapped field has, before and after the rename, in either language", () => {
  const written = (language: string | undefined, name: string, value = "Brain") => {
    const config = { notion: { ...(language === undefined ? {} : { language }), tasks: { properties: { agent: name } } } };
    return (taskForSpace(config, { [name]: { type: "select", value } })[name] as { value: string }).value;
  };
  assert.deepEqual([written(undefined, "Agent"), written(undefined, "Who does it"), written(undefined, "Assigned to")], ["Brain", "AI", "AI"]);
  assert.deepEqual([written("es", "Agente"), written("es", "Quién la hace")], ["Cerebro", "IA"]);
  assert.equal(written(undefined, "Who does it", "Someone else's"), "Someone else's");
  const other = { Name: { type: "title", value: "A task" } };
  assert.equal(taskForSpace({ notion: { tasks: { properties: { agent: "Who does it" } } } }, other), other);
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
