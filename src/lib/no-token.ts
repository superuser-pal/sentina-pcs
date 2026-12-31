import { readFile } from "node:fs/promises";

import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { lastTouched, readLedgers } from "./inputs-ledger.ts";
import { databaseId } from "./modules.ts";
import { testApi, tokenNamed } from "./notion-access.ts";
import type { Job } from "./schedule.ts";
import { weeklySnapshotPath } from "./weekly-state.ts";

export const NO_TOKEN = "no-token";

export function noTokenSetUp(config: Record<string, unknown>, env: NodeJS.ProcessEnv): boolean {
  return testApi(env) === null && !tokenNamed(config);
}

export function requireNoToken(config: Record<string, unknown>, env: NodeJS.ProcessEnv): void {
  if (!noTokenSetUp(config, env)) throw new BrainError("USAGE", "--notion-failed no-token is for a brain with no Notion token set up, and this one has one: use it, or give login when it can't be used");
}

async function ledgerSays(root: string, slot: string, started: string): Promise<boolean> {
  const ledger = lastTouched((await readLedgers(root)).ledgers, (entry) => entry.slot === slot && entry.attempts.at(-1)! >= started);
  return ledger?.places.notion?.state === "not-set";
}

async function snapshotSays(root: string, home: string, started: string): Promise<boolean> {
  try {
    const snapshot: unknown = JSON.parse(await readFile(weeklySnapshotPath(root, home), "utf8"));
    return isRecord(snapshot) && snapshot.why === NO_TOKEN && typeof snapshot.as_of === "string" && Date.parse(snapshot.as_of) >= Date.parse(started);
  } catch {
    return false;
  }
}

export async function ranWithoutToken({ root, config, env, home, job, slot, started }: { root: string; config: Record<string, unknown>; env: NodeJS.ProcessEnv; home: string; job: Job; slot: string; started: string }): Promise<boolean> {
  if (!noTokenSetUp(config, env) || !["inbox", "meetings"].some((key) => databaseId(config, key) !== "")) return false;
  return job === "catch-up" ? ledgerSays(root, slot, started) : snapshotSays(root, home, started);
}
