import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const MIGRATION = "notion/migrations/0030-your-fields-after-your-yes-the-path-without-notion-ai-and-the-weekly-row.md";

function section(text: string, heading: string, next = "\n### "): string {
  const start = text.indexOf(heading);
  assert.ok(start >= 0, heading);
  const end = text.indexOf(next, start + heading.length);
  return text.slice(start, end < 0 ? undefined : end);
}

test("migration 0030 is 0.17.0's one migration: part A by hand with read-backs, the other tasks' parts marked, version 0030", async () => {
  const files = (await readdir(join(root, "notion/migrations"))).filter((f) => /^\d{4}-/.test(f)).sort();
  assert.ok(files.includes(MIGRATION.split("/").at(-1) ?? ""));
  assert.equal(files.filter((f) => f.startsWith("0030-")).length, 1);
  const migration = await read(MIGRATION);
  assert.match(migration, /It is 0\.17\.0's one Notion migration/);
  assert.match(migration, /Needs migration 0029\./);
  for (const heading of ["### A1 · Tools and access (by hand)", "### A2 · The Instructions (by hand)", "### A3 · The Weekly review skill (by hand)", "### A4 · First things first, item 3 (the agent, or by hand)", "### A5 · Read it back (by hand)"]) {
    assert.ok(migration.includes(heading), heading);
  }
  assert.ok(migration.includes('"- My fields, after my yes."'), "A2 names the new line");
  assert.ok(migration.includes('"- Never edit any property or page. Only these skills may edit page text:"'), "A2 names the line it replaces");
  const a5 = section(migration, "### A5 · Read it back (by hand)", "\n## ");
  assert.match(a5, /Answer `1a`/);
  assert.match(a5, /Before you answer, open the test task: its Due hasn't changed\./);
  assert.match(a5, /Key Facts still reads `Budget: 10k`/);
  assert.match(a5, /Brain Status still reads New/);
  assert.match(a5, /move the four test rows to the trash/);
  for (const [part, task] of [["C", "CC-329"]]) {
    assert.match(migration, new RegExp(`## Part ${part} · [^\\n]*${task}\\)\\n`));
  }
  assert.match(migration, /change it to `Template version: 0030`/);
  assert.match(migration, /- \[ \] \*\(API\)\* The System callout reads `Template version: 0030`\./);
  assert.ok(migration.indexOf("## Part A") < migration.indexOf("## Part B") && migration.indexOf("## Part D") < migration.indexOf("## The last steps"));

  const readme = await read("notion/migrations/README.md");
  assert.match(readme, /\[0030\][^\n]*0\.17\.0's one migration[^\n]*CC-325 \(release 0\.17\.0\)[^\n]*\|$/m);
  const template = await read("notion/TEMPLATE.md");
  const version = template.match(/\| \*\*Template version\*\* \| `(\d{4})` \|/)?.[1];
  assert.ok(version && version >= "0030");
});
