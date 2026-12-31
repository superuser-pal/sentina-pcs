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

test("whether an answer was used is asked once: the line that says so is written first, and no later chat asks (§19.6)", () => {
  const back = reference("answer.md").split("## 1. The question")[0]!;
  assert.match(back, /`reason=answer-not-used` and no `asked=yes`/);
  const line = "`step=answer result=failed reason=answer-not-used cited=pass asked=yes`";
  assert.ok(back.includes(line) && back.indexOf(line) < back.indexOf('"Did you get to use the answer about <project>?"'));
  assert.match(back, /\*\*With `asked=yes`,\*\* never ask that again, in any chat/);
  assert.match(read("spec/setup.md").split("### 19.6 ")[1]!.split("### 19.7 ")[0]!, /writes that line again with `asked=yes`/);
});

test("the first meeting's line comes once setup ended with an answer, by the line setup writes now or the one it wrote before (§10.1)", () => {
  const rule = read("brain/brain-catch-up/references/publish.md").split("## Step 4.6")[1]!.split("## Step 4.7")[0]!;
  const contract = read("spec/setup.md").split("### 10.1 ")[1]!.split("## 11. ")[0]!;
  for (const text of [rule, contract]) {
    assert.match(text, /the latest (?:line with )?`step=answer`(?: line)? has `result=done`/);
    assert.match(text, /`?first-value`?/);
    assert.match(text, /no line has `step=first-meeting`/);
  }
});

test("the brain's own offer of the schedule waits for setup's end, in the skill and the guide as in the program (0188 §13)", () => {
  assert.match(read("brain/brain-catch-up/references/schedule.md").split("## 1. ")[0]!, /It comes only once setup is finished/);
  assert.match(read("docs/setup.md"), /your brain offers the schedule once, if setup is finished\./);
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
  assert.doesNotMatch(part, /\$env:Path|PATH=/, "no line sets a path");
  const [before, trust] = part.split("With `FOLDER_TRUST`,") as [string, string];
  assert.doesNotMatch(before, /\.local/, "the program finds claude");
  assert.ok(trust.includes('cd "<brain folder>" && ~/.local/bin/claude; "<launcher>" schedule sign-in'), "a new terminal may not find claude by its name");
  assert.ok(trust.includes('cd "<brain folder>"; & "$env:USERPROFILE\\.local\\bin\\claude.exe"; & "<launcher>" schedule sign-in'));
});

test("the program says which folder a Mac protects, so the skill holds no list of its own (§19.2)", () => {
  const schedule = reference("the-end.md").split("## 3. The schedule")[1]!;
  assert.match(schedule, /`folder\.protected` isn't `null`/);
  assert.doesNotMatch(schedule, /Downloads|iCloud/);
});

test("Notion AI is raised in no step and not at the end; asked, the answer is that nothing here needs it, with no advice and no price written down (§19.12)", () => {
  const steps = [MAIN.slice(0, MAIN.indexOf("## Asked outside the steps")), reference("project.md"), reference("answer.md"), reference("the-end.md")];
  for (const text of steps) for (const line of [...blocks(text), ...quoted(text)]) assert.doesNotMatch(line, /Notion AI|Business/, line);
  const guide = reference("notion-ai.md");
  const answers = quoted(guide);
  const spanishAnswers = entries(spanish("notion-ai.md")).map(({ text }) => text).filter((text) => text.includes("notion.com/pricing"));
  assert.deepEqual([answers.length, spanishAnswers.length], [1, 1]);
  for (const text of [...answers, ...spanishAnswers]) {
    assert.match(text, /Sentina PCS doesn't use Notion AI, and everything works on the free plan|Sentina PCS no usa Notion AI, y todo funciona con el plan gratuito/, text);
    assert.match(text, /your choice|Tú decides/, text);
    assert.doesNotMatch(text, /I'd (?:wait|try)|Yo (?:esperaría|lo probaría)/, text);
  }
  assert.doesNotMatch(`${guide}${spanish("notion-ai.md")}`, /[$€]\s?\d|\d+\s?(?:USD|EUR|dollars|dólares)/);
  assert.match(guide, /\*\*Never raise paying for it yourself,\*\*/);
  assert.match(read("spec/setup.md").split("### 19.12 ")[1]!, /\*\*The agent never raises paying for it,\*\*/);
});
