import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { GLOSSARY, NOT_SAID } from "../src/text/words.ts";

const ROOT = join(import.meta.dirname, "..");
const OLD = /\bkey[ -]layer\b|\bcapa clave\b|\bhabilidad(?:es)?\b/iu;
const NAMES_THAT_STAY = /--key-layer\b|"key-layer"|\bkey-layer(?:-checks|-summary)?\.(?:md|ts)\b/g;
const WORDS = "src/text/words.ts";

const UNDERSTOOD: Readonly<Record<string, readonly string[]>> = {
  "brain/brain-query/SKILL.md": ['(or "key layer", «muestra lo esencial»)'],
  "brain/brain-query/references/key-layer.md": ['"Show my key layer", its earlier name, asks for the same.'],
  "brain/brain-query/references/words-es.md": [
    "muestra mi capa clave = ", "show my key layer = ", "revisa mis habilidades = ", "haz mía la habilidad … = ",
  ],
  "brain/brain-connect-notion/references/spanish-space.md": ["(Habilidades in one made before 2026-12-27)"],
  "brain/brain-setup/references/notion.md": ["`Skills`, `Habilidades` or `Brain Assistant Skills`"],
  "docs/notion-space-design.md": ["whose files and fields say key layer"],
  "notion/TEMPLATE.md": ["«habilidad» becomes «skill»", "in the Spanish one, «habilidad», nowhere", 'still says "habilidad" keeps working'],
  "notion/migrations/0035-what-your-brain-knows-and-the-plan-sentences.md": [
    "«habilidad» becomes «skill»", "«habilidad» also becomes «skill»", "«habilidades» becomes «skills»", 'still says "habilidad" keeps working', "the word «habilidad»",
    "Code o Codex una habilidad por su nombre", "**Before:** El agente usa las habilidades de", "**Before:** Comprueba las menciones de sus habilidades.", "**Before:** Deja el mensaje como está: el nombre de la habilidad,",
  ],
  "notion/migrations/README.md": ["«skill» for «habilidad» in a space in Spanish"],
  "notion/manifest.json": ['"former": { "es": ["Habilidades"] }'],
  [WORDS]: [
    '["show my key layer", "muestra mi capa clave"]', '["revisa mis habilidades"]', "[`haz mía la habilidad ${skill}`]", '["Habilidades que intentaste cambiar"]',
    'KEY_CONTEXT, "capa clave", "key layer")', '`la ${SKILL}, las ${SKILLS}`, "habilidad")',
  ],
};

const under = (folder: string, kind: RegExp): string[] => readdirSync(join(ROOT, folder), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && kind.test(entry.name))
  .map((entry) => join(entry.parentPath, entry.name).slice(ROOT.length + 1).replaceAll("\\", "/"));

const READ_BY_A_USER = [
  "README.md", "docs/es/README.md", "PRIVACY.md", "docs/setup.md", "docs/es/setup.md", "docs/chatgpt.md", "docs/meetings-from-other-tools.md", "docs/notion-space-design.md",
  ...under("brain", /\.md$/), ...under("notion", /\.(?:md|json)$/), ...under("templates", /\.md$/), ...under("src", /\.ts$/),
].sort();
const read = (path: string): string => readFileSync(join(ROOT, path), "utf8").replaceAll("\r\n", "\n");

test("no text a user reads says key layer or habilidad, outside the phrases that are only understood", () => {
  assert.ok(READ_BY_A_USER.length > 200, `${READ_BY_A_USER.length} files`);
  for (const path of Object.keys(UNDERSTOOD)) assert.ok(READ_BY_A_USER.includes(path), path);
  for (const path of READ_BY_A_USER) {
    let text = read(path);
    for (const phrase of UNDERSTOOD[path] ?? []) {
      assert.ok(text.includes(phrase), `${path} no longer holds ${phrase}: take it off the list`);
      text = text.replaceAll(phrase, "");
    }
    const found = text.replace(NAMES_THAT_STAY, "").split("\n").filter((line) => OLD.test(line) && !/^\s*import\b/.test(line));
    assert.deepEqual(found, [], path);
  }
});

test("the list of words says what each new word is chosen over, and no text says a word that isn't used", () => {
  const term = (en: string) => GLOSSARY.find((each) => each.en === en)!;
  assert.deepEqual(term("key context"), { en: "key context", es: "lo esencial", not: "capa clave", not_en: "key layer" });
  assert.deepEqual(term("skill, skills"), { en: "skill, skills", es: "la skill, las skills", not: "habilidad" });
  assert.deepEqual(GLOSSARY.filter(({ en }) => /^(?:your|outside) agents/.test(en)).map(({ es }) => es), ["tus agentes", "agentes externos"]);
  assert.deepEqual(NOT_SAID.map(({ en }) => en), ["local brain", "cloud brain", "execution", "context stream"]);
  const never = NOT_SAID.filter(({ en }) => en !== "execution").flatMap(({ en, es }) => [en, es]);
  for (const path of READ_BY_A_USER.filter((each) => each !== WORDS)) for (const word of never) assert.ok(!read(path).toLowerCase().includes(word), `${path}: ${word}`);
});
