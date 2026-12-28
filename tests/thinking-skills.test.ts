import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { PHRASES, type Word } from "../src/text/words.ts";

const ROOT = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(ROOT, path), "utf8");
const descriptionOf = (text: string) => /^description: (.+)$/m.exec(text)![1]!;

const FOUR: ReadonlyArray<readonly [skill: string, follows: string[], phrases: Word[]]> = [
  ["brain-grilling", ["skills/productivity/grilling", "skills/productivity/grill-me"], [{ en: PHRASES.grill_me_on("the Atlas launch").en, es: PHRASES.grill_me_on("el lanzamiento de Atlas").es }]],
  ["brain-to-questionnaire", ["skills/productivity/to-questionnaire"], [PHRASES.what_to_ask("Marta")]],
  ["brain-research", ["skills/engineering/research"], [PHRASES.research_this]],
  ["brain-wait-what", ["skills/productivity/wait-what"], [PHRASES.wait_what, { en: "explain that again", es: PHRASES.wait_what.also![0]! }]],
];

test("each of the four skills is started by its phrase in both languages, and no other skill claims it (CC-735)", async () => {
  const skills = await readdir(join(ROOT, "brain"));
  const descriptions = new Map(await Promise.all(skills.map(async (skill) => [skill, descriptionOf(await read(`brain/${skill}/SKILL.md`))] as const)));
  for (const [skill, , phrases] of FOUR) for (const { en, es } of phrases) {
    const claimed = [...descriptions].filter(([, text]) => text.includes(`"${en}"`) || text.includes(`«${es}»`)).map(([name]) => name);
    assert.deepEqual(claimed, [skill], en);
    assert.ok(descriptions.get(skill)!.includes(`"${en}"`) && descriptions.get(skill)!.includes(`«${es}»`), `${skill}: ${es}`);
  }
});

test("the rules block's Operations table names each of the four once, by the phrase that starts it", async () => {
  const table = (await read("templates/brain/AGENTS.md")).split("## Operations")[1]!.split("\n## ")[0]!.split("\n");
  for (const [skill, phrase] of [["brain-grilling", "grill me on…"], ["brain-to-questionnaire", "what do I need to ask…"], ["brain-research", PHRASES.research_this.en], ["brain-wait-what", PHRASES.wait_what.en]] as const) {
    const rows = table.filter((line) => line.includes(`\`${skill}\``));
    assert.equal(rows.length, 1, skill);
    assert.ok(rows[0]!.includes(`("${phrase}")`), `${skill}: ${rows[0]}`);
  }
});

test("each of the four sends a request that is another skill's to that skill", async () => {
  for (const [skill, others] of [["brain-grilling", ["brain-query"]], ["brain-to-questionnaire", ["brain-query"]], ["brain-research", ["brain-query", "brain-ingest"]], ["brain-wait-what", ["brain-setup", "brain-howto"]]] as const) {
    const description = descriptionOf(await read(`brain/${skill}/SKILL.md`));
    for (const other of others) assert.ok(description.includes(`${other}'s`) || description.includes(`(${other})`), `${skill}: ${other}`);
  }
});

test("every brain skill's name starts with brain-, so no general skill has it, and the four carry their credit", async () => {
  const notice = await read("skills-provenance/NOTICE.md");
  for (const skill of await readdir(join(ROOT, "brain"))) assert.ok(skill.startsWith("brain-") || skill === "ultimate-assistant", skill);
  for (const [skill, follows] of FOUR) {
    const line = notice.split("\n").find((one) => one.startsWith(`| \`brain/${skill}/\` |`));
    for (const path of follows) assert.ok(line?.includes(`\`${path}\``), `${skill}: ${path}`);
  }
});

test("the three that read notes do it by brain-query's steps, and saving goes through a path that exists", async () => {
  const steps = /steps 1 to 4 of \[brain-query\]\(\.\.\/brain-query\/SKILL\.md\)'s Procedure/;
  const procedure = await read("brain/brain-query/SKILL.md");
  for (const [at, name] of ["Search", "Read", "If nothing fits", "Answer"].entries()) assert.match(procedure, new RegExp(`^${at + 1}\\. \\*\\*${name}`, "m"));
  for (const skill of ["brain-grilling", "brain-to-questionnaire", "brain-research"]) assert.match(await read(`brain/${skill}/SKILL.md`), steps, skill);
  const places = await read("brain/ultimate-assistant/references/where-things-go.md");
  assert.match(places, /^## Saving a plan/m);
  assert.match(places, /A saved grilling \(brain-grilling\) has three parts: Settled, Open, and Reasoning, marked as reasoning\./);
  assert.match(await read("brain/brain-grilling/SKILL.md"), /in three parts: \*\*Settled\*\*, \*\*Open\*\*, and \*\*Reasoning\*\*, marked as yours/);
  for (const skill of ["brain-grilling", "brain-to-questionnaire"]) assert.ok((await read(`brain/${skill}/SKILL.md`)).includes('references/where-things-go.md, "Saving a plan"'), skill);
  assert.match(await read("brain/ultimate-assistant/references/ramble.md"), /^\| An idea, a note/m);
  assert.match(await read("brain/brain-research/SKILL.md"), /"An idea, a note" row of ultimate-assistant's references\/ramble\.md says, with Brain Status \*\*New\*\*/);
});
