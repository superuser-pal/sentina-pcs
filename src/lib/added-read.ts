import { databaseId } from "./modules.ts";
import type { Note } from "./notes.ts";
import { ok, openSource, ReadStopped, readRows, type NotionAnswer, type Reader } from "./notion-read.ts";
import { holdsProposal, textOfReply } from "./page-text.ts";
import type { Snapshot, SnapshotRow } from "./sync.ts";
import { normalizeTimestamp } from "./time.ts";
import { toRead, watchedDocuments, type Watched } from "./wording-candidates.ts";
import { isRecord } from "./input.ts";
import { staysEnglish } from "../text/language.ts";

export const compact = (id: string): string => id.replaceAll("-", "").toLowerCase();

function isGone(answer: NotionAnswer | null): boolean {
  if (answer === null || !isRecord(answer.body)) return false;
  return answer.status === 404 || (answer.status === 400 && answer.body.code === "object_not_found") || (ok(answer) && (answer.body.in_trash === true || answer.body.archived === true));
}

export function pagesToRead(notes: readonly Note[], snapshot: Snapshot): Watched[] {
  const rows = new Map(snapshot.rows.filter((row) => row.database === "documents").map((row) => [compact(row.page_id), row]));
  return watchedDocuments(notes).filter((watched) => {
    const row = rows.get(compact(watched.page_id));
    return row === undefined ? watched.waits || watched.since === null : row.wording === undefined && toRead(watched, row.last_edited);
  });
}

export async function withTextsRead(reader: Reader, config: Record<string, unknown>, notes: readonly Note[], snapshot: Snapshot, readSince: string | null): Promise<{ snapshot: Snapshot; gone: string[] }> {
  const gone: string[] = [];
  const watched = watchedDocuments(notes);
  const rows = [...snapshot.rows];
  const known = new Set(rows.filter((row) => row.database === "documents").map((row) => compact(row.page_id)));
  const add = (page: Record<string, unknown>): void => {
    const edited = normalizeTimestamp(page.last_edited_time);
    const own = watched.find((item) => compact(item.page_id) === compact(String(page.id)));
    if (own === undefined || edited === undefined || known.has(compact(own.page_id)) || page.in_trash === true || page.archived === true) return;
    known.add(compact(own.page_id));
    rows.push({ database: "documents", page_id: own.page_id, last_edited: edited, properties: {} });
  };
  const earliest = watched.flatMap((item) => (item.since === null || item.waits ? [] : [item.since])).sort()[0];
  if (readSince !== null && earliest !== undefined && Date.parse(earliest) < Date.parse(readSince)) {
    const filter = { timestamp: "last_edited_time", last_edited_time: { on_or_after: earliest } };
    try {
      await readRows(reader, await openSource(reader, databaseId(config, "documents")), [], filter, ({ results }) => results.filter(isRecord).forEach(add));
    } catch (error) {
      if (!(error instanceof ReadStopped)) throw error;
    }
  }
  for (const item of pagesToRead(notes, { ...snapshot, rows })) {
    if (known.has(compact(item.page_id))) continue;
    const page = await reader.request("GET", `/pages/${item.page_id}`);
    if (isGone(page)) gone.push(item.page_id);
    else if (ok(page)) add(page.body as Record<string, unknown>);
  }
  const due = new Set(pagesToRead(notes, { ...snapshot, rows }).map((item) => compact(item.page_id)));
  const read: SnapshotRow[] = [];
  for (const row of rows) {
    const answer = row.database === "documents" && due.has(compact(row.page_id)) ? await reader.request("GET", staysEnglish(`/pages/${row.page_id}/markdown?markdown_version=v1`)) : null;
    const reply = ok(answer) ? answer.body as Record<string, unknown> : {};
    if (typeof reply.markdown !== "string") { read.push(row); continue; }
    const whole = reply.truncated !== true && !(Array.isArray(reply.unknown_block_ids) && reply.unknown_block_ids.length > 0);
    const pending = holdsProposal(reply.markdown);
    const body = whole && !pending ? textOfReply(reply.markdown) : null;
    read.push({ ...row, wording: { accepted: false, accepted_at: null, page_edited_at: row.last_edited, body_markdown: body, unconvertible: body === null && !pending, pending_revision: pending, pending_refresh: false } });
  }
  return { snapshot: { ...snapshot, rows: read }, gone };
}
