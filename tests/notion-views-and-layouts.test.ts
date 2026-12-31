import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { label, notionManifest } from "../src/lib/notion-manifest.ts";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const MIGRATION = "notion/migrations/0032-alert-archive-cancelled-people-countdown-and-needs-a-place.md";

function between(text: string, from: string, to: string): string {
  const start = text.indexOf(from);
  assert.ok(start >= 0, `has ${from}`);
  const end = text.indexOf(to, start + from.length);
  return text.slice(start, end < 0 ? undefined : end);
}

function rows(section: string): string[][] {
  return section.split("\n").filter((l) => l.startsWith("|")).map((l) => l.split("|").slice(1, -1).map((c) => c.trim())).slice(2);
}

function isShortLabel(label: string): boolean {
  const words = label.replace(/\s*\*\([^)]*\)\*/g, "").trim().split(/\s+/);
  return !label.includes("?") && words.length >= 1 && words.length <= 2;
}

const HOME_TABS = ["Projects", "Tasks"];
const HOME_HEADINGS = ["Today", "Inbox"];
const HOME_BUTTONS = ["Quick capture", "New task", "New meeting"];
const HOME_QUESTIONS = ["What's in my inbox?", "What's active?"];
const HOME_LINE = "For anything else, type @ here and pick the page.";
const AREA_TABS = ["Projects", "Goals", "Tasks", "Meetings", "Documents", "Factories"];
const PROJECT_TABS = ["Inbox", "Tasks", "Meetings", "People", "Documents"];

const homeOf = async () => {
  const design = (await read("docs/notion-space-design.md")).split("\n").find((l) => l.startsWith("| **Home** |"))!;
  const guide = between(await read("notion/views-guide.md"), "## 1. Home", "## 2. Tasks");
  const prompt = between(await read("notion/prompts/07a-home.md"), "```text", "\n```\n");
  const migration = between(await read("notion/migrations/0036-to-review-who-does-it-and-a-few-fields-first.md"), "## Part H · ", "## The last steps");
  return { design, guide, prompt, migration, views: rows(between(guide, "| # | Block | View name |", "\n\n")) };
};
const plain = (name: string) => name.replace(/\s*\*\([^)]*\)\*/g, "");
const inOrder = (text: string, parts: readonly string[], where: string) => {
  let at = -1;
  for (const part of parts) {
    const next = text.indexOf(part, at + 1);
    assert.ok(next > at, `${where}: ${part}, in its place`);
    at = next;
  }
};

