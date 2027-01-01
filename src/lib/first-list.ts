import { createHash } from "node:crypto";
import { posix } from "node:path";

import { BrainError } from "./errors.ts";
import type { Context } from "./eligibility.ts";
import { assertNoProblems, isRecord, unknownKeys, type InputProblem } from "./input.ts";
import { decodePath, linkTargets } from "./lint-links.ts";
import type { LogEntry } from "./log.ts";
import { modulesOf } from "./modules.ts";
import { assertStagedValid, stageNotes } from "./note-new.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { namedTitle } from "./notion-corrections.ts";
import { publishableNote, contextFor, requireSuppressions, titleWithheld } from "./suppressions.ts";
import { propertyName, spaceLanguage } from "./space-names.ts";
import { createFromRow, datesWithTime, type WithTime, type Snapshot, type SnapshotRow } from "./sync.ts";
import { nextNumber, noneTakenIn, readTakenIn, serializeTakenIn, TAKEN_IN_PATH, withPlanning, type LeftRow, type TakenEntry, type TakenIn } from "./taken-in.ts";
import { commitOrFinish, LINK_KEYS, type Told } from "./unfinished-take.ts";
import { idOfPage, LIST_TYPES, waitingRows } from "./waiting-rows.ts";
import { Workspace } from "./workspace.ts";
import { dayMonthYear, dayRange } from "../text/dates.ts";
import { firstListTexts, PAIR_ANSWERS, type PairAnswer } from "../text/first-list.ts";
import { staysEnglish } from "../text/language.ts";

export const LIST_CAP = 10;
const TITLE_CAP = 60;
const NAMES_SHOWN = 3;
const LONGEST_NAME = 120;
const NEAR_LETTERS = 5;
const TYPES = Object.values(LIST_TYPES);
const ASKS_AREA: ReadonlySet<string> = new Set(["goal", "project"]);
const RELATIONS = ["Domain", "Area", "Goal", "Client", "Org", "People"];
const SYNCED_KEYS: ReadonlySet<string> = new Set(["notion", "notion_fields", "notion_published", "last_synced", "updated", "lifecycle"]);
const VIEWS_OF_ONE_NOTE: ReadonlySet<unknown> = new Set(["brief", "decision_log", "area_brief", "area_read"]);

export type Lack = "why" | "area";
export type Do = "in" | "same" | "out" | "later";
export type Kind = "same_name" | "near_name" | "lacks" | "name_too_long";
export interface ListRow { row: SnapshotRow; page: string; type: string; title: string; tooLong: boolean; lacks: Lack[]; areaNamed: string | null; timed: WithTime[]; default: Do }
interface SameName { n: number; kind: "same_name"; rows: ListRow[]; note: Note | null; joins: boolean }
interface NearName { n: number; kind: "near_name"; rows: ListRow[]; note: Note | null }
interface Lacking { n: number; kind: "lacks"; rows: ListRow[]; note: null }
interface TooLong { n: number; kind: "name_too_long"; rows: ListRow[]; note: null }
type Line = SameName | NearName | Lacking | TooLong;
export interface FirstList { id: string; rows: ListRow[]; lines: Line[]; held: ReadonlySet<string>; takenIn: TakenIn; areaNamed: string | null; turnsPlanningOn: boolean; brainTitle(note: Note): string | null; nameInSpace(database: string, property: string): string }

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const pagesOf = (value: unknown): string[] => (Array.isArray(value) ? value.filter((page): page is string => typeof page === "string") : []);

interface Name { same: string; joined: string; sorted: string; exactly: string }

function nameOf(title: string): Name {
  const plain = title.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  const same = plain.replace(/\s+/gu, "");
  const words = plain.split(/[^\p{L}\p{N}]+/u).filter((word) => word !== "");
  if (words.length === 0) return { same, joined: same, sorted: same, exactly: "" };
  const sorted = [...words].sort(compareCodePoints);
  return { same, joined: words.join(""), sorted: sorted.join(" "), exactly: [sorted.filter((word) => [...word].length <= 2).join(" "), words.join("").replace(/\P{N}/gu, "")].join("|") };
}

function oneLetterApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 2) return false;
  const left = [...a]; const right = [...b];
  if (Math.abs(left.length - right.length) > 1) return false;
  let from = 0;
  while (from < left.length && from < right.length && left[from] === right[from]) from += 1;
  let leftEnd = left.length; let rightEnd = right.length;
  while (leftEnd > from && rightEnd > from && left[leftEnd - 1] === right[rightEnd - 1]) { leftEnd -= 1; rightEnd -= 1; }
  const [inLeft, inRight] = [leftEnd - from, rightEnd - from];
  return (inLeft <= 1 && inRight <= 1) || (inLeft === 2 && inRight === 2 && left[from] === right[from + 1] && left[from + 1] === right[from]);
}

const sameName = (a: Name, b: Name): boolean => a.same === b.same;
const nearName = (a: Name, b: Name): boolean => !sameName(a, b) && (a.joined === b.joined || a.sorted === b.sorted
  || (a.exactly === b.exactly && Math.min([...a.joined].length, [...b.joined].length) >= NEAR_LETTERS && oneLetterApart(a.joined, b.joined)));

const noteNames = (note: Note): Name[] => [note.attributes.title, ...(Array.isArray(note.attributes.aliases) ? note.attributes.aliases : [])].filter((name): name is string => typeof name === "string").map(nameOf);

export function titleOrNull(workspace: Workspace): (note: Note) => string | null {
  const context: Context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  return (note) => (titleWithheld(publishableNote(note, context)) ? null : namedTitle(note, context));
}

const filledFields = (item: ListRow): number => Object.values(item.row.properties).filter((value) => value !== null && value !== "" && value !== false && !(Array.isArray(value) && value.length === 0)).length;
const better = (a: ListRow, b: ListRow): number => a.lacks.length - b.lacks.length || filledFields(b) - filledFields(a) || compareCodePoints(a.page, b.page);
const linkedNote = (note: Note): boolean => typeof note.attributes.notion === "string";

