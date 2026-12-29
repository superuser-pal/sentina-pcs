import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { runCli } from "../src/cli.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { placeholderDatabases } from "../eval/reference-brain/link.mjs";
import { placeholderPage } from "../eval/reference-brain/ids.mjs";
import { createGuard } from "../eval/guard/guard.mjs";
import { madeUpNotion } from "../eval/notion-trial/lib/made-up.mjs";
import { setupCopyJudge, setupCopySpace, setupJudge } from "../eval/e2e/lib/scenario-parts.mjs";
import { loadSetupCopy } from "../eval/e2e/lib/space.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { CAPTURE, identityEnv, NEEDS_NOTION, NOT_IN_CI, SETUP_STEPS, setupFolders, setupPath, stopAndResume, walkSetup } from "../eval/e2e/lib/setup-path.mjs";
import { runOk } from "../eval/e2e/lib/verdict.mjs";
import { testPackageRoot } from "./helpers.ts";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const installed = await testPackageRoot();
const version = JSON.parse(readFileSync(join(installed, "package.json"), "utf8")).version;
const roots = [];
test.after(() => { for (const root of roots) rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); });

function inProcess(folders) {
  return async (args) => {
    setInstalledProductRootForTests(installed, false);
    const out = [];
    const io = { stdout: { write: (v) => out.push(String(v)) }, stderr: { write: () => {} } };
    const env = { UB_LAUNCH_AGENTS_DIR: folders.launchAgents, UB_WINDOWS_TASKS_DIR: folders.windowsTasks };
    const kept = Object.fromEntries(Object.keys(identityEnv(folders)).map((key) => [key, process.env[key]]));
    Object.assign(process.env, identityEnv(folders));
    let status;
    try { status = await runCli([...args, "--brain", folders.brain, "--json"], { io, env, homeDirectory: folders.home }); }
    finally { for (const [key, value] of Object.entries(kept)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } }
    let json = null;
    try { json = JSON.parse(out.join("")); } catch {}
    return { status, json, stdout: out.join(""), stderr: "" };
  };
}

const make = ({ space = null, at = installed } = {}) => () => {
  const root = mkdtempSync(join(tmpdir(), "ub-setup-path-"));
  roots.push(root);
  const folders = setupFolders(root);
  const run = inProcess(folders);
  return { folders, run, path: setupPath({ folders, run, installed: at, version, space, brainCommand: [process.execPath, "--experimental-strip-types", "--no-warnings", join(import.meta.dirname, "..", "src", "cli.ts")] }) };
};
const failing = (checks) => checks.filter((c) => !c.ok).map((c) => `${c.name} (${c.read})`);

test("setup without Notion: every step's checks pass, and the connect step is named as not run", async () => {
  const results = await walkSetup({ path: make()().path, skip: NEEDS_NOTION });
  assert.deepEqual(results.map((r) => r.step), SETUP_STEPS);
  for (const { step, ran, why, checks } of results) {
    if (step === "connect") { assert.equal(ran, false); assert.equal(why, NOT_IN_CI); continue; }
    assert.ok(checks.length > 0, `${step} has checks`);
    assert.deepEqual(failing(checks), [], step);
  }
});

test("each step's check fails when the step did nothing", async () => {
  for (const step of SETUP_STEPS.filter((s) => s !== "install" && !NEEDS_NOTION.has(s))) {
    const { path } = make()();
    if (step !== "configure") for (const s of SETUP_STEPS) if (s !== step && s !== "install" && !NEEDS_NOTION.has(s)) await path.acts[s]();
    assert.ok(failing(await path.checks[step]()).length > 0, `${step} passes without being done`);
  }
  const { path } = make({ at: join(tmpdir(), "ub-no-such-install") })();
  assert.ok(failing(await path.checks.install()).length > 0, "install passes with no installed package");
  const unconnected = make({ space: { databases: placeholderDatabases(), templateVersion: "0033" } })();
  await unconnected.path.acts.configure();
  assert.ok(failing(await unconnected.path.checks.connect()).length > 0, "connect passes without being done");
});

test("the connect step's writes are taken for every database the test space has (placeholder ids, no Notion)", async () => {
  const space = { databases: placeholderDatabases(), templateVersion: "0033", reach: async () => true };
  const { path } = make({ space })();
  await path.acts.configure();
  await path.acts.map();
  await path.acts.connect();
  assert.deepEqual(failing(await path.checks.connect()), []);
  const { steps, next } = (await path.status()).setup;
  assert.equal(next, "notion");
  assert.deepEqual(steps.find(({ step }) => step === "notion").open, ["map-shown"], "storing ids shows no map: only a session that read it back says so");
});

test("stopped after each step and resumed, setup ends with one note, one declined schedule, nothing scheduled and one declined report", async () => {
  for (const stopAfter of SETUP_STEPS.filter((s) => !NEEDS_NOTION.has(s))) {
    const out = await stopAndResume({ make: make(), stopAfter, skip: NEEDS_NOTION });
    assert.ok(out.length > 0, stopAfter);
    assert.deepEqual(failing(out), [], stopAfter);
  }
});

