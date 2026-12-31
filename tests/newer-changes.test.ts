import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFile, chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createServer, type AddressInfo, type Socket } from "node:net";
import { hostname, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { runCli } from "../src/cli.ts";
import { takeNewerChanges } from "../src/lib/newer-changes.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { committedFixture } from "./fixture-templates.ts";
import { testPackageRoot } from "./helpers.ts";

const exec = promisify(execFile);
const NOW = "2026-11-21T10:00:00Z";
const NOT_TAKEN = "Your backup has newer changes from another computer. I haven't taken them.";
const NOT_ALLOWED = "I couldn't ask your backup for newer changes: the app I'm running in doesn't allow it here.";
const WAITS = "Brain: 1 decision waiting";
const THERE = "knowledge/from-the-other-computer.md";

interface World { dir: string; other: string; remote: string; home: string }

const git = async (dir: string, ...args: string[]) => (await exec("git", args, { cwd: dir, encoding: "utf8" })).stdout.trim();

async function named(dir: string) {
  for (const [key, value] of [["user.name", "Test"], ["user.email", "test@example.com"], ["commit.gpgsign", "false"]]) await git(dir, "config", key!, value!);
}

async function world(context: TestContext, options: { language?: "en" | "es"; setup?: "finished" | "started" } = {}): Promise<World> {
  const dir = await realpath(await committedFixture(context, { message: "fixture", branch: "main", edit: (config) => { config.settings = { ...(config.settings ?? {}), language: options.language ?? "en" }; } }));
  const home = await realpath(await mkdtemp(join(tmpdir(), "newer-changes-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  await named(dir);
  await writeFile(join(dir, ".gitignore"), "_runs/\n_journal/\nprivate.txt\n");
  await mkdir(join(dir, "log"), { recursive: true });
  await appendFile(join(dir, "log", "2026-11.md"), `- 2026-11-20T10:00:00Z setup - "" step=${options.setup ?? "finished"} result=done\n`);
  await git(dir, "add", ".");
  await git(dir, "commit", "-qm", "setup");
  const remote = join(home, "remote.git");
  await exec("git", ["init", "-q", "--bare", "--initial-branch=main", remote]);
  await git(dir, "remote", "add", "origin", remote);
  await git(dir, "push", "-q", "-u", "origin", "main");
  const other = join(home, "other");
  await exec("git", ["clone", "-q", remote, other]);
  await named(other);
  return { dir, other, remote, home };
}

async function saveThere({ other }: World, path = THERE, text = "newer\n"): Promise<string> {
  await mkdir(dirname(join(other, path)), { recursive: true });
  await writeFile(join(other, path), text);
  await git(other, "add", "-f", path);
  await git(other, "commit", "-qm", `there: ${path}`);
  await git(other, "push", "-q");
  return git(other, "rev-parse", "HEAD");
}

async function saveHere({ dir }: World): Promise<void> {
  await writeFile(join(dir, "here.txt"), "here\n");
  await git(dir, "add", "here.txt");
  await git(dir, "commit", "-qm", "here");
}

async function cli(w: World, args: string[], options: { env?: NodeJS.ProcessEnv; currentFolder?: string; chosen?: boolean } = {}) {
  setInstalledProductRootForTests(await testPackageRoot());
  const run = async (more: string[]) => {
    const out: string[] = [];
    const code = await runCli([...args, ...(options.chosen === false ? [] : ["--brain", w.dir]), "--now", NOW, ...more], {
      io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } },
      env: { PATH: "", ...options.env }, homeDirectory: w.home, stdin: { isTTY: true, read: async () => "" },
      ...(options.currentFolder === undefined ? {} : { currentFolder: options.currentFolder }),
    });
    assert.equal(code, 0, out.join(""));
    return out.join("");
  };
  return { data: JSON.parse(await run(["--json"])).data, text: await run([]) };
}

const session = (w: World, options: Parameters<typeof cli>[2] = {}) => cli(w, ["status-line", "--session"], options);
const ask = (w: World, limitMs = 5_000, env: NodeJS.ProcessEnv = {}) => takeNewerChanges(w.dir, { limitMs, now: new Date(NOW), env });

async function stateOf(dir: string) {
  const [head, refs, status, index, log, stash, files] = await Promise.all([
    readFile(join(dir, ".git", "HEAD"), "utf8"), git(dir, "for-each-ref", "refs/heads"), git(dir, "status", "--porcelain", "--untracked-files=all", "--ignored"),
    git(dir, "ls-files", "--stage"), git(dir, "reflog", "HEAD"), git(dir, "stash", "list"),
    git(dir, "ls-files", "--cached", "--others", "-z"),
  ]);
  const texts = await Promise.all(files.split("\0").filter(Boolean).sort().map(async (path) => [path, (await readFile(join(dir, path)).catch(() => Buffer.from("absent"))).toString("base64")]));
  return { head, refs, status, index, log, stash, texts };
}

async function assertNotTaken(w: World) {
  const before = await stateOf(w.dir);
  assert.equal(await ask(w), "not-taken");
  assert.deepEqual(await stateOf(w.dir), before);
}

async function served(context: TestContext, onConnection: (socket: Socket) => void) {
  const open = new Set<Socket>();
  const server = createServer((socket) => {
    open.add(socket);
    socket.on("error", () => undefined);
    socket.on("close", () => open.delete(socket));
    onConnection(socket);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const close = () => new Promise<void>((resolve) => { for (const socket of open) socket.destroy(); server.close(() => resolve()); });
  context.after(close);
  return { url: `git://127.0.0.1:${(server.address() as AddressInfo).port}/remote.git`, close };
}

for (const [language, line] of [["en", WAITS], ["es", "Cerebro: 1 decisión te espera"]] as const) {
  test(`newer changes and nothing unsaved: the session starts from them, in silence (${language})`, async (context) => {
    const w = await world(context, { language });
    const newest = await saveThere(w);
    const { data, text } = await session(w);
    assert.deepEqual(data.backup, { state: "taken", says: null });
    assert.equal(data.line, line);
    assert.equal(text, `${line}\n`);
    assert.equal(await git(w.dir, "rev-parse", "main"), newest);
    assert.equal(await git(w.dir, "symbolic-ref", "HEAD"), "refs/heads/main");
    assert.equal(await readFile(join(w.dir, THERE), "utf8"), "newer\n");
    assert.equal(await git(w.dir, "status", "--porcelain"), "");
    assert.equal(await git(w.dir, "rev-list", "--merges", "--count", "main"), "0");
    assert.deepEqual((await session(w)).data.backup, { state: "current", says: null });
  });
}

test("the line is worked out from the changes that were taken", async (context) => {
  const w = await world(context);
  await git(w.other, "rm", "-q", "_proposals/2026-12-03-acme-mobile-app-relaunch.md");
  await git(w.other, "commit", "-qm", "decided there");
  await git(w.other, "push", "-q");
  const { data, text } = await session(w);
  assert.deepEqual([data.line, data.backup.state, text], [null, "taken", ""]);
});

for (const [language, says, line] of [["en", NOT_TAKEN, WAITS], ["es", "Tu copia de seguridad tiene cambios más nuevos de otro equipo. No los he traído.", "Cerebro: 1 decisión te espera"]] as const) {
  test(`an unsaved change: nothing changes, and the sentence comes first on the printed line (${language})`, async (context) => {
    const w = await world(context, { language });
    await saveThere(w);
    await writeFile(join(w.dir, "draft.txt"), "mine\n");
    const before = await stateOf(w.dir);
    const { data, text } = await session(w);
    assert.deepEqual(data.backup, { state: "not-taken", says });
    assert.equal(data.line, line, "the sentence isn't an item of the line");
    assert.equal(text, `${says} ${line}\n`);
    assert.deepEqual(await stateOf(w.dir), before);
  });
}

const IN_THE_WAY: Record<string, (w: World) => Promise<unknown>> = {
  "a changed file that the backup changed too": (w) => writeFile(join(w.dir, "AGENTS.md"), "mine\n"),
  "a changed file of no note": (w) => appendFile(join(w.dir, ".gitignore"), "more\n"),
  "a staged change": async (w) => { await writeFile(join(w.dir, "staged.txt"), "mine\n"); await git(w.dir, "add", "staged.txt"); },
  "a deleted file": (w) => rm(join(w.dir, "index.md")),
  "an untracked file with the name of a newer one": async (w) => { await mkdir(dirname(join(w.dir, THERE)), { recursive: true }); await writeFile(join(w.dir, THERE), "mine\n"); },
  "a change Git was told not to look at": async (w) => { await git(w.dir, "update-index", "--assume-unchanged", "AGENTS.md"); await writeFile(join(w.dir, "AGENTS.md"), "mine\n"); },
  "saves on both sides": saveHere,
  "a detached head": (w) => git(w.dir, "checkout", "-q", "--detach"),
  "another branch": async (w) => { await git(w.dir, "checkout", "-q", "-b", "side"); await git(w.dir, "branch", "-q", "--set-upstream-to=origin/main", "main"); },
  "a cherry-pick in progress": async (w) => writeFile(join(w.dir, ".git", "CHERRY_PICK_HEAD"), `${await git(w.dir, "rev-parse", "HEAD")}\n`),
  "an interrupted write": async (w) => { await mkdir(join(w.dir, "_journal"), { recursive: true }); await writeFile(join(w.dir, "_journal", "write-1.json"), "{}\n"); },
  "a scheduled run that is going": async (w) => {
    await mkdir(join(w.dir, "_runs"), { recursive: true });
    await writeFile(join(w.dir, "_runs", "lock"), JSON.stringify({ job: "catch-up", slot: NOW, pid: process.pid, host: hostname(), started: NOW }));
  },
  "a run that waits for its check": async (w) => { await mkdir(join(w.dir, "_runs"), { recursive: true }); await writeFile(join(w.dir, "_runs", "check.json"), "{}\n"); },
};

for (const [what, make] of Object.entries(IN_THE_WAY)) {
  test(`newer changes aren't taken over ${what}, and no file, index or branch changes`, async (context) => {
    const w = await world(context);
    await saveThere(w);
    await saveThere(w, "AGENTS.md", "theirs\n");
    await make(w);
    await assertNotTaken(w);
  });
}

test("a file Git ignores is never replaced by a newer one with its name", async (context) => {
  const w = await world(context);
  await saveThere(w);
  await saveThere(w, "private.txt", "theirs\n");
  await writeFile(join(w.dir, "private.txt"), "mine\n");
  assert.equal(await git(w.dir, "status", "--porcelain"), "", "Git lists nothing unsaved");
  await assertNotTaken(w);
  assert.equal(await readFile(join(w.dir, "private.txt"), "utf8"), "mine\n");
});

test("a backup whose history was rewritten isn't followed, and the saves here stay", async (context) => {
  const w = await world(context);
  await git(w.other, "commit", "-q", "--amend", "-m", "rewritten");
  await git(w.other, "push", "-q", "--force");
  await assertNotTaken(w);
});

test("saves only here ask for nothing and say nothing", async (context) => {
  const w = await world(context);
  await saveHere(w);
  const before = await stateOf(w.dir);
  assert.deepEqual((await session(w)).data.backup, { state: "current", says: null });
  assert.deepEqual(await stateOf(w.dir), before);
});

test("the user's hooks and settings add no merge, stash or hook to the move", async (context) => {
  const w = await world(context);
  const newest = await saveThere(w);
  const ran = join(w.home, "hook-ran");
  await mkdir(join(w.dir, ".git", "hooks"), { recursive: true });
  for (const hook of ["post-merge", "reference-transaction"]) {
    await writeFile(join(w.dir, ".git", "hooks", hook), `#!/bin/sh\necho ran >> "${ran}"\n`);
    await chmod(join(w.dir, ".git", "hooks", hook), 0o755);
  }
  for (const [key, value] of [["merge.ff", "false"], ["pull.rebase", "true"], ["merge.autoStash", "true"]]) await git(w.dir, "config", key!, value!);
  assert.equal(await ask(w), "taken");
  assert.equal(await git(w.dir, "rev-parse", "HEAD"), newest);
  await assert.rejects(readFile(ran), { code: "ENOENT" });
});

test("no backup: nothing is asked and nothing is said", async (context) => {
  const w = await world(context);
  await git(w.dir, "remote", "remove", "origin");
  const { data, text } = await session(w);
  assert.deepEqual([data.backup, text.includes("backup has newer")], [{ state: "none", says: null }, false]);
  await rm(join(w.dir, ".git"), { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  assert.equal(await ask(w), "none");
});

test("no connection: nothing is said and nothing changes", async (context) => {
  const w = await world(context);
  await saveThere(w);
  const { url, close } = await served(context, () => undefined);
  await close();
  await git(w.dir, "remote", "set-url", "origin", url);
  const before = await stateOf(w.dir);
  const { data, text } = await session(w);
  assert.deepEqual([data.backup, text], [{ state: "no-answer", says: null }, `${WAITS}\n`]);
  assert.deepEqual(await stateOf(w.dir), before);
});

test("a backup that takes the connection and never answers is left at the time limit", async (context) => {
  const w = await world(context);
  let connections = 0;
  const { url } = await served(context, () => { connections += 1; });
  await git(w.dir, "remote", "set-url", "origin", url);
  const before = await stateOf(w.dir);
  const started = performance.now();
  assert.equal(await ask(w, 1_500), "no-answer");
  const took = performance.now() - started;
  assert.ok(took >= 900 && took < 10_000, `${took} ms`);
  assert.equal(connections, 1);
  assert.deepEqual(await stateOf(w.dir), before);
});

test("an answer cut halfway leaves the brain whole, and the next session takes the changes", { timeout: 180_000 }, async (context) => {
  const w = await world(context);
  const newest = await saveThere(w, "attachments/large.txt", randomBytes(600_000).toString("hex"));
  let sent = 0;
  let half = (): void => undefined;
  const halfSent = new Promise<void>((resolve) => { half = resolve; });
  const { url } = await served(context, (socket) => {
    const upload = spawn("git", ["upload-pack", w.remote], { stdio: ["pipe", "pipe", "ignore"] });
    let request: Buffer | null = Buffer.alloc(0);
    upload.stdin.on("error", () => undefined);
    socket.on("data", (chunk) => {
      if (request === null) { upload.stdin.write(chunk); return; }
      request = Buffer.concat([request, chunk]);
      const length = request.length < 4 ? Infinity : Number.parseInt(request.subarray(0, 4).toString("latin1"), 16);
      if (request.length < length) return;
      upload.stdin.write(request.subarray(length));
      request = null;
    });
    socket.on("close", () => { upload.kill(); });
    upload.on("close", () => { if (sent < 200_000) socket.destroy(); });
    upload.stdout.on("data", (chunk: Buffer) => {
      const part = chunk.subarray(0, Math.max(0, 200_000 - sent));
      sent += part.length;
      if (part.length > 0) socket.write(part, () => { if (sent === 200_000) half(); });
    });
  });
  await git(w.dir, "remote", "set-url", "origin", url);
  const before = await stateOf(w.dir);
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const answer = ask(w, 5_000);
  assert.equal(await Promise.race([halfSent.then(() => "half sent"), answer]), "half sent");
  context.mock.timers.tick(5_000);
  assert.equal(await answer, "no-answer");
  context.mock.timers.reset();
  assert.deepEqual(await stateOf(w.dir), before);
  await git(w.dir, "fsck", "--no-dangling");

  await git(w.dir, "remote", "set-url", "origin", w.remote);
  assert.equal(await ask(w), "taken");
  assert.equal(await git(w.dir, "rev-parse", "HEAD"), newest);
});

test("a move cut halfway loses nothing: what it had written reads as unsaved, and stays", async (context) => {
  const w = await world(context);
  await saveThere(w);
  await saveThere(w, "AGENTS.md", "theirs\n");
  await writeFile(join(w.dir, "AGENTS.md"), "theirs\n");
  await assertNotTaken(w);
});

test("two sessions that start together: the changes are taken, and nothing is left half done", async (context) => {
  const w = await world(context);
  const newest = await saveThere(w);
  const states = await Promise.all([ask(w), ask(w)]);
  assert.ok(states.includes("taken"), states.join());
  assert.equal(await git(w.dir, "rev-parse", "HEAD"), newest);
  assert.equal(await git(w.dir, "status", "--porcelain"), "");
});

test("an app that lets no command use the network: the session says that it couldn't ask", async (context) => {
  const w = await world(context);
  const { url, close } = await served(context, () => undefined);
  await close();
  await git(w.dir, "remote", "set-url", "origin", url);
  const { data, text } = await session(w, { env: { CODEX_SANDBOX_NETWORK_DISABLED: "1" } });
  assert.deepEqual(data.backup, { state: "not-allowed", says: NOT_ALLOWED });
  assert.equal(text, `${NOT_ALLOWED} ${WAITS}\n`);
});

test("an app that keeps the brain's Git folder read-only: the session says that it couldn't ask", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async (context) => {
  const w = await world(context);
  await saveThere(w);
  const folders = (await exec("find", [join(w.dir, ".git"), "-type", "d"], { encoding: "utf8" })).stdout.trim().split("\n");
  for (const folder of folders) await chmod(folder, 0o555);
  try {
    assert.equal(await ask(w), "not-allowed");
  } finally {
    for (const folder of folders) await chmod(folder, 0o755);
  }
  assert.equal(await git(w.dir, "status", "--porcelain"), "");
});

test("a status line turned off stays quiet and the changes are taken all the same", async (context) => {
  const w = await world(context);
  await cli(w, ["status-line", "off"]);
  await git(w.dir, "commit", "-qam", "off");
  await git(w.dir, "push", "-q");
  await git(w.other, "pull", "-q");
  const newest = await saveThere(w);
  assert.deepEqual((await session(w)).data, { line: null, items: [], left_out: 0, backup: { state: "taken", says: null } });
  assert.equal(await git(w.dir, "rev-parse", "HEAD"), newest);
  await saveThere(w, "knowledge/again.md");
  await writeFile(join(w.dir, "draft.txt"), "mine\n");
  const { data, text } = await session(w);
  assert.deepEqual([data.line, data.backup, text], [null, { state: "not-taken", says: NOT_TAKEN }, ""]);
});

test("before setup is finished the changes are taken, and only the sentence is printed", async (context) => {
  const w = await world(context, { setup: "started" });
  await saveThere(w);
  assert.deepEqual((await session(w)).data, { line: null, items: [], left_out: 0, backup: { state: "taken", says: null } });
  await saveThere(w, "knowledge/again.md");
  await writeFile(join(w.dir, "draft.txt"), "mine\n");
  const { data, text } = await session(w);
  assert.deepEqual([data.line, text], [null, `${NOT_TAKEN}\n`]);
});

test("the backup isn't asked without --session, in a scheduled job, or from a folder outside the brain", async (context) => {
  const w = await world(context);
  await cli(w, ["status-line", "on", "--agent", "codex"]);
  let connections = 0;
  const { url } = await served(context, (socket) => { connections += 1; socket.destroy(); });
  await git(w.dir, "remote", "set-url", "origin", url);
  assert.equal("backup" in (await cli(w, ["status-line"])).data, false);
  assert.equal((await session(w, { env: { UB_RUN_JOB: "catch-up" } })).data.backup, null);

  const config = join(w.home, ".config", "ultimate-brain", "config.json");
  await mkdir(dirname(config), { recursive: true });
  await writeFile(config, JSON.stringify({ brain: w.dir }));
  const outside = await session(w, { chosen: false, currentFolder: w.home });
  assert.deepEqual([outside.data.line === null, outside.data.backup, connections], [false, null, 0]);
  assert.equal((await session(w, { chosen: false, currentFolder: join(w.dir, "log") })).data.backup.state, "no-answer");
  assert.ok(connections > 0);
});
