import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, cp, mkdir, readdir, readFile, utimes, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { Ajv2020 } from "ajv/dist/2020.js";
import { parse } from "yaml";

import { ADDED_SINCE_0_25_0, KEPT_SETTINGS, putSettingsBack, takeOutSettings, type AddedSetting } from "../src/lib/added-settings.ts";
import { stepBack } from "../src/lib/step-back.ts";
import { rowToWrite, type RowToWrite } from "../src/lib/sync.ts";
import { Workspace } from "../src/lib/workspace.ts";
import { note } from "./assistant-world.ts";
import { brainOnPath } from "./helpers.ts";
import { published0250 } from "./two-versions.ts";
import { git, initBrain, productRoot, run, snapshotCopy, temp } from "./skills-fixtures.ts";

const ROOT = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(ROOT, path), "utf8");
const NOW = "2027-01-10T09:00:00Z";
const LATER = "2027-01-12T09:00:00Z";
const TREES = [".agents/skills", ".claude/skills"];

type Schema = Record<string, any>;

const NOTES = new Set(["description", "title", "$comment", "examples", "default", "deprecated"]);
const NAMED = new Set(["properties", "$defs", "patternProperties", "dependentSchemas"]);

function rulesOf(schema: unknown, names = false): unknown {
  if (Array.isArray(schema)) return schema.map((part) => rulesOf(part));
  if (typeof schema !== "object" || schema === null) return schema;
  return Object.fromEntries(Object.entries(schema).filter(([key]) => names || !NOTES.has(key)).sort(([one], [other]) => (one < other ? -1 : 1))
    .map(([key, part]) => [key, !names && (key === "enum" || key === "const") ? part : rulesOf(part, !names && NAMED.has(key))]));
}

interface Difference { at: string; now: unknown }
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function differencesOf(older: unknown, today: unknown, at = ""): Difference[] {
  if (isObject(older) && isObject(today)) return [...new Set([...Object.keys(older), ...Object.keys(today)])].sort().flatMap((key) => differencesOf(older[key], today[key], `${at}/${key}`));
  return JSON.stringify(older) === JSON.stringify(today) ? [] : [{ at, now: today ?? null }];
}
function leftAClosedObject(today: Schema, { at, now }: Difference): boolean {
  const [, parent] = /^(.*)\/properties\/[^/]+$/.exec(at) ?? [];
  if (now !== null || parent === undefined) return false;
  return (parent.split("/").slice(1).reduce((part: any, key) => part?.[key], today) as Schema | undefined)?.additionalProperties === false;
}
const refusable = (older: Schema, today: Schema): Difference[] => differencesOf(rulesOf(older), rulesOf(today)).filter((difference) => !leftAClosedObject(today, difference));
const hashOf = (schema: string): string => createHash("sha256").update(JSON.stringify(rulesOf(JSON.parse(schema)))).digest("hex");

interface Declared extends Difference { path: string; example: (config: any) => void }
const DIFFERENCES: readonly Declared[] = [
  { at: "/properties/databases/items/properties/fields", now: { type: "array", minItems: 1, maxItems: 20, items: { $ref: "#/$defs/notionRole" } }, path: "databases[].fields", example: (config) => {
    config.databases = [{ name: "clients", title: "Clients", app: "notion", id: "0".repeat(32), area: "area-2m7c4h8n", purpose: "Who to call", write: "no", state: "reference", map: { title: { name: "Client", id: "title" } }, fields: [{ name: "Stage", id: "stg1" }] }];
  } },
  { at: "/properties/settings/properties/notion_edits", now: { type: "boolean" }, path: "settings.notion_edits", example: (config) => { config.settings = { ...config.settings, notion_edits: true }; } },
];

const accepts = (schema: Schema) => { const validate = new Ajv2020({ allErrors: true, strict: false }).compile(schema); return (config: unknown): boolean => validate(config); };

function goesAndComesBack(older: Schema, today: Schema, added: readonly AddedSetting[], config: Record<string, unknown>) {
  assert.ok(accepts(today)(config), "0.26.0 takes it");
  assert.equal(accepts(older)(config), false, "0.25.0 refuses it");
  const taken = takeOutSettings(config, added);
  assert.ok(accepts(older)(taken.config), JSON.stringify(taken));
  const back = putSettingsBack(taken.config, taken.settings, accepts(today));
  assert.deepEqual([back.config, back.waiting, back.newer], [config, [], []]);
}

const olderSchema = async (): Promise<Schema> => JSON.parse(await read("tests/fixtures/brain-0.25.0.schema.json"));

const STORED_AT_0_25_0: Readonly<Record<string, string>> = {
  "agreed": "bb86b349dda3b725df7b42b7e544f0e712eee8d507c8b82620c6fc79e2453887",
  "assistant": "6297acc12c29b9a293cf9b89e1ee5c9a4e19277f94959c944d3ce561f80449c2",
  "connected": "a57ebdd1150a1fd45ad8d19eba36367945fd9d5524a5382052be9fc70900ef29",
  "link-kit": "0fc469295d2764d3aa68d4a4803899c034918f7fb1f149a55c15ecb5f9de2a36",
  "migration-record": "f67def01fa750ec8afab6d76b8952d121ecbbeb4f46d6d2b4a2712b05f1dfa06",
  "note": "4929e46d81177a7b65d168d070d87260ee29263fa61e22d836ad968404b4231e",
  "notion-snapshot": "dd30432946148e8569f8a5a42df0b7e5e1bb6733165a0a96a7a73157de42a251",
  "proposal": "7a632a883436a4010fb6bc0f49da6a6985ad73c0eeeecc086c6b5af33843b583",
  "skill-baseline": "f322a02240340ba1dd02b5941eda7416fdc06545fbe8aea516c169165811f399",
  "skills-lock": "fc8c9df017789e38eba18f76a1412e71fb21906d20bd4af9812af305f3cd1eef",
  "skills-snapshot": "e0723d857ecbdf7dd9c66d156d435cda2ba7b38dbe726a5d83dba1d944d74665",
  "weekly": "477df08e4db693c98ed33e3bfc8ff333eecf20e8da9f03612c3cc0b6e6fdce2b",
  "workflow": "4aa32d979e0a61d0986db59a2b634d1adc184cfc6eff91f6e09fee10c26849e0",
};
const CHANGED_SINCE: Readonly<Record<string, string>> = {
  "assistant": "3f7723bba6729eb00f38dcaedfe38864662b6d829f4bd93e41f0193fc24d6dea",
  "migration-record": "5345b0cd327fa65b604f81e24aca61c337367ae031bfe7b6936934de7749d72e",
  "note": "ba51a6344ca1ae726edd3991d01d5a2fd85e49e5fbb7b183338235b96bfbe3dd",
  "weekly": "4f8b70b29b6f4205c29aef237b1a4a0c7db19dce81768c23bb390f13ef2ae0ea",
  "workflow": "8b6e8fce9104ec459e6ccc8930549b7e08d5713b2926de40b3fce8fdd865df71",
};

test("the vendored 0.25.0 schema is the published one", async () => {
  const { folder } = await published0250();
  assert.equal(await read("tests/fixtures/brain-0.25.0.schema.json"), await readFile(join(folder, "spec", "schemas", "brain.schema.json"), "utf8"));
});

const part84 = async (): Promise<string> => { const spec = await read("spec/skills-delivery.md"); return spec.slice(spec.indexOf("### 8.4 "), spec.indexOf("\n## 9. ")); };

test("each rule of brain.json that isn't 0.25.0's is declared as it reads today, with a setting that goes and comes back", async () => {
  const older = await olderSchema();
  const today = JSON.parse(await read("spec/schemas/brain.schema.json"));
  assert.deepEqual(refusable(older, today), DIFFERENCES.map(({ at, now }) => ({ at, now })), "0.25.0's schema and today's differ here: add each to DIFFERENCES, its setting to ADDED_SINCE_0_25_0 in src/lib/added-settings.ts, and a row to skills-delivery §8.4");
  const part = await part84();
  for (const { path } of ADDED_SINCE_0_25_0) assert.ok(part.includes(`\`${path}\``), path);
  for (const { path, example } of DIFFERENCES) {
    assert.ok(ADDED_SINCE_0_25_0.some((added) => added.path === path), path);
    const config = JSON.parse(await read("templates/brain/brain.json"));
    example(config);
    goesAndComesBack(older, today, ADDED_SINCE_0_25_0, config);
  }
});

