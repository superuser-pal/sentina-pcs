import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { notionMigrations } from "../src/lib/notion-migrations.ts";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const FILE = "0034-documents-origin-session-and-tasks-for-the-brain.md";
const MIGRATION = `notion/migrations/${FILE}`;

test("migration 0034 is 0.23.0's one migration, its parts in order and its row in the index", async () => {
  const migration = await read(MIGRATION);
  const order = ["## Part A · ", "### A1 · ", "## Part B · ", "### B1 · ", "### B2 · ", "### B3 · ", "## Part C · ", "### C1 · ", "## The last steps", "### L1 · ", "## What this migration doesn't do", "## Verify"];
  const at = order.map((h) => migration.indexOf(h));
  at.forEach((i, n) => assert.ok(i >= 0, `${order[n]} is there`));
  assert.deepEqual([...at].sort((a, b) => a - b), at, "in order");
  assert.match(migration, /Needs migration 0033\./);
  assert.match(migration, /change it to `Template version: 0034`/);
  assert.match((await read("notion/migrations/README.md")), new RegExp(`^\\| \\[0034\\]\\(${FILE.replace(/\./g, "\\.")}\\) \\| 0\\.23\\.0's one migration\\.`, "m"));
});

test("A1 adds Session to Documents' Origin with every option kept, says its undo, and Verify reads Session back", async () => {
  const migration = await read(MIGRATION);
  const step = migration.slice(migration.indexOf("### A1 · "), migration.indexOf("## Part B · "));
  assert.match(step, /\(agent\)/);
  assert.match(step, /\*\*Already done\?\*\* Origin has an option \*\*Session\*\*/);
  assert.match(step, /every existing option, each with its id, name and colour, in its current order, and \*\*Session\*\*/);
  assert.match(step, /never send Session alone/);
  assert.match(step, /\*\*Undo:\*\*/);
  assert.match(step, /\*\*Read back:\*\* Origin holds Kept, Learned, Report, Promoted, Workflow and Session/);
  assert.match(migration.slice(migration.indexOf("## Verify")), /- \[ \] \*\(API\)\* Documents' Origin holds Session/);
  assert.match(migration.slice(migration.indexOf("### L1 · ")), /\*\*Undo:\*\*/);
});

test("the design, the manifest and the build prompts carry Session", async () => {
  const manifest = JSON.parse(await read("notion/manifest.json"));
  const origin = manifest.databases.find((d: { key: string }) => d.key === "documents").properties.find((p: { key: string }) => p.key === "origin");
  assert.deepEqual(origin.options.map((o: { labels: { en: string } }) => o.labels.en), ["Kept", "Learned", "Report", "Promoted", "Workflow", "Session"]);
  assert.match(await read("docs/notion-space-design.md"), /\| Origin \| Select: Kept, Learned, Report, Promoted, Workflow, Session /);
  for (const path of ["notion/prompts/02-databases.md", "notion/modules/documents.md"]) assert.match(await read(path), /Origin \(select: Kept, Learned, Report, Promoted, Workflow, Session\)/, path);
});

test("brain upgrade names 0034 to a space at 0033, and not to a space at 0034", async () => {
  const at0033 = await notionMigrations(root, { notion: { template_version: "0033" } });
  assert.equal(at0033.newer?.[0], FILE);
  const at0034 = await notionMigrations(root, { notion: { template_version: "0034" } });
  assert.equal(at0034.newer?.includes(FILE), false);
});

test("Part B adds Agent with its one option Brain, the For the brain template and tab, skips a mapped database, and each step says its undo", async () => {
  const migration = await read(MIGRATION);
  const part = (from: string, to: string) => migration.slice(migration.indexOf(from), migration.indexOf(to));
  const b1 = part("### B1 · ", "### B2 · ");
  assert.match(b1, /\(agent\)/);
  assert.match(b1, /\*\*Already done\?\*\* Tasks has \*\*Agent\*\*, a select whose options include \*\*Brain\*\*/);
  assert.match(b1, /your own tasks database is mapped/);
  assert.match(b1, /"Agent": \{ "select": \{ "options": \[ \{ "name": "Brain"/);
  assert.match(b1, /brain config set notion\.tasks\.properties\.agent '"Agent"'/);
  assert.match(b1, /\*\*Read back:\*\* Tasks · Agent is a `select` whose options are Brain/);
  const b2 = part("### B2 · ", "### B3 · ");
  assert.match(b2, /\*\*For the brain\*\*/);
  assert.match(b2, /\*\*What I want\*\*[\s\S]*\*\*Done when\*\*/);
  assert.match(b2, /not the default template/);
  const b3 = part("### B3 · ", "## Part C · ");
  assert.match(b3, /Agent is Brain and Status is To Do or Doing/);
  for (const step of [b1, b2, b3]) assert.match(step, /\*\*Undo:\*\*/);
  const verify = migration.slice(migration.indexOf("## Verify"));
  assert.match(verify, /- \[ \] \*\(API\)\* Tasks · Agent is a select with the option Brain/);
  assert.match(verify, /- \[ \] \*\(API\)\* Tasks has the template For the brain/);
});

test("the design, the manifest, the views guide and the build prompts carry who does the task, the template and the tab, with the names migration 0036 gives", async () => {
  const manifest = JSON.parse(await read("notion/manifest.json"));
  const agent = manifest.databases.find((d: { key: string }) => d.key === "tasks").properties.find((p: { key: string }) => p.key === "agent");
  assert.deepEqual(agent.options.map((o: { labels: { en: string } }) => o.labels.en), ["AI"]);
  assert.equal(agent.owner, "you");
  const tab = manifest.pages.find((p: { key: string }) => p.key === "tasks_space").views.find((view: { key: string }) => view.key === "for_the_brain.what_have_i_given_the_brain");
  assert.deepEqual([tab.block.en, tab.labels.en, tab.former_block.en, tab.former.en], ["For AI", "What have I given my AI?", ["For the brain"], ["What have I given the brain?"]]);
  assert.match(await read("docs/notion-space-design.md"), /^\| Who does it \| Select: AI \| You /m);
  for (const path of ["notion/prompts/02-databases.md", "notion/modules/tasks.md"]) assert.match(await read(path), /Who does it \(select: AI\)/, path);
  assert.match(await read("notion/prompts/06-templates.md"), /a template named "For the brain" \(not the default; Who does it AI, Status To Do/);
  assert.match(await read("notion/prompts/07g-tasks.md"), /4\. Tab "For AI", named "What have I given my AI\?": filter Who does it is AI and Status is To Do or Doing/);
  assert.equal(JSON.parse(await read("templates/brain/brain.json")).notion.tasks.properties.agent, "Who does it");
});

test("Part C replaces the Refresh report skill's text: its marks tell the new text from the old, and it says its undo", async () => {
  const migration = await read(MIGRATION);
  const step = migration.slice(migration.indexOf("### C1 · "), migration.indexOf("## The last steps"));
  const [, now, before] = /\*\*Already done\?\*\*.*? holds `([^`]+)`, and doesn't hold `([^`]+)`/.exec(step) ?? [];
  const assistant = await read("notion/brain-assistant.md");
  assert.ok(now && assistant.includes(now), "the new text holds the mark");
  assert.ok(before && !assistant.includes(before), "the old mark is gone");
  assert.match(step, /\*\*Undo:\*\*/);
  const verify = migration.slice(migration.indexOf("## Verify"));
  for (const mark of [now, before]) assert.ok(verify.includes(`\`${mark}\``), `Verify reads ${mark}`);
});
