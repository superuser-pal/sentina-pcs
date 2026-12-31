import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { runCli } from "../src/cli.ts";
import type { AgentProcess, AgentSpawn } from "../src/lib/agent-start.ts";
import { notionAccess, notionTokenItem } from "../src/lib/notion-token.ts";
import { credentialManager, keychain, tokenItem, type SecureStore, type StoreProcess } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { weeklySnapshotPath } from "../src/lib/weekly-state.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

type Json = Record<string, any>;
interface World { dir: string; home: string; env: NodeJS.ProcessEnv }

const HOST = "this-host";
const git = (dir: string, ...args: string[]) => promisify(execFile)("git", ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: dir });
const iso = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute).toISOString().replace(/\.\d{3}Z$/, "Z");
const NOW = iso(23, 8, 10);
const INBOX = "a1000000-0000-4000-8000-00000000000c";

const storeWith = (state: "saved" | "missing" | "unreadable"): SecureStore => ({
  available: true,
  async prompt() { return { problem: null, copyLeft: null }; },
  async read() { return null; },
  async presence() { return state; },
  async remove() { return { removed: false, message: "" }; },
});

async function configure(w: World, change: (config: Json) => void): Promise<void> {
  const path = join(w.dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  change(config);
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
  await git(w.dir, "add", "-A");
  await git(w.dir, "commit", "-q", "--allow-empty", "-m", "settings");
}

async function world(context: TestContext, job: "catch-up" | "weekly-review", change: (config: Json) => void = () => undefined): Promise<World> {
  const dir = await realpath(await fixtureCopy(context));
  const home = await realpath(await mkdtemp(join(tmpdir(), "no token home-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const bin = join(home, "bin");
  await mkdir(bin);
  for (const name of ["claude", "brain"]) {
    await writeFile(join(bin, name), "#!/bin/sh\n");
    await chmod(join(bin, name), 0o755);
  }
  await git(dir, "init", "-q");
  for (const [key, value] of [["user.name", "Test"], ["user.email", "test@example.invalid"], ["commit.gpgsign", "false"]]) await git(dir, "config", key!, value!);
  const w = { dir, home, env: { PATH: `${bin}${delimiter}${process.env.PATH}`, UB_SCHEDULE_PLATFORM: "darwin", UB_LAUNCH_AGENTS_DIR: join(home, "LaunchAgents") } };
  await configure(w, () => undefined);
  const installed = await cli(w, ["schedule", "install", job, "--agent", "claude", "--model", "claude-sonnet-5-5"], { now: iso(21, 0) });
  assert.equal(installed.code, 0, installed.out);
  await configure(w, (config) => {
    config.notion.databases.inbox = INBOX;
    config.settings.publish = "auto";
    change(config);
  });
  return w;
}

async function cli(w: World, args: string[], extra: { now?: string; agent?: AgentProcess; store?: SecureStore; env?: NodeJS.ProcessEnv; json?: boolean } = {}): Promise<{ code: number; json: Json; out: string }> {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const write = (value: unknown) => out.push(String(value));
  const code = await runCli([...args, "--brain", w.dir, "--now", extra.now ?? NOW, ...(extra.json === false ? [] : ["--json"])], {
    io: { stdout: { write }, stderr: { write: () => undefined } }, env: extra.env ?? w.env, homeDirectory: w.home, hostname: HOST,
    ...(extra.agent === undefined ? {} : { agentProcess: extra.agent }), secureStore: extra.store ?? storeWith("missing"),
  });
  return { code, json: extra.json === false ? {} : JSON.parse(out.join("")), out: out.join("") };
}

const agentThat = (stdout: string, effect: (spawn: AgentSpawn) => Promise<void>): AgentProcess => ({
  async run(spawn) {
    await effect(spawn);
    return { code: 0, stdout, stderr: "", timedOut: false };
  },
});

const report = (w: World) => async (): Promise<void> => {
  await mkdir(join(w.dir, "reports"), { recursive: true });
  await writeFile(join(w.dir, "reports", "2026-11-23-weekly-review.md"), "---\nid: view-7k2m9q4x\ntype: view\ntitle: Week 48\nstatus: draft\nview_kind: weekly_review\ngenerated_at: 2099-01-01T08:00:00Z\n---\nThe week.\n");
  await git(w.dir, "add", "-A");
  await git(w.dir, "commit", "-q", "-m", "weekly");
};

test("no-token is accepted only when no token is set up: a token that is missing, refused or in a store that doesn't answer keeps its own failure (0199 §4)", async (context) => {
  for (const job of ["catch-up", "weekly-review"] as const) {
    const args = job === "catch-up" ? ["inputs", "list", "--unattended", "--notion-failed"] : ["weekly", "snapshot", "--notion-failed"];
    const w = await world(context, job);
    assert.equal((await cli(w, [...args, "no-token"])).code, 0);
    const named = await world(context, job, (config) => { config.notion.token = "notion-token"; });
    for (const state of ["saved", "missing", "unreadable"] as const) {
      const refused = await cli(named, [...args, "no-token"], { store: storeWith(state) });
      assert.deepEqual([refused.json.ok, refused.json.error.code], [false, "USAGE"], `${job} ${state}`);
    }
    assert.equal((await cli(named, [...args, "login"])).code, 0);
    const program = await cli(w, [...args, "no-token"], { env: { ...w.env, UB_TEST_NOTION_API: "http://127.0.0.1:9/v1" } });
    assert.equal(program.json.error.code, "USAGE", "the program reads Notion there");
  }
});

test("a listing with no token leaves Notion out and can end complete; the other failures of the same run still count", async (context) => {
  const w = await world(context, "catch-up");
  const listed = (await cli(w, ["inputs", "list", "--unattended", "--notion-failed", "no-token"])).json.data;
  assert.deepEqual(listed.places.notion, { state: "not-set" });
  const finished = await cli(w, ["inputs", "finish", "--run", listed.run]);
  assert.deepEqual([finished.code, finished.json.data.complete, finished.json.data.failures], [0, true, []]);
  const gone = await world(context, "catch-up");
  await writeFile(join(gone.dir, "AGENTS.md"), "\nDrop folder: ~/not-there\n", { flag: "a" });
  const half = (await cli(gone, ["inputs", "list", "--unattended", "--notion-failed", "no-token"])).json.data;
  assert.equal(half.places["drop-folder"].state, "failed");
  assert.equal((await cli(gone, ["inputs", "finish", "--run", half.run])).json.data.complete, false);
});

test("the weekly snapshot with no token holds the brain only and says why, and is no failure; with a token that can't be used it is one", async (context) => {
  const w = await world(context, "weekly-review");
  const made = (await cli(w, ["weekly", "snapshot", "--notion-failed", "no-token"])).json.data;
  assert.deepEqual([made.calls, made.notion, made.failure], [[], "unreachable", null]);
  const snapshot = JSON.parse(await readFile(made.snapshot, "utf8"));
  assert.deepEqual([snapshot.as_of, snapshot.notion, snapshot.why, snapshot.tasks], [NOW, "unreachable", "no-token", undefined]);
  assert.equal((await cli(w, ["weekly", "plan", "--snapshot", made.snapshot])).code, 0);
  const login = (await cli(w, ["weekly", "snapshot", "--notion-failed", "login"])).json.data;
  assert.deepEqual(login.failure, { kind: "Notion login", database: null });
  assert.equal(JSON.parse(await readFile(login.snapshot, "utf8")).why, undefined);
  assert.equal((await cli(w, ["weekly", "snapshot", "--notion-failed", "asleep"])).json.error.code, "USAGE");
});

test("a scheduled catch-up with no token is complete, its record says that Notion wasn't read, and no warning comes back", async (context) => {
  for (const line of ["Run outcome: complete. 2 files taken in; Notion wasn't read or updated.", "Run outcome: nothing. Notion wasn't read and no note was published there: this brain has no Notion token. Nothing else waited."]) {
    const w = await world(context, "catch-up");
    const agent = agentThat(line, async ({ env }) => {
      const run = (await cli(w, ["inputs", "list", "--unattended", "--notion-failed", "no-token"], { env })).json.data.run;
      await cli(w, ["inputs", "finish", "--run", run], { env });
    });
    const { run } = (await cli(w, ["run-due"], { agent })).json.data;
    assert.deepEqual([run.outcome, run.reason, run.notion], ["complete", undefined, "no-token"]);
    const status = (await cli(w, ["status"], { now: iso(23, 9) })).json.data;
    assert.equal(status.schedule.jobs["catch-up"].last.notion, "no-token");
    assert.deepEqual(status.attention.warnings.filter(({ key }: Json) => /^run-/.test(key)), []);
    const shown = await cli(w, ["schedule", "show", "--run", "last"], { json: false });
    assert.match(shown.out, /Notion wasn't read and no note was published there: this brain has no Notion token\./);
    assert.equal((await cli(w, ["schedule", "show", "--run", "last"])).json.data.run.notion, "no-token");
  }
});

test("a catch-up that read Notion by hand, or never listed it, is recorded as in 0.25.0", async (context) => {
  const w = await world(context, "catch-up");
  const agent = agentThat("Run outcome: complete. Done.", async ({ env }) => { await cli(w, ["inputs", "list", "--unattended"], { env }); });
  const { run } = (await cli(w, ["run-due"], { agent })).json.data;
  assert.deepEqual([run.outcome, run.reason, run.places, run.notion], ["failed", "incomplete", ["notion:not-listed"], undefined]);
});

test("a scheduled weekly review with no token is complete with its report, without a published row; with no report, or with none of the program's word, it isn't", async (context) => {
  const complete = "Run outcome: complete. Weekly review 2026-W48: 1 action; Notion wasn't read or updated.";
  const says = (w: World, value: string) => async ({ env }: AgentSpawn) => { await cli(w, ["weekly", "snapshot", "--notion-failed", value], { env }); };
  const cases: Array<[string, string, boolean, string | null, string, string | undefined, string | undefined]> = [
    ["no token", complete, true, "no-token", "complete", undefined, "no-token"],
    ["a quiet week with no token", "Run outcome: nothing. Notion wasn't read or updated.", false, "no-token", "complete", undefined, "no-token"],
    ["no token and no report", complete, false, "no-token", "failed", "not-published", "no-token"],
    ["the local connection, not published", complete, true, null, "failed", "not-published", undefined],
    ["a token that can't be used", complete, true, "login", "failed", "not-published", undefined],
  ];
  for (const [name, line, written, word, outcome, reason, notion] of cases) {
    const w = await world(context, "weekly-review");
    const agent = agentThat(line, async (spawn) => {
      if (word !== null) await says(w, word)(spawn);
      if (written) await report(w)();
    });
    const { run } = (await cli(w, ["run-due"], { agent })).json.data;
    assert.deepEqual([run.outcome, run.reason, run.notion], [outcome, reason, notion], name);
  }
});

test("the run's own word isn't enough: with a token set up, a snapshot that says no-token doesn't make the run complete", async (context) => {
  for (const token of [null, "notion-token"]) {
    const w = await world(context, "weekly-review", (config) => { if (token !== null) config.notion.token = token; });
    const agent = agentThat("Run outcome: complete. Done.", async (spawn) => {
      await cli(w, ["weekly", "snapshot", "--notion-failed", "login"], { env: spawn.env });
      const path = weeklySnapshotPath(w.dir, w.home);
      await writeFile(path, JSON.stringify({ ...JSON.parse(await readFile(path, "utf8")), why: "no-token" }));
      await report(w)();
    });
    const { run } = (await cli(w, ["run-due"], { agent })).json.data;
    assert.deepEqual([run.outcome, run.reason, run.notion], token === null ? ["complete", undefined, "no-token"] : ["failed", "not-published", undefined], String(token));
  }
});

test("a snapshot of an earlier run doesn't speak for this one", async (context) => {
  const w = await world(context, "weekly-review");
  await cli(w, ["weekly", "snapshot", "--notion-failed", "no-token"], { now: iso(22, 8) });
  assert.equal(JSON.parse(await readFile(weeklySnapshotPath(w.dir, w.home), "utf8")).why, "no-token");
  const { run } = (await cli(w, ["run-due"], { agent: agentThat("Run outcome: complete. Done.", report(w)) })).json.data;
  assert.deepEqual([run.outcome, run.reason, run.notion], ["failed", "not-published", undefined]);
});

const answering = (answer: (script: string) => { code: number; stdout?: string }, runs: string[]): StoreProcess => ({
  say: () => undefined,
  async interactive() { return 1; },
  async run(_file, args) {
    const script = args.includes("-EncodedCommand") ? Buffer.from(args.at(-1)!, "base64").toString("utf16le") : args.join(" ");
    runs.push(script);
    return { stdout: "", stderr: "", ...answer(script) };
  },
});

test("a store that doesn't answer isn't a missing token: only \"not found\" is, on macOS and on Windows (#951, item 28)", async () => {
  const item = notionTokenItem("/srv/brain");
  for (const [code, state] of [[0, "saved"], [44, "missing"], [1, "unreadable"], [36, "unreadable"], [51, "unreadable"]] as const) assert.equal(await keychain(answering(() => ({ code }), [])).presence(item), state, String(code));
  for (const [stdout, state] of [["saved\r\n", "saved"], ["missing\r\n", "missing"], ["unreadable\r\n", "unreadable"], ["", "unreadable"]] as const) assert.equal(await credentialManager({}, answering(() => ({ code: 0, stdout }), [])).presence(item), state, stdout);
});

test("an unreadable store gives its own reason and its own warning, in both languages, and never says that the token isn't saved", async (context) => {
  const w = await world(context, "catch-up", (config) => { config.notion.token = "notion-token"; });
  const config = JSON.parse(await readFile(join(w.dir, "brain.json"), "utf8"));
  const access = await notionAccess(w.dir, config, storeWith("unreadable"), w.env);
  assert.deepEqual([access.path, access.path === "agent" && access.reason], ["agent", "unreadable"]);
  const warningOf = async () => {
    const { data } = (await cli(w, ["status"], { store: storeWith("unreadable") })).json;
    assert.deepEqual([data.notion_token.state, data.notion_token.path], ["unreadable", "agent"]);
    return data.attention.warnings.find(({ key }: Json) => key === "notion-token").message as string;
  };
  assert.match(await warningOf(), /^This computer's password store didn't answer, so it isn't known whether your Notion token is there/);
  await configure(w, (now) => { now.settings.language = "es"; });
  assert.match(await warningOf(), /^El almacén de contraseñas de tu equipo no respondió/);
});

test("on Windows one status starts PowerShell once for both tokens", async (context) => {
  const w = await world(context, "catch-up", (config) => { config.notion.token = "notion-token"; config.settings.schedule.token = "claude-token"; });
  const runs: string[] = [];
  const store = credentialManager({}, answering(() => ({ code: 0, stdout: "missing\r\nsaved\r\n" }), runs));
  const { data } = (await cli(w, ["status"], { store })).json;
  assert.deepEqual([data.schedule.token.state, data.notion_token.state, runs.length], ["missing", "saved", 1]);
  for (const { target } of [tokenItem(w.dir), notionTokenItem(w.dir)]) assert.ok(runs[0]!.includes(target));
});

test("the messages of the program name both connections and never promise that the agent does it, in both languages", async (context) => {
  const w = await world(context, "catch-up");
  const said = async () => {
    const pull = (await cli(w, ["sync", "pull", "--output", join(w.home, "pull", "snapshot.json")])).json.error;
    const weekly = (await cli(w, ["weekly", "snapshot"])).json.error;
    assert.deepEqual([pull.code, weekly.code], ["NOTION_TOKEN_NOT_IN_USE", "NOTION_TOKEN_NOT_IN_USE"]);
    return [pull.message, weekly.message] as string[];
  };
  for (const message of await said()) assert.match(message, /local Notion tools \(API-…\).*hosted connection/);
  await configure(w, (config) => { config.settings.language = "es"; });
  for (const message of await said()) assert.match(message, /herramientas locales de Notion \(API-…\).*la conexión de Notion en la que entras con tu cuenta/);
});