export function firstList(workspace: Workspace, snapshot: Snapshot): FirstList {
  const { waiting, held } = waitingRows(workspace, snapshot);
  const linkedAreas = new Set(workspace.notes.filter((note) => note.type === "area" && linkedNote(note)).map((note) => String(note.attributes.notion)));
  const rows = waiting.map((row): ListRow => {
    const type = LIST_TYPES[row.database]!;
    const title = String(row.properties.Name);
    const lacks: Lack[] = [...(type === "goal" && text(row.properties.Why) === "" ? ["why" as const] : []), ...(ASKS_AREA.has(type) && pagesOf(row.properties.Area).length === 0 ? ["area" as const] : [])];
    return { row, page: row.page_id, type, title, tooLong: [...title].length > LONGEST_NAME, lacks, areaNamed: null, timed: datesWithTime(row.properties), default: "in" };
  });
  const order = (item: ListRow): number => TYPES.indexOf(item.type);
  rows.sort((a, b) => order(a) - order(b) || compareCodePoints(a.title, b.title) || compareCodePoints(a.page, b.page));
  const same: Array<Omit<SameName, "n">> = [];
  const near: Array<Omit<NearName, "n">> = [];
  for (const type of TYPES) {
    const found = compareNames(rows.filter((item) => item.type === type), workspace.notes.filter((note) => note.type === type));
    same.push(...found.same); near.push(...found.near);
  }
  for (const item of rows) if (item.tooLong && item.default !== "out") item.default = "later";
  const areaRows = new Map(rows.filter((item) => item.type === "area").map((item) => [item.page, item]));
  for (const item of rows) if (ASKS_AREA.has(item.type) && !item.lacks.includes("area")) {
    const pages = pagesOf(item.row.properties.Area);
    if (pages.some((page) => linkedAreas.has(page) || ["in", "same"].includes(areaRows.get(page)?.default ?? ""))) continue;
    item.lacks.push("area");
    item.areaNamed = pages.map((page) => areaRows.get(page)?.title).find((title) => title !== undefined) ?? null;
  }
  const asked = rows.filter((item) => item.default !== "out" && item.default !== "same");
  const lacking = asked.filter((item) => item.lacks.length > 0);
  for (const item of lacking) if (item.default === "in") item.default = "later";
  const lines = [...same, ...near, ...lacking.map((item) => ({ kind: "lacks" as const, rows: [item], note: null })), ...asked.filter((item) => item.tooLong).map((item) => ({ kind: "name_too_long" as const, rows: [item], note: null }))]
    .map((line, index): Line => ({ ...line, n: index + 1 }));
  const brainTitle = titleOrNull(workspace);
  const known = workspace.notes.filter((note) => note.type === "area").map(brainTitle).find((title) => title !== null);
  const shape = [rows.map((item) => [item.page, item.type, item.title, item.lacks, item.default, ...(item.timed.length === 0 ? [] : [item.timed])]), lines.map((line) => [line.kind, line.rows.map((item) => item.page), line.note?.id ?? null])];
  return {
    id: createHash("sha256").update(JSON.stringify(shape)).digest("hex").slice(0, 16), rows, lines, held, takenIn: readTakenIn(workspace.root) ?? noneTakenIn(),
    areaNamed: rows.find((item) => item.type === "area" && item.default === "in")?.title ?? known ?? null, turnsPlanningOn: !modulesOf(workspace.config).planning, brainTitle, nameInSpace: (database, property) => propertyName(spaceLanguage(workspace.config), database, property),
  };
}

function compareNames(rows: readonly ListRow[], notes: readonly Note[]): { same: Array<Omit<SameName, "n">>; near: Array<Omit<NearName, "n">> } {
  const known = notes.map((note) => ({ note, names: noteNames(note) }));
  const bySame = new Map<string, ListRow[]>();
  for (const item of rows) { const { same } = nameOf(item.title); bySame.set(same, [...(bySame.get(same) ?? []), item]); }
  const sets = [...bySame.values()].map((members) => {
    const [first, ...rest] = [...members].sort(better);
    for (const twin of rest) twin.default = "out";
    const name = nameOf(first!.title);
    const matches = known.filter(({ names }) => names.some((title) => sameName(title, name))).map(({ note }) => note);
    return { first: first!, rest, name, note: matches.find((note) => !linkedNote(note)) ?? matches[0] ?? null };
  });
  const same = sets.flatMap(({ first, rest, note }): Array<Omit<SameName, "n">> => {
    if (note === null && rest.length === 0) return [];
    const joins = note !== null && !linkedNote(note);
    if (note !== null) first.default = joins ? "same" : "out";
    return [{ kind: "same_name", rows: [first, ...rest], note, joins }];
  });
  const alone = sets.filter(({ note }) => note === null);
  const near: Array<Omit<NearName, "n">> = [];
  alone.forEach((one, index) => {
    for (const other of alone.slice(index + 1)) if (nearName(one.name, other.name)) near.push({ kind: "near_name", rows: [one.first, other.first], note: null });
    for (const { note, names } of known) if (names.some((title) => nearName(title, one.name))) near.push({ kind: "near_name", rows: [one.first], note });
  });
  for (const pair of near) for (const item of pair.rows) item.default = "later";
  return { same, near };
}

export function shownTitle(title: string, cap = TITLE_CAP): string {
  const line = [...title.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, " ").trim()];
  return line.length > cap ? `${line.slice(0, cap - 1).join("")}…` : line.join("");
}

function daysOf(start: string, end: string | null): string {
  const [from, to] = [start.slice(0, 10), (end ?? start).slice(0, 10)];
  return from === to ? dayMonthYear(from) : dayRange(from, to);
}

