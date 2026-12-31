import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { setupTexts } from "../src/text/setup.ts";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const MIGRATION = "notion/migrations/0030-your-fields-after-your-yes-the-path-without-notion-ai-and-the-weekly-row.md";

const SHIPPED_DIRS = ["notion", "templates", "src", "spec/cli", ".agents/skills"];
const SHIPPED_FILES = [
  "docs/notion-space-design.md", "docs/setup.md", "docs/meetings-from-other-tools.md", "docs/chatgpt.md", "docs/guide.md", "README.md", "PRIVACY.md",
  "spec/setup.md", "spec/assistant.md", "spec/weekly-review.md", "spec/cli.md", "spec/capture-and-review.md",
];
const OLDER_MIGRATION = /^notion\/migrations\/(00[0-2]\d)-/;

const OLD_NAME_ALLOWED = new RegExp([
  "Brain Assistant Skills", "before 0\\.17\\.0", "antes de la (versión )?0\\.17\\.0", "Until you do B1", "still (named|says) Brain Assistant", "todavía con el nombre Brain Assistant", "is renamed Notion Brain Assistant",
  "Brain Assistant became Notion Brain Assistant", "History \\(retired in 0\\.16\\.0", "^\\| \\[00[0-2]\\d\\]", "\"For Brain Assistant\"",
].join("|"));
const RECORDS = /\*\*Migration 0023, text only\.\*\*|Review queue and Grill review|M10 · a format-2 Review page|T1 · Recording|9\.5 Round trip of a format-2 page|\*\*The grill\.\*\* The user ran the draft Grill review/;

async function walk(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(join(root, dir), { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...(await walk(path)));
    else if (/\.(md|ts|json|txt)$/.test(entry.name)) out.push(path);
  }
  return out;
}

test("the shipped texts call the Notion agent Notion Brain Assistant, the old name only where listed", async () => {
  const files = [...(await Promise.all(SHIPPED_DIRS.map(walk))).flat(), ...SHIPPED_FILES].filter((p) => !OLDER_MIGRATION.test(p));
  assert.ok(files.includes("notion/brain-assistant.md") && files.includes(MIGRATION) && files.includes("src/lib/setup.ts"));
  const partB = (await read(MIGRATION)).split("## Part B · ")[1].split("\n## Part C")[0];
  for (const path of files) {
    for (const line of (await read(path)).split("\n")) {
      if (!/(?<!Notion )Brain Assistant(?! Skills)/.test(line)) continue;
      if (path === MIGRATION && partB.includes(line)) continue;
      if (path === "spec/capture-and-review.md" && RECORDS.test(line)) continue;
      assert.match(line, OLD_NAME_ALLOWED, `${path}: ${line.slice(0, 160)}`);
    }
  }
});

test("the page of the skills names the agent only to say that it left, and how to delete your own (0194 §1)", async () => {
  for (const [path, said] of [["notion/brain-assistant.md", /was a Notion agent you could make until 0\.25\.0\. It is no longer part of the product\. One you made is yours:[^\n]*part E/]] as const) {
    const named = (await read(path)).split("\n").filter((line) => line.includes("Notion Brain Assistant"));
    assert.equal(named.length, 1, path);
    assert.match(named[0]!, said, path);
    assert.doesNotMatch(await read(path), /^## (?:Instructions|Instrucciones|Setup)/m, path);
  }
  assert.doesNotMatch(await read("notion/es/brain-assistant.md"), /Brain Assistant|^## Instrucciones/m);
});

test("the status line of 0.17.0 to 0.24.x said set up Notion Brain Assistant, and from 0.25.0 setup never asks for it", async () => {
  assert.match(await read("spec/cli/status.md"), /`set up Notion Brain Assistant`/);
  assert.doesNotMatch(JSON.stringify([setupTexts.all.en.next, setupTexts.all.es.next]), /Assistant/);
});

test("migration 0030's part B renames the agent by hand and replaces its name, each step checked first and read back", async () => {
  const migration = await read(MIGRATION);
  const start = migration.indexOf("## Part B · Notion Brain Assistant (0106 §4; CC-352)");
  assert.ok(start >= 0);
  const partB = migration.slice(start, migration.indexOf("\n## Part C", start));
  assert.doesNotMatch(partB, /Added to this migration by CC-352/);
  for (const heading of [
    "### B1 · Rename the agent (by hand)",
    "### B2 · The Instructions' first line (by hand)",
    "### B3 · Write minutes' Description (the agent, or by hand)",
    "### B4 · Start here, First things first and the Voice note template (the agent, or by hand)",
    "### B5 · Read it back",
  ]) assert.ok(partB.includes(heading), heading);
  assert.equal((partB.match(/\*\*Already done\?\*\*/g) ?? []).length, 4, "B1 to B4 each check first");
  assert.match(partB, /It is the same agent: its rules, its skills, its Tools and access and its buttons stay as they are/);
  assert.match(partB, /A page, a skill or an older migration that still says Brain Assistant means this agent/);
  assert.match(partB, /change its name to `Notion Brain Assistant`/);
  assert.match(partB, /"You are Brain Assistant, my helper for the Ultimate Brain workspace\." becomes "You are Notion Brain Assistant, my helper for the Ultimate Brain workspace\."/);
  assert.match(partB, /\*\*Send message to\*\* shows \*\*Notion Brain Assistant\*\*, and the message is unchanged\. If it is empty or shows another agent, select your Notion Brain Assistant there/);
  assert.match(partB, /Move the test row to the trash/);
  assert.match(migration, /Part B, Notion Brain Assistant \(decision 0072 §1, 0106 §4\):\n- \[ \] \*\(you\)\* Agents lists \*\*Notion Brain Assistant\*\*/);
  assert.match(migration, /- \*\*Part B changes no database, property, option, view, button or template structure\.\*\*/);

  const rule = '"Brain Assistant" appears only after "Notion", in the database name "Brain Assistant Skills", or in item 2\'s sentence "perhaps still named Brain Assistant?"';
  assert.equal(partB.split(rule).length - 1, 2, "B4 step 1 and B5 item 3");
  assert.equal(migration.split("\n## Verify")[1].split(rule).length - 1, 2, "both Verify items");
  assert.doesNotMatch(migration, /Notion Brain Assistant"? without "Notion" before it/);
  const a3 = migration.split("### A3 · ")[1].split("### A4")[0];
  const b3 = partB.split("### B3 · ")[1].split("### B4")[0];
  for (const layout of [
    "- **The text is in the Description property and the page body is empty** (the template's layout, and every space duplicated from it):",
    "- **The text is in the page body** (a Skills database built by hand from Prompt 9):",
  ]) assert.ok(a3.includes(layout) && b3.includes(layout), layout);

  const readme = await read("notion/migrations/README.md");
  assert.match(readme, /\[0030\][^\n]*Notion Brain Assistant \(by hand, read back\)[^\n]*CC-352 \(release 0\.17\.0\)[^\n]*\|$/m);
});
