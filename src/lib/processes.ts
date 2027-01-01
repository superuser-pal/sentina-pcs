import { existsSync, readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";

import { BrainError } from "./errors.ts";
import { atomicWriteFile, ensureDirectory, resolveWritableTarget } from "./fs-safe.ts";
import { isRecord } from "./input.ts";
import { appendLog } from "./log.ts";
import { plainId } from "./notion-file.ts";
import { ok, type NotionAnswer, type Reader } from "./notion-read.ts";
import { changesOf, markedRows, markedText, NotWhole, pageOf, printOf, processText, saysNothing, shownText, visible, type Beside, type Change, type ProcessPage, type ProcessText } from "./process-text.ts";
import { withRecordsLock } from "./records-lock.ts";
import { requireSuppressions } from "./suppressions.ts";
import { formatTimestamp, normalizeTimestamp } from "./time.ts";
import { staysEnglish } from "../text/language.ts";
import { processTexts } from "../text/processes.ts";

export const PROCESSES_DIR = "_assistant/processes";
const PAGE = /^[0-9a-f]{32}$/;

export type Why = "not_opened" | "no_answer" | "trash" | "not_whole" | "no_reading" | "excluded";
export type State = "new" | "approved" | "changed" | "not_read";
export interface Approved extends ProcessPage { version: 1; page: string; approved: { at: string; statement: string } }
export type Reading = { title: string; why: Why } | { title: string; why: null; page: ProcessPage; text: ProcessText };
export interface ProcessRead { page: string; title: string; state: State; why: Why | null; approved_at: string | null; follow: string | null; text: string | null; changes: Change[]; beside: Beside[]; seen: string | null; says: string }

export const EXCLUDED: Reading = { title: "", why: "excluded" };
export const excludedPage = (root: string, page: string): boolean => requireSuppressions(root).suppressions.some(({ input }) => plainId(input) === page);

const pathOf = (page: string): string => `${PROCESSES_DIR}/${page}.json`;

export function approvedCopy(root: string, page: string): Approved | null {
  const path = pathOf(page);
  if (!PAGE.test(page) || !existsSync(join(root, path))) return null;
  const refuse = (): never => { throw new BrainError("PROCESS_UNREADABLE", processTexts().unreadable(path)); };
  let value: unknown;
  try { value = JSON.parse(readFileSync(join(root, path), "utf8")); } catch { return refuse(); }
  if (!isRecord(value) || value.version !== 1 || value.page !== page || Object.keys(value).length !== 6 || [value.title, value.description, value.markdown].some((each) => typeof each !== "string")) return refuse();
  const { approved } = value;
  if (!isRecord(approved) || normalizeTimestamp(approved.at) === undefined || typeof approved.statement !== "string" || approved.statement.trim() === "") return refuse();
  return value as unknown as Approved;
}

function textOf(copy: Approved): ProcessText {
  try { return processText(copy); } catch (error) { if (error instanceof NotWhole) throw new BrainError("PROCESS_UNREADABLE", processTexts().unreadable(pathOf(copy.page))); throw error; }
}

export function readingOf(page: Record<string, unknown>, content: Record<string, unknown>): Reading {
  const named = pageOf({ ...page, properties: Object.fromEntries(Object.entries(isRecord(page.properties) ? page.properties : {}).filter(([, value]) => isRecord(value) && value.type === "title")) }, "").title;
  if (page.in_trash === true || page.archived === true) return { title: named, why: "trash" };
  const whole = typeof content.markdown === "string" && content.truncated === false && !(Array.isArray(content.unknown_block_ids) && content.unknown_block_ids.length > 0);
  if (!whole) return { title: named, why: "not_whole" };
  try {
    const read = pageOf(page, content.markdown as string);
    return { title: read.title, why: null, page: read, text: processText(read) };
  } catch (error) {
    if (error instanceof NotWhole) return { title: named, why: "not_whole" };
    throw error;
  }
}

const unread = (answer: NotionAnswer | null): Why => (answer === null || answer.status >= 500 || answer.status === 429 ? "no_answer" : "not_opened");

export async function readByProgram(reader: Reader, page: string): Promise<Reading> {
  const found = await reader.request("GET", `/pages/${page}`);
  if (!ok(found)) return { title: "", why: unread(found) };
  const content = await reader.request("GET", staysEnglish(`/pages/${page}/markdown?markdown_version=v1`));
  const named = readingOf(found.body as Record<string, unknown>, ok(content) ? content.body as Record<string, unknown> : {});
  return ok(content) || named.why === "trash" ? named : { title: named.title, why: unread(content) };
}

const reasonOf = (title: string, why: Why): string => (why === "excluded" ? processTexts().excluded : processTexts().not_read(title, processTexts().why[why]));

export function stateOf(root: string, page: string, reading: Reading): ProcessRead {
  const copy = approvedCopy(root, page);
  const say = processTexts();
  const title = reading.why === "excluded" ? "" : visible(reading.title || copy?.title || say.untitled);
  const base = { page, title, why: reading.why, approved_at: copy?.approved.at ?? null, follow: null, text: null, changes: [], beside: [], seen: null };
  if (reading.why !== null) return { ...base, state: "not_read", says: reasonOf(title, reading.why) };
  const { text } = reading;
  const read = { ...base, beside: text.beside, seen: printOf(text) };
  const kinds = text.beside.map(({ kind }) => kind);
  const beside = kinds.length === 0 ? "" : say.beside(say.counted(kinds));
  if (saysNothing(text)) return { ...read, state: "new", text: "", says: say.empty(title) };
  if (copy === null) return { ...read, state: "new", text: shownText(text), says: say.ask(title, shownText(text), beside) };
  const approved = textOf(copy);
  if (printOf(approved) === read.seen) return { ...read, state: "approved", follow: shownText(approved), says: say.follows(title, copy.approved.at) };
  const marked = markedRows(approved, text);
  return { ...read, state: "changed", changes: changesOf(marked), says: say.changed(title, copy.approved.at, markedText(marked), beside) };
}

export async function approve(root: string, page: string, reading: Reading, seen: string, statement: string, now: Date): Promise<Approved> {
  const say = processTexts();
  if (reading.why !== null) throw new BrainError("NOT_APPROVED", reasonOf(reading.title || say.untitled, reading.why), { why: reading.why });
  if (statement.trim() === "") throw new BrainError("INPUT_INVALID", "--statement holds the user's own words, and is empty", [{ pointer: "/statement", message: "must be the user's words" }]);
  if (saysNothing(reading.text)) throw new BrainError("INPUT_INVALID", say.empty(reading.title || say.untitled), [{ pointer: "/markdown", message: "has no text to approve" }]);
  if (printOf(reading.text) !== seen) throw new BrainError("STALE_RECORD", say.moved_on(reading.title), { seen: printOf(reading.text) });
  const copy: Approved = { version: 1, page, ...reading.page, approved: { at: formatTimestamp(now), statement: statement.trim() } };
  await withRecordsLock(root, pathOf(page), async () => {
    approvedCopy(root, page);
    await ensureDirectory(root, PROCESSES_DIR);
    await atomicWriteFile(root, pathOf(page), `${JSON.stringify(copy, null, 2)}\n`);
    await appendLog(root, now, [{ op: "process-approved", id: "-", title: copy.title }]);
  });
  return copy;
}

export async function withdraw(root: string, page: string, now: Date): Promise<Approved | null> {
  return withRecordsLock(root, pathOf(page), async () => {
    const copy = approvedCopy(root, page);
    if (copy === null) return null;
    const { target } = await resolveWritableTarget(root, pathOf(page));
    await rm(target);
    await appendLog(root, now, [{ op: "process-withdrawn", id: "-", title: copy.title }]);
    return copy;
  });
}

export function approvalFor(root: string, process: { page: string; seen: string }): { at: string; title: string } {
  const page = plainId(process.page);
  if (excludedPage(root, page)) throw new BrainError("NOT_APPROVED", processTexts().excluded, { page, why: "excluded" });
  const copy = approvedCopy(root, page);
  if (copy === null || printOf(textOf(copy)) !== process.seen) throw new BrainError("NOT_APPROVED", staysEnglish(copy === null ? "The user approved no process on that page: show its text and ask, or agree the plan" : "The process isn't what the user approved: show what changed and ask, or agree the plan"), { page, approved_at: copy?.approved.at ?? null });
  return { at: copy.approved.at, title: copy.title };
}