export function listText({ rows, lines, brainTitle, areaNamed, turnsPlanningOn, nameInSpace }: FirstList, all: boolean): string {
  if (rows.length === 0) return "";
  const say = firstListTexts();
  const cap = <T>(items: readonly T[]): readonly T[] => (all ? items : items.slice(0, LIST_CAP));
  const out: string[] = [say.heading(rows.length), say.cannot_tell, ""];
  const fresh = newRows({ rows, lines });
  if (fresh.length > 0) {
    out.push(say.new_ones(fresh.length));
    for (const type of TYPES) {
      const items = fresh.filter((item) => item.type === type);
      if (items.length > 0) out.push(say.of_type(say.types[type as keyof typeof say.types], cap(items).map((item) => say.quoted(shownTitle(item.title))).join(", "), items.length - cap(items).length));
    }
  }
  const timed = rows.filter((item) => item.default !== "out").flatMap((item) => item.timed.map((date) => ({ item, date })));
  if (timed.length > 0) {
    out.push(say.timed(timed.length), ...cap(timed).map(({ item, date: { property, start, end } }) => say.timed_row(quotedTitle(item), say.type[item.type as keyof typeof say.type], nameInSpace(item.row.database, property), daysOf(start, end))));
    if (timed.length > cap(timed).length) out.push(say.more(timed.length - cap(timed).length));
  }
  const told: Record<Kind, (line: Line) => string> = {
    same_name: (line) => sameNameLine(line as SameName, all),
    near_name: ({ rows: [one, other], note }) => say.pair(quotedTitle(one!), other === undefined ? knownTitle(brainTitle(note!)) : quotedTitle(other), say.type[one!.type as keyof typeof say.type], other === undefined),
    lacks: ({ rows: [item] }) => say.asks(quotedTitle(item!), say.type[item!.type as keyof typeof say.type], lackQuestion(item!)),
    name_too_long: ({ rows: [item] }) => say.too_long(quotedTitle(item!), say.type[item!.type as keyof typeof say.type], LONGEST_NAME),
  };
  for (const kind of ["same_name", "near_name", "lacks", "name_too_long"] as const) {
    const of = lines.filter((line) => line.kind === kind);
    if (of.length === 0) continue;
    out.push(say.kinds[kind](of.length), ...cap(of).map((line) => say.numbered(line.n, told[kind](line))));
    if (of.length > cap(of).length) out.push(say.more(of.length - cap(of).length));
  }
  const enters = { fresh: fresh.length > 0, one_of_each: lines.some((line) => line.kind === "same_name" && line.note === null && line.rows[0]!.default === "in"), joined: lines.some((line) => line.kind === "same_name" && line.joins) };
  const waits = lines.some((line) => line.kind !== "same_name");
  out.push("", say.yes(enters, waits));
  const pair = lines.find((line) => line.kind === "near_name");
  const placed = lines.find((line) => line.kind === "lacks" && line.rows[0]!.lacks.join() === "area");
  const examples = [...(pair === undefined ? [] : [say.example_pair(pair.n, "same"), say.example_pair(pair.n, "different")]), ...(placed === undefined || areaNamed === null ? [] : [say.example_area(placed.n, shownTitle(areaNamed))])];
  if (pair !== undefined || lines.some((line) => line.kind === "lacks")) out.push(say.how(examples, Object.values(enters).some(Boolean)));
  out.push(say.no);
  if (turnsPlanningOn && rows.some((item) => item.type === "goal")) out.push(say.goals_on);
  return `${out.join("\n")}\n`;
}

const newRows = ({ rows, lines }: Pick<FirstList, "rows" | "lines">): ListRow[] => { const asked = new Set(lines.flatMap((line) => line.rows)); return rows.filter((item) => !asked.has(item)); };
const quotedTitle = (item: ListRow): string => firstListTexts().quoted(shownTitle(item.title));
const knownTitle = (title: string | null): string | null => (title === null ? null : firstListTexts().quoted(shownTitle(title)));

function lackQuestion(item: ListRow): string {
  const { lacks } = firstListTexts();
  const area = item.areaNamed === null ? lacks.area : lacks.area_stays(quotedTitleOf(item.areaNamed));
  return [...(item.lacks.includes("why") ? [lacks.why] : []), ...(item.lacks.includes("area") ? [area] : [])].join(" ");
}

const quotedTitleOf = (title: string): string => firstListTexts().quoted(shownTitle(title));

function sameNameLine({ rows: [first, ...rest], note, joins }: SameName, all: boolean): string {
  const say = firstListTexts();
  const own = shownTitle(first!.title);
  const written = [...new Set(rest.map((other) => shownTitle(other.title)))].filter((other) => other !== own);
  const shown = all ? written : written.slice(0, NAMES_SHOWN);
  const also = written.length === 0 ? null : say.names(shown.map(say.quoted).join(", "), written.length - shown.length);
  const type = say.type[first!.type as keyof typeof say.type];
  return note === null ? say.times(quotedTitle(first!), type, 1 + rest.length, also) : say.in_brain(quotedTitle(first!), type, joins, rest.length, also);
}

export function listItems({ rows, lines, brainTitle }: FirstList, all: boolean): Array<Record<string, unknown>> {
  const shown = (item: ListRow): Record<string, unknown> => ({ page_id: item.page, type: item.type, title: shownTitle(item.title), default: item.default });
  const noted = (note: Note): Record<string, unknown> => { const title = brainTitle(note); return { id: note.id, title: title === null ? null : shownTitle(title) }; };
  return [
    ...lines.map((line) => ({ n: line.n, kind: line.kind, rows: line.rows.map(shown), note: line.note === null ? null : noted(line.note), lacks: line.kind === "lacks" ? line.rows[0]!.lacks : [] })),
    ...(all ? newRows({ rows, lines }).map((item) => ({ n: null, kind: "new", rows: [shown(item)], note: null, lacks: [] })) : []),
  ];
}

export function listCounts({ rows, lines }: FirstList): Record<string, number> {
  const of = (kind: Kind): number => lines.filter((line) => line.kind === kind).length;
  return { waiting: rows.length, new: newRows({ rows, lines }).length, same_name: of("same_name"), near_name: of("near_name"), lacking: of("lacks"), too_long: of("name_too_long") };
}

