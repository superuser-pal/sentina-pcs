import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { appendFile, mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { installSecretScanHook } from "../src/lib/secret-scan.ts";
import { setupTexts } from "../src/text/setup.ts";
import { brain, initCopy } from "./helpers.ts";

const exec = promisify(execFile);
const EMPTY_GLOBAL = join(await mkdtemp(join(tmpdir(), "setup-steps-gitconfig-")), "gitconfig");
await writeFile(EMPTY_GLOBAL, "");
process.env.GIT_CONFIG_GLOBAL = EMPTY_GLOBAL;
process.env.GIT_CONFIG_NOSYSTEM = "1";

const NOW = "2027-01-10T09:00:00Z";
const NOTION_PAGE = "a1000000-0000-4000-8000-000000000001";
type Line = readonly [day: string, step: string, pairs: string];

interface World { home: string; target: string }
const git = async (cwd: string, args: string[]) => (await exec("git", args, { cwd })).stdout.trim();

async function newBrain(context: TestContext): Promise<World> {
  const home = await realpath(await mkdtemp(join(tmpdir(), "setup-steps-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const target = join(home, "brain");
  assert.equal((await initCopy(target, { now: NOW })).code, 0);
  await git(target, ["init", "-q", "-b", "main"]);
  await git(target, ["config", "user.name", "Test Owner"]);
  await git(target, ["config", "user.email", "owner@example.test"]);
  await installSecretScanHook(target, false);
  return { home, target };
}

const editConfig = async (target: string, change: (config: any) => void) => {
  const path = join(target, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  change(config);
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
};

async function everythingButTheLog({ home, target }: World): Promise<void> {
  await git(target, ["remote", "add", "origin", "git@example.test:owner/brain.git"]);
  await mkdir(join(home, "drop"));
  await appendFile(join(target, "AGENTS.md"), `\nDrop folder: ${join(home, "drop")}\nLanguage: English\n`);
  await noteNew(target, NOW, [{ type: "person", id: "per-4k7m2q9x", title: "Test Owner", frontmatter: { summary: "The owner." }, body: "The owner.\n" }]);
  await editConfig(target, (config) => {
    config.owner.person = "per-4k7m2q9x";
    for (const [index, key] of ["areas", "projects", "meetings", "people", "inbox", "orgs", "documents"].entries()) config.notion.databases[key] = `b1000000-0000-4000-8000-00000000000${index + 1}`;
    config.notion.tasks.database = "b1000000-0000-4000-8000-000000000020";
  });
}

async function noteNew(target: string, now: string, notes: unknown[]): Promise<void> {
  const input = join(target, "..", "notes.json");
  await writeFile(input, JSON.stringify({ notes }));
  const made = await brain(["note", "new", "--input", input, "--brain", target, "--now", now, "--json"]);
  assert.equal(made.code, 0, made.stdout);
  assert.deepEqual(made.json.data.skipped, []);
}

const logged = (target: string, lines: readonly Line[]) => writeLog(target, lines, "appended");
async function writeLog(target: string, lines: readonly Line[], how: "appended" | "alone"): Promise<void> {
  const byMonth = new Map<string, string>();
  for (const [at, step, pairs] of lines) {
    const month = at.slice(0, 7);
    byMonth.set(month, `${byMonth.get(month) ?? ""}- ${at.length === 10 ? `${at}T09:00:00Z` : at} setup - "" step=${step} ${pairs}\n`);
  }
  for (const [month, text] of byMonth) await (how === "alone" ? writeFile : appendFile)(join(target, "log", `${month}.md`), text);
}

async function said({ home, target }: World): Promise<{ setup: any; first: string; warnings: any[]; data: any }> {
  const json = await brain(["status", "--brain", target, "--json"], home);
  assert.equal(json.code, 0, json.stdout);
  const human = await brain(["status", "--brain", target], home);
  return { setup: json.json.data.setup, first: human.stdout.split("\n")[0]!, warnings: json.json.warnings, data: json.json.data };
}

const doneOf = (setup: any): string[] => setup.steps.filter((step: any) => step.done).map((step: any) => step.step);
const openOf = (setup: any, name: string): string[] => setup.steps.find((step: any) => step.step === name).open;

const V14 = "result=done notion_ai=yes custom_agents=yes";
const V17 = "result=done credits=no meetings=paste";
const PASSED = "result=done tasks=pass report=pass organised=pass answer=pass";
const TO_SEEDING = (plan: string): Line[] => [
  ["2027-01-01", "started", "result=done"], ["2027-01-01", "prerequisites", plan], ["2027-01-01", "settings", "result=done"],
  ["2027-01-02", "notion-mcp", "result=done"], ["2027-01-02", "connect", "result=done examples=15"], ["2027-01-03", "identities", "result=done"],
];

test("a setup begun on each version since 0.14.0 keeps what it did: its lines read as the new steps, and nothing old is asked again (setup.md §19.10)", async (context) => {
  const world = await newBrain(context);
  await everythingButTheLog(world);
  const cases: Array<{ from: string; lines: Line[]; done: string[]; next: string | null; finished?: boolean }> = [
    { from: "0.14.0, stopped before the minutes prompt", lines: TO_SEEDING(V14), done: ["ready"], next: "map" },
    { from: "0.14.0, seeded with documents, first value never run", lines: [...TO_SEEDING(V14), ["2027-01-04", "minutes-prompt", "result=done"], ["2027-01-04", "brain-assistant", "result=done"], ["2027-01-04", "seeding", "result=done notes=14 documents=4"]], done: ["ready", "map", "notion", "project"], next: "private-copy" },
    { from: "0.15.0, first value unresolved with a cited answer", lines: [...TO_SEEDING(V14), ["2027-01-04", "seeding", "result=done notes=14 documents=0"], ["2027-01-05", "first-value", "result=failed reason=first-value-unresolved tasks=fail report=pass answer=pass"]], done: ["ready", "map", "notion", "project"], next: "private-copy" },
    { from: "0.15.2 on Windows, its schedule unsupported", lines: [...TO_SEEDING(V14), ["2027-01-04", "seeding", "result=done notes=14 documents=4"], ["2027-01-05", "first-value", PASSED], ["2027-01-05", "schedule", "result=declined reason=schedule-unsupported"]], done: ["ready", "map", "notion", "project", "answer"], next: "private-copy" },
    { from: "0.16.1, nothing to seed, and the assistant's button checks", lines: [...TO_SEEDING(V14), ["2027-01-03", "brain-assistant", "result=done agent=custom mentions=pass tidy_capture=pass"], ["2027-01-04", "seeding", "result=done notes=0 documents=0"]], done: ["ready", "map", "notion"], next: "private-copy" },
    { from: "0.17.0, the two questions answered and neither step taken", lines: [...TO_SEEDING("result=done credits=yes meetings=notion-ai"), ["2027-01-04", "seeding", "result=done notes=14 documents=2"]], done: ["ready", "map", "notion", "project"], next: "private-copy" },
    { from: "0.22.0, not the workspace's owner, first value unresolved and no answer", lines: [...TO_SEEDING(V17), ["2027-01-03", "notion-token", "result=declined reason=not-owner"], ["2027-01-04", "seeding", "result=done notes=14 documents=0"], ["2027-01-05", "first-value", "result=failed reason=first-value-unresolved tasks=pass answer=unsuitable"]], done: ["ready", "map", "notion"], next: "private-copy" },
    { from: "0.23.0, finished with the report declined", lines: [...TO_SEEDING(V17), ["2027-01-04", "seeding", "result=done notes=14 documents=4"], ["2027-01-05", "first-value", PASSED], ["2027-01-05", "schedule", "result=done"], ["2027-01-05", "finished", "result=done report=declined"]], done: ["ready", "map", "notion", "project", "answer"], next: null, finished: true },
    { from: "0.24.0, stopped after connecting Notion", lines: TO_SEEDING(V17), done: ["ready"], next: "map" },
    { from: "any of them, whose seeding failed", lines: [...TO_SEEDING(V17), ["2027-01-04", "seeding", "result=failed reason=user-stopped"]], done: ["ready"], next: "map" },
  ];
  for (const { from, lines, done, next, finished = false } of cases) {
    await writeLog(world.target, lines, "alone");
    const { setup, first } = await said(world);
    assert.deepEqual(doneOf(setup), done, from);
    assert.deepEqual([setup.next, setup.finished, setup.required], [next, finished, { done: done.length, total: 6 }], from);
    assert.deepEqual(setup.loading, finished ? { held: false, why: null } : { held: true, why: done.includes("map") ? "not-checked" : "no-map" }, from);
    assert.deepEqual(setup.steps.filter((step: any) => step.earlier).map((step: any) => step.step), done, `${from}: what an earlier version did is marked`);
    if (finished) assert.doesNotMatch(first, /^Setup:/, from);
    if (!done.includes("notion")) assert.deepEqual(openOf(setup, "notion"), ["map-shown"], `${from}: the connection is kept`);
  }
});

test("an earlier setup's backup needs one check, and then its setup is over in the new order (setup.md §19.10)", async (context) => {
  const world = await newBrain(context);
  await everythingButTheLog(world);
  await writeLog(world.target, [...TO_SEEDING(V17), ["2027-01-04", "seeding", "result=done notes=14 documents=4"], ["2027-01-05", "first-value", PASSED]], "alone");
  assert.deepEqual(openOf((await said(world)).setup, "private-copy"), ["backup"]);
  await logged(world.target, [["2027-01-10", "backup", "result=done"]]);
  const { setup, first } = await said(world);
  assert.deepEqual([setup.next, setup.required, setup.finished], [null, { done: 6, total: 6 }, false]);
  assert.deepEqual(setup.loading, { held: false, why: null });
  assert.equal(first, 'Setup: 6 of 6 done · say "set up my brain"');
});

test("each step stopped by a failure is where setup goes on, and doing it moves on to the next (setup.md §19.8)", async (context) => {
  const world = await newBrain(context);
  await everythingButTheLog(world);
  const steps: Array<{ step: string; reason: string; done: Line[] }> = [
    { step: "ready", reason: "missing-prerequisite", done: [["2027-01-10", "prerequisites", "result=done"]] },
    { step: "map", reason: "user-stopped", done: [["2027-01-10", "map", "result=done from=told,pasted areas=2 projects=1 domains=0"]] },
    { step: "notion", reason: "notion-unreachable", done: [["2027-01-10", "notion-mcp", "result=done"], ["2027-01-10", "connect", "result=done examples=0"], ["2027-01-10", "map-shown", "result=done"]] },
    { step: "private-copy", reason: "remote-public", done: [["2027-01-10", "backup", "result=done"]] },
    { step: "project", reason: "user-stopped", done: [["2027-01-10", "project", "result=done taken=1 left_out=2 unsure=0"]] },
    { step: "answer", reason: "answer-not-used", done: [["2027-01-10", "answer", "result=done cited=pass used=draft"]] },
  ];
  for (const [index, { step, reason, done }] of steps.entries()) {
    const last = done.at(-1)![1];
    await logged(world.target, [["2027-01-10", last, `result=failed reason=${reason}`]]);
    const stopped = await said(world);
    assert.deepEqual([stopped.setup.next, stopped.setup.required.done], [step, index], step);
    assert.ok(openOf(stopped.setup, step).includes(last));
    assert.equal(stopped.first, `Setup: ${index} of 6 done · next: ${setupTexts.all.en.next[step as keyof typeof setupTexts.all.en.next]} · say "set up my brain"`);
    await editConfig(world.target, (config) => { config.settings = { ...config.settings, language: "es" }; });
    assert.equal((await said(world)).first, `Configuración: ${index} de 6 pasos · siguiente: ${setupTexts.all.es.next[step as keyof typeof setupTexts.all.es.next]} · di «configura mi cerebro»`);
    await editConfig(world.target, (config) => { delete config.settings.language; });
    await logged(world.target, done);
    assert.equal((await said(world)).setup.next, steps[index + 1]?.step ?? null, `${step} resumed`);
  }
});

test("nothing is loaded until the private copy is known to work, and the rule ends with setup (0163 §6)", async (context) => {
  const world = await newBrain(context);
  const { target } = world;
  const loading = async () => (await said(world)).setup.loading;
  assert.deepEqual(await loading(), { held: true, why: "no-map" });
  await everythingButTheLog(world);
  await git(target, ["remote", "remove", "origin"]);
  await logged(target, [["2027-01-10", "map", "result=done"]]);
  assert.deepEqual(await loading(), { held: true, why: "no-private-copy" });

  const origin = join(world.home, "origin.git");
  await git(world.home, ["init", "-q", "--bare", origin]);
  await git(target, ["remote", "add", "origin", origin]);
  assert.deepEqual(await loading(), { held: true, why: "not-checked" });
  for (const reason of ["remote-public", "push-failed", "gh-signed-out", "remote-failed"]) {
    await logged(target, [["2027-01-10", "backup", `result=failed reason=${reason}`]]);
    assert.deepEqual(await loading(), { held: true, why: "no-private-copy" }, reason);
  }
  await logged(target, [["2027-01-10", "backup", "result=done"]]);
  await git(target, ["add", "-A"]);
  await git(target, ["commit", "-q", "--no-verify", "-m", "setup"]);
  await git(target, ["push", "-q", "-u", "origin", "main"]);
  assert.deepEqual(await loading(), { held: false, why: null });

  await git(target, ["commit", "-q", "--no-verify", "--allow-empty", "-m", "not sent"]);
  await mkdir(join(target, "_runs"), { recursive: true });
  await writeFile(join(target, "_runs", "push.json"), JSON.stringify({ version: 1, at: NOW, commit: await git(target, ["rev-parse", "HEAD"]), reason: "GitHub sign-in needed" }));
  const stopped = await said(world);
  assert.deepEqual(stopped.setup.loading, { held: true, why: "not-sent" }, "a copy that stopped working");
  await logged(target, [["2027-01-10", "finished", "result=done"]]);
  const over = await said(world);
  assert.deepEqual(over.setup.loading, { held: false, why: null });
  assert.equal(over.data.backup.worst, "backup-push-failed", "after setup the backup's own warning goes on");
});

const source = (id: string, key: string, more: Record<string, unknown> = {}) => ({ type: "source", id, title: `Source ${id}`, file_date: "2027-01-10", frontmatter: { source_key: key, kind: "note", summary: "A synthetic source.", ...more }, body: `What ${id} says.\n` });
const MAP_KEY = "agent:claude-code/2027-01-10-setup-seeding";

async function agreedMap(target: string): Promise<void> {
  const sources = [MAP_KEY];
  await noteNew(target, "2027-01-10T09:10:00Z", [
    source("src-7a2b3c4d", MAP_KEY), source("src-7a2b3c4e", "agent:claude-code/2027-01-10-setup-from-chatgpt"),
    { type: "area", id: "area-2m7c4h8n", title: "Studio", frontmatter: { summary: "The studio.", sources }, body: "The studio.\n" },
    { type: "area", id: "area-3m7c4h8n", title: "Family", frontmatter: { summary: "Family.", sources }, body: "Family.\n" },
    { type: "area", id: "area-4m7c4h8n", title: "Closed", frontmatter: { summary: "An old Area.", sources }, body: "Old.\n" },
    { type: "project", id: "prj-9x4t1b7e", title: "Kiln hours", frontmatter: { summary: "New hours.", area: "area-2m7c4h8n", sources }, body: "New hours.\n" },
  ]);
  const closed = join(target, "areas", "closed.md");
  await writeFile(closed, (await readFile(closed, "utf8")).replace("lifecycle: reviewed", "lifecycle: archived"));
}

test("the map says what is filled and what is not started, by ids only, and [] before it is agreed (setup.md §19.3)", async (context) => {
  const world = await newBrain(context);
  const { target } = world;
  await everythingButTheLog(world);
  await agreedMap(target);
  assert.deepEqual((await said(world)).setup.map, []);
  await logged(target, [["2027-01-10", "map", "result=done"]]);
  const map = async () => (await said(world)).setup.map;
  const part = (name: string, id: string | null, filled: boolean) => ({ part: name, id, filled });
  assert.deepEqual(await map(), [
    part("you", "per-4k7m2q9x", true), part("area", "area-3m7c4h8n", false), part("area", "area-2m7c4h8n", false), part("project", "prj-9x4t1b7e", false),
    part("people", null, false), part("rules", null, false),
  ], "the map's own sources fill nothing, an archived Area is left out, and setup's own rules are none");

  await noteNew(target, "2027-01-10T10:00:00Z", [
    source("src-5d2n8v4c", "agent:claude-code/2027-01-10-kiln", { projects: ["prj-9x4t1b7e"] }),
    { type: "person", id: "per-5k7m2q9x", title: "Ana Example", frontmatter: { summary: "Helps on Saturdays." }, body: "Helps.\n" },
  ]);
  await appendFile(join(target, "AGENTS.md"), "\nNever plan a firing on a Sunday.\n");
  assert.deepEqual(await map(), [
    part("you", "per-4k7m2q9x", true), part("area", "area-3m7c4h8n", false), part("area", "area-2m7c4h8n", true), part("project", "prj-9x4t1b7e", true),
    part("people", null, true), part("rules", null, true),
  ], "a person still a draft counts");
  assert.doesNotMatch(JSON.stringify((await said(world)).setup), /Kiln|Studio|Family|Ana/);
});

test("a thing brought in says whether the private copy has it, and never that it is in Notion because it was sent there (0163 §9)", async (context) => {
  const world = await newBrain(context);
  const { target } = world;
  await everythingButTheLog(world);
  await noteNew(target, "2027-01-09T08:00:00Z", [source("src-3a2b3c4d", "agent:claude-code/2027-01-09-before-setup")]);
  await writeLog(target, [["2027-01-10T09:00:00Z", "started", "result=done"]], "appended");
  await agreedMap(target);
  await logged(target, [["2027-01-10T09:20:00Z", "map", "result=done"]]);
  const brought = async () => (await said(world)).setup.brought;
  assert.deepEqual(await brought(), [], "neither what was there before setup nor the map's own sources");

  const origin = join(world.home, "origin.git");
  await git(world.home, ["init", "-q", "--bare", origin]);
  await git(target, ["remote", "set-url", "origin", origin]);
  await noteNew(target, "2027-01-10T10:00:00Z", [source("src-5d2n8v4c", "agent:claude-code/2027-01-10-one")]);
  await git(target, ["add", "-A"]);
  await git(target, ["commit", "-q", "--no-verify", "-m", "one"]);
  assert.deepEqual(await brought(), [{ id: "src-5d2n8v4c", notion_read: null, in_private_copy: false }], "committed and not sent");
  await git(target, ["push", "-q", "-u", "origin", "main"]);
  await noteNew(target, "2027-01-10T10:05:00Z", [source("src-6d2n8v4c", "agent:claude-code/2027-01-10-two")]);
  const record = join(world.home, "record.json");
  const recordSync = async (at: string, more: Record<string, unknown>) => {
    await writeFile(record, JSON.stringify({ records: [{ id: "src-5d2n8v4c", notion: NOTION_PAGE, synced_at: at, ...more }] }));
    return brain(["sync", "record", "--input", record, "--brain", target, "--now", at, "--json"]);
  };
  const laterRead = async (at: string, more: string[] = []) => assert.equal((await brain(["log", "notion-read", "src-5d2n8v4c", ...more, "--brain", target, "--now", at, "--json"])).code, 0);
  const readAt = async () => (await brought()).find(({ id }: any) => id === "src-5d2n8v4c").notion_read;
  await laterRead("2027-01-10T10:05:30Z");
  assert.equal(await readAt(), null, "a source with no page was never found, whatever the log says");
  assert.equal((await recordSync("2027-01-10T10:06:00Z", { published: { Name: "Source" } })).code, 0);
  assert.deepEqual(await brought(), [
    { id: "src-5d2n8v4c", notion_read: null, in_private_copy: true }, { id: "src-6d2n8v4c", notion_read: null, in_private_copy: false },
  ], "a page that was sent and not read back is no proof that it is in Notion");
  const copies = async () => (await brought()).map(({ in_private_copy: held }: any) => held);
  await logged(target, [["2027-01-10", "backup", "result=failed reason=remote-public"]]);
  assert.deepEqual(await copies(), [null, null], "a copy anyone can open is no private copy, and what is in it isn't on this computer only (setup.md §19.4)");
  await logged(target, [["2027-01-10", "backup", "result=failed reason=push-failed"]]);
  assert.deepEqual(await copies(), [true, false], "another failure says nothing of who can open it");
  await logged(target, [["2027-01-10", "backup", "result=done"]]);
  assert.deepEqual(await copies(), [true, false]);

  await laterRead("2027-01-10T10:07:00Z");
  assert.equal(await readAt(), "2027-01-10T10:07:00Z", "a later read that found it");
  assert.equal((await recordSync("2027-01-10T10:08:00Z", { published: { Name: "Source again" } })).code, 0);
  assert.equal(await readAt(), null, "sent again, and nobody has seen it since");
  assert.equal((await recordSync("2027-01-10T10:09:00Z", { published: { Name: "Source", "@read": "2027-01-10T10:09:00Z" } })).code, 0);
  assert.equal(await readAt(), "2027-01-10T10:09:00Z", "the read-back of the publication itself, with no log line");
  assert.equal((await recordSync("2027-01-10T10:10:00Z", { tasks: ["a1000000-0000-4000-8000-000000000002"] })).code, 0);
  assert.equal(await readAt(), "2027-01-10T10:09:00Z", "recording its tasks sends no page");
  await laterRead("2027-01-10T10:11:00Z", ["result=missing"]);
  assert.equal(await readAt(), null, "a later read that didn't find it");
  await laterRead("2027-01-10T10:12:00Z");
  assert.equal(await readAt(), "2027-01-10T10:12:00Z", "restored and read again");
  const refused = await recordSync("2027-01-10T10:13:00Z", { published: { "@read": "yesterday" } });
  assert.deepEqual([refused.code, refused.json.data.records[0].reason, await readAt()], [1, "INVALID_RESULT", "2027-01-10T10:12:00Z"]);
  assert.equal((await recordSync("2027-01-10T10:14:00Z", { published: { Name: "Source" } })).code, 0);
  assert.equal(await readAt(), null, "a publication with no read-back drops both records");
  await logged(target, [["2027-01-10", "finished", "result=done"]]);
  assert.deepEqual(await brought(), [], "outside setup nothing is listed");
});

test("no line of brain status speaks of credits, the minutes prompt or a paid Notion plan, whatever an earlier setup recorded, in either language (CC-612, CC-776)", async (context) => {
  const world = await newBrain(context);
  await logged(world.target, [["2027-01-10", "prerequisites", V17], ["2027-01-10", "settings", "result=done"]]);
  for (const language of ["en", "es"]) {
    await editConfig(world.target, (config) => { config.settings = { ...config.settings, language }; });
    const { data } = await said(world);
    assert.deepEqual(data.attention.off_by_choice.filter(({ key }: any) => ["notion-credits", "minutes-prompt"].includes(key)), []);
    const messages = JSON.stringify(data, (key, value) => key === "key" || key === "recorded" ? undefined : value);
    const human = (await brain(["status", "--brain", world.target], world.home)).stdout;
    for (const text of [messages, human]) assert.doesNotMatch(text, /credits|créditos|Notion Brain Assistant|Notion AI|Enterprise/i, language);
  }
});

test("Notion out of reach leaves the map saved and not shown, and a later failed check opens the step again (setup.md §19.8)", async (context) => {
  const world = await newBrain(context);
  await everythingButTheLog(world);
  await logged(world.target, [
    ["2027-01-10", "prerequisites", "result=done"], ["2027-01-10", "map", "result=done"], ["2027-01-10", "notion-mcp", "result=done"], ["2027-01-10", "connect", "result=done"],
    ["2027-01-10", "map-shown", "result=failed reason=notion-unreachable"],
  ]);
  const away = (await said(world)).setup;
  assert.deepEqual([doneOf(away), openOf(away, "notion"), away.recorded["map-shown"]], [["ready", "map"], ["map-shown"], null]);
  await logged(world.target, [["2027-01-10", "map-shown", "result=done"]]);
  assert.deepEqual(doneOf((await said(world)).setup), ["ready", "map", "notion"]);
  await logged(world.target, [["2027-01-11", "map-shown", "result=failed reason=database-missing"]]);
  assert.deepEqual(openOf((await said(world)).setup, "notion"), ["map-shown"]);
});

test("a month of the log that can't be read is said, and no step recorded up to then counts as done (cli/status.md §5.2)", async (context) => {
  const world = await newBrain(context);
  await everythingButTheLog(world);
  const finishedBefore = join(world.target, "log", "2027-01.md");
  await rename(finishedBefore, join(world.home, "set-aside.md"));
  const quiet = await said(world);
  assert.deepEqual([quiet.setup.finished, quiet.warnings.filter(({ code }) => code === "LOG_UNREADABLE")], [true, []], "a brain connected before 0.14.0 has no setup line");

  await mkdir(join(world.target, "log", "2026-12.md"));
  const { setup, warnings, first } = await said(world);
  assert.equal(setup.finished, false, "whether it has a setup line isn't known");
  assert.match(first, /^Setup: 0 of 6 done/);
  assert.deepEqual(warnings.filter(({ code }) => code === "LOG_UNREADABLE"), [{ code: "LOG_UNREADABLE", path: "log/2026-12.md", message: "log/2026-12.md can't be read, so what it recorded isn't known, and no setup step recorded up to then counts as done." }]);

  await writeLog(world.target, [["2026-11-20", "map", "result=done"], ["2027-01-10", "prerequisites", "result=done"]], "alone");
  assert.deepEqual(doneOf((await said(world)).setup), ["ready"], "December may have undone November's map");
  await logged(world.target, [["2026-11-21", "finished", "result=done"]]);
  assert.equal((await said(world)).setup.finished, true, "a finished line that can be read still counts");
});

test("the new setup lines reach a problem report as counts and codes, never a name, and the six steps' words are its own (setup.md §19.11)", async (context) => {
  const world = await newBrain(context);
  const { home, target } = world;
  await everythingButTheLog(world);
  await noteNew(target, NOW, [
    { type: "area", id: "area-2m7c4h8n", title: "Private Copy", frontmatter: { summary: "An Area named as a step is." }, body: "One.\n" },
    { type: "project", id: "prj-9x4t1b7e", title: "Orchard Plan", frontmatter: { summary: "A project.", area: "area-2m7c4h8n" }, body: "One.\n" },
  ]);
  await logged(target, [
    ["2027-01-10", "map", 'result=done from=told,pasted areas=2 projects=1 domains=0 about="Orchard Plan"'], ["2027-01-10", "map-shown", "result=done"], ["2027-01-10", "backup", "result=failed reason=remote-public"],
    ["2027-01-10", "project", "result=done taken=1 left_out=4 unsure=2"], ["2027-01-10", "answer", "result=failed reason=answer-not-used cited=pass asked=yes"], ["2027-01-10", "answer", "result=done cited=pass used=Orchard asked=Orchard"],
    ["2027-01-10", "answer", "result=failed reason=no-cited-answer"], ["2027-01-10", "schedule", "result=failed reason=folder-protected"],
  ]);
  const report = await brain(["problem-report", "--agent", "claude", "--brain", target, "--json"], home);
  assert.equal(report.code, 0, report.stdout);
  const text: string = report.json.data.text;
  assert.deepEqual(text.split("\n").filter((line) => line.includes(" setup step=")).map((line) => line.replace(/^- \S+ setup /, "")), [
    "step=map result=done areas=2 projects=1 domains=0", "step=map-shown result=done", "step=backup result=failed reason=remote-public",
    "step=project result=done taken=1 left_out=4 unsure=2", "step=answer result=failed reason=answer-not-used cited=pass asked=yes", "step=answer result=done cited=pass",
    "step=answer result=failed reason=no-cited-answer", "step=schedule result=failed reason=folder-protected",
  ]);
  assert.doesNotMatch(text, /Orchard/);

  const setupReport = join(home, "setup-report.txt");
  const six = "Sentina PCS setup report\n1 ready: done\n2 your map: done (told, pasted)\n3 your map in Notion: done\n4 your private copy: failed once (remote-public), then done\n5 one project: done (taken 1, left out 4, unsure 2)\n6 an answer you use: done (cited pass, used draft)\n";
  await writeFile(setupReport, six);
  assert.deepEqual((await brain(["problem-report", "--check", setupReport, "--brain", target, "--json"], home)).json.data, { safe: true });
  await writeFile(setupReport, `${six}7 Orchard Plan: done\n`);
  assert.equal((await brain(["problem-report", "--check", setupReport, "--brain", target, "--json"], home)).json.error.code, "REPORT_NOT_SAFE");
});
