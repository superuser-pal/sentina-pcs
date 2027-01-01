import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { databaseId, modulesOf, storedBlock, withModules } from "./modules.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import type { Workspace } from "./workspace.ts";
import { firstListTexts } from "../text/first-list.ts";
import { staysEnglish } from "../text/language.ts";

export const TAKEN_IN_PATH = "_assistant/taken-in.json";

const REASONS = ["repeated", "no", "undone"] as const;
export type LeftReason = (typeof REASONS)[number];
export interface LeftRow { page: string; why: LeftReason }
export interface TakenNote { id: string; page: string; was: string }
export interface TakenEntry { n: number; notes: TakenNote[]; linked: Array<{ id: string; page: string; lifecycle?: string }>; planning?: true; undone?: true; edits?: string[]; lifecycle?: TakenLifecycle[]; back?: string[] }
export interface TakenLifecycle { id: string; was: string; now: string }
export interface EditsFrom { on?: string; asked?: true; unread?: string[] }
export interface TakenIn { waiting: string[]; left: LeftRow[]; taken: TakenEntry[]; queued: string[]; edits_from?: EditsFrom }

function unreadable(problem: string): never {
  throw new BrainError("TAKEN_IN_UNREADABLE", firstListTexts().unreadable(TAKEN_IN_PATH, problem));
}

const filled = (value: unknown): value is string => typeof value === "string" && value !== "";
const holdsOnly = (value: Record<string, unknown>, keys: readonly string[]): boolean => Object.keys(value).every((key) => keys.includes(key));

function leftRow(value: unknown): value is LeftRow {
  return isRecord(value) && holdsOnly(value, ["page", "why"]) && filled(value.page) && (REASONS as readonly unknown[]).includes(value.why);
}

function takenEntry(value: unknown): value is TakenEntry {
  return isRecord(value) && holdsOnly(value, ["n", "notes", "linked", "planning", "undone", "edits", "lifecycle", "back"]) && Number.isInteger(value.n) && Number(value.n) > 0
    && Array.isArray(value.notes) && value.notes.every((note) => isRecord(note) && filled(note.id) && filled(note.page) && filled(note.was))
    && Array.isArray(value.linked) && value.linked.every((note) => isRecord(note) && filled(note.id) && filled(note.page))
    && (value.planning === undefined || value.planning === true) && (value.undone === undefined || value.undone === true)
    && [value.edits, value.back].every((ids) => ids === undefined || (Array.isArray(ids) && ids.every(filled)))
    && (value.lifecycle === undefined || (Array.isArray(value.lifecycle) && value.lifecycle.every((note) => isRecord(note) && filled(note.id) && filled(note.was) && filled(note.now))));
}

function editsFrom(value: unknown): value is EditsFrom {
  return isRecord(value) && holdsOnly(value, ["on", "asked", "unread"]) && (value.on === undefined || (filled(value.on) && !Number.isNaN(Date.parse(value.on))))
    && (value.asked === undefined || value.asked === true) && (value.unread === undefined || (Array.isArray(value.unread) && value.unread.every(filled)));
}

export function readTakenIn(root: string): TakenIn | null {
  const path = join(root, TAKEN_IN_PATH);
  if (!existsSync(path)) return null;
  let value: unknown;
  try { value = JSON.parse(readFileSync(path, "utf8")); } catch { unreadable(staysEnglish("isn't readable JSON")); }
  if (!isRecord(value) || value.version !== 1 || !holdsOnly(value, ["version", "waiting", "left", "taken", "queued", "edits_from"])) unreadable(staysEnglish("isn't { version: 1, waiting, left, taken }"));
  const { waiting, left, taken, queued = [], edits_from } = value as Record<string, unknown>;
  if (!Array.isArray(waiting) || !waiting.every(filled)) unreadable(staysEnglish("waiting isn't a list of pages"));
  if (!Array.isArray(left) || !left.every(leftRow)) unreadable(staysEnglish("left isn't a list of { page, why }"));
  if (!Array.isArray(taken) || !taken.every(takenEntry) || new Set(taken.map(({ n }) => n)).size !== taken.length) unreadable(staysEnglish("taken isn't a list of { n, notes, linked }"));
  if (!Array.isArray(queued) || !queued.every(filled)) unreadable(staysEnglish("queued isn't a list of proposals"));
  if (edits_from !== undefined && !editsFrom(edits_from)) unreadable(staysEnglish("edits_from isn't { on, asked, unread }"));
  return { waiting: waiting as string[], left: left as LeftRow[], taken: taken as TakenEntry[], queued: queued as string[], ...(edits_from === undefined ? {} : { edits_from }) };
}

