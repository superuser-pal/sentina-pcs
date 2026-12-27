import { isRecord } from "./input.ts";
import { ok, type Reader } from "./notion-read.ts";
import type { PublishItem, RowToMake } from "./notion-write.ts";
import { isWeekly, render, viewWithheld } from "./sync.ts";
import { staysEnglish } from "../text/language.ts";
import type { Workspace } from "./workspace.ts";
import { isDeepStrictEqual } from "node:util";

const NOTE_LINE = /^\s*(?:your note|tu nota):/i;

function lettersOf(line: string): string {
  return line.replace(/\\(.)/g, "$1").replace(/^\s*(?:[-*]\s+(?:\[[ xX]\]\s+)?|\d+\.\s+)/, "").replace(/\]\([^)\s]*\)/g, "").replace(/<\/?[a-z][^>]*>/gi, "").normalize("NFC").replace(/[^\p{L}\p{N}]/gu, "");
}

export function holdsBody(page: string, sent: string): boolean {
  const held = page.split("\n").map(lettersOf).join("");
  let from = 0;
  for (const line of sent.split("\n").filter((text) => !NOTE_LINE.test(text)).map(lettersOf)) {
    const at = held.indexOf(line, from);
    if (at < 0) return false;
    from = at + line.length;
  }
  return true;
}

export async function readsWhole(reader: Reader, pageId: string, sent: string): Promise<boolean | null> {
  const answer = await reader.request("GET", staysEnglish(`/pages/${pageId}/markdown?markdown_version=v1`));
  if (!ok(answer)) return null;
  const { markdown, truncated } = answer.body as { markdown?: unknown; truncated?: unknown };
  return typeof markdown === "string" ? truncated !== true && holdsBody(markdown, sent) : null;
}

function rowAsRendered(workspace: Workspace, id: string, now: Date) {
  if (viewWithheld(workspace, id)) return null;
  const item = render(workspace, now, [id]).items[0];
  return item?.action === "create" && item.database === "inbox" && typeof item.body === "string" && item.sections === null ? { ...item, body: item.body } : null;
}

export function weeklyRowToMake(workspace: Workspace, items: readonly PublishItem[], job: string | undefined, now: Date): RowToMake | null {
  if (job !== "weekly-review" || !isRecord(workspace.config.settings) || workspace.config.settings.publish !== "auto") return null;
  const report = workspace.notes.filter(isWeekly).sort((a, b) => String(a.attributes.week).localeCompare(String(b.attributes.week))).at(-1);
  const item = items.find((entry) => entry.id === report?.id);
  if (report === undefined || item === undefined || item.action !== "create" || item.template !== undefined) return null;
  const own = rowAsRendered(workspace, report.id, now);
  const same = own !== null && item.database === own.database && item.database_id === own.database_id && item.body === own.body
    && isDeepStrictEqual(item.published["@content"], own.published["@content"])
    && Object.entries(item.properties).every(([name, property]) => isDeepStrictEqual(property, own.properties[name]));
  return same ? { id: report.id, body: own.body } : null;
}

export function rowBodySent(workspace: Workspace, id: string, content: unknown, now: Date): string | null {
  const own = rowAsRendered(workspace, id, now);
  return own !== null && content !== undefined && own.published["@content"] === content ? own.body : null;
}
