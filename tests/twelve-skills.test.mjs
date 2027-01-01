import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { measure } from "../scripts/word-budget.mjs";
import { SURFACE_SKILLS } from "../src/lib/surface.ts";

const ROOT = join(import.meta.dirname, "..");
const read = (path) => readFileSync(join(ROOT, path), "utf8").replaceAll("\r\n", "\n");
const words = (text) => text.split(/\s+/).filter(Boolean).length;
const BEFORE = JSON.parse(read("tests/fixtures/skills-0.25.0.json"));
const SKILLS = readdirSync(join(ROOT, "brain")).sort();
const skill = (name) => read(`brain/${name}/SKILL.md`);
const description = (name) => /^description: (.+)$/m.exec(skill(name))[1];
const body = (name) => skill(name).split(/^---$/m).slice(2).join("---");
const same = (text) => text.toLowerCase().replaceAll("’", "'");
const claims = (phrase) => SKILLS.filter((name) => same(description(name)).includes(same(phrase)));

const NOW_IN = {
  "ultimate-assistant": "brain-tasks", "brain-workflow": "brain-tasks", "brain-workflow-adopt": "brain-tasks",
  "brain-notion-change": "brain-connect-notion",
  "brain-grilling": "brain-query", "brain-to-questionnaire": "brain-query", "brain-research": "brain-query",
  "brain-wait-what": null,
};
const SPANISH_IN_THE_BODY = ["ponme a prueba con", "pon a prueba mi plan", "cuestiona esta decisión", "pensemos esto a fondo", "investiga esto", "búscalo en internet", "¿qué tengo que preguntarle a Marta?", "preguntas para la imprenta", "haz un cuestionario para…"];
const SAID_INSIDE_A_SESSION = ["more", "go", "undo", "propose 5", "report only"];
const RETIRED_IN_0_26_0 = ["show my captures", "switch on Claude Desktop"];
const ANOTHER_SKILLS = ["what did Marta say about…", "Talk to me more simply", "what does … mean"];

test("the 12 skills are the folders of brain/, the surface's list, and no others; a linked folder gets two of them", () => {
  assert.equal(SKILLS.length, 12);
  assert.deepEqual([...SURFACE_SKILLS].sort(), SKILLS);
  const config = JSON.parse(read("snapshot.config.json"));
  assert.deepEqual(config.linked_repo, ["brain-query", "brain-tasks"]);
});

test("each phrase of 0.25.0's 19 descriptions is in exactly one description, its skill's or what replaced it (skills-delivery §9.15)", () => {
  assert.equal(Object.keys(BEFORE.phrases).length, 19);
  const wrong = [];
  let checked = 0;
  for (const [old, phrases] of Object.entries(BEFORE.phrases)) {
    const now = old in NOW_IN ? NOW_IN[old] : old;
    for (const phrase of phrases) {
      if (RETIRED_IN_0_26_0.includes(phrase)) {
        assert.deepEqual(claims(phrase), [], phrase);
        continue;
      }
      if (SAID_INSIDE_A_SESSION.includes(phrase) || ANOTHER_SKILLS.includes(phrase) || SPANISH_IN_THE_BODY.some((one) => phrase.startsWith(one))) continue;
      checked++;
      const found = claims(phrase);
      if (found.join() !== (now ?? "")) wrong.push(`${old}: ${phrase}: ${found.join(", ") || "none"}`);
    }
  }
  assert.ok(checked > 180, String(checked));
  assert.deepEqual(wrong, []);
});

test("the Spanish phrases that don't fit a description are in brain-query's text, and an answer inside a session in its skill's", () => {
  const text = body("brain-query");
  for (const phrase of SPANISH_IN_THE_BODY) assert.ok(text.includes(phrase), phrase);
  const review = read("brain/brain-tasks/references/review.md");
  for (const said of ["propose N", "report only"]) assert.ok(review.includes(said), said);
});

