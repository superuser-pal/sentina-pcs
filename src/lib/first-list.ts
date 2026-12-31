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
import { createFromRow, type RowsBehind, type Snapshot, type SnapshotRow } from "./sync.ts";
import { noneTakenIn, readTakenIn, serializeTakenIn, TAKEN_IN_PATH, withPlanning, type LeftRow, type TakenEntry, type TakenIn } from "./taken-in.ts";
import { formatTimestamp } from "./time.ts";
import { idOfPage, LIST_TYPES, waitingRows } from "./waiting-rows.ts";
import { Workspace } from "./workspace.ts";
import { firstListTexts } from "../text/first-list.ts";
import { staysEnglish } from "../text/language.ts";

export const LIST_CAP = 10;
const TITLE_CAP = 60;
const NEAR_LETTERS = 5;
const TYPES = Object.values(LIST_TYPES);
const ASKS_AREA: ReadonlySet<string> = new Set(["goal", "project"]);
const SYNCED_KEYS: ReadonlySet<string> = new Set(["notion", "notion_fields", "notion_published", "last_synced", "updated", "lifecycle"]);
const VIEWS_OF_ONE_NOTE: ReadonlySet<unknown> = new Set(["brief", "decision_log", "area_brief", "area_read"]);

export type Lack = "why" | "area";
export type Do = "in" | "same" | "out" | "later";
export interface ListRow {
  row: SnapshotRow; page: string; type: string; title: string; lacks: Lack[]; group: "new" | "repeated" | "lacking";
  like: ListRow[]; note: Note | null; exact: boolean; kept: boolean; first: boolean; default: Do; n: number | null;
}
export interface FirstList { rows: ListRow[]; behind: RowsBehind; takenIn: TakenIn; areaNamed: string | null; turnsPlanningOn: boolean; brainTitle(note: Note): string | null }

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const pagesOf = (value: unknown): string[] => (Array.isArray(value) ? value.filter((page): page is string => typeof page === "string") : []);

interface Name { joined: string; sorted: string; exactly: string }

function nameOf(title: string): Name {
  const words = title.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word !== "");
  if (words.length === 0) return { joined: title.trim(), sorted: title.trim(), exactly: "" };
  const sorted = [...words].sort(compareCodePoints);
  return { joined: words.join(""), sorted: sorted.join(" "), exactly: [sorted.filter((word) => [...word].length <= 2).join(" "), words.join("").replace(/\P{N}/gu, "")].join("|") };
}

const sameName = (a: Name, b: Name): boolean => a.joined === b.joined || a.sorted === b.sorted;

function oneLetterApart(a: string, b: string): boolean {
  const left = [...a]; const right = [...b];
  if (Math.abs(left.length - right.length) > 1) return false;
  let from = 0;
  while (from < left.length && from < right.length && left[from] === right[from]) from += 1;
  let leftEnd = left.length; let rightEnd = right.length;
  while (leftEnd > from && rightEnd > from && left[leftEnd - 1] === right[rightEnd - 1]) { leftEnd -= 1; rightEnd -= 1; }
  const [inLeft, inRight] = [leftEnd - from, rightEnd - from];
  return (inLeft <= 1 && inRight <= 1) || (inLeft === 2 && inRight === 2 && left[from] === right[from + 1] && left[from + 1] === right[from]);
}

const nearName = (a: Name, b: Name): boolean => a.exactly === b.exactly && Math.min([...a.joined].length, [...b.joined].length) >= NEAR_LETTERS && oneLetterApart(a.joined, b.joined);
const alike = (a: Name, b: Name): boolean => sameName(a, b) || nearName(a, b);

const noteNames = (note: Note): Name[] => [note.attributes.title, ...(Array.isArray(note.attributes.aliases) ? note.attributes.aliases : [])].filter((name): name is string => typeof name === "string").map(nameOf);

function brainTitles(workspace: Workspace): (note: Note) => string | null {
  const context: Context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  return (note) => (titleWithheld(publishableNote(note, context)) ? null : namedTitle(note, context));
}

