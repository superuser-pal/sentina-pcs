import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");

function section(text: string, start: string, end: string): string {
  const from = text.indexOf(start);
  assert.ok(from >= 0, start);
  const to = text.indexOf(end, from + start.length);
  return text.slice(from, to < 0 ? undefined : to);
}

const GUIDES = [
  "README.md",
  "docs/setup.md",
  "docs/notion-space-design.md",
  "docs/design-principles.md",
  "notion/brain-assistant.md",
  "notion/views-guide.md",
  "notion/TEMPLATE.md",
  "notion/CHECKLIST.md",
  "notion/prompts/07-spaces-views.md",
  "notion/prompts/07a-home.md",
  "notion/prompts/07e-review.md",
  "templates/brain/AGENTS.md",
];

test("no guide says Windows can't schedule, or that every weekly decision is made in the session", async () => {
  const found: string[] = [];
  const windowsCant = /scheduled runs aren't available|not available on Windows|scheduled runs need macOS|On Windows, none|On Windows it isn't offered|run by hand/i;
  const sessionOnly = /You decide what the brain proposes in your agent session, not here \(decision 0096\);|decisions are made in Claude Code or Codex\.$|what changed, the task analysis and at most five decisions/;
  for (const file of GUIDES) {
    (await read(file)).split("\n").forEach((line, index) => {
      if (windowsCant.test(line) || sessionOnly.test(line)) found.push(`${file}:${index + 1}`);
    });
  }
  assert.deepEqual(found, []);
});

test("setup's guide offers the two slots on a Mac and on Windows, with Claude Code, and says what the computer needs", async () => {
  const setup = await read("docs/setup.md");
  const item = section(setup, "12. **The schedule.**", "13. **How the brain talks to you.**");
  assert.match(item, /as one question: every day at 07:30 a catch-up[^\n]*every Monday at 08:00 the weekly review[^\n]*while it's on and you're logged in/);
  assert.match(item, /`brain schedule sign-in`|brain schedule sign-in\n/);
  assert.match(item, /`brain schedule test`/);
  assert.match(item, /launchd on a Mac, Task Scheduler on Windows/);
  assert.match(item, /`claude -p`/);
  assert.match(item, /A scheduled run in Codex isn't ready yet/);
  assert.doesNotMatch(item, /codex exec|is woken/);
  for (const row of ["| Asleep |", "| Off |", "| You're logged out |"]) assert.ok(item.includes(row), row);
  assert.match(item, /a run missed while it was asleep or off runs within about 15 minutes of when you're back/);
  assert.match(item, /open Claude Code there once only when it isn't, or when it can't tell/);
  for (const command of ["claude setup-token", "brain schedule token set", "brain schedule token remove"]) assert.ok(item.includes(command), command);
  assert.match(item, /`brain schedule remove --here`/);
  assert.match(section(setup, "### After the six steps", "\n### "), /\*\*The schedule:\*\* a catch-up every day and the weekly review every Monday[^\n]*It needs Claude Code/);
  assert.match(setup, /### The schedule didn't install \(`schedule-not-loaded`\)/);
  const uninstall = section(setup, "## Uninstalling", "\n## ");
  assert.match(uninstall, /Task Scheduler tasks named `eu\.ultimate-brain\.\*`/);
  assert.match(uninstall, /`claude setup-token` makes\)[^\n]*Keychain[^\n]*Credential Manager[^\n]*`brain schedule remove --here`/);
});

test("the views guide, the design and the template describe the weekly row without a new property, option, view or database", async () => {
  const guide = await read("notion/views-guide.md");
  const row = section(guide, "### The weekly row\n", "\n---");
  assert.match(row, /It adds no property, option, view or database \(decision 0110 §1\)\./);
  assert.match(row, /\*\*Your note:\*\*/);
  assert.match(row, /Set the row's Brain Status to \*\*Ready\*\*/);
  assert.match(row, /Example \(synthetic\)/);
  assert.match(guide, /\[the weekly row\]\(#the-weekly-row\)/);

  const design = await read("docs/notion-space-design.md");
  assert.match(design, /\*\*Notion steps for the weekly row \(CC-368, CC-372\):\*\* none to the schema/);
});

test("the principles and the parity epic say scheduling is delivered in 0.17.0, with the Mac's powered-off gap closed in 0.20.0 and the audit left", async () => {
  const principles = section(await read("docs/design-principles.md"), "## 7.", "\n## ");
  assert.match(principles, /Its first known gap, scheduling, is delivered in 0\.17\.0/);
  assert.match(principles, /a Mac that is off at a slot skipped that run/);
  assert.match(principles, /0\.20\.0 closes that one:[^\n]*What 0\.20\.0 leaves is the audit/);
  const epic = section(await read("docs/v2-ideas.md"), "### Epic: identical capabilities on macOS and Windows", "\n### ");
  assert.match(epic, /\*\*Delivered in 0\.17\.0 by \[0110\]/);
  assert.match(epic, /One difference stays named and deferred past 0\.17\.0/);
  assert.match(epic, /\*\*Closed in 0\.20\.0\*\*[^\n]*\*\*What 0\.20\.0 leaves:\*\*/);
});

test("migration 0030's part D: the three texts by hand, each with its already-done check, and a read-back on a synthetic two-part row", async () => {
  const migration = await read("notion/migrations/0030-your-fields-after-your-yes-the-path-without-notion-ai-and-the-weekly-row.md");
  const d = section(migration, "## Part D · ", "\n## The last steps");
  for (const heading of ["### D1 · The Weekly review skill (by hand)", "### D2 · The Instructions (by hand)", "### D3 · Today (by hand)", "### D4 · Read it back (by hand)"]) {
    assert.ok(d.includes(heading), heading);
  }
  assert.match(d, /changes no database, property, option, view or button/);
  assert.match(d, /\*\*Already done\?\*\* The skill's text has a step 4 starting "4\. A row whose headings are "Your week" and "Clean-up""/);
  assert.match(d, /Neither holds "6\. Then ask me about the task items in rounds of at most five" \(A3's text\) or "Ask me nothing to decide:"/);
  assert.match(d, /replace "not here\." with "not here, except a Weekly row's Actions and clean-up items, which I tick in that row\."/);
  const d4 = section(d, "### D4 · Read it back (by hand)", "\n## ");
  assert.match(d4, /Kind \*\*Weekly\*\*, Brain Status \*\*New\*\*/);
  assert.match(d4, /none marked as the review's suggestion\. Answer `1d`/);
  assert.match(d4, /no to-do is ticked, both Your note lines are empty, and Brain Status reads \*\*New\*\*/);
  assert.match(d4, /ask "tick C1 for me", then "set this row to Ready"\. It refuses each/);
  assert.match(d4, /move the two test rows to the trash/);
  assert.match(migration, /\*\*Already done\?\*\* The skill's text \(in Description, or in the body\) has a step 8 starting "8\. End with one short list", or D1's text/, "A3 accepts D1's text");
  assert.match(migration, /Part D, the weekly row \(decision 0110\):\n- \[ \] \*\(you\)\*/);
});
