import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8").replaceAll("\r\n", "\n");
const SETUP = "brain/brain-setup";
const reference = (name: string) => read(`${SETUP}/references/${name}`);

const between = (text: string, start: string, end: string) => {
  const from = text.indexOf(start);
  const to = text.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `${start} … ${end}`);
  return text.slice(from, to);
};

const STEPS = {
  "SKILL.md": between(read(`${SETUP}/SKILL.md`), "# Set up my brain", "## Asked outside the steps"),
  "prerequisites.md": reference("prerequisites.md"),
  "map.md": reference("map.md"),
  "private-copy.md": reference("private-copy.md"),
  "notion.md": between(reference("notion.md"), "# Step 3: the map in Notion", "# When the user asks for it"),
};

const spanishFile = (name: string) => reference("es.md").split(/^## (?=\S+\.md$)/m).find((part) => part.startsWith(`${name}\n`)) ?? "";
const SPANISH_STEPS = {
  "SKILL.md": spanishFile("SKILL.md"),
  "prerequisites.md": spanishFile("prerequisites.md"),
  "map.md": spanishFile("map.md"),
  "private-copy.md": spanishFile("private-copy.md"),
  "notion.md": between(spanishFile("notion.md"), "### 1. Their own space", "### The minutes prompt"),
};

function saidToTheUser(text: string): string[] {
  const blocks = [...text.matchAll(/^ *```text\n([\s\S]*?)\n *```$/gm)].map(([, block]) => block!);
  const prose = text.replace(/^ *```[\s\S]*?^ *```$/gm, "").replace(/`[^`]*`/g, "");
  const quoted = [...prose.matchAll(/^ *> (.+)$/gm)].map(([, line]) => line!);
  const sentences = [...prose.matchAll(/(?<=[\s(*:])"([A-Z][^\n]*?[.?!])"(?=[\s.,;)|]|$)/gm)].map(([, sentence]) => sentence!);
  return [...blocks, ...quoted, ...sentences];
}

const spanishTexts = (part: string) => [
  ...[...part.matchAll(/^- ".+?" → (.+)$/gm)].map(([, text]) => text!),
  ...[...part.matchAll(/^```text\n([\s\S]*?)\n```$/gm)].map(([, block]) => block!),
];

const EVERY_TEXT = [
  ...Object.entries(STEPS).flatMap(([file, text]) => saidToTheUser(text).map((said) => [file, said] as const)),
  ...Object.entries(SPANISH_STEPS).flatMap(([file, part]) => spanishTexts(part).map((said) => [`es.md, ${file}`, said] as const)),
];

test("the texts of the first four steps are found in both languages, so the checks below read something", () => {
  for (const [file, text] of Object.entries(STEPS)) assert.ok(saidToTheUser(text).length >= 2, file);
  for (const [file, part] of Object.entries(SPANISH_STEPS)) assert.ok(spanishTexts(part).length >= 2, `es.md, ${file}`);
  assert.ok(EVERY_TEXT.some(([, said]) => said.startsWith("Hello! Your brain is empty")) && EVERY_TEXT.some(([, said]) => said.startsWith("¡Hola! Tu cerebro está vacío")));
});

test("no text of setup's steps asks about credits, Notion's AI or a paid plan (0163 §10, CC-611)", () => {
  for (const [file, said] of EVERY_TEXT) assert.doesNotMatch(said, /credit|crédito|Notion AI|Notion Brain Assistant|Business|Enterprise|transcri/i, `${file}: ${said}`);
});

test("no text of the skill says that credits have to be bought, or asks for them (CC-612's facts, CC-611)", () => {
  for (const name of ["SKILL.md", ...readdirSync(join(root, SETUP, "references")).map((file) => `references/${file}`)]) {
    const text = read(`${SETUP}/${name}`);
    assert.doesNotMatch(text, /with Notion credits|con créditos de Notion|[Ww]ithout (?:Notion )?credits|sin créditos|you have (?:Notion )?credits|tienes créditos|(?:buy|purchase) (?:Notion )?credits|compr\w+ créditos/, name);
    for (const line of text.split("\n").filter((each) => /\bcredits\b.*\b(?:buy|bought)\b/i.test(each))) assert.match(line, /none to buy/, `${name}: ${line}`);
  }
  assert.match(reference("notion.md"), /runs on the credits included in their seat each month: there are none to buy/);
});

test("the steps tell the user nothing in Git's words, and name one brain (0188 §3)", () => {
  for (const [file, said] of EVERY_TEXT) {
    assert.doesNotMatch(said, /\bgit\b|\bcommit|\bpush|\brepo|\bbranch|\bremote\b|\borigin\b|\brama\b|repositorio|pull request/i, `${file}: ${said}`);
    assert.doesNotMatch(said, /(?:local|cloud) brain|cerebro (?:local|en la nube)/i, `${file}: ${said}`);
  }
});

test("the words for where each thing is are the contract's, in both languages (spec/setup.md §19.9)", () => {
  const contract = [...between(read("spec/setup.md"), "### 19.9 ", "### 19.10 ").matchAll(/^\| ([a-z][^|]+) \| ([a-z][^|]+) \| /gm)].map(([, en, es]) => [en!, es!]);
  assert.equal(contract.length, 6);
  const skill = [...between(read(`${SETUP}/SKILL.md`), "## Where each thing is", "## The `setup` log line").matchAll(/^\| ([a-z][^|]+) \| /gm)].map(([, en]) => en!);
  assert.deepEqual(skill, contract.map(([en]) => en));
  assert.deepEqual([...reference("es.md").matchAll(/^\| ([a-z][^|]+) \| ([a-z][^|]+) \|$/gm)].map(([, en, es]) => [en!, es!]), contract);
});

test("the message on coming back is the contract's, in both languages, with the lengths it gives (spec/setup.md §19.8)", () => {
  const [, en, es] = /^\| (Welcome back\.[^|]+) \| (Hola de nuevo\.[^|]+) \|$/m.exec(read("spec/setup.md"))!;
  assert.ok(STEPS["SKILL.md"].includes(`\`\`\`text\n${en!.replaceAll("<br>", "\n")}\n\`\`\``));
  assert.ok(SPANISH_STEPS["SKILL.md"].includes(`\`\`\`text\n${es!.replaceAll("<br>", "\n")}\n\`\`\``));
  const lengths = [...STEPS["SKILL.md"].matchAll(/^- \*\*`([a-z-]+)`:\*\* "Next: .*about (\d+) minutes\. Shall we\?"$/gm)].map(([, step, minutes]) => [step!, Number(minutes)]);
  assert.deepEqual(lengths, [["map", 10], ["notion", 10], ["private-copy", 5], ["project", 15], ["answer", 10]]);
});