export function firstList(workspace: Workspace, snapshot: Snapshot): FirstList {
  const { waiting, behind } = waitingRows(workspace, snapshot);
  const areas = new Set([
    ...workspace.notes.filter((note) => note.type === "area" && typeof note.attributes.notion === "string").map((note) => String(note.attributes.notion)),
    ...waiting.filter((row) => row.database === "areas").map((row) => row.page_id), ...behind.notes.keys(),
  ]);
  const rows = waiting.map((row): ListRow => {
    const type = LIST_TYPES[row.database]!;
    const lacks: Lack[] = [...(type === "goal" && text(row.properties.Why) === "" ? ["why" as const] : []), ...(ASKS_AREA.has(type) && !pagesOf(row.properties.Area).some((page) => areas.has(page)) ? ["area" as const] : [])];
    return { row, page: row.page_id, type, title: String(row.properties.Name), lacks, group: lacks.length > 0 ? "lacking" : "new", like: [], note: null, exact: false, kept: true, first: true, default: "in", n: null };
  });
  for (const type of TYPES) groupRepeated(rows.filter((item) => item.type === type), workspace.notes.filter((note) => note.type === type));
  const order = (item: ListRow): number => TYPES.indexOf(item.type);
  rows.sort((a, b) => order(a) - order(b) || compareCodePoints(a.title, b.title) || compareCodePoints(a.page, b.page));
  let n = 0;
  for (const group of ["repeated", "lacking"] as const) for (const item of rows) if (item.group === group && item.n === null) { n += 1; for (const member of [item, ...item.like]) member.n = n; }
  const brainTitle = brainTitles(workspace);
  const known = workspace.notes.filter((note) => note.type === "area").map(brainTitle).find((title) => title !== null);
  return { rows, behind, takenIn: readTakenIn(workspace.root) ?? noneTakenIn(), areaNamed: rows.find((item) => item.type === "area" && item.default === "in")?.title ?? known ?? null, turnsPlanningOn: !modulesOf(workspace.config).planning, brainTitle };
}

function groupRepeated(rows: readonly ListRow[], notes: readonly Note[]): void {
  const names = rows.map((item) => nameOf(item.title));
  const known = notes.map((note) => ({ note, names: noteNames(note), linked: typeof note.attributes.notion === "string" }));
  const sets = rows.map((_, index) => index);
  const root = (index: number): number => (sets[index] === index ? index : root(sets[index]!));
  for (let a = 0; a < rows.length; a += 1) for (let b = a + 1; b < rows.length; b += 1) if (alike(names[a]!, names[b]!)) sets[root(b)] = root(a);
  const filled = (item: ListRow): number => Object.values(item.row.properties).filter((value) => value !== null && value !== "" && value !== false && !(Array.isArray(value) && value.length === 0)).length;
  const better = (a: ListRow, b: ListRow): number => a.lacks.length - b.lacks.length || filled(b) - filled(a) || compareCodePoints(a.page, b.page);
  const claimed = new Set<Note>();
  for (const top of new Set(rows.map((_, index) => root(index)))) {
    const members = rows.map((item, index) => ({ item, name: names[index]! })).filter((_, index) => root(index) === top).sort((a, b) => better(a.item, b.item));
    const inBrain = members.flatMap(({ item, name }) => known.flatMap(({ note, names: titles, linked }) => {
      const exact = titles.some((title) => sameName(title, name));
      return exact || titles.some((title) => nearName(title, name)) ? [{ item, note, exact, linked }] : [];
    })).sort((a, b) => Number(b.exact) - Number(a.exact) || Number(a.linked) - Number(b.linked));
    const match = inBrain[0];
    if (match === undefined && members.length === 1) continue;
    const link = match !== undefined && match.exact && !match.linked && !claimed.has(match.note) ? match : undefined;
    if (link !== undefined) claimed.add(link.note);
    members.forEach(({ item }, index) => {
      item.group = "repeated";
      item.like = members.filter((other) => other.item !== item).map((other) => other.item);
      item.note = match?.note ?? null;
      item.exact = inBrain.some((found) => found.item === item && found.note === match?.note && found.exact);
      item.kept = match === undefined ? index === 0 : item === link?.item;
      item.first = index === 0;
      item.default = !item.kept ? "out" : match === undefined ? "in" : "same";
    });
  }
}

export function shownTitle(title: string): string {
  const line = [...title.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, " ").trim()];
  return line.length > TITLE_CAP ? `${line.slice(0, TITLE_CAP - 1).join("")}…` : line.join("");
}

