import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const MIGRATION = "notion/migrations/0030-your-fields-after-your-yes-the-path-without-notion-ai-and-the-weekly-row.md";
const ITEM_1_OF_0030 =
  'Notion Brain Assistant and its buttons need Notion\'s Business or Enterprise plan with Notion credits. Without credits, skip items 2 to 6 and 8 (the buttons won\'t work on your plan): do item 7, then ask Claude Code or Codex for a skill by its name instead, such as "prep my 3pm" or "tidy that capture".';
const ITEM_1 =
  'Notion Brain Assistant and its buttons need Notion\'s Business or Enterprise plan. They run on the credits included in your seat each month: you don\'t buy any. On Free or Plus, skip items 2 to 6 and 8 (the buttons won\'t work on your plan): do item 7, then ask Claude Code or Codex for a skill by its name instead, such as "prep my 3pm" or "tidy that capture".';
const ROWS = [
  "| Business or Enterprise | [Notion Notetaker](https://www.notion.com/help/ai-meeting-notes) (Notion's new name for AI Meeting Notes) and the minutes prompt, or any other tool | Yes: an agent you own runs on the [Select credits](https://www.notion.com/help/how-ai-credits-work-for-custom-agents) included in your seat each month. When they run out, it pauses until they reset |",
  "| Notion Business bought in the phone app | The same, if your subscription [includes Notion AI](https://www.notion.com/help/ai-meeting-notes); or any other tool | Not known: it [includes monthly credits](https://www.notion.com/help/upgrade-or-downgrade-your-plan), but Notion's pages don't say whether you can make the agent |",
  "| Free (one person: [5,000 blocks in its lifetime](https://developers.notion.com/reference/workspace-block-limits)) or Plus | Any other tool, pasting, or transcript files: your agent writes the minutes | No, the agent [needs Business or Enterprise](https://www.notion.com/help/custom-agents): ask Claude Code or Codex for the same skills |",
];

function section(text: string, heading: string, next: string): string {
  const start = text.indexOf(heading);
  assert.ok(start >= 0, heading);
  const end = text.indexOf(next, start + heading.length);
  return text.slice(start, end < 0 ? undefined : end);
}

test("migration 0030's part C set item 1 to its text of then, with its check, 0035 sets the design's, and Start here holds no plan table (CC-391)", async () => {
  const migration = await read(MIGRATION);
  const design = await read("docs/notion-space-design.md");
  assert.ok(design.includes(`**Check your plan.** ${ITEM_1}`), "§10.1 item 1");
  const partC = section(migration, "## Part C · ", "\n## Part D");
  assert.ok(partC.includes(`\`${ITEM_1_OF_0030}\``), "C1 gives item 1's exact text");
  assert.match(partC, /\*\*Already done\?\*\* The item says "ask Claude Code or Codex for a skill by its name"\. Then change nothing\./);
  assert.match(partC, /"personal Notion Agent" nowhere on the page/);
  assert.match(partC, /\n### C2 · No plan table in Start here \(nothing to do\)\n\nStart here holds no plan table:[^\n]*nothing checks it\.\n/);
  const verify = section(migration, "## Verify", "\nThe last steps:");
  assert.match(verify, /Part C, the path without Notion AI/);
  assert.match(verify, /\*\(API\)\* First things first's item \*\*Check your plan\.\*\* says "ask Claude Code or Codex/);
  assert.doesNotMatch(verify, /plan table|The table shows inside the callout/);
  for (const path of [MIGRATION, "docs/notion-space-design.md", "notion/TEMPLATE.md", "notion/prompts/01-pages.md"]) {
    const text = await read(path);
    for (const row of ROWS) assert.ok(!text.includes(row.slice(2, 45)), `${path}: ${row}`);
  }
});

test("the plan table is in the setup guide, each cell with its page and one date", async () => {
  const setup = await read("docs/setup.md");
  for (const row of ROWS) assert.ok(setup.includes(row), row);
  assert.match(setup, /read on 2026-12-27/);
});

test("the Free plan's limit is said where any Notion plan is said to work", async () => {
  const lines = (await read("docs/setup.md")).split("\n");
  const promise = lines.findIndex((line) => /any Notion plan works/i.test(line));
  assert.ok(promise >= 0);
  assert.match(lines.slice(promise, promise + 6).join("\n"), /23 November 2026[^\n]*5,000/);
  for (const path of ["README.md", "docs/es/README.md"]) {
    const text = await read(path);
    assert.doesNotMatch(text, /any (?:Notion )?plan works|cualquier plan/i, path);
    assert.ok(text.includes("setup.md#the-free-plans-limit"), path);
  }
});

test("no text says that credits have to be bought, or promises Notion Brain Assistant on a phone (CC-612)", async () => {
  const contract = section(await read("spec/assistant.md"), "## 13. ", "\n## 14. ");
  for (const [path, text] of [["README.md", await read("README.md")], ["docs/setup.md", await read("docs/setup.md")], ["spec/assistant.md", contract]] as const) {
    assert.doesNotMatch(text, /only Business and Enterprise can buy|sells credits only|[Ww]ithout (Notion )?credits|no Notion credits|when you have Notion credits/, path);
    if (path !== "README.md") assert.match(text, /on a phone[^\n]*(isn't checked yet|is not known)|\*\*On a phone:\*\* whether/i, path);
  }
});

const RELEASED = /^notion\/migrations\/00(0\d|1\d|2\d|3[0-4])-/;
const CREDITS_TO_BUY = /with Notion credits|[Ww]ithout (?:Notion )?credits|no Notion credits|can buy\b|buy-and-track|con créditos de Notion|[Ss]in créditos/;
const ANY_PLAN = /any Notion plan|any plan (?:works|will do)|cualquier plan/i;
const FREE_LIMIT = /5,000 (?:blocks|bloques)|5\.000 bloques/;

async function notionTexts(): Promise<Array<[path: string, line: string]>> {
  const files = (await readdir(join(root, "notion"), { recursive: true })).map((name) => `notion/${name.split(/[\\/]/).join("/")}`).filter((path) => path.endsWith(".md") && !RELEASED.test(path)).sort();
  const texts = await Promise.all([...files, "docs/notion-space-design.md"].map(async (path) => (await read(path)).split("\n").map((line): [string, string] => [path, line])));
  return texts.flat().filter(([path, line]) => !(path === "notion/migrations/README.md" && /^\| \[00(0\d|1\d|2\d|3[0-4])\]/.test(line)) && !(path.startsWith("notion/migrations/0035-") && line.startsWith("- **Before:**")));
}

test("no text of notion/ or of the space design says that credits have to be bought, or \"any Notion plan\" without the Free plan's limit (CC-609)", async () => {
  const lines = await notionTexts();
  assert.ok(new Set(lines.map(([path]) => path)).size > 30);
  const verify = /^- \[ \] \*\(API\)\* Start here's text holds /;
  assert.deepEqual(lines.filter(([path, line]) => CREDITS_TO_BUY.test(line) && !(path.startsWith("notion/migrations/0035-") && verify.test(line))), []);
  assert.deepEqual(lines.filter(([, line]) => ANY_PLAN.test(line) && !FREE_LIMIT.test(line)), []);
});

test("no setup text says Notion AI is required", async () => {
  for (const path of ["README.md", "docs/setup.md", "docs/meetings-from-other-tools.md", "docs/chatgpt.md"]) {
    const text = await read(path);
    assert.doesNotMatch(text, /a Notion plan with Notion AI|Early access needs Notion AI|(?<!n't |not )\bneeds? Notion AI\b(?! meeting)(?!\))/, path);
  }
});
