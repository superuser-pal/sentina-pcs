import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

import type { Dismissal } from "./assistant-dismissals.ts";
import { archivedInBrain, computeFindings, suggestedAreas, type NoAreaEvidence, type Snapshot } from "./assistant-findings.ts";
import { BrainError } from "./errors.ts";
import { assertNoProblems, isRecord, unknownKeys, type InputProblem } from "./input.ts";
import type { LogEntry } from "./log.ts";
import { databaseId, modulesOf } from "./modules.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { areaGroup, ASSISTANT_SOURCE, taskProperty } from "./notion-change.ts";
import { namedTitle } from "./notion-corrections.ts";
import { englishRow, propertyName, propertyValue, rowInEnglish, spaceLanguage, taskOption } from "./space-names.ts";
import { contextFor, requireSuppressions } from "./suppressions.ts";
import { normalize } from "./sync-snapshot.ts";
import { planTaskArea, type PlannedCreate, type TaskArea, type TaskAreaUnset } from "./task-areas.ts";
import { formatDate, formatTimestamp, normalizeTimestamp } from "./time.ts";
import { readTakenIn } from "./taken-in.ts";
import { taskState, type TaskRow } from "./tracked-tasks.ts";
import type { Workspace } from "./workspace.ts";
import { staysEnglish } from "../text/language.ts";
import { placesTexts } from "../text/places.ts";
import { NOTION_TEXT, spellings } from "../text/words.ts";

export const PLACES_PATH = "_assistant/places.json";
export const PLACES_CAP = 10;

const DATABASES = ["tasks", "projects", "goals"] as const;
type Database = (typeof DATABASES)[number];
const KINDS = ["project", "goal", "meeting", "document", "source", "task"] as const;
export type PlaceKind = (typeof KINDS)[number];
const NOTE_KINDS: ReadonlySet<PlaceKind> = new Set(["meeting", "document", "source"]);
const CLOSED: Readonly<Record<"projects" | "goals", readonly string[]>> = { projects: ["Done", "Cancelled"], goals: ["Achieved", "Dropped"] };
const EXAMPLES = spellings(NOTION_TEXT.example);
const KEY = /^no_area:(?:notion:[0-9a-f-]{32,36}|(?:mtg|ref|con|src)-[0-9a-z]{8})$/;
const REPLY = /^places\.(tasks|projects|goals)\.([1-9]\d*)\.json$/;
const PAGE_READ = /^places\.page\.([0-9a-fA-F-]{32,36})\.json$/;
const ROW_OF: Readonly<Record<string, string>> = { meeting: "meetings", reference: "documents", source: "inbox" };

export interface Left { key: string; at: string }
export interface PlacesInput { path: string; value: unknown }
export interface AskItem { n: number; key: string; keys: string[]; kind: PlaceKind; title: string; suggested: string[]; tasks: number; on_row: OnRow[]; row_had: RowRead[] }
export interface OnRow { title: string | null; archived: boolean; where: "notion" | "brain" }
export interface RowRead { id: string; area: string[] }
type Origin = "project" | "source" | "notion";
export interface Named { key: string; keys: string[]; kind: PlaceKind; title: string }
export interface SureNote { id: string; kind: PlaceKind; title: string; area: string; area_title: string; from: Origin }
export type SureTask = TaskArea & { area_title: string };
export interface PlacesPlan {
  as_of: string; read: Database[]; not_read: Database[]; areas: Array<{ id: string; title: string }>;
  sure: { notes: SureNote[]; tasks: SureTask[] }; ask: AskItem[]; left: Array<Named & { tasks: number }>;
  waiting: Array<Named & { tasks: number;  reason: "proposal" | "write" | "skipped" }>; later: Array<Named & { reason: "project" | "area" | "notion" | "unread" }>;
}

const compactId = (id: string): string => id.replaceAll("-", "").toLowerCase();
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const list = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
const isArchived = (note: Note): boolean => archivedInBrain(note, undefined);
const notionKey = (page: string): string => `no_area:notion:${page}`;

function unreadable(problem: string): never {
  throw new BrainError("PLACES_UNREADABLE", placesTexts().unreadable(PLACES_PATH, problem));
}

export function readLeft(root: string): Left[] {
  const path = join(root, PLACES_PATH);
  if (!existsSync(path)) return [];
  let value: unknown;
  try { value = JSON.parse(readFileSync(path, "utf8")); } catch { unreadable(staysEnglish("isn't readable JSON")); }
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.left) || Object.keys(value).some((key) => key !== "version" && key !== "left")) unreadable(staysEnglish("isn't { version: 1, left: [...] }"));
  const seen = new Set<string>();
  return (value.left as unknown[]).map((entry, index) => {
    if (!isRecord(entry) || typeof entry.key !== "string" || !KEY.test(entry.key) || normalizeTimestamp(entry.at) === undefined || Object.keys(entry).length !== 2) unreadable(staysEnglish(`left[${index}] isn't { key, at }`));
    if (seen.has(entry.key)) unreadable(staysEnglish(`repeats ${entry.key}`));
    seen.add(entry.key);
    return { key: entry.key, at: normalizeTimestamp(entry.at)! };
  });
}

export function serializeLeft(left: readonly Left[]): string {
  return `${JSON.stringify({ version: 1, left: [...left].sort((a, b) => compareCodePoints(a.key, b.key)).map(({ key, at }) => ({ key, at })) }, null, 2)}\n`;
}