export function listText({ rows, brainTitle, areaNamed, turnsPlanningOn }: FirstList, all: boolean): string {
  if (rows.length === 0) return "";
  const say = firstListTexts();
  const cap = <T>(items: readonly T[]): readonly T[] => (all ? items : items.slice(0, LIST_CAP));
  const of = (group: ListRow["group"]): ListRow[] => rows.filter((item) => item.group === group);
  const lacks = (item: ListRow): string => (item.lacks.length === 2 ? say.lacks.both : item.lacks.length === 1 ? say.lacks[item.lacks[0]!] : "");
  const lines: string[] = [say.heading(rows.length), say.cannot_tell, ""];
  const fresh = of("new");
  if (fresh.length > 0) {
    lines.push(say.new_ones(fresh.length));
    for (const type of TYPES) {
      const items = fresh.filter((item) => item.type === type);
      if (items.length > 0) lines.push(say.of_type(say.types[type as keyof typeof say.types], cap(items).map((item) => say.quoted(shownTitle(item.title))).join(", "), items.length - cap(items).length));
    }
  }
  const repeated = of("repeated").filter((item) => item.first).sort((a, b) => a.n! - b.n!);
  if (repeated.length > 0) {
    lines.push(say.repeated(repeated.length));
    for (const item of cap(repeated)) lines.push(say.numbered(item.n!, `${repeatedLine(item, brainTitle)}${item.lacks.length > 0 && item.default === "in" ? ` ${lacks(item)}` : ""}`));
    if (repeated.length > cap(repeated).length) lines.push(say.more(repeated.length - cap(repeated).length));
  }
  const lacking = of("lacking");
  if (lacking.length > 0) {
    lines.push(say.lacking(lacking.length));
    for (const item of cap(lacking)) lines.push(say.numbered(item.n!, say.asks(say.quoted(shownTitle(item.title)), say.type[item.type as keyof typeof say.type], lacks(item))));
    if (lacking.length > cap(lacking).length) lines.push(say.more(lacking.length - cap(lacking).length));
  }
  lines.push("", say.yes(fresh.length > 0 || repeated.some((item) => item.default !== "out"), repeated.length > 0, lacking.length > 0));
  const placed = lacking.find((item) => item.lacks.join() === "area");
  if (lacking.length > 0) lines.push(placed === undefined || areaNamed === null ? say.how_lacking : say.how_placed(placed.n!, shownTitle(areaNamed)));
  lines.push(say.no);
  if (turnsPlanningOn && rows.some((item) => item.type === "goal")) lines.push(say.goals_on);
  return `${lines.join("\n")}\n`;
}

function repeatedLine(item: ListRow, brainTitle: (note: Note) => string | null): string {
  const say = firstListTexts();
  const title = say.quoted(shownTitle(item.title));
  const type = say.type[item.type as keyof typeof say.type];
  const members = [item, ...item.like];
  if (item.note !== null) {
    const known = brainTitle(item.note);
    const joined = members.some((member) => member.default === "same");
    return say.in_brain(title, type, known === null ? null : item.exact && nameOf(known).joined === nameOf(item.title).joined ? "" : say.quoted(shownTitle(known)), say.goes[joined ? "linked" : "out"]);
  }
  const others = [...new Set(item.like.map((other) => shownTitle(other.title)).filter((other) => other !== shownTitle(item.title)))];
  if (others.length === 0) return say.times(title, type, members.length);
  const shown = others.slice(0, 3).map((other) => say.quoted(other)).join(", ");
  return say.alike(title, type, others.length > 3 ? say.names(shown, others.length - 3) : shown);
}

export function listItems({ rows, brainTitle }: FirstList, all: boolean): Array<Record<string, unknown>> {
  return rows.filter((item) => all || item.n !== null).sort((a, b) => (a.n ?? Infinity) - (b.n ?? Infinity) || 0).map((item) => ({
    n: item.n, page_id: item.page, type: item.type, title: shownTitle(item.title), group: item.group, lacks: item.lacks,
    like: [...item.like.map((other) => ({ page_id: other.page, title: shownTitle(other.title) })), ...(item.note === null ? [] : [{ note: item.note.id, title: brainTitle(item.note) === null ? null : shownTitle(brainTitle(item.note)!) }])], default: item.lacks.length > 0 && item.default === "in" ? "later" : item.default,
  }));
}

