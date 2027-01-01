import { execFile } from "node:child_process";
import { promisify } from "node:util";

import type { BackupFacts } from "./backup.ts";
import type { ParsedLogLine } from "./log.ts";
import { readLog, type LogRead } from "./runs.ts";
import { backupTexts } from "../text/status.ts";

const exec = promisify(execFile);
const ON_GITHUB = /^(?:(?:https?|ssh|git):\/\/(?:[^@/]*@)?(?:www\.|ssh\.)?github\.com(?::\d+)?\/|(?:[^@/\\]+@)?(?:ssh\.)?github\.com:)/i;
const ELSEWHERE_ONLINE = /^(?:(?!file:)[a-z][a-z0-9+.-]*:\/\/|[^/\\:]{2,}:)/i;

export type WhyNoCopy = "unreadable" | "by-choice" | "not-set-up" | "public" | "not-github" | "failed";
export interface PrivateCopy { works: boolean; why: WhyNoCopy | null; reason: string | null }

export const lastBackupLine = (lines: readonly ParsedLogLine[]): ParsedLogLine | undefined => lines.filter(({ op, pairs }) => op === "setup" && pairs.step === "backup").at(-1);

async function originOf(root: string): Promise<string | null> {
  try {
    return (await exec("git", ["config", "--get", "remote.origin.url"], { cwd: root, encoding: "utf8" })).stdout.trim() || null;
  } catch {
    return null;
  }
}

function whyNone(facts: BackupFacts, origin: string | null, log: LogRead): WhyNoCopy | null {
  const latest = lastBackupLine(log.afterUnreadable);
  const { result, reason } = latest?.pairs ?? {};
  if (facts.unreadable.length > 0) return "unreadable";
  if (origin === null) return result === "declined" ? "by-choice" : result === "failed" ? "failed" : "not-set-up";
  if (result === "failed" && reason === "remote-public") return "public";
  if (!ON_GITHUB.test(origin) && !(ELSEWHERE_ONLINE.test(origin) && result === "done")) return "not-github";
  if (latest === undefined && log.unreadable.length > 0) return "unreadable";
  return result === "failed" || facts.upstream === null || facts.push_failed !== null ? "failed" : null;
}

function reasonOf(why: WhyNoCopy | null, origin: string | null): string | null {
  const { reasons } = backupTexts();
  if (why === "by-choice") return reasons.by_choice;
  if (why === "public") return reasons.anyone_opens_it;
  if (why === "not-github") return reasons.not_github;
  return why !== null && why !== "unreadable" && origin === null ? reasons.no_backup : null;
}

export async function privateCopy(root: string, facts: BackupFacts | null, log: LogRead): Promise<PrivateCopy | null> {
  if (facts === null) return null;
  const origin = await originOf(root);
  const why = whyNone(facts, origin, log);
  return { works: why === null, why, reason: reasonOf(why, origin) };
}

export async function noCopyReason(root: string): Promise<string | null> {
  if (await originOf(root) !== null) return null;
  const { reasons } = backupTexts();
  return await noCopyByChoice(root) ? reasons.by_choice : reasons.no_backup;
}

export async function noCopyByChoice(root: string): Promise<boolean> {
  return await originOf(root) === null && lastBackupLine((await readLog(root)).afterUnreadable)?.pairs.result === "declined";
}
