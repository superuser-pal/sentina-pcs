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

export function watchedDocuments(notes: readonly Note[]): Watched[] {
  return notes.flatMap((note): Watched[] => {
    const { origin, notion, last_synced, notion_published } = note.attributes;
    if (note.type !== "reference" || NOT_WATCHED.has(origin) || typeof notion !== "string" || notion === "" || !isRecord(notion_published)) return [];
    const waits = normalizeTimestamp(notion_published["@text_waits"]);
    if (waits !== undefined) return [{ id: note.id, page_id: notion, since: waits, waits: true }];
    const synced = normalizeTimestamp(last_synced);
    const written = synced === undefined ? null : Date.parse(synced);
    const after = written === null ? null : wordingDocument(note) ? written - SLACK_MS : (Math.floor(written / MINUTE_MS) + 1) * MINUTE_MS;
    const seen = normalizeTimestamp(notion_published["@text_seen"]);
    const from = Math.max(after ?? 0, seen === undefined ? 0 : Date.parse(seen));
    return [{ id: note.id, page_id: notion, since: from === 0 ? null : formatTimestamp(new Date(from)), waits: false }];
  }).sort((a, b) => compareCodePoints(a.id, b.id));
}
