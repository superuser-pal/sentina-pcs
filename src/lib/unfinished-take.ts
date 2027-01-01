import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";

import { BrainError } from "./errors.ts";
import { parseFrontmatter, serializeFrontmatter } from "./frontmatter.ts";
import { atomicWriteFile, ensureDirectory } from "./fs-safe.ts";
import { isRecord } from "./input.ts";
import { appendLog, linesOf, logPath, type LogEntry } from "./log.ts";
import { withRecordsLock } from "./records-lock.ts";
import { withPlanning } from "./taken-in.ts";
import { bytesIfAny, unixLines, writeChanges } from "./tree-files.ts";
import type { Workspace } from "./workspace.ts";
import { firstListTexts } from "../text/first-list.ts";
import { staysEnglish } from "../text/language.ts";

export const UNFINISHED_PATH = "_assistant/taken-in-unfinished.json";
export const LINK_KEYS = ["notion", "notion_fields", "notion_published"] as const;

type Told = Record<string, unknown> & { text: string };
interface Step { path: string; was: string | null; after: string | null; joins?: string | null; planning?: boolean }
type Cut = "take" | "undo" | "edits";
interface Unfinished { version: 1; command: Cut; n: number | null; list?: string; at: string; steps: Step[]; log: LogEntry[]; data: Told; earlier?: string[] }
export interface Finished { command: Cut; n: number | null; list?: string; data: Told; earlier?: string[] }
export interface Work { command: Cut; n: number | null; list?: string; joins: ReadonlyMap<string, string | null>; planning: boolean | undefined; log: readonly LogEntry[]; data: Told }

const textsOf = ({ data, earlier = [] }: Finished): string[] => [...earlier, data.text];
const says = (output: string, text: string): boolean => output.includes(text) || output.includes(JSON.stringify(text).slice(1, -1));

export function finishedWarnings(finished: Finished | null, said: string): Array<{ code: string; message: string }> {
  const untold = finished === null ? [] : textsOf(finished).filter((text) => !says(said, text));
  return untold.length === 0 ? [] : [{ code: "TAKEN_IN_FINISHED", message: `${firstListTexts().finished}\n${untold.join("\n")}` }];
}

export async function forgetOnceTold(root: string, said: string, written: () => Promise<void>): Promise<void> {
  const text = await textOf(root, UNFINISHED_PATH);
  if (text === null) return;
  const unfinished = parseUnfinished(text);
  if (unfinished.steps.length + unfinished.log.length > 0 || !textsOf(unfinished).every((one) => says(said, one))) return;
  await written();
  await rm(join(root, UNFINISHED_PATH), { force: true });
}

async function waitsToBeTold(root: string, unfinished: Unfinished): Promise<void> {
  await atomicWriteFile(root, UNFINISHED_PATH, `${JSON.stringify({ ...unfinished, steps: [], log: [] }, null, 2)}\n`);
}

const markOf = (text: string): string => `sha256:${createHash("sha256").update(text).digest("hex")}`;

async function textOf(root: string, path: string): Promise<string | null> {
  const bytes = await bytesIfAny(join(root, path));
  return bytes === null ? null : unixLines(bytes).toString("utf8");
}

export async function commitOrFinish(workspace: Workspace, { command, n, list, joins, planning, log, data }: Work, now: Date, remove: readonly string[] = []): Promise<void> {
  const { root } = workspace;
  const steps: Step[] = [];
  for (const { path, content } of workspace.pendingWrites()) {
    if (remove.includes(path)) continue;
    const before = await textOf(root, path);
    steps.push({ path, was: before === null ? null : markOf(before), after: content, ...(joins.has(path) ? { joins: joins.get(path)! } : {}), ...(path === "brain.json" && planning !== undefined ? { planning } : {}) });
  }
  for (const path of remove) { const before = await textOf(root, path); if (before !== null) steps.push({ path, was: markOf(before), after: null }); }
  const before = await textOf(root, UNFINISHED_PATH);
  const earlier = before === null ? [] : textsOf(parseUnfinished(before));
  const unfinished: Unfinished = { version: 1, command, n, ...(list === undefined ? {} : { list }), at: now.toISOString(), steps, log: [...log], data, ...(earlier.length === 0 ? {} : { earlier }) };
  await ensureDirectory(root, "_assistant");
  await atomicWriteFile(root, UNFINISHED_PATH, `${JSON.stringify(unfinished, null, 2)}\n`);
  try {
    await workspace.commit(log, now, { remove });
  } catch (error) {
    if (nothingWritten(error)) await (before === null ? rm(join(root, UNFINISHED_PATH), { force: true }) : atomicWriteFile(root, UNFINISHED_PATH, before));
    throw error;
  }
  await waitsToBeTold(root, unfinished);
}