test("the phrases that 0.26.0 added are in one description each", () => {
  for (const [name, phrases] of Object.entries({
    "brain-tasks": ["connect this folder", "conecta esta carpeta", "what has no place?", "¿qué no tiene lugar?", "what's ready for me to review?", "that's good, mark it done", "approve this process", "I no longer approve"],
    "brain-connect-notion": ["take my brain back to 0.25.0", "lleva mi cerebro de vuelta a la 0.25.0"],
    "brain-sync": ["take in my changes without asking", "toma mis cambios sin preguntar", "ask me before you take in my changes", "pregúntame antes de tomar mis cambios", "undo 3", "deshaz 3"],
    "brain-setup": ["make my private copy", "haz mi copia privada"],
  })) for (const phrase of phrases) assert.deepEqual(claims(phrase), [name], phrase);
  assert.match(description("brain-tasks"), /To review, never Done/);
  assert.doesNotMatch(description("brain-tasks"), /on a Project or Area/);
});

test("what an agent reads for one request is no longer than in 0.25.0", () => {
  const block = measure().block;
  assert.ok(block <= BEFORE.block_words, `rules block: ${block}, ${BEFORE.block_words} before`);
  const total = (...olds) => olds.reduce((sum, old) => sum + BEFORE.skill_words[old], 0);
  const reads = (name, ...references) => words(skill(name)) + references.reduce((sum, one) => sum + words(read(`brain/${name}/references/${one}.md`)), 0);
  const ADDED_PHRASES = 15;
  const PLACE_FIRST = 385;
  for (const [request, now, before, added = ADDED_PHRASES] of [
    ["review my projects", reads("brain-tasks", "review"), total("ultimate-assistant")],
    ["connect this folder", reads("brain-tasks", "folder-work"), total("brain-workflow")],
    ["adopt this project", reads("brain-tasks", "adopt", "folder-work"), total("brain-workflow-adopt", "brain-workflow")],
    ["turn on documents", reads("brain-connect-notion", "connect"), total("brain-connect-notion")],
    ["apply the Notion migrations", reads("brain-connect-notion", "migrate"), total("brain-notion-change")],
    ["what did we decide", reads("brain-query"), total("brain-query")],
    ["where do we stand with Harbor", reads("brain-query", "place"), total("brain-query"), PLACE_FIRST],
    ["grill me", reads("brain-query", "grilling"), total("brain-grilling", "brain-query")],
    ["research this", reads("brain-query", "research"), total("brain-research", "brain-query")],
    ["questions for the printer", reads("brain-query", "questions"), total("brain-to-questionnaire", "brain-query")],
  ]) assert.ok(now <= before + added, `${request}: ${now} words, ${before} in 0.25.0`);
});

test("the two known gaps are closed in the skills: the form for a Word file, and the two lines after \"forget\" (#901, items 74 and 140)", () => {
  const sources = read("brain/brain-ingest/references/sources.md");
  assert.ok(sources.includes("brain inputs text '/Users/ana/Documents/Launch plan.docx' --output"));
  assert.ok(sources.includes("brain inputs fetch <input id> --output"));
  const forget = read("brain/brain-apply/references/forget.md");
  for (const line of ["can still repeat its text", "todavía puede repetir su texto", "archivado cuando quitas la nota"]) assert.ok(forget.includes(line), line);
  assert.match(forget, /file.*stays/);
});

test("in a linked folder, a task of its work is added and marked done there, and the page's own rule for it is followed", () => {
  const [brainFolder, elsewhere] = skill("brain-tasks").split("| In any other folder, or about one | Read |");
  const row = elsewhere.split("\n").find((line) => line.includes("(references/folder-work.md)"));
  for (const said of ["add a task", "mark it done"]) assert.ok(row.includes(`"${said}"`), said);
  assert.match(elsewhere, /\| "remind me to…", .+folder-places\.md/);
  assert.doesNotMatch(elsewhere, /first table/);
  assert.match(brainFolder, /mark it done/);
});