interface Answer { do?: Exclude<Do, "same">; area?: string; why?: string }
interface Answers { list: string; yes: boolean; area?: string; pairs: Map<number, PairAnswer>; rows: Map<string, Answer> }

function pairAnswer(answer: unknown): PairAnswer | undefined {
  if (typeof answer !== "string") return undefined;
  const said = nameOf(answer).same;
  return (["same", "different"] as const).find((means) => PAIR_ANSWERS[means].some((words) => nameOf(words).same === said));
}

export function parseAnswers(input: unknown): Answers {
  if (!isRecord(input)) assertNoProblems([{ pointer: "", message: "must be { list, yes, area?, pairs?, rows? }" }]);
  const given = input as Record<string, unknown>;
  const problems: InputProblem[] = unknownKeys(given, ["list", "yes", "area", "pairs", "rows"], "");
  if (text(given.list) === "") problems.push({ pointer: "/list", message: "must be the id of the list the user saw, as sync list gave it" });
  if (typeof given.yes !== "boolean") problems.push({ pointer: "/yes", message: "must be true or false: what the user said about the list" });
  const filled = (value: unknown, pointer: string): void => { if (value !== undefined && text(value) === "") problems.push({ pointer, message: "must be a non-empty string" }); };
  filled(given.area, "/area");
  if (given.pairs !== undefined && !isRecord(given.pairs)) problems.push({ pointer: "/pairs", message: "must be { \"<n>\": \"same\" | \"different\" }" });
  const pairs = new Map<number, PairAnswer>();
  for (const [n, answer] of Object.entries(isRecord(given.pairs) ? given.pairs : {})) {
    const means = pairAnswer(answer);
    if (means !== undefined) pairs.set(Number(n), means);
    else problems.push({ pointer: `/pairs/${n}`, message: "must be same or different" });
  }
  if (given.rows !== undefined && !isRecord(given.rows)) problems.push({ pointer: "/rows", message: "must be { \"<page id>\": { do?, area?, why? } }" });
  const rows = new Map<string, Answer>();
  for (const [page, answer] of Object.entries(isRecord(given.rows) ? given.rows : {})) {
    const at = `/rows/${page}`;
    if (!isRecord(answer)) { problems.push({ pointer: at, message: "must be { do?, area?, why? }" }); continue; }
    problems.push(...unknownKeys(answer, ["do", "area", "why"], at));
    if (answer.do !== undefined && !["in", "out", "later"].includes(String(answer.do))) problems.push({ pointer: `${at}/do`, message: "must be in, out or later" });
    filled(answer.area, `${at}/area`); filled(answer.why, `${at}/why`);
    rows.set(page, answer as Answer);
  }
  assertNoProblems(problems);
  return { list: given.list as string, yes: given.yes as boolean, ...(given.area === undefined ? {} : { area: String(given.area) }), pairs, rows };
}

interface Decided { item: ListRow; do: Do; answer: Answer; joins: Note | null; repeated: boolean }

function decide({ rows, lines }: FirstList, answers: Answers): Map<string, Decided> {
  const out = new Map(rows.map((item): [string, Decided] => {
    const answer = answers.rows.get(item.page) ?? {};
    return [item.page, { item, answer, do: answer.do ?? (!answers.yes ? "out" : item.default === "later" ? "in" : item.default), joins: null, repeated: false }];
  }));
  const pairs = lines.filter((line): line is NearName => line.kind === "near_name");
  assertNoProblems([
    ...[...answers.rows.keys()].filter((page) => !out.has(page)).map((page) => ({ pointer: `/rows/${page}`, message: "is no row of this list" })),
    ...[...answers.pairs.keys()].filter((n) => !pairs.some((pair) => pair.n === n)).map((n) => ({ pointer: `/pairs/${n}`, message: "is no pair of this list" })),
  ]);
  for (const line of lines) if (line.kind === "same_name") for (const item of line.rows) {
    const entry = out.get(item.page)!;
    entry.repeated = entry.do === "out" && item.default === "out" && (line.note !== null || out.get(line.rows[0]!.page)!.do !== "out");
    if (entry.do === "same") entry.joins = line.note;
  }
  if (answers.yes) answerPairs(pairs, answers, out);
  return out;
}

function answerPairs(pairs: readonly NearName[], answers: Answers, out: Map<string, Decided>): void {
  const free = (item: ListRow): boolean => out.get(item.page)!.answer.do === undefined;
  const goes = (item: ListRow): boolean => out.get(item.page)!.do !== "out";
  const live = pairs.filter((pair) => pair.rows.every((item) => out.get(item.page)!.answer.do !== "out"));
  const groups = new Map<ListRow, Set<ListRow | Note>>();
  for (const pair of live) if (answers.pairs.get(pair.n) === "same") {
    const sides = [...pair.rows, ...(pair.note === null ? [] : [pair.note])];
    const joined = new Set<ListRow | Note>(sides.flatMap((side) => [side, ...(groups.get(side as ListRow) ?? [])]));
    for (const [item, group] of groups) if ([...group].some((side) => joined.has(side))) { joined.add(item); for (const side of group) joined.add(side); }
    for (const side of joined) if ("page" in side) groups.set(side, joined);
  }
  const open = new Set(live.filter((pair) => !answers.pairs.has(pair.n)).flatMap((pair) => pair.rows).filter(free));
  for (const group of new Set(groups.values())) {
    const items = [...group].filter((side): side is ListRow => "page" in side).filter(goes).sort(better);
    const notes = [...group].filter((side): side is Note => !("page" in side)).sort((a, b) => compareCodePoints(a.id, b.id));
    if (items.some((item) => open.has(item))) { for (const item of items) if (free(item)) open.add(item); continue; }
    const chosen = items.filter((item) => !free(item) && out.get(item.page)!.do === "in");
    const note = notes.find((one) => !linkedNote(one));
    const stands = chosen[0] ?? (notes.length > 0 && note === undefined ? undefined : items[0]);
    for (const item of items) if (free(item)) {
      const entry = out.get(item.page)!;
      if (item !== stands) { entry.do = "out"; entry.repeated = true; } else if (note !== undefined) { entry.do = "same"; entry.joins = note; }
    }
  }
  for (const item of open) out.get(item.page)!.do = "later";
}

