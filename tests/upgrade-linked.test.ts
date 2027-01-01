import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

import { brain, fixtureCopy, recordVersion, testPackageRoot } from "./helpers.ts";
import { run } from "./skills-fixtures.ts";
import { skillsDiffer } from "../src/lib/upgrade-projects.ts";
import { blockOf, changedPaths, treeDigest } from "./linked-block-fixture.ts";

const exec = promisify(execFile);
const REPO = join(import.meta.dirname, "..");
async function text(path: string): Promise<string> {
  return readFile(path, "utf8");
}

function projectsOf(run: { json: any }): Map<string, { state: string; reason: string | null; message: string | null; files: Array<{ path: string; action: string }> }> {
  const list = (run.json?.data?.projects ?? []) as Array<{ name: string; state: string; reason: string | null; message: string | null; files: Array<{ path: string; action: string }> }>;
  return new Map(list.map((project) => [project.name, project]));
}

const AT = "2026-12-03T10:22:00Z";

async function linkedBrain(context: import("node:test").TestContext, names: string[], register = names): Promise<{ dir: string; home: string; repo: (name: string) => string }> {
  const dir = await fixtureCopy(context);
  await recordVersion(dir);
  const home = join(dir, "..", "home");
  await mkdir(home);
  const repo = (name: string) => join(dir, "..", "projects", name);
  for (const name of names) {
    await mkdir(repo(name), { recursive: true });
    await exec("git", ["init", "-q"], { cwd: repo(name) });
    const linked = await brain(["link", repo(name), "--brain", dir, "--project", "prj-9x4t1b7e", "--json"], home);
    assert.equal(linked.code, 0, linked.stdout);
  }
  const config = JSON.parse(await text(join(dir, "brain.json")));
  config.repos = register.map((name) => ({ name, path: repo(name), area: "area-2m7c4h8n", patterns: ["docs/**"], commit: "" }));
  await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  return { dir, home, repo };
}

async function upgradeIn(dir: string, home: string, ...extra: string[]) {
  const result = await run(["upgrade", "--brain", dir, "--now", AT, "--json", ...extra], { product: await testPackageRoot(), home });
  assert.ok((result.json as any)?.ok, result.stdout || result.stderr);
  return { run: result as { code: number; json: any; stdout: string }, projects: projectsOf(result as { json: any }) };
}

test("a missing block, a CLAUDE.md block that differs, a global copy and a malformed .brain are unfinished; a source-only entry is not linked", async (context) => {
  const { dir, home, repo } = await linkedBrain(context, ["no-block", "claude-differs", "malformed", "fine"], ["no-block", "claude-differs", "malformed", "fine", "source-only"]);
  await mkdir(repo("source-only"), { recursive: true });
  await writeFile(join(repo("source-only"), "AGENTS.md"), "# A source repo\n");
  await writeFile(join(repo("no-block"), "AGENTS.md"), "# The block was deleted\n");
  await writeFile(join(repo("claude-differs"), "CLAUDE.md"), `# Claude\n\n${blockOf(await text(join(repo("claude-differs"), "AGENTS.md")))!.replace("Consult it", "Ask it")}\n`);
  await writeFile(join(repo("malformed"), ".brain"), "{ not json\n");
  const before = new Map(await Promise.all(["no-block", "claude-differs", "malformed", "source-only"].map(async (name) => [name, await treeDigest(repo(name))] as const)));

  const { run, projects } = await upgradeIn(dir, home);
  assert.deepEqual([...projects.entries()].map(([name, project]) => [name, project.state, project.reason]), [
    ["no-block", "unfinished", "block_missing"],
    ["claude-differs", "unfinished", "conflicting_copies"],
    ["malformed", "unfinished", "refused"],
    ["fine", "unchanged", null],
    ["source-only", "not_linked", null],
  ]);
  for (const [name, digest] of before) assert.deepEqual(changedPaths(digest, await treeDigest(repo(name))), [], name);
  assert.equal(run.code, 1);
  assert.match(run.json.data.next.at(-1), /^Start fresh agent sessions/);

  await mkdir(join(home, ".claude/skills/brain-query"), { recursive: true });
  const global = await upgradeIn(dir, home);
  assert.deepEqual([global.projects.get("fine")!.state, global.projects.get("fine")!.reason], ["unfinished", "conflicting_copies"]);
  assert.match(global.projects.get("fine")!.message!, /~\/\.claude\/skills\/brain-query/);
});