interface Answer { do?: Do; area?: string; why?: string }
interface Answers { yes: boolean; area?: string; rows: Map<string, Answer> }

export function parseAnswers(input: unknown): Answers {
  if (!isRecord(input)) assertNoProblems([{ pointer: "", message: "must be { yes, area?, rows? }" }]);
  const given = input as Record<string, unknown>;
  const problems: InputProblem[] = unknownKeys(given, ["yes", "area", "rows"], "");
  if (typeof given.yes !== "boolean") problems.push({ pointer: "/yes", message: "must be true or false: what the user said about the list" });
  const filled = (value: unknown, pointer: string): void => { if (value !== undefined && text(value) === "") problems.push({ pointer, message: "must be a non-empty string" }); };
  filled(given.area, "/area");
  if (given.rows !== undefined && !isRecord(given.rows)) problems.push({ pointer: "/rows", message: "must be { \"<page id>\": { do?, area?, why? } }" });
  const rows = new Map<string, Answer>();
  for (const [page, answer] of Object.entries(isRecord(given.rows) ? given.rows : {})) {
    const at = `/rows/${page}`;
    if (!isRecord(answer)) { problems.push({ pointer: at, message: "must be { do?, area?, why? }" }); continue; }
    problems.push(...unknownKeys(answer, ["do", "area", "why"], at));
    if (answer.do !== undefined && !["in", "same", "out", "later"].includes(String(answer.do))) problems.push({ pointer: `${at}/do`, message: "must be in, same, out or later" });
    filled(answer.area, `${at}/area`); filled(answer.why, `${at}/why`);
    rows.set(page, answer as Answer);
  }
  assertNoProblems(problems);
  return { yes: given.yes as boolean, ...(given.area === undefined ? {} : { area: String(given.area) }), rows };
}

interface Decided { item: ListRow; do: Do; answer: Answer }

function decide(list: FirstList, answers: Answers): Map<string, Decided> {
  const taken = new Set([...list.takenIn.left.map((row) => row.page), ...list.takenIn.taken.flatMap((entry) => [...entry.notes, ...entry.linked].map((note) => note.page))]);
  const out = new Map(list.rows.map((item): [string, Decided] => {
    const answer = answers.rows.get(item.page) ?? {};
    return [item.page, { item, answer, do: answer.do ?? (answers.yes ? item.default : "out") }];
  }));
  assertNoProblems([...answers.rows.keys()].filter((page) => !out.has(page) && !taken.has(page)).map((page) => ({ pointer: `/rows/${page}`, message: "is no row of this list" })));
  const linked = new Set<string>();
  for (const entry of out.values()) if (entry.do === "same") {
    const { note, like } = entry.item;
    if (note !== null && typeof note.attributes.notion !== "string" && !linked.has(note.id)) linked.add(note.id);
    else entry.do = note === null && !like.some((other) => out.get(other.page)?.do === "in") ? "in" : "out";
  }
  return out;
}

export interface TakeResult {
  n: number | null; taken: Array<{ id: string; type: string; title: string; page_id: string }>; linked: Array<{ id: string; title: string; page_id: string }>;
  left: Array<{ page_id: string; title: string; why: "repeated" | "no" }>; waiting: Array<{ page_id: string; type: string; title: string; lacks: Lack[] }>; failed: Array<{ page_id: string; title: string }>; planning: boolean; text: string;
}

