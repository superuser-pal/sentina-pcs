import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { PHRASES, type Word } from "../src/text/words.ts";

const ROOT = join(import.meta.dirname, "..");
const read = async (path: string) => (await readFile(join(ROOT, path), "utf8")).replaceAll("\r\n", "\n");
const descriptionOf = (text: string) => /^description: (.+)$/m.exec(text)![1]!;
const bodyOf = (text: string) => text.split(/^---$/m).slice(2).join("---");
const loose = (phrase: string) => phrase.replace(/ (?:el|the) .+$/, "").replace(/[?¿]/g, "");

const THREE: ReadonlyArray<readonly [reference: string, follows: string[], phrase: Word, page: Word]> = [
  ["grilling", ["skills/productivity/grilling", "skills/productivity/grill-me"], { en: PHRASES.grill_me_on("the Atlas launch").en, es: PHRASES.grill_me_on("el lanzamiento de Atlas").es }, { en: "Test my plan", es: "Poner a prueba mi plan" }],
  ["questions", ["skills/productivity/to-questionnaire"], PHRASES.what_to_ask("Marta"), { en: "Questions for someone", es: "Preguntas para alguien" }],
  ["research", ["skills/engineering/research"], PHRASES.research_this, { en: "Research", es: "Investigar" }],
];
const WAIT_WHAT = [PHRASES.wait_what.en, PHRASES.wait_what.es, "explain that again", PHRASES.wait_what.also![0]!];
const EVERY_WAIT_WHAT = ["Wait, what?", "espera, ¿qué?", "I don't get it", "no entiendo", "explain that again", "explícamelo otra vez"];

test("brain-query's description holds the three English phrases, its body the Spanish ones, and no other skill claims them (skills-delivery §9.15)", async () => {
  const skills = await readdir(join(ROOT, "brain"));
  const descriptions = new Map(await Promise.all(skills.map(async (skill) => [skill, descriptionOf(await read(`brain/${skill}/SKILL.md`))] as const)));
  const body = bodyOf(await read("brain/brain-query/SKILL.md"));
  for (const [reference, , { en, es }] of THREE) {
    assert.deepEqual([...descriptions].filter(([, text]) => text.includes(`"${en}"`) || text.includes(`«${es}»`)).map(([name]) => name), ["brain-query"], en);
    const line = body.split("\n").find((one) => one.includes(`(references/${reference}.md)`));
    assert.ok(line?.includes(loose(es)), `${reference}: ${loose(es)}`);
  }
  for (const phrase of WAIT_WHAT) assert.deepEqual([...descriptions].filter(([, text]) => text.includes(phrase)).map(([name]) => name), [], phrase);
});

test("the rules block sends the three to brain-query, and answers \"wait, what?\" itself, as never a yes", async () => {
  const block = await read("templates/brain/AGENTS.md");
  const section = (title: string) => block.split(`## ${title}\n`)[1]!.split("\n## ")[0]!.split("\n");
  for (const said of ["grill me on…", "what do I need to ask…", PHRASES.research_this.en]) {
    const rows = section("Operations").filter((line) => line.includes(`"${said}"`));
    assert.equal(rows.length, 1, said);
    assert.ok(rows[0]!.includes("| `brain-query`"), rows[0]);
  }
  const lines = section("How to reply").filter((line) => /wait, what\?/i.test(line));
  assert.equal(lines.length, 1);
  for (const held of [...EVERY_WAIT_WHAT, "shorter", "same facts and choices", "Never a yes", "write nothing"]) assert.ok(lines[0]!.includes(held), held);
});

test("every brain skill's name starts with brain-, so no general skill has it, and the credits name where each text is", async () => {
  const notice = await read("skills-provenance/NOTICE.md");
  for (const skill of await readdir(join(ROOT, "brain"))) assert.ok(skill.startsWith("brain-"), skill);
  for (const [reference, follows] of THREE) {
    const line = notice.split("\n").find((one) => one.startsWith(`| \`brain/brain-query/references/${reference}.md\` |`));
    for (const path of follows) assert.ok(line?.includes(`\`${path}\``), `${reference}: ${path}`);
  }
  assert.match(notice, /^\| "Wait, what\?", .+\| `skills\/productivity\/wait-what` \|$/m);
});

test("the credits and licences are whole here, without the other repository (CC-789)", async () => {
  const notice = await read("skills-provenance/NOTICE.md");
  const licence = await read("skills-provenance/LICENSE");
  const upstream = JSON.parse(await read("skills-provenance/upstream.json"));
  assert.match(licence, /^MIT License\s+Copyright \(c\) \d{4} Matt Pocock$/m);
  assert.match(licence, /the paths NOTICE\.md lists as local.+the Sentina PCS contributors, under the same licence/);
  assert.ok(notice.includes(`](${upstream.repository})`));
  for (const said of ["under the MIT licence in [LICENSE](LICENSE)", "not affiliated with or endorsed by him", "Everything listed here is local", "`brain/`", "`.agents/skills/`", "`snapshot.config.json`", "skills-provenance/upstream.json", "skills-provenance/import.json", "The last paragraph of `skills-provenance/LICENSE`", "Copyright (c) 2025 Siqi Chen", "https://github.com/blader/humanizer"]) assert.ok(notice.includes(said), said);
  for (const file of ["LICENSE", "NOTICE.md"]) assert.equal(await read(`.agents/skills/${file}`), await read(`skills-provenance/${file}`), file);
});

test("the three read notes by brain-query's steps, and saving goes through a path that exists", async () => {
  const procedure = await read("brain/brain-query/SKILL.md");
  for (const [at, name] of ["Search", "Read", "If nothing fits", "Answer"].entries()) assert.match(procedure, new RegExp(`^${at + 1}\\. \\*\\*${name}`, "m"));
  const reference = (name: string) => read(`brain/brain-query/references/${name}.md`);
  for (const [name] of THREE) assert.match(await reference(name), /steps 1 to 4 of \[SKILL\.md\]\(\.\.\/SKILL\.md\)'s Procedure/, name);
  const places = await read("brain/brain-tasks/references/where-things-go.md");
  assert.match(places, /^## Saving a plan/m);
  assert.match(places, /A saved test of a plan \(brain-query's references\/grilling\.md\) has three parts: Settled, Open, and Reasoning, marked as reasoning\./);
  assert.match(await reference("grilling"), /in three parts: \*\*Settled\*\*, \*\*Open\*\*, and \*\*Reasoning\*\*, marked as yours/);
  for (const name of ["grilling", "questions"]) assert.ok((await reference(name)).includes('references/where-things-go.md, "Saving a plan"'), name);
  assert.match(await read("brain/brain-tasks/references/ramble.md"), /^\| An idea, a note/m);
  assert.match(await reference("research"), /"An idea, a note" row of brain-tasks' references\/ramble\.md says, with Brain Status \*\*New\*\*/);
});

test("the three are also pages in Skills in both languages, which only read (0195 §1)", async () => {
  for (const [language, path] of [["en", "notion/brain-assistant.md"], ["es", "notion/es/brain-assistant.md"]] as const) {
    const pages = new Map((await read(path)).split(/^### /m).slice(1).map((part) => [part.slice(0, part.indexOf("\n")), part]));
    for (const [, , , page] of THREE) {
      const text = pages.get(page[language]!);
      assert.ok(text, `${path}: ${page[language]}`);
      assert.match(text, language === "en" ? /^Read only\. Don't edit anything/m : /^Solo lectura\. No edites nada/m, page[language]);
    }
  }
});
