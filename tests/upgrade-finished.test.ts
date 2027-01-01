import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { computeIntegrity } from "../src/lib/skills-snapshot.ts";
import { brain, initCopy } from "./helpers.ts";

const NOW = "2026-12-03T10:22:00Z";
const LOG = "log/2026-12.md";
const SKILL = ".agents/skills/brain-query/SKILL.md";
const LEFT_OVER = ".agents/skills/brain-query/left-over.md";
const exec = promisify(execFile);

async function cutShort(context: TestContext, kept: "staged" | "unstaged") {
  const home = await mkdtemp(join(tmpdir(), "brain-finished-"));
  context.after(() => rm(home, { recursive: true, force: true }));
  const target = join(home, "brain");
  const init = await initCopy(target, { now: NOW });
  assert.equal(init.code, 0, init.stderr);
  const git = async (...args: string[]) => (await exec("git", args, { cwd: target, maxBuffer: 64 * 1024 * 1024 })).stdout;
  const at = (path: string) => join(target, path);
  const upgrade = (...extra: string[]) => brain(["upgrade", "--brain", target, "--now", NOW, "--json", ...extra], home);
  const older = "From an older version.\n";
  await writeFile(at(LEFT_OVER), older);
  const lock = JSON.parse(await readFile(at("skills.lock.json"), "utf8"));
  const { files } = lock.snapshot.skills.find(({ name }: { name: string }) => name === "brain-query");
  files.push({ path: "left-over.md", sha256: createHash("sha256").update(older).digest("hex"), bytes: older.length });
  files.sort((a: { path: string }, b: { path: string }) => (a.path < b.path ? -1 : 1));
  Object.assign(lock.snapshot, { version: "0.0.0-a", integrity: computeIntegrity(lock.snapshot.skills) });
  await writeFile(at("skills.lock.json"), JSON.stringify(lock));
  await rm(at(SKILL));
  await rm(at(".gitattributes"));
  await writeFile(at(".gitignore"), "mine.tmp\n");
  await writeFile(at("AGENTS.md"), (await readFile(at("AGENTS.md"), "utf8")).replace(/(rules:start[^\n]*\n)/, "$1An older rule.\n"));
  for (const args of [["init", "-q"], ["config", "user.name", "Test"], ["config", "user.email", "test@example.test"], ["add", "."], ["commit", "-qm", "init"]]) await git(...args);
  const whole = await upgrade();
  assert.equal(whole.code, 0, whole.stdout);
  await rm(at(".git/hooks/pre-commit"));
  const tree = await git("rev-parse", "HEAD^{tree}");
  const written = [...(whole.json.data.files as Array<{ path: string }>).map(({ path }) => path), LOG].sort();
  for (const path of [SKILL, LEFT_OVER, "AGENTS.md", ".gitignore", ".gitattributes"]) assert.ok(written.includes(path), path);
  await git("reset", "-q", kept === "staged" ? "--soft" : "--mixed", "HEAD~1");
  return { target, at, git, upgrade, tree, written };
}

const commitOf = async (git: (...args: string[]) => Promise<string>) => (await git("show", "--name-only", "--format=", "HEAD")).trim().split("\n").sort();

for (const kept of ["staged", "unstaged"] as const) {
  test(`an upgrade cut before its commit, with its files ${kept}, is committed by the next one as an uncut one would have`, async (context) => {
    const { git, upgrade, tree, written } = await cutShort(context, kept);
    const head = await git("rev-parse", "HEAD");
    const dry = await upgrade("--dry-run");
    assert.deepEqual([dry.code, dry.json.data.finished, dry.json.data.uncommitted], [0, written, { conflicts: [], unrelated: [] }], dry.stdout);
    assert.equal(await git("rev-parse", "HEAD"), head);
    const again = await upgrade();
    assert.deepEqual([again.code, again.json.data.files, again.json.data.finished], [0, [], written], again.stdout);
    assert.ok(again.json.data.commit);
    assert.equal(await git("rev-parse", "HEAD^{tree}"), tree);
    assert.equal(await git("status", "--porcelain"), "");
    const third = await upgrade();
    assert.deepEqual([third.json.data.commit, third.json.data.finished], [null, []]);
  });
}

test("an upgrade cut before its line in the log is committed by the next one, with that line once", async (context) => {
  const { git, upgrade, tree, at } = await cutShort(context, "unstaged");
  const committed = await git("show", `HEAD:${LOG}`).catch(() => null);
  await (committed === null ? rm(at(LOG)) : writeFile(at(LOG), committed));
  assert.equal((await upgrade()).code, 0);
  assert.equal(await git("rev-parse", "HEAD^{tree}"), tree);
});

test("the next upgrade never commits a file the user changed since: it stays as it was, staged or not", async (context) => {
  const { git, upgrade, written, at } = await cutShort(context, "unstaged");
  const mine = { "AGENTS.md": `${await readFile(at("AGENTS.md"), "utf8")}A rule of my own.\n`, ".gitignore": `${await readFile(at(".gitignore"), "utf8")}more.tmp\n`, "notes.txt": "Mine.\n" };
  for (const [path, text] of Object.entries(mine)) await writeFile(at(path), text);
  const shipped = await readFile(at(SKILL), "utf8");
  await writeFile(at(SKILL), "My staged version.\n");
  await git("add", SKILL);
  await writeFile(at(SKILL), shipped);
  const left = [...Object.keys(mine), SKILL].sort();
  const result = await upgrade();
  assert.equal(result.code, 0, result.stdout);
  assert.deepEqual(result.json.data.uncommitted, { conflicts: [], unrelated: left });
  assert.deepEqual(await commitOf(git), written.filter((path) => !left.includes(path)));
  for (const [path, text] of Object.entries(mine)) assert.equal(await readFile(at(path), "utf8"), text);
  assert.equal(await git("show", `:${SKILL}`), "My staged version.\n");
});

test("a commit Git refuses leaves what the cut upgrade had written as it was, and a product file the user changed since still stops the next one", async (context) => {
  const { git, upgrade, written, at } = await cutShort(context, "staged");
  const before = await git("status", "--porcelain=v2");
  const hook = at(".git/hooks/pre-commit");
  await writeFile(hook, "#!/bin/sh\necho refused >&2\nexit 1\n");
  await chmod(hook, 0o755);
  const refused = await upgrade();
  assert.equal(refused.json.error?.code, "UPGRADE_NOT_COMMITTED", refused.stdout);
  assert.equal(await git("status", "--porcelain=v2"), before);
  await rm(hook);
  await writeFile(at(SKILL), "Mine now.\n");
  const stopped = await upgrade();
  assert.equal(stopped.json.error?.code, "UPGRADE_NEEDS_YOU", stopped.stdout);
  assert.equal(await readFile(at(SKILL), "utf8"), "Mine now.\n");
  await git("reset", "-q", "--", SKILL);
  await rm(at(SKILL));
  const ended = await upgrade();
  assert.equal(ended.code, 0, ended.stdout);
  assert.deepEqual(await commitOf(git), written);
});
