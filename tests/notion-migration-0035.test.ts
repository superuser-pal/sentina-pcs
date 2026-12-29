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
  const order = ["## Part A · ", "### A1 · ", "## Part B · ", "### B1 · ", "### B2 · ", "## Part C · ", "### C1 · ", "### C2 · ", "### C3 · ", "### C4 · ", "### C5 · ", "### C6 · ", "## Part D · ", "### D1 · ", "### D2 · ", "### D3 · ", "### D4 · ", "### D5 · ", "### D6 · ", "### D7 · ", "## The last steps", "### L1 · ", "## What this migration doesn't do", "## Verify"].map((heading) => migration.indexOf(heading));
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
  assert.equal(steps.length, 17);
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
  const part = between(migration, "## Part C · ", "## Part D · ");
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

const partD = async () => between(await read(MIGRATION), "## Part D · ", "## The last steps");
const pairsIn = (step: string) => [...step.matchAll(/^ *- \*\*Before:\*\* (.+)\n *- \*\*After:\*\* (.+)$/gm)].map(([, before, after]) => ({ before: before!, after: after! }));
const unstyled = (text: string) => text.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replaceAll("**", "");
const blockAfter = (text: string, heading: string) => between(text.slice(text.indexOf(heading)), "```text\n", "\n```").slice("```text\n".length);