test("a capture sent again on resume is refused by its id, so no second note is made", async () => {
  const { path, run } = make()();
  await path.acts.configure();
  await path.acts.capture();
  await path.acts.capture();
  const found = await run(["query", "--read", CAPTURE.note]);
  assert.equal(found.json.data.notes.length, 1);
  assert.deepEqual(failing(await path.checks.capture()), []);
});

test("a scenario that returns no checks still fails, and setup's two scenarios have no model", () => {
  assert.equal(runOk({ checks: [] }), false);
  assert.equal(runOk({ checks: [], session: { private_text: [], isolation: { problems: [] } } }), false);
  const list = scenarios();
  const setup = list.find((s) => s.id === "setup");
  const copy = list.find((s) => s.id === "setup-copy");
  assert.equal(setup.run, "none");
  assert.equal(setup.since, "0.23.0");
  assert.ok(!setup.setupCopy, "the ordinary run proves setup without a copy");
  assert.equal(copy.run, "none");
  assert.ok(copy.setupCopy, "the copy runs only with --setup-copy (0118 §7)");
});

const kept = { root: placeholderPage("root"), databases: placeholderDatabases() };
const fresh = { root: placeholderPage("copy-root"), databases: Object.fromEntries(Object.keys(kept.databases).map((key) => [key, placeholderPage(`copy:${key}`)])) };

function twoSpaces() {
  const [one, two] = [kept, fresh].map((space) => madeUpNotion({ records: { rows: [] }, databases: space.databases, edited: "2026-12-01T00:00:00Z", root: space.root }));
  return async (...call) => { const first = await one.fetchImpl(...call); return first.status === 404 ? two.fetchImpl(...call) : first; };
}

async function connectedTo(databases, templateVersion = "0034") {
  const guard = createGuard({ root: fresh.root, token: "made-up", fetchImpl: twoSpaces(), base: "https://notion.test/v1", pause: 0 });
  const space = setupCopySpace({ ctx: { state: kept }, copy: { ...fresh, databases, templateVersion, guard } });
  const { path } = make({ space })();
  await path.acts.configure();
  await path.acts.connect();
  return failing(await path.checks.connect());
}

test("setup's copy connects to the copy's own databases, and one stored database of the kept test space fails it (0118 §7)", async () => {
  assert.deepEqual(await connectedTo(fresh.databases), []);
  const count = Object.keys(kept.databases).length;
  assert.deepEqual(await connectedTo({ ...fresh.databases, inbox: kept.databases.inbox }), [
    "no stored database is the kept test space's (inbox)", `the existing connection reaches each stored database (${count - 1} of ${count})`]);
  assert.match((await connectedTo({ ...fresh.databases, tasks: kept.databases.tasks.replaceAll("-", "") }))[0], /kept test space's \(tasks\)/);
});

test("setup's copy fails when its top page shows no Template version line", async () => {
  assert.deepEqual(await connectedTo(fresh.databases, null), ["the template version is stored (absent, the space shows no Template version line)"]);
});

test("the scenario setup-copy is judged on the fresh copy, and setup on the kept test space", async () => {
  const judges = Object.fromEntries(scenarios().filter(({ id }) => ["setup", "setup-copy"].includes(id)).map(({ id, judge }) => [id, judge]));
  assert.deepEqual(judges, { setup: setupJudge, "setup-copy": setupCopyJudge });
  const read = [];
  const copy = new Proxy({ ...fresh, templateVersion: "0034", guard: {} }, { get: (from, key) => { read.push(key); return from[key]; } });
  const nowhere = join(tmpdir(), "ub-no-such-install", "a", "b", "c");
  await assert.rejects(judges["setup-copy"]({ ctx: { state: kept }, copy, server: nowhere, dir: tmpdir() }), /ENOENT/);
  assert.deepEqual(read, ["databases", "templateVersion", "guard"]);
});

test("the copy's state folder is refused when it is missing, or names the kept test space or one of its databases", () => {
  const folder = mkdtempSync(join(tmpdir(), "ub-copy-state-"));
  roots.push(folder);
  assert.throws(() => loadSetupCopy(folder, kept), /^Error: refused: .* is not the state folder of a fresh copy of the template .*--find/);
  const write = ({ root, databases }) => { writeFileSync(join(folder, "space.json"), JSON.stringify({ root })); writeFileSync(join(folder, "databases.json"), JSON.stringify(databases)); };
  write(fresh);
  assert.deepEqual(loadSetupCopy(folder, kept), fresh);
  for (const wrong of [kept, { ...fresh, root: kept.root.replaceAll("-", "") }, { ...fresh, databases: { ...fresh.databases, areas: kept.databases.areas } }]) {
    write(wrong);
    assert.throws(() => loadSetupCopy(folder, kept), /^Error: refused: .* names the kept test space/);
  }
});
