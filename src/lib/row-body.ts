import { isRecord } from "./input.ts";
import { databaseId } from "./modules.ts";
import { compareCodePoints } from "./notes.ts";
import { ok, type Reader } from "./notion-read.ts";
import type { OpenWrite, PublishItem } from "./notion-write.ts";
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
const HTML = "a|abbr|b|blockquote|br|code|del|details|div|em|figcaption|figure|h[1-6]|hr|i|iframe|img|ins|kbd|li|mark|ol|p|pre|s|small|strong|sub|summary|sup|table|tbody|td|tfoot|th|thead|tr|u|ul";
const NOTION_TAGS = "audio|callout|col|colgroup|column|columns|custom-block|database|date|empty-block|file|mention(?:-[a-z-]+)?|page|pdf|span|synced_block|synced_block_reference|table_of_contents|toggle|video";
const tagsNamed = (names: string): RegExp => new RegExp(`</?(?:${names})(?:\\s+[a-zA-Z:-]+="[^"]*")*\\s*/?>`, "gi");
const HTML_TAG = tagsNamed(HTML);
const NOTION_TAG = tagsNamed(NOTION_TAGS);
const MARK = "\u0000";
const CODE = /(^[\t >]*(?:`{3,}|~{3,})[^\n]*\n[\s\S]*?^[\t >]*(?:`{3,}|~{3,})[ \t]*$|(?<![\\`])`[^`\n]+`(?!`))/m;
const LINE_NUMBER = /^\s*(\d+)[.)](?=\s|$)/;
const LATIN_1 = staysEnglish("nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml");
const ENTITIES: ReadonlyMap<string, string> = new Map([
  ...LATIN_1.split(" ").map((name, at): [string, string] => [name, String.fromCodePoint(0xa0 + at)]),
  ...Object.entries({ amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", ndash: "\u2013", mdash: "\u2014", lsquo: "\u2018", rsquo: "\u2019", sbquo: "\u201a", ldquo: "\u201c", rdquo: "\u201d", bdquo: "\u201e", bull: "\u2022", hellip: "\u2026", euro: "\u20ac", trade: "\u2122", larr: "\u2190", rarr: "\u2192", OElig: "\u0152", oelig: "\u0153", Scaron: "\u0160", scaron: "\u0161", Yuml: "\u0178" }),
]);
const ENTITY = /&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z][a-zA-Z0-9]{1,7}));/g;
const LINK_DEFINITION = /^[ \t>]*\[([^\]\n]+)\]:[ \t]+<?((?:[a-z][a-z0-9+.-]*:|[/#.])[^\s>]*)>?(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'|\([^)\n]*\)))?[ \t]*$/gim;
const COMMENT = /<!--[\s\S]*?-->/g;
const LINK_BY_LABEL = /\[([^\]\n]+)\]\[([^\]\n]+)\]/g;
const PAGE_MENTION = /<mention-page\s+url="([^"]*)"\s*(?:\/>|>\s*<\/mention-page>)/gi;
const NOTION_PAGE = /https?:\/\/(?:www\.|app\.)?notion\.(?:so|com)\/[^\s<>()[\]"]*?([0-9a-f]{32})(?![0-9a-f])(?:[?#][^\s<>()[\]"]*)?/gi;

function character(code: number): string {
  return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "\ufffd";
}

function withLinksResolved(text: string): string {
  const defined = new Set([...text.matchAll(LINK_DEFINITION)].map((match) => match[1]!.toLowerCase()));
  const used = new Set([...text.matchAll(LINK_BY_LABEL)].map((match) => match[2]!.toLowerCase()).filter((label) => defined.has(label)));
  return text
    .replace(LINK_DEFINITION, (line, label: string) => used.has(label.toLowerCase()) ? "" : line)
    .replace(LINK_BY_LABEL, (all, shown: string, label: string) => used.has(label.toLowerCase()) ? `[${shown}]` : all);
}

export function linesOf(text: string): string[] {
  return withLinksResolved(text.replace(COMMENT, MARK))
    .replace(NOTION_PAGE, "notionpage$1")
    .replace(ENTITY, (all, number: string | undefined, hex: string | undefined, name: string | undefined) => name === undefined ? character(number === undefined ? Number.parseInt(hex!, 16) : Number(number)) : ENTITIES.get(name) ?? all)
    .replace(/\\([^\p{L}\p{N}\s])/gu, "$1")
    .split("\n");
}

const withoutNotionTags = (text: string): string => text.replace(PAGE_MENTION, "$1").replace(NOTION_TAG, MARK);
const linesOfPage = (page: string): string[] => linesOf(page.split(CODE).map((part, at) => at % 2 === 1 ? part : withoutNotionTags(part)).join(""));

export function lettersOf(line: string): string {
  if (FENCE_OPENS.test(line)) return "";
  return line.replace(LIST_AND_QUOTE_SIGNS, "").replace(HTML_TAG, MARK).replace(LINK_ADDRESS, "]").normalize("NFC").replace(/[^\p{L}\p{N}]/gu, "");
}

const lettersIn = (lines: readonly string[]): string => lines.map(lettersOf).join("");
const ticksIn = (lines: readonly string[]): string => lines.map((line) => TICK.exec(line)?.[1]?.toLowerCase() ?? "").join("");

export function holdsBody(page: string, sent: string, weekly = false): boolean {
  const held = lettersIn(linesOfPage(page));
  let from = 0;
  for (const line of linesOf(sent).filter((text) => !(weekly && NOTE_LINE.test(text))).map(lettersOf)) {
    const at = held.indexOf(line, from);
    if (at < 0) return false;
    from = at + line.length;
  }
  return true;
}

export function marksDiffer(page: string, sent: string): boolean {
  const converted = textOfReply(page);
  if (converted === null) return true;
  const asSent = linesOf(sent);
  const marks = (lines: readonly string[]): string => lines.map((line) => line.replace(LINE_NUMBER, "1.").replace(/\s/g, "")).join("");
  const numbers = (lines: readonly string[]): string[] => lines.flatMap((line) => LINE_NUMBER.exec(line)?.[1] ?? []);
  const numbersOnPage = numbers(linesOfPage(page));
  return marks(linesOf(converted)) !== marks(asSent) || numbers(asSent).some((number, at) => number !== "1" && number !== numbersOnPage[at]);
}

function baselineOf(page: string, text: PageText): string | null {
  const [onPage, sent] = [linesOfPage(page), linesOf(text.body)];
  if (lettersIn(onPage) !== lettersIn(sent) || ticksIn(onPage) !== ticksIn(sent)) return null;
  const converted = textOfReply(page);
  return converted === null ? null : textHash(text.report ? withoutFreshnessLine(converted) : converted);
}

export interface PageRead { whole: boolean; notionBody: string | null; marksDiffer: boolean }

export async function readsWhole(reader: Reader, pageId: string, text: PageText): Promise<PageRead | null> {
  const answer = await reader.request("GET", staysEnglish(`/pages/${pageId}/markdown?markdown_version=v1`));
  if (!ok(answer)) return null;
  const { markdown, truncated, unknown_block_ids: unread } = answer.body as { markdown?: unknown; truncated?: unknown; unknown_block_ids?: unknown };
  if (typeof markdown !== "string") return null;
  if (truncated === true || !holdsBody(markdown, text.body, text.weekly)) return { whole: false, notionBody: null, marksDiffer: false };
  return { whole: true, notionBody: Array.isArray(unread) && unread.length > 0 ? null : baselineOf(markdown, text), marksDiffer: !text.weekly && marksDiffer(markdown, text.body) };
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

export interface NewText { id: string; kind: "document" | "report"; asked_in: string[]; waits: boolean; reason: string | null }

const SETTLED_AS: Readonly<Record<string, string>> = { "no-body": "BODY_NOT_WHOLE", edited: "FOUND", unclear: "FOUND", duplicate: "DUPLICATE_PAGES", gone: "GONE" };

function stoppedBy(write: OpenWrite): string | null {
  const { event, reason, status, body, outcome, code } = write.last;
  if (event === "not-made") return String(reason);
  if (event === "differs") return body === "not-whole" ? "BODY_NOT_WHOLE" : "FOUND";
  if (event === "settled") return SETTLED_AS[String(outcome)] ?? null;
  if (event !== "refused" || status === 401 || status === 429) return null;
  return textRefused(status, code) ? "TEXT_REFUSED" : "REFUSED";
}

export const textRefused = (status: unknown, code: unknown): boolean => status === 413 || (status === 400 && code === "validation_error");

export function newTexts(workspace: Workspace, writes: readonly OpenWrite[], publishAgain: (note: string, page: string) => boolean, now: Date): NewText[] {
  if (databaseId(workspace.config, "documents") === "") return [];
  const notes = workspace.notes.filter((note) => note.attributes.notion === undefined && (note.type === "reference" || isReport(note)) && !viewWithheld(workspace, note.id));
  if (notes.length === 0) return [];
  const items = render(workspace, now, notes.map((note) => note.id)).items.filter((item) => item.action === "create" && item.database === "documents" && typeof item.body === "string");
  return items.map((item): NewText => {
    const note = workspace.get(item.id)!;
    const asked = note.attributes.asked_in;
    const last = writes.filter((write) => write.note === item.id && (write.sending ?? write.last).action === "create").at(-1);
    const tried = last?.sending ?? last?.last;
    const content = isRecord(tried?.published) ? tried.published["@content"] : tried?.content;
    const same = last !== undefined && content === item.published["@content"] && tried?.database_id === item.database_id;
    const reason = same && !(last.page_id !== null && publishAgain(item.id, last.page_id)) ? stoppedBy(last) : null;
    return {
      id: item.id, kind: isReport(note) ? "report" : "document", asked_in: (Array.isArray(asked) ? asked : asked === undefined ? [] : [asked]).map(String),
      waits: reason === null, reason,
    };
  }).sort((a, b) => compareCodePoints(a.id, b.id));
}
