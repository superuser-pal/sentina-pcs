import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { comparePages, fingerprint, pagesToChange, parseSkills } from "../scripts/skills-pages-check.mjs";

const ROOT = join(import.meta.dirname, "..");
const SCRIPT = join(ROOT, "scripts", "skills-pages-check.mjs");

const MINUTES = "# Minutes\n\n```text\nWrite the minutes.\n\n- [ ] Send the slides [q1]\n```\n";
const ASSISTANT = `# Assistant

## Instructions

\`\`\`text
### Not a skill
\`\`\`

## Skills

### Today
**Description:** What's due today.

\`\`\`text
Goal: show today.
Source: the databases inside [@Brain Data] only.

1. Tasks.
   Show name and due.
\`\`\`

### Voice summary
**Description:** Summarize a voice note.

\`\`\`text
Goal: write the summary. See [@How it works].

## [s1] Voice note
### Highlights
\`\`\`

### Write minutes
**Description:** The minutes prompt.

**Text:** the text block of [minutes-format.md](minutes-format.md).

## Other

### Not a skill either
`;
const SKILLS = parseSkills(ASSISTANT, (file) => {
  assert.equal(file, "minutes-format.md");
  return MINUTES;
});
const TODAY = "Goal: show today.\nSource: the databases inside Brain Data only.\n\n1. Tasks.\n   Show name and due.";
const VOICE = "Goal: write the summary. See How it works.\n\n## [s1] Voice note\n### Highlights";
const PROMPT = "Write the minutes.\n\n- [ ] Send the slides [q1]";

const inDescription = () => [
  { name: "Today", description: TODAY, body: "" },
  { name: "Voice summary", description: VOICE, body: "" },
  { name: "Write minutes", description: "The minutes prompt.", body: PROMPT },
];
const inBody = () => [
  { name: "Today", description: "What's due today.", body: TODAY },
  { name: "Voice summary", description: "Summarize a voice note.", body: VOICE },
  { name: "Write minutes", description: "The minutes prompt.", body: PROMPT },
];
const statuses = (pages) => comparePages(SKILLS, pages).map(({ name, status }) => `${name}: ${status}`);
const of = (pages, name) => comparePages(SKILLS, pages).find((result) => result.name === name);