function tasksSettings(config: Record<string, unknown>): Record<string, unknown> {
  const notion = isRecord(config.notion) ? config.notion : {};
  return isRecord(notion.tasks) ? notion.tasks : {};
}

function databaseOf(workspace: Workspace, database: Database): string {
  const { config } = workspace;
  const modules = modulesOf(config);
  if (database === "tasks") return modules.tasks && taskProperty(workspace, "area") !== "" && taskProperty(workspace, "status") !== "" ? text(tasksSettings(config).database) : "";
  return database === "goals" && !modules.planning ? "" : databaseId(config, database);
}

export function placeQueries(workspace: Workspace): Array<{ database: Database; query: Record<string, unknown> }> {
  const { config } = workspace;
  const space = spaceLanguage(config);
  return DATABASES.filter((database) => databaseOf(workspace, database) !== "").map((database) => {
    if (database === "tasks") {
      const settings = tasksSettings(config);
      const type = settings.status_type === "status" ? "status" : "select";
      const closed = [taskOption(space, "Status", "Done"), text(settings.wont_do_status).trim() === "" ? taskOption(space, "Status", "Won't Do") : text(settings.wont_do_status)];
      return { database, query: { filter: { and: [{ property: taskProperty(workspace, "area"), relation: { is_empty: true } }, ...closed.map((value) => ({ property: taskProperty(workspace, "status"), [type]: { does_not_equal: value } }))] }, page_size: 100 } };
    }
    const name = (property: string): string => propertyName(space, database, property);
    return { database, query: { filter: { and: [
      { property: name("Area"), relation: { is_empty: true } }, { property: name("Archived"), checkbox: { equals: false } },
      ...CLOSED[database].map((value) => ({ property: name("Status"), select: { does_not_equal: propertyValue(space, database, "Status", value) } })),
    ] }, page_size: 100 } };
  });
}

const rowPage = (workspace: Workspace, note: Note): string => (databaseId(workspace.config, ROW_OF[note.type]!) === "" ? "" : text(note.attributes.notion));

export function placePages(workspace: Workspace, now: Date): string[] {
  return [...new Set(findingsWithNoArea(workspace, now).map((finding) => rowPage(workspace, workspace.get(String(finding.subject.id))!)).filter((page) => page !== ""))].sort(compareCodePoints);
}

function readPages(inputs: readonly PlacesInput[]): { pages: Map<string, Record<string, unknown> | null>; rest: PlacesInput[] } {
  const problems: InputProblem[] = [];
  const pages = new Map<string, Record<string, unknown> | null>();
  const rest: PlacesInput[] = [];
  for (const input of inputs) {
    const id = PAGE_READ.exec(basename(input.path))?.[1];
    if (id === undefined) { rest.push(input); continue; }
    const { value } = input;
    if (isRecord(value) && value.gone === true) pages.set(compactId(id), null);
    else if (isRecord(value) && typeof value.id === "string" && compactId(value.id) === compactId(id) && isRecord(value.properties)) {
      const read: Record<string, unknown> = {};
      for (const [name, property] of Object.entries(value.properties)) if (isRecord(property)) read[name] = normalize(property, () => undefined);
      pages.set(compactId(id), value.in_trash === true ? null : read);
    } else problems.push({ pointer: `${input.path}#`, message: "must hold that page, or { \"gone\": true }" });
  }
  assertNoProblems(problems);
  return { pages, rest };
}

interface Row { page: string; edited: string; properties: Record<string, unknown> }

function readRows(workspace: Workspace, inputs: readonly PlacesInput[]): Map<Database, Row[]> {
  const problems: InputProblem[] = [];
  const pages = new Map<Database, Array<{ page: number; more: boolean; rows: Row[] }>>();
  const space = spaceLanguage(workspace.config);
  for (const input of inputs) {
    const at = `${input.path}#`;
    const named = REPLY.exec(basename(input.path));
    if (named === null) { problems.push({ pointer: at, message: "must be named places.<tasks|projects|goals>.<n>.json" }); continue; }
    const database = named[1] as Database;
    const own = databaseOf(workspace, database);
    const { value } = input;
    if (own === "") { problems.push({ pointer: at, message: `the ${database} database isn't one of the queries` }); continue; }
    if (!isRecord(value) || value.object !== "list" || !Array.isArray(value.results)) { problems.push({ pointer: at, message: "must hold a query reply" }); continue; }
    const rows: Row[] = [];
    value.results.forEach((page, index) => {
      const pointer = `${at}/results/${index}`;
      if (!isRecord(page) || typeof page.id !== "string" || !isRecord(page.properties)) { problems.push({ pointer, message: "must be a page object" }); return; }
      const parent = isRecord(page.parent) ? page.parent.database_id : undefined;
      if (typeof parent !== "string" || compactId(parent) !== compactId(own)) { problems.push({ pointer: `${pointer}/parent`, message: `is not a page of the ${database} database` }); return; }
      if (page.in_trash === true || page.archived === true) return;
      const read: Record<string, unknown> = {};
      for (const [name, property] of Object.entries(page.properties)) if (isRecord(property)) { const plain = normalize(property, () => undefined); if (plain !== undefined) read[name] = plain; }
      rows.push({ page: page.id, edited: normalizeTimestamp(page.last_edited_time) ?? "", properties: database === "tasks" ? rowInEnglish(workspace.config, "tasks", read) : englishRow(space, database, read).row });
    });
    pages.set(database, [...(pages.get(database) ?? []), { page: Number(named[2]), more: value.has_more === true, rows }]);
  }
  const out = new Map<Database, Row[]>();
  for (const [database, read] of pages) {
    read.sort((a, b) => a.page - b.page);
    if (!read.every((entry, index) => entry.page === index + 1 && entry.more === (index < read.length - 1))) problems.push({ pointer: "", message: `INCOMPLETE_READ: save every page of the ${database} query, from places.${database}.1.json to the one whose has_more is false` });
    out.set(database, [...new Map(read.flatMap((entry) => entry.rows).map((row) => [compactId(row.page), row])).values()]);
  }
  assertNoProblems(problems);
  return out;
}

