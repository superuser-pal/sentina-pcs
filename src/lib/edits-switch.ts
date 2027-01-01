import { copyNow } from "./backup.ts";
import type { Brain } from "./brain.ts";
import { isRecord } from "./input.ts";
import { notionEditsTexts } from "../text/notion-edits.ts";

export type WhyItAsks = "OFF" | "NOT_ANSWERED" | "SHARED" | "SHARING_UNKNOWN" | "NO_BACKUP";
export interface EditsSwitch { on: boolean; why: WhyItAsks | null }

const answerOf = ({ config }: Pick<Brain, "config">): unknown => (isRecord(config.settings) ? config.settings.notion_edits : undefined);
export const sharedOf = ({ config }: Pick<Brain, "config">): unknown => (isRecord(config.notion) ? config.notion.shared : undefined);

export async function editsSwitch(brain: Pick<Brain, "root" | "config">): Promise<EditsSwitch> {
  const asks = (why: WhyItAsks): EditsSwitch => ({ on: false, why });
  const answer = answerOf(brain);
  if (answer !== true) return asks(answer === false ? "OFF" : "NOT_ANSWERED");
  const shared = sharedOf(brain);
  if (shared !== false) return asks(shared === true ? "SHARED" : "SHARING_UNKNOWN");
  return (await copyNow(brain.root))?.works === true ? { on: true, why: null } : asks("NO_BACKUP");
}

export async function editsOffer(brain: Pick<Brain, "root" | "config">): Promise<string | null> {
  const shared = sharedOf(brain);
  if (answerOf(brain) !== undefined || shared === true || (await copyNow(brain.root))?.works !== true) return null;
  return notionEditsTexts().offer(shared === false);
}
