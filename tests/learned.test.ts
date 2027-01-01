import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { parseFrontmatter, serializeNewFile } from "../src/lib/frontmatter.ts";
import { bodyHash } from "../src/lib/proposals.ts";
import { fixtureCopy, recordVersion } from "./helpers.ts";
import { brain } from "./pull-fixture.ts";

const NOW = "2026-12-10T09:00:00Z";
const SOURCE = "src-7w3c9k5m";
const BRIEF = "src-6e7f8g9h";
const AREA = "area-2m7c4h8n";
const PROJECT = "prj-9x4t1b7e";
const DECISION = "knowledge/decisions/2026-12-03-use-supabase-for-auth.md";

async function noteNew(dir: string, input: unknown) {
  const file = join(dir, "..", "input.json");
  await writeFile(file, JSON.stringify(input));
  return brain(["note", "new", "--input", file, "--brain", dir, "--now", NOW, "--json"]);
}

const exists = (path: string) => stat(path).then(() => true, () => false);
const errors = (run: { json: { data: { issues: Array<{ severity: string; rule: string; path: string }> } } }) =>
  run.json.data.issues.filter((issue) => issue.severity === "error");

test("note new writes a learned Document as a draft in knowledge/references", async (context) => {
  const dir = await fixtureCopy(context);
  const run = await noteNew(dir, { notes: [{ type: "reference", title: "Feature flags", frontmatter: { origin: "learned", summary: "Ship dark, turn on per client.", projects: [PROJECT], sources: [SOURCE] }, body: "Flags let a deploy ship dark.\n" }] });
  assert.equal(run.code, 0, run.stdout);
  const [created] = run.json.data.created;
  assert.equal(created.path, "knowledge/references/feature-flags.md");
  const note = parseFrontmatter(await readFile(join(dir, created.path), "utf8")).attributes;
  assert.equal(note.origin, "learned");
  assert.equal(note.lifecycle, "draft");

  const sourceless = await noteNew(dir, { notes: [{ type: "reference", title: "Pairing", frontmatter: { origin: "learned", summary: "Two people, one screen." }, body: "Pairing.\n" }] });
  assert.equal(sourceless.code, 0, sourceless.stdout);

  const concept = await noteNew(dir, { notes: [{ type: "concept", title: "Old style", frontmatter: { summary: "A concept." }, body: "x\n" }] });
  assert.equal(concept.json.error.code, "INPUT_INVALID");
});

test("Promote is on decisions only: note new refuses a promoted Document from a learned one", async (context) => {
  const dir = await fixtureCopy(context);
  const run = await noteNew(dir, { notes: [{ type: "reference", title: "RLS write-up", frontmatter: { origin: "promoted", promoted_from: "con-1s6t8e2b", summary: "RLS, written up." }, body: "RLS.\n" }] });
  assert.equal(run.json.error.code, "INPUT_INVALID");
  assert.match(JSON.stringify(run.json.error), /not an existing decision/);
});

test("a Document promoted from a concept before 0.9.1 still lints clean once the concept is learned", async (context) => {
  const dir = await fixtureCopy(context);
  await recordVersion(dir);
  await writeFile(join(dir, "knowledge/references/deployment-model.md"), `---
id: con-2a3b4c5d
type: reference
title: Deployment model
summary: Blue-green deploys behind a feature flag.
lifecycle: reviewed
origin: learned
sources: [${SOURCE}]
created: 2026-12-03
updated: 2026-12-03
---

Two stacks; traffic moves once checks pass.
`);
  await writeFile(join(dir, "knowledge/references/deployment-write-up.md"), `---
id: ref-5d6e7f8g
type: reference
title: Deployment write-up
summary: Blue-green deploys behind a feature flag.
lifecycle: reviewed
origin: promoted
promoted_from: con-2a3b4c5d
created: 2026-12-04
updated: 2026-12-04
---

Blue-green deploys behind a feature flag.
`);
  const run = await brain(["upgrade", "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  assert.equal(run.json.data.lint.errors, 0);
});

test("brain query finds a learned Document and says it is learned", async (context) => {
  const dir = await fixtureCopy(context);
  const created = await noteNew(dir, { notes: [{ type: "reference", title: "Feature flags", frontmatter: { origin: "learned", summary: "Ship dark with axolotl toggles.", sources: [SOURCE] }, body: "Flags let a deploy ship dark.\n" }] });
  assert.equal(created.code, 0, created.stdout);
  const run = await brain(["query", "--candidates", "axolotl toggles", "--brain", dir, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  const [candidate] = run.json.data.candidates;
  assert.equal(candidate.type, "reference");
  assert.equal(candidate.origin, "learned");
  const decisions = await brain(["query", "--candidates", "supabase", "--brain", dir, "--json"]);
  assert.equal("origin" in decisions.json.data.candidates.find((item: { type: string }) => item.type === "decision"), false);
});
