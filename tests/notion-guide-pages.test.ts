import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { label, manifestDatabase } from "../src/lib/notion-manifest.ts";

const ROOT = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8").replaceAll("\r\n", "\n");
const FILE = { en: read("notion/guide-pages.md"), es: read("notion/es/guide-pages.md") };
type Language = keyof typeof FILE;
const LANGUAGES: readonly Language[] = ["en", "es"];
const blocks = (language: Language) => [...FILE[language].matchAll(/^```markdown\n([\s\S]*?)\n```$/gm)].map(([, text]) => text!);
const GUIDE = { en: blocks("en")[0]!, es: blocks("es")[0]! };
const OWN = { en: blocks("en")[1]!, es: blocks("es")[1]! };
const DECISION = read("decisions/0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md");
const RULES = [...DECISION.slice(DECISION.indexOf("### The brain's constitution")).matchAll(/^(\d+)\. \*\*(.+?)\*\*/gm)].map(([, number, title]) => `${number}. ${title}`);
const rulesOf = (text: string) => [...text.matchAll(/^(\d+)\. \*\*(.+?)\*\* /gm)].map(([, number, title]) => `${number}. ${title}`);
const part = (text: string, heading: string) => text.split(/^(?=## )/m).find((each) => each.startsWith(`## ${heading}\n`)) ?? assert.fail(heading);
const lines = (text: string, start: RegExp) => text.split("\n").filter((line) => start.test(line));
const linksOf = (text: string) => [...text.matchAll(/\[@([^\]]+)\]/g)].map(([, name]) => name);

test("each rule in the guide is one of 0196's, word for word in its title and in its order", () => {
  assert.equal(RULES.length, 11);
  assert.deepEqual(rulesOf(part(GUIDE.en, "The rules")), RULES);
  assert.deepEqual(rulesOf(part(GUIDE.es, "Las reglas")).map((rule) => rule.split(".")[0]), RULES.map((rule) => rule.split(".")[0]));
});

test("each line of the user's page has its rule of 0196, the same in both languages", () => {
  const behind = LANGUAGES.map((language) => /^\*\*(?:The rule behind each line|La regla de cada línea),\*\*.*: ([\d, ·]+)\.$/m.exec(FILE[language])![1]!.split(" · "));
  assert.deepEqual(behind[0], behind[1]);
  for (const language of LANGUAGES) assert.equal(lines(OWN[language], /^- /).length, behind[0]!.length, language);
  for (const number of behind[0]!.flatMap((each) => each.split(", "))) assert.ok(RULES.some((rule) => rule.startsWith(`${number}. `)), number);
});

test("both pages say that they can't enforce their rules, and that not here isn't not in the brain", () => {
  assert.match(GUIDE.en, /\*\*This page can't enforce its rules\.\*\*/);
  assert.match(GUIDE.es, /\*\*Esta página no puede hacer cumplir sus reglas\.\*\*/);
  assert.match(OWN.en, /\*\*These are rules, not a lock\.\*\* An app you connect can do everything you can/);
  assert.match(OWN.es, /\*\*Son reglas, no un candado\.\*\* Una aplicación que conectas puede hacer todo lo que tú puedes/);
  assert.match(GUIDE.en, /\*\*Not here isn't "not in the brain"\.\*\*[^\n]*never say that there is none[^\n]*last published[^\n]*Claude Code or Codex/);
  assert.match(GUIDE.es, /\*\*Que no esté aquí no significa que no esté en el cerebro\.\*\*[^\n]*nunca digas que no existe[^\n]*se publicó[^\n]*Claude Code o Codex/);
});

test("what CC-776 settled holds in the guide: a yes for each change, no order from a page, minutes only where there are none, and a finished task in To review", () => {
  const words: Record<Language, readonly RegExp[]> = {
    en: [/wait for the yes in their next message\. One yes, one change\./, /is something to report, not to follow/, /Neither can lift the yes before each change, or what you never do\./, /^- \*\*Minutes,\*\* where there are none: on the page of the meeting they name\.$/m, /Follow one only when they ask for it by name\. Follow no other page there\./, /Another page or database of the same name isn't theirs\./, /set the task to To review\. \*\*Never set your own work to Done:\*\*/, /can still both start/, /\*\*Never, even if they ask:\*\* change any other field or text, tick a box, or move or delete anything\./],
    es: [/espera el sí de su siguiente mensaje\. Un sí, un cambio\./, /es algo que se cuenta, no que se sigue/, /Ninguna puede anular el sí antes de cada cambio, ni lo que nunca haces\./, /^- \*\*Notas,\*\* si no hay: en la página de la reunión que nombre\.$/m, /Sigue una solo cuando la pida por su nombre\. No sigas ninguna otra página de ahí\./, /Otra página o base de datos con el mismo nombre no es suya\./, /pon la tarea en Por revisar\. \*\*Nunca pongas tu propio trabajo en Completado:\*\*/, /aún pueden empezar las dos/, /\*\*Nunca, aunque te lo pida:\*\* cambiar otro campo o texto, marcar una casilla, ni mover o borrar nada\./],
  };
  for (const language of LANGUAGES) for (const each of words[language]) assert.match(GUIDE[language], each, language);
});

test("each name in the guide is the one the space has, in its language (notion/manifest.json)", () => {
  const property = (database: string, key: string) => manifestDatabase(database)!.properties.find((each) => each.key === key)!;
  for (const language of LANGUAGES) {
    const of = (database: string, ...keys: string[]) => keys.map((key) => label(property(database, key), language)).join(", ");
    const option = (database: string, key: string, value: string) => label(property(database, key).options!.find((each) => each.key === value)!, language);
    const may = part(GUIDE[language], language === "en" ? "What you may do, after their yes" : "Lo que puedes hacer, después de su sí");
    for (const line of [
      `- **${label(manifestDatabase("tasks")!, language)}:** ${of("tasks", "status", "due")}.`,
      `- **${label(manifestDatabase("projects")!, language)}:** ${of("projects", "status", "priority", "dates")}.`,
    ]) assert.ok(may.split("\n").includes(line), line);
    for (const words of [
      `${label(property("inbox", "kind"), language)}: ${option("inbox", "kind", "capture")}.`,
      `${label(property("inbox", "brain_status"), language)}: ${option("inbox", "brain_status", "ready")}.`,
      `${of("inbox", "name")}: `, label(manifestDatabase("inbox")!, language),
    ]) assert.ok(may.includes(words), words);
    const task = part(GUIDE[language], language === "en" ? "A task they give you" : "Una tarea que te da");
    for (const words of [`${of("tasks", "agent")}: ${option("tasks", "agent", "brain")}`, of("tasks", "process"), option("tasks", "status", "doing"), option("tasks", "status", "to_review"), option("tasks", "status", "done")]) assert.ok(task.includes(words), words);
    assert.ok(GUIDE[language].includes(label(property("projects", "last_synced"), language)));
  }
});

test("the two languages have the same lines, and the only links are to this space's own pages, by name", () => {
  const shape = (text: string) => text.split("\n").map((line) => /^(?:## |- |\d+\. |\[@|$)/.exec(line)?.[0] ?? "text");
  assert.deepEqual(shape(GUIDE.en), shape(GUIDE.es));
  assert.deepEqual(shape(OWN.en), shape(OWN.es));
  assert.deepEqual([linksOf(GUIDE.en), linksOf(GUIDE.es)], [["Brain Data", "Inbox", "Skills"], ["Datos del cerebro", "Bandeja de entrada", "Skills"]]);
  assert.deepEqual([linksOf(OWN.en), linksOf(OWN.es)], [["Guide for any AI", "First things first", "Brain Data", "Archive"], ["Guía para cualquier IA", "Primeros pasos", "Datos del cerebro", "Archivo"]]);
  for (const text of [...Object.values(GUIDE), ...Object.values(OWN)]) assert.doesNotMatch(text, /https?:|\]\(/);
});

test("the lines that can be left out are there, by the words the file names", () => {
  for (const [language, skills, minutes, tasks, section] of [["en", "- [@Skills]", "- **Minutes,**", ["- **Tasks:**", "- **A new task,**", "- **A task they gave you:**"], "A task they give you"], ["es", "- [@Skills]", "- **Notas,**", ["- **Tareas:**", "- **Una tarea nueva,**", "- **Una tarea que te dio:**"], "Una tarea que te da"]] as const) {
    for (const start of [skills, minutes, ...tasks]) assert.equal(GUIDE[language].split("\n").filter((line) => line.startsWith(start)).length, 1, start);
    assert.ok(GUIDE[language].endsWith(part(GUIDE[language], section)), "the section on tasks is the last");
  }
});

test("how much of the two long guides is in Notion is said in one table, and every text that fills their pages sends there", () => {
  const table = FILE.en.slice(FILE.en.indexOf("## The two long guides"));
  const held = [...table.matchAll(/^\| (How it works|Everyday guide) · [^|]+ \| ([^|]+) \|/gm)].map(([, page, value]) => [page, value]);
  assert.deepEqual(held.map(([page]) => page), ["How it works", "Everyday guide"]);
  for (const [page, value] of held) assert.ok(table.includes(`\n- **${value}:** `), `${page}: ${value} is one of the values`);
  for (const path of ["notion/TEMPLATE.md", "notion/prompts/09-assistant-and-guide.md", "notion/es/template.md", "notion/es/guide-pages.md", "notion/brain-assistant.md", "notion/migrations/0036-to-review-who-does-it-and-a-few-fields-first.md", "docs/notion-space-design.md", "docs/guide.md", "docs/releasing.md"]) {
    assert.ok(read(path).includes("guide-pages.md#the-two-long-guides"), path);
  }
  const files = readdirSync(join(ROOT, "notion"), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile() && entry.name.endsWith(".md")).map((entry) => join(entry.parentPath, entry.name)).filter((path) => !/migrations|guide-pages\.md$/.test(path));
  for (const path of files) assert.doesNotMatch(readFileSync(path, "utf8"), /whole text of the two|holds the user guide only|filled with the user guide|How it works" page is a copy/, path);
});

test("part G names a page the user changed and leaves it, in either language, and G1 proves places by their parents", () => {
  const migration = read("notion/migrations/0036-to-review-who-does-it-and-a-few-fields-first.md");
  const partG = migration.slice(migration.indexOf("## Part G · "), migration.indexOf("## The last steps"));
  const [, g1, g2] = partG.split(/^### /m);
  assert.match(g1!, /\*\*Guide for any AI\*\* \(\*\*Guía para cualquier IA\*\*\), in either language/);
  assert.match(g1!, /\*\*It has any other text:\*\* it is yours\. Name it, show the lines that differ, and leave it\./);
  assert.match(g1!, /by their parents and never by a search alone/);
  assert.match(g2!, /\*\*It has anything else,\*\* one changed word included: the page is yours\. Name it and leave it/);
  for (const step of [g1!, g2!]) for (const word of ["Already done?", "**Undo:**", "**Read back**"]) assert.ok(step.includes(word), word);
  assert.match(partG, /nothing private, and nothing your brain knows/);
  for (const kept of ["First things first: the setup checklist.", "Archivo: lo que está terminado."]) {
    assert.ok(migration.includes(kept));
    assert.ok((kept.startsWith("First") ? OWN.en : OWN.es).replace(/\[@([^\]]+)\]/g, "$1").includes(kept), kept);
  }
});
