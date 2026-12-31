import type { CommandResult } from "../lib/command.ts";
import type { Brain } from "../lib/brain.ts";
import { flatLines, knownFrom, nothingHanded, onceSays, planSection, type Block } from "../lib/brief-lines.ts";
import { blocksOnRecord, bodiesInGit, readWhole, saveText, type Children, type PageRead, type ToRead } from "../lib/brief-page.ts";
import { BrainError } from "../lib/errors.ts";
import { isRecord } from "../lib/input.ts";
import type { Note } from "../lib/notes.ts";
import { rowsFirst, rowTexts, rowToWrite, type MovedItem, type RowToWrite } from "../lib/sync.ts";
import { formatTimestamp } from "../lib/time.ts";
import { asItStands, FORM_PRINTS, inPageOrder, ROW, typedOn, weekLines, withEarlier, type FromEarlier, type Layout } from "../lib/week-lines.ts";
import { writtenIn } from "../lib/weekly-record.ts";
import { Workspace } from "../lib/workspace.ts";
import { inLanguage } from "../text/language.ts";
import { spaceTexts } from "../text/space.ts";
import { handOut, inSafeOrder, LINES, linesBySection, namesIn, publishedOf, putBack, recordNow, sameLines, save, settle, toWrite, type Run } from "./sync-brief.ts";

export type ReadOf = (page: string) => Promise<Children>;
interface Opened { run: Run; row: RowToWrite; known: ReturnType<typeof knownFrom>; blocks: Block[] }

export async function writeRow(brain: Brain, id: string, read: ReadOf, back: boolean, now: Date): Promise<CommandResult> {
  const workspace = await Workspace.open(brain);
  const note = workspace.get(id)!;
  toWriteByLine(workspace, note);
  if (back) return rowBack(brain, workspace, note, read, now);
  for (const { id: first } of rowsFirst(workspace, note)) {
    const fresh = await Workspace.open(brain);
    if (typeof fresh.get(first)!.attributes.notion !== "string") throw new BrainError("USAGE", spaceTexts().brief_first(id));
    const result = await writeOne(brain, fresh, fresh.get(first)!, read, now);
    if ((result.data as { state: string }).state !== "written") return result;
  }
  const last = await Workspace.open(brain);
  return writeOne(brain, last, last.get(id)!, read, now);
}

function toWriteByLine(workspace: Workspace, note: Note): RowToWrite {
  const row = rowToWrite(workspace, note);
  if (row === "none") throw new BrainError("USAGE", spaceTexts().brief_no_page(note.id));
  if (row === "whole") throw new BrainError("USAGE", spaceTexts().row_whole(note.id));
  return row;
}

async function whoseLines(brain: Brain, workspace: Workspace, note: Note, lines: string | undefined): Promise<{ known: ReturnType<typeof knownFrom>; record: Run["record"] }> {
  const record = await recordNow(brain, { page: String(note.attributes.notion) }, linesBySection(publishedOf(note)[LINES]));
  const once = lines !== undefined ? [] : rowTexts(workspace, note, [note.body, ...await bodiesInGit(brain.root, note)]).flatMap((text) => flatLines(weekLines(text)).flatMap(onceSays));
  return { record, known: knownFrom(lines ?? "", { record: record.sections[ROW] ?? null, names: record.names, turn: record.turn, once: new Set(once), asks: false, form: FORM_PRINTS }) };
}

async function open(brain: Brain, workspace: Workspace, note: Note, read: ReadOf, now: Date): Promise<Opened | ToRead[]> {
  const row = toWriteByLine(workspace, note);
  const children = await read(row.page);
  const page = await readWhole(children, row.page);
  if (page.missing.length > 0) return page.missing;
  const recorded = linesBySection(publishedOf(note)[LINES]);
  const { record, known } = await whoseLines(brain, workspace, note, recorded[ROW]);
  await children.missedNone?.(blocksOnRecord(record));
  const sections: PageRead = { sections: { [ROW]: { heading: row.page, blocks: page.blocks } }, toggles: 0, missing: [] };
  const run: Run = { brain, workspace, note, brief: { database: "inbox", page: row.page, sections: { [ROW]: row.body }, hash: row.hash }, page: sections, target: { [ROW]: weekLines(row.body) }, record, recorded, now };
  return { run, row, blocks: page.blocks, known };
}

const toRead = (id: string, page: string, read: readonly ToRead[]): CommandResult => ({ data: { id, page_id: page, state: "read", read }, human: spaceTexts().brief_to_read(read.length) });