export interface PulledPlan { create: PlannedCreate[]; edited: ReadonlySet<string>; listed: string[] }

export function pulledPlan(value: unknown): PulledPlan {
  const plan = isRecord(value) && isRecord(value.data) ? value.data : value;
  if (!isRecord(plan) || !Array.isArray(plan.create) || !plan.create.every((item) => isRecord(item) && typeof item.type === "string" && isRecord(item.frontmatter))) throw new BrainError("INPUT_INVALID", "--plan must be the reply of brain sync plan", [{ pointer: "/create", message: "is not a sync plan's list" }]);
  const corrections = Array.isArray(plan.corrections) ? plan.corrections.filter(isRecord) : [];
  const listed = Array.isArray(plan.first_list) ? plan.first_list.filter(isRecord).map((row) => text(row.page_id)) : [];
  return { listed, create: plan.create as unknown as PlannedCreate[], edited: new Set(corrections.filter((item) => item.field === "area").map((item) => String(item.target))) };
}

export interface PlaceContext { dismissals: readonly Dismissal[]; left: readonly Left[]; now: Date; pulled: PulledPlan | null; only: ReadonlySet<string> | null }

interface Draft { key: string; keys: string[]; kind: PlaceKind; title: string; suggested: string[]; tasks: number; on_row: OnRow[]; row_had: RowRead[] }

function areaTitles(workspace: Workspace, shown: Parameters<typeof namedTitle>[1]): Map<string, string> {
  const same = (title: string): string => title.normalize("NFC").trim().toLowerCase();
  const areas = workspace.notes.filter((note) => note.type === "area" && !isArchived(note));
  const domainOf = (area: Note): string => { const domain = workspace.get(text(area.attributes.domain)); return domain === undefined ? "" : namedTitle(domain, shown); };
  const out = new Map(areas.map((area) => [area.id, namedTitle(area, shown)]));
  const shared = (): Note[] => areas.filter((area) => areas.some((other) => other.id !== area.id && same(out.get(other.id)!) === same(out.get(area.id)!)));
  for (const area of shared()) if (domainOf(area) !== "") out.set(area.id, `${namedTitle(area, shown)} (${domainOf(area)})`);
  for (const area of shared()) out.set(area.id, `${namedTitle(area, shown)} (${[domainOf(area), area.id].filter((part) => part !== "").join(", ")})`);
  return out;
}

