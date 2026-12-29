import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { checkNotionSpace } from "../src/lib/notion-check.ts";
import { brain, fixtureCopy } from "./helpers.ts";

const root = join(import.meta.dirname, "..");
const read = async (path: string) => (await readFile(join(root, path), "utf8")).replaceAll("\r\n", "\n");
const PAGE = "5bace000-0000-4000-8000-000000000006";
const REFERENCE = "brain/brain-notion-change/references/new-space.md";

test("the line that proves the agent made a Space is written and found by its page and state, without its title (CC-733)", async (t) => {
  const root = await fixtureCopy(t);
  const log = async (state: string) => assert.equal((await brain(["log", "notion-space", "-", "--title", "Courses", `page=${PAGE}`, `state=${state}`, "--brain", root])).code, 0);
  const find = async () => (await brain(["log", "find", "notion-space", "--brain", root, "--json"])).json.data.lines as Array<{ at: string; pairs: Record<string, string> }>;
  assert.deepEqual(await find(), []);
  await log("started");
  await log("made");
  await log("undone");
  const lines = await find();
  assert.deepEqual(lines.map(({ pairs }) => pairs), [{ page: PAGE, state: "started" }, { page: PAGE, state: "made" }, { page: PAGE, state: "undone" }]);
  assert.ok(lines.every(({ at }) => !Number.isNaN(Date.parse(at))));
  assert.doesNotMatch(JSON.stringify(lines), /Courses/);
});

test("a menu with a section and pages of the user's is no drift, and a Space on request is no page of the check (0167 §1)", async () => {
  const config = { modules: { domains: false, orgs: true, documents: true, reports: true, tasks: false, planning: true, factories: false }, notion: { databases: {} } };
  const spaces = { title: "Spaces", properties: [{ name: "Name", type: "title" }, { name: "Section", type: "select", options: ["Work", "Brain", "My pages", "Studies"] }, { name: "Order", type: "number" }, { name: "Hidden", type: "checkbox" }] };
  const result = checkNotionSpace({ format: 1, databases: [spaces] } as never, config);
  assert.deepEqual(result.drift, []);
  assert.throws(() => checkNotionSpace({ format: 1, pages: [{ page: "courses", views: [] }] } as never, config), /no page courses/);
});

test("the proposal the skill shows is short, and holds the name, the section, the views, the step by hand and the undo", async () => {
  const proposal = (await read(REFERENCE)).split("\n").filter((line) => line.startsWith(">")).join("\n");
  assert.ok(proposal.split(/\s+/).length < 110, `${proposal.split(/\s+/).length} words`);
  for (const part of ["**Courses**", "My pages", "**Projects**", "**Tasks**", "**By hand:**", "**Undo:**", "Shall I make it?"]) assert.ok(proposal.includes(part), part);
});

test("the check of a space looks for the menu's database by its own place, and says nothing when there is none (CC-747)", async () => {
  const step = /^1\. \*\*Find the databases\*\*.+$/m.exec(await read("brain/brain-notion-change/SKILL.md"))![0];
  assert.match(step, /Spaces, by \[references\/menu\.md\]\(references\/menu\.md\), "Find it": in the snapshot when it's there, not a word when it isn't\./);
  assert.match(await read("brain/brain-notion-change/references/menu.md"), /^#+ Find it/m);
  const config = { modules: { domains: false, orgs: true, documents: true, reports: true, tasks: false, planning: true, factories: false }, notion: { databases: {} } };
  assert.deepEqual(checkNotionSpace({ format: 1, databases: [] } as never, config).drift, []);
  const broken = { title: "Spaces", properties: [{ name: "Name", type: "title" }, { name: "Section", type: "select", options: ["Work", "Brain", "My pages"] }, { name: "Order", type: "number" }] };
  assert.notDeepEqual(checkNotionSpace({ format: 1, databases: [broken] } as never, config).drift, [], "a menu that lost its properties is named");
});

test("the skill starts on the request in both languages and sends it to the steps, which start from the menu's", async () => {
  const skill = await read("brain/brain-notion-change/SKILL.md");
  const description = /^description: (.+)$/m.exec(skill)![1]!;
  for (const phrase of ["make me a Space for my courses", "hazme un espacio para mis cursos", "undo the Space Courses"]) assert.ok(description.includes(phrase), phrase);
  assert.ok(skill.includes("(references/new-space.md)"));
  const steps = await read(REFERENCE);
  assert.ok(steps.includes("(menu.md)") && steps.includes("**Nothing is written before the yes.**"));
  for (const flag of ["allow_deleting_content", "erase_content"]) assert.ok(!steps.includes(flag), `${flag} is only ever refused, in menu.md`);
});

test("a page is recorded as soon as it exists, and a finished or unfinished one can be undone (CC-733)", async () => {
  const steps = await read(REFERENCE);
  const order = ["state=started", "`notion-create-view` with", "state=made", "state=undone"].map((part) => steps.indexOf(part));
  assert.ok(order.every((at, i) => at > (order[i - 1] ?? 0)), order.join(", "));
  assert.ok(steps.includes("whose last line says `state=made` or `state=started`"));
  assert.ok(steps.includes("**Two with that name:** ask which one."));
  assert.doesNotMatch(steps, /You wrote on it/);
});

test("a page the user may have made is never recorded as the agent's, and undo names what was added since the report before anything goes (CC-747)", async () => {
  const steps = await read(REFERENCE);
  const unclear = /^\*\*A call gives no clear answer.+$/m.exec(steps)![0];
  assert.match(unclear, /ask: "Did you make this page yourself\?" Only a clear no makes it yours: then record it and go on\. Until then don't record it or write on it/);
  assert.doesNotMatch(steps, /which wasn't there in §1, is yours/);
  const undo = steps.slice(steps.indexOf("## 6. Undo"));
  assert.match(undo, /holds what your report named and nothing more, go on to 3\. Something was added since: name it, and ask\./);
  assert.ok(undo.indexOf("Something was added since") < undo.indexOf("`notion-delete-pages`"));
});