test("part D lists every change before it writes, one yes covers its writes, a no writes nothing, and a second run has nothing to write", async () => {
  const part = await partD();
  const list = between(part, "### D1 · ", "### D2 · ");
  assert.match(list, /\*\*Already done\?\*\* Nothing in D2 to D4 still says its Before, \*\*and\*\* each guide page is done by D5's own "Already done\?", or stays whole by its point 3\. Then say so, name a page that stays whole, write nothing, and go to D6\./);
  assert.match(list, /reads the places of D2 to D5 and writes nothing yet/);
  assert.match(list, /\*\*What changes:\*\* each place, with the text before and the text after/);
  assert.match(list, /\*\*What stays because you changed it:\*\* each title or text that is yours, by its name/);
  assert.match(list, /"Shall I write these changes\?" \*\*That one yes covers D2 to D5,\*\*/);
  assert.match(list, /\*\*A no:\*\* nothing is written or recorded, your space keeps the old name, and the last steps set the version to 0035 all the same/);
  for (const step of ["D2", "D3", "D4", "D5"]) assert.match(part, new RegExp(`### ${step} · [^\\n]+\\(agent\\)[\\s\\S]+?\\*\\*Already done\\?\\*\\*[^\\n]+Then change nothing\\.`), step);
});

test("part D changes no id, database, property, option or view, and leaves what the user renamed or wrote", async () => {
  const part = await partD();
  assert.match(part, /The brain finds your space by the ids of its pages and databases, and this part changes none\. Links, buttons, databases, properties, options, views, `Template version:` and the names of the skills stay\./);
  assert.match(part, /\*\*It says something else:\*\* you, or an older version, wrote it\. The agent shows it to you beside the new text, and leaves it as it is/);
  assert.match(part, /The old name anywhere else, such as in a note, a task or a page of yours, is yours\./);
  assert.match(between(part, "### D2 · ", "### D3 · "), /\*\*Any other title is yours\*\*/);
});

test("each text of part D is the one the product writes now, and only the name or a settled word of the Spanish differs", async () => {
  const part = await partD();
  const [design, spanishSpace, english, spanish, minutes] = (await Promise.all(["docs/notion-space-design.md", "notion/es/template.md", "notion/brain-assistant.md", "notion/es/brain-assistant.md", "notion/es/minutes-format.md"].map(read))).map(unstyled);
  assert.deepEqual(pairsIn(between(part, "### D2 · ", "### D3 · ")), [{ before: "Ultimate Brain", after: "Sentina PCS" }, { before: "Segundo Cerebro", after: "Sentina PCS" }]);
  const texts = pairsIn(between(part, "### D3 · ", "### D4 · "));
  const skills = pairsIn(between(part, "### D4 · ", "### D5 · "));
  assert.deepEqual([texts.length, skills.length], [12, 10]);
  for (const [found, places] of [[texts, `${design}\n${spanishSpace}`], [skills, `${english}\n${spanish}\n${minutes}`]] as const) {
    for (const { before, after } of found) {
      assert.ok(places.includes(after), after);
      assert.ok(!places.includes(before), before);
      assert.doesNotMatch(after, /Ultimate Brain|Segundo Cerebro|habilidad/);
      if (before.includes("Ultimate Brain")) assert.equal(before.replace("Ultimate Brain", "Sentina PCS").replace(" (en inglés)", ""), after);
    }
  }
});

test("each Before of D3 and D4 is a text a space of 0.24.0 has, word for word (CC-747)", async () => {
  const part = await partD();
  const released = unstyled(await read("tests/fixtures/notion-0.24.0.md"));
  const befores = pairsIn(between(part, "### D3 · ", "### D5 · ")).map(({ before }) => before);
  assert.equal(befores.length, 22);
  for (const before of befores) assert.ok(released.includes(before), before);
});

test("D5 never loses what a person added to a guide page, with words or without: the page stays whole, and the agent says why (CC-747)", async () => {
  const step = between(await partD(), "### D5 · ", "### D6 · ");
  const [yours, replaced, whole] = [...step.matchAll(/^\d\. (.+)$/gm)].map(([, text]) => text!) as [string, string, string];
  assert.match(yours, /^\*\*Is anything on the page yours\?\*\* The agent reads the page's blocks, not only its words\./);
  assert.match(yours, /A line of the page that is in none of them, compared by its words, is yours/);
  assert.match(yours, /\*\*So is a link\*\* to an address that none of those versions has, but for the link between the two guides, and one Notion made of the words it is on/);
  assert.match(replaced, /a colour, bold or other format you gave to the guide's own words goes with it/);
  assert.match(replaced, /^\*\*Nothing is:\*\* the page takes the installed guide's text\./);
  assert.match(whole, /^\*\*Something is, or your brain has no such history:\*\* the page stays whole, and nothing on it is written\./);
  assert.match(whole, /names each of those blocks and links with the heading it is under/);
  assert.match(whole, /It never carries them over to a new text\./);
  assert.match(between(await partD(), "### D1 · ", "### D2 · "), /each guide page that stays whole, with what keeps it so \(D5\)/);
});

test("D5 replaces a guide page that holds only the guide's own tables, dividers and empty lines, and leaves whole one with an image, a file or an embed (CC-747)", async () => {
  const [yours] = [...between(await partD(), "### D5 · ", "### D6 · ").matchAll(/^1\. (.+)$/gm)].map(([, text]) => text!) as [string];
  const theirs = /\*\*So is every one of these, words or not:\*\* (.+?)\. The guides have none of them\./.exec(yours)![1]!;
  const never = /\*\*Never yours by themselves:\*\* (.+?)\. The guides are full of them\./.exec(yours)![1]!;
  const kinds = { table: /^\|/m, divider: /^---$/m, "empty line": /^$/m, image: /!\[|<img/, file: /<file/, video: /<video/, embed: /<(?:embed|iframe)/, bookmark: /^https?:\/\/\S+$/m };
  const staysWhole = (page: string) => Object.entries(kinds).filter(([, mark]) => mark.test(page)).some(([kind]) => {
    assert.notEqual(theirs.includes(kind), never.includes(kind), `${kind} is on exactly one of the two lists`);
    return theirs.includes(kind);
  });
  const guides = await Promise.all(["guide.md", "everyday-guide.md", "es/guide.md", "es/everyday-guide.md"].map((name) => read(`brain/brain-howto/references/${name}`)));
  for (const guide of guides) {
    assert.ok(kinds.table.test(guide) && kinds["empty line"].test(guide));
    assert.equal(staysWhole(guide), false, guide.slice(0, 40));
    for (const added of ["![](https://example.com/a.png)", "<file src=\"a.pdf\"></file>", "<embed src=\"https://example.com\"></embed>"]) assert.equal(staysWhole(`${guide}\n${added}\n`), true, added);
  }
  assert.ok(guides.some((guide) => kinds.divider.test(guide)));
});

test("the Instructions to paste are the product's: the lines of D6 are theirs, the one on the language of the answer included", async () => {
  const step = between(await partD(), "### D6 · ", "### D7 · ");
  const [english, spanish] = await Promise.all(["notion/brain-assistant.md", "notion/es/brain-assistant.md"].map(read));
  const instructions = { en: blockAfter(english!, "\n## Instructions"), es: blockAfter(spanish!, "\n## Instrucciones") };
  const pairs = pairsIn(step);
  assert.equal(pairs.length, 3);
  assert.deepEqual([instructions.en.split("\n")[0], instructions.es.split("\n")[0]], [pairs[0]!.after, pairs[2]!.after]);
  assert.ok(instructions.en.includes(pairs[1]!.after) && !instructions.en.includes(pairs[1]!.before));
  const language = step.match(/^ +- \*\*After:\*\* (- Answer in the language I write in\. .+)$/m)?.[1];
  assert.ok(language !== undefined && instructions.en.includes(`\nRules:\n${language}\n`), language);
  for (const text of Object.values(instructions)) assert.doesNotMatch(text, /Ultimate Brain|habilidad/);
  assert.equal([...instructions.es.matchAll(/\bskills?\b/g)].length, 6, "the six places D6 counts");
});

test("D7's three messages are the ones the Spanish buttons send", async () => {
  const part = await partD();
  const spanish = await read("notion/es/brain-assistant.md");
  const messages = [...part.slice(part.indexOf("### D7 · ")).matchAll(/```text\n +(.+)\n +```/g)].map(([, message]) => message!);
  assert.deepEqual(messages.map((message) => message.match(/^Ejecuta tu skill (.+?) en est/)?.[1]), ["Refinar captura", "Redactar", "Actualizar reporte"]);
  for (const message of messages) assert.ok(spanish.includes(message), message);
});