export function planPlaces(workspace: Workspace, inputs: readonly PlacesInput[], context: PlaceContext): PlacesPlan {
  const { notes, config } = workspace;
  const { now, pulled } = context;
  const { pages, rest } = readPages(inputs);
  const rows = readRows(workspace, rest);
  const configured = context.only === null ? DATABASES.filter((database) => databaseOf(workspace, database) !== "") : [];
  const shown = contextFor(notes, requireSuppressions(workspace.root));
  const liveArea = (id: unknown): Note | undefined => { const note = typeof id === "string" ? workspace.get(id) : undefined; return note?.type === "area" && !isArchived(note) ? note : undefined; };
  const labels = areaTitles(workspace, shown);
  const titleOf = (id: string): string => labels.get(id) ?? namedTitle(workspace.get(id)!, shown);
  const areaTitle = (id: string): string => (workspace.get(id) !== undefined ? titleOf(id) : text(pulled?.create.find((item) => item.id === id)?.title) || id);
  const byTitle = (a: { title: string; key: string }, b: { title: string; key: string }): number => compareCodePoints(a.title.normalize("NFC").toLowerCase(), b.title.normalize("NFC").toLowerCase()) || compareCodePoints(a.key, b.key);
  const areas = notes.filter((note) => note.type === "area" && !isArchived(note)).map((note) => ({ id: note.id, title: titleOf(note.id), key: note.id })).sort(byTitle).map(({ id, title }) => ({ id, title }));
  const suggest = (ids: readonly string[], onNotion: boolean): string[] => {
    const live = [...new Set(ids)].filter((id) => { const area = liveArea(id); return area !== undefined && (!onNotion || typeof area.attributes.notion === "string"); });
    return live.length > 2 ? [] : live.sort((a, b) => byTitle({ title: titleOf(a), key: a }, { title: titleOf(b), key: b }));
  };

  const plan: PlacesPlan = { as_of: formatTimestamp(now), read: configured.filter((database) => rows.has(database)), not_read: configured.filter((database) => !rows.has(database)), areas, sure: { notes: [], tasks: [] }, ask: [], left: [], waiting: [], later: [] };
  const leftKeys = new Set(context.left.map((entry) => entry.key));
  const waits = waitingKeys(workspace, context.dismissals, now);
  for (const id of pulled?.edited ?? []) waits.set(`no_area:${id}`, "proposal");
  const drafts: Draft[] = [];
  const settled = (draft: Draft): { tasks: number } | null => {
    const named = { key: draft.key, keys: draft.keys, kind: draft.kind, title: draft.title, tasks: draft.tasks };
    if (draft.keys.some((key) => leftKeys.has(key))) { plan.left.push(named); return named; }
    const reason = draft.keys.map((key) => waits.get(key)).find((found) => found !== undefined);
    if (reason === undefined) return null;
    const waiting = { ...named, reason };
    plan.waiting.push(waiting);
    return waiting;
  };

  const space = spaceLanguage(config);
  const onRow = (member: Note): { read: boolean; there: boolean; areas: string[] } => {
    const page = rowPage(workspace, member);
    if (page === "" || context.only !== null) return { read: true, there: false, areas: [] };
    const read = pages.get(compactId(page));
    return { read: read !== undefined, there: read !== undefined && read !== null, areas: read === undefined || read === null ? [] : list(englishRow(space, ROW_OF[member.type]!, read).row.Area) };
  };
  for (const draft of notesWithNoArea(workspace, now, context.only, shown)) {
    const members = draft.keys.map((key) => workspace.get(key.slice("no_area:".length))!);
    const held = members.map((member) => ({ member, ...onRow(member) }));
    const read = held.every((row) => row.read);
    const own = held.filter(({ member }) => member.type !== "reference").flatMap((row) => row.areas);
    const pagesSet = [...new Set(held.flatMap((row) => row.areas.map(compactId)))];
    const onRows = pagesSet.map((page) => notes.find((note) => note.type === "area" && typeof note.attributes.notion === "string" && compactId(note.attributes.notion) === page));
    const beside = [...new Set(areaGroup(workspace, members[0]!).map((note) => text(note.attributes.area)).filter((id) => id !== ""))];
    const chosen = read && own.length > 0 && pagesSet.length === 1 && beside.every((id) => id === onRows[0]?.id) ? liveArea(onRows[0]?.id) : undefined;
    if (chosen !== undefined) { plan.sure.notes.push({ id: draft.key.slice("no_area:".length), kind: draft.kind, title: draft.title, area: chosen.id, area_title: titleOf(chosen.id), from: "notion" }); continue; }
    if (settled(draft) !== null) continue;
    const named: Named = { key: draft.key, keys: draft.keys, kind: draft.kind, title: draft.title };
    if (!read) { plan.later.push({ ...named, reason: "unread" }); continue; }
    const { sure, from, candidates } = placeOfNote(workspace, draft, liveArea);
    const had = draft.kind === "meeting" ? [] : held.filter((row) => row.there).map((row): RowRead => ({ id: row.member.id, area: row.areas }));
    if (pagesSet.length > 0) {
      const asked = beside.length === 0 && pagesSet.length === 1 && (pulled === null ? onRows[0] === undefined : pulled.create.some((item) => item.type === "area" && typeof item.frontmatter.notion === "string" && compactId(item.frontmatter.notion) === pagesSet[0]));
      if (asked) { plan.later.push({ ...named, reason: "notion" }); continue; }
      const has = [...new Set([...onRows, ...beside.map((id) => workspace.get(id))])];
      const usable = suggest(has.flatMap((area) => (area === undefined ? [] : [area.id])), false);
      const of = has.map((area): OnRow => (area === undefined ? { title: null, archived: false, where: "notion" } : { title: titleOf(area.id), archived: isArchived(area), where: onRows.includes(area) ? "notion" : "brain" })).sort((a, b) => compareCodePoints(a.title ?? "", b.title ?? ""));
      drafts.push({ ...draft, suggested: usable.length > 0 ? usable : suggest(candidates, false), on_row: of, row_had: had });
      continue;
    }
    if (sure !== null) plan.sure.notes.push({ id: draft.key.slice("no_area:".length), kind: draft.kind, title: draft.title, area: sure, area_title: titleOf(sure), from });
    else drafts.push({ ...draft, suggested: candidates.length > 0 ? suggest(candidates, false) : draft.suggested, row_had: had });
  }

  const onPage = (type: string, page: string): Note | undefined => notes.find((note) => note.type === type && typeof note.attributes.notion === "string" && compactId(note.attributes.notion) === compactId(page));
  const carried = new Map<string, { tasks: number }>();
  const inTheList = new Set([...(readTakenIn(workspace.root)?.waiting ?? []), ...(pulled?.listed ?? [])].map(compactId));
  for (const [database, kind] of [["projects", "project"], ["goals", "goal"]] as const) {
    for (const row of rows.get(database) ?? []) {
      const { properties } = row;
      const title = text(properties.Name);
      if (inTheList.has(compactId(row.page)) && onPage(kind, row.page) === undefined) { if (kind === "project") carried.set(compactId(row.page), { tasks: 0 }); continue; }
      if (list(properties.Area).length > 0 || properties.Archived === true || CLOSED[database].includes(text(properties.Status)) || isExample(title)) continue;
      const own = onPage(kind, row.page);
      const goal = list(properties.Goal).map((page) => onPage("goal", page)).find((note) => note !== undefined);
      const draft: Draft = { key: notionKey(row.page), keys: [notionKey(row.page)], kind, title: title.trim() === "" ? placesTexts().untitled : title, suggested: suggest([text(own?.attributes.area) || text(goal?.attributes.area)], true), tasks: 0, on_row: [], row_had: [] };
      const elsewhere = settled(draft);
      if (kind === "project") carried.set(compactId(row.page), elsewhere ?? draft);
      if (elsewhere === null) drafts.push(draft);
    }
  }

  for (const row of rows.get("tasks") ?? []) {
    const task: TaskRow = { database: "tasks", page_id: row.page, last_edited: row.edited, properties: row.properties };
    const title = text(row.properties[taskProperty(workspace, "title")]);
    if (list(row.properties[taskProperty(workspace, "area")]).length > 0 || taskState(task, config) !== null || isExample(title)) continue;
    const out: { task_areas: TaskArea[]; task_areas_unset: TaskAreaUnset[] } = { task_areas: [], task_areas_unset: [] };
    planTaskArea(workspace, task, pulled?.create ?? [], out);
    if (out.task_areas.length > 0) { plan.sure.tasks.push(...out.task_areas.map((item) => ({ ...item, area_title: areaTitle(item.area) }))); continue; }
    const projects = list(row.properties[taskProperty(workspace, "project")]);
    const parent = projects.map((page) => carried.get(compactId(page))).find((found) => found !== undefined);
    if (parent !== undefined) { parent.tasks += 1; continue; }
    const areaIds = projects.map((page) => text(onPage("project", page)?.attributes.area)).filter((id) => id !== "");
    const draft: Draft = { key: notionKey(row.page), keys: [notionKey(row.page)], kind: "task", title: title.trim() === "" ? placesTexts().untitled : title, suggested: suggest(areaIds, true), tasks: 0, on_row: [], row_had: [] };
    if (settled(draft) !== null) continue;
    const named: Named = { key: draft.key, keys: draft.keys, kind: draft.kind, title: draft.title };
    if (out.task_areas_unset[0]?.reason === "NOT_IN_BRAIN" && projects.length > 0) {
      const known = areaIds.length === projects.length;
      if (known && liveArea(areaIds[0]) !== undefined) { plan.later.push({ ...named, reason: "area" }); continue; }
      if (!known && pulled === null) { plan.later.push({ ...named, reason: "project" }); continue; }
    }
    drafts.push(draft);
  }

  plan.ask = drafts.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || byTitle(a, b)).map((draft, index) => ({ n: index + 1, ...draft }));
  plan.sure.notes.sort((a, b) => byTitle({ title: a.title, key: a.id }, { title: b.title, key: b.id }));
  plan.sure.tasks.sort((a, b) => byTitle({ title: a.title, key: a.page_id }, { title: b.title, key: b.page_id }));
  for (const named of [plan.left, plan.waiting, plan.later]) named.sort(byTitle);
  return plan;
}

