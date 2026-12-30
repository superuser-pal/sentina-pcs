import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { open, rm } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";

import { branchCheck } from "./branch.ts";
import { interruptedWrite } from "./journal.ts";
import { readCheck } from "./run-check.ts";
import { lockIsLive, lockOf, lockText, unreadableLockIsHeld } from "./run-log.ts";
import { git, gitContext, gitOperation, readStatus } from "./upgrade-git.ts";
import { newerChangesTexts } from "../text/status.ts";

export const SESSION_LIMIT_MS = 5_000;
export const SCHEDULED_LIMIT_MS = 60_000;
const GRACE_MS = 500;
const OTHER_GIT_MS = 2_000;
const OTHER_GIT_STEP_MS = 100;
const NOTHING_BESIDE = ["-c", "core.hooksPath=/dev/null", "-c", "submodule.recurse=false", "-c", "gc.auto=0", "-c", "maintenance.auto=false"];

export type NewerState = "none" | "current" | "taken" | "not-taken" | "no-answer" | "not-allowed";
export interface NewerChanges { state: NewerState; says: string | null }

export interface AskBackup {
  limitMs: number;
  now: Date;
  env: NodeJS.ProcessEnv;
  host?: string;
  scheduled?: boolean;
}

export async function takeNewerChanges(root: string, ask: AskBackup): Promise<NewerState> {
  try {
    return await askAndTake(root, ask);
  } catch {
    return "no-answer";
  }
}

export function saidOf(state: NewerState): string | null {
  const say = newerChangesTexts();
  return state === "not-taken" ? say.not_taken : state === "not-allowed" ? say.not_allowed : null;
}

interface Upstream { ref: string; remote: string; branch: string }

async function askAndTake(root: string, ask: AskBackup): Promise<NewerState> {
  const upstreams = await upstreamsOf(root);
  if (upstreams.size === 0) return "none";
  const working = (await branchCheck(root)).branch?.working ?? null;
  const upstream = working === null ? undefined : upstreams.get(working);
  if (upstream === undefined) return "none";
  if (!(await fetched(root, upstream, ask.limitMs))) return await appForbids(root, ask.env) ? "not-allowed" : "no-answer";
  const newest = await read(root, ["for-each-ref", "--format=%(objectname)", upstream.ref]);
  if (newest === "") return "none";
  const state = await take(root, working!, newest, ask);
  if (state !== "not-taken") return state;
  return await otherGitEnded(root) || await count(root, `refs/heads/${working}..${newest}`) === 0 ? take(root, working!, newest, ask) : state;
}

async function upstreamsOf(root: string): Promise<Map<string, Upstream>> {
  const lines = (await read(root, ["for-each-ref", "--format=%(refname)%09%(upstream)%09%(upstream:remotename)%09%(upstream:remoteref)", "refs/heads"]).catch(() => "")).split("\n");
  const found = new Map<string, Upstream>();
  for (const line of lines) {
    const [name = "", ref = "", remote = "", branch = ""] = line.split("\t");
    if (ref !== "" && remote !== "" && remote !== "." && branch !== "") found.set(name.slice("refs/heads/".length), { ref, remote, branch });
  }
  return found;
}

async function take(root: string, working: string, newest: string, ask: AskBackup): Promise<NewerState> {
  const [missingHere, onlyHere] = await Promise.all([count(root, `refs/heads/${working}..${newest}`), count(root, `${newest}..refs/heads/${working}`)]);
  if (missingHere === 0) return "current";
  if (onlyHere > 0 || !(await nothingInTheWay(root, ask))) return "not-taken";
  await moveForward(root, newest);
  return (await read(root, ["rev-parse", `refs/heads/${working}`])) === newest ? "taken" : "not-taken";
}

async function nothingInTheWay(root: string, ask: AskBackup): Promise<boolean> {
  if (!(await branchCheck(root)).branch?.on_working) return false;
  if (interruptedWrite(root) !== "none" || (await readCheck(root)).found !== "none") return false;
  if (ask.scheduled !== true && await runIsGoing(root, ask)) return false;
  const context = await gitContext(root);
  if (context === null) return false;
  const status = await readStatus(root, context);
  return status.entries.length === 0 && (await gitOperation(root, status.unmerged)) === null;
}

async function runIsGoing(root: string, { now, host }: AskBackup): Promise<boolean> {
  const text = await lockText(root);
  if (text === null) return false;
  const lock = lockOf(text);
  return lock === null ? unreadableLockIsHeld(root, now) : lockIsLive(lock, now, host);
}

async function moveForward(root: string, commit: string): Promise<void> {
  const args = [...NOTHING_BESIDE, "-c", "merge.autoStash=false", "merge", "--ff-only", "--no-overwrite-ignore", "--quiet", commit];
  await ended(spawn("git", args, { cwd: root, env: quietly(), stdio: "ignore", ...ownGroup }));
}

async function fetched(root: string, { remote, branch }: Upstream, limitMs: number): Promise<boolean> {
  const args = [...NOTHING_BESIDE, "fetch", "--quiet", "--no-tags", "--no-prune", "--no-recurse-submodules", remote, branch];
  const child = spawn("git", args, { cwd: root, env: quietly(), stdio: "ignore", ...ownGroup });
  const ask = setTimeout(() => stop(child, "SIGTERM"), limitMs - GRACE_MS);
  const force = setTimeout(() => stop(child, "SIGKILL"), limitMs);
  try {
    return (await ended(child)) === 0;
  } finally {
    clearTimeout(ask);
    clearTimeout(force);
  }
}

const ownGroup = { detached: process.platform !== "win32", windowsHide: true };

function quietly(): NodeJS.ProcessEnv {
  return { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_ASKPASS: "", SSH_ASKPASS_REQUIRE: "never", GCM_INTERACTIVE: "never" };
}

function ended(child: ChildProcess): Promise<number | null> {
  return new Promise((resolve) => {
    child.once("error", () => resolve(null));
    child.once("exit", (code) => resolve(code));
  });
}

function stop(child: ChildProcess, signal: "SIGTERM" | "SIGKILL"): void {
  if (child.pid === undefined) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    return;
  }
  try {
    process.kill(-child.pid, signal);
  } catch {
    child.kill(signal);
  }
}

async function appForbids(root: string, env: NodeJS.ProcessEnv): Promise<boolean> {
  if ((env.CODEX_SANDBOX_NETWORK_DISABLED ?? "") !== "") return true;
  const probe = join(await gitFolder(root), `brain-can-write-${process.pid}`);
  try {
    await (await open(probe, "wx")).close();
    return false;
  } catch (error) {
    return ["EACCES", "EPERM", "EROFS"].includes((error as NodeJS.ErrnoException).code ?? "");
  } finally {
    await rm(probe, { force: true }).catch(() => undefined);
  }
}

async function otherGitEnded(root: string): Promise<boolean> {
  const lock = join(await gitFolder(root, "--git-dir"), "index.lock");
  if (!existsSync(lock)) return false;
  for (let waited = 0; waited < OTHER_GIT_MS; waited += OTHER_GIT_STEP_MS) {
    await pause(OTHER_GIT_STEP_MS);
    if (!existsSync(lock)) return true;
  }
  return false;
}

async function gitFolder(root: string, which = "--git-common-dir"): Promise<string> {
  const path = await read(root, ["rev-parse", which]);
  return isAbsolute(path) ? path : join(root, path);
}

async function count(root: string, range: string): Promise<number> {
  return Number(await read(root, ["rev-list", "--count", range]));
}

async function read(root: string, args: string[]): Promise<string> {
  return (await git(root, args)).stdout.toString("utf8").trim();
}
