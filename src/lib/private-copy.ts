import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

import type { BackupFacts } from "./backup.ts";
import type { ParsedLogLine } from "./log.ts";
import { saidPushReason } from "./push-reasons.ts";
import { readLog, type LogRead } from "./runs.ts";
import { attentionTexts, backupTexts } from "../text/status.ts";

const exec = promisify(execFile);
const ON_GITHUB = /^(?:(?:https?|ssh|git):\/\/(?:[^@/]*@)?(?:www\.|ssh\.)?github\.com(?::\d+)?\/|(?:[^@/\\]+@)?(?:ssh\.)?github\.com:)/i;
const ELSEWHERE_ONLINE = /^(?:(?!file:)[a-z][a-z0-9+.-]*:\/\/|[^/\\:]{2,}:)/i;

export type WhyNoCopy = "unreadable" | "by-choice" | "not-set-up" | "public" | "not-github" | "failed";
export interface PrivateCopy { works: boolean; send: boolean; declined: boolean; why: WhyNoCopy | null; reason: string | null }

const backupLines = (lines: readonly ParsedLogLine[]): ParsedLogLine[] => lines.filter(({ op, pairs }) => op === "setup" && pairs.step === "backup");
export const wentOnWithoutCopy = (lines: readonly ParsedLogLine[]): boolean => backupLines(lines).at(-1)?.pairs.result === "declined";
export const lastCopyCheck = (lines: readonly ParsedLogLine[]): ParsedLogLine | undefined => backupLines(lines).filter(({ pairs }) => pairs.result !== "declined").at(-1);

const markOf = (address: string): string => createHash("sha256").update(address).digest("hex").slice(0, 16);

async function originOf(root: string): Promise<string | null> {
  try {
    return (await exec("git", ["config", "--get", "remote.origin.url"], { cwd: root, encoding: "utf8" })).stdout.trim() || null;
  } catch {
    return null;
  }
}

export async function checkedAddress(root: string): Promise<Array<[string, string]>> {
  const origin = await originOf(root);
  return origin !== null && !ON_GITHUB.test(origin) && ELSEWHERE_ONLINE.test(origin) ? [["address", markOf(origin)]] : [];
}

function whyNone(facts: BackupFacts, origin: string | null, log: LogRead): WhyNoCopy | null {
  const check = lastCopyCheck(log.afterUnreadable);
  const { result, reason, address } = check?.pairs ?? {};
  if (facts.unreadable.length > 0) return "unreadable";
  if (origin === null) return wentOnWithoutCopy(log.afterUnreadable) ? "by-choice" : result === "failed" ? "failed" : "not-set-up";
  if (result === "failed" && reason === "remote-public") return "public";
  if (!ON_GITHUB.test(origin) && !(ELSEWHERE_ONLINE.test(origin) && result === "done" && address === markOf(origin))) return "not-github";
  if (check === undefined && log.unreadable.length > 0) return "unreadable";
  return result === "failed" || facts.upstream === null || facts.push_failed !== null ? "failed" : null;
}

function reasonOf(why: WhyNoCopy, origin: string | null, facts: BackupFacts): string {
  const { reasons } = backupTexts();
  if (why === "unreadable") return reasons.unread;
  if (why === "by-choice") return reasons.by_choice;
  if (why === "public") return reasons.anyone_opens_it;
  if (why === "not-github") return reasons.not_github;
  if (origin === null) return reasons.no_backup;
  if (facts.push_failed !== null) return saidPushReason(facts.push_failed.reason);
  return facts.upstream === null ? reasons.not_sent : reasons.check_failed;
}

export async function privateCopy(root: string, facts: BackupFacts | null, log: LogRead): Promise<PrivateCopy | null> {
  if (facts === null) return null;
  const origin = await originOf(root);
  const why = whyNone(facts, origin, log);
  const isPublic = lastCopyCheck(log.afterUnreadable)?.pairs.reason === "remote-public";
  return { works: why === null, send: origin !== null && !isPublic, declined: wentOnWithoutCopy(log.afterUnreadable), why, reason: why === null ? null : reasonOf(why, origin, facts) };
}

export async function noCopyByChoice(root: string): Promise<boolean> {
  return await originOf(root) === null && wentOnWithoutCopy((await readLog(root)).afterUnreadable);
}

export function backupLine(facts: BackupFacts, copy: PrivateCopy | null, onWorkingBranch: boolean, push: string): string | null {
  const { push_failed: notBackedUp } = attentionTexts();
  const { reasons, remind } = backupTexts();
  if (!onWorkingBranch && (copy === null || copy.works || copy.why === "failed")) return notBackedUp(reasons.off_branch);
  if (copy !== null && copy.reason !== null) return notBackedUp(copy.reason);
  return push === "remind" && facts.ahead !== null && facts.ahead > 0 ? remind(facts.ahead) : null;
}