export function serializeTakenIn({ waiting, left, taken, queued, edits_from: from }: TakenIn): string {
  const byPage = (a: { page: string }, b: { page: string }): number => compareCodePoints(a.page, b.page);
  return `${JSON.stringify({ version: 1, waiting: [...new Set(waiting)].sort(compareCodePoints), left: [...left].sort(byPage), taken: [...taken].sort((a, b) => a.n - b.n), ...(queued.length === 0 ? {} : { queued: [...new Set(queued)].sort(compareCodePoints) }), ...(from === undefined ? {} : { edits_from: { ...from, ...(from.unread === undefined ? {} : { unread: [...new Set(from.unread)].sort(compareCodePoints) }) } }) }, null, 2)}\n`;
}

export const noneTakenIn = (): TakenIn => ({ waiting: [], left: [], taken: [], queued: [] });

export function withEdits(takenIn: TakenIn | null, queued: readonly string[], from: EditsFrom | undefined): string | null {
  const before = takenIn ?? noneTakenIn();
  const { edits_from: _before, ...rest } = before;
  const next = { ...rest, queued: [...queued], ...(from === undefined ? {} : { edits_from: from }) };
  return serializeTakenIn(before) === serializeTakenIn(next) ? null : serializeTakenIn(next);
}

export const nextNumber = ({ taken }: TakenIn): number => Math.max(0, ...taken.map((entry) => entry.n)) + 1;

const holdsNoList = ({ waiting, left, taken }: TakenIn): boolean => waiting.length + left.length + taken.length === 0;

export function listIsDue(workspace: Workspace, takenIn: TakenIn | null): boolean {
  return (takenIn === null || holdsNoList(takenIn)) && !workspace.notes.some((note) => note.attributes.notion_fields !== undefined);
}

export const rowsWait = (root: string): boolean => (readTakenIn(root)?.waiting.length ?? 0) > 0;

const JOINED_TYPES: ReadonlySet<string> = new Set(["area", "goal", "project", "person", "org", "domain"]);
export const neverCompared = ({ attributes }: Note): boolean => attributes.notion_fields === undefined && !(isRecord(attributes.notion_published) && Object.hasOwn(attributes.notion_published, "Name"));
export const onlyJoined = (note: Note): boolean => JOINED_TYPES.has(note.type) && typeof note.attributes.notion === "string" && neverCompared(note);

export function readsWhole(workspace: Workspace): boolean {
  if (rowsWait(workspace.root)) return true;
  const gone = new Set(workspace.notes.filter(({ type, attributes }) => type === "proposal" && attributes.kind === "orphan" && attributes.orphan === "no_page" && attributes.status !== "closed").map(({ attributes }) => attributes.page));
  return workspace.notes.some((note) => onlyJoined(note) && !gone.has(note.attributes.notion));
}

export function configToRead(workspace: Workspace): Record<string, unknown> {
  const { config, root } = workspace;
  const takenIn = readTakenIn(root);
  const asks = listIsDue(workspace, takenIn) || rowsWait(root);
  return asks && !modulesOf(config).planning && databaseId(config, "goals") !== "" ? withPlanning(config, true) : config;
}

export function withPlanning(config: Record<string, unknown>, on: boolean): Record<string, unknown> {
  return withModules(config, { ...storedBlock(config), planning: on });
}
