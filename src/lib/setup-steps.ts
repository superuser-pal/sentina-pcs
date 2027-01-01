import type { BackupFacts } from "./backup.ts";
import { isRecord } from "./input.ts";
import type { ParsedLogLine } from "./log.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { PAGE_READ } from "./page-read.ts";
import { lastBackupLine } from "./private-copy.ts";
import { live } from "./structure.ts";
import { belongsToArea, belongsToProject } from "./views.ts";
import { ADDRESSES } from "../text/words.ts";

const STEPS = {
  ready: ["prerequisites", "git_identity", "key_scan"],
  map: ["map", "language", "owner_person"],
  notion: ["notion-mcp", "databases", "connect", "map-shown"],
  "private-copy": ["remote", "backup"],
  project: ["drop_folder", "project"],
  answer: ["answer"],
} as const;
const CHECKS = ["git_identity", "key_scan", "remote", "databases", "drop_folder", "language", "owner_person"] as const;
const SAME_LINE = ["notion-mcp", "connect", "map", "map-shown", "backup", "project", "answer"] as const;
const EARLIER_PLAN_KEYS = ["credits", "meetings", "notion_ai"];
const BELONGS_TO_THE_WORK = new Set(["source", "meeting", "decision", "question", "reference"]);
const MAP_SOURCE = /^agent:[^/]+\/\d{4}-\d{2}-\d{2}-setup-(?:seeding|from-.+)$/;
const SETUP_RULES = [ADDRESSES.drop_folder, ADDRESSES.language];

export const setupsOwnRule = (rule: string): boolean => SETUP_RULES.some((own) => rule.startsWith(own));

export type StepName = keyof typeof STEPS;
export type StepItem = (typeof STEPS)[StepName][number];
export type SetupChecks = Record<(typeof CHECKS)[number], boolean>;
type LineItem = Exclude<StepItem, keyof SetupChecks>;
export type FirstValueReading = "passed" | "answered" | "unresolved";

interface Reading { at: string; done: boolean; earlier: boolean }
export type Readings = ReadonlyMap<LineItem, Reading>;

export interface SetupStep { step: StepName; done: boolean; at: string | null; earlier: boolean; open: StepItem[] }
export type HeldWhy = "no-map" | "no-private-copy" | "not-checked" | "not-sent";
export interface Loading { held: boolean; why: HeldWhy | null }
export interface MapPart { part: "you" | "area" | "project" | "people" | "rules"; id: string | null; filled: boolean }
export interface Brought { id: string; notion_read: string | null; in_private_copy: boolean | null }

function readAs({ pairs }: ParsedLogLine, firstValue: (pairs: ParsedLogLine["pairs"]) => FirstValueReading): Array<readonly [LineItem, boolean, boolean]> {
  const done = pairs.result === "done";
  const same = SAME_LINE.find((item) => item === pairs.step);
  if (same !== undefined) return [[same, done, false]];
  if (pairs.step === "prerequisites") return [["prerequisites", done, EARLIER_PLAN_KEYS.some((key) => pairs[key] !== undefined)]];
  if (pairs.step === "seeding") {
    const withDocuments = done && Number(pairs.documents) > 0;
    return [["map", done, true], ["map-shown", done, true], ...(withDocuments ? [["project", true, true] as const] : [])];
  }
  if (pairs.step === "first-value") {
    const reading = firstValue(pairs);
    return [["answer", reading === "passed", true], ...(reading === "unresolved" ? [] : [["project", true, true] as const])];
  }
  return [];
}

export function readingsOf(lines: readonly ParsedLogLine[], firstValue: (pairs: ParsedLogLine["pairs"]) => FirstValueReading): Readings {
  const readings = new Map<LineItem, Reading>();
  for (const line of lines) for (const [item, done, earlier] of readAs(line, firstValue)) readings.set(item, { at: line.timestamp, done, earlier });
  return readings;
}

const isCheck = (item: StepItem): item is keyof SetupChecks => (CHECKS as readonly string[]).includes(item);

export const withoutCopyByChoice = (checks: SetupChecks, lines: readonly ParsedLogLine[]): boolean => !checks.remote && lastBackupLine(lines)?.pairs.result === "declined";