export interface TakeResult {
  n: number | null; taken: Array<{ id: string; type: string; title: string; page_id: string }>; linked: Array<{ id: string; title: string; page_id: string }>;
  left: Array<{ page_id: string; title: string; why: "repeated" | "no" }>; waiting: Array<{ page_id: string; type: string; title: string; lacks: Lack[] }>; failed: Array<{ page_id: string; title: string; reason: string }>; planning: boolean; text: string;
}
export interface OtherList { other_list: true; list: string; text: string }

export async function takeIn(before: Workspace, snapshot: Snapshot, input: unknown, now: Date): Promise<TakeResult | OtherList> {
  const answers = parseAnswers(input);
  const list = firstList(before, snapshot);
  if (answers.list !== list.id) return { other_list: true, list: list.id, text: firstListTexts().other_list(listText(list, false)) };
  const decided = decide(list, answers);
  const entries = [...decided.values()];
  const creates = new Map<string, { id: string; type: string }>();
  const joined = new Map(entries.filter((entry) => entry.do === "same").map((entry) => [entry.item.page, entry.joins!.id]));
  const ids = before.ids();
  const areaOf = (reference: string): string | undefined => before.notes.find((note) => note.type === "area" && (note.id === reference || note.attributes.notion === reference))?.id ?? creates.get(reference)?.id ?? joined.get(reference);
  const areaNamed = (reference: string): string => {
    if (decided.has(reference) || areaOf(reference) !== undefined) return reference;
    const names = (title: string): boolean => [title, shownTitle(title)].some((name) => nameOf(name).same === nameOf(reference).same);
    const found = [...before.notes.filter((note) => note.type === "area" && names(String(note.attributes.title))).map((note) => note.id), ...entries.filter(({ item, do: goes }) => item.type === "area" && goes === "in" && names(item.title)).map(({ item }) => item.page)];
    return found.length === 1 ? found[0]! : reference;
  };
  const enter = (item: ListRow): void => { const id = idOfPage(item.page, item.type, ids); ids.add(id); creates.set(item.page, { id, type: item.type }); };
  for (const entry of entries) if (entry.item.tooLong && entry.do === "in") entry.do = "later";
  for (const entry of entries) if (entry.do === "in" && !ASKS_AREA.has(entry.item.type)) enter(entry.item);
  const problems: InputProblem[] = [];
  const chosenArea = (reference: string | undefined, pointer: string): string | undefined => {
    if (reference === undefined) return undefined;
    const known = areaNamed(reference);
    const id = areaOf(known);
    if (id === undefined && !decided.has(known)) problems.push({ pointer, message: `${reference} is no Area of the brain or of this list` });
    return id;
  };
  const top = chosenArea(answers.area, "/area");
  const settled = new Map<string, { area?: string; why?: string }>();
  const stillLacks = new Map<string, Lack[]>();
  for (const entry of entries) if (entry.do === "in" && ASKS_AREA.has(entry.item.type)) {
    const { item, answer } = entry;
    const area = chosenArea(answer.area, `/rows/${item.page}/area`);
    const own = pagesOf(item.row.properties.Area).map(areaOf).find((id) => id !== undefined);
    const chosen = area ?? own ?? top;
    const lacks: Lack[] = [...(item.type === "goal" && answer.why === undefined && text(item.row.properties.Why) === "" ? ["why" as const] : []), ...(chosen === undefined ? ["area" as const] : [])];
    if (lacks.length > 0) { entry.do = "later"; stillLacks.set(item.page, lacks); continue; }
    settled.set(item.page, { area: chosen!, ...(answer.why === undefined ? {} : { why: answer.why }) });
    enter(item);
  }
  assertNoProblems(problems);

  const turnsPlanningOn = entries.some(({ item }) => item.type === "goal" && creates.has(item.page)) && !modulesOf(before.config).planning;
  const config = turnsPlanningOn ? withPlanning(before.config, true) : before.config;
  const workspace = turnsPlanningOn ? Workspace.of({ root: before.root, config }, before.notes) : before;
  const inBrain = new Set([...before.notes.map((note) => note.attributes.notion), ...joined.keys()]);
  const linkedTo = entries.filter(({ item }) => creates.has(item.page) || joined.has(item.page)).flatMap(({ item }) => RELATIONS.flatMap((name) => pagesOf(item.row.properties[name])));
  const unread = new Set(linkedTo.filter((page) => !inBrain.has(page) && !decided.has(page) && !list.held.has(page)));
  const byJoining = new Map([...joined].map(([page, id]) => [page, { id, type: decided.get(page)!.item.type }]));
  const failed = stageRows(workspace, entries.map(({ item }) => item), { creates, byJoining, held: new Set([...list.held, ...decided.keys(), ...unread]) }, settled);
  for (const { page } of failed) decided.get(page)!.do = "later";

  const byId = new Map(workspace.notes.map((note) => [note.id, note]));
  const linked = entries.filter((entry) => entry.do === "same").map(({ item, joins }) => ({ id: joins!.id, title: list.brainTitle(joins!) ?? item.title, page_id: item.page }));
  for (const link of linked) {
    const note = byId.get(link.id)!;
    const document = workspace.edit(note);
    document.attributes.notion = link.page_id;
    workspace.save(note.path, document);
  }
  const taken = entries.filter(({ item }) => creates.has(item.page)).map(({ item }) => ({ id: creates.get(item.page)!.id, type: item.type, title: item.title, page_id: item.page }));
  const left = entries.filter((entry) => entry.do === "out").map(({ item, repeated }) => ({ page_id: item.page, title: item.title, why: repeated ? "repeated" as const : "no" as const }));
  const waiting = entries.filter((entry) => entry.do === "later").map(({ item }) => ({ page_id: item.page, type: item.type, title: item.title, lacks: stillLacks.get(item.page) ?? [] }));
  const n = taken.length + linked.length > 0 ? nextNumber(list.takenIn) : null;
  const next: TakenIn = {
    ...list.takenIn,
    waiting: [...list.takenIn.waiting.filter((page) => !decided.has(page)), ...waiting.map((row) => row.page_id), ...unread],
    left: [...list.takenIn.left, ...left.map((row): LeftRow => ({ page: row.page_id, why: row.why }))],
    taken: [...list.takenIn.taken, ...(n === null ? [] : [{ n, notes: taken.map((note) => ({ id: note.id, page: note.page_id, was: noteMark(byId.get(note.id)!) })), linked: linked.map((note) => { const { type, attributes } = byId.get(note.id)!; return { id: note.id, page: note.page_id, ...(type === "person" ? { lifecycle: String(attributes.lifecycle) } : {}) }; }), ...(turnsPlanningOn && taken.some((note) => note.type === "goal") ? { planning: true as const } : {}) }])],
  };
  const result = { n, taken, linked, left, waiting, failed: failed.map(({ page, reason }) => ({ page_id: page, title: decided.get(page)!.item.title, reason })), planning: turnsPlanningOn };
  const data = { ...result, text: takenText(result) };
  if (entries.length > 0 && serializeTakenIn(next) !== serializeTakenIn(list.takenIn)) {
    workspace.writeText(TAKEN_IN_PATH, serializeTakenIn(next));
    if (turnsPlanningOn) workspace.writeText("brain.json", `${JSON.stringify(config, null, 2)}\n`);
    const log: LogEntry[] = [...taken.map((note) => ({ op: "sync-create", id: note.id, title: note.title })), { op: "taken-in", id: "-", title: "", pairs: [["n", String(n ?? 0)], ["notes", String(taken.length)], ["linked", String(linked.length)], ["left", String(left.length)], ["waiting", String(waiting.length)]] }];
    await commitOrFinish(workspace, { command: "take", n, list: list.id, joins: new Map(linked.map((note) => [byId.get(note.id)!.path, note.page_id])), planning: turnsPlanningOn ? true : undefined, log, data }, now);
  }
  return data;
}