test("Home has 0193 §4's layout, the same in the manifest, the design, the views guide, Prompt 7a and migration 0036", async () => {
  const { design, guide, prompt, migration, views } = await homeOf();
  const page = notionManifest().pages.find(({ key }) => key === "home")!;
  const live = page.views.filter((view) => view.retired === undefined && view.optional !== true);
  assert.deepEqual(views.map(([, block, name]) => [block, plain(name!)]), live.map((view) => [view.block!.en, label(view)]));
  assert.deepEqual([...new Set(views.map(([, block]) => block))], ["Quick access", ...HOME_HEADINGS, ...HOME_TABS]);
  const names = views.map(([, , name]) => plain(name!));
  for (const name of names) assert.ok(name.split(" ").length <= 3 && (!name.includes("?") || HOME_QUESTIONS.includes(name)) || HOME_QUESTIONS.includes(name), name);
  for (const button of HOME_BUTTONS) assert.ok(guide.includes(`\n| ${button}`) && migration.includes(`| ${button} |`), button);
  assert.deepEqual([...prompt.matchAll(/A button "([^"]+)"/g)].map(([, button]) => button), HOME_BUTTONS);
  const table = rows(between(migration, "\n   | Where | View |", "\n\n").replaceAll("\n   |", "\n|"));
  assert.deepEqual(table.map(([, name]) => name), names);
  inOrder(prompt, ["the navigation, as it is", '"Quick access"', '"Areas"', `"${HOME_LINE}"`, '"Start here"', '"Quick capture"', '"New task"', '"New meeting"', 'a heading 3 "Today"', ...names.slice(1, 3).map((name) => `named "${name}"`), 'a heading 3 "Inbox"', ...names.slice(3, 5).map((name) => `named "${name}"`), 'Tab "Projects"', 'Tab "Tasks"', '"What your brain knows is in Knowledge."', 'a closed toggle "System"'], "Prompt 7a");
  inOrder(design, ["the menu box", "**Quick access**", "**Areas**", `"${HOME_LINE}"`, "**Start here**", "Quick capture", "New task", "New meeting", "heading 3 **Today**", "**Today's tasks**", "**Today's meetings**", "heading 3 **Inbox**", "**What's in my inbox?**", "**Meetings to check**", "**Projects**", "**What's active?**", "**Tasks**", "**Open tasks**", "**What your brain knows** is in Knowledge.", "closed toggle **System**", "Template version line alone below it"], "the design");
  for (const [text, where] of [[guide, "the guide"], [migration, "the migration"]] as const) assert.ok(text.includes(HOME_LINE), where);
  for (const [, question] of prompt.matchAll(/"([^"]*\?)"/g)) assert.ok(HOME_QUESTIONS.includes(question!), question);
  assert.match(design, /\*\*One layout, with Domains on or off\.\*\*/);
});

test("each view of Home has one filter, sort and list of fields, in the views guide, Prompt 7a and migration 0036", async () => {
  const { prompt, migration, views } = await homeOf();
  const words = (text: string) => plain(text).replaceAll("**", "").replace(/\*\((?:Orgs|Tasks)\)\*/g, "").replace(/[()]/g, "").replaceAll(" · ", " and ").replace(/ or Status is Doing or (?:Status is )?To review/, " or Doing or To review").replaceAll("and is not", "and Status is not").trim();
  const table = rows(between(migration, "\n   | Where | View |", "\n\n").replaceAll("\n   |", "\n|"));
  for (const [index, [, , name, database, , filter, , show]] of views.entries()) {
    const line = prompt.split("\n").find((each) => each.includes(`named "${plain(name!)}"`)) ?? assert.fail(name);
    const [, asked, shown] = /filter (.+?); sort .+?; show (.+?)\.(?: |$)/.exec(line)!;
    assert.equal(words(asked!), words(filter!), `${name}: Prompt 7a's filter`);
    assert.equal(words(table[index]![3]!), words(filter!), `${name}: the migration's filter`);
    assert.ok(table[index]![2]!.startsWith(`${database},`), `${name}: the database`);
    const fields = plain(show!).split(",").map((each) => each.trim());
    assert.deepEqual(table[index]![5]!.split(", "), show!.replace(/\*\([^)]*\)\* /g, "").split(", "), `${name}: the migration's fields`);
    assert.deepEqual(shown!.split(", ").filter((each) => !fields.includes(each)), [], `${name}: Prompt 7a's fields`);
  }
});