const isExample = (title: string): boolean => EXAMPLES.some((mark) => title.startsWith(mark));

function findingsWithNoArea(workspace: Workspace, now: Date) {
  const notes = workspace.notes.filter((note) => note.type !== "proposal");
  const snapshot: Snapshot = { as_of: formatTimestamp(now), notion: "unreachable", repos: [] };
  return computeFindings({ snapshot, notes, config: workspace.config, dismissals: [], scope: null, signal: "no_area", exclude: new Set(), limit: Number.MAX_SAFE_INTEGER, numberFrom: 1 }).findings;
}

function notesWithNoArea(workspace: Workspace, now: Date, only: ReadonlySet<string> | null, shown: Parameters<typeof namedTitle>[1]): Draft[] {
  const found = new Map(findingsWithNoArea(workspace, now).map((finding) => [String(finding.subject.id), finding]));
  const taken = new Set<string>();
  const drafts: Draft[] = [];
  for (const [id, finding] of found) {
    if (taken.has(id)) continue;
    const members = areaGroup(workspace, workspace.get(id)!).map((note) => note.id).filter((member) => found.has(member));
    for (const member of members) taken.add(member);
    if (only !== null && !members.some((member) => only.has(member))) continue;
    const lead = workspace.get(members.find((member) => workspace.get(member)!.type === "source") ?? id)!;
    drafts.push({
      key: `no_area:${lead.id}`, keys: members.map((member) => `no_area:${member}`).sort(compareCodePoints), kind: String(found.get(lead.id)!.subject.kind) as PlaceKind,
      title: namedTitle(lead, shown), suggested: suggestedAreas(finding.evidence as unknown as NoAreaEvidence), tasks: 0, on_row: [], row_had: [],
    });
  }
  return drafts;
}

