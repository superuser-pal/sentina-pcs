import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

import { World, type Step, type StepKind } from "./edits-world.ts";
import { ownCopy } from "./step-back-trip.ts";
import { published0250, thisAs0260, type Version } from "./two-versions.ts";

const exec = promisify(execFile);
const LOG = "2026-12.md";
const [SUMMARY, BUDGET, ROLE] = [0, 1, 5];
const USED: ReadonlyArray<readonly [StepKind, number, number]> = [["pull", SUMMARY, 4], ["switch", SUMMARY, 0], ["pull", SUMMARY, 4], ["type", SUMMARY, 1], ["type", BUDGET, 1], ["pull", SUMMARY, 1], ["brain_writes", ROLE, 1]];

export async function usedBrain(language: "en" | "es"): Promise<World> {
  const world = await World.make({ skill: "as_told", trip: { language } });
  for (const [id, [kind, cell, pick]] of USED.entries()) await world.take({ id, kind, cell, pick } satisfies Step);
  await world.trip!.saves();
  return world;
}

export async function goneBack(world: World): Promise<void> {
  const at = ["--brain", world.dir, "--now", world.now()];
  const older = await published0250();
  for (const [version, args] of [[thisAs0260(), ["upgrade", "--back"]], [older, ["upgrade"]], [older, ["index"]]] as const) {
    const ended = await version.run([...args, ...at], world.folder);
    assert.equal(ended.code, 0, ended.stdout);
  }
  await exec("git", ["add", "-A"], { cwd: world.dir, env: { ...process.env, PATH: older.path } });
  await exec("git", ["commit", "-q", "--allow-empty", "-m", "On 0.25.0"], { cwd: world.dir, env: { ...process.env, PATH: older.path } });
}

const inGit = async (dir: string, ...args: string[]): Promise<string[]> => (await exec("git", args, { cwd: dir })).stdout.split("\n").filter(Boolean);
const tree = async (dir: string): Promise<string[]> => (await inGit(dir, "ls-tree", "-r", "HEAD")).filter((line) => !/\tlog\//.test(line));

export const spread = (points: number) => (writes: number): number[] => [1, ...Array.from({ length: points }, (_, index) => Math.round((writes * (index + 1)) / (points + 1))), writes];
export const last = (count: number) => (writes: number): number[] => Array.from({ length: count }, (_, index) => writes - index);

export async function cutAtEachPoint(world: World, version: Version, command: readonly string[], points: (writes: number) => number[]): Promise<number> {
  const args = (dir: string): string[] => [...command, "--brain", dir, "--now", world.now()];
  const home = join(world.folder, "cuts");
  await mkdir(home);
  const fresh = async (name: string): Promise<string> => {
    const dir = join(home, name, "brain");
    await cp(world.dir, dir, { recursive: true });
    await ownCopy(dir, join(home, name, "copy"));
    return dir;
  };
  const whole = await fresh("whole");
  const writes = await version.writesOf(args(whole), home, whole);
  const wanted = await tree(whole);
  const upgrades = (await readFile(join(whole, "log", LOG), "utf8")).split("\n").filter((line) => line.includes(" upgrade - ")).length;
  const at = [...new Set(points(writes))];
  let cuts = 0;
  for (const write of at) {
    const dir = await fresh(`cut-${write}`);
    const cut = await version.cutAfter(write, args(dir), home, dir);
    if (cut.cut) cuts += 1;
    let again = await version.run(args(dir), home);
    if (again.json.error?.code === "RECOVERY_NEEDED") {
      const recovered = await version.run(["recover", "--brain", dir, "--now", world.now()], home);
      assert.equal(recovered.code, 0, `recover after a cut at write ${write} of ${writes}: ${recovered.stdout}`);
      again = await version.run(args(dir), home);
    }
    assert.equal(again.code, 0, `run again after a cut at write ${write} of ${writes}: ${again.stdout}`);
    const now = await tree(dir);
    assert.deepEqual([now.filter((line) => !wanted.includes(line)), wanted.filter((line) => !now.includes(line))], [[], []], `after a cut at write ${write} of ${writes}, the brain isn't what an uncut run leaves`);
    assert.equal((await readFile(join(dir, "log", LOG), "utf8")).split("\n").filter((line) => line.includes(" upgrade - ")).length, upgrades, `the log tells of the same upgrades after a cut at write ${write} of ${writes}`);
    assert.deepEqual(await inGit(dir, "status", "--porcelain"), [], `after a cut at write ${write} of ${writes}, the run again left files of its own uncommitted`);
    await rm(join(home, `cut-${write}`), { recursive: true, force: true, maxRetries: 5 });
  }
  return cuts;
}