test("a heading inside a code fence, or outside Skills, is no skill", () => {
  assert.deepEqual(SKILLS.map((skill) => skill.name), ["Today", "Voice summary", "Write minutes"]);
  assert.match(SKILLS[1].text, /## \[s1\] Voice note\n### Highlights$/);
  assert.throws(() => parseSkills("# Assistant\n", () => ""), /no skill found/);
});

test("both layouts are the same, and each is named", () => {
  for (const [pages, layout] of [[inDescription(), "the text in Description"], [inBody(), "the text in the body"]]) {
    assert.deepEqual(statuses(pages), ["Today: same", "Voice summary: same", "Write minutes: same"]);
    assert.equal(of(pages, "Today").layout, layout);
    assert.equal(of(pages, "Write minutes").layout, "its own places, the text in the body");
  }
});

test("white space, a fence around a body and the mention's form don't count", () => {
  const pages = inBody();
  pages[0].body = "```text\r\nGoal: show  today.\r\n\r\n\r\nSource: the databases inside [@Brain Data] only.\r\n1. Tasks.\r\nShow name and due.  \r\n```\n";
  pages[1].body = VOICE.replace("How it works", "@How it works");
  assert.deepEqual(statuses(pages), ["Today: same", "Voice summary: same", "Write minutes: same"]);
  const other = inDescription();
  other[0].description = TODAY.replace("Brain Data", "Untitled");
  assert.equal(of(other, "Today").status, "differs", "a mention of another page differs");
});

test("a changed sentence differs, at its first line, in either layout", () => {
  const pages = inDescription();
  pages[0].description = TODAY.replace("1. Tasks.", "1. Tasks and meetings.");
  assert.deepEqual(of(pages, "Today"), {
    name: "Today", status: "differs", layout: "the text in Description", where: "Description", line: 4, product: "1. Tasks.", page: "1. Tasks and meetings.",
  });
  const body = inBody();
  body[1].body = VOICE.replace("\n### Highlights", "");
  assert.deepEqual(of(body, "Voice summary"), {
    name: "Voice summary", status: "differs", layout: "the text in the body", where: "the body", line: 4, product: "### Highlights", page: undefined,
  });
  body[0].description = "What's due.";
  assert.equal(of(body, "Today").where, "Description");
});

test("a page that keeps text in both places differs", () => {
  const pages = inDescription();
  pages[0].body = "Goal: an old text.";
  assert.deepEqual(of(pages, "Today"), {
    name: "Today", status: "differs", layout: "the text in Description", where: "the body", product: undefined, page: "Goal: an old text.",
  });
  pages[0].description = "Goal: an old text.";
  pages[0].body = TODAY;
  assert.equal(of(pages, "Today").where, "Description", "old text in Description is the skill the agent runs");
});

test("a missing page, a retired one and a second one of a name", () => {
  const pages = inDescription();
  pages.splice(1, 1);
  pages.push({ name: "Review queue", description: "Goal: review.", body: "" }, { name: "Today ", description: TODAY, body: "" }, { name: "", description: "", body: "" });
  assert.deepEqual(statuses(pages), [
    "Today: same", "Voice summary: missing", "Write minutes: same", "Review queue: extra", "Today: extra", "(no name): extra",
  ]);
  assert.equal(of(pages, "Review queue").why, "no skill of notion/brain-assistant.md");
  assert.equal(comparePages(SKILLS, pages).filter((result) => result.name === "Today")[1].why, "a second page of this name");
});

test("Write minutes is compared in its own places", () => {
  const pages = inDescription();
  pages[2].body = "";
  assert.equal(of(pages, "Write minutes").where, "the body", "an empty body is no prompt");
  pages[2] = { name: "Write minutes", description: PROMPT, body: "" };
  assert.equal(of(pages, "Write minutes").where, "Description", "the prompt in Description isn't its place");
  pages[2] = { name: "Write minutes", description: "The minutes prompt.", body: PROMPT.replace("slides", "deck") };
  assert.deepEqual([of(pages, "Write minutes").where, of(pages, "Write minutes").line], ["the body", 3]);
});

function check(t, content) {
  const folder = mkdtempSync(join(tmpdir(), "ub-skills-pages-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const path = join(folder, "pages.json");
  if (content !== undefined) writeFileSync(path, content);
  return spawnSync(process.execPath, [SCRIPT, path], { encoding: "utf8" });
}

function productPages(folder = "") {
  const read = (file) => readFileSync(join(ROOT, "notion", folder, file), "utf8");
  return parseSkills(read("brain-assistant.md"), read).map(({ name, line, text, inBody: body }) => ({
    name, description: body ? line : text.replaceAll("[@Brain Data]", "Brain Data").replaceAll("[@Datos del cerebro]", "@Datos del cerebro"), body: body ? text : "",
  }));
}

const SETS = [["", ["Today", "Prep", "Write minutes", "Test my plan", "Questions for someone", "Research"]], ["es", ["Hoy", "Preparar reunión", "Escribir notas", "Poner a prueba mi plan", "Preguntas para alguien", "Investigar"]]];
const tail = (result) => result.stdout.trimEnd().split("\n").at(-1);

test("run on the product's six skills, in each language: all the same, exit 0, however accents are written", (t) => {
  for (const [folder, names] of SETS) {
    const pages = productPages(folder);
    assert.deepEqual(pages.map((page) => page.name), names);
    assert.deepEqual(pages.filter((page) => page.body !== "").map((page) => page.name), [names[2]]);
    for (const form of ["NFC", "NFD"]) {
      const good = check(t, `﻿${JSON.stringify(pages).normalize(form)}`);
      assert.equal(good.status, 0, good.stdout + good.stderr);
      assert.equal(tail(good), "6 same · 0 earlier · 0 retired · 0 yours · 0 missing");
      assert.equal(good.stdout.startsWith("Compared with the Spanish skills, notion/es/brain-assistant.md\n"), folder === "es");
    }
  }
});

const EVERY_TEXT = JSON.parse(readFileSync(join(ROOT, "notion", "skill-texts.json"), "utf8"));
const FIXTURES = JSON.parse(readFileSync(join(ROOT, "tests", "fixtures", "skill-pages-of-earlier-versions.json"), "utf8"));

test("a page as an earlier version shipped it is the product's, in both languages, both layouts and either product name", (t) => {
  assert.ok(FIXTURES.length >= 8);
  for (const { version, name, line, text } of FIXTURES) {
    const [, inUse] = SETS.find(([folder]) => (folder === "es") === /[áéíóúñ]|^Hoy|^Redactar/.test(name + text.slice(0, 400)));
    const status = inUse.includes(name) ? "earlier" : "retired";
    for (const page of [
      { name, description: text, body: "" }, { name, description: line, body: text }, { name, description: text.replace("Ultimate Brain", "Sentina PCS"), body: "" },
      { name, description: `${text.replace(/\[@([^\]]+)\]/g, "$1").replaceAll("\n", "\r\n")}  \n`, body: "" },
    ]) {
      const beside = productPages(inUse[0] === "Hoy" ? "es" : "").filter((other) => other.name !== name);
      const result = check(t, JSON.stringify([page, ...beside]));
      assert.match(result.stdout, new RegExp(`^${status.padEnd(7)}  ${name}: the product's own text`, "m"), `${version} ${name}: ${result.stdout}`);
    }
  }
});

test("a page the user changed is named and left: one word, one line more, one line less, text in both places, a block that isn't text", (t) => {
  for (const { name, line, text } of FIXTURES) {
    const lines = text.split("\n");
    for (const page of [
      { name, description: text.replace(/\b(?:Show|show|Muestra|the|la|page)\b/, "MINE"), body: "" },
      { name, description: `${text}\nAnd one more line of mine.`, body: "" },
      { name, description: lines.slice(0, -1).join("\n"), body: "" },
      { name, description: text, body: "A note of mine." },
      { name, description: text, body: "[image]" },
      { name, description: line, body: `${text}\n[table]` },
      { name, description: "My own line.", body: text },
      { name, description: "", body: text },
      { name, description: "", body: "" },
    ]) {
      const result = check(t, JSON.stringify([page]));
      assert.match(result.stdout, new RegExp(`^yours {4}${name}\\b`, "m"), `${name}: ${JSON.stringify(page).slice(0, 200)}\n${result.stdout}`);
      assert.equal(result.status, 1);
    }
  }
});

test("a page of your own, a second page of a name and one in the other language are yours, whatever they say", (t) => {
  const today = FIXTURES.find(({ name }) => name === "Today");
  const page = { name: "Today", description: today.text, body: "" };
  const result = check(t, JSON.stringify([page, { ...page }, { name: "Packing list", description: today.text, body: "" }]));
  assert.equal(tail(result), "0 same · 0 earlier · 0 retired · 3 yours · 5 missing", result.stdout);
  const hoy = productPages("es")[0];
  assert.match(check(t, JSON.stringify([...productPages(), hoy])).stdout, /^yours {4}Hoy: no skill of notion\/brain-assistant\.md, or not the product's text: leave it$/m);
  assert.equal(pagesToChange(SKILLS, { constructor: { lines: [], texts: [] } }, [{ name: "toString", description: "", body: "" }], "x").at(-1).status, "yours");
});

test("capitals in a title don't count: the product's text is the product's, a changed one is yours, and an exact title goes first", () => {
  const everyText = { Today: { texts: [fingerprint("Goal: earlier.")], lines: [] }, "Voice summary": { texts: [fingerprint(VOICE)], lines: [] } };
  const skills = SKILLS.filter((skill) => skill.name === "Today");
  const statuses = (...pages) => pagesToChange(skills, everyText, pages.map(([name, description]) => ({ name, description, body: "" })), "the file").map(({ name, status }) => [name, status]);
  assert.deepEqual(statuses(["today", TODAY]), [["Today", "same"]]);
  assert.deepEqual(statuses(["TODAY", "Goal: earlier."]), [["Today", "earlier"]]);
  assert.deepEqual(statuses(["TODAY", "Goal: mine."]), [["Today", "yours"]]);
  assert.deepEqual(statuses(["Today", TODAY], ["Voice Summary", VOICE]), [["Today", "same"], ["Voice Summary", "retired"]]);
  assert.deepEqual(statuses(["Today", TODAY], ["Voice Summary", `${VOICE} Mine.`]), [["Today", "same"], ["Voice Summary", "yours"]]);
  assert.deepEqual(statuses(["today", "Goal: mine."], ["Today", "Goal: earlier."]), [["Today", "earlier"], ["today", "yours"]]);
  assert.deepEqual(statuses(["today", "Goal: earlier."], ["TODAY", "Goal: earlier."]), [["Today", "yours"], ["TODAY", "yours"]]);
});

test("skill-texts.json holds every text of today, so the next version knows them", () => {
  for (const [folder] of SETS) for (const { name, description, body } of productPages(folder)) {
    const known = EVERY_TEXT[name];
    const [line, text] = body === "" ? [parsed(folder, name).line, description] : [description, body];
    assert.ok(known.texts.includes(fingerprint(text)) && known.lines.includes(fingerprint(line)), `${name}: run node scripts/skill-texts.mjs`);
  }
});

function parsed(folder, name) {
  const read = (file) => readFileSync(join(ROOT, "notion", folder, file), "utf8");
  return parseSkills(read("brain-assistant.md"), read).find((skill) => skill.name === name);
}

test("the set is the one that holds most of the names, and English when none does", (t) => {
  const pages = productPages();
  const mixed = check(t, JSON.stringify([...pages.slice(1), productPages("es")[0]]));
  assert.match(mixed.stdout, /^missing {2}Today\n/);
  assert.equal(tail(mixed), "5 same · 0 earlier · 0 retired · 1 yours · 1 missing");
  assert.equal(tail(check(t, "[]")), "0 same · 0 earlier · 0 retired · 0 yours · 6 missing");
});

test("a file it can't read is refused with the usage line", (t) => {
  for (const content of [undefined, "not json", "{}", '[{"name":"Today","description":"Goal"}]', "[null]"]) {
    const result = check(t, content);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /^can't read .*pages\.json: [^\n]+\n\nUsage: node scripts\/skills-pages-check\.mjs <pages\.json>/);
  }
  const none = spawnSync(process.execPath, [SCRIPT], { encoding: "utf8" });
  assert.equal(none.status, 1);
  assert.match(none.stderr, /\nUsage: /);
});

test("it opens no socket: it imports node:crypto, node:fs and node:path only", () => {
  const code = readFileSync(SCRIPT, "utf8");
  assert.deepEqual([...code.matchAll(/^import .* from "([^"]+)";$/gm)].map((match) => match[1]), ["node:crypto", "node:fs", "node:path"]);
  assert.doesNotMatch(code, /\bimport\s*\(|\brequire\b|\bfetch\b|WebSocket|getBuiltinModule|\bprocess\.env\b/);
});