test("any change of a rule is seen: a name's pattern, a limit, a type, open keys, a new key, a value, a rule no one thought of; a description isn't one", async () => {
  const older = await olderSchema();
  const settings = "/properties/settings/properties";
  const changes: Array<[string, (schema: any) => void]> = [
    [`${settings}/switches/propertyNames/pattern`, ({ properties: { settings: { properties } } }) => { properties.switches.propertyNames.pattern = properties.switches.propertyNames.pattern.replace("(gmail", "(notion-edits|gmail"); }],
    ["/properties/budgets/properties/ingest_max_notes/maximum", (schema) => { schema.properties.budgets.properties.ingest_max_notes.maximum = 40; }],
    [`${settings}/weekly/properties/minutes/type`, (schema) => { schema.properties.settings.properties.weekly.properties.minutes.type = ["integer", "string"]; }],
    ["/properties/settings/additionalProperties", (schema) => { schema.properties.settings.additionalProperties = true; }],
    [`${settings}/notion_edits`, (schema) => { schema.properties.settings.properties.notion_edits = { type: "boolean" }; }],
    ["/properties/databases/items/properties/app/enum", (schema) => { schema.properties.databases.items.properties.app.enum.push("synthetic"); }],
    ["/properties/databases/items/required", (schema) => { schema.properties.databases.items.required.pop(); }],
    ["/properties/settings/unevaluatedProperties", (schema) => { schema.properties.settings.unevaluatedProperties = false; }],
    [`${settings}/title`, (schema) => { schema.properties.settings.properties.title = { type: "string" }; }],
  ];
  for (const [at, change] of changes) {
    const today = structuredClone(older);
    change(today);
    assert.deepEqual(refusable(older, today).map((difference) => difference.at), [at]);
  }
  const described = structuredClone(older);
  described.properties.settings.description = "Other words.";
  assert.deepEqual(refusable(older, described), []);
});

test("a switch, a limit and a table's named fields go so that 0.25.0 takes the file, and come back whole", async () => {
  const older = await olderSchema();
  const template = async () => JSON.parse(await read("templates/brain/brain.json"));
  const switches = structuredClone(older);
  switches.properties.settings.properties.switches.propertyNames.pattern = "^(gmail|notion-edits)$";
  const switched = await template();
  switched.settings.switches = { gmail: "on", "notion-edits": "on" };
  goesAndComesBack(older, switches, [{ path: "settings.switches.notion-edits" }], switched);

  const limits = structuredClone(older);
  limits.properties.budgets.properties.ingest_max_notes.maximum = 40;
  const limited = await template();
  limited.budgets = { ...limited.budgets, ingest_max_notes: 30 };
  goesAndComesBack(older, limits, [{ path: "budgets.ingest_max_notes" }], limited);

  const { today, config } = await namedFields();
  goesAndComesBack(older, today, NAMED_FIELDS, config);
  assert.deepEqual((takeOutSettings(config, NAMED_FIELDS).config.databases as unknown[])[0], { name: "orders", title: "Orders", app: "notion", id: "0".repeat(32), area: "area-2m7c4h8n", purpose: "What is due.", write: "no", state: "known" });
});

const NAMED_FIELDS: readonly AddedSetting[] = [{ path: "databases[].fields", also: { state: "known", map: null, never: null, check: null } }];
async function namedFields() {
  const today = await olderSchema();
  today.properties.databases.items.properties.fields = { type: "array", minItems: 1, items: { type: "string" } };
  today.properties.databases.items.allOf.push({ if: { properties: { state: { enum: ["source", "reference"] } } }, else: { not: { required: ["fields"] } } });
  const config = JSON.parse(await read("templates/brain/brain.json"));
  config.databases = [{ name: "orders", title: "Orders", app: "notion", id: "0".repeat(32), area: "area-2m7c4h8n", purpose: "What is due.", write: "no", state: "reference", map: { title: { name: "Name", id: "title" } }, fields: ["Name", "Due"] }];
  return { today, config };
}

test("a key that 0.26.0 no longer takes needs no step back, since no file of 0.26.0 holds it; where any key is allowed it does", async () => {
  const older = await olderSchema();
  const closed = structuredClone(older);
  delete closed.properties.notion.properties.databases.properties.capture_inbox;
  assert.deepEqual(refusable(older, closed), []);
  const open = structuredClone(closed);
  open.properties.notion.properties.databases.additionalProperties = true;
  assert.ok(refusable(older, open).some(({ at }) => at.endsWith("/capture_inbox")));
});

test("what can't go back waits and is named, and a value changed meanwhile stays", async () => {
  const { today, config } = await namedFields();
  const taken = takeOutSettings(config, NAMED_FIELDS);
  const gone = structuredClone(taken.config) as any;
  gone.databases = [];
  assert.deepEqual(putSettingsBack(gone, taken.settings, accepts(today)), { config: gone, waiting: taken.settings, newer: [] });
  const ignored = structuredClone(taken.config) as any;
  ignored.databases[0].state = "ignored";
  assert.deepEqual(putSettingsBack(ignored, taken.settings, accepts(today)), { config: ignored, waiting: taken.settings, newer: [] }, "the fields don't fit the state chosen since, so they wait");
  const loose = { config: { settings: {}, databases: [{ name: "orders", state: "ignored" }] }, kept: [{ path: "databases[orders].fields", value: ["Name"], also: [{ path: "databases[orders].state", value: "reference", now: "known" }] }] };
  const partly = putSettingsBack(loose.config, loose.kept, () => true);
  assert.deepEqual([partly.config.databases, partly.newer], [[{ name: "orders", state: "ignored", fields: ["Name"] }], ["databases[orders].state"]], "a neighbour changed since keeps its value, and is named");
  const stored = JSON.parse(await read("templates/brain/brain.json"));
  stored.settings.language = "en";
  assert.deepEqual(putSettingsBack(stored, [{ path: "settings.language", value: "es" }]), { config: stored, waiting: [], newer: ["settings.language"] });
  const refused = { path: "settings.no_such_key", value: 1 };
  const kept = putSettingsBack(JSON.parse(await read("templates/brain/brain.json")), [refused, { path: "settings.language", value: "es" }]);
  assert.deepEqual([kept.waiting, (kept.config.settings as any).language], [[refused], "es"], "one that can't go back holds no other");
});

test("a stored file 0.25.0 also reads keeps its schema's rules, or the change is declared as it reads today", async () => {
  const part = await part84();
  for (const [name, hash] of Object.entries(STORED_AT_0_25_0)) {
    const now = hashOf(await read(`spec/schemas/${name}.schema.json`));
    assert.equal(now, CHANGED_SINCE[name] ?? hash, `${name}.schema.json changed: say in skills-delivery §8.4 what 0.25.0 does with it and what the step takes back, then put its hash in CHANGED_SINCE`);
    if (CHANGED_SINCE[name] !== undefined) assert.ok(part.includes(`\`${name}.schema.json\``), name);
  }
  const record = JSON.parse(await read("spec/schemas/migration-record.schema.json"));
  record.$defs.input.properties.more = { type: "string" };
  assert.notEqual(hashOf(JSON.stringify(record)), CHANGED_SINCE["migration-record"]);
});