interface Resolved { creates: Map<string, { id: string; type: string }>; byJoining: ReadonlyMap<string, { id: string; type: string }>; held: ReadonlySet<string> }

function stageRows(workspace: Workspace, items: readonly ListRow[], { creates, byJoining, held }: Resolved, settled: ReadonlyMap<string, { area?: string; why?: string }>): Array<{ page: string; reason: string }> {
  const stage = (item: ListRow): void => {
    const out = { conflicts: [], ignored: [] };
    const outside = new Set([...held].filter((page) => !creates.has(page) && !byJoining.has(page)));
    const made = createFromRow(workspace, item.row.last_edited, item.row, { creates: new Map([...creates, ...byJoining]), held: outside, ...settled.get(item.page) }, out);
    if (made === undefined) throw new BrainError("INPUT_INVALID", out.conflicts.map((entry: Record<string, unknown>) => String(entry.message)).join("; "));
    const { lifecycle, ...note } = made;
    stageNotes(workspace, [note], () => `/rows/${item.page}`, { now: new Date(item.row.last_edited), lifecycle: lifecycle ?? "draft" });
  };
  const entering = (): ListRow[] => items.filter((item) => creates.has(item.page));
  const start = workspace.checkpoint();
  try {
    entering().forEach(stage);
    assertStagedValid(workspace, new Map());
    return [];
  } catch (error) {
    if (!(error instanceof BrainError)) throw error;
    workspace.restore(start);
  }
  const failed: Array<{ page: string; reason: string }> = [];
  for (const item of entering()) {
    const checkpoint = workspace.checkpoint();
    try {
      stage(item);
      assertStagedValid(workspace, new Map());
    } catch (error) {
      if (!(error instanceof BrainError)) throw error;
      workspace.restore(checkpoint);
      creates.delete(item.page);
      failed.push({ page: item.page, reason: error.message });
    }
  }
  return failed;
}

function named(titles: readonly string[]): string {
  const say = firstListTexts();
  return say.names(titles.slice(0, LIST_CAP).map((title) => say.quoted(shownTitle(title))).join(", "), Math.max(0, titles.length - LIST_CAP));
}

function takenText(result: Omit<TakeResult, "text">): string {
  const say = firstListTexts();
  const { n, taken, linked, left, waiting, failed, planning } = result;
  const lines: string[] = [];
  if (taken.length > 0) lines.push(say.taken(TYPES.flatMap((type) => { const count = taken.filter((note) => note.type === type).length; return count === 0 ? [] : [say.count[type as keyof typeof say.count](count)]; }).join(", ")));
  if (linked.length > 0) lines.push(say.linked(named(linked.map((note) => note.title))));
  for (const why of ["repeated", "no"] as const) {
    const rows = left.filter((row) => row.why === why);
    if (rows.length > 0) lines.push(say.left[why](named(rows.map((row) => row.title))));
  }
  const failing = new Set(failed.map((row) => row.page_id));
  const later = waiting.filter((row) => !failing.has(row.page_id));
  if (later.length > 0) lines.push(say.waiting(named(later.map((row) => row.title))));
  for (const row of failed.slice(0, LIST_CAP)) lines.push(say.failed(say.quoted(shownTitle(row.title)), row.reason));
  if (failed.length > LIST_CAP) lines.push(say.more_failed(failed.length - LIST_CAP));
  if (planning) lines.push(say.planning_on);
  if (lines.length === 0) return `${say.nothing}\n`;
  if (n !== null) lines.push(say.undo(n));
  return `${lines.join("\n")}\n`;
}

