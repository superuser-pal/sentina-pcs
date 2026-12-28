import assert from "node:assert/strict";
import fs, { readFileSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { test, type TestContext } from "node:test";

import { COMMANDS } from "../src/cli.ts";
import { findCandidates, findMemories } from "../src/lib/answers.ts";
import { openBrain } from "../src/lib/brain.ts";
import { scanNotes, type Note } from "../src/lib/notes.ts";
import { queryTypes, searchCandidates } from "../src/lib/query.ts";
import { SEARCHES } from "../src/searches.ts";
import { languageOf, SPANISH } from "../src/lib/spanish.ts";
import { PROJECT, put } from "./answers-world.ts";
import { excludableDecision } from "./exclusion-fixture.ts";
import { brain, fixtureCopy } from "./helpers.ts";
import { speedNotes } from "./speed-notes.ts";

const NOW = "2026-12-10T09:00:00Z";
const MOST_NOTES_WITH_SNIPPETS = 50;
const ENGLISH_QUESTION = "What is the budget for the website migration?";
const SPANISH_QUESTION = "¿Cuál es el presupuesto de la migración del sitio web?";
const QUESTIONS = [ENGLISH_QUESTION, SPANISH_QUESTION];
const NOBODY = { repo: null, project: null, area: null };

async function speedBrain(context: TestContext, notes: number): Promise<{ root: string; paths: string[] }> {
  const root = await fixtureCopy(context);
  await rm(root, { recursive: true, force: true });
  const { files } = speedNotes(notes);
  for (const [path, text] of files) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
  await writeFile(join(root, "brain.json"), JSON.stringify({ schema_version: 1 }));
  return { root, paths: [...files.keys()].sort() };
}

function lookedInto(notes: readonly Note[]): { watched: Note[]; seen: Set<string> } {
  const seen = new Set<string>();
  const watched = notes.map((note) => Object.defineProperty({ ...note }, "raw", { get: () => { seen.add(note.id); return note.raw; } }));
  return { watched, seen };
}

test("a search looks for snippets in at most 50 notes, in either language, however many match", async (context) => {
  assert.equal(languageOf(SPANISH_QUESTION), SPANISH);
  for (const count of [600, 1200]) {
    const { root } = await speedBrain(context, count);
    const { notes } = await scanNotes(root);
    for (const question of QUESTIONS) {
      const language = languageOf(question);
      const { watched, seen } = lookedInto(notes);
      const { candidates } = searchCandidates(watched, language.terms(question), queryTypes(undefined), NOBODY, (note) => note, undefined, language);
      assert.ok(candidates.length > 2 * MOST_NOTES_WITH_SNIPPETS, `${candidates.length} candidates of ${count}`);
      assert.deepEqual([...seen].sort(), candidates.slice(0, MOST_NOTES_WITH_SNIPPETS).map(({ id }) => id).sort(), question);
      assert.ok(candidates.slice(0, 10).some(({ snippets }) => snippets.length > 0), question);
    }
  }
});

test("a search opens each note once, in either language", async (context) => {
  const { root, paths } = await speedBrain(context, 600);
  const opening = await openBrain({ brainFlag: root });
  const opened: string[] = [];
  const read = readFileSync as (...args: unknown[]) => unknown;
  const mocked = context.mock.method(fs as unknown as Record<string, (...args: unknown[]) => unknown>, "readFileSync", (...args: unknown[]) => {
    const path = relative(opening.root, String(args[0])).replaceAll("\\", "/");
    if (paths.includes(path)) opened.push(path);
    return read(...args);
  });
  syncBuiltinESMExports();
  try {
    for (const question of QUESTIONS) {
      opened.length = 0;
      await findCandidates(opening, { folder: root }, { question, types: queryTypes(undefined), limit: 10 });
      assert.deepEqual(opened.sort(), paths, question);
      opened.length = 0;
      await findMemories(opening, { folder: root }, { query: question, limit: 10, includeSuperseded: false });
      assert.deepEqual(opened.sort(), paths, question);
    }
  } finally {
    mocked.mock.restore();
    syncBuiltinESMExports();
  }
});

function loadedBy(file: string, loaded = new Set<string>()): Set<string> {
  if (loaded.has(file)) return loaded;
  loaded.add(file);
  for (const [, from] of readFileSync(file, "utf8").matchAll(/^(?:import|export|\}) (?!type\b)[^"\n]*"(\.[^"\n]+\.ts)";$/gm)) loadedBy(resolve(dirname(file), from!), loaded);
  return loaded;
}

test("a search loads its own two commands and no other", async () => {
  const src = resolve(import.meta.dirname, "../src");
  const commandFiles = (start: string) => [...loadedBy(join(src, start))].map((path) => relative(src, path).replaceAll("\\", "/")).filter((path) => path.startsWith("commands/")).sort();
  assert.deepEqual(commandFiles("searches.ts"), ["commands/query.ts", "commands/recall.ts"]);
  assert.ok(commandFiles("cli.ts").length > 30);
  const names = SEARCHES.map(({ name }) => name);
  assert.deepEqual(COMMANDS.filter(({ name }) => names.includes(name.split(" ")[0]!)), [...SEARCHES], "no other command starts with the same word");
  assert.deepEqual([...readFileSync(join(src, "../bin/brain.js"), "utf8").matchAll(/args\[0\] === "(\w+)"/g)].map((match) => match[1]), names);
});

async function candidates(dir: string, question: string): Promise<{ id: string }[]> {
  const result = await brain(["query", "--candidates", question, "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(result.code, 0, result.stdout + result.stderr);
  return result.json.data.candidates;
}

test("an exclusion applies on the very next call of a Spanish question", async (context) => {
  const question = "¿Cuál es el precio de 95,000?";
  assert.equal(languageOf(question), SPANISH);
  const dir = await fixtureCopy(context);
  const { note, exclude } = await excludableDecision(dir, "mtg-8c4n2p7w", PROJECT, true);
  const found = async () => JSON.stringify((await candidates(dir, question)).filter(({ id }) => id === note.id));
  assert.match(await found(), /95,000/);
  await exclude();
  assert.doesNotMatch(await found(), /95,000/);
});

test("a correction and a supersession apply on the very next call of a Spanish question", async (context) => {
  const question = "¿Cuánto cuesta el ajolote?";
  assert.equal(languageOf(question), SPANISH);
  const dir = await fixtureCopy(context);
  const path = "knowledge/references/ajolote.md";
  const note = (id: string, more: Record<string, unknown> = {}) => ({ id, type: "reference", title: "Ajolote", summary: "Lo que cuesta.", lifecycle: "reviewed", origin: "part", created: "2026-12-04", updated: "2026-12-04", ...more });
  await put(dir, path, note("ref-eeee0001"), "El precio del ajolote es 90 €.\n");
  assert.match(JSON.stringify(await candidates(dir, question)), /90 €/);
  await writeFile(join(dir, path), (await readFile(join(dir, path), "utf8")).replace("90 €", "120 €"));
  const corrected = JSON.stringify(await candidates(dir, question));
  assert.match(corrected, /120 €/);
  assert.doesNotMatch(corrected, /90 €/);
  await put(dir, "knowledge/references/ajolote-2.md", note("ref-eeee0002", { relations: [{ type: "supersedes", target: "ref-eeee0001" }] }), "El precio es 150 €.\n");
  await put(dir, path, note("ref-eeee0001", { relations: [{ type: "superseded_by", target: "ref-eeee0002" }] }), "El precio del ajolote es 120 €.\n");
  const order = (await candidates(dir, question)).map(({ id }) => id).filter((id) => id.startsWith("ref-eeee"));
  assert.deepEqual(order, ["ref-eeee0002", "ref-eeee0001"]);
});