test("Home keeps what the skills rely on: the Inbox view with the week's review, and the meetings to check as the Meetings Space has them", async () => {
  const guide = await read("notion/views-guide.md");
  const { views } = await homeOf();
  const view = (name: string) => views.find((row) => plain(row[2]!) === name)!;
  const meetingsSpace = rows(between(guide, "## 3. Meetings", "## 4. Projects")).find(([, tab]) => tab === "To check")!;
  assert.equal(meetingsSpace[4], "Brain Status is New · Date is on or before today");
  assert.equal(view("Meetings to check")[5], meetingsSpace[4]);
  assert.equal(view("What's in my inbox?")[5], "Brain Status is New or Ready");
  assert.match(view("What's in my inbox?")[8]!, /The week's review \(Kind Weekly\) and a catch-up's summary \(Kind Catch-up\) show here until they are Done/);
  const plan = rows(between(guide, "## 5. Plan", "## 6. Review"));
  const noDomain = plan.find(([n]) => n === "1b")!;
  assert.deepEqual([noDomain[2], noDomain[4]], ["Which areas have no domain?", "Domain is empty · Archived is unchecked"]);
  assert.match(await read("notion/prompts/07b-plan.md"), /\[Domains\] 1b\. In the same tab, below it, a linked view of "Areas", List, named "Which areas have no domain\?": filter Domain is empty and Archived is unchecked/);
  assert.match(await read("docs/notion-space-design.md"), /Areas \(the way into each Area page; with the Domains module, also "Which areas have no domain\?", moved from Home in 0\.19\.0\)/);
  assert.match(await read("spec/capture-and-review.md"), /the areas with no Domain are in the Plan Space's Areas tab/);
});

test("Documents · Favorite is yours and Notion-only, in the design, the prompts, the module and 0032's B1", async () => {
  const design = await read("docs/notion-space-design.md");
  const documents = between(design, "### 3.14 Documents", "\n### 3.15");
  assert.match(documents, /\| Favorite \| Checkbox \(0\.19\.0, \[0122\][^|]*\| You \(Notion-only: the brain never reads or writes it/);
  assert.match(await read("notion/prompts/02-databases.md"), /\[Documents\] Also in "Documents": Accepted \(checkbox\), Accepted at \(date, with time\), Favorite \(checkbox\)\./);
  assert.match(await read("notion/prompts/05-ownership.md"), /Alert, Favorite, Task Progress/);
  assert.match(await read("notion/modules/documents.md"), /\*\*Favorite\*\* \(checkbox, described "Owner: you\."/);
  const b1 = between(await read(MIGRATION), "### B1 · ", "\n### B2");
  assert.ok(b1.includes('`{ "Favorite": { "checkbox": {}, "description": "Owner: you." } }`'));
  assert.match(b1, /\*\*Read back\*\* the data source: Favorite is a `checkbox`/);
  assert.match(b1, /Never rename or replace a property of yours/);
  assert.match(await read("spec/cli/sync-plan.md"), /\*\*Not read \(0\.16\.1,[^\n]*A property this table and the rules above don't name is not read/);
  for (const path of ["spec/cli.md", ...(await readdir(join(root, "spec/cli"))).map((name) => `spec/cli/${name}`)]) assert.doesNotMatch(await read(path), /Favorite/, path);
});

test("the Areas and Projects page templates: the design, the views guide and Prompt 6 hold the same tabs, the toggles outside them", async () => {
  const design = await read("docs/notion-space-design.md");
  const guide = await read("notion/views-guide.md");
  const prompt = await read("notion/prompts/06-templates.md");
  const cases = [
    { db: "Areas", tabs: AREA_TABS, guide: between(guide, "### The Areas page template", "### The Projects page template"), prompt: between(prompt, "- Areas (", "[Planning] - Goals:"), row: design.split("\n").find((l) => l.startsWith("| Areas | **The area's home"))! },
    { db: "Projects", tabs: PROJECT_TABS, guide: between(guide, "### The Projects page template", "## 9a."), prompt: between(prompt, "- Projects (", "- Meetings:"), row: design.split("\n").find((l) => l.startsWith("| Projects | **The author's layout"))! },
  ];
  for (const c of cases) {
    const table = rows(between(c.guide, "| Tab | Database |", "\n\n"));
    assert.deepEqual(table.map(([tab]) => tab), c.tabs, `${c.db}: the guide's tabs`);
    const designTabs = [...between(c.row, "one tabs block", "Each tab holds").matchAll(/\*\*([A-Z][a-z]+)\*\* \(/g)].map((m) => m[1]);
    assert.deepEqual(designTabs, c.tabs, `${c.db}: the design's tabs`);
    const promptTabs = [...c.prompt.matchAll(/tab "([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(promptTabs, c.tabs, `${c.db}: Prompt 6's tabs`);
    for (const [tab, , views, , show] of table) {
      assert.ok(isShortLabel(tab!), `${c.db} · ${tab}: a short label`);
      for (const name of [...views!.matchAll(/(?:^|· )([A-Z][A-Za-z ]+?) \(/g)].map((m) => m[1]!)) assert.ok(isShortLabel(name), `${c.db} · ${tab} · ${name}`);
      const line = c.prompt.split("\n").find((l) => l.includes(`tab "${tab}"`))!;
      assert.ok(line.endsWith(`showing ${show}.`), `${c.db} · ${tab}: Prompt 6 shows ${show}`);
    }
    assert.doesNotMatch(c.prompt, /My notes|"Reports"|\?"/, `${c.db}: Prompt 6`);
    assert.doesNotMatch(c.prompt, /Origin is Report[,.]/);
    assert.match(c.row, /Origin is not Report/);
  }
  const areas = cases[0]!.prompt, projects = cases[1]!.prompt;
  assert.ok(areas.indexOf('toggle heading 2 "Area brain brief"') > areas.indexOf('tab "Factories"'));
  assert.match(areas, /below the tabs block and outside it, a toggle heading 2 "Area brain brief"/);
  assert.ok(projects.indexOf('toggle heading 2 "Project brief"') > projects.indexOf('tab "Documents"'));
  assert.ok(projects.indexOf("The brain writes only inside its toggles") > projects.indexOf('toggle heading 2 "Decision log"'));
  assert.match(cases[0]!.row, /Last, the "Area brain brief" toggle heading/);
  assert.match(cases[0]!.row, /\*\*Gone from the template in 0\.19\.0:\*\* "What needs me here\?" \(what needs you is on Home\), "What came in\?" [^|]*"Reports" and "My notes"/);
  assert.match(cases[1]!.row, /No "Reports" and no "My notes" in the template/);
  for (const heading of ['"How are the key results moving?"', '"Which meetings were they in?"', '"Who works there?"', 'A toggle "My notes".']) assert.ok(prompt.includes(heading), heading);
});

test("the label rule is recorded in the design's §4 and §5, and the Domain home already follows it", async () => {
  const design = await read("docs/notion-space-design.md");
  const s4 = between(design, "## 4. Templates", "### 4.1");
  assert.match(s4, /\*\*Labels on Home, the Domain home, the Area page and the Project page \(0\.19\.0, the author's answer of 2026-11-30; CC-433\)\.\*\* Every block heading, tab label and view name on these four pages is [^\n]*never a question/);
  assert.match(s4, /The Spaces \(Tasks, Meetings, Projects, Plan, Knowledge\) keep their view names/);
  assert.match(between(design, "## 5. Layout", "## 6."), /Home is the exception: its headings, tabs and views are short labels/);
  const domain = rows(between(await read("notion/views-guide.md"), "\n| Block | View name | Database | Layout |", "\n\n"));
  for (const [block, name] of domain) {
    assert.ok(isShortLabel(name!), `Domain home view ${name}`);
    if (block) assert.ok(isShortLabel(block.replace(/^Tabs: /, "")), `Domain home block ${block}`);
  }
});

test("part B: every step says who does it, how to tell it is done and its read-back, and it deletes nothing of yours", async () => {
  const migration = await read(MIGRATION);
  const partB = between(migration, "## Part B · ", "\n## The last steps");
  const steps = [...partB.matchAll(/^### (B\d) · (.*)$/gm)].map((m) => [m[1]!, m[2]!]);
  assert.deepEqual(steps.map(([id]) => id), ["B1", "B2", "B3", "B4", "B5", "B6", "B7", "B8"]);
  for (const [id, heading] of steps) {
    assert.match(heading, /agent|by hand/, `${id}: says who`);
    const body = between(partB, `### ${id} · `, "\n### ");
    if (id !== "B7") assert.match(body, /\*\*Already done\?\*\*/, `${id}: has its check`);
    assert.match(body, /\*\*Read back/, `${id}: has its read-back`);
  }
  assert.match(partB, /Notion's API can't put a view in a tab, change a view's filter, edit a page template or a page layout/);
  assert.match(between(partB, "### B2 · ", "\n### B3"), /before B3 deletes that tab/);
  assert.match(between(partB, "### B3 · ", "\n### B4"), /"Which areas have no domain\?" is in Plan already \(B2\)/);
  const b3 = between(partB, "### B3 · ", "\n### B4");
  for (const [from, to] of [["Which minutes need review?", "To review"], ["What's in my inbox?", "Inbox"], ["How are my areas?", "Areas"], ["What's due across areas?", "Due"], ["What's active?", "Active"], ["What's due today?", "Due today"], ["What came in lately?", "Came in"], ["Which meetings did it take in?", "Meetings"]]) {
    assert.ok(b3.includes(`"${from}"`) && b3.includes(`\`${to}\``), `B3 renames ${from} to ${to}`);
  }
  assert.match(b3, /delete the heading "What's on today\?", and the views this layout replaces: the Domains tab's gallery "Which domain\?"[^.]*and the Meetings tab's "Which meetings are today\?"/);
  const b7 = between(partB, "### B7 · ", "\n### B8");
  assert.match(b7, /\*\*Nothing changes on your pages here,\*\* and nothing deletes your My notes or any text you wrote/);
  assert.match(b7, /\*\*the agent stops\*\*/);
  assert.match(b7, /one of each/);
  for (const step of ["### B5 · ", "### B7 · "]) assert.match(between(partB, step, "\n### "), /never (the API's option that erases|erasing)/);
  const design = await read("docs/notion-space-design.md");
  assert.match(design, /\*\*An existing Area or Project page\*\* \(0\.19\.0, CC-433\) keeps its body too: a template change reaches new pages only/);
  const verify = between(migration, "Part B:\n", "\nThe last steps:");
  assert.ok(verify.split("\n").filter((l) => l.startsWith("- [ ] ")).length >= 7);
  assert.match(await read("notion/migrations/README.md"), /Part B: the author's views and layouts \(CC-433\): Documents · Favorite/);
  assert.match(await read("notion/views-guide.md"), /migration 0032, part B \(B4, B5\), gives it this one/);
});

test("the template's documents and setup describe one Home and the 0.19.0 page templates", async () => {
  const template = await read("notion/TEMPLATE.md");
  assert.match(template, /Home has one layout for Domains on and off/);
  assert.match(template, /The Areas and Projects page templates are the author's layout of 0\.19\.0/);
  assert.match(template, /Documents has the \*\*Favorite\*\* checkbox, yours and Notion-only/);
  const setup = await read("spec/setup.md");
  assert.match(setup, /From 0\.26\.0\*\* [^\n]*so setup says nothing about it\. The agent sees it by reading the callout[^\n]*\*\*Where it holds only shortcuts, or can't be read/);
  assert.ok(setup.includes('seeding\'s report ends with one by-hand line, with Domains on or off: "On Home, add a shortcut to each of your Domains or Areas in the Quick access callout: type @ and pick its page."'));
  const templates = await read("notion/templates.md");
  assert.match(templates, /### Areas · "Default Area" \(default; 0\.19\.0 as designed, not yet pulled\)/);
  assert.match(templates, /### Projects · "Default Project" \(default; 0\.19\.0 as designed, not yet pulled\)/);
  for (const module of ["tasks", "planning", "reports", "documents", "domains"]) {
    assert.doesNotMatch(await read(`notion/modules/${module}.md`), /What needs me here\?|What's on my plate here\?|What am I working toward here\?|"What do we know\?"|Home's first tab/, `${module}.md`);
  }
});