export function stepsOf(checks: SetupChecks, readings: Readings, noCopy: boolean): SetupStep[] {
  return (Object.keys(STEPS) as StepName[]).map((step) => {
    const items: readonly StepItem[] = STEPS[step];
    const open = step === "private-copy" && noCopy ? [] : items.filter((item) => isCheck(item) ? !checks[item] : readings.get(item)?.done !== true);
    if (open.length > 0) return { step, done: false, at: null, earlier: false, open };
    const counted = items.flatMap((item) => (isCheck(item) ? [] : [readings.get(item)!]));
    return { step, done: true, at: counted.map(({ at }) => at).sort().at(-1)!, earlier: counted.some(({ earlier }) => earlier), open };
  });
}

export function loadingOf(finished: boolean, steps: readonly SetupStep[], checks: SetupChecks, readings: Readings, backup: BackupFacts | null, noCopy: boolean): Loading {
  const why = finished ? null : whyHeld(steps, checks, readings, backup, noCopy);
  return { held: why !== null, why };
}

function whyHeld(steps: readonly SetupStep[], checks: SetupChecks, readings: Readings, backup: BackupFacts | null, noCopy: boolean): HeldWhy | null {
  const sent = readings.get("backup");
  if (steps.some(({ step, done }) => step === "map" && !done)) return "no-map";
  if (noCopy) return null;
  if (!checks.remote || sent?.done === false) return "no-private-copy";
  if (sent === undefined) return "not-checked";
  return backup !== null && backup.push_failed !== null ? "not-sent" : null;
}

export const mapsOwn = (note: Note): boolean => note.type === "source" && MAP_SOURCE.test(String(note.attributes.source_key));
const byTitle = (left: Note, right: Note): number => compareCodePoints(String(left.attributes.title ?? ""), String(right.attributes.title ?? "")) || compareCodePoints(left.id, right.id);

export function mapParts(notes: readonly Note[], owner: string | null, rules: readonly string[]): MapPart[] {
  const present = notes.filter(live);
  const byId = new Map(present.map((note) => [note.id, note]));
  const work = present.filter((note) => BELONGS_TO_THE_WORK.has(note.type) && !mapsOwn(note));
  const each = (part: "area" | "project", belongs: (note: Note) => (candidate: Note) => boolean): MapPart[] =>
    present.filter((note) => note.type === part).sort(byTitle).map((note) => ({ part, id: note.id, filled: work.some(belongs(note)) }));
  return [
    { part: "you", id: owner, filled: owner !== null },
    ...each("area", (area) => belongsToArea(area, byId)),
    ...each("project", (project) => (note) => belongsToProject(note, project)),
    { part: "people", id: null, filled: present.some((note) => note.type === "person" && note.id !== owner) },
    { part: "rules", id: null, filled: rules.some((rule) => !setupsOwnRule(rule)) },
  ];
}

export function broughtSources(log: readonly ParsedLogLine[], notes: readonly Note[]): Note[] {
  const start = log.find((line) => line.op === "setup")?.timestamp;
  if (start === undefined) return [];
  const written = new Set(log.filter((line) => line.op === "note-new" && line.timestamp >= start).map((line) => line.id));
  return notes.filter((note) => note.type === "source" && written.has(note.id) && !mapsOwn(note)).sort((left, right) => compareCodePoints(left.id, right.id));
}

export function broughtOf(sources: readonly Note[], sent: ReadonlySet<string>, log: readonly ParsedLogLine[]): Brought[] {
  const anyoneCanOpenIt = lastBackupLine(log)?.pairs.reason === "remote-public";
  return sources.map((note) => ({ id: note.id, notion_read: notionRead(note, log), in_private_copy: anyoneCanOpenIt ? null : sent.has(note.path) }));
}

function notionRead({ id, attributes }: Note, log: readonly ParsedLogLine[]): string | null {
  if (typeof attributes.notion !== "string") return null;
  const published = isRecord(attributes.notion_published) ? attributes.notion_published : {};
  const atPublish = typeof published[PAGE_READ] === "string" ? published[PAGE_READ] : null;
  const since = atPublish ?? attributes.last_synced;
  const line = log.filter((entry) => entry.op === "notion-read" && entry.id === id).at(-1);
  if (line === undefined || (typeof since === "string" && Date.parse(line.timestamp) <= Date.parse(since))) return atPublish;
  return line.pairs.result === undefined ? line.timestamp : null;
}
