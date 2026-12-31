import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { Ajv2020 } from "ajv/dist/2020.js";

import { ADDED_SINCE_0_25_0, KEPT_SETTINGS, putSettingsBack, takeOutSettings, type AddedSetting } from "../src/lib/added-settings.ts";
import { stepBack } from "../src/lib/step-back.ts";
import { brainOnPath } from "./helpers.ts";
import { git, initBrain, productRoot, run, snapshotCopy, temp } from "./skills-fixtures.ts";

const ROOT = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(ROOT, path), "utf8");
const NOW = "2027-01-10T09:00:00Z";
const LATER = "2027-01-12T09:00:00Z";
const TREES = [".agents/skills", ".claude/skills"];

type Schema = Record<string, any>;

function shapesOf(schema: Schema, root: Schema = schema, at = "", open: readonly string[] = []): Set<string> {
  const shapes = new Set<string>();
  const add = (part: Schema | undefined, path: string, trail = open) => { if (typeof part === "object") for (const shape of shapesOf(part, root, path, trail)) shapes.add(shape); };
  if (schema.$ref !== undefined && !open.includes(schema.$ref)) add(root.$defs[schema.$ref.replace("#/$defs/", "")], at, [...open, schema.$ref]);
  for (const value of [...(schema.enum ?? []), ...("const" in schema ? [schema.const] : [])]) if (typeof value === "string") shapes.add(`${at}=${value}`);
  for (const [name, part] of Object.entries<Schema>(schema.properties ?? {})) {
    const path = at === "" ? name : `${at}.${name}`;
    shapes.add(path);
    add(part, path);
  }
  for (const part of [...(schema.anyOf ?? []), ...(schema.oneOf ?? []), ...(schema.allOf ?? []), schema.then, schema.else]) add(part, at);
  add(schema.items, `${at}[]`);
  add(schema.additionalProperties, `${at}.*`);
  add(schema.propertyNames, `${at}.*`);
  return shapes;
}

const refusedBy = (older: Schema, today: Schema): string[] => { const known = shapesOf(older); return [...shapesOf(today)].filter((shape) => !known.has(shape)); };
const covers = (declared: string, shape: string) => shape === declared || [".", "[", "="].some((next) => shape.startsWith(`${declared}${next}`));
const olderSchema = async (): Promise<Schema> => JSON.parse(await read("tests/fixtures/brain-0.25.0.schema.json"));
const validator = async () => new Ajv2020({ allErrors: true, strict: false }).compile(await olderSchema());

const STORED_AT_0_25_0: Readonly<Record<string, string>> = {
  "agreed": "f5ac01f20aa54555be55aee42bd26333f128d83880342a570b6dc86b706869ae",
  "assistant": "7e1319751410f460fc5ca35d9d17334a87afca10ab08ad982ccc3f7496999078",
  "connected": "780d0d100838a8b606ff3878002c15dc96b7c49b57d1a4700627e255788f6fdd",
  "link-kit": "07634ff8fa4f80ac393b3d37b2548655b9ca428962d779699c4c9bd191617d8a",
  "migration-record": "c8aa9465923647efd9f2168f906673bc9af9c0808f0a63003db6103f889842c3",
  "note": "f36073f05db96cf0256aef53308cf66e91bc6b92e81bc32b8e82ce269d5a3c22",
  "notion-snapshot": "c536f04ac1da01a74ab720214a673a42dd88ac3fa933993937f9942f40a72c28",
  "proposal": "8580295cb2c58439b4efc26eecb752abc8a693128b30efc90c84125bcf1898fc",
  "skill-baseline": "3267b35c177ba7679eeade79eb75b21316045bd34d92e8fe2c670c6be4083dbd",
  "skills-lock": "988a420eadd2f2a3ec684c398d6c176ee9d3d887d242c7bf4d7b21b0ddd48a65",
  "skills-snapshot": "17fbd9d8ca18a60cd29c54b884c19ea2b5371f8c29d33874286b37096b0c6f80",
  "weekly": "502f437077d8add06800d107ad473703d755606a1b4224e8f8c72297857ced57",
  "workflow": "a5654162d8ecc25b7433008835096fd27ffef24497ee2376a80edf71b28da387",
};

test("the vendored 0.25.0 schema is the published one", async (context) => {
  const tagged = await git(ROOT, ["show", "v0.25.0:spec/schemas/brain.schema.json"]).catch(() => null);
  if (tagged === null) context.diagnostic("the v0.25.0 tag isn't in this clone: the byte comparison is skipped");
  else assert.equal(await read("tests/fixtures/brain-0.25.0.schema.json"), tagged);
});