function placeOfNote(workspace: Workspace, draft: Draft, liveArea: (id: unknown) => Note | undefined): { sure: string | null; from: Origin; candidates: string[] } {
  const group = areaGroup(workspace, workspace.get(draft.key.slice("no_area:".length))!);
  const held = group.map((note) => text(note.attributes.area)).filter((id) => id !== "");
  const projects = [...new Set(group.flatMap((note) => list(note.attributes.projects)))].map((id) => workspace.get(id));
  const ofProjects = projects.map((note) => text(note?.attributes.area));
  const from = held.length > 0 ? "source" : "project";
  const emptied = workspace.notes.filter((note) => note.type === "proposal" && note.attributes.kind === "notion_correction" && note.attributes.field === "area" && note.attributes.status === "applied"
    && (note.attributes.after === null || note.attributes.after === undefined) && group.some((member) => member.id === note.attributes.target)).map((note) => text(note.attributes.before)).filter((id) => id !== "");
  const distinct = [...new Set([...held, ...ofProjects])];
  const candidates = [...new Set([...emptied.slice(-1), ...distinct])].filter((id) => id !== "");
  const area = distinct.length === 1 ? liveArea(distinct[0]) : undefined;
  return { sure: emptied.length === 0 && area !== undefined ? area.id : null, from, candidates };
}

function waitingKeys(workspace: Workspace, dismissals: readonly Dismissal[], now: Date): Map<string, "proposal" | "write" | "skipped"> {
  const out = new Map<string, "proposal" | "write" | "skipped">();
  const days = 30 * 86_400_000;
  for (const entry of dismissals) if (Date.parse(entry.until) > now.getTime()) out.set(entry.key, "skipped");
  for (const { type, attributes } of workspace.notes) {
    if (type !== "proposal") continue;
    const status = String(attributes.status);
    const key = typeof attributes.finding === "string" && attributes.finding.startsWith("no_area:") ? attributes.finding
      : attributes.kind === "notion_change" && attributes.property === "area" ? notionKey(String(attributes.page))
        : status === "pending" && attributes.field === "area" ? `no_area:${String(attributes.target)}` : null;
    if (key === null) continue;
    const decision = isRecord(attributes.decision) ? attributes.decision : {};
    if (status === "pending") out.set(key, "proposal");
    else if (attributes.kind === "notion_change" && (status === "approved" || status === "edited")) out.set(key, "write");
    else if (decision.action === "reject" && now.getTime() - Date.parse(text(decision.decided_at)) < days && !out.has(key)) out.set(key, "skipped");
  }
  return out;
}

export function fillPlaces(workspace: Workspace, plan: PlacesPlan, now: Date): { placed: SureNote[]; log: LogEntry[] } {
  const log: LogEntry[] = [];
  for (const item of plan.sure.notes) {
    for (const member of areaGroup(workspace, workspace.get(item.id)!)) {
      if (text(member.attributes.area) !== "") continue;
      const document = workspace.edit(member);
      document.attributes.area = item.area;
      document.attributes.updated = formatDate(now);
      workspace.save(member.path, document);
    }
    log.push({ op: "place", id: item.id, title: item.title, pairs: [["area", item.area]] });
  }
  return { placed: plan.sure.notes, log };
}

export function parsePlacesPlan(value: unknown): PlacesPlan {
  const plan = isRecord(value) && isRecord(value.data) ? value.data : value;
  const lists = isRecord(plan) && ["ask", "left", "waiting", "later", "areas", "not_read"].every((key) => Array.isArray(plan[key])) && isRecord(plan.sure) && Array.isArray(plan.sure.notes) && Array.isArray(plan.sure.tasks);
  const items = lists && [...(plan as unknown as PlacesPlan).ask, ...(plan as unknown as PlacesPlan).left].every((item) => isRecord(item) && typeof item.key === "string" && Array.isArray(item.keys) && item.keys.every((key) => typeof key === "string" && KEY.test(key)) && typeof item.title === "string" && KINDS.includes(item.kind as PlaceKind));
  if (!items) throw new BrainError("INPUT_INVALID", "--plan must be the reply of brain sync places --input …", [{ pointer: "", message: "is not a plan of sync places" }]);
  return plan as unknown as PlacesPlan;
}

function parseSuggestions(plan: PlacesPlan, input: unknown): Map<string, string | null> {
  const problems: InputProblem[] = [];
  const out = new Map<string, string | null>();
  const open = new Set(plan.ask.filter((item) => item.suggested.length === 0).map((item) => item.key));
  const given = input === undefined ? [] : isRecord(input) && Array.isArray(input.suggestions) ? input.suggestions as unknown[] : null;
  if (given === null) assertNoProblems([{ pointer: "/suggestions", message: "must be a list of { key, area }" }]);
  given!.forEach((entry, index) => {
    const pointer = `/suggestions/${index}`;
    if (!isRecord(entry) || typeof entry.key !== "string" || !Object.hasOwn(entry, "area")) { problems.push({ pointer, message: "must be { key, area }, the area null when there is none to suggest" }); return; }
    problems.push(...unknownKeys(entry, ["key", "area"], pointer));
    if (!open.has(entry.key)) problems.push({ pointer: `${pointer}/key`, message: "is not an item of the plan that needs a suggestion" });
    if (out.has(entry.key)) problems.push({ pointer: `${pointer}/key`, message: "is given twice" });
    if (entry.area !== null && !plan.areas.some((area) => area.id === entry.area)) problems.push({ pointer: `${pointer}/area`, message: "is not one of the plan's areas" });
    out.set(entry.key, entry.area as string | null);
  });
  for (const key of open) if (!out.has(key)) problems.push({ pointer: "/suggestions", message: `${key} needs an area, or null when there is none to suggest` });
  assertNoProblems(problems);
  return out;
}