test("any first message goes on with setup, by the rules every session reads, and what the user came for goes first (spec/setup.md §19.8)", () => {
  const block = between(read("templates/brain/AGENTS.md"), "<!-- ultimate-brain:rules:start", "<!-- ultimate-brain:rules:end -->");
  assert.match(block, /\*\*While `brain status` says `setup\.finished` is false,\*\* any first message, "hello" too, continues with `brain-setup`, which does what they came for first\. Never in an unattended run or from a linked folder\./);
  const first = between(STEPS["SKILL.md"], "## The first message of a chat", "## The six steps");
  assert.ok(first.indexOf("**What they came for goes first.**") < first.indexOf("**Then go on from `setup.next`.**"));
});

test("the skill's texts and the rules block start the installer's program before they install one again (CC-607)", () => {
  for (const text of [read(`${SETUP}/SKILL.md`), read("brain/brain-connect-notion/SKILL.md"), read("templates/brain/AGENTS.md")]) {
    for (const launcher of ["~/Library/Application Support/ultimate-brain/bin/brain", "%LOCALAPPDATA%\\ultimate-brain\\bin\\brain.cmd"]) assert.ok(text.includes(launcher), launcher);
  }
});

test("a text setting has its form for Windows PowerShell 5.1 (CC-611)", () => {
  assert.ok(reference("settings.md").includes("`'\\\"es\\\"'`"));
  assert.ok(reference("map.md").includes('settings.md, "A setting from PowerShell"'));
});