export function takenAgain(workspace: Workspace, data: Told): Told {
  const result = data as unknown as TakeResult;
  const linked = withTitles(workspace, result.linked).map((note) => ({ ...note, title: note.title ?? staysEnglish("—") }));
  return { ...data, linked, text: takenText({ ...result, linked }) };
}

function withTitles<T extends { id: string }>(workspace: Workspace, items: readonly T[]): Array<T & { title: string | null }> {
  const title = titleOrNull(workspace);
  return items.map((item) => { const note = workspace.get(item.id); return { ...item, title: note === undefined ? null : title(note) }; });
}

export function noteMark(note: Note): string {
  const own = Object.entries(note.attributes).filter(([key]) => !SYNCED_KEYS.has(key)).sort(([a], [b]) => compareCodePoints(a, b));
  return `sha256:${createHash("sha256").update(JSON.stringify([own, note.body])).digest("hex")}`;
}

export function listAgain(takenIn: TakenIn): TakenIn {
  return { ...takenIn, waiting: [...takenIn.waiting, ...takenIn.left.map((row) => row.page)], left: [] };
}

export function holdListed(workspace: Workspace, pages: readonly string[]): string | null {
  const takenIn = readTakenIn(workspace.root) ?? noneTakenIn();
  const known = new Set([...takenIn.waiting, ...takenIn.left.map((row) => row.page), ...workspace.notes.map((note) => note.attributes.notion)]);
  const added = pages.filter((page) => !known.has(page));
  return added.length === 0 ? null : serializeTakenIn({ ...takenIn, waiting: [...takenIn.waiting, ...added] });
}

export interface UndoPlan { entry: TakenEntry; removed: Note[]; unlinked: Note[]; changed: Note[]; kept: Note[]; joined: Note[]; paths: string[]; turnsPlanningOff: boolean; next: TakenIn }