export interface Option { letter: string; answer: "area" | "another" | "leave"; area?: string }
export interface PlacesQuestion { text: string; shown: Array<{ n: number; key: string; options: Option[] }>; total: number; more: number }

export function placesQuestion(plan: PlacesPlan, input: unknown, options: { from: number; all: boolean }): PlacesQuestion {
  const say = placesTexts();
  const given = parseSuggestions(plan, input);
  const title = (id: string): string => plan.areas.find((area) => area.id === id)?.title ?? id;
  const shown = plan.ask.slice(options.from - 1, options.from - 1 + PLACES_CAP);
  const more = Math.max(0, plan.ask.length - (options.from - 1) - shown.length);
  const offered = shown.map((item) => {
    const extra = given.get(item.key);
    const areas = item.suggested.length > 0 ? item.suggested : typeof extra === "string" ? [extra] : [];
    const answers: Array<Omit<Option, "letter">> = [...areas.map((area) => ({ answer: "area" as const, area })), { answer: "another" }, { answer: "leave" }];
    return { item, areas, options: answers.map((answer, index) => ({ letter: String.fromCharCode(97 + index), ...answer })) };
  });
  const worded = (option: Option, alone: boolean): string => `(${option.letter}) ${option.answer === "area" ? (alone ? say.yes : title(option.area!)) : option.answer === "another" ? say.another : say.leave}`;
  const named = (areas: readonly OnRow[]): string[] => areas.map(({ title: name, archived }) => (name === null ? say.unknown_area : archived ? say.archived(name) : name));
  const aboutItem = (item: AskItem): string => { const kind = say.with_tasks(say.kind[item.kind], item.tasks); return item.on_row.length === 0 ? kind : say.with_row(kind, named(item.on_row.filter((area) => area.where !== "brain")), named(item.on_row.filter((area) => area.where === "brain")), item.kind !== "meeting"); };
  const lines: string[] = [];
  if (plan.ask.length === 1 && offered.length === 1) {
    const { item, areas, options: letters } = offered[0]!;
    const about = item.tasks === 0 && item.on_row.length === 0 ? "" : ` (${aboutItem(item)})`;
    lines.push(`${say.heading(1)}: ${say.quoted(item.title)}${about}. ${areas.length === 0 ? say.which : say.offer(areas.map(title))} ${letters.map((option) => worded(option, areas.length === 1)).join(" ")}.`);
  } else if (offered.length > 0) {
    lines.push(`${say.heading(plan.ask.length)}:`);
    for (const { item, options: letters } of offered) lines.push(`  ${item.n}. ${say.quoted(item.title)} (${aboutItem(item)}): ${letters.map((option) => worded(option, false)).join(" ")}`);
    if (more > 0) lines.push(say.more(more));
    lines.push(offered.some(({ areas }) => areas.length > 0) ? say.how : say.how_without_all);
  }
  if (options.all) {
    const others: string[] = [];
    const sure = [...plan.sure.notes, ...plan.sure.tasks].map((item) => say.placed_in(item.title, item.area_title));
    if (sure.length > 0) others.push(say.sure(sure));
    if (plan.waiting.length > 0) others.push(say.waiting(plan.waiting.map((item) => say.because(item.title, item.tasks === 0 ? say.reason[item.reason] : `${say.tasks_too(item.tasks)}; ${say.reason[item.reason]}`))));
    if (plan.later.length > 0) others.push(say.later(plan.later.map((item) => say.because(item.title, say.reason[item.reason]))));
    if (plan.left.length > 0) others.push(say.left(plan.left.map((item) => (item.tasks === 0 ? say.quoted(item.title) : say.because(item.title, say.tasks_too(item.tasks))))));
    if (lines.length === 0 && others.length === 0) lines.push(plan.not_read.length > 0 ? say.nothing_read : say.nothing);
    lines.push(...others);
  }
  if (plan.not_read.length > 0 && (options.all || lines.length > 0)) lines.push(say.not_read(plan.not_read.map((database) => say.database[database])));
  return { text: lines.length === 0 ? "" : `${lines.join("\n")}\n`, shown: offered.map(({ item, options: letters }) => ({ n: item.n, key: item.key, options: letters })), total: plan.ask.length, more };
}

export function holdRows(workspace: Workspace, plan: PlacesPlan): string[] {
  const applied = new Set(workspace.notes.filter(({ type, attributes }) => type === "proposal" && attributes.kind === "set_field" && attributes.field === "area" && attributes.status === "applied").map((note) => note.attributes.finding));
  const held: string[] = [];
  for (const item of plan.ask) {
    if (!applied.has(item.key)) continue;
    for (const { id, area } of item.row_had ?? []) {
      const note = workspace.get(id);
      if (note === undefined || text(note.attributes.area) === "" || Date.parse(text(note.attributes.last_synced)) > Date.parse(plan.as_of)) continue;
      const document = workspace.edit(note);
      const published = isRecord(document.attributes.notion_published) ? document.attributes.notion_published : {};
      if (Array.isArray(published.Area) && list(published.Area).map(compactId).sort().join() === area.map(compactId).sort().join()) continue;
      document.attributes.notion_published = { ...published, Area: area };
      workspace.save(note.path, document);
      held.push(id);
    }
  }
  return held.sort(compareCodePoints);
}

