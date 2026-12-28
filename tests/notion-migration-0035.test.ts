import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { notionMigrations, notionMigrationsLine } from "../src/lib/notion-migrations.ts";
import { NOTION_TEXT } from "../src/text/words.ts";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const FILE = "0035-what-your-brain-knows-and-the-plan-sentences.md";
const MIGRATION = `notion/migrations/${FILE}`;

function between(text: string, from: string, to: string): string {
  const start = text.indexOf(from);
  assert.ok(start >= 0, from);
  const end = text.indexOf(to, start + from.length);
  assert.ok(end > start, to);
  return text.slice(start, end);
}

test("migration 0035 is 0.25.0's one migration, the newest, its version in TEMPLATE.md, the Spanish copy and the manifest", async () => {
  const files = (await readdir(join(root, "notion/migrations"))).filter((name) => /^\d{4}-/.test(name)).sort();
  assert.equal(files.at(-1), FILE);
  const migration = await read(MIGRATION);
  const order = ["## Part A · ", "### A1 · ", "## Part B · ", "### B1 · ", "### B2 · ", "## Part C · ", "### C1 · ", "### C2 · ", "### C3 · ", "### C4 · ", "### C5 · ", "### C6 · ", "## The last steps", "### L1 · ", "## What this migration doesn't do", "## Verify"].map((heading) => migration.indexOf(heading));
  assert.ok(order.every((at) => at >= 0));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.match(migration, /Needs migration 0034\./);
  assert.match(migration, /change it to `Template version: 0035`/);
  assert.match(await read("notion/migrations/README.md"), new RegExp(`^\\| \\[0035\\]\\(${FILE.replace(/\./g, "\\.")}\\) \\| 0\\.25\\.0's one migration`, "m"));
  assert.equal((await read("notion/TEMPLATE.md")).match(/\| \*\*Template version\*\* \| `(\d{4})` \|/)?.[1], "0035");
  assert.equal(JSON.parse(await read("notion/manifest.json")).template_version, "0035");
  assert.doesNotMatch(await read("notion/es/template.md"), /Template version: 0034/);
});

