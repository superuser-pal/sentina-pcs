import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8").replaceAll("\r\n", "\n");
const reference = (name: string) => read(`brain/brain-setup/references/${name}`);
const MAIN = read("brain/brain-setup/SKILL.md");
const USE = read("brain/brain-query/references/use.md");
const spanish = (name: string) => reference("es.md").split(/^## (?=\S+\.md$)/m).find((part) => part.startsWith(`${name}\n`)) ?? "";

const NEW = ["project.md", "answer.md", "the-end.md", "notion-ai.md"];

const entries = (part: string) => [...part.matchAll(/^- "(.+?)" →(?: (.+)|\n\n```text\n([\s\S]*?)\n```)$/gm)].map(([, opening, line, block]) => ({ opening: opening!, text: line ?? block! }));
const blocks = (text: string) => [...text.matchAll(/^ *```text\n([\s\S]*?)\n *```$/gm)].map(([, block]) => block!);
const quoted = (text: string) => [...text.matchAll(/^ *> (.+)$/gm)].map(([, line]) => line!);

test("steps 5 and 6 and the end have their own guides, linked from the skill, and the old first-value guide is gone (setup.md §19.5 to §19.7)", () => {
  assert.equal(existsSync(join(root, "brain/brain-setup/references/first-value.md")), false);
  for (const name of NEW) assert.ok(MAIN.includes(`(references/${name})`), name);
  assert.match(MAIN, /^\| 5 \| `project` \|.*references\/project\.md/m);
  assert.match(MAIN, /^\| 6 \| `answer` \|.*references\/answer\.md/m);
  assert.match(MAIN, /Last, offer the text for Claude or ChatGPT, once: .*brain-connect-notion\/references\/apps\.md/);
  assert.match(MAIN.slice(MAIN.indexOf("## Asked outside the steps")), /Give me the text for ChatGPT.*brain-connect-notion\/references\/apps\.md/);
});

test("every new guide has its Spanish, with as many fixed screens as the English", () => {
  for (const name of NEW) {
    const part = entries(spanish(name));
    assert.ok(part.length > 0, name);
    assert.equal(blocks(spanish(name)).length, blocks(reference(name)).length, `${name}: its screens`);
    for (const line of quoted(reference(name))) assert.ok(part.some(({ opening }) => line.startsWith(opening)), `${name}: ${line}`);
  }
  const uses = USE.slice(USE.indexOf("## In Spanish"));
  for (const opening of ["Here is your draft", "The final plan for Harbor Lane was due", "Changed: the final plan"]) {
    assert.ok(uses.includes(`"${opening}"`), opening);
    assert.ok(USE.slice(0, USE.indexOf("## In Spanish")).includes(opening), opening);
  }
});

test("no text the user reads in the new guides has a Git word, an id or two brains, in either language (0188 §3)", () => {
  const said = NEW.flatMap((name) => [...blocks(reference(name)), ...quoted(reference(name)), ...entries(spanish(name)).map(({ text }) => text)]);
  assert.ok(said.length >= 30, String(said.length));
  for (const text of [...said, ...blocks(USE)]) {
    assert.doesNotMatch(text, /\bgit\b|\bcommit|\bpush|\brepo|\bbranch|\borigin\b|repositorio|pull request|\bnote id\b/i, text);
    assert.doesNotMatch(text, /(?:local|cloud) brain|cerebro (?:local|en la nube)|credit|crédito/i, text);
  }
});

test("a draft is never sent, and setup is finished before anything is offered, in the contract's order (§19.6, §19.7)", () => {
  assert.match(USE, /\*\*Never send anything,\*\* even with an app that could and even when they ask/);
  assert.match(USE, /don't put it in their mail or calendar, not even as a draft there/);
  const end = reference("the-end.md");
  const first = end.slice(end.indexOf("## 1. The end"), end.indexOf("## 2."));
  assert.ok(first.indexOf("step=finished result=done") < first.indexOf("```text"));
  const offers = [...end.slice(end.indexOf("## 2."), end.indexOf("## 3.")).matchAll(/^\d\. \*\*(.+?)[,:.]?\*\*/gm)].map(([, name]) => name);
  assert.deepEqual(offers, ["The setup report", "The schedule", "The Notion token", "The text for Claude or ChatGPT"]);
  assert.match(end, /\*\*The Notion token,\*\* only when a schedule was installed: .*After any other answer to the schedule, never mention it\./);
  assert.match(reference("report.md"), /`step=finished result=done report=sent` or `report=declined`/);
});

test("the claude command is named after the end only, before the yes to the schedule, as a second sign-in (0188 §13)", () => {
  for (const name of ["prerequisites.md", "map.md", "private-copy.md", "project.md", "answer.md"]) assert.doesNotMatch(reference(name), /claude\.ai\/install|Claude's own command/, name);
  const part = reference("the-end.md").split("### They only have the Claude app")[1]!;
  assert.ok(part.indexOf("**before the yes,**") < part.indexOf("**After the yes:**"));
  assert.match(part, /then you sign in to Claude once more/);
  assert.match(part, /saved to a file in a temporary folder and then run, never piped/);
  assert.doesNotMatch(part, /\| *(?:ba)?sh\b|\| *iex\b/);
  assert.match(part, /schedule install catch-up .*--dry-run/);
  assert.doesNotMatch(part, /\.local|\$env:Path|PATH=/, "the program finds claude, so no line sets a path");
});

test("the program says which folder a Mac protects, so the skill holds no list of its own (§19.2)", () => {
  const schedule = reference("the-end.md").split("## 3. The schedule")[1]!;
  assert.match(schedule, /`folder\.protected` isn't `null`/);
  assert.doesNotMatch(schedule, /Downloads|iCloud/);
});

test("Notion AI has one line at the end and one recommendation for each need, with a cost, a free way and no price written down (§19.12)", () => {
  const steps = [MAIN.slice(0, MAIN.indexOf("## Asked outside the steps")), reference("project.md"), reference("answer.md")];
  for (const text of steps) for (const line of [...blocks(text), ...quoted(text)]) assert.doesNotMatch(line, /Notion AI|Business/, line);
  assert.match(blocks(reference("the-end.md"))[0]!, /All of this works without paying for Notion AI: you can decide on that later\.$/);
  const guide = reference("notion-ai.md");
  const advice = quoted(guide);
  assert.deepEqual(advice.map((text) => /^I'd (wait|try it)/.exec(text)?.[1]), ["wait", "try it", "wait", "wait"]);
  for (const text of [...advice, ...entries(spanish("notion-ai.md")).map(({ text }) => text).filter((text) => text.startsWith("Yo "))]) {
    assert.match(text, /<cost>/, text);
    assert.match(text, /Business/, text);
    assert.match(text, /free way|paste what was said|forma gratuita|pega lo que se dijo/, text);
  }
  assert.doesNotMatch(`${guide}${spanish("notion-ai.md")}`, /[$€]\s?\d|\d+\s?(?:USD|EUR|dollars|dólares)/);
  assert.match(guide, /\*\*Three or fewer: wait\.\*\*/);
  assert.match(guide, /\*\*Four or more: try it\.\*\*/);
  const contract = read("spec/setup.md").split("### 19.12 ")[1]!;
  assert.match(contract, /\| up to three online meetings a week \| wait \|/);
  assert.match(contract, /\| four or more, in a normal week \| try it for one month \|/);
});