const nothingWritten = (error: unknown): boolean => !(error instanceof BrainError && isRecord(error.details) && ["unknown", "not-restored"].includes(String(error.details.outcome)));

const isStep = (value: unknown): value is Step => isRecord(value) && typeof value.path === "string" && [value.was, value.after].every((side) => side === null || typeof side === "string");

function parseUnfinished(text: string): Unfinished {
  let value: unknown;
  try { value = JSON.parse(text); } catch { value = null; }
  if (!isRecord(value) || value.version !== 1 || !["take", "undo", "edits"].includes(String(value.command)) || !Array.isArray(value.steps) || !value.steps.every(isStep) || !Array.isArray(value.log) || !isRecord(value.data) || typeof value.data.text !== "string" || Number.isNaN(Date.parse(String(value.at))) || (value.earlier !== undefined && !(Array.isArray(value.earlier) && value.earlier.every((one) => typeof one === "string")))) {
    throw new BrainError("TAKEN_IN_UNREADABLE", firstListTexts().unreadable(UNFINISHED_PATH, staysEnglish("isn't readable")));
  }
  return value as unknown as Unfinished;
}

export async function finishTakenIn(root: string): Promise<Finished | null> {
  if (!existsSync(join(root, UNFINISHED_PATH))) return null;
  return withRecordsLock(root, UNFINISHED_PATH, async () => {
    const text = await textOf(root, UNFINISHED_PATH);
    if (text === null) return null;
    const unfinished = parseUnfinished(text);
    const { command, n, list, at, steps, log, earlier } = unfinished;
    const kept: string[] = [];
    for (const step of steps) if (!(await finishStep(root, step))) kept.push(step.path);
    const then = new Date(at);
    if (log.length > 0 && !((await textOf(root, logPath(then))) ?? "").includes(linesOf(then, log))) await appendLog(root, then, log);
    const data = kept.length === 0 ? unfinished.data : { ...unfinished.data, text: `${unfinished.data.text}${firstListTexts().kept_as_changed(kept.join(", "))}\n` };
    if (steps.length + log.length > 0) await waitsToBeTold(root, { ...unfinished, data });
    return { command, n, ...(list === undefined ? {} : { list }), data, ...(earlier === undefined ? {} : { earlier }) };
  });
}

async function finishStep(root: string, { path, was, after, joins, planning }: Step): Promise<boolean> {
  const now = await textOf(root, path);
  if (now === after) return true;
  const content = (now === null ? null : markOf(now)) === was ? after : onTop(now, joins, planning);
  if (content === undefined) return false;
  if (content !== now) await writeChanges(root, [content === null ? { path, action: "removed" } : { path, action: now === null ? "created" : "updated", content }], { kept: [], folders: [] });
  return true;
}

function onTop(now: string | null, joins: string | null | undefined, planning: boolean | undefined): string | undefined {
  if (now === null) return undefined;
  if (planning !== undefined) return `${JSON.stringify(withPlanning(JSON.parse(now) as Record<string, unknown>, planning), null, 2)}\n`;
  if (joins === undefined) return undefined;
  const document = parseFrontmatter(now);
  if (joins === null) for (const key of LINK_KEYS) delete document.attributes[key];
  else document.attributes.notion = joins;
  return serializeFrontmatter(document);
}