test("each step of 0035 says when it is already done, its undo and its read-back", async () => {
  const migration = await read(MIGRATION);
  const steps = migration.slice(0, migration.indexOf("## What this migration doesn't do")).split(/^### /m).slice(1);
  assert.equal(steps.length, 10);
  for (const step of steps) for (const part of [/\*\*Already done\?\*\*/, /\*\*Undo:\*\*/, /\*\*Read back\*\* \(/]) assert.match(step, part, step.slice(0, 40));
});

test("Home's view finds the page by the name the brain gives its row, in both languages, in the migration, the prompt, the guide and the manifest", async () => {
  const { en, es } = NOTION_TEXT.what_your_brain_knows;
  const step = between(await read(MIGRATION), "### A1 · ", "## Part B · ");
  assert.ok(step.includes(`| The view's name | ${en} | ${es} |`));
  assert.ok(step.includes(`Origin is Report · Name is "${en}" | Origen is Reporte · Nombre is "${es}"`));
  const manifest = JSON.parse(await read("notion/manifest.json"));
  const view = manifest.pages.find((page: { key: string }) => page.key === "home").views.find((entry: { key: string }) => entry.key === "what_your_brain_knows");
  assert.deepEqual(view, { key: "what_your_brain_knows", labels: { en, es }, module: "documents" });
  const documents = manifest.databases.find((database: { key: string }) => database.key === "documents");
  const labels = (key: string) => documents.properties.find((property: { key: string }) => property.key === key).labels;
  const origin = documents.properties.find((property: { key: string }) => property.key === "origin");
  assert.deepEqual([labels("origin").es, labels("name").es, origin.options.find((option: { labels: { en: string } }) => option.labels.en === "Report").labels.es], ["Origen", "Nombre", "Reporte"]);
  assert.ok((await read("notion/prompts/07a-home.md")).includes(`[Documents] 1b. A linked view of "Documents", List, named "${en}": filter Origin is Report and Name is "${en}"; show Name.`));
  assert.ok((await read("notion/views-guide.md")).includes(`| 5f | — | ${en} *(Documents)* | Documents | List | Origin is Report · Name is "${en}" |`));
  assert.ok((await read("notion/es/template.md")).includes(`Nombre is «${es}»`));
});

test("the page is in no view of Sort: Sort's Documents leave out Origin Report, in the guide and the prompt", async () => {
  assert.match(await read("notion/views-guide.md"), /\| Documents with no place \| Documents \| List \| Area is empty · Origin is not Report · /);
  assert.match(await read("notion/prompts/07i-sort.md"), /"Documents with no place"[^\n]*Origin is not Report/);
});

test("B1 and B2 give the sentence of before and the design's, in both languages, and touch no sentence the user rewrote", async () => {
  const migration = await read(MIGRATION);
  const design = await read("docs/notion-space-design.md");
  const spanish = await read("notion/es/template.md");
  const after = (step: string) => [...step.matchAll(/^- \*\*After:\*\* (.+)$/gm)].map(([, text]) => text!);
  const [startHere, comienza] = after(between(migration, "### B1 · ", "### B2 · "));
  const [checkPlan, comprueba] = after(between(migration, "### B2 · ", "## Part C · "));
  assert.ok(design.includes(`"${startHere}"`) && design.includes(`> - [ ] ${checkPlan}`));
  assert.ok(spanish.includes(`| ${startHere} | ${comienza} |`) && spanish.includes(`> - [ ] ${comprueba}`));
  const old = await read("notion/migrations/0030-your-fields-after-your-yes-the-path-without-notion-ai-and-the-weekly-row.md");
  const before = [...between(migration, "### B2 · ", "## Part C · ").matchAll(/^- \*\*Before:\*\* \*\*Check your plan\.\*\* (.+)$/gm)][0]![1]!;
  assert.ok(old.includes(`\`${before}\``), "the text a space has since 0030");
  assert.match(between(migration, "## Part B · ", "### B1 · "), /The agent shows you both texts, changes nothing/);
});

test("brain upgrade names 0035 to a space at 0034, and nothing to a space at 0035", async () => {
  assert.deepEqual((await notionMigrations(root, { notion: { template_version: "0034" } })).newer, [FILE]);
  const current = await notionMigrations(root, { notion: { template_version: "0035" } });
  assert.deepEqual(current.newer, []);
  assert.match(notionMigrationsLine(root, current), /your space has every migration \(template 0035\)/);
});

test("the menu is optional: one question, a no writes nothing and still ends at 0035, and no step deletes a Space or makes a synced box", async () => {
  const migration = await read(MIGRATION);
  const part = between(migration, "## Part C · ", "## The last steps");
  const steps = part.split(/^### /m).slice(1);
  assert.match(steps[0]!, /\*\*A no, or no hosted connection:\*\* nothing of this part is written or recorded, your menu stays exactly as it is, and the last steps set the version to 0035 all the same\./);
  assert.match(part, /never confirms a call that Notion answers with "would delete … child page\(s\), database\(s\)"/);
  assert.match(steps[2]!, /It moves \*\*one\*\* page, sets its Section and Order, and stops\. \*\*You look:\*\*/);
  assert.match(steps[3]!, /\*\*Each page has a box of its own, never a synced block:\*\*/);
  assert.match(steps[5]!, /^C6 · The menu of before goes \(agent, after you have looked\)/);
  assert.match(between(migration, "## Verify", "The last steps:"), /Part C, if you said no:\n- \[ \] \*\(API\)\* No database Spaces was made/);
});

interface Named { key: string; labels: { en: string; es: string } }

test("the menu has the manifest's names in both languages, and the same sections, order and descriptions in the migration, the prompt, the guide and the Spanish list", async () => {
  const [migration, prompt, guide, spanish, menu] = await Promise.all([MIGRATION, "notion/prompts/08-navigation.md", "notion/views-guide.md", "notion/es/template.md", "brain/brain-notion-change/references/menu.md"].map(read));
  const manifest = JSON.parse(await read("notion/manifest.json")) as { databases: (Named & { optional?: true; properties: (Named & { options?: Named[] })[] })[]; pages: (Named & { kind: string; views: (Named & { optional?: true })[] })[] };
  const spaces = manifest.databases.find(({ key }) => key === "spaces")!;
  assert.equal(spaces.optional, true);
  const names = (list: readonly Named[], language: "en" | "es") => list.map(({ labels }) => labels[language]).join(" · ");
  const options = spaces.properties.find(({ key }) => key === "section")!.options!;
  for (const language of ["en", "es"] as const) {
    assert.ok(migration!.includes(names(spaces.properties, language)) && menu!.includes(names(spaces.properties, language)), language);
    assert.ok(migration!.replace(/ \((?:blue|purple|green)\)/g, "").includes(names(options, language)) && menu!.includes(names(options, language)), language);
  }
  const boxes = manifest.pages.filter(({ kind }) => kind === "space").map(({ key, views }) => [key, views.find((view) => view.key === "menu")] as const);
  for (const [key, view] of boxes) assert.deepEqual(view, { key: "menu", labels: { en: "Menu", es: "Menú" }, optional: true }, key);
  assert.ok(migration!.includes("| The view in each box | Menu | Menú |") && prompt!.includes('named "Menu"') && guide!.includes("| Menu | Spaces |"));

  const orders = "Tasks 10 · Meetings 20 · Projects 30 · Plan 40 Knowledge 10 · Sort 20 · Archive 30";
  const placed = [...migration!.matchAll(/^\| (?:Work · Trabajo|Brain · Cerebro) \| (.+) \|$/gm)].map(([, row]) => row).join(" ");
  assert.equal(placed, orders);
  assert.equal([...prompt!.matchAll(/(\w+) \((?:Work|Brain), (\d+)\)/g)].map(([, page, order]) => `${page} ${order}`).join(" · "), orders.replace("40 Knowledge", "40 · Knowledge"));
  assert.ok(guide!.includes("Work: Tasks 10, Meetings 20, Projects 30, Plan 40. Brain: Knowledge 10, Sort 20, Archive 30."));

  const described = [...migration!.matchAll(/^ +\| (\w+) · (\p{L}+) \| (Owner: .+?) \| (Dueño: .+?) \|$/gmu)];
  assert.deepEqual(described.map(([, en, es]) => [en, es]), spaces.properties.map(({ labels }) => [labels.en, labels.es]));
  for (const [, , es, english, translated] of described) {
    assert.ok(prompt!.includes(english!), english!);
    assert.ok(spanish!.includes(`| ${translated} | **Espacios:** ${es} |`), translated!);
  }
});
