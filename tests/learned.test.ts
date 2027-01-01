import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { parseFrontmatter, serializeNewFile } from "../src/lib/frontmatter.ts";
import { bodyHash } from "../src/lib/proposals.ts";
import { fixtureCopy } from "./helpers.ts";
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

async function withConcepts(dir: string): Promise<void> {
  const source = await noteNew(dir, { notes: [{ type: "source", id: BRIEF, title: "Hosting brief", file_date: "2026-12-03", frontmatter: { source_key: "agent:test/hosting-brief", kind: "document", summary: "How Acme hosts the site." }, body: "Blue-green, edge cache.\n" }] });
  assert.equal(source.code, 0, source.stdout);
  await mkdir(join(dir, "knowledge/concepts"), { recursive: true });
  await writeFile(join(dir, "knowledge/concepts/deployment-model.md"), `---
id: con-2a3b4c5d
type: concept
title: Deployment model
summary: Blue-green deploys behind a feature flag.
lifecycle: reviewed
area: ${AREA}
projects: [${PROJECT}]
sources: [${BRIEF}]
notion: 10000000-0000-4000-8000-0000000000c1
last_synced: 2026-12-04T10:00:00Z
notion_published:
  Name: Deployment model
created: 2026-12-03
updated: 2026-12-03
---

Two stacks; traffic moves once checks pass. See [caching](caching.md#warm-up) and [Maria](../people/maria-lopez.md).
`);
  await writeFile(join(dir, "knowledge/concepts/caching.md"), `---
id: con-3b4c5d6e
type: concept
title: Caching
summary: Edge caching for the marketing pages.
lifecycle: draft
sources: [${BRIEF}]
created: 2026-12-03
updated: 2026-12-03
---

Pages are cached at the edge; deploys follow the [deployment model](./deployment-model.md "how we ship").
`);
  await mkdir(join(dir, "knowledge/references"), { recursive: true });
  await writeFile(join(dir, "knowledge/references/caching.md"), `---
id: ref-4c5d6e7f
type: reference
title: Caching table
summary: The cache durations Acme asked for.
lifecycle: draft
origin: part
sources: [${BRIEF}]
created: 2026-12-03
updated: 2026-12-03
---

| Page | TTL |
`);
  const decision = await readFile(join(dir, DECISION), "utf8");
  await writeFile(join(dir, DECISION), `${decision}\nShipped with the [deployment model](../concepts/deployment-model.md).\n`);
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  config.notion.databases.concepts = "a1000000-0000-4000-8000-00000000000d";
  await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  assert.equal((await brain(["index", "--brain", dir, "--json"])).code, 0);
}

test("note new writes a learned Document as a draft in knowledge/references and refuses the concept type", async (context) => {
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
  assert.match(JSON.stringify(concept.json.error), /learned/);
});

test("Promote is on decisions only: note new refuses a promoted Document from a learned one", async (context) => {
  const dir = await fixtureCopy(context);
  const run = await noteNew(dir, { notes: [{ type: "reference", title: "RLS write-up", frontmatter: { origin: "promoted", promoted_from: "con-1s6t8e2b", summary: "RLS, written up." }, body: "RLS.\n" }] });
  assert.equal(run.json.error.code, "INPUT_INVALID");
  assert.match(JSON.stringify(run.json.error), /not an existing decision/);
});

test("lint reports a concept note left in a brain as concept-retired", async (context) => {
  const dir = await fixtureCopy(context);
  await withConcepts(dir);
  const run = await brain(["lint", "--brain", dir, "--json"]);
  const retired = errors(run).filter((issue) => issue.rule === "concept-retired").map((issue) => issue.path).sort();
  assert.deepEqual(retired, ["knowledge/concepts/caching.md", "knowledge/concepts/deployment-model.md"]);
});

test("a Document promoted from a concept before 0.9.1 still lints clean once the concept is learned", async (context) => {
  const dir = await fixtureCopy(context);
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
