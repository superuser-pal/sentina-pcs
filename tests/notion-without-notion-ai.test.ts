import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const MIGRATION = "notion/migrations/0030-your-fields-after-your-yes-the-path-without-notion-ai-and-the-weekly-row.md";
const ITEM_1_OF_0030 =
  'Notion Brain Assistant and its buttons need Notion\'s Business or Enterprise plan with Notion credits. Without credits, skip items 2 to 6 and 8 (the buttons won\'t work on your plan): do item 7, then ask Claude Code or Codex for a skill by its name instead, such as "prep my 3pm" or "tidy that capture".';
function section(text: string, heading: string, next: string): string {
  const start = text.indexOf(heading);
  assert.ok(start >= 0, heading);
  const end = text.indexOf(next, start + heading.length);
  return text.slice(start, end < 0 ? undefined : end);
}

test("migration 0030's part C set item 1 to its text of then, with its check, and Start here holds no plan table (CC-391)", async () => {
  const partC = section(await read(MIGRATION), "## Part C · ", "\n## Part D");
  assert.ok(partC.includes(`\`${ITEM_1_OF_0030}\``), "C1 gives item 1's exact text");
  assert.match(partC, /\n### C2 · No plan table in Start here \(nothing to do\)\n\nStart here holds no plan table:[^\n]*nothing checks it\.\n/);
});

test("the Free plan's limit is said where any Notion plan is said to work", async () => {
  const lines = (await read("docs/setup.md")).split("\n");
  const promise = lines.findIndex((line) => /any Notion plan works/i.test(line));
  assert.ok(promise >= 0);
  assert.match(lines.slice(promise, promise + 16).join("\n"), /23 November 2026[^\n]*5,000/);
  for (const [path, limit] of [["README.md", "docs/setup.md#the-free-plans-limit"], ["docs/es/README.md", "setup.md#el-límite-del-plan-gratuito"]] as const) {
    const text = await read(path);
    assert.doesNotMatch(text, /any (?:Notion )?plan works|cualquier plan/i, path);
    assert.ok(text.includes(`](${limit})`), path);
  }
});

const RELEASED = /^notion\/migrations\/00(0\d|1\d|2\d|3[0-4])-/;
const CREDITS_TO_BUY = /with Notion credits|[Ww]ithout (?:Notion )?credits|no Notion credits|can buy\b|buy-and-track|con créditos de Notion|[Ss]in créditos/;
const ANY_PLAN = /any Notion plan|any plan (?:works|will do)|cualquier plan/i;
const FREE_LIMIT = /5,000 (?:blocks|bloques)|5\.000 bloques/;

async function notionTexts(): Promise<Array<[path: string, line: string]>> {
  const files = (await readdir(join(root, "notion"), { recursive: true })).map((name) => `notion/${name.split(/[\\/]/).join("/")}`).filter((path) => path.endsWith(".md") && !RELEASED.test(path)).sort();
  const texts = await Promise.all([...files, "docs/notion-space-design.md"].map(async (path) => (await read(path)).split("\n").map((line): [string, string] => [path, line])));
  return texts.flat().filter(([path, line]) => !(path === "notion/migrations/README.md" && /^\| \[00(0\d|1\d|2\d|3[0-4])\]/.test(line)) && !(path.startsWith("notion/migrations/0035-") && line.startsWith("- **Before:**")));
}

test("no text of notion/ or of the space design says that credits have to be bought, or \"any Notion plan\" without the Free plan's limit (CC-609)", async () => {
  const lines = await notionTexts();
  assert.ok(new Set(lines.map(([path]) => path)).size > 30);
  const verify = /^- \[ \] \*\(API\)\* Start here's text holds /;
  assert.deepEqual(lines.filter(([path, line]) => CREDITS_TO_BUY.test(line) && !(path.startsWith("notion/migrations/0035-") && verify.test(line))), []);
  assert.deepEqual(lines.filter(([, line]) => ANY_PLAN.test(line) && !FREE_LIMIT.test(line)), []);
});

const NAMED = /Notion AI|IA de Notion|Notion's AI|Brain Assistant(?! Skills)|[Cc]ustom [Aa]gent|[Aa]gente personalizado/;
const RECORDS = [
  /^notion\/migrations\/00\d\d-/, /^docs\/(?:easlo-|notion-second-brain-|ultimate-[a-z]+-for-notion-|acceptance-|v2-ideas\.md$)/,
];
const SAID: Record<string, readonly RegExp[]> = {
  "docs/design-principles.md": [/No part of the product needs or offers Notion AI/],
  "docs/releasing.md": [/^\| 0\.2[56]\.0 \| /],
  "docs/roadmap.md": [/^\| \*\*0\.2[56]\.0 /],
  "docs/notion-space-design.md": [/which left in 0\.26\.0/, /The agent and its buttons left in 0\.26\.0/, /\*\*History \(retired in 0\.16\.0/, /the ones on Notion Brain Assistant and on its plan leave/],
  "docs/setup.md": [/which are no longer part of Sentina PCS/, /Sentina PCS doesn't use Notion AI/, /[Ii]f you made a Notion Brain Assistant/],
  "docs/es/setup.md": [/que ya no son parte de Sentina PCS/, /Sentina PCS no usa Notion AI/, /[Ss]i creaste un Notion Brain Assistant/],
  "notion/brain-assistant.md": [/was a Notion agent you could make until 0\.25\.0\. It is no longer part of the product/],
  "notion/migrations/README.md": [/^\| \[00\d\d\]/, /\*\*skip every step that makes, changes or checks\*\*/],
  "brain/brain-connect-notion/references/migrate.md": [/A migration from before 0\.26\.0 may say \*\*Notion AI\*\*/, /Never ask the user to pay for it/],
  "brain/brain-howto/SKILL.md": [/a Notion Brain Assistant they made/i, /How do I delete my Notion Brain Assistant\?/],
  "brain/brain-howto/references/guide.md": [/Sentina PCS doesn't use Notion AI/],
  "brain/brain-howto/references/es/guide.md": [/Sentina PCS no usa Notion AI/, /cualquiera que pueda editar tu espacio, la IA de Notion/],
  "brain/brain-setup/SKILL.md": [/^description: /, /Never raise paying for Notion AI/, /how do I delete my Notion Brain Assistant\?/, /^- \*\*"Should I pay for Notion AI\?"\*\*/],
  "brain/brain-setup/references/notion-ai.md": [/^# Notion AI: only when the user asks/, /doesn't use Notion AI/, /^## They show a need, and don't ask/],
  "brain/brain-setup/references/notion.md": [/^## Notion Brain Assistant$/, /It is no longer part of the product/, /isn't part of Sentina PCS any more/],
  "brain/brain-setup/references/es.md": [/^### Notion Brain Assistant$/, /ya no es parte de Sentina PCS/, /^### They show a need, and don't ask/, /Sentina PCS no usa Notion AI/],
  "brain/brain-setup/references/report.md": [/before 0\.26\.0 only/],
  "brain/ultimate-assistant/SKILL.md": [/^description: /],
};

async function productTexts(): Promise<string[]> {
  const folders = ["docs", "notion", "brain", "src/text"];
  const files = await Promise.all(folders.map(async (folder) => (await readdir(join(root, folder), { recursive: true })).map((name) => `${folder}/${name.split(/[\\/]/).join("/")}`)));
  return ["README.md", "PRIVACY.md", ...files.flat()].filter((path) => /\.(?:md|ts|json|html|txt)$/.test(path) && !RECORDS.some((record) => record.test(path)));
}

test("no text of the product offers Notion AI: each line that names it says that it left, or whose it is (0194 §1)", async () => {
  const paths = await productTexts();
  for (const folder of ["docs/", "notion/", "brain/", "src/text/"]) assert.ok(paths.some((path) => path.startsWith(folder)), folder);
  const offers: string[] = [];
  const used = new Set<RegExp>();
  for (const path of paths) {
    for (const line of (await read(path)).split("\n")) {
      if (!NAMED.test(line)) continue;
      const said = SAID[path]?.find((pattern) => pattern.test(line));
      if (said === undefined) offers.push(`${path}: ${line.slice(0, 200)}`);
      else used.add(said);
    }
  }
  assert.deepEqual(offers, []);
  assert.deepEqual(Object.entries(SAID).flatMap(([path, patterns]) => patterns.filter((pattern) => !used.has(pattern)).map((pattern) => `${path}: ${pattern}`)), [], "a pattern that no line needs");
});

test("no text of the product tells anyone to click a button that left, or to pay for a plan", async () => {
  const left = /(?:[Cc]lick|[Hh]az clic en) (?:the |el botón )?\*{0,2}(?:Accept|Aceptar|Write up|Redactar|Tidy capture|Refinar captura|Refresh report|Actualizar reporte)\b/;
  const plan = /Business or Enterprise|Business o Enterprise|Select credits|créditos Select|credits included|créditos incluidos/;
  for (const path of await productTexts()) {
    if (["notion/migrations/README.md", "docs/notion-space-architecture.md"].includes(path)) continue;
    for (const line of (await read(path)).split("\n")) {
      assert.doesNotMatch(line, left, path);
      if (!/^\| \*{0,2}0\.2[56]\.0/.test(line)) assert.doesNotMatch(line, plan, path);
    }
  }
});

test("asked whether to pay for Notion AI, the agent says that nothing here uses it, with no price and no advice", async () => {
  const asked = await read("brain/brain-setup/references/notion-ai.md");
  assert.match(asked, /> No need for your brain: Sentina PCS doesn't use Notion AI, and everything works on the free plan\./);
  assert.match(asked, /never give a price from memory/);
  assert.match(await read("brain/brain-setup/references/es.md"), /Para tu cerebro no hace falta: Sentina PCS no usa Notion AI, y todo funciona con el plan gratuito\./);
});
