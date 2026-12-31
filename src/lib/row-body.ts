import { isRecord } from "./input.ts";
import { ok, type Reader } from "./notion-read.ts";
import type { PublishItem } from "./notion-write.ts";
import { textOfReply } from "./page-text.ts";
import { withoutFreshnessLine } from "./report-freshness.ts";
import { isReport, isWeekly, render, viewWithheld } from "./sync.ts";
import { textHash } from "./wording.ts";
import { staysEnglish } from "../text/language.ts";
import type { Workspace } from "./workspace.ts";
import { isDeepStrictEqual } from "node:util";

export type HeldBecause = "RENDER_AGAIN" | "WITHHELD" | "PUBLISH_ASK";
export interface PageText { body: string; weekly: boolean; report: boolean }
export interface TextsToSend { texts: ReadonlyMap<string, PageText>; held: ReadonlyMap<string, HeldBecause> }

const NOTE_LINE = /^\s*(?:your note|tu nota):/i;
const TICK = /^[\s>]*(?:[-*+]|\d+[.)])\s+\[([ xX])\]\s/;
const FENCE_OPENS = /^[\s>]*(?:`{3,}|~{3,})[^`]*$/;
const LIST_AND_QUOTE_SIGNS = /^\s*(?:(?:[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+|>\s?)\s*)+/;
const LINK_ADDRESS = /\]\((?:<[^<>]*>|(?:[^()\s]|\([^()\s]*\))*)(?:\s+(?:"[^"]*"|'[^']*'))?\)/g;
const TAG_NAMES = [
  "a", "abbr", "b", "blockquote", "br", "code", "del", "div", "em", "figcaption", "figure", "h[1-6]", "hr", "i", "iframe", "img", "ins", "kbd", "li", "mark", "ol", "p", "pre", "s", "small", "strong", "sub", "sup", "u", "ul",
  "details", "summary", "table", "thead", "tbody", "tfoot", "colgroup", "col", "tr", "td", "th", "callout", "toggle", "columns", "column", "audio", "video", "file", "pdf", "page", "database", "table_of_contents", "synced_block", "synced_block_reference", "empty-block", "custom-block", "span", "date", "mention(?:-[a-z-]+)?",
].join("|");
const TAG = new RegExp(`</?(?:${TAG_NAMES})(?:\\s+[a-zA-Z:-]+="[^"]*")*\\s*/?>`, "gi");
const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };

function asRead(text: string): string {
  return text
    .replace(/&(?:#(\d{1,6})|(amp|lt|gt|quot|apos|nbsp));/g, (_all, number: string | undefined, name: string | undefined) => number === undefined ? ENTITIES[name!]! : String.fromCodePoint(Number(number)))
    .replace(/\\([^\p{L}\p{N}\s])/gu, "$1")
    .replace(/<!--[\s\S]*?-->/g, "");
}

function lettersOf(line: string): string {
  if (FENCE_OPENS.test(line)) return "";
  return line.replace(TAG, "").replace(LIST_AND_QUOTE_SIGNS, "").replace(LINK_ADDRESS, "]").normalize("NFC").replace(/[^\p{L}\p{N}]/gu, "");
}

const linesOf = (text: string): string[] => asRead(text).split("\n");
const lettersIn = (text: string): string => linesOf(text).map(lettersOf).join("");
const ticksIn = (text: string): string => linesOf(text).map((line) => TICK.exec(line)?.[1]?.toLowerCase() ?? "").join("");

export function holdsBody(page: string, sent: string, weekly = false): boolean {
  const held = lettersIn(page);
  let from = 0;
  for (const line of linesOf(sent).filter((text) => !(weekly && NOTE_LINE.test(text))).map(lettersOf)) {
    const at = held.indexOf(line, from);
    if (at < 0) return false;
    from = at + line.length;
  }
  return true;
}

function baselineOf(page: string, text: PageText): string | null {
  if (lettersIn(page) !== lettersIn(text.body) || ticksIn(page) !== ticksIn(text.body)) return null;
  const converted = textOfReply(page);
  return converted === null ? null : textHash(text.report ? withoutFreshnessLine(converted) : converted);
}

export async function readsWhole(reader: Reader, pageId: string, text: PageText): Promise<{ whole: boolean; notionBody: string | null } | null> {
  const answer = await reader.request("GET", staysEnglish(`/pages/${pageId}/markdown?markdown_version=v1`));
  if (!ok(answer)) return null;
  const { markdown, truncated, unknown_block_ids: unread } = answer.body as { markdown?: unknown; truncated?: unknown; unknown_block_ids?: unknown };
  if (typeof markdown !== "string") return null;
  if (truncated === true || !holdsBody(markdown, text.body, text.weekly)) return { whole: false, notionBody: null };
  return { whole: true, notionBody: Array.isArray(unread) && unread.length > 0 ? null : baselineOf(markdown, text) };
}

export function editedSinceMade(page: Record<string, unknown>): boolean {
  const minute = (time: unknown): number => Math.floor(Date.parse(String(time)) / 60_000);
  return !(minute(page.last_edited_time) <= minute(page.created_time));
}

function rendered(workspace: Workspace, id: string, now: Date) {
  if (viewWithheld(workspace, id)) return null;
  const item = render(workspace, now, [id]).items[0];
  const note = workspace.get(id);
  if (note === undefined || item === undefined || item.action !== "create" || typeof item.body !== "string" || item.sections !== null) return null;
  return { item, text: { body: item.body, weekly: isWeekly(note), report: isReport(note) } };
}

function textRenderedNow(workspace: Workspace, item: PublishItem, now: Date): PageText | null {
  const own = rendered(workspace, item.id, now);
  if (own === null) return null;
  const same = item.database === own.item.database && item.database_id === own.item.database_id && item.body === own.text.body
    && ["@content", "@git_body"].every((key) => isDeepStrictEqual(item.published[key], own.item.published[key]))
    && Object.entries(item.properties).every(([name, property]) => isDeepStrictEqual(property, own.item.properties[name]));
  return same ? own.text : null;
}

export function textsToSend(workspace: Workspace, items: readonly PublishItem[], job: string | undefined, now: Date): TextsToSend {
  const texts = new Map<string, PageText>();
  const held = new Map<string, HeldBecause>();
  const publishes = isRecord(workspace.config.settings) && workspace.config.settings.publish === "auto";
  const newestWeek = workspace.notes.filter(isWeekly).sort((a, b) => String(a.attributes.week).localeCompare(String(b.attributes.week))).at(-1)?.id;
  for (const item of items) {
    if (item.action !== "create" || typeof item.body !== "string" || item.template !== undefined) continue;
    const document = item.database === "documents";
    if (!document && !(item.id === newestWeek && job === "weekly-review" && publishes)) continue;
    const text = textRenderedNow(workspace, item, now);
    if (document && viewWithheld(workspace, item.id)) held.set(item.id, "WITHHELD");
    else if (text === null) { if (document) held.set(item.id, "RENDER_AGAIN"); }
    else if (document && job !== undefined && job !== "" && !publishes) held.set(item.id, "PUBLISH_ASK");
    else texts.set(item.id, text);
  }
  return { texts, held };
}

export function textSent(workspace: Workspace, id: string, content: unknown, now: Date): PageText | null {
  const own = rendered(workspace, id, now);
  if (own === null || (own.item.database !== "documents" && !own.text.weekly)) return null;
  return content !== undefined && own.item.published["@content"] === content ? own.text : null;
}
