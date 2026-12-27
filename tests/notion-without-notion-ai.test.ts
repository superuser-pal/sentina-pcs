import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const MIGRATION = "notion/migrations/0030-your-fields-after-your-yes-the-path-without-notion-ai-and-the-weekly-row.md";
const ITEM_1 =
  'Notion Brain Assistant and its buttons need Notion\'s Business or Enterprise plan with Notion credits. Without credits, skip items 2 to 6 and 8 (the buttons won\'t work on your plan): do item 7, then ask Claude Code or Codex for a skill by its name instead, such as "prep my 3pm" or "tidy that capture".';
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

test("migration 0030's part C sets item 1 to the design's text, with its check, and Start here holds no plan table (CC-391)", async () => {
  const migration = await read(MIGRATION);
  const design = await read("docs/notion-space-design.md");
  assert.ok(design.includes(`**Check your plan.** ${ITEM_1}`), "§10.1 item 1");
  const partC = section(migration, "## Part C · ", "\n## Part D");
  assert.ok(partC.includes(`\`${ITEM_1}\``), "C1 gives item 1's exact text");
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

test("the plan table is the same in the README and the setup guide, each cell with its page and one date", async () => {
  for (const path of ["README.md", "docs/setup.md"]) {
    const text = await read(path);
    for (const row of ROWS) assert.ok(text.includes(row), `${path}: ${row}`);
    assert.match(text, /read on 2026-12-27/, path);
  }
});

test("the Free plan's limit is said where any Notion plan is said to work", async () => {
  for (const path of ["README.md", "docs/setup.md"]) {
    const lines = (await read(path)).split("\n");
    const promise = lines.findIndex((line) => /any Notion plan works/i.test(line));
    assert.ok(promise >= 0, path);
    assert.match(lines.slice(promise, promise + 6).join("\n"), /23 November 2026[^\n]*5,000/, path);
  }
});

test("no text says that credits have to be bought, or promises Notion Brain Assistant on a phone (CC-612)", async () => {
  const contract = section(await read("spec/assistant.md"), "## 13. ", "\n## 14. ");
  for (const [path, text] of [["README.md", await read("README.md")], ["docs/setup.md", await read("docs/setup.md")], ["spec/assistant.md", contract]] as const) {
    assert.doesNotMatch(text, /only Business and Enterprise can buy|sells credits only|[Ww]ithout (Notion )?credits|no Notion credits|when you have Notion credits/, path);
    assert.match(text, /on a phone[^\n]*(isn't checked yet|is not known)|\*\*On a phone:\*\* whether/i, path);
  }
});

test("no setup text says Notion AI is required", async () => {
  for (const path of ["README.md", "docs/setup.md", "docs/meetings-from-other-tools.md", "docs/chatgpt.md"]) {
    const text = await read(path);
    assert.doesNotMatch(text, /a Notion plan with Notion AI|Early access needs Notion AI|(?<!n't |not )\bneeds? Notion AI\b(?! meeting)(?!\))/, path);
  }
});