function linksTo(note: Note): Set<string> {
  return new Set(linkTargets(note.body).map((target) => posix.normalize(posix.join(posix.dirname(note.path), decodePath(target.split(/[?#]/)[0]!)))));
}

export function planUndo(workspace: Workspace, n: number): UndoPlan {
  const takenIn = readTakenIn(workspace.root) ?? noneTakenIn();
  const entry = takenIn.taken.find((item) => item.n === n);
  if (entry === undefined) throw new BrainError("UNKNOWN_ID", firstListTexts().no_entry(n));
  const { notes } = workspace;
  const byId = new Map(notes.map((note) => [note.id, note]));
  const candidates = new Map(entry.notes.flatMap(({ id }) => { const note = byId.get(id); return note === undefined ? [] : [[id, note] as const]; }));
  const about = (note: Note): string => String(note.attributes.view_kind === "brief" || note.attributes.view_kind === "decision_log" ? note.attributes.project : note.attributes.area);
  const goesWith = (note: Note): string | null => note.type === "proposal" ? String(note.attributes.target ?? "") : note.type === "view" && VIEWS_OF_ONE_NOTE.has(note.attributes.view_kind) ? about(note) : null;
  const pathOf = new Map([...candidates.values()].map((note) => [note.path, note.id]));
  const restsOn = (note: Note): string[] => {
    const linked = linksTo(note);
    return [...[...candidates.keys()].filter((id) => id !== note.id && note.raw.includes(id)), ...[...pathOf].filter(([path, id]) => id !== note.id && linked.has(path)).map(([, id]) => id)];
  };
  const kept = new Set<string>();
  const keep = (ids: readonly string[]): void => { for (const id of ids) if (candidates.has(id) && !kept.has(id)) { kept.add(id); keep(restsOn(candidates.get(id)!)); } };
  const settings = JSON.stringify(workspace.config);
  keep([...candidates.keys()].filter((id) => settings.includes(id)));
  for (const note of notes) if (!candidates.has(note.id) && note.type !== "view" && !candidates.has(goesWith(note) ?? "")) keep(restsOn(note));
  const removed = [...candidates.values()].filter((note) => !kept.has(note.id));
  const removedIds = new Set(removed.map((note) => note.id));
  const withThem = notes.filter((note) => removedIds.has(goesWith(note) ?? ""));
  const linked = entry.linked.flatMap(({ id, page }) => { const note = byId.get(id); return note?.attributes.notion === page ? [note] : []; });
  const unlinked = linked.filter((note) => note.attributes.last_synced === undefined);
  const was = new Map(entry.notes.map((note) => [note.id, note.was]));
  const changed = removed.filter((note) => noteMark(note) !== was.get(note.id));
  const joined = linked.filter((note) => note.attributes.last_synced !== undefined);
  const unlinkedIds = new Set(unlinked.map((note) => note.id));
  const asked = notes.filter((note) => note.type === "proposal" && note.attributes.kind === "notion_correction" && note.attributes.status === "pending" && unlinkedIds.has(String(note.attributes.target)));
  const stays = new Set([...kept, ...joined.map((note) => note.id)]);
  const goalsLeft = notes.some((note) => note.type === "goal" && !removedIds.has(note.id));
  const undonePages = [...entry.notes, ...entry.linked].filter(({ id }) => !stays.has(id));
  const rest = { ...entry, notes: entry.notes.filter(({ id }) => stays.has(id)), linked: entry.linked.filter(({ id }) => stays.has(id)) };
  const turnsPlanningOff = entry.planning === true && !goalsLeft;
  const { planning: _planning, ...withoutPlanning } = rest;
  const nextEntry: TakenEntry = { ...(turnsPlanningOff ? withoutPlanning : rest), ...(stays.size === 0 ? { undone: true as const } : {}) };
  const leftPages = new Set(undonePages.map(({ page }) => page));
  const next: TakenIn = {
    ...takenIn,
    left: [
      ...takenIn.left.filter((row) => !leftPages.has(row.page)),
      ...undonePages.map(({ page }): LeftRow => ({ page, why: "undone" })),
    ],
    taken: takenIn.taken.map((item) => (item.n === n ? nextEntry : item)),
  };
  return { entry, removed, unlinked, changed, kept: [...kept].map((id) => byId.get(id)!), joined, paths: [...new Set([...removed, ...withThem, ...asked])].map((note) => note.path).sort(compareCodePoints), turnsPlanningOff, next };
}

export function askedFirst(workspace: Workspace, { entry, changed }: UndoPlan, agreed: ReadonlySet<string>): Record<string, unknown> | null {
  if (changed.every((note) => agreed.has(note.id))) return null;
  const title = titleOrNull(workspace);
  const shown = changed.map((note) => ({ id: note.id, title: title(note) }));
  return { n: entry.n, asks: true, changed: shown, text: `${firstListTexts().ask_changed(named(shown.map((note) => note.title ?? staysEnglish("—"))), changed.length, entry.n)}\n` };
}

function lifecycleIsAnother({ id, attributes }: Note, entry: TakenEntry): boolean {
  const was = entry.linked.find((note) => note.id === id)?.lifecycle;
  return was !== undefined && attributes.lifecycle !== was;
}

export async function undoTaken(workspace: Workspace, plan: UndoPlan, now: Date): Promise<Record<string, unknown>> {
  const { entry, removed, unlinked, changed, kept, joined, paths, turnsPlanningOff, next } = plan;
  const title = titleOrNull(workspace);
  const shown = (note: Note): { id: string; title: string | null } => ({ id: note.id, title: title(note) });
  const told = { n: entry.n, removed: removed.map(shown), unlinked: unlinked.map(shown), changed: changed.map(shown), kept: kept.map(shown), joined: joined.map(shown), lifecycle: [...unlinked, ...joined].filter((note) => lifecycleIsAnother(note, entry)).map(shown), planning: turnsPlanningOff };
  const data = { ...told, text: undoText(told, entry, propertyName(spaceLanguage(workspace.config), "people", "Lifecycle")) };
  if (removed.length + unlinked.length === 0 && !turnsPlanningOff) return data;
  const goes = new Set(paths);
  const ids = new Set(workspace.notes.filter((note) => goes.has(note.path)).map((note) => note.id));
  for (const note of unlinked) {
    const document = workspace.edit(note);
    for (const key of LINK_KEYS) delete document.attributes[key];
    workspace.save(note.path, document);
  }
  for (const note of workspace.notes) if (note.type === "view" && !goes.has(note.path)) withoutTheGone(workspace, note, goes, ids);
  if (workspace.tracksAgreed()) for (const id of ids) workspace.setAgreed(id, undefined);
  workspace.writeText(TAKEN_IN_PATH, serializeTakenIn(next));
  if (turnsPlanningOff) workspace.writeText("brain.json", `${JSON.stringify(withPlanning(workspace.config, false), null, 2)}\n`);
  const log: LogEntry[] = [{ op: "taken-in-undo", id: "-", title: "", pairs: [["n", String(entry.n)], ["removed", String(removed.length)], ["unlinked", String(unlinked.length)], ["kept", String(kept.length)]] }];
  await commitOrFinish(workspace, { command: "undo", n: entry.n, joins: new Map(unlinked.map((note) => [note.path, null])), planning: turnsPlanningOff ? false : undefined, log, data }, now, paths);
  return data;
}

function withoutTheGone(workspace: Workspace, note: Note, paths: ReadonlySet<string>, ids: ReadonlySet<string>): void {
  const linked = linksTo(note);
  const document = workspace.edit(note);
  let changed = false;
  for (const [key, value] of Object.entries(document.attributes)) if (Array.isArray(value) && value.some((item) => ids.has(item))) { document.attributes[key] = value.filter((item) => !ids.has(item)); changed = true; }
  if ([...paths].some((path) => linked.has(path))) {
    changed = true;
    document.body = document.body.replace(/\[([^\]\n]*)\]\((?:<([^>\n]*)>|([^)\s]+))\)/g, (whole, label: string, angled: string | undefined, plain: string | undefined) => {
      const target = posix.normalize(posix.join(posix.dirname(note.path), decodePath((angled ?? plain ?? "").split(/[?#]/)[0]!)));
      return paths.has(target) ? label : whole;
    });
  }
  if (changed) workspace.save(note.path, document);
}

const NAMED = ["removed", "unlinked", "changed", "kept", "joined", "lifecycle"] as const;
type Undone = Record<(typeof NAMED)[number], Array<{ id: string; title: string | null }>> & { planning: boolean };

export function undoneAgain(workspace: Workspace, entry: TakenEntry, data: Told): Told {
  const undone = data as unknown as Undone;
  const again = { ...undone, ...Object.fromEntries(NAMED.map((key) => [key, withTitles(workspace, undone[key])])) } as Undone;
  return { ...data, ...again, text: undoText(again, entry, propertyName(spaceLanguage(workspace.config), "people", "Lifecycle")) };
}

function undoText(data: Undone, entry: TakenEntry, property: string): string {
  const say = firstListTexts();
  const names = (items: ReadonlyArray<{ title: string | null }>): string => named(items.map((item) => item.title ?? staysEnglish("—")));
  const lines: string[] = [];
  if (data.removed.length > 0) lines.push(say.removed(data.removed.length));
  if (data.changed.length > 0) lines.push(say.changed(names(data.changed)));
  if (data.unlinked.length > 0) lines.push(say.unlinked(names(data.unlinked)));
  if (data.lifecycle.length > 0) lines.push(say.lifecycle(property, names(data.lifecycle)));
  if (data.kept.length > 0) lines.push(say.kept(names(data.kept)));
  if (data.joined.length > 0) lines.push(say.still_joined(names(data.joined)));
  if (data.planning) lines.push(say.planning_off);
  if (data.removed.length + data.unlinked.length === 0) return `${lines.length > 0 ? lines.join("\n") : say.already_undone(entry.n)}\n`;
  lines.push(say.untouched);
  return `${lines.join("\n")}\n`;
}