test("every setting 0.25.0 refuses is declared, and each one declared is in skills-delivery §8.4", async () => {
  const today = JSON.parse(await read("spec/schemas/brain.schema.json"));
  const missing = refusedBy(await olderSchema(), today).filter((shape) => !ADDED_SINCE_0_25_0.some(({ path }) => covers(path, shape)));
  assert.deepEqual(missing, [], "add each to ADDED_SINCE_0_25_0 in src/lib/added-settings.ts and to the table of spec/skills-delivery.md §8.4");
  const spec = await read("spec/skills-delivery.md");
  const part = spec.slice(spec.indexOf("### 8.4 "), spec.indexOf("\n## 9. "));
  for (const { path } of ADDED_SINCE_0_25_0) assert.ok(part.includes(`\`${path}\``), path);
});

test("the comparison finds a new key, a key of a list's entries and a new value of a key 0.25.0 has", async () => {
  const older = await olderSchema();
  const today = structuredClone(older);
  today.properties.settings.properties.notion_edits = { type: "object", properties: { on: { type: "boolean" } } };
  today.properties.databases.items.properties.fields = { type: "array" };
  today.properties.databases.items.properties.app.enum.push("synthetic");
  assert.deepEqual(refusedBy(older, today).sort(), ["databases[].app=synthetic", "databases[].fields", "settings.notion_edits", "settings.notion_edits.on"]);
});

test("a stored file 0.25.0 also reads keeps its schema, or §8.4 names what the step does with it", async () => {
  const spec = await read("spec/skills-delivery.md");
  const part = spec.slice(spec.indexOf("### 8.4 "), spec.indexOf("\n## 9. "));
  for (const [name, hash] of Object.entries(STORED_AT_0_25_0)) {
    const now = createHash("sha256").update((await read(`spec/schemas/${name}.schema.json`)).replaceAll("\r\n", "\n")).digest("hex");
    if (now !== hash) assert.ok(part.includes(`${name}.schema.json`), `${name}.schema.json changed since 0.25.0: say in skills-delivery §8.4 what 0.25.0 does with it, and what the step takes back`);
  }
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
  await setConfig(brain, (config) => { config.notion.tasks.properties.agent = "Agent"; });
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
  const accepts = await validator();
  assert.ok(accepts(after), JSON.stringify(accepts.errors));
  assert.deepEqual(await readJson(w.brain, KEPT_SETTINGS), { format: 1, from: "0.26.0", to: "0.25.0", settings: back.settings });
  await forward(w);
  assert.equal((await readJson(w.brain, "brain.json")).settings.language, kept.settings.language);
  assert.equal(existsSync(join(w.brain, KEPT_SETTINGS)), false);
  assert.equal((await git(w.brain, ["status", "--porcelain"])).trim(), "");
});

test("taking out and putting back: an entry of a list, a new value, a neighbour, and a value changed meanwhile", async () => {
  const config = { databases: [{ name: "Clients", app: "synthetic", state: "read", fields: ["Name"] }, { name: "Orders", state: "known" }], settings: { mode: "new" } };
  const added: AddedSetting[] = [{ path: "databases[].fields", also: { state: "known" } }, { path: "settings.mode=new" }, { path: "settings.absent.key" }];
  const taken = takeOutSettings(config, added);
  assert.deepEqual(taken.config, { databases: [{ name: "Clients", app: "synthetic", state: "known" }, { name: "Orders", state: "known" }], settings: {} });
  assert.deepEqual(taken.settings, [
    { path: "databases[Clients].fields", value: ["Name"] },
    { path: "databases[Clients].state", value: "read", now: "known" },
    { path: "settings.mode", value: "new" },
  ]);
  assert.deepEqual(config.databases[0]!.fields, ["Name"]);
  const stored = JSON.parse(await read("templates/brain/brain.json"));
  const back = (settings: Record<string, unknown>) => (putSettingsBack({ ...stored, settings: { ...stored.settings, ...settings } }, [{ path: "settings.language", value: "es" }]).settings as Record<string, unknown>).language;
  assert.equal(back({}), "es");
  assert.equal(back({ language: "en" }), "en", "a value set since then stays");
  assert.deepEqual(putSettingsBack(stored, [{ path: "settings.no_such_key", value: 1 }]), stored, "a value the schema refuses isn't put back");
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