export async function takeIn(before: Workspace, snapshot: Snapshot, input: unknown, now: Date): Promise<TakeResult> {
  const answers = parseAnswers(input);
  const list = firstList(before, snapshot);
  const decided = decide(list, answers);
  const entries = [...decided.values()];
  const at = formatTimestamp(now);
  const noted = new Map(list.behind.notes);
  const creates = new Map<string, { id: string; type: string }>();
  const ids = before.ids();
  const areaOf = (reference: string): string | undefined => {
    const own = before.notes.find((note) => note.type === "area" && (note.id === reference || note.attributes.notion === reference));
    return own?.id ?? creates.get(reference)?.id ?? noted.get(reference);
  };
  const enter = (item: ListRow): void => { const id = idOfPage(item.page, item.type, ids); ids.add(id); creates.set(item.page, { id, type: item.type }); };
  const settleTwins = (): void => {
    for (const { item, do: doing } of entries) if (doing === "same") noted.set(item.page, item.note!.id);
    for (const { item, do: doing } of entries) if (doing === "out" && item.group === "repeated") {
      const stands = [...item.like].map((other) => creates.get(other.page)?.id ?? (decided.get(other.page)!.do === "same" ? noted.get(other.page) : undefined)).find((id) => id !== undefined) ?? item.note?.id;
      if (stands !== undefined) noted.set(item.page, stands);
    }
  };
  for (const entry of entries) if (entry.do === "in" && !ASKS_AREA.has(entry.item.type)) enter(entry.item);
  settleTwins();
  const problems: InputProblem[] = [];
  const chosenArea = (reference: string | undefined, pointer: string): string | undefined => {
    if (reference === undefined) return undefined;
    const id = areaOf(reference);
    if (id === undefined && !decided.has(reference)) problems.push({ pointer, message: `${reference} is no Area of the brain or of this list` });
    return id;
  };
  const top = chosenArea(answers.area, "/area");
  const settled = new Map<string, { area?: string; why?: string }>();
  const stillLacks = new Map<string, Lack[]>();
  for (const entry of entries) if (entry.do === "in" && ASKS_AREA.has(entry.item.type)) {
    const { item, answer } = entry;
    const area = chosenArea(answer.area, `/rows/${item.page}/area`);
    const own = pagesOf(item.row.properties.Area).map(areaOf).find((id) => id !== undefined);
    const chosen = area ?? (own === undefined ? top : undefined);
    const lacks: Lack[] = [...(item.type === "goal" && answer.why === undefined && text(item.row.properties.Why) === "" ? ["why" as const] : []), ...(chosen === undefined && own === undefined ? ["area" as const] : [])];
    if (lacks.length > 0) { entry.do = "later"; stillLacks.set(item.page, lacks); continue; }
    settled.set(item.page, { area: chosen ?? own!, ...(answer.why === undefined ? {} : { why: answer.why }) });
    enter(item);
  }
  assertNoProblems(problems);
  settleTwins();

  const turnsPlanningOn = entries.some(({ item }) => item.type === "goal" && creates.has(item.page)) && !modulesOf(before.config).planning;
  const config = turnsPlanningOn ? withPlanning(before.config, true) : before.config;
  const workspace = turnsPlanningOn ? Workspace.of({ root: before.root, config }, before.notes) : before;
  const held = new Set([...list.behind.held, ...entries.map(({ item }) => item.page)].filter((page) => !creates.has(page) && !noted.has(page)));
  const failed = stageRows(workspace, snapshot, entries.filter(({ item }) => creates.has(item.page)).map(({ item }) => item), { creates, notes: noted, held }, settled, now);
  for (const page of failed) { creates.delete(page); decided.get(page)!.do = "later"; }

  const byId = new Map(workspace.notes.map((note) => [note.id, note]));
  const linked = entries.filter((entry) => entry.do === "same").map(({ item }) => ({ id: item.note!.id, title: list.brainTitle(item.note!) ?? item.title, page_id: item.page }));
  for (const link of linked) {
    const note = byId.get(link.id)!;
    const document = workspace.edit(note);
    document.attributes.notion = link.page_id;
    workspace.save(note.path, document);
  }
  const taken = entries.filter(({ item }) => creates.has(item.page)).map(({ item }) => ({ id: creates.get(item.page)!.id, type: item.type, title: item.title, page_id: item.page }));
  const left = entries.filter((entry) => entry.do === "out").map(({ item }) => ({ page_id: item.page, title: item.title, why: item.group === "repeated" && noted.has(item.page) ? "repeated" as const : "no" as const }));
  const waiting = entries.filter((entry) => entry.do === "later").map(({ item }) => ({ page_id: item.page, type: item.type, title: item.title, lacks: stillLacks.get(item.page) ?? item.lacks }));
  const entered = taken.length + linked.length > 0;
  const n = entered ? Math.max(0, ...list.takenIn.taken.map((entry) => entry.n)) + 1 : null;
  const settledPages = new Set(entries.map(({ item }) => item.page));
  const next: TakenIn = {
    waiting: [...list.takenIn.waiting.filter((page) => !settledPages.has(page)), ...waiting.map((row) => row.page_id)],
    left: [...list.takenIn.left, ...left.map((row): LeftRow => ({ page: row.page_id, why: row.why, ...(noted.has(row.page_id) ? { note: noted.get(row.page_id)! } : {}), at }))],
    taken: [...list.takenIn.taken, ...(n === null ? [] : [{ n, at, notes: taken.map((note) => ({ id: note.id, page: note.page_id, was: noteMark(byId.get(note.id)!) })), linked: linked.map((note) => ({ id: note.id, page: note.page_id })), ...(turnsPlanningOn && creates.size > 0 ? { planning: true as const } : {}) }])],
  };
  if (entries.length > 0 && serializeTakenIn(next) !== serializeTakenIn(list.takenIn)) {
    workspace.writeText(TAKEN_IN_PATH, serializeTakenIn(next));
    if (turnsPlanningOn) workspace.writeText("brain.json", `${JSON.stringify(config, null, 2)}\n`);
    const log: LogEntry[] = [...taken.map((note) => ({ op: "sync-create", id: note.id, title: note.title })), { op: "taken-in", id: "-", title: "", pairs: [["n", String(n ?? 0)], ["notes", String(taken.length)], ["linked", String(linked.length)], ["left", String(left.length)], ["waiting", String(waiting.length)]] }];
    await workspace.commit(log, now);
  }
  const gone = new Set(failed);
  const failedRows = entries.filter(({ item }) => gone.has(item.page)).map(({ item }) => ({ page_id: item.page, title: item.title }));
  const result = { n, taken, linked, left, waiting, failed: failedRows, planning: turnsPlanningOn };
  return { ...result, text: takenText(result) };
}

