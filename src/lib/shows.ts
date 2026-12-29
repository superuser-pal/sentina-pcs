import { isDeepStrictEqual } from "node:util";

import { factoriesOf } from "./factories.ts";
import { isRecord } from "./input.ts";
import type { Note } from "./notes.ts";
import { localNotes, restsOnLocal } from "./reach.ts";
import { contextFor, publishableNote, publishedTitle, requireSuppressions } from "./suppressions.ts";
import { BODY_YOURS, isWeekly, render, viewWithheld, type RenderItem } from "./sync.ts";
import type { Workspace } from "./workspace.ts";

export type Shown = "shows" | "may_show" | "cant_tell";
export interface OwnPage { id: string; type: string; page_id: string }
export interface OtherPage { id: string; type: string; title: string | null; page_id: string; state: Shown; local: boolean }
export interface Shows { note: string; own: OwnPage[]; pages: OtherPage[]; not_compared: { unpublished: number; written_in_notion: number; factories: number } }

const TEXT = new Set(["title", "rich_text"]);

interface Text { properties: Record<string, unknown>; content: unknown }

function textOf(item: RenderItem): Text {
  const properties = Object.fromEntries(Object.entries(item.properties).filter(([, value]) => isRecord(value) && TEXT.has(String(value.type))));
  return { properties, content: item.body ?? item.sections };
}

function withNotes(workspace: Workspace, notes: readonly Note[]): Workspace {
  const byId = new Map(notes.map((note) => [note.id, note]));
  return Object.create(workspace, { notes: { value: notes }, get: { value: (id: string) => byId.get(id) } }) as Workspace;
}

function without(note: Note, keys: ReadonlySet<string>): Note {
  return { ...note, attributes: Object.fromEntries(Object.entries(note.attributes).filter(([key]) => !keys.has(key))) };
}

const SENT = new Set(["notion_published"]);
const SENT_AND_PAGE = new Set(["notion_published", "notion"]);
const REACH = new Set(["reach"]);

const writtenInNotion = (note: Note): boolean => note.type === "reference" && BODY_YOURS.has(String(note.attributes.origin));
const asReviewed = (note: Note): Note => ({ ...note, attributes: { ...note.attributes, lifecycle: "reviewed" } });
const marking = (notes: readonly Note[], id: string): Note[] => notes.map((note) => (note.id === id ? { ...note, attributes: { ...note.attributes, reach: "local" } } : note));

function wholeTexts(workspace: Workspace, notes: readonly Note[], now: Date): Map<string, RenderItem> {
  const unsent = notes.map((note) => (isWeekly(note) ? without(note, SENT_AND_PAGE) : writtenInNotion(note) ? asReviewed(without(note, SENT_AND_PAGE)) : without(note, SENT)));
  return new Map(render(withNotes(workspace, unsent), now).items.map((item) => [item.id, item]));
}

function difference(before: RenderItem | undefined, after: RenderItem | undefined): "text" | "content" | null {
  if (before === undefined) return null;
  if (after === undefined) return "text";
  const [one, other] = [textOf(before), textOf(after)];
  return !isDeepStrictEqual(one.properties, other.properties) ? "text" : isDeepStrictEqual(one.content, other.content) ? null : "content";
}

function linkedIds(note: Note, byId: ReadonlyMap<string, Note>): string[] {
  const texts = (value: unknown): string[] => (typeof value === "string" ? [value] : Array.isArray(value) ? value.flatMap(texts) : isRecord(value) ? Object.values(value).flatMap(texts) : []);
  return texts(note.attributes).filter((value) => value !== note.id && byId.has(value));
}

export function pagesShowing(workspace: Workspace, id: string, now: Date): Shows {
  const all = workspace.notes;
  const byId = new Map(all.map((note) => [note.id, note]));
  const real = withNotes(workspace, all);
  const free = all.map((note) => (Object.hasOwn(note.attributes, "reach") ? without(note, REACH) : note));
  const marksNow = localNotes(all);
  const group = localNotes(marking(free, id));
  const markedNow = marksNow.none ? group : localNotes(marking(all, id));

  const unmarked = wholeTexts(workspace, free, now);
  const marked = wholeTexts(workspace, marking(free, id), now);
  const today = marksNow.none ? unmarked : wholeTexts(workspace, all, now);
  const todayMarked = marksNow.none ? marked : marksNow.has(id) ? today : wholeTexts(workspace, marking(all, id), now);

  const waiting = render(real, now, all.map((note) => note.id));
  const archivedPages = new Set(waiting.skipped.filter((entry) => entry.reason === "NO_DATABASE").map((entry) => entry.id));
  const unsure = new Set([
    ...[...waiting.skipped, ...waiting.errors, ...waiting.warnings].map((entry) => String(entry.id)),
    ...waiting.items.filter((item) => { const text = textOf(item); return Object.keys(text.properties).length > 0 || text.content !== null || item.opening !== undefined; }).map((item) => item.id),
  ]);
  const pageOf = (note: Note): string | null => {
    if (archivedPages.has(note.id) || note.type === "proposal") return null;
    return typeof note.attributes.notion === "string" ? note.attributes.notion : unmarked.get(note.id)?.page_id ?? null;
  };

  const inGroup = all.filter((note) => group.has(note.id));
  const direct = new Set(inGroup.flatMap((note) => linkedIds(note, byId)));
  const related = new Set([...direct, ...[...direct].flatMap((other) => String(byId.get(other)!.attributes.area ?? ""))]);
  const own = inGroup.flatMap((note): OwnPage[] => {
    if (note.type === "question" && typeof note.attributes.task === "string") return [{ id: note.id, type: "task", page_id: note.attributes.task }];
    const page = pageOf(note);
    return page === null ? [] : [{ id: note.id, type: note.type, page_id: page }];
  });

  const context = contextFor(all, requireSuppressions(workspace.root));
  const titleOf = (note: Note): string | null => (marksNow.has(note.id) || viewWithheld(real, note.id) ? null : publishedTitle(markedNow.strip(publishableNote(note, context))) ?? null);
  const pages: OtherPage[] = [];
  const not_compared = { unpublished: 0, written_in_notion: 0, factories: factoriesOf(workspace.config).filter((entry) => entry.notion !== undefined && entry.overview !== undefined).length };
  for (const note of all) {
    const page = group.has(note.id) ? null : pageOf(note);
    if (page === null) continue;
    const inWhatWasSent = difference(today.get(note.id), todayMarked.get(note.id));
    const compared = today.has(note.id) && !unsure.has(note.id) && !marksNow.has(note.id);
    const theirs = writtenInNotion(note);
    const seen = compared && (inWhatWasSent === "text" || (inWhatWasSent === "content" && !theirs));
    const possible = (!compared || theirs) && (related.has(note.id) || inWhatWasSent !== null || difference(unmarked.get(note.id), marked.get(note.id)) !== null || namesIt(note, all, group));
    const state: Shown | null = seen ? "shows" : possible ? (theirs ? "cant_tell" : "may_show") : null;
    if (state !== null) pages.push({ id: note.id, type: note.type, title: titleOf(note), page_id: page, state, local: marksNow.has(note.id) });
    else if (theirs) not_compared.written_in_notion += 1;
    else if (!compared) not_compared.unpublished += 1;
  }
  return { note: id, own, pages, not_compared };
}

function namesIt(note: Note, notes: readonly Note[], group: ReturnType<typeof localNotes>): boolean {
  return note.type === "view" ? restsOnLocal(note, notes, group) : group.strip(note) !== note;
}
