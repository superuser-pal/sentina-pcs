import { backupFacts, type BackupFacts } from "./backup.ts";
import { branchCheck } from "./branch.ts";
import type { Brain } from "./brain.ts";
import { isRecord } from "./input.ts";

export type WhyItAsks = "OFF" | "NOT_ANSWERED" | "SHARED" | "SHARING_UNKNOWN" | "NO_BACKUP";
export interface EditsSwitch { on: boolean; why: WhyItAsks | null }

export const backupWorks = (facts: BackupFacts | null): boolean => facts !== null && facts.upstream !== null && facts.push_failed === null && facts.unreadable.length === 0;

export async function editsSwitch({ root, config }: Pick<Brain, "root" | "config">): Promise<EditsSwitch> {
  const asks = (why: WhyItAsks): EditsSwitch => ({ on: false, why });
  const answer = isRecord(config.settings) ? config.settings.notion_edits : undefined;
  if (answer !== true) return asks(answer === false ? "OFF" : "NOT_ANSWERED");
  const shared = isRecord(config.notion) ? config.notion.shared : undefined;
  if (shared !== false) return asks(shared === true ? "SHARED" : "SHARING_UNKNOWN");
  const { branch } = await branchCheck(root);
  return backupWorks(await backupFacts(root, branch)) ? { on: true, why: null } : asks("NO_BACKUP");
}
