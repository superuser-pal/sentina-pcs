import { isRecord } from "./input.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { isKeyContextPage } from "./key-context-page.ts";
import { isReport, wordingDocument } from "./sync.ts";
import { formatTimestamp, normalizeTimestamp } from "./time.ts";

export interface WordingCandidate { id: string; kind: "document" | "report" | "page"; page_id: string | null; notion_body: string | null }
export interface NoSince { id: string; reason: "no_last_synced" | "no_baseline" }
export interface WordingCandidates { since: string | null; no_since: NoSince[]; candidates: WordingCandidate[]; watched: Watched[] }

export interface Watched { id: string; page_id: string; since: string | null; waits: boolean }

const MINUTE_MS = 60 * 1000;
const SLACK_MS = 2 * 60 * 1000;

function kindOf(note: Note, reports: boolean): WordingCandidate["kind"] | null {
  if (wordingDocument(note)) return "document";
  if (reports && isReport(note)) return "report";
  if (isKeyContextPage(note)) return "page";
  return null;
}

export function wordingCandidates(notes: readonly Note[], reports: boolean): WordingCandidates {
  const candidates: WordingCandidate[] = [];
  const noSince: NoSince[] = [];
  let earliest: number | null = null;
  for (const note of notes) {
    const kind = kindOf(note, reports);
    if (kind === null) continue;
    const published = isRecord(note.attributes.notion_published) ? note.attributes.notion_published : {};
    const notionBody = typeof published["@notion_body"] === "string" ? published["@notion_body"] : null;
    candidates.push({ id: note.id, kind, page_id: typeof note.attributes.notion === "string" && note.attributes.notion !== "" ? note.attributes.notion : null, notion_body: notionBody });
    const synced = normalizeTimestamp(note.attributes.last_synced);
    if (synced === undefined) noSince.push({ id: note.id, reason: "no_last_synced" });
    else if (notionBody === null || typeof published["@git_body"] !== "string") noSince.push({ id: note.id, reason: "no_baseline" });
    if (synced !== undefined) { const at = Date.parse(synced); if (earliest === null || at < earliest) earliest = at; }
  }
  candidates.sort((a, b) => compareCodePoints(a.id, b.id));
  noSince.sort((a, b) => compareCodePoints(a.id, b.id));
  const since = candidates.length === 0 || noSince.length > 0 || earliest === null ? null : formatTimestamp(new Date(earliest - SLACK_MS));
  return { since, no_since: noSince, candidates, watched: watchedDocuments(notes) };
}

const NOT_WATCHED: ReadonlySet<unknown> = new Set(["session"]);
const isWatched = (note: Note): boolean => note.type === "reference" && !NOT_WATCHED.has(note.attributes.origin);
const nextMinute = (time: string): number => (Math.floor(Date.parse(time) / MINUTE_MS) + 1) * MINUTE_MS;

function watchedAs(note: Note): Watched | null {
  const { notion, last_synced, notion_published } = note.attributes;
  if (!isWatched(note) || typeof notion !== "string" || notion === "" || !isRecord(notion_published)) return null;
  const waits = normalizeTimestamp(notion_published["@text_waits"]);
  if (waits !== undefined) return { id: note.id, page_id: notion, since: waits, waits: true };
  const [synced, seen] = [normalizeTimestamp(last_synced), normalizeTimestamp(notion_published["@text_seen"])];
  const from = Math.max(synced === undefined ? 0 : nextMinute(synced), seen === undefined ? 0 : Date.parse(seen));
  return { id: note.id, page_id: notion, since: from === 0 ? null : formatTimestamp(new Date(from)), waits: false };
}

export function watchedDocuments(notes: readonly Note[]): Watched[] {
  return notes.flatMap((note): Watched[] => { const watched = watchedAs(note); return watched === null ? [] : [watched]; }).sort((a, b) => compareCodePoints(a.id, b.id));
}

export const toRead = (watched: Watched, edited: string): boolean => watched.waits || watched.since === null || Date.parse(edited) >= Date.parse(watched.since);

export type TextMarks = Record<string, string>;

export function marksBeforeWriting(note: Note | undefined, edited: unknown): TextMarks {
  const watched = note === undefined ? null : watchedAs(note);
  const at = normalizeTimestamp(edited);
  return watched === null || at === undefined || watched.waits || !toRead(watched, at) ? {} : { "@text_waits": at };
}

export function marksOfFound(note: Note | undefined, edited: unknown): TextMarks {
  const at = normalizeTimestamp(edited);
  return note === undefined || !isWatched(note) || at === undefined ? {} : { "@text_waits": at };
}

export function marksAfterWriting(note: Note | undefined, edited: unknown, syncedAt: string): TextMarks {
  const at = normalizeTimestamp(edited);
  return note === undefined || !isWatched(note) || at === undefined || Date.parse(at) < nextMinute(syncedAt) ? {} : { "@text_seen": formatTimestamp(new Date(nextMinute(at))) };
}