const placeholdersIn = (path) => [...read(path).matchAll(/`((?:brain|git|markitdown|gh) [^`]+)`/g)].map(([, command]) => command);
const MADE_BY_THE_AGENT = /<(?:new |that |the file you made|folder>|another new)/;
const THEIR_OWN = /^git config|^brain secrets allow|^brain log weekly|^brain source cleanup-propose|^gh issue create|^brain config set|^brain workflow item claim|^brain inputs key "<file>"/;

test("no command of a skill puts someone else's words or a file's name between double quotes, where a shell would run part of them", () => {
  const files = readdirSync(join(ROOT, "brain"), { recursive: true }).filter((path) => path.endsWith(".md"));
  const wrong = files.flatMap((path) => placeholdersIn(join("brain", path)).filter((command) => !THEIR_OWN.test(command) && [...command.matchAll(/"[^"]*<[^"]*"/g)].some(([quoted]) => !MADE_BY_THE_AGENT.test(quoted))).map((command) => `${path}: ${command}`));
  assert.deepEqual(wrong, []);
  assert.ok(files.every((path) => placeholdersIn(join("brain", path)).every((command) => !/^git .*show .*repo_path/.test(command))));
});

const SAFE = (text) => text.replace(/[^\p{L}\p{N} .,:?-]/gu, " ");

test("the rule for words in a command is in the block, in a linked folder's two skills and in ledger.md, and what it lets through has no sign a shell reads", () => {
  for (const path of ["templates/brain/AGENTS.md", "brain/brain-query/SKILL.md", "brain/brain-tasks/references/folder-work.md"]) assert.match(read(path), /in single quotes, (?:with )?only letters, digits, spaces and `\.,:\?-`|single quotes, only letters, digits, spaces and `\.,:\?-`/, path);
  const ledger = read("brain/brain-ingest/references/ledger.md");
  assert.match(ledger, /with only their letters, digits, spaces and `\.` `,` `:` `\?` `-`/);
  for (const sign of ["'", "\"", "`", "$", "\\", "&", "%", "^", "|", "<", ">", ";", "!", "‘", "’", "“", "\n"]) assert.ok(!SAFE(`a${sign}b`).includes(sign), JSON.stringify(sign));
});

test("only the user deletes a tab or a view in a migration", () => {
  const line = read("brain/brain-connect-notion/references/migrate.md").split("\n").find((one) => one.includes("brain notion check --input <file> --remove"));
  assert.match(line, /only the user deletes it, in Notion, never you/);
  assert.match(line, /wait until they say it's done/);
});

test("a step by hand that the user leaves as it is closes as done, with an undo that says there is nothing to undo", () => {
  const input = JSON.parse(/`(\{ "step": \{ "n": 4, .+?\} \} \})`/.exec(read("brain/brain-connect-notion/references/migration-record.md"))[1]);
  assert.equal(input.step.state, "done");
  assert.match(input.step.undo.how, /^Nothing to undo/);
});

test("a place the user names has its steps in brain-query's place.md, which its SKILL.md names before any search (0198 §1, §2 and §5)", () => {
  const main = body("brain-query");
  assert.ok(main.indexOf("references/place.md") < main.indexOf("1. **Search.**"));
  const place = read("brain/brain-query/references/place.md");
  for (const said of ["brain query --place '<their words for the place>' --json", "stays one line", "once per place", "after the conversation was compacted", "**`matches`:** ask which", "Never make a place", "`place.line`", "when a project is finished", "In a scheduled run, say no line", "never evidence", "in this session too"]) assert.ok(place.includes(said), said);
  for (const said of ["`unresolved` lists two or more projects", "`waiting` on a note you use", "Notion last read on 21 December: catch up?"]) assert.ok(main.includes(said), said);
});

test("a title or a rule with an apostrophe can't break the commit message or the command that holds it (#951, items 62 and 63)", () => {
  const memory = read("brain/brain-query/references/memory.md");
  assert.match(memory, /'memory: <title>'.*each other sign, an apostrophe too, becomes a space/);
  assert.match(memory, /'rules: <the first words of the rule>' -- AGENTS\.md`, those words written as §3\.3 says/);
  assert.match(read("brain/brain-connect-notion/references/databases.md"), /--title '<title>'`, quoted as "A path in a command"/);
});