test("every step of 0.26.0's Notion migration says what going back to 0.25.0 does with it", async () => {
  const folder = join(ROOT, "notion", "migrations");
  const files = (await readdir(folder)).filter((name) => /^\d{4}-/.test(name) && Number(name.slice(0, 4)) >= 36);
  assert.equal(files.length, 1, "0.26.0 has one Notion migration");
  const steps = (await readFile(join(folder, files[0]!), "utf8")).split(/^(?=### [A-Z]\d+ · )/m).slice(1).map((step) => step.split(/^## /m)[0]!);
  assert.ok(steps.length >= 19, String(steps.length));
  for (const step of steps) {
    const lines = step.match(/^\*\*Back to 0\.25\.0:\*\* .*$/gm) ?? [];
    assert.equal(lines.length, 1, step.split("\n")[0]);
    assert.match(lines[0]!, /^\*\*Back to 0\.25\.0:\*\* (?:undone|stays: .+|instead: .+)[.,: ]?/, step.split("\n")[0]);
  }
});

const RANGE = ">=0.25.0 <0.27.0";
const ranged = (manifest: { cli: string }) => { manifest.cli = RANGE; };
const readJson = async (brain: string, path: string) => JSON.parse(await readFile(join(brain, path), "utf8"));
const saveAll = async (brain: string, message = "mine") => { await git(brain, ["add", "--all"]); await git(brain, ["commit", "-q", "--allow-empty", "-m", message]); };
const setConfig = async (brain: string, change: (config: any) => void) => {
  const config = await readJson(brain, "brain.json");
  change(config);
  await writeFile(join(brain, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
};
const productFiles = async (brain: string, commit = "HEAD") => (await git(brain, ["ls-tree", "-r", commit, "--", ...TREES, ".claude/agents", ".agents/write-path.md", "AGENTS.md", "skills.lock.json", "brain.json"])).trim();

async function hookRuns(context: TestContext, home: string, real: boolean) {
  const saved = process.env.PATH;
  context.after(() => { process.env.PATH = saved; });
  process.env.PATH = (await brainOnPath(home)).PATH;
  if (!real) await writeFile(join(home, "bin", "brain"), "#!/bin/sh\nexit 0\n");
}

async function world(context: TestContext, realHook = false) {
  const home = await temp(context);
  await hookRuns(context, home, realHook);
  const older = await productRoot(context, await snapshotCopy(context, "a", ranged), "0.25.0");
  const newer = await productRoot(context, await snapshotCopy(context, "b", ranged), "0.26.0");
  const template = join(newer, "templates/brain/AGENTS.md");
  await writeFile(template, (await readFile(template, "utf8")).replace("<!-- ultimate-brain:rules:end -->", "A rule only 0.26.0 has.\n\n<!-- ultimate-brain:rules:end -->"));
  if (!realHook) await writeFile(join(newer, "templates/brain/.agents/write-path.md"), "# Only 0.26.0's\n");
  const brain = await initBrain(context, older, home);
  await setConfig(brain, (config) => { config.notion.tasks.properties.agent = "Agent"; delete config.settings.notion_edits; });
  await run(["upgrade", "--brain", brain, "--now", "2027-01-09T09:00:00Z", "--json"], { product: older, home });
  await saveAll(brain, "on 0.25.0");
  const cli = (product: string) => (...args: string[]) => run([...args, "--brain", brain, "--json"], { product, home });
  const at = (product: string, version: string) => ({ brain: { root: brain, config: {} as Record<string, unknown> }, product: { root: product, version, source: false }, home, now: new Date(LATER), dryRun: false });
  return { home, brain, older, newer, old: cli(older), now: cli(newer), input: async () => { const input = at(newer, "0.26.0"); input.brain.config = await readJson(brain, "brain.json"); return input; } };
}

async function forward(w: Awaited<ReturnType<typeof world>>) {
  const upgraded = await w.now("upgrade", "--now", NOW);
  assert.equal(upgraded.code, 0, upgraded.stdout);
}

test("forward, used, back, used and forward again: the product's files go back and everything of the user's stays", async (context) => {
  const w = await world(context);
  const before = await productFiles(w.brain);
  await forward(w);
  assert.notEqual(await productFiles(w.brain), before);
  await w.now("log", "ingest", "-", "notes=1", "--now", NOW);
  await writeFile(join(w.brain, "AGENTS.md"), `${await readFile(join(w.brain, "AGENTS.md"), "utf8")}\n- My own rule.\n`);
  await mkdir(join(w.brain, "docs"), { recursive: true });
  await writeFile(join(w.brain, "docs", "mine.txt"), "kept\n");
  await saveAll(w.brain);
  const logBefore = await readFile(join(w.brain, "log/2027-01.md"), "utf8");

  const dry = await w.now("upgrade", "--back", "--dry-run", "--now", LATER);
  assert.equal(dry.code, 0, dry.stdout);
  assert.equal((await git(w.brain, ["status", "--porcelain"])).trim(), "");
  assert.equal((await readJson(w.brain, "skills.lock.json")).installed_by, "0.26.0");

  const back = await w.now("upgrade", "--back", "--now", LATER);
  assert.equal(back.code, 0, back.stdout);
  assert.deepEqual(back.json.data.files, dry.json.data.files);
  assert.deepEqual([back.json.data.from, back.json.data.to, back.json.data.already, back.json.data.settings], ["0.26.0", "0.25.0", false, []]);
  assert.match(back.json.data.next.join("\n"), /sentina-pcs@0\.25\.0[^]*brain upgrade --brain \. and brain index --brain \./);
  const agents = await readFile(join(w.brain, "AGENTS.md"), "utf8");
  assert.match(agents, /\n- My own rule\.\n$/);
  assert.doesNotMatch(agents, /A rule only 0\.26\.0 has/);
  const without = (listing: string) => listing.split("\n").filter((line) => !line.endsWith("\tAGENTS.md")).join("\n");
  assert.equal(without(await productFiles(w.brain)), without(before));
  assert.equal(await readFile(join(w.brain, "docs", "mine.txt"), "utf8"), "kept\n");
  assert.ok((await readFile(join(w.brain, "log/2027-01.md"), "utf8")).startsWith(logBefore));
  assert.match(await readFile(join(w.brain, "log/2027-01.md"), "utf8"), /upgrade - "0\.25\.0" files=\d+ back_from=0\.26\.0/);
  assert.equal((await git(w.brain, ["log", "-1", "--format=%s"])).trim(), "upgrade: ultimate brain 0.25.0, skills ultimate-brain-skills 1.0.0");
  assert.equal(JSON.parse(await git(w.brain, ["show", "HEAD:skills.lock.json"])).installed_by, "0.25.0");
  assert.equal((await git(w.brain, ["status", "--porcelain"])).trim(), "");
  for (const tree of TREES) assert.deepEqual((await readdir(join(w.brain, tree))).sort(), ["brain-apply", "brain-old", "brain-query"]);

  const again = await w.now("upgrade", "--back", "--now", LATER);
  assert.equal(again.json.data.already, true);
  assert.ok(again.json.data.next.length > 0);

  const older = await w.old("upgrade", "--now", LATER);
  assert.equal(older.code, 0, older.stdout);
  assert.deepEqual(older.json.data.files, []);
  assert.equal((await w.old("lint")).json.data.issues.filter((issue: { severity: string }) => issue.severity === "error").length, 0);
  await w.old("log", "ingest", "-", "notes=2", "--now", LATER);
  await saveAll(w.brain, "used on 0.25.0");
  await forward(w);
  assert.equal((await readJson(w.brain, "skills.lock.json")).installed_by, "0.26.0");
  assert.match(await readFile(join(w.brain, "AGENTS.md"), "utf8"), /A rule only 0\.26\.0 has[^]*\n- My own rule\.\n$/);
  const secondBack = await w.now("upgrade", "--back", "--now", LATER);
  assert.equal(secondBack.json.data.to, "0.25.0", secondBack.stdout);
});

test("reverting the upgrade's commit conflicts on the log once anything was logged after it, and keeping the log ends it", async (context) => {
  const w = await world(context);
  await forward(w);
  const upgrade = (await git(w.brain, ["rev-parse", "HEAD"])).trim();
  await w.now("log", "ingest", "-", "notes=1", "--now", NOW);
  await saveAll(w.brain);
  await assert.rejects(git(w.brain, ["revert", "--no-edit", upgrade]), /./);
  assert.equal((await git(w.brain, ["diff", "--name-only", "--diff-filter=U"])).trim(), "log/2027-01.md");
  await git(w.brain, ["checkout", "--ours", "--", "log"]);
  await git(w.brain, ["add", "log"]);
  await git(w.brain, ["-c", "core.editor=true", "revert", "--continue"]);
  assert.equal((await readJson(w.brain, "skills.lock.json")).installed_by, "0.25.0");
  assert.match(await readFile(join(w.brain, "log/2027-01.md"), "utf8"), / ingest - "" notes=1/);
});

test("what waits is named at once, with nothing written: Notion's changes, the task field's name and a skill you changed", async (context) => {
  const w = await world(context);
  await forward(w);
  await setConfig(w.brain, (config) => { config.notion.template_version = "0036"; config.notion.tasks.properties.agent = "Who does it"; });
  for (const tree of TREES) await writeFile(join(w.brain, tree, "brain-apply", "SKILL.md"), "mine\n");
  await saveAll(w.brain);
  const head = await git(w.brain, ["rev-parse", "HEAD"]);
  for (const extra of [[], ["--dry-run"]]) {
    const stopped = await w.now("upgrade", "--back", ...extra);
    assert.equal(stopped.code, 5, stopped.stdout);
    assert.equal(stopped.json.error.code, "UPGRADE_NEEDS_YOU");
    assert.deepEqual(stopped.json.error.details.items.map((item: { kind: string }) => item.kind), ["notion_migration", "agent_field", "edited"]);
  }
  assert.equal(await git(w.brain, ["rev-parse", "HEAD"]), head);
  assert.equal((await git(w.brain, ["status", "--porcelain"])).trim(), "");
});

test("the record of migration 0036 waits until its outcome is undone, whatever the template version says", async (context) => {
  const w = await world(context);
  await forward(w);
  const record = (outcome: string | null) => ({ format: 1, migration: "0036", file: "0036-x.md", from: "0035", started: NOW, ended: outcome === null ? null : NOW, outcome, steps: [{ n: 1, what: "Add To review", who: "agent", target: "synthetic", before: null, undo: { by: "agent", how: "Take it out" }, state: "done", at: NOW }] });
  await mkdir(join(w.brain, "_migrations"), { recursive: true });
  for (const [outcome, code] of [[null, 5], ["applied", 5], ["undone", 0]] as const) {
    await writeFile(join(w.brain, "_migrations/0036.json"), `${JSON.stringify(record(outcome), null, 2)}\n`);
    await saveAll(w.brain);
    const back = await w.now("upgrade", "--back", "--dry-run");
    assert.equal(back.code, code, `${outcome}: ${back.stdout}`);
  }
});

test("it refuses where there is no 0.25.0 to go back to, and other options beside it", async (context) => {
  const w = await world(context);
  const early = await w.old("upgrade", "--back");
  assert.deepEqual([early.json.error.code, early.json.error.details.reason], ["BACK_NOT_POSSIBLE", "not_after"]);
  const fresh = await initBrain(context, w.newer, w.home);
  const never = await run(["upgrade", "--back", "--brain", fresh, "--json"], { product: w.newer, home: w.home });
  assert.deepEqual([never.code, never.json.error.code, never.json.error.details.reason], [5, "BACK_NOT_POSSIBLE", "never_there"]);
  for (const extra of [["--anyway"], ["--claude-memory", "off"]]) assert.equal((await w.now("upgrade", "--back", ...extra)).json.error.code, "USAGE");
});

test("a skill of the user's own, and their version of a product skill, aren't touched", async (context) => {
  const w = await world(context);
  await forward(w);
  for (const tree of TREES) {
    await mkdir(join(w.brain, tree, "my-skill"), { recursive: true });
    await writeFile(join(w.brain, tree, "my-skill", "SKILL.md"), "---\nname: my-skill\ndescription: Mine.\n---\n\nMine.\n");
    await writeFile(join(w.brain, tree, "brain-apply", "SKILL.md"), "---\nname: brain-apply\ndescription: Mine.\nmetadata:\n  replaces: brain-apply\n  baseline: none\n---\n\nMine.\n");
  }
  await saveAll(w.brain);
  const own = async () => git(w.brain, ["ls-tree", "-r", "HEAD", "--", ...TREES.flatMap((tree) => [`${tree}/my-skill`, `${tree}/brain-apply`])]);
  const before = await own();
  const back = await w.now("upgrade", "--back");
  assert.equal(back.code, 0, back.stdout);
  assert.equal(await own(), before);
});

test("the words of your briefs' lines are taken out, and the pages where you wrote are named", async (context) => {
  const w = await world(context);
  await forward(w);
  await mkdir(join(w.brain, "areas"), { recursive: true });
  const path = join(w.brain, "areas", "clients.md");
  const note = await read("tests/fixtures/brain-acme/areas/clients.md");
  await writeFile(path, note.replace(/\n---\n/, "\nnotion_published:\n  \"@content\": 0123456789abcdef\n  \"@lines\":\n    Brief: 0123456789ab +ba9876543210\n---\n"));
  await saveAll(w.brain);
  const input = await w.input();
  const back = await stepBack(input);
  assert.deepEqual(back.your_lines.map(({ title }) => title), ["Clients"]);
  const text = await readFile(path, "utf8");
  assert.doesNotMatch(text, /@lines/);
  assert.match(text, /@content/);
});

for (const language of ["en", "es"] as const) test(`each week's row that 0.25.0 can write over what you typed is named before it does: ${language}`, async (context) => {
  const w = await world(context);
  await forward(w);
  await setConfig(w.brain, (config) => { config.settings.language = language; });
  for (const part of ["reports", "_weekly", "_proposals"]) await cp(join(ROOT, "tests/fixtures/weekly-row-0.24.0", language, part), join(w.brain, part), { recursive: true });
  for (const { path, ...attributes } of [note({ id: "dec-2p9f6h1r", type: "decision", title: "Launch in March", date: "2026-11-04" }), note({ id: "per-3h8w2n6c", type: "person", title: "Lena Hart", aliases: ["Lena", "Lena"] })]) {
    await mkdir(join(w.brain, dirname(path)), { recursive: true });
    await writeFile(join(w.brain, path), `---\n${Object.entries(attributes).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join("\n")}\n---\n\nSynthetic.\n`);
  }
  const week = "2026-W46";
  const report = join(w.brain, "reports/2026-11-09-weekly-review.md");
  const proposal = join(w.brain, "_proposals", (await readdir(join(w.brain, "_proposals"))).find((name) => name.startsWith("2026-11-09-"))!);
  const record = async (text: string, content: string) => writeFile(report, (await readFile(report, "utf8")).replace(/ {2}"@content": .+\n(?: {2}"@(?:row_text|carried)": .+\n| {2}"@lines":\n(?: {4}.+\n)+)*/, `  "@content": ${content}\n  "@row_text": ${text}\n  "@carried": prp-3k8m2q5v\n  "@lines":\n    Week: 0123456789ab +ba9876543210\n`));
  const row = async () => {
    const workspace = await Workspace.open((await w.input()).brain);
    return rowToWrite(workspace, workspace.notes.find((note) => note.attributes.week === week)!) as RowToWrite;
  };
  const carriedTo = async (next: string | null) => {
    const path = join(w.brain, "_weekly/state.json");
    const state = JSON.parse(await readFile(path, "utf8"));
    state.weeks[week].carried_to = next;
    await writeFile(path, `${JSON.stringify(state, null, 2)}\n`);
  };
  const human = (...args: string[]) => run(["upgrade", "--back", ...args, "--brain", w.brain, "--now", NOW], { product: w.newer, home: w.home });
  const named = async (now = NOW) => (await stepBack({ ...await w.input(), now: new Date(now), dryRun: true })).weekly_rows.map(({ week, at }) => [week, at]);

  await record("sha256:earlier", "sha256:earlier");
  await carriedTo("2026-W47");
  assert.deepEqual(await named(), [[week, "next_publish"]], "its page still waits for the text of today");
  const { text, hash } = await row();
  await record(text, hash);
  assert.equal((await row()).same, true);
  assert.deepEqual(await named(), [], "its items went on to the next week, and its page is up to date");
  assert.deepEqual(await named("2026-11-11T09:00:00Z"), [[week, "next_change"]], "this week can be run again");
  await carriedTo(null);
  assert.deepEqual(await named(), [[week, "next_change"]], "its open item moves to the next week");
  const waiting = await readFile(proposal, "utf8");
  await writeFile(proposal, waiting.replace("status: pending", "status: rejected\ndecided_on: 2026-11-10"));
  const settled = await row();
  await record(settled.text, settled.hash);
  assert.deepEqual(await named(), [], "nothing of it is open");
  await writeFile(proposal, waiting);
  await record(text, hash);
  await saveAll(w.brain);

  const title = language === "es" ? "Semana del 9 nov 2026" : "Week of 9 Nov 2026";
  const says = language === "es"
    ? new RegExp(`La 0\\.25\\.0 puede escribir entera la página de estas revisiones semanales: ${title}\\..+copia en otro sitio todo lo tuyo`)
    : new RegExp(`0\\.25\\.0 can write the page of these weekly reviews whole: ${title}\\..+copy everything of yours on those pages`);
  const saysWhatGoes = language === "es" ? /Un punto que pasa a la semana siguiente o sale de la revisión se va entonces de la página con su marca y su nota.+copia en otro sitio todo lo tuyo de esas páginas: las marcas sin enviar, las notas y las líneas\./ : /An item that moves or leaves the review then goes from the page with its tick and its note.+copy everything of yours on those pages somewhere else: ticks not yet sent, notes and lines\./;
  await setConfig(w.brain, (config) => { config.notion.template_version = "0036"; });
  await saveAll(w.brain);
  for (const dryRun of [["--dry-run"], []]) {
    const stopped = await w.now("upgrade", "--back", ...dryRun);
    assert.deepEqual([stopped.code, stopped.json.error.code, stopped.json.error.details.items.map((one: { kind: string }) => one.kind)], [5, "UPGRADE_NEEDS_YOU", ["notion_migration"]]);
    assert.deepEqual(stopped.json.error.details.weekly_rows.map((one: { title: string; at: string }) => [one.title, one.at]), [[title, "next_change"]], "also while Notion's changes wait");
    const told = (await human(...dryRun)).stderr;
    assert.match(told, says);
    assert.match(told, saysWhatGoes);
  }
  await setConfig(w.brain, (config) => { config.notion.template_version = "0035"; });
  await saveAll(w.brain);
  const dry = await w.now("upgrade", "--back", "--dry-run");
  assert.deepEqual(dry.json.data.weekly_rows.map((one: { title: string; at: string }) => [one.title, one.at]), [[title, "next_change"]]);
  assert.match(await readFile(report, "utf8"), /@lines/, "a dry run writes nothing");
  assert.match((await human("--dry-run")).stdout, says);
  const back = await human();
  assert.equal(back.code, 0, back.stdout);
  assert.match(back.stdout, says);
  const after = await readFile(report, "utf8");
  assert.doesNotMatch(after, /@lines/);
  assert.match(after, /"@carried": prp-3k8m2q5v/);
  await writeFile(report, after.replace(/"@carried": .+/, '"@lines":\n    Week: 0123456789ab'));
  await saveAll(w.brain);
  await stepBack(await w.input());
  assert.match(await readFile(report, "utf8"), /"@carried": ""\n/, "a move that waits can still be brought along later");
  assert.match((await human()).stdout, says, "and again when the brain is already back");
});

test("the week's row is declared with what goes, what stays and what 0.25.0 writes over", async () => {
  const declared = (await part84()).split("\n").find((line) => line.startsWith("| CC-769 |"))!;
  for (const word of ["`@lines`", "`@carried`", "`weekly_rows`"]) assert.ok(declared.includes(word), word);
});

test("what you left without a place is declared, and stays as it is through a step back and the next upgrade", async (context) => {
  assert.match((await part84()).split("\n").find((line) => line.startsWith("| CC-778 |"))!, /`_assistant\/places\.json`.*all stay/);
  const w = await world(context);
  await forward(w);
  const file = join(w.brain, "_assistant", "places.json");
  const kept = `${JSON.stringify({ version: 1, left: [{ key: "no_area:src-aaaaaaa1", at: "2027-01-10T09:00:00Z" }] }, null, 2)}\n`;
  await mkdir(join(w.brain, "_assistant"), { recursive: true });
  await writeFile(file, kept);
  await saveAll(w.brain);
  await stepBack(await w.input());
  assert.equal(await readFile(file, "utf8"), kept);
  assert.equal((await w.old("lint")).code, 0);
  await forward(w);
  assert.equal(await readFile(file, "utf8"), kept);
});

test("the processes you approved are declared, and stay as they are through a step back and the next upgrade", async (context) => {
  assert.match((await part84()).split("\n").find((line) => line.startsWith("| CC-780 |"))!, /`_assistant\/processes\/`.*all stay/);
  const w = await world(context);
  await forward(w);
  const page = "7b000000000040008000000000000001";
  const file = join(w.brain, "_assistant", "processes", `${page}.json`);
  const kept = `${JSON.stringify({ version: 1, page, title: "Monthly report", description: "", markdown: "Use the template", approved: { at: "2027-03-03T10:00:00Z", statement: "Yes" } }, null, 2)}\n`;
  await mkdir(join(w.brain, "_assistant", "processes"), { recursive: true });
  await writeFile(file, kept);
  await saveAll(w.brain);
  await stepBack(await w.input());
  assert.equal(await readFile(file, "utf8"), kept);
  assert.equal((await w.old("lint")).code, 0);
  await forward(w);
  assert.equal(await readFile(file, "utf8"), kept);
});

test("the step takes out what an edit in Notion needs to come in, so after the next upgrade the first plan asks again", async (context) => {
  const w = await world(context);
  await forward(w);
  await setConfig(w.brain, (config) => { config.settings.notion_edits = true; });
  const file = join(w.brain, "_assistant", "taken-in.json");
  const kept = { version: 1, waiting: [], left: [], taken: [{ n: 1, notes: [], linked: [], edits: ["prp-2a3b4c5d"] }] };
  await mkdir(join(w.brain, "_assistant"), { recursive: true });
  await writeFile(file, `${JSON.stringify({ ...kept, queued: ["prp-3a3b4c5d"], edits_from: { on: "2027-01-10T09:00:00Z", asked: true } }, null, 2)}\n`);
  await saveAll(w.brain);
  await stepBack(await w.input());
  assert.deepEqual(JSON.parse(await readFile(file, "utf8")), kept);
  await forward(w);
  assert.equal((await readJson(w.brain, "brain.json")).settings.notion_edits, true);
});

test("a declared setting is taken out, 0.25.0's schema accepts the file, and the next upgrade puts it back", async (context) => {
  const w = await world(context);
  await forward(w);
  await setConfig(w.brain, (config) => { config.settings.language = "es"; config.notion.review_sections = true; });
  await saveAll(w.brain);
  const kept = await readJson(w.brain, "brain.json");
  const added: AddedSetting[] = [{ path: "settings.language" }];
  const back = await stepBack({ ...await w.input(), added });
  assert.deepEqual(back.settings, [{ path: "settings.language", value: "es" }]);
  const after = await readJson(w.brain, "brain.json");
  assert.equal(after.settings.language, undefined);
  assert.ok(accepts(await olderSchema())(after));
  assert.deepEqual(await readJson(w.brain, KEPT_SETTINGS), { format: 1, from: "0.26.0", to: "0.25.0", settings: back.settings });
  await forward(w);
  assert.equal((await readJson(w.brain, "brain.json")).settings.language, kept.settings.language);
  assert.equal(existsSync(join(w.brain, KEPT_SETTINGS)), false);
  assert.equal((await git(w.brain, ["status", "--porcelain"])).trim(), "");
});

test("what can't go back is named by the upgrade and stays in its file, also through a second step back", async (context) => {
  const w = await world(context);
  await forward(w);
  await setConfig(w.brain, (config) => { config.settings.language = "en"; });
  await saveAll(w.brain);
  await stepBack({ ...await w.input(), added: [{ path: "settings.language" }] });
  const kept = await readJson(w.brain, KEPT_SETTINGS);
  kept.settings.push({ path: "settings.no_such_key", value: 1 });
  await writeFile(join(w.brain, KEPT_SETTINGS), `${JSON.stringify(kept, null, 2)}\n`);
  await saveAll(w.brain);
  const upgraded = await w.now("upgrade", "--now", NOW);
  assert.equal(upgraded.code, 0, upgraded.stdout);
  assert.match(upgraded.json.warnings.find((warning: { code: string }) => warning.code === "SETTINGS_NOT_PUT_BACK").message, /settings\.no_such_key[^]*_back\/settings\.json/);
  assert.equal((await readJson(w.brain, "brain.json")).settings.language, "en");
  assert.deepEqual((await readJson(w.brain, KEPT_SETTINGS)).settings, [{ path: "settings.no_such_key", value: 1 }]);
  await stepBack({ ...await w.input(), added: [{ path: "settings.language" }] });
  assert.deepEqual((await readJson(w.brain, KEPT_SETTINGS)).settings, [{ path: "settings.no_such_key", value: 1 }, { path: "settings.language", value: "en" }]);
});

test("a settings file of the step that can't be read is never written over", async (context) => {
  const w = await world(context);
  await forward(w);
  await mkdir(join(w.brain, "_back"));
  await writeFile(join(w.brain, KEPT_SETTINGS), "mine\n");
  await saveAll(w.brain);
  const stopped = await w.now("upgrade", "--back");
  assert.deepEqual(stopped.json.error?.details.items.map((item: { kind: string }) => item.kind), ["kept_settings"], stopped.stdout);
  assert.equal(await readFile(join(w.brain, KEPT_SETTINGS), "utf8"), "mine\n");
  const upgraded = await w.now("upgrade", "--now", LATER);
  assert.ok(upgraded.json.data.files !== undefined && upgraded.json.warnings.some((warning: { code: string }) => warning.code === "SETTINGS_NOT_PUT_BACK"), upgraded.stdout);
});

test("nothing a person wrote under the name of a skill 0.26.0 retired is written over or removed", async (context) => {
  const mine = "---\nname: brain-old\ndescription: Mine.\n---\n\nMY WORDS\n";
  const cases: Array<[string, Record<string, string>]> = [
    ["name_taken", { "brain-old/SKILL.md": mine }],
    ["name_taken", { "my-folder/SKILL.md": mine }],
    ["added_file", { "brain-old/my-notes.md": "MY WORDS\n" }],
    ["added_file", { "brain-query/my-notes.md": "MY WORDS\n" }],
    ["added_file", { "brain-new/my-notes.md": "MY WORDS\n" }],
  ];
  const w = await world(context);
  await forward(w);
  const start = (await git(w.brain, ["rev-parse", "HEAD"])).trim();
  for (const trees of [TREES, TREES.slice(1)]) for (const [kind, files] of cases) {
    await git(w.brain, ["reset", "-q", "--hard", start]);
    await git(w.brain, ["clean", "-qfd"]);
    for (const tree of trees) for (const [path, text] of Object.entries(files)) {
      await mkdir(join(w.brain, tree, path, ".."), { recursive: true });
      await writeFile(join(w.brain, tree, path), text);
    }
    await saveAll(w.brain);
    const head = (await git(w.brain, ["rev-parse", "HEAD"])).trim();
    for (const extra of [["--dry-run"], []]) {
      const stopped = await w.now("upgrade", "--back", ...extra);
      assert.equal(stopped.json.error?.code, "UPGRADE_NEEDS_YOU", `${Object.keys(files)[0]}: ${stopped.stdout}`);
      assert.deepEqual(stopped.json.error.details.items.map((item: { kind: string }) => item.kind), [kind]);
      assert.deepEqual(stopped.json.error.details.items[0].paths, trees.map((tree) => `${tree}/${Object.keys(files)[0]}`));
    }
    assert.equal((await git(w.brain, ["rev-parse", "HEAD"])).trim(), head);
    assert.equal((await git(w.brain, ["status", "--porcelain"])).trim(), "");
  }
});

test("a brain already back is looked at again: what 0.26.0 left since waits or is taken out", async (context) => {
  const w = await world(context);
  await forward(w);
  assert.equal((await w.now("upgrade", "--back")).code, 0);
  await setConfig(w.brain, (config) => { config.settings.language = "es"; });
  await saveAll(w.brain);
  const again = await stepBack({ ...await w.input(), added: [{ path: "settings.language" }] });
  assert.deepEqual([again.already, again.settings, again.files.map(({ path }) => path)], [false, [{ path: "settings.language", value: "es" }], [KEPT_SETTINGS, "brain.json"]]);
  assert.equal((await stepBack({ ...await w.input(), added: [{ path: "settings.language" }] })).already, true);
  await setConfig(w.brain, (config) => { config.notion.template_version = "0036"; config.notion.tasks.properties.agent = "Who does it"; });
  await saveAll(w.brain);
  const stopped = await w.now("upgrade", "--back");
  assert.deepEqual(stopped.json.error?.details.items.map((item: { kind: string }) => item.kind), ["notion_migration", "agent_field"], stopped.stdout);
});

test("a deleted key fact that waits for an answer is answered first, and one with a yes is applied first: 0.25.0 refuses that yes", async (context) => {
  const w = await world(context);
  await forward(w);
  const example = (await read("spec/examples/valid/proposal-notion-correction.md")).replaceAll("\r\n", "\n");
  await mkdir(join(w.brain, "_proposals"), { recursive: true });
  const path = join(w.brain, "_proposals", "2027-01-10-key-fact.md");
  const write = async (field: string, after: string, decision = "") => {
    await writeFile(path, (decision === "" ? example : example.replace(/^status: pending$/m, `status: approved\ndecision:\n  action: approve\n  decided_at: ${decision}\n  decided_by: chat`)).replace(/^field: .*$/m, `field: ${field}`).replace(/^after: .*$/m, `after: ${after}`));
    await saveAll(w.brain);
  };
  for (const [field, after, waits] of [["facts.budget", "null", true], ["facts.budget", "80000 EUR", false], ["client", "null", false]] as const) {
    await write(field, after);
    const back = await w.now("upgrade", "--back", "--dry-run");
    assert.deepEqual((back.json.error?.details.items ?? []).map((item: { kind: string }) => item.kind), waits ? ["fact_deletion"] : [], back.stdout);
  }
  await write("facts.budget", "null", NOW);
  const agreed = await w.now("upgrade", "--back", "--dry-run");
  assert.deepEqual((agreed.json.error?.details.items ?? []).map((item: { kind: string }) => item.kind), ["fact_deletion"], agreed.stdout);
  assert.match(agreed.json.error.details.items[0].do, /brain apply --brain/);
});

test("a space with no record of the migration is told how to go back all the same", async (context) => {
  const w = await world(context);
  await forward(w);
  await setConfig(w.brain, (config) => { config.notion.template_version = "0036"; });
  await saveAll(w.brain);
  const stopped = await w.now("upgrade", "--back");
  assert.match(stopped.json.error.details.items[0].do, /no record[^]*0035/);
});

test("a way back that stopped halfway can be told from the migration, and the skill's body leads to it", async () => {
  const mark = "Go back to 0.25.0";
  const reference = await read("brain/brain-connect-notion/references/migration-record.md");
  const halfway = reference.slice(reference.indexOf("## One that stopped halfway"), reference.indexOf("## Back to 0.25.0"));
  assert.ok(halfway.includes(`"${mark}"`));
  const back = reference.slice(reference.indexOf("## Back to 0.25.0"));
  assert.ok(back.includes(`"what": "${mark}"`));
  const order = ["`{ \"outcome\": \"undone\"", "`brain upgrade --back --brain .`", "`weekly_rows`", "ticks not yet sent, notes", "Wait until they say", "Give its `next`"].map((part) => back.indexOf(part));
  assert.ok(order.every((at, index) => at > (order[index - 1] ?? 0)), `the person copies what is theirs before the line that installs 0.25.0: ${order}`);
  const files = await readdir(join(ROOT, "notion", "migrations"));
  assert.ok((await read(`notion/migrations/${files.find((name) => name.startsWith("0036-"))!}`)).includes(`"${mark}"`));
  assert.ok((await read("spec/cli/migration.md")).includes(`"${mark}"`));
  const body = (await read("brain/brain-connect-notion/SKILL.md")).split(/^---$/m).slice(2).join("---");
  assert.match(body, /take my brain back to 0\.25\.0[^\n]*references\/migration-record\.md/);
});

test("a step cut short can be recovered and run again", { skip: process.platform === "win32" ? "a commit hook that ends the process needs a POSIX shell" : false }, async (context) => {
  const w = await world(context);
  await forward(w);
  const head = await git(w.brain, ["rev-parse", "HEAD"]);
  const folder = join(w.brain, ".claude", "skills", "brain-apply");
  await chmod(folder, 0o555);
  context.after(() => chmod(folder, 0o755).catch(() => undefined));
  const cut = await w.now("upgrade", "--back", "--now", LATER);
  assert.notEqual(cut.code, 0, cut.stdout);
  await chmod(folder, 0o755);
  assert.equal(await git(w.brain, ["rev-parse", "HEAD"]), head);
  if ((await git(w.brain, ["status", "--porcelain"])).trim() !== "") assert.equal((await w.now("recover")).code, 0);
  const again = await w.now("upgrade", "--back", "--now", LATER);
  assert.equal(again.code, 0, again.stdout);
  assert.equal((await readJson(w.brain, "skills.lock.json")).installed_by, "0.25.0");
});

test("the brain's own commit check lets the step's commit through", async (context) => {
  const w = await world(context, true);
  await forward(w);
  const back = await w.now("upgrade", "--back", "--now", LATER);
  assert.equal(back.code, 0, back.stdout);
  assert.match(await readFile(join(w.brain, ".git/hooks/pre-commit"), "utf8"), /brain skills check/);
});

test("a linked folder goes back with 0.25.0's own upgrade", async (context) => {
  const w = await world(context);
  const linked = await temp(context, "step-back-linked-");
  await git(linked, ["init", "-q"]);
  const link = await run(["link", linked, "--brain", w.brain, "--json"], { product: w.older, home: w.home });
  assert.equal(link.code, 0, link.stdout);
  await saveAll(w.brain, "linked");
  const block = async () => readFile(join(linked, "AGENTS.md"), "utf8");
  const before = await block();
  await forward(w);
  await saveAll(w.brain);
  assert.equal((await w.now("upgrade", "--back", "--now", LATER)).code, 0);
  const older = await w.old("upgrade", "--now", LATER);
  assert.equal(older.code, 0, older.stdout);
  const relinked = await run(["link", linked, "--brain", w.brain, "--json"], { product: w.older, home: w.home });
  assert.equal(relinked.code, 0, relinked.stdout);
  assert.equal(await block(), before);
});

test("it speaks Spanish, and its commit and log line stay English", async (context) => {
  const w = await world(context);
  await setConfig(w.brain, (config) => { config.settings.language = "es"; });
  await saveAll(w.brain);
  await forward(w);
  const back = await run(["upgrade", "--back", "--brain", w.brain, "--now", LATER], { product: w.newer, home: w.home });
  assert.equal(back.code, 0, back.stderr);
  assert.match(back.stdout, /^\d+ archivos volvieron de la 0\.26\.0 a la 0\.25\.0\. Tus notas se quedan como están\./);
  assert.match((await git(w.brain, ["log", "-1", "--format=%s"])).trim(), /^upgrade: ultimate brain 0\.25\.0/);
});

const ROW = (database: string, letter: string, n: number, properties: Record<string, unknown>) => ({ database, page_id: `${letter}0000000-0000-4000-8000-00000000000${n}`, last_edited: "2027-01-12T10:00:00Z", properties });
const CLIENTS_PAGE = "a0000000-0000-4000-8000-000000000001";
const OUTSIDE = "c0000000-0000-4000-8000-000000000009";
const JOINED = ROW("areas", "a", 2, { Name: "Old", Summary: "Typed in Notion", "Brain ID": "", Archived: false });
const HELD = ROW("projects", "b", 1, { Name: "Attic", Summary: "Upstairs", Area: [CLIENTS_PAGE], People: [OUTSIDE], Goal: [], Client: [], "Key Facts": "", Status: "Active", Archived: false, "Brain ID": "prj-4k7m2q9x" });

async function brainWithHeldLinks(context: TestContext) {
  const w = await world(context);
  await setConfig(w.brain, (config) => { ["areas", "goals", "key_results", "projects", "people", "orgs", "inbox", "documents"].forEach((key, index) => { config.notion.databases[key] = `e0000000-0000-4000-8000-00000000000${index}`; }); });
  await saveAll(w.brain, "databases");
  await forward(w);
  const files: Record<string, string> = {
    "areas/clients.md": `id: area-1b2c3d4e\ntitle: Clients\ntype: area\nsummary: Work\nlifecycle: reviewed\ncreated: 2027-01-08\nupdated: 2027-01-08\nnotion: ${CLIENTS_PAGE}\nnotion_published:\n  Name: Clients\n  Summary: Work\n  Domain: []\n  Brain ID: area-1b2c3d4e`,
    "areas/old.md": `id: area-5f6g7h8j\ntitle: Old\ntype: area\nsummary: In the brain\nlifecycle: reviewed\ncreated: 2027-01-08\nupdated: 2027-01-08\nnotion: ${JOINED.page_id}\nnotion_published:\n  "@read": 2027-01-08T09:00:00Z`,
    "projects/attic/index.md": `id: prj-4k7m2q9x\ntitle: Attic\ntype: project\nsummary: Upstairs\nlifecycle: reviewed\ncreated: 2027-01-08\nupdated: 2027-01-08\narea: area-1b2c3d4e\nnotion: ${HELD.page_id}\nnotion_published:\n  Name: Attic\n  Summary: Upstairs\n  Key Facts: ""\n  Area: [${CLIENTS_PAGE}]\n  Goal: []\n  Client: []\n  People: null\n  Brain ID: prj-4k7m2q9x`,
  };
  for (const [path, text] of Object.entries(files)) {
    await mkdir(join(w.brain, dirname(path)), { recursive: true });
    await writeFile(join(w.brain, path), `---\n${text}\n---\n`);
  }
  await saveAll(w.brain, "held");
  return w;
}

test("going back leaves no held link and no joined note without what 0.25.0 needs to send nothing", async (context) => {
  assert.match((await part84()).split("\n").find((line) => line.startsWith("| CC-767 |"))!, /Code, `src\/lib\/step-back\.ts`/);
  const w = await brainWithHeldLinks(context);
  await stepBack(await w.input());
  const { notes } = await Workspace.open((await w.input()).brain);
  const published = (title: string) => notes.find((one) => one.attributes.title === title)!.attributes.notion_published as Record<string, unknown>;
  assert.deepEqual(published("Attic").People, []);
  assert.deepEqual(published("Old"), { Name: "Old", Summary: "In the brain", Domain: [], "@read": "2027-01-08T09:00:00Z" });
  for (const one of notes) assert.ok(!Object.values((one.attributes.notion_published ?? {}) as object).includes(null), one.id);
  assert.deepEqual((await stepBack(await w.input())).files, [], "and nothing more the second time");
});

test("the published 0.25.0 sends no held link and nothing over a joined row, whether it read the row or not", async (context) => {
  const published = await published0250();
  for (const [steps, read] of [[false, []], [true, []], [true, [HELD, JOINED]]] as const) {
    const w = await brainWithHeldLinks(context);
    if (steps) { await stepBack(await w.input()); await saveAll(w.brain, "back"); }
    const old = async (...args: string[]) => {
      const ended = await published.run([...args, "--brain", w.brain, "--now", "2027-01-12T12:00:00Z"], w.home);
      assert.equal(ended.code, 0, `${args.join(" ")}: ${ended.stdout}`);
      return ended.json.data;
    };
    const folder = await temp(context, "read-");
    await writeFile(join(folder, "rows.json"), JSON.stringify({ rows: read }));
    for (const database of Object.keys((await old("sync", "properties")).databases)) await writeFile(join(folder, `${database}.1.json`), JSON.stringify({ object: "list", results: [], has_more: false, next_cursor: null }));
    for (const name of await readdir(folder)) await utimes(join(folder, name), new Date("2027-01-12T12:00:00Z"), new Date("2027-01-12T12:00:00Z"));
    const out = await temp(context, "plans-");
    await old("sync", "snapshot", "--input", folder, "--output", join(out, "snapshot.json"));
    const plan = await old("sync", "plan", "--input", join(out, "snapshot.json"));
    await writeFile(join(out, "plan.json"), JSON.stringify(plan));
    const { items } = await old("sync", "render", "--changed", "--plan", join(out, "plan.json"));
    const sent = items.flatMap((item: any) => Object.keys(item.properties).map((name) => `${item.page_id}/${name}`)).filter((name: string) => !/(?:Last Synced|Brain ID)$/.test(name));
    if (!steps) assert.deepEqual(sent.sort(), [`${HELD.page_id}/People`, ...["Name", "Summary"].map((name) => `${JOINED.page_id}/${name}`)].sort(), "what 0.25.0 does with no step back's help");
    else assert.deepEqual(sent, [], read.length > 0 ? "with the rows" : "without them");
    if (read.length > 0) assert.ok(plan.corrections.some((item: any) => item.target === "area-5f6g7h8j" && item.property === "Summary") && plan.conflicts.some((item: any) => item.code === "UNRESOLVED_RELATION"), "and it asks");
  }
});

test("a held link that 0.25.0 sends without is named before the step, with the note whose page it waits for", async (context) => {
  const w = await brainWithHeldLinks(context);
  const people = join(w.brain, "knowledge", "people");
  await mkdir(people, { recursive: true });
  await writeFile(join(people, "lena.md"), "---\nid: per-3h8w2n6c\ntitle: Lena Hart\ntype: person\nsummary: Made up\nlifecycle: reviewed\ncreated: 2027-01-08\nupdated: 2027-01-08\n---\n");
  const project = join(w.brain, "projects", "attic", "index.md");
  await writeFile(project, (await readFile(project, "utf8")).replace("area: area-1b2c3d4e\n", "area: area-1b2c3d4e\npeople: [per-3h8w2n6c]\n"));
  await saveAll(w.brain, "a person with no page");
  const named = [{ id: "prj-4k7m2q9x", title: "Attic", notion: HELD.page_id, property: "People", waits_for: [{ id: "per-3h8w2n6c", title: "Lena Hart" }] }];
  await setConfig(w.brain, (config) => { config.notion.template_version = "0036"; });
  await saveAll(w.brain);
  assert.deepEqual((await w.now("upgrade", "--back", "--dry-run")).json.error.details.held_links, named, "also while Notion's changes wait");
  await setConfig(w.brain, (config) => { config.notion.template_version = "0035"; });
  await saveAll(w.brain);
  const back = await run(["upgrade", "--back", "--brain", w.brain, "--now", LATER], { product: w.newer, home: w.home });
  assert.equal(back.code, 0, back.stderr);
  assert.match(back.stdout, /Attic · People: when it makes the page of Lena Hart/);
});

test("a Document whose page was made and never linked gets its page, so 0.25.0 makes no second one; one with no known page is named", async (context) => {
  const w = await brainWithHeldLinks(context);
  const made = "f0000000-0000-4000-8000-000000000001";
  const ids = ["ref-1b2c3d4e", "ref-2b2c3d4e", "ref-3b2c3d4e", "ref-4b2c3d4e"] as const;
  const [linked, unsure, refused, notMade] = ids;
  const folder = join(w.brain, "knowledge", "references");
  await mkdir(folder, { recursive: true });
  for (const id of ids) await writeFile(join(folder, `${id}.md`), `---\nid: ${id}\ntitle: Text ${id}\ntype: reference\norigin: learned\nsources: [user-correction:prp-3k8m2q5v]\nsummary: Made up\nlifecycle: reviewed\ncreated: 2027-01-08\nupdated: 2027-01-08\n---\n\nA made-up text.\n`);
  await writeFile(join(w.brain, ".gitignore"), "_runs/\n");
  await saveAll(w.brain, "texts");
  const write = (note: string, n: number, event: string, more = {}) => JSON.stringify({ v: 1, write: `w-${n}`, event, note, database: "documents", action: "create", at: "2027-01-09T09:00:00Z", ...more });
  await mkdir(join(w.brain, "_runs"), { recursive: true });
  await writeFile(join(w.brain, "_runs", "notion-writes.jsonl"), `${[
    write(linked, 1, "sending", { page_id: null, with_body: true }), write(linked, 1, "differs", { page_id: made }),
    write(unsure, 2, "sending", { page_id: null, with_body: true }), write(unsure, 2, "unknown", { page_id: null }),
    write(refused, 3, "sending", { page_id: null, with_body: true }), write(refused, 3, "refused", { page_id: null }),
    write(notMade, 4, "not-made", { page_id: made, reason: "FOUND" }),
  ].join("\n")}\n`);
  const back = await stepBack(await w.input());
  assert.deepEqual(back.unsure_pages, [{ id: unsure, title: `Text ${unsure}` }]);
  const { notes } = await Workspace.open((await w.input()).brain);
  assert.deepEqual(ids.map((id) => { const { attributes } = notes.find((one) => one.id === id)!; return [attributes.notion, attributes.notion_published]; }), [[made, undefined], [undefined, undefined], [undefined, undefined], [undefined, undefined]]);
  const rendered = await (await published0250()).run(["sync", "render", "--changed", "--preview", "--brain", w.brain, "--now", LATER], w.home);
  assert.equal(rendered.json.data.items.find((item: { id: string }) => item.id === linked).action, "update", rendered.stdout);
});

test("a Factory whose Overview has lines you typed, or may have, is named before the step, and one with none isn't", async (context) => {
  const w = await brainWithHeldLinks(context);
  const hash = (letter: string): string => `sha256:${letter.repeat(64)}`;
  const factory = (n: number, name: string, more: object) => ({ id: `fac-${n}h7k2m9q`, name, path: join(w.home, name), area: "area-1b2c3d4e", notion: `39d00000-0000-4000-8000-0000000000f${n}`, overview: { as_of: "2027-01-08T09:30:00Z", by: "session", sha256: hash("a"), folder: hash("b"), tasks: hash("c") }, ...more });
  const wrote = (lines: string, content = "a") => ({ published: { "@lines": { Overview: lines }, "@content": hash(content) } });
  const none = [factory(1, "clean", wrote("0123456789ab -ba9876543210")), factory(2, "filed", { ...wrote("+0123456789ab"), archived: true }), factory(3, "unwritten", { overview: undefined })];
  const yours = [factory(4, "typed", wrote("0123456789ab +ba9876543210")), factory(5, "older", {}), factory(6, "rewritten", wrote("0123456789ab", "d"))];
  const dry = async (factories: object[], language: string) => {
    await setConfig(w.brain, (config) => { config.modules = { ...config.modules, factories: true }; config.factories = factories; config.settings = { ...config.settings, language }; });
    await saveAll(w.brain);
    const args = ["upgrade", "--back", "--dry-run", "--brain", w.brain, "--now", LATER];
    const said = await run(args, { product: w.newer, home: w.home });
    assert.equal(said.code, 0, said.stderr);
    return { text: said.stdout, named: (await w.now("upgrade", "--back", "--dry-run")).json.data.overviews };
  };
  for (const [language, sure, maybe] of [["en", /You wrote in the Overview of these Factories in Notion: typed\. .*copy your lines/, /may have lines of yours: older, rewritten\./], ["es", /Escribiste en la Vista general de estas fábricas en Notion: typed\. .*copia tus líneas/, /puede haber líneas tuyas: older, rewritten\./]] as const) {
    const quiet = await dry(none, language);
    assert.deepEqual(quiet.named, []);
    assert.doesNotMatch(quiet.text, /Overview|Vista general/);
    const loud = await dry([...none, ...yours], language);
    assert.deepEqual(loud.named.map(({ name, typed }: { name: string; typed: string }) => [name, typed]), [["typed", "yes"], ["older", "maybe"], ["rewritten", "maybe"]]);
    assert.match(loud.text, sure);
    assert.match(loud.text, maybe);
  }
});

test("what the system or a cut write leaves in a skill's folder is nobody's file, and doesn't stop the step", async (context) => {
  const w = await world(context);
  await forward(w);
  await writeFile(join(w.brain, ".gitignore"), ".DS_Store\n.*.tmp\n");
  await saveAll(w.brain);
  for (const tree of TREES) for (const name of [".DS_Store", ".SKILL.md.123.0a1b2c3d4e5f.tmp"]) for (const skill of ["brain-new", "brain-old"]) {
    await mkdir(join(w.brain, tree, skill), { recursive: true });
    await writeFile(join(w.brain, tree, skill, name), "");
  }
  const back = await w.now("upgrade", "--back", "--now", LATER);
  assert.equal(back.code, 0, back.stdout);
  assert.ok(back.json.data.files.every(({ path }: { path: string }) => !/\.DS_Store|\.tmp$/.test(path)));
});

test("the published 0.25.0 is a must for these tests: CI fetches its tag in every job that runs the suite", async () => {
  const { jobs } = parse(await read(".github/workflows/ci.yml"));
  const suites = Object.entries(jobs as Record<string, { steps: Array<{ run?: string }> }>).map(([name, { steps }]) => [name, steps.map(({ run }) => run ?? "")] as const).filter(([, runs]) => runs.some((run) => run.includes("--test-shard")));
  assert.equal(suites.length, 3);
  for (const [name, runs] of suites) {
    const fetched = runs.findIndex((run) => run.includes("refs/tags/v0.25.0:refs/tags/v0.25.0"));
    assert.ok(fetched >= 0 && fetched < runs.findIndex((run) => run.includes("--test-shard")), name);
  }
});