test("an upgraded project keeps its .brain repo name and placement, and a CLAUDE.md link to AGENTS.md stays a link", async (context) => {
  const { dir, home, repo } = await linkedBrain(context, ["renamed"]);
  const linked = await brain(["link", repo("renamed"), "--brain", dir, "--repo-name", "custom-name", "--json"], home);
  assert.equal(linked.code, 0, linked.stdout);
  await rm(join(repo("renamed"), "CLAUDE.md"));
  await symlink("AGENTS.md", join(repo("renamed"), "CLAUDE.md"));
  const agents = join(repo("renamed"), "AGENTS.md");
  await writeFile(agents, (await text(agents)).replace("--historical", "--old-flag"));

  const { run, projects } = await upgradeIn(dir, home);
  assert.equal(projects.get("renamed")!.state, "upgraded", run.stdout);
  assert.deepEqual(projects.get("renamed")!.files, [{ path: "AGENTS.md", action: "updated" }]);
  assert.match(await text(agents), /--historical/);
  const marker = JSON.parse(await text(join(repo("renamed"), ".brain")));
  assert.deepEqual([marker.repo, marker.project], ["custom-name", "prj-9x4t1b7e"]);
  assert.equal(run.code, 0);
  assert.equal(existsSync(join(repo("renamed"), "CLAUDE.md")), true);
});

test("a brain with no linked projects reports none, and still ends with the fresh-sessions line", async (context) => {
  const dir = await fixtureCopy(context);
  await recordVersion(dir);
  const { run } = await upgradeIn(dir, join(dir, ".."));
  assert.deepEqual(run.json.data.projects, []);
  assert.equal(run.json.data.asks.length, 1);
  assert.deepEqual(run.json.data.next.slice(1), [
    "Folders linked with brain link alone aren't tracked by the upgrade: register them with brain repo add, or run brain link there again.",
    "Start fresh agent sessions in the brain and in every project: a session opened before the upgrade keeps the old instructions.",
  ]);
  assert.equal(run.code, 0);
});

test("a folder that is gone and blocks that are damaged or doubled are unfinished and untouched, a dry run writes in no project, and a second upgrade finds nothing to do", async (context) => {
  const { dir, home, repo } = await linkedBrain(context, ["gone", "damaged", "doubled", "stale"]);
  const agents = (name: string) => join(repo(name), "AGENTS.md");
  await rm(repo("gone"), { recursive: true });
  const block = blockOf(await text(agents("damaged")))!;
  await writeFile(agents("damaged"), block.slice(0, block.lastIndexOf("<!--")));
  await writeFile(agents("doubled"), `${block}\n\n${block}\n`);
  await writeFile(agents("stale"), (await text(agents("stale"))).replace("--historical", "--old-flag"));
  const names = ["damaged", "doubled", "stale"];
  const digests = () => Promise.all(names.map((name) => treeDigest(repo(name))));
  const before = await digests();
  const states = (projects: ReadonlyMap<string, { state: string; reason: string | null }>) => [...projects.entries()].map(([name, project]) => [name, project.state, project.reason]);
  const unfinished = [["gone", "unfinished", "path_missing"], ["damaged", "unfinished", "block_damaged"], ["doubled", "unfinished", "conflicting_copies"]];

  const dry = await upgradeIn(dir, home, "--dry-run");
  assert.deepEqual(states(dry.projects).slice(0, 3), unfinished);
  assert.deepEqual(await digests(), before);

  const first = await upgradeIn(dir, home);
  assert.deepEqual(states(first.projects), [...unfinished, ["stale", "upgraded", null]]);
  const after = await digests();
  assert.deepEqual(after.slice(0, 2), before.slice(0, 2));
  const second = await upgradeIn(dir, home);
  assert.deepEqual(states(second.projects), [...unfinished, ["stale", "unchanged", null]]);
  assert.deepEqual(await digests(), after);
});

test("a project whose write fails is unfinished, with every file it had written restored", { skip: process.platform === "win32" ? "the test makes a folder read-only with chmod, which Windows ignores, so the write it expects to fail succeeds" : false }, async (context) => {
  const { dir, home, repo } = await linkedBrain(context, ["locked"]);
  const agents = join(repo("locked"), "AGENTS.md");
  const old = (await text(agents)).replace("--historical", "--old-flag");
  await writeFile(agents, old);
  const skill = join(repo("locked"), ".claude/skills/brain-query");
  await writeFile(join(skill, "SKILL.md"), "an edited copy\n");
  await chmod(skill, 0o555);
  let upgraded;
  try { upgraded = await upgradeIn(dir, home); } finally { await chmod(skill, 0o755); }
  const { run, projects } = upgraded;
  assert.deepEqual([projects.get("locked")!.state, projects.get("locked")!.reason, projects.get("locked")!.files], ["unfinished", "write_failed", []], run.stdout);
  assert.equal(await text(agents), old, "AGENTS.md, written before the failure, is restored");
  assert.equal(run.code, 1);
});

test("the definition check names the first skill file whose bytes aren't the snapshot's, in either tree", async (context) => {
  const dir = await fixtureCopy(context);
  const manifest = JSON.parse(await text(join(REPO, ".agents/skills/snapshot.json")));
  assert.equal(await skillsDiffer(dir, manifest.skills), null);
  await writeFile(join(dir, ".claude/skills/brain-query/SKILL.md"), "stale\n");
  assert.equal(await skillsDiffer(dir, manifest.skills), ".claude/skills/brain-query/SKILL.md doesn't hold the snapshot's bytes");
});