async function writeOne(brain: Brain, workspace: Workspace, note: Note, read: ReadOf, now: Date): Promise<CommandResult> {
  const opened = await open(brain, workspace, note, read, now);
  const earlier = await fromEarlier(brain, workspace, Array.isArray(opened) ? toWriteByLine(workspace, note).moved : opened.row.moved, read);
  const missing = [...(Array.isArray(opened) ? opened : []), ...earlier.missing];
  if (Array.isArray(opened) || missing.length > 0) return toRead(note.id, String(note.attributes.notion), missing);

  const { run, row, known, blocks } = opened;
  const head = { id: note.id, page_id: row.page };
  const { target, plan } = inLanguage(writtenIn(note.body), () => {
    const own = planSection(row.page, blocks, [], known);
    const base: Layout = row.same ? asItStands(blocks, own, row.opening) : inPageOrder(run.target[ROW]!, blocks, own);
    const { lines, inside } = withEarlier(base, earlier.typed, blocks, own);
    return { target: lines, plan: planSection(row.page, blocks, lines, { ...known, inside }) };
  });
  const sections = { [ROW]: plan };
  const edits = target.length === 0 ? [] : inSafeOrder([plan]);
  const published = publishedOf(note);
  if (edits.length > 0) {
    const handed = run.record.sections[ROW]?.handed ?? nothingHanded();
    const begins = JSON.stringify(handed) === JSON.stringify(nothingHanded());
    const saved = await saveText(brain.root, { ...head, saved_at: formatTimestamp(now), written_by_the_brain: { [ROW]: plan.mine.map(([id]) => id) }, names: namesIn(run.record, sections) }, run.page.sections, begins);
    if (!row.same && (published["@row_text"] !== undefined || published["@content"] !== undefined)) await save(brain, workspace, note, run.brief, { "@row_text": null, "@content": null }, now);
    await handOut(run, sections, null);
    return toWrite(head, saved, edits);
  }
  const lines = { [ROW]: plan.lines };
  const settled = { "@content": row.hash, "@row_text": row.text, ...(row.carried === "" ? {} : { "@carried": row.carried }) };
  const same = sameLines(run.recorded) === sameLines(lines) && Object.entries(settled).every(([key, value]) => published[key] === value);
  if (!same) await save(brain, workspace, note, run.brief, { [LINES]: lines, ...settled }, now);
  await settle(run, sections);
  return { data: { ...head, state: "written" }, human: spaceTexts().row_written };
}

async function fromEarlier(brain: Brain, workspace: Workspace, moved: readonly MovedItem[], read: ReadOf): Promise<{ typed: FromEarlier[]; missing: ToRead[] }> {
  const pages = new Map<string, { blocks: Block[]; missing: ToRead[] }>();
  for (const { from } of moved) if (!pages.has(from.report)) pages.set(from.report, await readWhole(await read(from.page), from.page).catch((error: unknown) => {
    if (error instanceof BrainError && error.code === "NOTION_READ_INCOMPLETE" && isRecord(error.details) && error.details.status === 404 && error.details.block === from.page) return { blocks: [], missing: [] };
    throw error;
  }));
  const missing = [...pages.values()].flatMap((page) => page.missing);
  if (missing.length > 0) return { typed: [], missing };
  const typed: FromEarlier[] = [];
  for (const { label, from } of moved) {
    const report = workspace.get(from.report)!;
    const { blocks } = pages.get(from.report)!;
    const lines = linesBySection(publishedOf(report)[LINES])[ROW];
    const { known, record } = await whoseLines(brain, workspace, report, lines);
    if (blocks.length > 0) await (await read(from.page)).missedNone?.(blocksOnRecord(record));
    const own = planSection(from.page, blocks, [], known);
    typed.push({ label, from: from.name, ...typedOn(blocks, own, from.label) });
  }
  return { typed, missing };
}

async function rowBack(brain: Brain, workspace: Workspace, note: Note, read: ReadOf, now: Date): Promise<CommandResult> {
  const opened = await open(brain, workspace, note, read, now);
  if (Array.isArray(opened)) return toRead(note.id, String(note.attributes.notion), opened);
  const { run, row, known } = opened;
  const result = await inLanguage(writtenIn(note.body), () => putBack({ ...run, settled: { "@row_text": row.text } }, { [ROW]: known }, { [ROW]: ROW }));
  const { state, left_out: left, not_back: notBack, kept } = result.data as { state: string; left_out?: number; not_back?: string[]; kept?: string };
  if (state !== "put_back") return result;
  const lost = kept === undefined ? "" : spaceTexts().brief_not_back(notBack!.length, [...new Set(notBack)].join(", "), kept);
  return { ...result, human: `${spaceTexts().row_put_back(left!)}${lost}` };
}