export interface PlaceRow { database: "projects" | "goals"; page_id: string; title: string; property: string; payload: { type: "relation"; value: string[]; mode: "if_empty" } }
export type NotRecorded = "changed" | "waiting" | "area_gone" | "area_unpublished";
export interface RecordedPlaces { store: Left[]; left: number; removed: number; placed_already: string[]; not_recorded: Array<{ key: string; title: string; reason: NotRecorded; why: string }>; proposals: Array<Record<string, unknown>>; rows: PlaceRow[] }

export function recordPlaces(workspace: Workspace, store: readonly Left[], plan: PlacesPlan, input: unknown, now: Date): RecordedPlaces {
  const problems: InputProblem[] = [];
  const known = new Map<string, Named>([...plan.ask, ...plan.left].map((item) => [item.key, item]));
  const answers = isRecord(input) && Array.isArray(input.answers) ? input.answers as unknown[] : null;
  if (answers === null) assertNoProblems([{ pointer: "/answers", message: "must be a list of { key, answer, area? }" }]);
  const seen = new Set<string>();
  const at = formatTimestamp(now);
  const kept = new Map(store.map((entry) => [entry.key, entry]));
  const waits = waitingKeys(workspace, [], now);
  const out: RecordedPlaces = { store: [], left: 0, removed: 0, placed_already: [], not_recorded: [], proposals: [], rows: [] };
  const open = new Map(notesWithNoArea(workspace, now, null, contextFor(workspace.notes, requireSuppressions(workspace.root))).map((draft) => [draft.key, draft]));
  const unchanged = (item: Named): boolean => { const found = open.get(item.key); return found !== undefined && found.title === item.title && found.keys.join() === [...item.keys].sort(compareCodePoints).join(); };
  const refused = (item: Named, reason: NotRecorded, why: string): void => { out.not_recorded.push({ key: item.key, title: item.title, reason, why }); };
  answers!.forEach((entry, index) => {
    const pointer = `/answers/${index}`;
    if (!isRecord(entry) || typeof entry.key !== "string") { problems.push({ pointer, message: "must be { key, answer, area? }" }); return; }
    problems.push(...unknownKeys(entry, ["key", "answer", "area"], pointer));
    const item = known.get(entry.key);
    if (item === undefined) { problems.push({ pointer: `${pointer}/key`, message: "is not something the plan asks about, or that was left" }); return; }
    if (seen.has(entry.key)) { problems.push({ pointer: `${pointer}/key`, message: "is answered twice" }); return; }
    seen.add(entry.key);
    if (entry.answer !== "area" && entry.answer !== "leave") { problems.push({ pointer: `${pointer}/answer`, message: "must be area or leave: an item with no answer is left out" }); return; }
    if ((entry.answer === "area") !== (typeof entry.area === "string")) { problems.push({ pointer: `${pointer}/area`, message: "goes with the answer area, and only with it" }); return; }
    const isNote = NOTE_KINDS.has(item.kind);
    const note = isNote ? workspace.get(item.key.slice("no_area:".length)) : undefined;
    if ((note !== undefined && text(note.attributes.area) !== "") || item.keys.some((key) => waits.get(key) === "write")) { out.placed_already.push(item.key); return; }
    if (isNote && !unchanged(item)) { refused(item, "changed", placesTexts().changed); return; }
    if (item.keys.some((key) => waits.get(key) === "proposal")) { refused(item, "waiting", placesTexts().reason.proposal); return; }
    if (entry.answer === "leave") {
      for (const key of item.keys) if (!kept.has(key)) { kept.set(key, { key, at }); out.left += 1; }
      return;
    }
    const area = workspace.get(entry.area as string);
    const offered = plan.areas.find((found) => found.id === entry.area);
    if (offered !== undefined && (area === undefined || isArchived(area))) { refused(item, "area_gone", placesTexts().area_gone(offered.title)); return; }
    if (area === undefined) throw new BrainError("UNKNOWN_ID", `${pointer}/area: no note with id ${String(entry.area)}`);
    if (area.type !== "area" || isArchived(area)) { problems.push({ pointer: `${pointer}/area`, message: `${area.id} is not an Area in use` }); return; }
    const page = area.attributes.notion;
    if (!isNote && typeof page !== "string") { refused(item, "area_unpublished", placesTexts().no_page(offered?.title ?? String(area.attributes.title ?? area.id))); return; }
    for (const key of item.keys) if (kept.delete(key)) out.removed += 1;
    const common = { why: placesTexts().why, source: `${ASSISTANT_SOURCE}${at.replace(/[-:]/g, "")}`, finding: item.key };
    if (isNote) { out.proposals.push({ kind: "set_field", target: note!.id, field: "area", after: area.id, passages: [`${ASSISTANT_SOURCE}${at.replace(/[-:]/g, "")}`], ...common }); return; }
    const pageId = item.key.slice("no_area:notion:".length);
    if (item.kind === "task") { out.proposals.push({ kind: "notion_change", database: "tasks", page: pageId, page_title: item.title, property: "area", value_before: [], value_after: [page], ...common }); return; }
    const database = item.kind === "project" ? "projects" : "goals";
    out.rows.push({ database, page_id: pageId, title: item.title, property: propertyName(spaceLanguage(workspace.config), database, "Area"), payload: { type: "relation", value: [page as string], mode: "if_empty" } });
  });
  assertNoProblems(problems);
  out.store = [...kept.values()];
  return out;
}
