import { rm } from "node:fs/promises";
import { hostname } from "node:os";
import { join } from "node:path";

import type { CommandContext } from "./command.ts";
import { BrainError } from "./errors.ts";
import { removeRunFolder } from "./run-folder.ts";
import { changeOwner, createLock, LOCK_PATH, lockIsLive, lockOf, lockText, readLock, readRunLog, removeLockIf, unreadableLockIsHeld, updateRunLog, UPGRADE_LOCK, type Lock } from "./run-log.ts";
import { JOB_NAMES, scheduleSetting } from "./schedule.ts";
import { formatTimestamp } from "./time.ts";
import { runDueTexts } from "../text/schedule.ts";
import { scheduleTexts } from "../text/upgrade.ts";

export async function removeFolder(runId: string): Promise<void> {
  const left = await removeRunFolder(runId);
  if (left !== null) process.stderr.write(runDueTexts().folder_left(left));
}

async function markDied(root: string, lock: Lock, now: Date): Promise<void> {
  const job = JOB_NAMES.find((name) => name === lock.job);
  if (job === undefined) return;
  const died = (await readRunLog(root, job)).runs.filter((run) => run.slot === lock.slot && run.outcome === "running").map((run) => run.id);
  for (const id of died) await removeFolder(id);
  await updateRunLog(root, job, (log) => ({
    ...log,
    runs: log.runs.map((run) => (died.includes(run.id) ? { ...run, ended: formatTimestamp(now), outcome: "failed", reason: "died" } : run)),
  }));
}

export async function lockIsHeld(root: string, text: string, now: Date, host: string): Promise<boolean> {
  const lock = lockOf(text);
  return lock === null ? unreadableLockIsHeld(root, now) : lockIsLive(lock, now, host);
}

export function takeStaleLock(root: string, seen: string, now: Date): Promise<boolean> {
  return changeOwner(root, now, async () => {
    if ((await lockText(root)) !== seen) return false;
    const lock = lockOf(seen);
    if (lock !== null) await markDied(root, lock, now);
    await rm(join(root, LOCK_PATH), { force: true });
    return true;
  }).catch(() => false);
}

const onSchedule = (config: Record<string, unknown>): boolean => {
  const setting = scheduleSetting(config);
  return typeof setting === "object" && setting !== null;
};

const hostOf = ({ environment }: CommandContext): string => environment.hostname ?? hostname();

async function busy(root: string): Promise<BrainError> {
  const say = scheduleTexts();
  return new BrainError("BRAIN_BUSY", (await readLock(root))?.job === UPGRADE_LOCK ? say.upgrade_going : say.run_going);
}

export async function runGoing(context: CommandContext): Promise<BrainError | null> {
  const root = context.brain!.root;
  const seen = onSchedule(context.brain!.config) ? await lockText(root) : null;
  return seen !== null && await lockIsHeld(root, seen, context.now, hostOf(context)) ? busy(root) : null;
}

export async function whileRunsWait<T>(context: CommandContext, work: () => Promise<T>): Promise<T> {
  const root = context.brain!.root;
  if (!onSchedule(context.brain!.config)) return work();
  const host = hostOf(context);
  const seen = await lockText(root);
  if (seen !== null && (await lockIsHeld(root, seen, context.now, host) || !(await takeStaleLock(root, seen, context.now)))) throw await busy(root);
  const started = formatTimestamp(context.now);
  const own = await createLock(root, { job: UPGRADE_LOCK, slot: started, pid: process.pid, host, started }).catch(() => null);
  if (own === null) throw await busy(root);
  try {
    return await work();
  } finally {
    await removeLockIf(root, context.now, own).catch(() => false);
  }
}
