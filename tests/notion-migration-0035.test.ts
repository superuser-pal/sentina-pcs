import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { notionMigrations, notionMigrationsLine } from "../src/lib/notion-migrations.ts";
import { KEY_CONTEXT_PAGE_TITLE } from "../src/text/words.ts";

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
  const order = ["## Part A · ", "### A1 · ", "## Part B · ", "### B1 · ", "### B2 · ", "## The last steps", "### L1 · ", "## What this migration doesn't do", "## Verify"].map((heading) => migration.indexOf(heading));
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
  assert.ok(steps.length >= 4);
  for (const step of steps) for (const part of [/\*\*Already done\?\*\*/, /\*\*Undo:\*\*/, /\*\*Read back\*\* \(/]) assert.match(step, part, step.slice(0, 40));
});

test("Home's view finds the page by the name the brain gives its row, in both languages, in the migration, the prompt, the guide and the manifest", async () => {
  const { en, es } = KEY_CONTEXT_PAGE_TITLE;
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
  const [checkPlan, comprueba] = after(between(migration, "### B2 · ", "## The last steps"));
  assert.ok(design.includes(`"${startHere}"`) && design.includes(`> - [ ] ${checkPlan}`));
  assert.ok(spanish.includes(`| ${startHere} | ${comienza} |`) && spanish.includes(`> - [ ] ${comprueba}`));
  const old = await read("notion/migrations/0030-your-fields-after-your-yes-the-path-without-notion-ai-and-the-weekly-row.md");
  const before = [...between(migration, "### B2 · ", "## The last steps").matchAll(/^- \*\*Before:\*\* \*\*Check your plan\.\*\* (.+)$/gm)][0]![1]!;
  assert.ok(old.includes(`\`${before}\``), "the text a space has since 0030");
  assert.match(between(migration, "## Part B · ", "### B1 · "), /The agent shows you both texts, changes nothing/);
});

test("brain upgrade names 0035 to a space at 0034, and nothing to a space at 0035", async () => {
  assert.deepEqual((await notionMigrations(root, { notion: { template_version: "0034" } })).newer, [FILE]);
  const current = await notionMigrations(root, { notion: { template_version: "0035" } });
  assert.deepEqual(current.newer, []);
  assert.match(notionMigrationsLine(root, current), /your space has every migration \(template 0035\)/);
});