function stageRows(workspace: Workspace, snapshot: Snapshot, items: readonly ListRow[], given: { creates: Map<string, { id: string; type: string }>; notes: Map<string, string>; held: Set<string> }, settled: ReadonlyMap<string, { area?: string; why?: string }>, now: Date): string[] {
  const behind: RowsBehind = { notes: given.notes, held: given.held };
  const stage = (item: ListRow): void => {
    const out = { conflicts: [], ignored: [] };
    const made = createFromRow(workspace, snapshot.as_of, item.row, { creates: given.creates, behind, ...settled.get(item.page) }, out);
    if (made === undefined) throw new BrainError("INPUT_INVALID", `${item.page} makes no note`);
    const { lifecycle, ...note } = made;
    stageNotes(workspace, [note], () => `/rows/${item.page}`, { now, lifecycle: lifecycle ?? "draft" });
  };
  const start = workspace.checkpoint();
  try {
    items.forEach(stage);
    assertStagedValid(workspace, new Map());
    return [];
  } catch (error) {
    if (!(error instanceof BrainError)) throw error;
    workspace.restore(start);
  }
  const failed: string[] = [];
  for (const item of items) {
    const checkpoint = workspace.checkpoint();
    try {
      stage(item);
      assertStagedValid(workspace, new Map());
    } catch (error) {
      if (!(error instanceof BrainError)) throw error;
      workspace.restore(checkpoint);
      failed.push(item.page);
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
  if (failed.length > 0) lines.push(say.failed(named(failed.map((row) => row.title))));
  if (planning) lines.push(say.planning_on);
  if (lines.length === 0) return `${say.nothing}\n`;
  if (n !== null) lines.push(say.undo(n));
  return `${lines.join("\n")}\n`;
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

export function planUndo(workspace: Workspace, n: number, now: Date): UndoPlan {
  const takenIn = readTakenIn(workspace.root) ?? noneTakenIn();
  const entry = takenIn.taken.find((item) => item.n === n);
  if (entry === undefined) throw new BrainError("UNKNOWN_ID", firstListTexts().no_entry(n));
  const at = formatTimestamp(now);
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
  const stays = new Set([...kept, ...joined.map((note) => note.id)]);
  const goalsLeft = notes.some((note) => note.type === "goal" && !removedIds.has(note.id));
  const undonePages = [...entry.notes, ...entry.linked].filter(({ id }) => !stays.has(id));
  const rest = { ...entry, notes: entry.notes.filter(({ id }) => stays.has(id)), linked: entry.linked.filter(({ id }) => stays.has(id)) };
  const turnsPlanningOff = entry.planning === true && !goalsLeft;
  const { planning: _planning, ...withoutPlanning } = rest;
  const nextEntry: TakenEntry = { ...(turnsPlanningOff ? withoutPlanning : rest), ...(stays.size === 0 ? { undone: entry.undone ?? at } : {}) };
  const leftPages = new Set(undonePages.map(({ page }) => page));
  const next: TakenIn = {
    waiting: takenIn.waiting,
    left: [
      ...takenIn.left.filter((row) => !leftPages.has(row.page)).map((row): LeftRow => { const { note, ...others } = row; return note === undefined || !removedIds.has(note) ? row : others; }),
      ...undonePages.map(({ page }): LeftRow => ({ page, why: "undone", at })),
    ],
    taken: takenIn.taken.map((item) => (item.n === n ? nextEntry : item)),
  };
  return { entry, removed, unlinked, changed, kept: [...kept].map((id) => byId.get(id)!), joined, paths: [...removed, ...withThem].map((note) => note.path).sort(compareCodePoints), turnsPlanningOff, next };
}

export async function undoTaken(workspace: Workspace, plan: UndoPlan, now: Date): Promise<Record<string, unknown>> {
  const { entry, removed, unlinked, changed, kept, joined, paths, turnsPlanningOff, next } = plan;
  const title = brainTitles(workspace);
  const shown = (note: Note): { id: string; title: string | null } => ({ id: note.id, title: title(note) });
  const data = { n: entry.n, removed: removed.map(shown), unlinked: unlinked.map(shown), changed: changed.map(shown), kept: kept.map(shown), joined: joined.map(shown), planning: turnsPlanningOff };
  if (removed.length + unlinked.length > 0 || turnsPlanningOff) {
    const goes = new Set(paths);
    const ids = new Set(workspace.notes.filter((note) => goes.has(note.path)).map((note) => note.id));
    for (const note of unlinked) {
      const document = workspace.edit(note);
      for (const key of ["notion", "notion_fields", "notion_published"]) delete document.attributes[key];
      workspace.save(note.path, document);
    }
    for (const note of workspace.notes) if (note.type === "view" && !goes.has(note.path)) withoutTheGone(workspace, note, goes, ids);
    if (workspace.tracksAgreed()) for (const id of ids) workspace.setAgreed(id, undefined);
    workspace.writeText(TAKEN_IN_PATH, serializeTakenIn(next));
    if (turnsPlanningOff) workspace.writeText("brain.json", `${JSON.stringify(withPlanning(workspace.config, false), null, 2)}\n`);
    await workspace.commit([{ op: "taken-in-undo", id: "-", title: "", pairs: [["n", String(entry.n)], ["removed", String(removed.length)], ["unlinked", String(unlinked.length)], ["kept", String(kept.length)]] }], now, { remove: paths });
  }
  return { ...data, text: undoText(data, entry) };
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

function undoText(data: { removed: Array<{ title: string | null }>; unlinked: Array<{ title: string | null }>; changed: Array<{ title: string | null }>; kept: Array<{ title: string | null }>; joined: Array<{ title: string | null }>; planning: boolean }, entry: TakenEntry): string {
  const say = firstListTexts();
  const names = (items: ReadonlyArray<{ title: string | null }>): string => named(items.map((item) => item.title ?? staysEnglish("—")));
  const lines: string[] = [];
  if (data.removed.length > 0) lines.push(say.removed(data.removed.length));
  if (data.changed.length > 0) lines.push(say.changed(names(data.changed)));
  if (data.unlinked.length > 0) lines.push(say.unlinked(names(data.unlinked)));
  if (data.kept.length > 0) lines.push(say.kept(names(data.kept)));
  if (data.joined.length > 0) lines.push(say.still_joined(names(data.joined)));
  if (data.planning) lines.push(say.planning_off);
  if (data.removed.length + data.unlinked.length === 0) return `${lines.length > 0 ? lines.join("\n") : say.already_undone(entry.n)}\n`;
  lines.push(say.untouched);
  return `${lines.join("\n")}\n`;
}
