import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

import { statusLineCommand } from "../src/commands/status-line.ts";

const root = resolve(import.meta.dirname, "..");
const read = (path) => readFileSync(resolve(root, path), "utf8").replaceAll("\r\n", "\n");
const FILE = "templates/brain/.agents/write-path.md";
const block = /<!-- ultimate-brain:rules:start\b[^>]*-->\n([\s\S]*?)<!-- ultimate-brain:rules:end -->/.exec(read("templates/brain/AGENTS.md"))[1];
const file = read(FILE);
const count = (text, part) => text.split(part).length - 1;

const CORRECTED = [
  { place: "the upgrade", before: "never your notes", now: ['then `brain upgrade` (never "My rules")'] },
  { place: "exit 2 or 4", before: "your command or input was wrong", now: ["2 or 4 means stop where the message or the skill says so, else fix your command or input and retry;"] },
  { place: "Notion's structure", before: "never edited directly in Notion", now: ["the product's own structure is changed in its repository, never directly in Notion; what the user adds is theirs"] },
  { place: "a new note", before: "the user reviews it in Notion", now: ["It lands as `draft`; the user's yes in the session reviews it, or they do in Notion."], inFile: true },
  { place: "the backup", before: "how many commits are not pushed", now: ['end the report with `Not backed up: <reason>. Say "fix my backup".`', "the report ends with `<n> changes not backed up yet (Back up after each run: remind me).`"], inFile: true },
  { place: "the product's files", before: "the commit hook refuses it", now: ["(the product's skills, written in its repository, installed only by `brain upgrade`)", "the commit hook refuses most such edits."], inFile: true },
  { place: "a smaller decision", before: "a dated line in the project", now: ["Anything smaller stays a line in its meeting; a fact it changes is a proposal."] },
  { place: "\"remember that I…\"", before: "| a memory |", now: ['| "remember that I…" | a memory ("My rules" for how the brain works), shown and asked first |'] },
  { place: "a scheduled run", before: "applies only decisions you already gave in a session", now: ["copies in your Notion status and dates, and applies only what you decided, in a session or by a plain tick on a weekly row set Ready, and the clean-up you left on.", "A tick with a note, or on a fact in a space not known to be yours alone, waits."] },
];

for (const { place, before, now, inFile = false } of CORRECTED) {
  test(`${place} reads as 0189 §2 says, in every copy that holds it`, () => {
    for (const [name, text] of [["the block", block], [FILE, file]]) {
      assert.equal(count(text, before), 0, `${name} still says "${before}"`);
      for (const words of now) assert.equal(count(text, words), name === "the block" || inFile ? 1 : 0, `${name}: ${words}`);
    }
  });
}

test("the block's two backup lines are the ones of spec/setup.md §15.1 and of the skill that says them (0086 §4)", () => {
  const lines = ['`Not backed up: <reason>. Say "fix my backup".`', "`<n> changes not backed up yet (Back up after each run: remind me).`"];
  for (const line of lines) for (const text of [block, file, read("spec/setup.md"), read("brain/brain-setup/references/backup.md")]) assert.ok(text.includes(line), line);
});

test("a reply ends with the next step and its place only when something is left, and a line required last stays last (0189 §3)", () => {
  const [, replies] = /^## How to reply\n([\s\S]*?)(?=^## )/m.exec(block);
  assert.ok(replies.includes('- Only when something is left for the user, end with the one next step and its place ("Next, in Notion: set Harbor kickoff to Ready"). A line a skill or the program requires last stays last.\n'), replies);
  assert.equal(count(block, "next action"), 0);
});

test("the first reply's line is asked of the program, in both agents, with the user there and not for a catch-up or a weekly review (0189 §4)", () => {
  const lines = block.split("\n").filter((line) => line.includes("status-line"));
  assert.deepEqual(lines, ["- In a session started here with the user, unless they ask for a catch-up or weekly review, run `brain status-line --session --brain .` before your first reply; open it with the line printed, if any."]);
  assert.equal(statusLineCommand.options.session, "boolean");
  assert.ok(read("spec/cli/status-line.md").includes(lines[0].slice(2)), "the contract holds the block's line");
});

test("what the first reply's line said isn't said again by a skill's own warnings, and the two requests that say it themselves never ask for the line (0189 §4)", () => {
  assert.match(read("spec/cli/status.md"), /Nor does it repeat what the session's first reply already said in the status line/);
  const files = readdirSync(resolve(root, "brain"), { recursive: true }).map((path) => `brain/${path.replaceAll("\\", "/")}`).filter((path) => path.endsWith(".md"));
  const says = files.filter((path) => path.endsWith("/SKILL.md") && /Interactive: say its `attention\.warnings`/.test(read(path)));
  assert.deepEqual(says.sort(), ["brain/brain-reflect/SKILL.md", "brain/ultimate-assistant/SKILL.md"]);
  for (const path of says) assert.match(read(path), /"The brain's warnings" says, but none that your first reply's status line already said/, path);
  assert.deepEqual(files.filter((path) => read(path).includes("status-line --session")), [], "only the block asks for the line, so a scheduled run, a catch-up and a weekly review don't");
});

test("no skill says to retry every exit 2 or 4: it stops where the message or the skill says so (0189 §2)", () => {
  const skills = readdirSync(resolve(root, "brain"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => ({ name: entry.name, text: read(`brain/${entry.name}/SKILL.md`) }));
  const told = skills.filter(({ text }) => /\b2 or 4\b/.test(text));
  assert.ok(told.length >= 8, told.map(({ name }) => name).join(", "));
  for (const { name, text } of told) assert.match(text, /\b2 or 4: stop where the message or this skill says so, else fix it\b/, name);
  for (const { name, text } of skills) assert.ok(!text.includes("command or input was wrong"), name);
});
