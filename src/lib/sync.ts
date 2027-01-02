import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import type { DecisionInput } from "./apply.ts";
import type { EditsSwitch } from "./edits-switch.ts";
import { brainFieldValue, emptiedText, heldByCorrections, pendingCorrections, planCorrection, type PlannedCorrection, type Withdrawn } from "./notion-corrections.ts";
import { factLabel, factText, factTexts, KEY_FACTS, readKeyFacts, type KeyFacts } from "./key-facts.ts";
import { parseTaskRow, planTaskRows, taskRowProblems, type PlannedTrackedTask, type TaskRow } from "./tracked-tasks.ts";
import { BrainError } from "./errors.ts";
import { assertNoProblems, isRecord, unknownKeys, type InputProblem } from "./input.ts";
import { mergeBriefFailure, sectionsHeld } from "./brief-failure.ts";
import { generateId, TYPE_PREFIX } from "./ids.ts";
import { checkNoteInput, NO_LIFECYCLE_PROPERTY, type NoteInput } from "./note-new.ts";
import { comparedProperties, keptProperties, pullLabels, snapshotDatabases } from "./notion-manifest.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { splitParts } from "./parts.ts";
import { referencedIds } from "./lint.ts";
import { loadSchemas } from "./schemas.ts";
import { formatTimestamp, normalizeTimestamp } from "./time.ts";
import type { Workspace } from "./workspace.ts";
import { factoriesOf, factoriesOn, factoryArea, factoryById, factoryProjects, orderedFactory, type Factory } from "./factories.ts";
import { databaseId, moduleForDatabase, modulesOf, typeIsOn } from "./modules.ts";
import { areaGroup } from "./notion-change.ts";
import type { Binding, Outcome } from "./sync-pull.ts";
import { expectedDatabases } from "./sync-pull.ts";
import { isKeyContextPage, pageWrittenIn, withRefreshedLine } from "./key-context-page.ts";
import { gitBodyOf, holdEditedPage, parseWording, planWording, textHash, type AcceptedWording, type Wording, type WordingPlan } from "./wording.ts";
import type { Context } from "./eligibility.ts";
import { heldItem, namedNotes, shownProposal, type ShownProposal } from "./proposal-read.ts";
import { freshnessLabel, reportFreshness } from "./report-freshness.ts";
import { restsOnLaterExclusion } from "./later-exclusion.ts";
import { citeLabel, contextFor, nothingRestricted, publishableNote, publishedTitle, requireSuppressions, titleWithheld, viewDependencies, withheldView } from "./suppressions.ts";
import { importedItems } from "./selection.ts";
import { chainOf, FOLLOW_UP } from "./extract.ts";
import { wholeDocumentMarkdown } from "./whole-links.ts";
import { isPdfSource, pdfDocumentMarkdown } from "./pdf-document.ts";
import { areaReadPath, readMarkdown } from "./area-read.ts";
import { FROM_THE_BRAIN_MARKER } from "./from-the-brain.ts";
import { planTaskDocument, type TaskDocumentRequest } from "./task-documents.ts";
import { areaInUse, byPage, newTaskArea, planTaskArea, type NewTaskArea, type PlannedCreate, type TaskArea, type TaskAreaUnset } from "./task-areas.ts";
import { ROW, weekLines, wordsOf } from "./week-lines.ts";
import { ACTION_LINE, changeText, CLEAN_UP_HEADING, notionNames, notionValueWords, writtenIn } from "./weekly-record.ts";
import { readState, type ExpectationSlot, type RowSlot } from "./weekly-state.ts";
import { localNotes, namingLocal, restsOnLocal, type LocalNotes } from "./reach.ts";
import { viewLinks } from "./report-body.ts";
import { followsTask, openQuestion } from "./weekly-additions.ts";
import { ORPHAN_DATABASES, orphanScope, planNoNote, planOrphans, sortOrphans, type OrphanHeld, type OrphanReads, type PlannedOrphan } from "./orphans.ts";
import { inSpaceLanguage, optionShown, propertyName, spaceLanguage, taskOption } from "./space-names.ts";
import { PAGE_READ } from "./page-read.ts";
import { neverCompared, onlyJoined } from "./taken-in.ts";
import { waitingRows } from "./waiting-rows.ts";
import { asInNotion, dayMonthYear } from "../text/dates.ts";
import { spaceTexts } from "../text/space.ts";
import { inLanguage, staysEnglish } from "../text/language.ts";
import { pageTexts, weeklyTexts } from "../text/weekly.ts";
import { NOTION_TEXT, readPattern, said, spellings, WEEKLY } from "../text/words.ts";

export const DATABASES: readonly string[] = snapshotDatabases();
const CREATABLE = new Set(["domains", "areas", "goals", "projects", "people", "orgs"]);
const TYPE_FOR_DATABASE: Record<string, string> = { domains: "domain", areas: "area", goals: "goal", projects: "project", people: "person", orgs: "org", documents: "reference" };
const LINK_NOT_IN_BRAIN = staysEnglish("LINK_NOT_IN_BRAIN");
export const DATABASE_FOR_TYPE: Record<string, string> = { domain: "domains", area: "areas", goal: "goals", project: "projects", person: "people", org: "orgs", reference: "documents", source: "inbox", meeting: "meetings" };
export const PUBLISHED_TYPES = new Set(["domain", "area", "goal", "project", "person", "org", "reference", "source", "meeting"]);
const RETIRED_DATABASES = new Set(["review", "decisions", "questions"]);
const NO_DATABASE_TYPES = new Set(["decision", "question"]);

export interface ListedPage { database: string; page_id: string }

export interface SyncPlan {
  binding?: Binding;
  as_of: string;
  edits?: EditsSwitch & { first?: true };
  create: Array<NoteInput & { lifecycle?: string }>;
  first_list: ListedPage[];
  updates: Array<Record<string, unknown>>;
  corrections: PlannedCorrection[];
  withdrawn: Withdrawn[];
  tracked_tasks: PlannedTrackedTask[];
  orphans: PlannedOrphan[];
  orphans_held: OrphanHeld[];
  decisions: DecisionInput[];
  document_requests: Array<{ page_id: string; source: string; files: string[]; only_keep: string | null; existing?: string[] }>;
  task_documents: TaskDocumentRequest[];
  task_areas: TaskArea[];
  task_areas_unset: TaskAreaUnset[];
  refresh_requests: Array<{ page_id: string; report: string; wording_blocked?: true }>;
  report_fixes: Array<{ page_id: string; report: string; text: string }>;
  accepted_wording: AcceptedWording[];
  wording_waiting: WordingPlan["wording_waiting"];
  wording_held: WordingPlan["wording_held"];
  clear_accepted: WordingPlan["clear_accepted"];
  conflicts: Array<Record<string, unknown>>;
  ignored: Array<Record<string, unknown>>;
}

function property(value: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(value, key) ? value[key] : undefined;
}

function noteByNotion(workspace: Workspace, pageId: string): Note | undefined {
  return workspace.notes.find((note) => note.attributes.notion === pageId);
}

type HeldPages = ReadonlySet<string>;
const heldPages = new WeakMap<Workspace, HeldPages>();

const linksToHeld = (value: unknown, held: HeldPages | undefined): boolean => held !== undefined && Array.isArray(value) && value.some((page) => held.has(page));
const RELATIONS_OF_A_NOTE: ReadonlySet<string> = new Set(["Domain", "Area", "Goal", "Client", "Org", "People"]);

export const isHeldLink = (published: Record<string, unknown> | undefined, name: string): boolean => published !== undefined && RELATIONS_OF_A_NOTE.has(name) && published[name] === null;

function relationIds(workspace: Workspace, value: unknown, conflicts: Array<Record<string, unknown>>, row: SnapshotRow, name: string): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const resolved: string[] = [];
  for (const page of value) {
    if (typeof page !== "string") continue;
    const note = noteByNotion(workspace, page);
    if (note === undefined) {
      conflicts.push(conflict(row, "UNRESOLVED_RELATION", staysEnglish(`Cannot resolve ${name} relation ${page}`), name, value));
      return undefined;
    }
    resolved.push(note.id);
  }
  return [...new Set(resolved)].sort(compareCodePoints);
}

function conflict(row: SnapshotRow, code: string, message: string, propertyName?: string, notionValue?: unknown, brainValue?: unknown): Record<string, unknown> {
  return {
    database: row.database, page_id: row.page_id, brain_id: typeof row.properties["Brain ID"] === "string" ? row.properties["Brain ID"] : null,
    code, message, ...(propertyName === undefined ? {} : { property: propertyName }),
    ...(notionValue === undefined ? {} : { notion_value: notionValue }), ...(brainValue === undefined ? {} : { brain_value: brainValue }),
  };
}

export interface SnapshotRow { database: string; page_id: string; last_edited: string; properties: Record<string, unknown>; wording?: Wording }
export interface Snapshot { as_of: string; rows: SnapshotRow[]; tasks: TaskRow[] }

export function parseSnapshot(input: unknown): Snapshot {
  if (!isRecord(input)) assertNoProblems([{ pointer: "", message: "must be an object" }]);
  const record = input as Record<string, unknown>;
  const problems = unknownKeys(record, ["as_of", "rows", "version", "brain", "read_from", "reads", "inputs", "digest"], "");
  if (!isTimestamp(record.as_of)) problems.push({ pointer: "/as_of", message: "must be an ISO 8601 UTC timestamp" });
  if (!Array.isArray(record.rows)) problems.push({ pointer: "/rows", message: "must be a list" });
  (Array.isArray(record.rows) ? record.rows : []).forEach((value, index) => {
    const p = `/rows/${index}`;
    if (!isRecord(value)) return problems.push({ pointer: p, message: "must be an object" });
    if (value.database === "tasks") return problems.push(...taskRowProblems(value, p));
    problems.push(...unknownKeys(value, ["database", "page_id", "last_edited", "properties", "wording"], p));
    if (value.wording !== undefined) value.wording = parseWording(value.wording, `${p}/wording`, problems);
    if (value.database === "references") value.database = "documents";
    if (!DATABASES.includes(String(value.database))) problems.push({ pointer: `${p}/database`, message: "is not a sync database" });
    if (typeof value.page_id !== "string" || value.page_id === "") problems.push({ pointer: `${p}/page_id`, message: "must be a non-empty string" });
    if (!isTimestamp(value.last_edited)) problems.push({ pointer: `${p}/last_edited`, message: "must be an ISO 8601 UTC timestamp" });
    if (!isRecord(value.properties)) problems.push({ pointer: `${p}/properties`, message: "must be an object" });
  });
  assertNoProblems(problems);
  const rows = record.rows as Array<Record<string, unknown>>;
  return {
    as_of: normalizeTimestamp(record.as_of)!,
    rows: rows.filter((row) => row.database !== "tasks").map((row) => ({ ...row, last_edited: normalizeTimestamp(row.last_edited)! }) as SnapshotRow),
    tasks: rows.filter((row) => row.database === "tasks").map(parseTaskRow),
  };
}

export function buildPlan(workspace: Workspace, snapshot: Snapshot, reads?: OrphanReads): SyncPlan {
  const result: SyncPlan = { as_of: snapshot.as_of, create: [], first_list: [], updates: [], corrections: [], withdrawn: [], tracked_tasks: [], orphans: [], orphans_held: [], decisions: [], document_requests: [], task_documents: [], task_areas: [], task_areas_unset: [], refresh_requests: [], report_fixes: [], accepted_wording: [], wording_waiting: [], wording_held: [], clear_accepted: [], conflicts: [], ignored: [] };
  const createsByPage = new Map<string, { id: string; type: string }>();
  const { waiting: listed, left, held } = waitingRows(workspace, snapshot);
  const listedPages = new Set(listed.map((row) => row.page_id));
  heldPages.set(workspace, held);
  for (const row of snapshot.rows) if (CREATABLE.has(row.database) && blank(property(row.properties, "Brain ID"))) {
    const existing = noteByNotion(workspace, row.page_id);
    if (existing === undefined && !listedPages.has(row.page_id) && !left.has(row.page_id)) createsByPage.set(row.page_id, { id: generateId(TYPE_PREFIX[TYPE_FOR_DATABASE[row.database]]!, new Set([...workspace.ids(), ...[...createsByPage.values()].map((x) => x.id)])), type: TYPE_FOR_DATABASE[row.database]! });
  }

  const modules = modulesOf(workspace.config);
  const waiting = pendingCorrections(workspace);
  const scope = orphanScope(workspace, reads, result);
  const keyResults = modules.planning ? groupKeyResults(workspace, snapshot.rows, result) : undefined;
  for (const row of snapshot.rows) {
    if (RETIRED_DATABASES.has(row.database)) { result.ignored.push(ignoredRow(row, "RETIRED_DATABASE")); continue; }
    if (listedPages.has(row.page_id)) { result.first_list.push({ database: row.database, page_id: row.page_id }); continue; }
    if (left.has(row.page_id)) { result.ignored.push(ignoredRow(row, "LEFT_IN_NOTION")); continue; }
    const module = moduleForDatabase(row.database);
    if (module !== null && !modules[module]) { result.ignored.push(ignoredRow(row, "MODULE_OFF")); continue; }
    if (row.database === "areas" && Object.hasOwn(row.properties, "Domain")) {
      if (!modules.domains) result.ignored.push(ignoredRow(row, "MODULE_OFF", "Domain"));
      else if (Array.isArray(row.properties.Domain) && row.properties.Domain.length > 1) { result.conflicts.push(conflict(row, "MULTIPLE_DOMAINS", staysEnglish("Area has more than one Domain"), "Domain", row.properties.Domain)); continue; }
    }
    if (row.database === "key_results") continue;
    if (row.database === "inbox") { planInbox(workspace, row, result); continue; }
    const brainId = property(row.properties, "Brain ID");
    let note = typeof brainId === "string" && brainId !== "" ? workspace.get(brainId) : noteByNotion(workspace, row.page_id);
    if (row.database === "documents" && note !== undefined && isReport(note)) { planReport(workspace, row, note, result); continue; }
    if (row.database === "documents" && note !== undefined && isKeyContextPage(note)) { planKeyContextPage(workspace, row, note, result); continue; }
    if (row.database === "documents" && note !== undefined && isWeekly(note)) { planWeekly(workspace, row, note, result); continue; }
    if (typeof brainId === "string" && brainId !== "" && note === undefined) {
      if (ORPHAN_DATABASES.has(row.database)) planNoNote(workspace, row, brainId, scope, result);
      else result.conflicts.push(conflict(row, "UNKNOWN_BRAIN_ID", staysEnglish(`No note has Brain ID ${brainId}`)));
      continue;
    }
    if (note !== undefined && note.attributes.notion !== undefined && note.attributes.notion !== row.page_id) { result.conflicts.push(conflict(row, "NOTION_ID_MISMATCH", staysEnglish(`Note ${note.id} belongs to another Notion page`))); continue; }
    if (note === undefined) {
      if (!CREATABLE.has(row.database)) { result.ignored.push({ database: row.database, page_id: row.page_id, brain_id: null, reason: "NOT_CREATED_IN_NOTION" }); continue; }
      const item = createFromRow(workspace, snapshot.as_of, row, { creates: createsByPage, held }, result);
      if (item !== undefined) result.create.push(item);
      continue;
    }
    const known = typeof brainId === "string" && brainId !== "" ? row : { ...row, properties: { ...row.properties, "Brain ID": note.id } };
    planExisting(workspace, snapshot.as_of, known, note, result, waiting, keyResults);
    if (row.database === "documents" && row.wording !== undefined && wordingDocument(note)) planWording(workspace, snapshot.as_of, row.page_id, note, row.wording, result);
  }
  followTheBrain(workspace, waiting, result);
  if (keyResults !== undefined) planGoalsWithoutRow(workspace, snapshot.as_of, keyResults, result);
  const wordingNotes = new Set([...result.accepted_wording, ...result.wording_waiting, ...result.wording_held].map((item) => item.note));
  for (const request of result.refresh_requests) if (wordingNotes.has(request.report)) request.wording_blocked = true;
  planTaskRows(workspace, snapshot.tasks, result);
  planOrphans(workspace, snapshot.rows, reads, scope, new Set(result.withdrawn.map((item) => item.proposal)), result);
  if (modulesOf(workspace.config).tasks) for (const row of snapshot.tasks) if (row.gone !== true && row.unreadable !== true) { planTaskDocument(workspace, row, result); planTaskArea(workspace, row, result.create as PlannedCreate[], result); }
  sortPlan(result);
  result.updates = oneUpdatePerNote(result.updates);
  return result;
}

function followTheBrain(workspace: Workspace, waiting: ReadonlyMap<string, Note>, out: SyncPlan): void {
  const handled = new Set([...out.corrections.map((item) => item.proposal), ...out.withdrawn.map((item) => item.proposal)]);
  for (const pending of waiting.values()) {
    const { target, field, after, before, page, database, property: name, observed_at, notion_value } = pending.attributes;
    const note = workspace.get(String(target));
    if (note === undefined || handled.has(pending.id)) continue;
    const current = brainFieldValue(note, String(field));
    if (isDeepStrictEqual(current, before)) continue;
    if (isDeepStrictEqual(current ?? null, after ?? null)) planCorrection(out, pending, { state: "BRAIN_CHANGED" });
    else planCorrection(out, pending, { edit: { target: note.id, field: String(field), value: after ?? null, ...(current === undefined ? {} : { before: current }), ...(brainChangedToo(workspace, note, String(name)) ? { both: true } : {}), observed_at: String(observed_at), database: String(database), page_id: String(page), property: String(name), notion_value: notion_value ?? null } });
  }
}

function oneUpdatePerNote(updates: SyncPlan["updates"]): SyncPlan["updates"] {
  const byNote = new Map<unknown, Record<string, unknown>>();
  for (const update of updates) {
    const first = byNote.get(update.id);
    const published = isRecord(first?.published) || isRecord(update.published) ? { published: { ...(first?.published as object | undefined), ...(update.published as object | undefined) } } : {};
    byNote.set(update.id, { ...first, ...update, ...published });
  }
  return [...byNote.values()];
}

export function notesOfRows(workspace: Workspace, snapshot: Snapshot): Note[] {
  const byId = new Map(workspace.notes.map((note) => [note.id, note]));
  const byPage = new Map(workspace.notes.filter((note) => typeof note.attributes.notion === "string").map((note) => [note.attributes.notion, note]));
  const byTask = new Map(workspace.notes.filter((note) => note.type === "question" && typeof note.attributes.task === "string").map((note) => [note.attributes.task, note]));
  const matched = new Set<Note | undefined>();
  for (const row of snapshot.rows) {
    const brainId = property(row.properties, "Brain ID");
    if (row.database === "key_results") for (const goal of Array.isArray(row.properties.Goal) ? row.properties.Goal : []) matched.add(byPage.get(goal));
    else matched.add(typeof brainId === "string" && brainId !== "" ? byId.get(brainId) : byPage.get(row.page_id));
  }
  for (const row of snapshot.tasks) matched.add(byTask.get(row.page_id));
  return [...matched].filter((note): note is Note => note !== undefined).sort((a, b) => compareCodePoints(a.id, b.id));
}

export interface RowSettled { creates: ReadonlyMap<string, { id: string; type: string }>; held: HeldPages; area?: string; why?: string }

export function createFromRow(workspace: Workspace, asOf: string, row: SnapshotRow, { creates, held, area, why }: RowSettled, { conflicts, ignored }: Pick<SyncPlan, "conflicts" | "ignored">): SyncPlan["create"][number] | undefined {
  const type = TYPE_FOR_DATABASE[row.database]!;
  const title = property(row.properties, "Name");
  if (typeof title !== "string" || title === "") { conflicts.push(conflict(row, "REQUIRED_EMPTY", staysEnglish("Name is required"), "Name", title)); return undefined; }
  const valueOfPage = (value: unknown, field: string, many = false): unknown => {
    if (!Array.isArray(value)) return many ? [] : undefined;
    const ids: string[] = [];
    for (const page of value) {
      if (typeof page !== "string") continue;
      const note = noteByNotion(workspace, page);
      const created = creates.get(page)?.id;
      if (note !== undefined) ids.push(note.id); else if (created !== undefined) ids.push(created); else if (!held.has(page)) { conflicts.push(conflict(row, "UNRESOLVED_RELATION", staysEnglish(`Cannot resolve ${field} relation ${page}`), field, value)); return undefined; }
    }
    return many ? [...new Set(ids)].sort(compareCodePoints) : ids[0];
  };
  const id = creates.get(row.page_id)!.id;
  const typed = readKeyFacts(type === "project" ? property(row.properties, KEY_FACTS) : null, []);
  const notRead = ignoredFacts(row, id, typed);
  const frontmatter: Record<string, unknown> = {
    summary: typeof property(row.properties, "Summary") === "string" && property(row.properties, "Summary") !== "" ? property(row.properties, "Summary") : title,
    notion: row.page_id, sources: [`notion:${row.page_id}`], notion_fields: notionFields(row.database, row.properties, asOf),
    notion_published: publishedBaseline(row, notRead.length > 0, renderedBrainValues({ path: "", type, id: "", body: "", raw: "", attributes: { type, title, summary: property(row.properties, "Summary") ?? title, lifecycle: rowLifecycle(type, row), notion: row.page_id } } as Note, workspace), held),
  };
  const facts: Record<string, unknown> = {};
  const timeline: Record<string, unknown>[] = [];
  const fact = (name: string, value: unknown) => { if (value !== undefined && value !== null) { facts[name] = value; timeline.push({ field: name, value, from: row.last_edited.slice(0, 10), learned: asOf.slice(0, 10), source: `notion:${row.page_id}`, assessment: "accepted" }); } };
  if (type === "area" && modulesOf(workspace.config).domains) frontmatter.domain = valueOfPage(property(row.properties, "Domain"), "Domain");
  if (type === "domain" && modulesOf(workspace.config).orgs) frontmatter.org = valueOfPage(property(row.properties, "Org"), "Org");
  if (type === "goal") { frontmatter.why = why ?? property(row.properties, "Why"); frontmatter.area = area ?? valueOfPage(property(row.properties, "Area"), "Area"); fact("deadline", dateValue(property(row.properties, "Deadline"))); }
  if (type === "project") { frontmatter.area = area ?? valueOfPage(property(row.properties, "Area"), "Area"); frontmatter.goal = valueOfPage(property(row.properties, "Goal"), "Goal"); frontmatter.client = valueOfPage(property(row.properties, "Client"), "Client"); frontmatter.people = valueOfPage(property(row.properties, "People"), "People", true); Object.assign(facts, typed.facts); }
  if (type === "person") { frontmatter.org = valueOfPage(property(row.properties, "Org"), "Org"); fact("role", property(row.properties, "Role")); }
  if (Object.keys(facts).length > 0) { frontmatter.facts = facts; for (const [field, value] of Object.entries(facts)) fact(field, value); frontmatter.timeline = timeline; }
  if ((type === "goal" && (typeof frontmatter.why !== "string" || typeof frontmatter.area !== "string")) || (type === "project" && typeof frontmatter.area !== "string")) { conflicts.push(conflict(row, "MISSING_REQUIRED", staysEnglish(`${type} "${title}" is missing required properties`))); return undefined; }
  ignored.push(...notRead);
  return { type, id, title, lifecycle: rowLifecycle(type, row), frontmatter, body: "" };
}

function rowLifecycle(type: string, row: SnapshotRow): string {
  if (NO_LIFECYCLE_PROPERTY.has(type)) return "reviewed";
  return (normalizeLifecycle(property(row.properties, "Lifecycle")) as string | undefined) ?? "draft";
}

function publishedBaseline(row: SnapshotRow, factsNotRead: boolean, rendered: Record<string, unknown>, held: HeldPages): Record<string, unknown> {
  return Object.fromEntries(Object.keys(rendered).filter((name) => Object.hasOwn(row.properties, name) && !(name === KEY_FACTS && factsNotRead)).map((name) => [name, linksToHeld(row.properties[name], held) ? null : row.properties[name] ?? (RELATIONS_OF_A_NOTE.has(name) ? [] : null)]));
}

interface PublishState { forms: Map<string, Note>; context: Context; withheld: Set<string>; withoutProse: ReadonlySet<string> }
const publishForms = new WeakMap<Workspace, PublishState>();
function publishState(workspace: Workspace): PublishState {
  let state = publishForms.get(workspace);
  if (state === undefined) { state = statesOf(workspace); publishForms.set(workspace, state); }
  return state;
}
export const viewWithheld = (workspace: Workspace, id: string): boolean => publishState(workspace).withheld.has(id) || outbound(workspace).resting.has(id);
const refreshAsked = (workspace: Workspace): string => propertyName(spaceLanguage(workspace.config), "documents", "Refresh asked");
export interface OldText { id: string; kind: "weekly" | "report" | "area"; page: string }

export function oldTextInNotion(workspace: Workspace): OldText[] {
  if (publishState(workspace).context.suppressions.length === 0) return [];
  const { workspace: shared, resting } = outbound(workspace);
  const { withheld } = publishState(shared);
  return workspace.notes.filter((note) => {
    const published = note.attributes.notion_published;
    if (typeof note.attributes.notion !== "string" || !isRecord(published) || typeof published["@content"] !== "string" || resting.has(note.id) || weeklyHistory(note) || (isReport(note) && !modulesOf(workspace.config).reports)) return false;
    const read = note.type === "area" ? workspace.notes.find((view) => view.path === areaReadPath(note)) : isWeekly(note) || isReport(note) ? note : undefined;
    return read !== undefined && withheld.has(read.id) && renderedContent(publishable(shared, note), shared).hash !== published["@content"];
  }).map((note) => ({ id: note.id, kind: note.type === "area" ? "area" : isWeekly(note) ? "weekly" : "report", page: String(note.attributes.notion) }));
}
function statesOf(workspace: Workspace): PublishState {
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const dependencies = viewDependencies(workspace.notes, (path) => workspace.exists(path));
  const withheld = new Set(workspace.notes.filter((note) => note.type === "view" && withheldView(note, dependencies, context) !== null).map((note) => note.id));
  const olderThanExclusion = new Set(workspace.notes.filter((note) => isWeekly(note) && restsOnLaterExclusion(note, dependencies, context)).map((note) => note.id));
  const refresh = refreshAsked(workspace);
  const form = (candidate: Note): Note => {
    if (candidate.type === "source" || candidate.type === "proposal") return candidate;
    if (withheld.has(candidate.id) && isKeyContextPage(candidate)) return { ...candidate, body: `${pageTexts().key_context_withheld}\n` };
    if (withheld.has(candidate.id)) return isReport(candidate) ? { ...candidate, attributes: { ...candidate.attributes, title: pageTexts().report_title(candidate.id) }, body: `${pageTexts().report_withheld(refresh)}\n` } : olderThanExclusion.has(candidate.id) ? { ...candidate, body: withoutProse(candidate.body) } : candidate;
    return publishableNote(candidate, context);
  };
  return { forms: inSpaceLanguage(workspace.config, () => new Map(workspace.notes.map((candidate) => [candidate.id, form(candidate)]))), context, withheld, withoutProse: olderThanExclusion };
}

interface Outbound { workspace: Workspace; local: LocalNotes; resting: ReadonlySet<string> }
const outbounds = new WeakMap<Workspace, Outbound>();

function outbound(workspace: Workspace): Outbound {
  let out = outbounds.get(workspace);
  if (out === undefined) { out = leaving(workspace, publishState(workspace)); outbounds.set(workspace, out); }
  return out;
}

export function publishedContentHash(note: Note, workspace: Workspace): string | undefined {
  const local = localNotes(workspace.notes);
  if (local.none) return renderedContent(note, workspace).hash;
  return renderedContent(local.strip(note), leaving(workspace, statesOf(workspace)).workspace).hash;
}

export interface BriefToWrite { database: string; page: string; sections: Record<string, string>; hash: string }

export function briefToWrite(workspace: Workspace, note: Note): BriefToWrite | null {
  const { workspace: shared, local } = outbound(workspace);
  const page = note.attributes.notion;
  if (local.has(note.id) || typeof page !== "string" || (note.type !== "area" && note.type !== "project")) return null;
  const { sections, hash: content } = renderedContent(publishable(shared, note), shared);
  return sections === null || content === undefined ? null : { database: DATABASE_FOR_TYPE[note.type]!, page, sections, hash: content };
}

function leaving(workspace: Workspace, state: PublishState): Outbound {
  const all = workspace.notes;
  const local = localNotes(all);
  if (local.none) return { workspace, local, resting: new Set() };
  const resting = new Set(all.filter((note) => note.type === "view" && !local.has(note.id) && (restsOnLocal(note, workspace.notes, local) || (isWeekly(note) && weeklyNamesLocal(note, workspace, local)))).map((note) => note.id));
  const notes = local.shared(all).map((note) => (note.type === "proposal" ? note : local.strip(note)));
  const byId = new Map(notes.map((note) => [note.id, note]));
  const shared = Object.create(workspace, { notes: { value: notes }, get: { value: (id: string) => byId.get(id) } }) as Workspace;
  const form = (note: Note): Note => (resting.has(note.id) && isKeyContextPage(note) ? { ...note, body: `${pageTexts().key_context_withheld}\n` } : resting.has(note.id) && isReport(note) ? { ...note, attributes: { ...note.attributes, title: pageTexts().report_title(note.id) }, body: `${pageTexts().report_out_of_date(refreshAsked(workspace))}\n` } : local.strip(state.forms.get(note.id) ?? note));
  publishForms.set(shared, { context: state.context, forms: inSpaceLanguage(workspace.config, () => new Map(notes.map((note) => [note.id, form(note)]))), withheld: new Set([...state.withheld, ...resting]), withoutProse: state.withoutProse });
  const out = { workspace: shared, local, resting };
  outbounds.set(shared, out);
  return out;
}

function weeklyNamesLocal(view: Note, workspace: Workspace, local: LocalNotes): boolean {
  const slots = Object.values(weeklyRow(view, workspace)?.slots ?? {}).map((slot) => slot.proposal);
  return [...viewLinks(workspace.notes, view).linked, ...slots].some((id) => { const note = workspace.get(id); return note?.type === "proposal" && local.names(note.raw); });
}

function valuesToSend(workspace: Workspace, note: Note): Record<string, unknown> {
  const { workspace: shared, local } = outbound(workspace);
  if (local.none || local.has(note.id)) return renderedBrainValues(publishable(workspace, note), workspace);
  const values = renderedBrainValues(publishable(shared, note), shared);
  const sent = isRecord(note.attributes.notion_published) ? note.attributes.notion_published : {};
  return withLinksAlreadyThere(values, sent, local, () => renderedBrainValues(publishable(workspace, note), workspace));
}

function withLinksAlreadyThere(values: Record<string, unknown>, sent: Record<string, unknown>, local: LocalNotes, whole: () => Record<string, unknown>): Record<string, unknown> {
  const held = Object.entries(sent).filter(([name, value]) => Array.isArray(value) && value.some((page) => local.pages.has(String(page))) && Array.isArray(values[name]));
  if (held.length === 0) return values;
  const all = whole();
  return { ...values, ...Object.fromEntries(held.map(([name, value]) => {
    const pages = (value as unknown[]).map(String);
    const still = (Array.isArray(all[name]) ? all[name] as unknown[] : []).map(String).filter((page) => local.pages.has(page) && pages.includes(page));
    return [name, [...new Set([...(values[name] as string[]), ...still])]];
  })) };
}

function hiddenPeople(workspace: Workspace, note: Note, sent: unknown): string[] {
  const { local } = outbound(workspace);
  const pages = Array.isArray(sent) ? sent : [];
  const page = (id: unknown): unknown => workspace.get(String(id))?.attributes.notion;
  return (Array.isArray(note.attributes.people) ? note.attributes.people : []).filter((id) => typeof page(id) !== "string" || (local.has(id) && !pages.includes(page(id))));
}

function rowState(workspace: Workspace, note: Note, page: string): { properties: Record<string, unknown>; published: Record<string, unknown> } | null {
  if (note.type !== "meeting" && note.type !== "source" && !isWeekly(note)) return null;
  const sent = isRecord(note.attributes.notion_published) ? note.attributes.notion_published : {};
  const values = renderedBrainValues(note, workspace);
  const names = ["Brain Status", "Ingested At"].filter((name) => Object.hasOwn(values, name) && (!Object.hasOwn(sent, name) || !sameValue(values[name], renamedValue(note.type === "meeting" ? "meetings" : "inbox", name, sent[name]))));
  if (names.length === 0 || page === "") return null;
  return { properties: Object.fromEntries(names.map((name) => [name, { type: name === "Ingested At" ? "date" : "select", value: values[name] }])), published: Object.fromEntries(names.map((name) => [name, values[name]])) };
}

function publishable(workspace: Workspace, note: Note): Note { return publishState(workspace).forms.get(note.id) ?? note; }
function shownTitle(workspace: Workspace, note: Note): unknown { const form = publishable(workspace, note); return titleWithheld(form) ? citeLabel(form) : form.attributes.title; }
function joinedBaseline(row: SnapshotRow, rendered: Record<string, unknown>): Record<string, unknown> {
  const asked = new Set([...comparedProperties(row.database).map(([name]) => name).filter((name) => name !== KEY_FACTS), "Archived"]);
  const holds = (value: unknown): boolean => !blank(value) && !(Array.isArray(value) && value.length === 0);
  return Object.fromEntries(Object.entries(rendered).filter(([name, value]) => asked.has(name) && Object.hasOwn(row.properties, name) && (holds(row.properties[name]) || !holds(value))).map(([name, value]) => [name, value ?? null]));
}

export function baselineBefore026(workspace: Workspace, note: Note): Record<string, unknown> | null {
  const { "Brain ID": _id, ...own } = valuesToSend(workspace, note);
  if (onlyJoined(note)) return { ...own, ...Object.fromEntries(Object.entries(isRecord(note.attributes.notion_published) ? note.attributes.notion_published : {}).filter(([name, value]) => name.startsWith("@") || value !== null)) };
  const held = heldLinks(note);
  return held.length === 0 ? null : { ...(note.attributes.notion_published as Record<string, unknown>), ...Object.fromEntries(held.map((name) => [name, own[name] ?? []])) };
}

function planExisting(workspace: Workspace, asOf: string, row: SnapshotRow, note: Note, out: SyncPlan, waiting: ReadonlyMap<string, Note>, keyResults?: KeyResultGroups): void {
  const updates: Record<string, unknown> = { id: note.id };
  if (note.attributes.notion === undefined) updates.notion = row.page_id;
  let fields = notionFields(row.database, row.properties, asOf);
  if (row.database === "goals" && note.type === "goal" && keyResults !== undefined) fields = withKeyResults(note, Object.keys(fields).length > 1 ? fields : { ...storedFields(note), as_of: asOf }, keyResults);
  if (Object.keys(fields).length > 1 && !isDeepStrictEqual(withoutAsOf(note.attributes.notion_fields), withoutAsOf(fields))) updates.notion_fields = fields;
  const rendered = valuesToSend(workspace, note);
  const stored = isRecord(note.attributes.notion_published) ? note.attributes.notion_published : undefined;
  const joining = neverCompared(note) ? Object.fromEntries(Object.entries(joinedBaseline(row, rendered)).filter(([name]) => stored === undefined || !Object.hasOwn(stored, name))) : {};
  const published = Object.keys(joining).length > 0 ? { ...stored, ...joining } : stored;
  if (Object.keys(joining).length > 0) updates.published = joining;
  const publish = (name: string, value: unknown) => { updates.published = { ...(isRecord(updates.published) ? updates.published : {}), [name]: value }; };
  const off = offRelations(workspace.config, row.database);
  for (const [name, brainField] of comparedProperties(row.database)) {
    if (!Object.hasOwn(row.properties, name) || off.has(name)) continue;
    if (name === KEY_FACTS) { planKeyFacts(workspace, row, note, published, updates, out, waiting); continue; }
    const pending = correctable(brainField) ? waiting.get(`${note.id}\u0000${brainField}`) : undefined;
    const fold = (value: unknown) => name === "Lifecycle" && typeof value === "string" ? value.toLowerCase() : value;
    const n = fold(row.properties[name]); const s = fold(published?.[name]); const b = fold(rendered[name] ?? null);
    if (linksToHeld(n, heldPages.get(workspace))) {
      if (s !== null) publish(name, null);
      out.ignored.push({ database: row.database, page_id: row.page_id, brain_id: note.id, property: name, reason: LINK_NOT_IN_BRAIN });
      continue;
    }
    const wasHeld = isHeldLink(published, name);
    if (wasHeld && sameValue(n, b) && !linksUnpublished(workspace, note, brainField)) { publish(name, row.properties[name]); continue; }
    const brainChanged = !wasHeld && (!sameField(name, b, s) || linksUnpublished(workspace, note, brainField));
    if (s === undefined) { if (sameValue(n, b) && !brainChanged) publish(name, row.properties[name]); continue; }
    if (!wasHeld && sameField(name, n, s)) { planCorrection(out, pending, { state: "SET_BACK" }); if (!sameValue(n, s)) publish(name, row.properties[name]); continue; }
    const read = brainValue(workspace, row, name, brainField, out.conflicts);
    const hidden = brainField === "people" ? hiddenPeople(workspace, note, published?.[name]) : [];
    const value = Array.isArray(read) && hidden.length > 0 ? [...new Set([...read, ...hidden])].sort(compareCodePoints) : read;
    if (value === undefined && !blank(n)) continue;
    if (name === "Lifecycle" && blank(n)) { out.conflicts.push(conflict(row, "REQUIRED_EMPTY", staysEnglish(`${name} cannot be empty`), name, null, note.attributes.lifecycle)); continue; }
    if (name === "Lifecycle" && !LIFECYCLES.includes(String(value))) { out.ignored.push({ database: row.database, page_id: row.page_id, brain_id: note.id, property: name, reason: "UNKNOWN_OPTION" }); continue; }
    const deletedFact = brainField.startsWith("facts.") && blank(n) && !blank(b);
    if (!wasHeld && sameField(name, n, b)) { planCorrection(out, pending, { state: brainChanged ? "BRAIN_CHANGED" : "SET_BACK" }); publish(name, row.properties[name]); continue; }
    if (brainChanged && name === "Lifecycle") { out.conflicts.push(conflict(row, "BOTH_CHANGED", staysEnglish(`${name} changed in both Notion and brain`), name, value ?? null, readBrainField(note, brainField))); continue; }
    if (name === "Lifecycle") { updates.lifecycle = value; if (Object.hasOwn(joining, name)) publish(name, row.properties[name]); continue; }
    if (!correctable(brainField)) { out.ignored.push({ database: row.database, page_id: row.page_id, brain_id: note.id, property: name, reason: "NOT_CORRECTABLE" }); continue; }
    if (blank(n) && !deletedFact && !optionalReference(brainField) && !emptiedText(brainField, null)) {
      out.ignored.push({ database: row.database, page_id: row.page_id, brain_id: note.id, property: name, reason: "FACT_REMOVAL_NOT_SUPPORTED" });
      continue;
    }
    const before = brainFieldValue(note, brainField);
    planCorrection(out, pending, { edit: { target: note.id, field: brainField, value: blank(n) ? null : value ?? null, ...(before === undefined ? {} : { before }), ...(brainChanged ? { both: true } : {}), observed_at: row.last_edited, database: row.database, page_id: row.page_id, property: name, notion_value: blank(n) ? null : row.properties[name] ?? null } });
  }
  if (Object.keys(updates).length > 1) out.updates.push(updates);
}

function ignoredFacts(row: SnapshotRow, id: string, typed: KeyFacts): Array<Record<string, unknown>> {
  const entry = (name: string, reason: string, value: string) => ({ database: row.database, page_id: row.page_id, brain_id: id, property: name, reason, notion_value: value });
  return [
    ...(typed.unread.length === 0 ? [] : [entry(KEY_FACTS, "FACT_NOT_READ", typed.unread.join(" · "))]),
    ...Object.entries(typed.twice).map(([key, values]) => entry(`${KEY_FACTS}/${key}`, "FACT_TWICE", values.join(" · "))),
  ];
}

function factFromText(workspace: Workspace, current: unknown, text: string): unknown {
  if (typeof current === "number" && Number.isFinite(Number(text))) return Number(text);
  if (typeof current !== "string" || workspace.get(current)?.type !== "person") return text;
  const people = workspace.notes.filter((note) => note.type === "person" && factText(shownTitle(workspace, note)) === text);
  return people.length === 0 ? text : people.length === 1 ? people[0]!.id : undefined;
}

function brainFactTexts(workspace: Workspace, note: Note): Record<string, string> {
  const { workspace: shared, local } = outbound(workspace);
  const form = local.has(note.id) ? publishable(workspace, note) : publishable(shared, note);
  const shownFacts = isRecord(form.attributes.facts) ? form.attributes.facts : {};
  return factTexts(Object.fromEntries(Object.entries(shownFacts).map(([key, value]) => [key, personTitle(value, shared)])));
}

export function brainChangedToo(workspace: Workspace, note: Note, name: string): boolean {
  const published = publishedOf(note);
  if (name.startsWith(`${KEY_FACTS}/`)) {
    const key = name.slice(KEY_FACTS.length + 1);
    const brain = brainFactTexts(workspace, note);
    const sent = readKeyFacts(published[KEY_FACTS], [brain], true).facts;
    return Object.hasOwn(brain, key) !== Object.hasOwn(sent, key) || (Object.hasOwn(brain, key) && brain[key] !== sent[key]);
  }
  const field = comparedProperties(DATABASE_FOR_TYPE[note.type] ?? "").find(([property]) => property === name)?.[1];
  return field !== undefined && (!sameField(name, valuesToSend(workspace, note)[name] ?? null, published[name]) || linksUnpublished(workspace, note, field));
}

function planKeyFacts(workspace: Workspace, row: SnapshotRow, note: Note, published: Record<string, unknown> | undefined, updates: Record<string, unknown>, out: SyncPlan, waiting: ReadonlyMap<string, Note>): void {
  const text = property(row.properties, KEY_FACTS);
  const lastSent = published?.[KEY_FACTS];
  const current = isRecord(note.attributes.facts) ? note.attributes.facts : {};
  const brain = brainFactTexts(workspace, note);
  const sent = readKeyFacts(lastSent, [brain], true).facts;
  const unchanged = lastSent !== undefined && sameValue(text, lastSent);
  const typed: KeyFacts = unchanged ? { facts: sent, unread: [], cut: [], twice: {} } : readKeyFacts(text, [brain, sent]);
  const notRead = ignoredFacts(row, note.id, typed);
  out.ignored.push(...notRead);
  let converged = notRead.length === 0;
  const of = (facts: Record<string, string>, key: string): string | undefined => Object.hasOwn(facts, key) ? facts[key] : undefined;
  const asked = [...waiting.keys()].filter((key) => key.startsWith(`${note.id}\u0000facts.`)).map((key) => key.slice(note.id.length + "\u0000facts.".length));
  for (const key of [...new Set([...Object.keys(typed.facts), ...Object.keys(sent), ...Object.keys(brain), ...asked])].sort(compareCodePoints)) {
    if (Object.hasOwn(typed.twice, key)) continue;
    const s = of(sent, key); const b = of(brain, key);
    const n = of(typed.facts, key) === "" && s !== "" ? undefined : of(typed.facts, key);
    const pending = waiting.get(`${note.id}\u0000facts.${key}`);
    if (typed.cut.includes(key)) { if (pending !== undefined && pending.attributes.after !== null) planCorrection(out, pending, { state: "SET_BACK" }); continue; }
    if (n === undefined && s !== undefined && typed.unread.length > 0) continue;
    if (n === s) { planCorrection(out, pending, { state: "SET_BACK" }); continue; }
    if (n === b) { planCorrection(out, pending, { state: "BRAIN_CHANGED" }); continue; }
    converged = false;
    const before = Object.hasOwn(current, key) ? { before: current[key] } : {};
    const name = `${KEY_FACTS}/${key}`;
    const edit = (value: unknown, notion: string | null) => planCorrection(out, pending, { edit: { target: note.id, field: `facts.${key}`, value, ...before, ...(b === s ? {} : { both: true }), observed_at: row.last_edited, database: row.database, page_id: row.page_id, property: name, notion_value: notion } });
    if (n === undefined) { edit(null, null); continue; }
    const value = factFromText(workspace, current[key], n);
    if (value === undefined) out.conflicts.push(conflict(row, "AMBIGUOUS_PERSON", staysEnglish(`More than one person is called ${n}`), name, n, current[key]));
    else edit(value, n);
  }
  if (converged && !sameValue(text, lastSent)) updates.published = { ...(isRecord(updates.published) ? updates.published : {}), [KEY_FACTS]: text };
}

function ignoredRow(row: SnapshotRow, reason: string, propertyName?: string): Record<string, unknown> {
  const brainId = property(row.properties, "Brain ID");
  return { database: row.database, page_id: row.page_id, brain_id: typeof brainId === "string" && brainId !== "" ? brainId : null, ...(propertyName === undefined ? {} : { property: propertyName }), reason };
}

function planReport(workspace: Workspace, row: SnapshotRow, note: Note, out: SyncPlan): void {
  if (!modulesOf(workspace.config).reports) { out.ignored.push(ignoredRow(row, "MODULE_OFF")); return; }
  if (note.attributes.notion !== undefined && note.attributes.notion !== row.page_id) { out.conflicts.push(conflict(row, "NOTION_ID_MISMATCH", staysEnglish(`Report ${note.id} belongs to another Notion page`))); return; }
  if (property(row.properties, "Refresh asked") === true || property(row.properties, "Refresh") === true) out.refresh_requests.push({ page_id: row.page_id, report: note.id });
  if (row.wording !== undefined) planWording(workspace, out.as_of, row.page_id, note, row.wording, out);
  const text = property(row.properties, "What to fix");
  const last = (Array.isArray(note.attributes.fixes) ? note.attributes.fixes : []).filter(isRecord).at(-1);
  if (typeof text === "string" && text.trim() !== "" && text !== last?.text) out.report_fixes.push({ page_id: row.page_id, report: note.id, text });
}

function planKeyContextPage(workspace: Workspace, row: SnapshotRow, note: Note, out: SyncPlan): void {
  if (note.attributes.notion !== undefined && note.attributes.notion !== row.page_id) { out.conflicts.push(conflict(row, "NOTION_ID_MISMATCH", staysEnglish(`${note.id} belongs to another Notion page`))); return; }
  if (note.attributes.notion === undefined) out.updates.push({ id: note.id, notion: row.page_id });
  if (property(row.properties, "Refresh asked") === true) out.refresh_requests.push({ page_id: row.page_id, report: note.id });
  if (row.wording !== undefined) holdEditedPage(row.page_id, note, row.wording, out);
  const text = property(row.properties, "What to fix");
  if (typeof text === "string" && text.trim() !== "") out.report_fixes.push({ page_id: row.page_id, report: note.id, text });
}

function planWeekly(workspace: Workspace, row: SnapshotRow, note: Note, out: SyncPlan): void {
  if (!modulesOf(workspace.config).reports) { out.ignored.push(ignoredRow(row, "MODULE_OFF")); return; }
  if (note.attributes.notion !== undefined && note.attributes.notion !== row.page_id) { out.conflicts.push(conflict(row, "NOTION_ID_MISMATCH", staysEnglish(`Weekly review ${note.id} belongs to another Notion page`))); return; }
  if (property(row.properties, "Refresh asked") === true || property(row.properties, "Refresh") === true) out.ignored.push(ignoredRow(row, "NOT_A_REPORT", "Refresh asked"));
  const text = property(row.properties, "What to fix");
  if (typeof text === "string" && text.trim() !== "") out.ignored.push(ignoredRow(row, "NOT_A_REPORT", "What to fix"));
}

function planInbox(workspace: Workspace, row: SnapshotRow, out: SyncPlan): void {
  const modules = modulesOf(workspace.config);
  const brainId = property(row.properties, "Brain ID");
  const note = typeof brainId === "string" && brainId !== "" ? workspace.get(brainId) : undefined;
  if (Object.hasOwn(row.properties, staysEnglish("Full text"))) out.ignored.push(ignoredRow(row, "RETIRED", staysEnglish("Full text")));
  if (note !== undefined && isReport(note)) planReport(workspace, row, note, out);
  if (typeof brainId === "string" && brainId !== "") {
    if (note === undefined) { out.conflicts.push(conflict(row, "UNKNOWN_BRAIN_ID", staysEnglish(`No note has Brain ID ${brainId}`))); return; }
    if (isWeekly(note) && note.attributes.notion === undefined) out.updates.push({ id: note.id, notion: row.page_id });
    if (hasInboxBody(note)) {
      if (note.attributes.notion === undefined) out.updates.push({ id: note.id, notion: row.page_id });
      else if (note.attributes.notion !== row.page_id) { out.conflicts.push(conflict(row, "NOTION_ID_MISMATCH", staysEnglish(`Source ${note.id} belongs to another Inbox page`))); return; }
    }
  }
  if (typeof brainId !== "string" || brainId === "") {
    const reason = modules.reports ? "NOT_A_REPORT" : "MODULE_OFF";
    if (property(row.properties, "Refresh asked") === true || property(row.properties, "Refresh") === true) out.ignored.push(ignoredRow(row, reason, "Refresh asked"));
    const text = property(row.properties, "What to fix");
    if (typeof text === "string" && text.trim() !== "") out.ignored.push(ignoredRow(row, reason, "What to fix"));
  }
  if (property(row.properties, "Document asked") !== true) return;
  if (!modules.documents) { out.ignored.push(ignoredRow(row, "MODULE_OFF", "Document asked")); return; }
  if (typeof brainId !== "string" || brainId === "") { out.ignored.push(ignoredRow(row, "NOT_INGESTED", "Document asked")); return; }
  if (note === undefined) { out.conflicts.push(conflict(row, "UNKNOWN_BRAIN_ID", staysEnglish(`No note has Brain ID ${brainId}`))); return; }
  if (note.type !== "source" || note.attributes.kind === undefined || note.attributes.kind === "minutes") { out.ignored.push(ignoredRow(row, "NOT_A_SOURCE", "Document asked")); return; }
  const source = latestVersion(workspace, note);
  const files = workspace.notes.filter((candidate) => candidate.type === "source" && candidate.attributes.attached_to === source.id).map((file) => file.id).sort(compareCodePoints);
  const onlyKeep = property(row.properties, "Only keep");
  const only = typeof onlyKeep === "string" && onlyKeep.trim() !== "" ? onlyKeep : null;
  const request: SyncPlan["document_requests"][number] = { page_id: row.page_id, source: source.id, files, only_keep: only };
  if (only === null) {
    const wholes = (files.length > 0 ? files : [source.id]).map((id) => wholeDocumentOf(workspace, id));
    if (wholes.every((id) => id !== undefined)) request.existing = wholes as string[];
  }
  out.document_requests.push(request);
}

function latestVersion(workspace: Workspace, note: Note): Note {
  let current = note;
  const seen = new Set([note.id]);
  for (;;) {
    const next = workspace.notes.find((candidate) => candidate.type === "source" && candidate.attributes.replaces === current.id);
    if (next === undefined || seen.has(next.id)) return current;
    seen.add(next.id);
    current = next;
  }
}

function wholeDocumentOf(workspace: Workspace, source: string): string | undefined {
  return workspace.notes.find((note) => note.type === "reference" && note.attributes.origin === "whole" && Array.isArray(note.attributes.sources) && note.attributes.sources[0] === source)?.id;
}

export function hasInboxBody(note: Note): boolean {
  const kind = note.attributes.kind;
  return note.type === "source" && kind !== undefined && kind !== "minutes" && kind !== "capture" && kind !== "task" && kind !== "row" && note.attributes.checked_from === undefined && note.attributes.attached_to === undefined;
}

type KeyResultGroups = { read: boolean; lists: Map<string, Array<Record<string, unknown>>>; held: Map<string, Set<string>>; goalsWithRow: Set<string> };

const KEY_RESULT_KINDS = new Set(["Number", "Milestone"]);

function groupKeyResults(workspace: Workspace, rows: readonly SnapshotRow[], out: SyncPlan): KeyResultGroups {
  const groups: KeyResultGroups = { read: false, lists: new Map(), held: new Map(), goalsWithRow: new Set() };
  for (const row of rows) {
    if (row.database === "goals") {
      const brainId = property(row.properties, "Brain ID");
      const note = typeof brainId === "string" && brainId !== "" ? workspace.get(brainId) : noteByNotion(workspace, row.page_id);
      if (note !== undefined) groups.goalsWithRow.add(note.id);
    }
    if (row.database !== "key_results") continue;
    groups.read = true;
    const goals = property(row.properties, "Goal");
    if (linksToHeld(goals, heldPages.get(workspace))) { out.ignored.push(ignoredRow(row, "UNKNOWN_GOAL")); continue; }
    const goal = relationIds(workspace, property(row.properties, "Goal"), out.conflicts, row, "Goal")?.[0];
    const note = goal === undefined ? undefined : workspace.get(goal);
    if (note === undefined || note.type !== "goal") { out.ignored.push({ database: row.database, page_id: row.page_id, brain_id: null, reason: "UNKNOWN_GOAL" }); continue; }
    const name = property(row.properties, "Name");
    const kind = property(row.properties, "Kind");
    const hold = () => { const held = groups.held.get(note.id) ?? new Set<string>(); held.add(row.page_id); groups.held.set(note.id, held); };
    if (typeof name !== "string" || name.trim() === "") { out.conflicts.push(conflict(row, "REQUIRED_EMPTY", staysEnglish("A Key Result needs a Name"), "Name", name ?? null)); hold(); continue; }
    if (typeof kind !== "string" || kind.trim() === "") { out.conflicts.push(conflict(row, "REQUIRED_EMPTY", staysEnglish(`Key Result "${name}" needs a Kind`), "Kind", kind ?? null)); hold(); continue; }
    if (!KEY_RESULT_KINDS.has(kind)) { out.ignored.push(ignoredRow(row, "UNKNOWN_OPTION", "Kind")); hold(); continue; }
    const entry: Record<string, unknown> = { page_id: row.page_id, name, kind };
    for (const [from, to] of [["Start", "start"], ["Current", "current"], ["Target", "target"]] as const) {
      const value = property(row.properties, from);
      if (typeof value === "number" && Number.isFinite(value)) entry[to] = value;
    }
    const unit = property(row.properties, "Unit");
    if (typeof unit === "string" && unit !== "") entry.unit = unit;
    const done = property(row.properties, "Done");
    if (typeof done === "boolean") entry.done = done;
    const due = dateValue(property(row.properties, "Due"));
    if (typeof due === "string" && due !== "") entry.due = due;
    groups.lists.set(note.id, [...(groups.lists.get(note.id) ?? []), entry]);
  }
  return groups;
}

function storedFields(note: Note): Record<string, unknown> { return isRecord(note.attributes.notion_fields) ? { ...note.attributes.notion_fields } : {}; }

function withKeyResults(note: Note, fields: Record<string, unknown>, groups: KeyResultGroups): Record<string, unknown> {
  const stored = note.attributes.notion_fields;
  const storedList = isRecord(stored) ? stored.key_results : undefined;
  const { key_results: _old, ...rest } = fields;
  if (!groups.read) return storedList === undefined ? rest : { ...rest, key_results: storedList };
  const held = groups.held.get(note.id) ?? new Set<string>();
  const kept = (Array.isArray(storedList) ? storedList : []).filter((item) => isRecord(item) && typeof item.page_id === "string" && held.has(item.page_id)) as Array<Record<string, unknown>>;
  const list = [...(groups.lists.get(note.id) ?? []), ...kept].sort((a, b) => compareCodePoints(String(a.name), String(b.name)) || compareCodePoints(String(a.page_id), String(b.page_id)));
  return list.length > 0 ? { ...rest, key_results: list } : rest;
}

function planGoalsWithoutRow(workspace: Workspace, asOf: string, groups: KeyResultGroups, out: SyncPlan): void {
  for (const id of new Set([...groups.lists.keys(), ...groups.held.keys()])) {
    const note = workspace.get(id);
    if (note === undefined || groups.goalsWithRow.has(id)) continue;
    const fields = withKeyResults(note, { ...storedFields(note), as_of: asOf }, groups);
    if (!isDeepStrictEqual(withoutAsOf(note.attributes.notion_fields), withoutAsOf(fields))) out.updates.push({ id, notion_fields: fields });
  }
}

export function sortPlan(plan: SyncPlan): void {
  const order = (item: Record<string, unknown>) => [String(DATABASES.indexOf(String(item.database))).padStart(2, "0"), String(item.page_id ?? item.id), String(item.field ?? item.property ?? "")].join("\u0000");
  for (const values of [plan.create, plan.first_list, plan.updates, plan.corrections, plan.decisions, plan.document_requests, plan.task_documents, plan.refresh_requests, plan.report_fixes, plan.accepted_wording, plan.wording_waiting, plan.wording_held, plan.clear_accepted, plan.conflicts, plan.ignored]) values.sort((a, b) => order(a as Record<string, unknown>).localeCompare(order(b as Record<string, unknown>)));
  plan.withdrawn.sort((a, b) => compareCodePoints(a.proposal, b.proposal));
  plan.task_areas.sort(byPage);
  plan.task_areas_unset.sort(byPage);
  plan.tracked_tasks.sort((a, b) => compareCodePoints(a.question, b.question) || compareCodePoints(a.page_id, b.page_id));
  sortOrphans(plan.orphans, DATABASES);
  plan.orphans_held.sort((a, b) => DATABASES.indexOf(a.database) - DATABASES.indexOf(b.database));
}

function notionFields(database: string, p: Record<string, unknown>, asOf: string): Record<string, unknown> {
  const fields: Record<string, unknown> = { as_of: asOf };
  for (const [name, key] of keptProperties(database)) if (Object.hasOwn(p, name) && p[name] !== null) fields[key] = withoutEmptyParts(p[name]);
  return fields;
}

const withoutEmptyParts = (value: unknown): unknown => isRecord(value) ? Object.fromEntries(Object.entries(value).filter(([, part]) => part !== null).map(([key, part]) => [key, dayOf(part)])) : value;

const TASK_ROLES = ["title", "document_asked", "project", "area", "status", "factory"];

export function pullProperties(config: Record<string, unknown>): Record<string, string[]> {
  const modules = modulesOf(config);
  const notion = isRecord(config.notion) ? config.notion : {};
  const tasks = isRecord(notion.tasks) ? notion.tasks : {};
  const mapped = isRecord(tasks.properties) ? tasks.properties : {};
  const out: Record<string, string[]> = {};
  for (const database of expectedDatabases(config).filter((name) => name !== "tasks")) {
    const names = pullLabels(database);
    if (names !== undefined) out[database] = names;
  }
  if (modules.tasks && typeof tasks.database === "string" && tasks.database !== "") {
    const roles = TASK_ROLES.filter((role) => role !== "factory" || modules.factories);
    out.tasks = [...new Set(roles.map((role) => mapped[role]).filter((name): name is string => typeof name === "string" && name !== ""))];
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => compareCodePoints(a, b)));
}


function convertedValue(workspace: Workspace, row: SnapshotRow, name: string, value: unknown, conflicts: Array<Record<string, unknown>>): unknown {
  if (name === "Lifecycle") return normalizeLifecycle(value);
  if (name === "Deadline") return dateValue(value);
  if (["Domain", "Area", "Goal", "Client", "Org", "People"].includes(name)) return relationIds(workspace, value, conflicts, row, name);
  return value;
}

function brainValue(workspace: Workspace, row: SnapshotRow, name: string, brainField: string, conflicts: Array<Record<string, unknown>>): unknown {
  const value = convertedValue(workspace, row, name, row.properties[name], conflicts);
  return Array.isArray(value) && ["domain", "area", "goal", "client", "org"].includes(brainField) ? value[0] ?? null : value;
}

function linksUnpublished(workspace: Workspace, note: Note, brainField: string): boolean {
  if (!["domain", "area", "goal", "client", "org", "people"].includes(brainField)) return false;
  const raw = note.attributes[brainField]; const ids = Array.isArray(raw) ? raw : raw === undefined || raw === null ? [] : [raw];
  const { local } = outbound(workspace);
  return ids.some((id) => !local.has(id) && typeof workspace.get(String(id))?.attributes.notion !== "string");
}

function tasksDatabaseOn(config: Record<string, unknown>): boolean {
  const notion = isRecord(config.notion) ? config.notion : {};
  const tasks = isRecord(notion.tasks) ? notion.tasks : {};
  return modulesOf(config).tasks && typeof tasks.database === "string" && tasks.database !== "";
}

function offRelations(config: Record<string, unknown>, database: string): Set<string> {
  const on = modulesOf(config);
  const off = new Set<string>();
  if (!on.domains && database === "areas") off.add("Domain");
  if (!on.orgs && database === "domains") off.add("Org");
  if (!on.orgs && database === "projects") off.add("Client");
  if (!on.orgs && database === "people") off.add("Org");
  if (!on.planning && database === "projects") off.add("Goal");
  if (!on.documents && database === "inbox") off.add("Documents");
  if (database === "documents" && !tasksDatabaseOn(config)) off.add("Task");
  return off;
}

const RENAMED_VALUES: Record<string, Record<string, Record<string, string>>> = {
  "*": { "Brain Status": { Processed: "Done" }, Kind: { Document: "File" } },
  meetings: { "Brain Status": { "Not Reviewed": "New", Reviewed: "Ready", Ingested: "Done" } },
};
export function renamedValue(database: string, name: string, value: unknown): unknown {
  const key = String(value);
  return RENAMED_VALUES[database]?.[name]?.[key] ?? RENAMED_VALUES["*"]![name]?.[key] ?? value;
}

function sameValue(a: unknown, b: unknown): boolean {
  const norm = (value: unknown) => Array.isArray(value) ? [...value].map(String).sort(compareCodePoints) : value === "" || value === undefined ? null : value;
  return isDeepStrictEqual(norm(a), norm(b));
}

function readBrainField(note: Note, field: string): unknown {
  if (field === "facts") return note.attributes.facts ?? {};
  if (field.startsWith("facts.")) return isRecord(note.attributes.facts) ? note.attributes.facts[field.slice(6)] ?? null : null;
  return note.attributes[field] ?? null;
}
function correctable(field: string): boolean { return ["title", "summary", "why", "domain", "area", "goal", "client", "org", "people"].includes(field) || field.startsWith("facts."); }
function optionalReference(field: string): boolean { return ["domain", "goal", "client", "org"].includes(field); }
const LIFECYCLES = ["draft", "reviewed", "disputed", "archived"];
function normalizeLifecycle(value: unknown): unknown { return typeof value === "string" ? value.toLowerCase() : value; }
const dayOf = (moment: unknown): unknown => typeof moment === "string" ? moment.slice(0, 10) : moment;
function dateValue(value: unknown): unknown { return isRecord(value) && typeof value.start === "string" ? dayOf(value.start) : value; }
export interface WithTime { property: string; start: string; end: string | null }
const DATES_OF_A_ROW = ["Deadline", "Dates"];
const moreThanADay = (value: unknown): value is { start: string; end: string | null } => isRecord(value) && typeof value.start === "string" && (value.start.length > 10 || typeof value.end === "string");
const hasTime = (value: unknown): value is { start: string; end: string | null } => moreThanADay(value) && [value.start, value.end ?? ""].some((moment) => moment.length > 10);
export function datesWithTime(properties: Record<string, unknown>): WithTime[] {
  return DATES_OF_A_ROW.flatMap((property) => { const value = properties[property]; return hasTime(value) ? [{ property, start: value.start, end: value.end }] : []; });
}
const sameField = (name: string, a: unknown, b: unknown): boolean => sameValue(a, b) || (name === "Deadline" && isRecord(a) && isRecord(b) && dateValue(a) === dateValue(b));
function blank(value: unknown): boolean { return value === undefined || value === null || value === ""; }
function withoutAsOf(value: unknown): unknown { if (!isRecord(value)) return value ?? {}; const { as_of: _asOf, ...rest } = value; return rest; }
function isTimestamp(value: unknown): value is string { return normalizeTimestamp(value) !== undefined; }

function waitingQuestionProblems(p: Record<string, unknown>): InputProblem[] {
  const problems: InputProblem[] = [];
  const text = (value: unknown) => typeof value === "string" && value !== "";
  (Array.isArray(p.corrections) ? p.corrections : []).forEach((item, index) => {
    const at = `/corrections/${index}`;
    if (!isRecord(item)) { problems.push({ pointer: at, message: "must be an object" }); return; }
    problems.push(...unknownKeys(item, ["target", "field", "value", "before", "before_withheld", "observed_at", "database", "page_id", "property", "notion_value", "proposal", "both", "fresh", "takes"], at));
    if (item.before_withheld === true && item.before !== undefined) problems.push({ pointer: `${at}/before`, message: "is withheld, so it is absent" });
    for (const key of ["before_withheld", "both", "fresh", "takes"]) if (item[key] !== undefined && item[key] !== true) problems.push({ pointer: `${at}/${key}`, message: "must be true, or absent" });
    for (const key of ["target", "field", "database", "page_id", "property"]) if (!text(item[key])) problems.push({ pointer: `${at}/${key}`, message: "must be a non-empty string" });
    for (const key of ["value", "notion_value"]) if (!Object.hasOwn(item, key)) problems.push({ pointer: `${at}/${key}`, message: "is required (null removes a reference)" });
    if (!isTimestamp(item.observed_at)) problems.push({ pointer: `${at}/observed_at`, message: "must be an ISO 8601 UTC timestamp" });
    if (item.proposal !== undefined && !text(item.proposal)) problems.push({ pointer: `${at}/proposal`, message: "must be a proposal id" });
  });
  (Array.isArray(p.withdrawn) ? p.withdrawn : []).forEach((item, index) => {
    if (!isRecord(item) || !text(item.proposal) || !WITHDRAWN_REASONS.includes(String(item.reason)) || Object.keys(item).some((key) => key !== "proposal" && key !== "reason")) problems.push({ pointer: `/withdrawn/${index}`, message: `must be { proposal, reason } with reason ${WITHDRAWN_REASONS.join(", ")}` });
  });
  (Array.isArray(p.tracked_tasks) ? p.tracked_tasks : []).forEach((item, index) => {
    const at = `/tracked_tasks/${index}`;
    if (!isRecord(item)) { problems.push({ pointer: at, message: "must be an object" }); return; }
    problems.push(...unknownKeys(item, ["question", "page_id", "page_title", "state", "status", "observed_at", "proposal"], at));
    for (const key of ["question", "page_id"]) if (!text(item[key])) problems.push({ pointer: `${at}/${key}`, message: "must be a non-empty string" });
    if (!["done", "dropped", "gone", "unreadable"].includes(String(item.state))) problems.push({ pointer: `${at}/state`, message: "must be done, dropped, gone or unreadable" });
    const finished = item.state === "done" || item.state === "dropped";
    if (finished ? !text(item.status) : item.status !== null) problems.push({ pointer: `${at}/status`, message: "is the status read on a done or dropped task, null otherwise" });
    if (item.state === "unreadable" ? item.observed_at !== null : !isTimestamp(item.observed_at)) problems.push({ pointer: `${at}/observed_at`, message: "is the row's last_edited, null on an unreadable page" });
    if (item.page_title !== undefined && !text(item.page_title)) problems.push({ pointer: `${at}/page_title`, message: "must be a non-empty string" });
    if (item.proposal !== undefined && !text(item.proposal)) problems.push({ pointer: `${at}/proposal`, message: "must be a proposal id" });
  });
  (Array.isArray(p.orphans) ? p.orphans : []).forEach((item, index) => {
    const at = `/orphans/${index}`;
    if (!isRecord(item)) { problems.push({ pointer: at, message: "must be an object" }); return; }
    problems.push(...unknownKeys(item, ["orphan", "note", "brain_id", "database", "page_id", "title", "observed_at"], at));
    if (item.orphan !== "no_page" && item.orphan !== "no_note") problems.push({ pointer: `${at}/orphan`, message: "must be no_page or no_note" });
    const id = item.orphan === "no_page" ? "note" : "brain_id";
    for (const key of [id, "page_id", "title"]) if (!text(item[key])) problems.push({ pointer: `${at}/${key}`, message: "must be a non-empty string" });
    if (Object.hasOwn(item, id === "note" ? "brain_id" : "note")) problems.push({ pointer: at, message: "a no_page names its note, a no_note its brain_id, not both" });
    if (!ORPHAN_DATABASES.has(String(item.database))) problems.push({ pointer: `${at}/database`, message: `must be one of ${[...ORPHAN_DATABASES].join(", ")}` });
    if (!isTimestamp(item.observed_at)) problems.push({ pointer: `${at}/observed_at`, message: "must be an ISO 8601 UTC timestamp" });
  });
  (Array.isArray(p.orphans_held) ? p.orphans_held : []).forEach((item, index) => {
    if (!isRecord(item) || !ORPHAN_DATABASES.has(String(item.database)) || item.reason !== "DATABASE_CHANGED" || Object.keys(item).some((key) => key !== "database" && key !== "reason")) problems.push({ pointer: `/orphans_held/${index}`, message: "must be { database, reason } with reason DATABASE_CHANGED" });
  });
  return problems;
}

const WITHDRAWN_REASONS = ["SET_BACK", "BRAIN_CHANGED", "TASK_REOPENED", "NOT_TRACKED", "PAGE_BACK", "NOTE_CHANGED", "NOTE_BACK", "ARCHIVED", "PAGE_GONE"];

function wordingItemProblems(item: Record<string, unknown>, at: string, adopted = false): InputProblem[] {
  const problems: InputProblem[] = [];
  for (const name of ["page_id", "note", "fingerprint", "markdown", "base"]) if (typeof item[name] !== "string" || item[name] === "") problems.push({ pointer: `${at}/${name}`, message: "must be a non-empty string" });
  if (item.kind !== "document" && item.kind !== "report") problems.push({ pointer: `${at}/kind`, message: "must be document or report" });
  for (const name of ["accepted_at", "page_edited_at"]) if (!isTimestamp(item[name]) && !(adopted && name === "accepted_at" && item[name] === null)) problems.push({ pointer: `${at}/${name}`, message: "must be an ISO 8601 UTC timestamp" });
  if (typeof item.unattended_ok !== "boolean") problems.push({ pointer: `${at}/unattended_ok`, message: "must be true or false" });
  if (!isRecord(item.diff) || typeof item.diff.added !== "number" || typeof item.diff.removed !== "number") problems.push({ pointer: `${at}/diff`, message: "must be { added, removed }" });
  return problems;
}

const LISTS_OF_THE_0_16_0_READ = new Set(["review_pending", "review_decisions", "review_held", "review_revisions", "review_row_revisions", "review_untouched", "question_status"]);

export function parsePlan(input: unknown): SyncPlan {
  if (!isRecord(input)) assertNoProblems([{ pointer: "", message: "must be an object" }]);
  const p = Object.fromEntries(Object.entries(input as Record<string, unknown>).filter(([key]) => !LISTS_OF_THE_0_16_0_READ.has(key))); const problems = unknownKeys(p, ["binding", "as_of", "edits", "create", "first_list", "updates", "corrections", "withdrawn", "tracked_tasks", "orphans", "orphans_held", "decisions", "document_requests", "task_documents", "task_areas", "task_areas_unset", "refresh_requests", "report_fixes", "accepted_wording", "wording_waiting", "wording_held", "clear_accepted", "conflicts", "ignored"], "");
  for (const key of ["document_requests", "task_documents", "task_areas", "task_areas_unset", "refresh_requests", "report_fixes", "accepted_wording", "wording_waiting", "wording_held", "clear_accepted"]) if (p[key] !== undefined && !Array.isArray(p[key])) problems.push({ pointer: `/${key}`, message: "must be a list" });
  if (p.edits !== undefined && !(isRecord(p.edits) && typeof p.edits.on === "boolean")) problems.push({ pointer: "/edits", message: "must be { on, why }" });
  if (!isTimestamp(p.as_of)) problems.push({ pointer: "/as_of", message: "must be an ISO 8601 UTC timestamp" });
  for (const key of ["create", "updates", "corrections", "decisions", "conflicts", "ignored"]) if (!Array.isArray(p[key])) problems.push({ pointer: `/${key}`, message: "must be a list" });
  for (const key of ["withdrawn", "tracked_tasks", "orphans", "orphans_held"]) if (p[key] !== undefined && !Array.isArray(p[key])) problems.push({ pointer: `/${key}`, message: "must be a list" });
  if (p.first_list !== undefined && !(Array.isArray(p.first_list) && p.first_list.every((item) => isRecord(item) && typeof item.page_id === "string" && item.page_id !== ""))) problems.push({ pointer: "/first_list", message: "must be a list of { database, page_id }" });
  problems.push(...waitingQuestionProblems(p));
  (Array.isArray(p.create) ? p.create : []).forEach((item, index) => {
    if (!isRecord(item)) { problems.push({ pointer: `/create/${index}`, message: "must be an object" }); return; }
    problems.push(...unknownKeys(item, ["type", "id", "title", "file_date", "frontmatter", "body", "lifecycle"], `/create/${index}`));
    const { lifecycle: _lifecycle, ...note } = item;
    problems.push(...checkNoteInput(note, `/create/${index}`));
    if (item.lifecycle !== undefined && typeof item.lifecycle !== "string") problems.push({ pointer: `/create/${index}/lifecycle`, message: "must be a lifecycle string" });
  });
  const textKeys: Record<string, string[]> = { accepted_wording: [], wording_waiting: ["page_id", "note", "reason"], wording_held: ["page_id", "note", "reason"], clear_accepted: ["page_id", "note", "accepted_at", "page_edited_at", "fingerprint"] };
  for (const [key, required] of Object.entries(textKeys)) (Array.isArray(p[key]) ? p[key] as unknown[] : []).forEach((item, index) => {
    const at = `/${key}/${index}`;
    if (!isRecord(item)) { problems.push({ pointer: at, message: "must be an object" }); return; }
    for (const name of required) if (typeof item[name] !== "string" || item[name] === "") problems.push({ pointer: `${at}/${name}`, message: "must be a non-empty string" });
    if (key === "accepted_wording") problems.push(...wordingItemProblems(item, at));
    if (key.startsWith("wording_") && item.adopt !== undefined) problems.push(...(isRecord(item.adopt) ? wordingItemProblems(item.adopt, `${at}/adopt`, true) : [{ pointer: `${at}/adopt`, message: "must be an object" }]));
    if ((key === "wording_waiting" || key === "wording_held") && item.accepted !== undefined && typeof item.accepted !== "boolean") problems.push({ pointer: `${at}/accepted`, message: "must be true or false" });
    if (key === "clear_accepted") for (const name of ["accepted_at", "page_edited_at"]) if (!isTimestamp(item[name])) problems.push({ pointer: `${at}/${name}`, message: "must be an ISO 8601 UTC timestamp" });
  });
  assertNoProblems(problems);
  const stamp = <T extends Record<string, unknown>>(item: T): T => (typeof item.observed_at === "string" ? { ...item, observed_at: normalizeTimestamp(item.observed_at)! } : item);
  return { ...p, first_list: p.first_list ?? [], corrections: (p.corrections as Array<Record<string, unknown>>).map(stamp), withdrawn: p.withdrawn ?? [], tracked_tasks: ((p.tracked_tasks ?? []) as Array<Record<string, unknown>>).map(stamp), orphans: ((p.orphans ?? []) as Array<Record<string, unknown>>).map(stamp), orphans_held: p.orphans_held ?? [], document_requests: p.document_requests ?? [], task_documents: p.task_documents ?? [], task_areas: p.task_areas ?? [], task_areas_unset: p.task_areas_unset ?? [], refresh_requests: p.refresh_requests ?? [], report_fixes: p.report_fixes ?? [], accepted_wording: p.accepted_wording ?? [], wording_waiting: p.wording_waiting ?? [], wording_held: p.wording_held ?? [], clear_accepted: p.clear_accepted ?? [], as_of: normalizeTimestamp(p.as_of)! } as unknown as SyncPlan;
}

function withClearedBaselines(merged: Record<string, unknown>, incoming: Record<string, unknown>): Record<string, unknown> {
  const cleared = new Set(Object.entries(incoming).filter(([key, value]) => key.startsWith("@") && value === null).map(([key]) => key));
  return Object.fromEntries(Object.entries(merged).filter(([key]) => !cleared.has(key)));
}

function withPageRead(merged: Record<string, unknown>, incoming: Record<string, unknown>, page: unknown): Record<string, unknown> {
  const { [PAGE_READ]: _earlier, ...rest } = merged;
  const read = incoming[PAGE_READ];
  if (read === undefined || read === null) return rest;
  if (!isTimestamp(read) || typeof page !== "string") throw new Error("INVALID_RESULT");
  return { ...rest, [PAGE_READ]: normalizeTimestamp(read)! };
}

export interface RenderItem { template?: { type: "default" }; id: string; type: string; database: string; database_id: string; page_id: string | null; action: "create" | "update" | "trash"; properties: Record<string, unknown>; body: string | null; by_line?: true; sections: Record<string, string> | null; pending_relations: Array<Record<string, unknown>>; published: Record<string, unknown>; was?: Record<string, unknown> }
export interface OpeningChange { old: string; new: string }

function heldBefore(database: string, properties: Record<string, unknown>, sent: Record<string, unknown>): { was: Record<string, unknown> } {
  const compared = Object.entries(properties).filter(([name, value]) => name !== "Last Synced" && Object.hasOwn(sent, name) && isRecord(value) && value.mode === undefined && value.expect === undefined);
  return { was: Object.fromEntries(compared.map(([name]) => [name, renamedValue(database, name, sent[name]) ?? null])) };
}

const REVIEWED_PAGE_TYPES = new Set(["reference"]);
function awaitsReview(note: Note | undefined): boolean {
  return note !== undefined && REVIEWED_PAGE_TYPES.has(note.type) && typeof note.attributes.notion !== "string" && note.attributes.lifecycle !== "reviewed" && note.attributes.lifecycle !== "disputed";
}

export function unpublishDrafts(workspace: Workspace, now: Date): RenderItem[] {
  const { local } = outbound(workspace);
  const held = new Set(workspace.notes.filter((note) => note.type === "proposal" && note.attributes.kind === "review_notes" && note.attributes.status === "pending").flatMap((note) => Array.isArray(note.attributes.notes) ? note.attributes.notes.map(String) : []));
  const items: RenderItem[] = [];
  for (const note of workspace.notes) {
    const a = note.attributes; const database = DATABASE_FOR_TYPE[note.type];
    if (!REVIEWED_PAGE_TYPES.has(note.type) || database === undefined || typeof a.notion !== "string" || a.lifecycle !== "draft" || !held.has(note.id) || local.has(note.id)) continue;
    if (a.origin === "promoted" || (isRecord(a.notion_published) && a.notion_published["@trashed"] !== undefined) || !typeIsOn(workspace.config, note.type)) continue;
    const databaseId = databaseIdFor(workspace, database); if (databaseId === "") continue;
    items.push({ id: note.id, type: note.type, database, database_id: databaseId, page_id: a.notion, action: "trash", properties: {}, body: null, sections: null, pending_relations: [], published: { "@trashed": formatTimestamp(now) } });
  }
  return items.sort((a, b) => DATABASES.indexOf(a.database) - DATABASES.indexOf(b.database) || compareCodePoints(a.id, b.id));
}

const HOLDING_CONFLICTS = new Set(["BOTH_CHANGED", "UNRESOLVED_RELATION", "REQUIRED_EMPTY", "AMBIGUOUS_PERSON", "MULTIPLE_DOMAINS"]);
const baselineOfNote = (note: Note | undefined): Record<string, unknown> => isRecord(note?.attributes.notion_published) ? note.attributes.notion_published : {};
const pagesSent = (note: Note | undefined, property: string): string[] => { const sent = baselineOfNote(note)[property]; return Array.isArray(sent) ? sent.map(String) : []; };
const onlyWhile = (property: Record<string, unknown>, pages: readonly string[]): Record<string, unknown> => { const { mode: _mode, ...rest } = property; return { ...rest, expect: [...pages] }; };

export function goingOn(workspace: Workspace, item: RenderItem): RenderItem | null {
  const note = workspace.get(item.id);
  const added = Object.entries(item.properties).flatMap(([name, property]): Array<[string, Record<string, unknown>]> => {
    if (!isRecord(property) || property.type !== "relation" || !Array.isArray(property.value)) return [];
    const sent = pagesSent(note, name);
    const adds = property.value.length > sent.length && sent.every((page) => (property.value as unknown[]).includes(page));
    return adds ? [[name, onlyWhile(property, sent)]] : [];
  });
  const pending = item.pending_relations.map((entry) => ({ ...entry, expect: true }));
  if (added.length === 0 && pending.length === 0) return null;
  const synced = item.properties["Last Synced"];
  return { ...item, properties: { ...Object.fromEntries(added), ...(added.length === 0 || synced === undefined ? {} : { "Last Synced": synced }) }, body: null, sections: null, pending_relations: pending, published: Object.fromEntries(added.map(([name]) => [name, item.published[name]])), was: {} };
}

export function partlySent(item: RenderItem): RenderItem {
  const sends = (name: unknown): boolean => { const property = item.properties[String(name)]; return isRecord(property) && Array.isArray(property.value) && property.value.length > 0; };
  return { ...item, pending_relations: item.pending_relations.map((entry) => sends(entry.property) ? { ...entry, expect: true } : entry) };
}

const heldLinks = (note: Note | undefined): string[] => { const published = note?.attributes.notion_published; return isRecord(published) ? Object.keys(published).filter((name) => isHeldLink(published, name)) : []; };

export function heldWithNoPage(workspace: Workspace, note: Note): Array<{ property: string; id: string }> {
  const held = heldLinks(note);
  const { local } = outbound(workspace);
  return held.length === 0 ? [] : comparedProperties(DATABASE_FOR_TYPE[note.type]!).filter(([name]) => held.includes(name))
    .flatMap(([property, field]) => [note.attributes[field]].flat().map(String).filter((id) => { const linked = workspace.get(id); return linked !== undefined && typeof linked.attributes.notion !== "string" && !local.has(id); }).map((id) => ({ property, id })));
}

export const HOLDING_IGNORED = new Set(["NOT_CORRECTABLE", "UNKNOWN_OPTION", "FACT_NOT_READ", "FACT_TWICE", LINK_NOT_IN_BRAIN]);

export interface PlanHolds { properties: Map<string, Set<string>>; links: Set<string>; reasons: Map<string, string> }
export interface HeldBack { id: string; database: string; property: string; reason: string }

export function planHolds(plan: SyncPlan | undefined, outcomes: Readonly<Record<string, Outcome>>): PlanHolds {
  const holds: PlanHolds = { properties: new Map(), links: new Set(), reasons: new Map() };
  if (plan === undefined) return holds;
  const hold = (id: unknown, name: unknown, reason: unknown) => { if (typeof id !== "string" || typeof name !== "string") return; holds.reasons.set(`${id} ${name}`, String(reason)); holds.properties.set(id, (holds.properties.get(id) ?? new Set<string>()).add(name)); };
  const settled = (key: string): boolean => {
    const outcome = outcomes[key];
    return outcome !== undefined && outcome.result !== "failed" && !(outcome.result === "skipped" && ["ROW_CONFLICTED", "BASELINE_CHANGED"].includes(outcome.reason ?? ""));
  };
  for (const item of plan.conflicts) if (HOLDING_CONFLICTS.has(String(item.code))) hold(item.brain_id, item.property, item.code);
  for (const item of plan.ignored) if (HOLDING_IGNORED.has(String(item.reason))) hold(item.brain_id, item.property, item.reason);
  for (const item of plan.corrections) if (!settled(`corrections/${item.target}/${item.field}`)) hold(item.target, item.property, "NOT_APPLIED");
  for (const item of plan.updates) {
    if (Object.hasOwn(item, "lifecycle") && !settled(`updates/${String(item.id)}`)) hold(item.id, "Lifecycle", "NOT_APPLIED");
    if (Object.hasOwn(item, "notion")) holds.links.add(String(item.id));
  }
  return holds;
}

const inField = (name: string, field: string): boolean => name === field || name.startsWith(`${field}/`);

function whyHeld(note: Note, field: string, correcting: ReadonlyMap<string, ReadonlySet<string>>, holds: PlanHolds | undefined): string {
  if ([...(correcting.get(note.id) ?? [])].some((name) => inField(name, field))) return "ASKED";
  const named = [...(holds?.properties.get(note.id) ?? [])].find((name) => inField(name, field));
  return named === undefined ? LINK_NOT_IN_BRAIN : holds!.reasons.get(`${note.id} ${named}`)!;
}

export type RowStates = ReadonlyMap<string, ReadonlyMap<string, { ticked: boolean; note: string }>>;

export type Asked = Pick<SyncPlan, "refresh_requests" | "report_fixes">;

export function render(workspace: Workspace, now: Date, ids?: readonly string[], holds?: PlanHolds, rowStates?: RowStates, rewrite?: Asked): { items: RenderItem[]; errors: Array<Record<string, unknown>>; warnings: Array<{ code: string; message: string; id?: string }>; skipped: Array<{ id: string; reason: string; withheld?: true }>; held: HeldBack[] } {
  const selected = ids === undefined
    ? workspace.notes.filter((note) => (PUBLISHED_TYPES.has(note.type) && !(note.type === "source" && note.attributes.kind === undefined)) || isReport(note) || isKeyContextPage(note) || isWeekly(note))
    : ids.map((id) => workspace.get(id)!).filter(Boolean);
  const items: RenderItem[] = []; const errors: Array<Record<string, unknown>> = []; const warnings: Array<{ code: string; message: string; id?: string }> = []; const skipped: Array<{ id: string; reason: string; withheld?: true }> = [];
  const waiting: RenderItem[] = []; const heldBack: HeldBack[] = [];
  const modules = modulesOf(workspace.config);
  const correcting = heldByCorrections(workspace);
  const { workspace: shared, local, resting } = outbound(workspace);
  for (const note of selected) {
    const stays = local.has(note.id);
    if (stays && note.type !== "source" && (typeof note.attributes.notion !== "string" || (note.type !== "view" && DATABASE_FOR_TYPE[note.type] === undefined))) { if (ids !== undefined) skipped.push({ id: note.id, reason: "LOCAL" }); continue; }
    if (NO_DATABASE_TYPES.has(note.type)) { if (ids !== undefined) skipped.push({ id: note.id, reason: "NO_DATABASE" }); continue; }
    const database = isWeekly(note) ? "inbox" : isReport(note) || isKeyContextPage(note) ? "documents" : DATABASE_FOR_TYPE[note.type]; if (database === undefined || (note.type === "source" && note.attributes.kind === undefined)) continue;
    if (weeklyHistory(note)) { if (ids !== undefined) skipped.push({ id: note.id, reason: "HISTORY" }); continue; }
    if ((isReport(note) && !modules.reports) || (isKeyContextPage(note) && !modules.documents) || !typeIsOn(workspace.config, note.type)) { if (ids !== undefined) errors.push({ id: note.id, reason: "MODULE_OFF" }); continue; }
    if (note.type === "source" && note.attributes.attached_to !== undefined) continue;
    if (note.type === "source" && (note.attributes.kind === "task" || note.attributes.kind === "row")) { if (ids !== undefined) skipped.push({ id: note.id, reason: "NO_INBOX_ROW" }); continue; }
    if (awaitsReview(note)) { if (ids !== undefined) skipped.push({ id: note.id, reason: "NOT_REVIEWED" }); continue; }
    if (note.attributes.notion === undefined && holds?.links.has(note.id) === true) { skipped.push({ id: note.id, reason: "LINK_WAITING" }); continue; }
    const databaseId = databaseIdFor(workspace, database); if (databaseId === "") { warnings.push({ code: "DATABASE_NOT_CONFIGURED", message: staysEnglish(`${database} database is not configured`), id: note.id }); continue; }
    if (note.type === "meeting" && typeof note.attributes.notion !== "string") { errors.push({ id: note.id, reason: "MEETING_NOT_PUBLISHED" }); continue; }
    const ownRow = note.type === "source" && (note.attributes.kind === "capture" || note.attributes.checked_from !== undefined);
    const capturePage = ownRow && typeof note.attributes.source_key === "string" && note.attributes.source_key.startsWith("notion:") ? note.attributes.source_key.slice("notion:".length) : undefined;
    if (note.type === "source" && note.attributes.kind === "capture" && (capturePage === undefined || (typeof note.attributes.notion === "string" && note.attributes.notion !== capturePage))) { errors.push({ id: note.id, reason: "NOTION_ID_MISMATCH" }); continue; }
    if (stays || (resting.has(note.id) && (isWeekly(note) || ((isReport(note) || isKeyContextPage(note)) && note.attributes.notion === undefined)))) {
      const page = typeof note.attributes.notion === "string" ? note.attributes.notion : capturePage ?? "";
      const state = rowState(workspace, note, page);
      if (state !== null) items.push({ id: note.id, type: note.type, database, database_id: databaseId, page_id: page, action: "update", ...state, body: null, sections: null, pending_relations: [] });
      else if (ids !== undefined || !stays) skipped.push({ id: note.id, reason: "LOCAL" });
      continue;
    }
    const form = publishable(shared, note);
    const rendered = valuesToSend(workspace, note); const published = isRecord(note.attributes.notion_published) ? note.attributes.notion_published : {};
    for (const name of offRelations(workspace.config, database)) delete rendered[name];
    if (!sameValue(rendered.Deadline, published.Deadline) && sameField("Deadline", rendered.Deadline, published.Deadline)) rendered.Deadline = published.Deadline;
    const properties: Record<string, unknown> = {}; const pending: Array<Record<string, unknown>> = []; const heldProperties = heldNames([...(holds?.properties.get(note.id) ?? []), ...(correcting.get(note.id) ?? []), ...heldLinks(note)]);
    const isCreate = note.attributes.notion === undefined && capturePage === undefined;
    const moved = isReport(note) && !isCreate && !Object.hasOwn(published, "Origin");
    for (const [name, value] of Object.entries(rendered)) { if (name === "@content" || heldProperties.has(name) || (capturePage !== undefined && name === "Name")) continue; const encoded = notionProperty(name, value, shared.get(note.id)!, shared, pending); if (encoded !== undefined && (isCreate || moved || !Object.hasOwn(published, name) || !sameValue(value, renamedValue(database, name, published[name])))) properties[name] = isCreate ? encoded : heldToRow(note, name, encoded, published); }
    for (const name of heldProperties) {
      if (!isCreate && Object.hasOwn(rendered, name) && !(capturePage !== undefined && name === "Name") && !sameValue(rendered[name], renamedValue(database, name, published[name]))) heldBack.push({ id: note.id, database, property: name, reason: whyHeld(note, name, correcting, holds) });
      delete rendered[name];
    }
    if (isRecord(properties.Deadline) && moreThanADay(published.Deadline)) {
      const named = [String(shownTitle(shared, note)), propertyName(spaceLanguage(workspace.config), database, "Deadline")] as const;
      const was = [published.Deadline.start, published.Deadline.end].filter((moment) => moment !== null && moment !== undefined).map(asInNotion).join(" – ");
      const day = dateValue(rendered.Deadline);
      warnings.push({ code: "TIME_GOES", message: typeof day === "string" ? spaceTexts().time_goes(...named, dayMonthYear(day), was) : spaceTexts().date_goes(...named, was), id: note.id });
    }
    const day = isCreate && note.type === "source" ? ownDay(note) : undefined;
    if (day !== undefined) properties.Date = { type: "date", value: dateOutput(day) };
    const content = renderedContent(form, shared); if (content.hash !== undefined) rendered["@content"] = content.hash;
    if (note.type === "reference" && BODY_YOURS.has(String(note.attributes.origin)) && !isCreate) { content.body = null; delete rendered["@content"]; if (Object.hasOwn(published, "@content")) rendered["@content"] = published["@content"]; content.hash = undefined; }
    if (ids === undefined && content.sections !== null && sectionsHeld(published, content.hash)) { content.sections = null; content.hash = undefined; delete rendered["@content"]; }
    const row = isWeekly(note) ? rowText(form, shared) : null;
    const byLine = row !== null && !isCreate && !writtenWhole(row, published);
    const due = byLine && (!sameRow(row, content, published) || openingDue(row, published) !== null || movedHere(note, shared).length > 0);
    if (byLine) {
      content.body = null; content.hash = undefined; delete rendered["@content"];
      if (!due) rendered[ROW_TEXT] = row.text;
    }
    if (!isCreate && row === null && content.before !== undefined && content.hash !== published["@content"] && content.before === published["@content"]) { content.body = null; content.hash = content.before; rendered["@content"] = content.before; }
    const contentChanged = content.hash !== undefined && !isDeepStrictEqual(content.hash, published["@content"]);
    const noticeOnly = publishState(shared).withheld.has(note.id);
    if ((note.type === "reference" && note.attributes.origin === "promoted" && isCreate) || ((isReport(note) || isKeyContextPage(note) || (note.type === "reference" && note.attributes.origin === "workflow")) && (isCreate || contentChanged || rewrite !== undefined) && (!noticeOnly || isKeyContextPage(note)))) rendered["@git_body"] = textHash(gitBodyOf(note));
    let reportDue = false;
    if (isReport(note)) {
      const fixes = Array.isArray(note.attributes.fixes) ? note.attributes.fixes.length : 0;
      const stored = typeof published["@fixes"] === "number" ? published["@fixes"] : 0;
      const proseChanged = typeof published["@git_body"] !== "string" || published["@git_body"] !== textHash(gitBodyOf(note));
      if (!isCreate && contentChanged && proseChanged && !noticeOnly) properties["Refresh asked"] = { type: "checkbox", value: false };
      if (!isCreate && !contentChanged) content.body = null;
      if (fixes > stored) { properties["What to fix"] = { type: "rich_text", value: null }; reportDue = true; }
      rendered["@fixes"] = Math.max(fixes, stored);
    }
    const rewritten = rewrite !== undefined && isKeyContextPage(note) && !isCreate;
    if (rewritten && rewrite.refresh_requests.some((item) => item.report === note.id)) properties["Refresh asked"] = { type: "checkbox", value: false };
    if (rewritten && rewrite.report_fixes.some((item) => item.report === note.id)) properties["What to fix"] = { type: "rich_text", value: null };
    if ((isWeekly(note) || (isKeyContextPage(note) && !rewritten)) && !isCreate && !contentChanged) content.body = null;
    if (isWeekly(note) && content.body !== null && weeklyRowShown(form, workspace) !== null) {
      const state = typeof note.attributes.notion === "string" ? rowStates?.get(note.attributes.notion) : undefined;
      if (!isCreate && state === undefined) { skipped.push({ id: note.id, reason: "ROW_STATE_REQUIRED", ...(publishState(workspace).withoutProse.has(note.id) ? { withheld: true as const } : {}) }); continue; }
      content.body = weeklyMarkdown(form, workspace, state);
    }
    if (row !== null && content.body !== null) {
      if (row.text !== null || Object.hasOwn(published, ROW_TEXT)) rendered[ROW_TEXT] = row.text;
      rendered[ROW_LINES] = { [ROW]: wordsOf(weekLines(weeklyMarkdown(form, workspace))) };
    }
    if (!isCreate && !due && Object.keys(properties).length === 0 && !contentChanged && !reportDue && !rewritten) {
      if (pending.length > 0) waiting.push({ id: note.id, type: note.type, database, database_id: databaseId, page_id: typeof note.attributes.notion === "string" ? note.attributes.notion : capturePage ?? null, action: "update", properties: {}, body: null, sections: null, pending_relations: pending, published: rendered });
      continue;
    }
    if (!isCreate && note.type !== "meeting") properties["Last Synced"] = { type: "date", value: { start: formatTimestamp(now), end: null } };
    items.push({ id: note.id, type: note.type, database, database_id: databaseId, page_id: typeof note.attributes.notion === "string" ? note.attributes.notion : capturePage ?? null, action: isCreate ? "create" : "update", ...(isCreate && note.type === "project" ? { template: { type: "default" as const } } : {}), properties, body: content.body, ...(due ? { by_line: true as const } : {}), sections: content.sections, pending_relations: pending, published: rendered, ...(isCreate ? {} : heldBefore(database, properties, published)) });
  }
  const creates = new Set(items.filter((item) => item.action === "create").map((item) => item.id));
  const page = items.findIndex((item) => { const note = workspace.get(item.id); return note !== undefined && isKeyContextPage(note) && namesAny(note, creates); });
  if (page >= 0) skipped.push(...items.splice(page, 1).map(({ id }) => ({ id, reason: LINKS_WAITING })));
  items.push(...waiting.filter((item) => item.pending_relations.some((entry) => Array.isArray(entry.ids) && entry.ids.some((id) => creates.has(String(id))))));
  items.sort((a, b) => [...DATABASES, "meetings"].indexOf(a.database) - [...DATABASES, "meetings"].indexOf(b.database) || compareCodePoints(a.id, b.id));
  for (const entry of factoriesOf(workspace.config)) {
    if (ids !== undefined && !ids.includes(entry.id)) continue;
    if (!modules.factories) { if (ids !== undefined) errors.push({ id: entry.id, reason: "MODULE_OFF" }); continue; }
    if (entry.archived === true && entry.notion === undefined) continue;
    const factoriesId = databaseIdFor(workspace, "factories"); if (factoriesId === "") { warnings.push({ code: "DATABASE_NOT_CONFIGURED", message: staysEnglish("factories database is not configured"), id: entry.id }); continue; }
    const item = renderFactory(workspace, entry, factoriesId, now);
    if (item.action === "create" || Object.keys(item.properties).length > 0 || item.pending_relations.some((relation) => (relation.ids as string[]).some((id) => creates.has(id)))) items.push(item);
  }
  return { items, errors, warnings, skipped, held: heldBack };
}

export const LINKS_WAITING = "LINKS_WAITING";
const namesAny = (page: Note, ids: ReadonlySet<string>): boolean => Array.isArray(page.attributes.generated_from) && page.attributes.generated_from.some((id) => ids.has(String(id)));

export interface EarlierRender { rendered_at: string; snapshot: string | null; items: Array<{ id: string; pending_relations: Array<{ property: string; ids: string[]; expect?: true }> }>; skipped?: unknown }

export function parseEarlierRender(input: unknown): EarlierRender {
  const texts = (value: unknown): boolean => Array.isArray(value) && value.every((id) => typeof id === "string");
  if (!isRecord(input) || !isTimestamp(input.rendered_at) || (input.snapshot !== null && typeof input.snapshot !== "string") || !Array.isArray(input.items)) throw new BrainError("INPUT_INVALID", "--pending takes the saved data of an earlier sync render", [{ pointer: "", message: "must be sync render's data: { rendered_at, snapshot, preview, items, … }" }]);
  if (input.preview !== false) throw new BrainError("INPUT_INVALID", "--pending takes a publication's render, not a preview's", [{ pointer: "/preview", message: "must be false" }]);
  assertNoProblems(input.items.flatMap((item, index) => isRecord(item) && typeof item.id === "string" && Array.isArray(item.pending_relations) && item.pending_relations.every((entry) => isRecord(entry) && typeof entry.property === "string" && texts(entry.ids)) ? [] : [{ pointer: `/items/${index}`, message: "must be an item of sync render, with its id and pending_relations" }]));
  return input as unknown as EarlierRender;
}

export function renderPending(workspace: Workspace, now: Date, earlier: EarlierRender, holds: PlanHolds): { items: RenderItem[]; errors: Array<Record<string, unknown>>; skipped: Array<{ id: string; reason: string }>; held: HeldBack[] } {
  const items: RenderItem[] = []; const heldBack: HeldBack[] = []; const errors: Array<Record<string, unknown>> = []; const skipped: Array<{ id: string; reason: string }> = [];
  const correcting = heldByCorrections(workspace);
  const { local } = outbound(workspace);
  for (const { id, pending_relations: named } of earlier.items) {
    if (named.length === 0) continue;
    if (local.has(id)) { skipped.push({ id, reason: "LOCAL" }); continue; }
    const factory = factoryById(workspace.config, id);
    const note = workspace.get(id);
    if (factory === undefined && note === undefined) { errors.push({ id, reason: "UNKNOWN_ID" }); continue; }
    if (typeof (factory?.notion ?? note?.attributes.notion) !== "string") { skipped.push({ id, reason: "NOT_RECORDED" }); continue; }
    const full = factory !== undefined ? renderFactory(workspace, factory, databaseIdFor(workspace, "factories"), now) : pendingNote(workspace, note!);
    const held = heldNames([...(holds.properties.get(id) ?? []), ...(correcting.get(id) ?? []), ...heldLinks(note)]);
    const names = new Set(named.map((entry) => entry.property).filter((name) => !held.has(name)));
    for (const property of new Set(named.map((entry) => entry.property))) if (note !== undefined && held.has(property)) heldBack.push({ id, database: full.database, property, reason: whyHeld(note, property, correcting, holds) });
    const arrived = new Set(named.filter((entry) => entry.ids.some((target) => typeof workspace.get(target)?.attributes.notion === "string")).map((entry) => entry.property));
    const sent = Object.keys(full.properties).filter((name) => names.has(name) && arrived.has(name));
    const expecting = new Set(named.filter((entry) => entry.expect === true).map((entry) => entry.property));
    const pending = full.pending_relations.filter((entry) => names.has(String(entry.property))).map((entry) => expecting.has(String(entry.property)) ? { ...entry, expect: true } : entry);
    if (sent.length === 0 && pending.length === 0) continue;
    const properties = Object.fromEntries(sent.map((name) => { const property = full.properties[name]; return [name, expecting.has(name) && isRecord(property) ? onlyWhile(property, pagesSent(note, name)) : property]; }));
    if (sent.length > 0 && full.type !== "meeting") properties["Last Synced"] = { type: "date", value: { start: formatTimestamp(now), end: null } };
    items.push({ id, type: full.type, database: full.database, database_id: full.database_id, page_id: full.page_id, action: "update", properties, body: null, sections: null, pending_relations: pending, published: Object.fromEntries(sent.map((name) => [name, full.published[name]])), ...heldBefore(full.database, properties, factory?.published ?? publishedOf(note!)) });
  }
  const waited = (Array.isArray(earlier.skipped) ? earlier.skipped : []).filter(isRecord).filter((entry) => entry.reason === LINKS_WAITING).map((entry) => String(entry.id));
  if (waited.length > 0) {
    const page = render(workspace, now, waited, holds);
    items.push(...page.items); errors.push(...page.errors); skipped.push(...page.skipped); heldBack.push(...page.held);
  }
  return { items, errors, skipped, held: heldBack };
}

function pendingNote(workspace: Workspace, note: Note): RenderItem {
  const database = isReport(note) ? "documents" : DATABASE_FOR_TYPE[note.type]!;
  const { workspace: shared } = outbound(workspace);
  const values = valuesToSend(workspace, note);
  const sentBefore = isRecord(note.attributes.notion_published) ? note.attributes.notion_published : {};
  for (const name of offRelations(workspace.config, database)) delete values[name];
  const properties: Record<string, unknown> = {}; const pending: Array<Record<string, unknown>> = [];
  for (const [name, value] of Object.entries(values)) {
    const encoded = notionProperty(name, value, shared.get(note.id)!, shared, pending);
    if (!Object.hasOwn(sentBefore, name) || !sameValue(value, sentBefore[name])) properties[name] = heldToRow(note, name, encoded, sentBefore);
  }
  return { id: note.id, type: note.type, database, database_id: databaseIdFor(workspace, database), page_id: String(note.attributes.notion), action: "update", properties, body: null, sections: null, pending_relations: pending, published: values };
}

function renderFactory(workspace: Workspace, entry: Factory, databaseId: string, now: Date): RenderItem {
  const area = factoryArea(workspace.config, entry);
  const all: Record<string, string[]> = { Area: area === undefined ? [] : [area], Projects: factoryProjects(workspace.config, entry) };
  const { local } = outbound(workspace);
  const relations = Object.fromEntries(Object.entries(all).map(([name, ids]) => [name, ids.filter((id) => !local.has(id))]));
  const pagesOf = (named: Record<string, string[]>) => Object.fromEntries(Object.entries(named).map(([name, ids]) => [name, relationPages(ids, workspace)]));
  const linked = withLinksAlreadyThere(pagesOf(relations), entry.published ?? {}, local, () => pagesOf(all));
  const published: Record<string, unknown> = { Name: entry.name, Area: linked.Area, Projects: linked.Projects, ...(entry.overview === undefined ? {} : { "Overview as of": dateOutput(entry.overview.as_of) }), Archived: entry.archived === true, "Brain ID": entry.id };
  const pending: Array<Record<string, unknown>> = [];
  for (const [property, ids] of Object.entries(relations)) {
    const missing = ids.filter((id) => typeof workspace.get(id)?.attributes.notion !== "string");
    if (missing.length > 0) pending.push({ property, ids: missing });
  }
  const isCreate = entry.notion === undefined;
  const sent = entry.published ?? {};
  const properties: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(published)) {
    if (!isCreate && Object.hasOwn(sent, name) && sameValue(value, sent[name])) continue;
    properties[name] = { type: Object.hasOwn(relations, name) ? "relation" : name === "Overview as of" ? "date" : name === "Archived" ? "checkbox" : name === "Name" ? "title" : "rich_text", value };
  }
  if (!isCreate && Object.keys(properties).length > 0) properties["Last Synced"] = { type: "date", value: { start: formatTimestamp(now), end: null } };
  return { id: entry.id, type: "factory", database: "factories", database_id: databaseId, page_id: entry.notion ?? null, action: isCreate ? "create" : "update", ...(isCreate ? { template: { type: "default" as const } } : {}), properties, body: null, sections: null, pending_relations: pending, published, ...(isCreate ? {} : heldBefore("factories", properties, sent)) };
}

function heldNames(names: Iterable<string>): Set<string> {
  return new Set([...names].map((name) => name.startsWith(`${KEY_FACTS}/`) ? KEY_FACTS : name));
}

function databaseIdFor(workspace: Workspace, database: string): string { return databaseId(workspace.config, database); }
const ORIGIN_LABEL: Readonly<Record<string, string>> = { whole: "Kept", part: "Kept", learned: "Learned", promoted: "Promoted", workflow: "Workflow", session: "Session", report: "Report" };
function renderedBrainValues(note: Note, workspace: Workspace): Record<string, unknown> {
  const a = note.attributes; const values: Record<string, unknown> = {};
  const common = () => {
    const name = titleWithheld(note) ? citeLabel(note) : a.title;
    if (!NO_LIFECYCLE_PROPERTY.has(note.type)) return Object.assign(values, { Name: name, Summary: a.summary ?? null, Lifecycle: select(a.lifecycle), "Brain ID": note.id });
    Object.assign(values, { Name: name, Summary: a.summary ?? null, "Brain ID": note.id });
    if (a.lifecycle === "archived" && !(isRecord(a.notion_fields) && a.notion_fields.archived === true)) values.Archived = true;
    return values;
  };
  if (isWeekly(note)) {
    const sent = isRecord(a.notion_published) ? a.notion_published["Brain Status"] : undefined;
    const status = weeklyDecided(note, workspace) ? "Done" : a.notion === undefined || sent === undefined || sent === "Done" || sent === "Processed" ? "New" : sent;
    Object.assign(values, { Name: weeklyRowName(note), Kind: "Weekly", "Brain Status": status, "Brain ID": note.id });
    return values;
  }
  if (isKeyContextPage(note)) return Object.assign(values, { Name: inSpaceLanguage(workspace.config, () => said(NOTION_TEXT.what_your_brain_knows)), Origin: ORIGIN_LABEL.report, "Brain ID": note.id });
  if (isReport(note)) { Object.assign(values, { Name: a.title, Origin: ORIGIN_LABEL.report, Project: relationPages(a.projects, workspace), Area: relationPages(a.area === undefined ? [] : [a.area], workspace), "Asked in": typeof a.asked_in === "string" ? [a.asked_in] : Array.isArray(a.asked_in) ? a.asked_in : [], "Brain ID": note.id }); return values; }
  if (note.type === "meeting") { Object.assign(values, { Attendees: relationPages(a.attendees, workspace), Project: relationPages(a.projects, workspace), Area: relationPages(a.area === undefined ? [] : [a.area], workspace), "Brain Status": "Done", "Ingested At": dateOutput(a.created), "Brain ID": note.id }); return values; }
  if (note.type === "source") return sourceValues(note, workspace);
  common();
  if (note.type === "area") Object.assign(values, { Domain: relationPages(a.domain === undefined ? [] : [a.domain], workspace) });
  if (note.type === "domain") Object.assign(values, { Org: relationPages(a.org === undefined ? [] : [a.org], workspace) });
  if (note.type === "goal") Object.assign(values, { Why: a.why ?? null, Deadline: dateOutput(isRecord(a.facts) ? a.facts.deadline : undefined), Area: relationPages(a.area === undefined ? [] : [a.area], workspace) });
  if (note.type === "project") Object.assign(values, { "Key Facts": keyFactsText(a.facts, workspace), Area: relationPages(a.area === undefined ? [] : [a.area], workspace), Goal: relationPages(a.goal === undefined ? [] : [a.goal], workspace), Client: relationPages(a.client === undefined ? [] : [a.client], workspace), People: relationPages(a.people, workspace) });
  if (note.type === "person") Object.assign(values, { Role: isRecord(a.facts) ? a.facts.role ?? null : null, Org: relationPages(a.org === undefined ? [] : [a.org], workspace) });
  if (note.type === "reference") Object.assign(values, { Project: relationPages(a.projects, workspace), Area: relationPages(a.area === undefined ? [] : [a.area], workspace), Origin: ORIGIN_LABEL[String(a.origin ?? "part")] ?? null });
  const taskPage = note.type === "reference" ? keptTaskPage(note, workspace) : undefined;
  if (taskPage !== undefined) values.Task = [taskPage];
  return values;
}

function keptTaskPage(note: Note, workspace: Workspace): string | undefined {
  if (note.attributes.origin !== "whole" || !Array.isArray(note.attributes.sources)) return undefined;
  const source = workspace.get(String(note.attributes.sources[0]));
  if (source?.attributes.kind !== "task") return undefined;
  return /^notion:(.+)$/.exec(String(source.attributes.source_key ?? ""))?.[1];
}

function producedBy(note: Note, workspace: Workspace): Note[] {
  const sources = new Set([note.id, ...workspace.notes.filter((candidate) => candidate.type === "source" && candidate.attributes.attached_to === note.id).map((candidate) => candidate.id)]);
  return workspace.notes.filter((candidate) => ["decision", "question", "reference", "person"].includes(candidate.type) && !(candidate.type === "reference" && candidate.attributes.origin === "promoted") && Array.isArray(candidate.attributes.sources) && candidate.attributes.sources.some((id) => sources.has(String(id))));
}

function ownDay(source: Note): string | undefined {
  const day = /(?:^|\/)(\d{4}-\d{2}-\d{2})-[^/]*$/.exec(source.path)?.[1];
  return day === String(source.attributes.created) ? undefined : day;
}

function sourceValues(note: Note, workspace: Workspace): Record<string, unknown> {
  const produced = producedBy(note, workspace);
  const ids = (type: string) => produced.filter((candidate) => candidate.type === type).map((candidate) => candidate.id).sort(compareCodePoints);
  const projects = [...new Set(produced.flatMap((candidate) => Array.isArray(candidate.attributes.projects) ? candidate.attributes.projects.filter((id): id is string => typeof id === "string") : []))].sort(compareCodePoints);
  const areas = inboxAreas(note, workspace, produced).sort(compareCodePoints);
  const kind = note.attributes.checked_from !== undefined ? {} : { Kind: note.attributes.kind === "document" ? "File" : select(note.attributes.kind) };
  return { Name: note.attributes.title, ...kind, Summary: note.attributes.summary ?? null, ...(databaseIdFor(workspace, "documents") === "" ? {} : { Documents: relationPages(ids("reference"), workspace) }), People: relationPages(ids("person"), workspace), Project: relationPages(projects, workspace), Area: relationPages(areas, workspace), "Brain Status": "Done", "Brain ID": note.id };
}

function heldToRow(note: Note, name: string, encoded: unknown, published: Record<string, unknown>): unknown {
  if (name !== "Area" || (note.type !== "source" && note.type !== "reference") || !isRecord(encoded) || encoded.mode !== undefined) return encoded;
  return { ...encoded, expect: Array.isArray(published.Area) ? published.Area : [] };
}
function notionProperty(name: string, value: unknown, note: Note, workspace: Workspace, pending: Array<Record<string, unknown>>): unknown {
  const relation = ["Domain", "Area", "Goal", "Client", "People", "Org", "Project", "Documents", "Attendees"].includes(name);
  if (relation) {
    const sourceField: Record<string, string> = { Domain: "domain", Area: "area", Goal: "goal", Client: "client", People: "people", Org: "org", Project: "projects", Attendees: "attendees" };
    const raw = note.type === "source" ? sourceRelationIds(note, name, workspace) : note.attributes[sourceField[name] ?? ""];
    const missing = (Array.isArray(raw) ? raw : raw === undefined ? [] : [raw]).map(String).filter((id) => typeof workspace.get(id)?.attributes.notion !== "string" && !awaitsReview(workspace.get(id)));
    if (missing.length > 0) pending.push({ property: name, ids: missing });
    const replaced = note.type === "source" && name === "Area" && sourceMoved(note, workspace);
    const mode = (note.type === "meeting" || note.type === "source") ? (["Project", "Area"].includes(name) ? (replaced ? undefined : "if_empty") : note.type === "meeting" ? "add" : undefined) : undefined;
    return { type: "relation", value: Array.isArray(value) ? value : [], ...(mode === undefined ? {} : { mode }) };
  }
  if (name === staysEnglish("Source Meeting")) {
    const meeting = typeof note.attributes.source === "string" ? workspace.get(note.attributes.source) : undefined;
    if (meeting?.type === "meeting" && typeof meeting.attributes.notion !== "string") pending.push({ property: name, ids: [meeting.id] });
    return { type: "relation", value: Array.isArray(value) ? value : [] };
  }
  if (name === "Asked in" || name === "Ask" || name === "Task") return { type: "relation", value: Array.isArray(value) ? value : [] };
  if (name === staysEnglish("About Page")) return { type: "url", value };
  if (name === "Kind" && note.type === "source") return { type: "select", value, mode: "if_empty" };
  if (["Lifecycle", "Kind", "State", "Brain Status", "Status", "Origin"].includes(name)) return { type: "select", value };
  if (name === "Archived") return { type: "checkbox", value };
  if (name === "Last Synced" || name === "Deadline" || name === "Ingested At") return { type: "date", value };
  return { type: name === "Name" ? "title" : "rich_text", value };
}
function sourceRelationIds(note: Note, name: string, workspace: Workspace): string[] {
  const produced = producedBy(note, workspace);
  if (name === "Documents") return produced.filter((candidate) => candidate.type === "reference").map((candidate) => candidate.id);
  if (name === "People") return produced.filter((candidate) => candidate.type === "person").map((candidate) => candidate.id);
  const projects = [...new Set(produced.flatMap((candidate) => Array.isArray(candidate.attributes.projects) ? candidate.attributes.projects.filter((id): id is string => typeof id === "string") : []))];
  if (name === "Project") return projects;
  if (name === "Area") return inboxAreas(note, workspace, produced);
  return [];
}
function inboxAreas(note: Note, workspace: Workspace, produced: Note[]): string[] {
  if (sourceMoved(note, workspace) && typeof note.attributes.area === "string") return [note.attributes.area];
  const projects = [...new Set(produced.flatMap((candidate) => Array.isArray(candidate.attributes.projects) ? candidate.attributes.projects.filter((id): id is string => typeof id === "string") : []))];
  const published = isRecord(note.attributes.notion_published) ? note.attributes.notion_published.Area : undefined;
  const hasOne = Array.isArray(published) && published.length > 0;
  const areas = [...new Set([...produced.map((candidate) => candidate.attributes.area).filter((id): id is string => typeof id === "string"), ...projects.flatMap((id) => { const area = workspace.get(id)?.attributes.area; return typeof area === "string" ? [area] : []; })])];
  return hasOne ? areas : areas.filter((id) => areaInUse(workspace, id).area !== undefined);
}
function sourceMoved(note: Note, workspace: Workspace): boolean {
  if (note.type !== "source") return false;
  return workspace.notes.some((proposal) => {
    const a = proposal.attributes;
    if (proposal.type !== "proposal" || a.kind !== "set_field" || a.field !== "area" || a.status !== "applied" || typeof a.target !== "string") return false;
    const target = workspace.get(a.target);
    return target !== undefined && (target.id === note.id || areaGroup(workspace, target).some((member) => member.id === note.id));
  });
}
export function renderedContent(note: Note, workspace: Workspace): Rendered {
  return isWeekly(note) ? inLanguage(writtenIn(note.body), () => contentOf(note, workspace)) : isKeyContextPage(note) ? inLanguage(pageWrittenIn(note), () => contentOf(note, workspace)) : inSpaceLanguage(workspace.config, () => contentOf(note, workspace));
}
export const contentHash = (note: Note, workspace: Workspace): string | undefined => contentOf(note, workspace).hash;
interface Rendered { body: string | null; sections: Record<string, string> | null; hash?: string; before?: string }
function contentOf(note: Note, workspace: Workspace): Rendered {
  const section = (view: Note | undefined, base: Note): string => view !== undefined && publishState(workspace).withheld.has(view.id) ? (outbound(workspace).resting.has(view.id) ? pageTexts().out_of_date : pageTexts().withheld) : notionMarkdown(generatedBlock(view?.body ?? ""), base, workspace, { draftsUnlinked: true });
  if (note.type === "area") {
    const brief = workspace.notes.find((x) => x.type === "view" && x.attributes.view_kind === "area_brief" && x.attributes.area === note.id); if (brief === undefined) return { body: null, sections: null };
    const read = workspace.notes.find((x) => x.path === areaReadPath(note) && x.type === "view" && x.attributes.view_kind === "area_read" && x.attributes.area === note.id && !publishState(workspace).withheld.has(x.id));
    const facts = section(brief, brief);
    const sections = { "Area brain brief": read === undefined ? facts : `${notionMarkdown(readMarkdown(read), read, workspace, { draftsUnlinked: true })}\n\n${facts}` };
    return { body: null, sections, hash: hash(JSON.stringify(sections)) };
  }
  if (note.type === "source") { if (!hasInboxBody(note)) return { body: null, sections: null }; const body = digestBody(note); return { body, sections: null, hash: hash(body) }; }
  if (isReport(note)) { const label = publishState(workspace).withheld.has(note.id) || outbound(workspace).resting.has(note.id) ? null : freshnessLabel(reportFreshness(note, workspace.notes)); const prose = notionMarkdown(note.body.replace(/^\n+/, ""), note, workspace); const body = label === null ? prose : `${label}\n\n${prose}`; return { body, sections: null, hash: hash(body) }; }
  if (isKeyContextPage(note)) { const body = notionMarkdown(withRefreshedLine(note), note, workspace); return { body, sections: null, hash: hash(body) }; }
  if (isWeekly(note)) { const body = weeklyMarkdown(note, workspace); return { body, sections: null, hash: hash(body), before: hash(weeklyMarkdown(note, workspace, undefined, false)) }; }
  if (note.type === "reference" && note.attributes.origin === "whole") {
    const rows = note.body.split("\n"); const at = rows.indexOf(FROM_THE_BRAIN_MARKER);
    const above = at < 0 ? note : { ...note, body: rows.slice(0, at).join("\n") };
    const text = wholeDocumentMarkdown(above, workspace.notes, (id) => workspace.get(id));
    const tail = at < 0 ? "" : `\n${notionMarkdown(rows.slice(at + 1).join("\n"), note, workspace)}`;
    const source = Array.isArray(note.attributes.sources) ? workspace.get(String(note.attributes.sources[0])) : undefined;
    if (!isPdfSource(source)) return { body: text + tail, sections: null, hash: hash(text + tail) };
    const body = pdfDocumentMarkdown(text, source!.attributes.converter, tail);
    return { body, sections: null, hash: hash(body), before: hash(text + tail) };
  }
  if (note.type === "reference") { const body = notionMarkdown(note.body, note, workspace); return { body, sections: null, hash: hash(body) }; } if (note.type === "project") { const brief = workspace.notes.find((x) => x.path === `${note.path.slice(0, note.path.lastIndexOf("/"))}/brief.md`); const log = workspace.notes.find((x) => x.path === `${note.path.slice(0, note.path.lastIndexOf("/"))}/decision-log.md`); const sections = { "Project brief": section(brief, note), "Decision log": section(log, note) }; return { body: null, sections, hash: hash(JSON.stringify(sections)) }; } return { body: null, sections: null }; }
export const briefSectionSent = (view: Note, workspace: Workspace): string => notionMarkdown(view.attributes.view_kind === "area_read" ? readMarkdown(view) : generatedBlock(view.body), view, workspace, { draftsUnlinked: true });
function generatedBlock(body: string): string { const start = body.indexOf("<!-- @generated:start -->"); const end = body.indexOf("<!-- @generated:end -->"); return start >= 0 && end > start ? body.slice(start + "<!-- @generated:start -->".length, end).trim() : body.trim(); }
const REVIEWED_ONLY_TYPES = new Set(["reference"]);
const NOTION_PAGE_URL = /^https:\/\/www\.notion\.so\/[0-9a-f]{32}$/i;
function notionMarkdown(body: string, source: Note, workspace: Workspace, options: { draftsUnlinked?: boolean } = {}): string { const fromFolder = source.path.includes("/") ? source.path.slice(0, source.path.lastIndexOf("/")) : ""; return body.replace(/\^\[(inferred|ambiguous)\]/g, (_, kind) => kind === "inferred" ? pageTexts().inferred : pageTexts().ambiguous).replace(/\[([^\]]+)\]\(([^)]+)\)/g, (all, title, link) => { if (options.draftsUnlinked === true && NOTION_PAGE_URL.test(link)) return all; const targetPath = normalizeRelative(fromFolder, link); const target = workspace.notes.find((note) => note.path === targetPath); return typeof target?.attributes.notion === "string" && !NO_DATABASE_TYPES.has(target.type) && !(options.draftsUnlinked === true && target.attributes.lifecycle === "draft" && REVIEWED_ONLY_TYPES.has(target.type)) ? `[${title}](https://www.notion.so/${target.attributes.notion.replaceAll("-", "")})` : title; }); }
function normalizeRelative(folder: string, link: string): string { const parts = `${folder}/${link}`.split("/"); const out: string[] = []; for (const part of parts) { if (part === "" || part === ".") continue; if (part === "..") out.pop(); else out.push(part); } return out.join("/"); }
function hash(value: string): string { return `sha256:${createHash("sha256").update(value).digest("hex")}`; }
function relationPages(value: unknown, workspace: Workspace): string[] { return publishedPages(value, workspace); }
export const labelOf = (value: unknown): unknown => select(value);
function select(value: unknown): unknown { return typeof value === "string" ? value.split("_").map((word) => word[0]?.toUpperCase() + word.slice(1)).join(" ") : value ?? null; }
function dateOutput(value: unknown): unknown { return typeof value === "string" && /^\d{4}-\d{2}$/.test(value) ? { start: `${value}-01`, end: null } : typeof value === "string" ? { start: value, end: null } : null; }
function keyFactsText(value: unknown, workspace: Workspace): string { if (!isRecord(value)) return ""; return Object.keys(value).sort(compareCodePoints).map((key) => `${factLabel(key)}: ${personTitle(value[key], workspace)}`).join(" · "); }
function personTitle(value: unknown, workspace: Workspace): unknown { return typeof value === "string" && workspace.get(value)?.type === "person" ? shownTitle(workspace, workspace.get(value)!) : value; }

export function isReport(note: Note): boolean { return note.type === "view" && note.attributes.view_kind === "report"; }
export function isWeekly(note: Note): boolean { return note.type === "view" && note.attributes.view_kind === "weekly_review"; }
const ITEM_LINE = /^- \[[ xX]\] ([ACU]\d+) · /;
const YOUR_WEEK = new RegExp(`^## ${readPattern(WEEKLY.your_week)}\\s*$`, "m");
function withoutProse(body: string): string {
  return inLanguage(writtenIn(body), () => {
    const { withheld, moved } = weeklyTexts().week;
    const movedLine = moved("\u0000", 0, 0).split("\u0000")[0]!;
    const waiting = spellings(WEEKLY.waiting_for_you).map((name) => `**${name}:**`);
    const actions = spellings(WEEKLY.actions).map((name) => `**${name}**`);
    const blocks = body.replace(/^\n+/, "").split(/^(?=## )/m);
    const sections = blocks.filter((block) => block.startsWith("## "));
    const header = blocks.find((block) => !block.startsWith("## ")) ?? "";
    const week = sections.find((section) => YOUR_WEEK.test(section));
    const stays = (line: string): boolean => ITEM_LINE.test(line) || line.startsWith(movedLine) || actions.includes(line.trimEnd());
    const lines = week?.split("\n") ?? [];
    const parts = [[...(week === undefined ? [] : [lines[0]!]), withheld], lines.filter(stays), lines.filter((line) => waiting.some((start) => line.startsWith(start)))];
    const rest = sections.filter((section) => section !== week && (CLEAN_UP_HEADING.test(section) || WEEKLY_DECISIONS.test(section)));
    return `${header}${parts.filter((part) => part.length > 0).map((part) => part.join("\n")).join("\n\n")}\n\n${rest.join("")}`;
  });
}
function weeklyHistory(note: Note): boolean { return isWeekly(note) && isRecord(note.attributes.notion_published) && Object.hasOwn(note.attributes.notion_published, "Origin"); }
export function weeklyRowName(note: Note): string {
  const monday = /^reports\/(\d{4}-\d{2}-\d{2})-weekly-review\.md$/.exec(note.path)?.[1];
  return monday === undefined ? String(note.attributes.title) : inLanguage(writtenIn(note.body), () => weeklyTexts().row_name(dayMonthYear(monday)));
}
const WEEKLY_DECISIONS = new RegExp(`${staysEnglish("^## What needs your decision$")}|${CLEAN_UP_HEADING.source}`, "m");
function weeklyProposals(note: Note, workspace: Workspace): Note[] {
  const section = note.body.split(WEEKLY_DECISIONS)[1] ?? "";
  return weeklyLinks(section, workspace);
}
function weeklyLinks(text: string, workspace: Workspace): Note[] {
  return [...text.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => workspace.notes.find((candidate) => candidate.path === normalizeRelative("reports", match[1]!))).filter((target): target is Note => target?.type === "proposal");
}
function weeklyRow(note: Note, workspace: Workspace): { week: string; slots: Record<string, RowSlot>; expectations: Record<string, ExpectationSlot> } | null {
  if (!CLEAN_UP_HEADING.test(note.body)) return null;
  let state: ReturnType<typeof readState>;
  try { state = readState(workspace.root); } catch { return null; }
  const week = String(note.attributes.week ?? "");
  const entry = state?.weeks[week];
  return entry?.row === undefined || entry.report !== note.id ? null : { week, slots: entry.row, expectations: entry.expectations ?? {} };
}
function weeklyRowShown(note: Note, workspace: Workspace): ReturnType<typeof weeklyRow> {
  const row = weeklyRow(note, workspace);
  if (row !== null || !publishState(workspace).withoutProse.has(note.id)) return row;
  const slots = Object.fromEntries(note.body.split("\n").flatMap((line) => {
    const label = ITEM_LINE.exec(line)?.[1];
    return label === undefined ? [] : [[label, { proposal: weeklyLinks(line, workspace)[0]?.id ?? "", base: [] }]];
  }));
  return Object.keys(slots).length === 0 ? null : { week: String(note.attributes.week), slots, expectations: {} };
}
function stillAsked(slot: ExpectationSlot, workspace: Workspace): boolean {
  const question = workspace.get(slot.question);
  return slot.handled === undefined && followsTask(question, slot.task) && openQuestion(question);
}
function weeklyDecided(note: Note, workspace: Workspace): boolean {
  const row = weeklyRow(note, workspace);
  if (row !== null) {
    const asked = Object.values(row.expectations).some((slot) => stillAsked(slot, workspace));
    return !asked && Object.entries(row.slots).filter(([label]) => !label.startsWith("U")).every(([, slot]) => {
      const a = workspace.get(slot.proposal)?.attributes;
      return a === undefined || ["applied", "rejected", "closed"].includes(String(a.status)) || a.weekly !== row.week;
    });
  }
  return weeklyProposals(note, workspace).every((proposal) => ["applied", "closed", ...(CLEAN_UP_HEADING.test(note.body) ? ["rejected"] : [])].includes(String(proposal.attributes.status)));
}
const SHOW_THE_CHANGE_LINK = new RegExp(` · \\[${readPattern(WEEKLY.show_the_change)}\\]\\([^)]*\\)$`);
function weeklyMarkdown(note: Note, workspace: Workspace, state?: ReadonlyMap<string, { ticked: boolean; note: string }>, settles = true): string {
  return inLanguage(writtenIn(note.body), () => weeklyRowMarkdown(note, workspace, state, settles));
}
function weeklyRowMarkdown(note: Note, workspace: Workspace, state: ReadonlyMap<string, { ticked: boolean; note: string }> | undefined, settles: boolean): string {
  const say = weeklyTexts().item;
  const notion = notionNames(workspace.config);
  const links = (text: string) => text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (all, title: string, link: string) => {
    if (/^https:\/\//.test(link)) return all;
    const target = workspace.notes.find((candidate) => candidate.path === normalizeRelative("reports", link));
    if (target?.type === "proposal") return say.decide_in_session;
    const page = typeof target?.attributes.notion === "string" ? target.attributes.notion : undefined;
    return page === undefined ? title : `[${title}](https://www.notion.so/${page.replaceAll("-", "")})`;
  });
  const body = note.body.replace(/^\n+/, "");
  const row = weeklyRowShown(note, workspace);
  const { context, withoutProse: older } = publishState(workspace);
  const readOf = (id: string | undefined): ShownProposal | undefined => { const proposal = id === undefined ? undefined : workspace.get(id); return proposal?.type === "proposal" ? shownProposal(proposal, workspace, context) : undefined; };
  const names = shownNames(workspace);
  const words = ({ held, attributes }: ShownProposal): string => (held ? heldItem() : changeText(attributes, (id) => names.get(id), [...names.values()], notion));
  if (row === null) {
    const rewritten = (line: string) => weeklyLinks(line, workspace).map((proposal) => readOf(proposal.id)!).find((read) => read.rewritten);
    if (!body.split("\n").some((line) => rewritten(line) !== undefined)) return links(body);
    return body.split("\n").map((line) => {
      const read = rewritten(line);
      return read === undefined ? links(line) : `${/^\s*(?:(?:[-*]|\d+\.)\s+(?:\[[ x]\]\s+)?)?/.exec(line)![0]}${words(read)} · ${say.decide_in_session}`;
    }).join("\n");
  }
  const { one_action, action } = weeklyTexts().week;
  const openingLine = (line: string): string | undefined => {
    const label = ACTION_LINE.exec(line)?.[1];
    if (label === undefined) return undefined;
    const ending = settles ? actionEnding(label, row, workspace) : null;
    if (ending === null) return withATick(line, label, workspace);
    if (ending === "answered") return action.answered(line.replace(action.answer("", label), ""));
    return one_action(action[ending](`${label} · ${words(readOf(row.slots[label]!.proposal)!)}`));
  };
  return body.split("\n").flatMap((line) => {
    const todo = /^- \[ \] ([ACU]\d+) · (.*)$/.exec(line);
    if (todo === null) return [links(openingLine(line) ?? line)];
    const [, label, rest] = todo as unknown as [string, string, string];
    const read = state?.get(label);
    const proposal = readOf(row.slots[label]?.proposal);
    const question = workspace.get(row.expectations[label]?.question ?? "");
    const known = proposal !== undefined || (question !== undefined && nothingRestricted(question, context));
    const text = proposal?.rewritten === true ? rewrittenItem(label, proposal, words) : older.has(note.id) && !known ? say.not_shown : rest.replace(SHOW_THE_CHANGE_LINK, "");
    const head = `- [${read?.ticked === true ? "x" : " "}] ${label} · ${links(text)}`;
    if (label.startsWith("U")) return [head];
    const yourNote = say.your_note(read?.note ?? "").trimEnd();
    if (label.startsWith("A")) return [head, yourNote];
    const change = proposal === undefined ? [] : showTheChange(workspace.get(proposal.id)!, workspace);
    return [head, "\t<details>", say.toggle, ...change.map((entry) => `\t\t${entry}`), "\t</details>", yourNote];
  }).join("\n");
}
const ROW_TEXT = "@row_text";
type WeeklyRow = NonNullable<ReturnType<typeof weeklyRow>>;

function actionEnding(label: string, row: WeeklyRow, workspace: Workspace): "done" | "left" | "answered" | null {
  const asked = row.expectations[label];
  if (asked !== undefined) return stillAsked(asked, workspace) ? null : "answered";
  const status = String(workspace.get(row.slots[label]?.proposal ?? "")?.attributes.status);
  return status === "applied" ? "done" : ["rejected", "closed"].includes(status) ? "left" : null;
}

function withATick(line: string, label: string, workspace: Workspace): string {
  const { action } = weeklyTexts().week;
  const sessionOnly = action.now("", label);
  const space = spaceLanguage(workspace.config);
  return line.endsWith(sessionOnly) ? action.row(line.slice(0, -sessionOnly.length), label, propertyName(space, "inbox", "Brain Status"), optionShown(space, "inbox", "Brain Status", "Ready")) : line;
}

function openingChange(note: Note, workspace: Workspace): OpeningChange | null {
  const row = weeklyRowShown(note, workspace);
  const written = note.body.split("\n").find((line) => ACTION_LINE.test(line));
  const label = written === undefined ? undefined : ACTION_LINE.exec(written)![1]!;
  const ending = row === null || label === undefined ? null : actionEnding(label, row, workspace);
  if (ending === null) return null;
  const { action } = weeklyTexts().week;
  const line = withATick(written!, label!, workspace);
  const at = Math.max(...[action.row("", label!, "\0", "\0").split("\0")[0]!, action.answer("", label!)].map((ways) => line.lastIndexOf(ways)));
  return at < 0 ? null : { old: line.slice(at), new: action[ending]("") };
}

const EXCLUDED = "excluded";
const ROW_LINES = "@lines";
const CARRIED = "@carried";
type RowText = ReturnType<typeof rowText>;
const publishedOf = (note: Note): Record<string, unknown> => isRecord(note.attributes.notion_published) ? note.attributes.notion_published : {};
const writtenWhole = (row: RowText, published: Record<string, unknown>): boolean => row.text === null || published[ROW_TEXT] === EXCLUDED;
const sameRow = (row: RowText, content: Rendered, published: Record<string, unknown>): boolean => Object.hasOwn(published, ROW_TEXT) ? [row.text, row.before].includes(String(published[ROW_TEXT])) : content.before === published["@content"];
const openingDue = (row: RowText, published: Record<string, unknown>): OpeningChange | null => published[ROW_TEXT] === row.text ? null : row.opening;

export function withoutExcluded(note: Note, workspace: Workspace): Record<string, unknown> {
  const { workspace: shared } = outbound(workspace);
  if (typeof note.attributes.notion !== "string" || weeklyHistory(note) || !writtenWhole(rowText(publishable(shared, note), shared), publishedOf(note))) return {};
  return { notion_published: { ...publishedOf(note), [ROW_TEXT]: EXCLUDED } };
}

export interface MovedItem { proposal: string; label: string; from: { report: string; page: string; label: string; name: string } }

function movedHere(note: Note, workspace: Workspace): MovedItem[] {
  const published = publishedOf(note);
  const row = weeklyRow(note, workspace);
  if (row === null || (typeof note.attributes.notion === "string" && !Object.hasOwn(published, ROW_LINES) && !Object.hasOwn(published, CARRIED))) return [];
  const done = new Set(String(published[CARRIED] ?? "").split(" "));
  const earlier = Object.entries(readState(workspace.root)?.weeks ?? {}).filter(([week]) => week < row.week).sort(([a], [b]) => (a < b ? 1 : -1));
  return Object.entries(row.slots).filter(([label, slot]) => !label.startsWith("U") && !done.has(slot.proposal)).flatMap(([label, { proposal }]) => {
    for (const [, entry] of earlier) {
      const was = Object.entries(entry.row ?? {}).find(([own, slot]) => !own.startsWith("U") && slot.proposal === proposal)?.[0];
      const report = was === undefined ? undefined : workspace.get(entry.report);
      if (was === undefined || report === undefined || typeof report.attributes.notion !== "string" || weeklyHistory(report)) continue;
      return writtenWhole(rowText(publishable(workspace, report), workspace), publishedOf(report)) ? [] : [{ proposal, label, from: { report: report.id, page: report.attributes.notion, label: was, name: weeklyRowName(report) } }];
    }
    return [];
  });
}

export interface RowToWrite { page: string; body: string; hash: string; text: string; same: boolean; opening: OpeningChange | null; moved: MovedItem[]; carried: string }

export function rowToWrite(workspace: Workspace, note: Note): RowToWrite | "none" | "whole" {
  const { workspace: shared, local, resting } = outbound(workspace);
  const page = note.attributes.notion;
  if (!isWeekly(note) || typeof page !== "string" || weeklyHistory(note) || local.has(note.id) || resting.has(note.id)) return "none";
  const form = publishable(shared, note);
  const row = rowText(form, shared);
  const published = publishedOf(note);
  if (writtenWhole(row, published)) return "whole";
  const content = renderedContent(form, shared);
  const same = sameRow(row, content, published);
  const moved = movedHere(note, shared);
  const carried = [...new Set([...String(published[CARRIED] ?? "").split(" ").filter(Boolean), ...moved.map(({ proposal }) => proposal)])].join(" ");
  return { page, body: weeklyMarkdown(form, workspace), hash: content.hash!, text: row.text!, same, opening: same ? openingDue(row, published) : null, moved, carried };
}

export function rowsFirst(workspace: Workspace, note: Note): Note[] {
  const { workspace: shared } = outbound(workspace);
  const weeks = Object.entries(readState(workspace.root)?.weeks ?? {}).sort(([a], [b]) => (a < b ? -1 : 1));
  const own = String(note.attributes.week);
  return weeks.flatMap(([week, { report }], at) => {
    const other = shared.get(report);
    if (other === undefined || other.id === note.id || !isWeekly(other)) return [];
    const moved = movedHere(other, shared);
    if (moved.length === 0 || !(week < own || moved.some(({ from }) => from.report === note.id))) return [];
    const has = typeof other.attributes.notion === "string";
    if (!has && at < weeks.length - 1) return [];
    return has && typeof rowToWrite(workspace, other) === "string" ? [] : [other];
  });
}

export const rowTexts = (workspace: Workspace, note: Note, bodies: readonly string[]): string[] => bodies.flatMap((body) => [false, true].map((settles) => weeklyMarkdown({ ...note, body }, workspace, undefined, settles)));

function rowText(note: Note, workspace: Workspace): { text: string | null; before: string; opening: OpeningChange | null } {
  const proposals = [...weeklyLinks(note.body, workspace).map(({ id }) => id), ...Object.values(weeklyRow(note, workspace)?.slots ?? {}).map(({ proposal }) => proposal)];
  const state = publishState(workspace);
  const rewritten = proposals.some((id) => { const proposal = workspace.get(id); return proposal?.type === "proposal" && shownProposal(proposal, workspace, state.context).rewritten; });
  const opening = inLanguage(writtenIn(note.body), () => openingChange(note, workspace));
  const before = hash(note.body);
  return { text: rewritten || state.withheld.has(note.id) ? null : opening === null ? before : hash(`${note.body}\n${opening.new}`), before, opening };
}

const notesByName = new WeakMap<Workspace, Map<string, Note>>();
function shownNames(workspace: Workspace): Map<string, Note> {
  let names = notesByName.get(workspace);
  if (names === undefined) { names = new Map(namedNotes(workspace.notes, publishState(workspace).context).map((note) => [note.id, note])); notesByName.set(workspace, names); }
  return names;
}

function rewrittenItem(label: string, proposal: ShownProposal, words: (proposal: ShownProposal) => string): string {
  const say = weeklyTexts().item;
  const what = words(proposal);
  if (label.startsWith("U")) return say.undone(proposal.held ? what : String(proposal.attributes.title));
  if (proposal.held) return what;
  const why = typeof proposal.attributes.why === "string" ? ` (${proposal.attributes.why.split("\n")[0]!.replace(/\.$/, "")})` : "";
  return label.startsWith("A") ? `${what}${why}` : say.advised(what);
}

export function showTheChange(proposal: Note, workspace: Workspace): string[] {
  const read = shownProposal(proposal, workspace, publishState(workspace).context);
  if (read.held) return [heldItem()];
  const say = weeklyTexts().shown;
  const notion = notionNames(workspace.config);
  const a = read.attributes;
  const names = shownNames(workspace);
  const get = (id: string) => names.get(id);
  const title = (id: unknown) => String(get(String(id))?.attributes.title ?? id);
  const inputTitle = (source: unknown) => { const input = get(String(source)) ?? [...names.values()].find((note) => note.type === "source" && note.attributes.source_key === source); return String(input?.attributes.title ?? say.another_input); };
  const shown = (value: unknown) => (typeof value === "string" && workspace.get(value) !== undefined ? title(value) : value === undefined ? say.nothing : typeof value === "string" ? value : JSON.stringify(value));
  switch (a.kind) {
    case "update_fact": {
      const input = typeof a.source === "string" ? get(a.source) : undefined;
      const date = input === undefined ? "" : String(input.attributes.date ?? input.attributes.captured ?? input.attributes.created ?? "").slice(0, 10);
      const contested = Array.isArray(a.before) ? a.before.filter(isRecord) : undefined;
      const before = contested === undefined ? shown(a.before) : say.or(contested.map((entry) => `${String(entry.value)} (${inputTitle(entry.source)})`));
      const settles = contested === undefined ? [] : [say.settles(shown(a.after)), ...(Array.isArray(a.withheld) && a.withheld.includes("before") ? [say.excluded] : [])];
      return [`${String(a.field).replace(/^facts\./, "")}: ${before} → ${shown(a.after)}`, ...(typeof a.expires === "string" ? [say.until(dayMonthYear(a.expires))] : []), ...settles, ...(input === undefined ? [] : [say.from(String(input.attributes.title ?? input.id), date)])];
    }
    case "add_to_note": return [say.adds(title(a.target), typeof a.section === "string" ? a.section : undefined), ...String(a.content ?? "").split("\n").filter((line) => line.trim() !== "")];
    case "merge": {
      const x = get(String(a.target));
      const y = get(String(a.merge_into));
      const facts = Object.keys(isRecord(x?.attributes.facts) ? x!.attributes.facts : {}).filter((key) => !(isRecord(y?.attributes.facts) && Object.hasOwn(y!.attributes.facts, key)));
      const aliases = [x?.attributes.title, ...(Array.isArray(x?.attributes.aliases) ? x!.attributes.aliases : [])].filter((alias) => typeof alias === "string") as string[];
      const moving = workspace.notes.filter((other) => other.id !== x?.id && other.id !== y?.id && other.type !== "proposal" && other.type !== "view" && other.type !== "source" && referencedIds(other.attributes).includes(String(a.target))).length;
      return [say.merges(title(a.target), title(a.merge_into)), say.brings(aliases.join(", "), facts.join(", ")), say.links(moving)];
    }
    case "set_field": return [`${String(a.field)}: ${shown(a.before)} → ${shown(a.after)}`];
    case "notion_change": {
      const property = String(a.property);
      const database = String(a.database);
      const value = (held: unknown) => notionValueWords(property, held, [...names.values()], (text) => notion.value(database, property, text));
      return [`${notion.property(database, property)}: ${value(a.value_before)} → ${value(a.value_after)}`];
    }
    case "new_task": return [say.new_task(String(a.task_title), title(a.target))];
    case "new_item": return [say.new_item(String(isRecord(a.note) ? a.note.title : a.title), isRecord(a.note) && typeof a.note.summary === "string" ? a.note.summary : undefined)];
    case "archive_draft": {
      const target = get(String(a.target));
      const created = String(target?.attributes.created ?? "").slice(0, 10);
      const days = created === "" ? null : Math.floor((Date.parse(String(proposal.attributes.created ?? created)) - Date.parse(created)) / 86_400_000);
      return [say.archive(title(a.target), days)];
    }
    case "fix_structure": return typeof a.line_before === "string" ? [say.before(a.line_before), say.after(String(a.line_after))] : [`${String(a.field)}: ${shown(a.before)} → ${shown(a.after)}`];
    default: return [changeText(a, get, [...names.values()], notion)];
  }
}

export function codeSpan(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  const pad = text.startsWith("`") || text.endsWith("`") ? " " : "";
  return `${fence}${pad}${text}${pad}${fence}`;
}

function digestBody(note: Note): string {
  const a = note.attributes;
  const origin = typeof a.file_name === "string" ? codeSpan(a.file_name) : typeof a.source_key === "string" && a.source_key.startsWith("url:") ? a.source_key.slice(4) : pageTexts().pasted;
  const date = typeof a.captured === "string" ? a.captured.slice(0, 10) : "";
  const fileDate = /^sources\/[^/]+\/(\d{4}-\d{2}-\d{2})-/.exec(note.path)?.[1] ?? date;
  const parts = splitParts(note.body);
  const words = note.body.split(/\s+/).filter((word) => word !== "").length;
  const line = pageTexts().digest(String(select(a.kind)), origin, fileDate, words, parts.kind === "slides" ? parts.parts.length : null);
  return [line, typeof a.summary === "string" ? a.summary : undefined, typeof a.digest === "string" ? a.digest.replace(/\n+$/, "") : undefined].filter((part) => part !== undefined).join("\n\n");
}

interface TaskPayloads { items: Array<Record<string, unknown>>; warnings: Array<{ code: string; message: string }> }

function putArea(workspace: Workspace, put: (key: string, type: string, value: unknown) => void, config: { properties: Record<string, string> }, found: NewTaskArea, warnings: TaskPayloads["warnings"], index: number, title: string, pending: Array<Record<string, unknown>>): void {
  if (typeof config.properties.area !== "string" || config.properties.area === "") return;
  if (found.unset !== undefined) {
    const why = found.unset === "ARCHIVED_AREA" ? staysEnglish("its Area is archived") : staysEnglish("its Projects are in different Areas");
    warnings.push({ code: "TASK_AREA_NOT_SET", message: staysEnglish(`Item ${index + 1} "${title}": ${why}, so no Area is set (cli §5.14.5)`) });
  }
  if (found.area === undefined) return;
  const pages = publishedPages([found.area], workspace);
  if (pages.length > 0) put("area", "relation", pages);
  else if (workspace.get(found.area) !== undefined) pending.push({ property: config.properties.area, ids: [found.area] });
}

function putMeeting(put: (key: string, type: string, value: unknown) => void, config: { properties: Record<string, string> }, meeting: Note, pending: Array<Record<string, unknown>>): void {
  const page = meeting.attributes.notion;
  const key = typeof config.properties.meeting === "string" && config.properties.meeting !== "" ? "meeting" : "meeting_url";
  const property = config.properties[key];
  if (typeof property !== "string" || property === "") return;
  if (typeof page !== "string") pending.push({ property, ids: [meeting.id] });
  else if (key === "meeting") put(key, "relation", [page]);
  else put(key, "url", `https://www.notion.so/${page.replaceAll("-", "")}`);
}

function putOwner(workspace: Workspace, put: (key: string, type: string, value: unknown) => void, config: { properties: Record<string, string>; owner_type: "person_name" | "relation" }, item: Record<string, unknown>, index: number, waiting: boolean, sendName: boolean, pending: Array<Record<string, unknown>>, warnings: TaskPayloads["warnings"]): void {
  let person: Note | undefined;
  if (item.owner_person !== undefined) {
    const pointer = staysEnglish(`/items/${index}/owner_person`);
    if (typeof item.owner_person !== "string") throw new BrainError("INPUT_INVALID", "owner_person is a person id", [{ pointer, message: "must be a per- id" }]);
    person = workspace.get(item.owner_person);
    if (person === undefined) throw new BrainError("UNKNOWN_ID", `No note with id ${item.owner_person}`, [{ pointer, message: "does not exist" }]);
    if (person.type !== "person") throw new BrainError("INPUT_INVALID", `${person.id} is not a person`, [{ pointer, message: `is a ${person.type}, not a person` }]);
  }
  if (config.owner_type !== "relation") { if (sendName) put("owner", "person_name", item.owner); return; }
  if (!waiting) return;
  const property = config.properties.owner;
  if (typeof property !== "string" || property === "") return;
  if (person === undefined) {
    if (typeof item.owner === "string" && item.owner.trim() !== "") warnings.push({ code: "TASK_OWNER_NOT_SET", message: staysEnglish(`Item ${index + 1} "${String(item.title)}": ${item.owner} matched no one person, so People is empty (cli §5.14.5)`) });
    return;
  }
  if (typeof person.attributes.notion === "string") put("owner", "relation", [person.attributes.notion]);
  else pending.push({ property, ids: [person.id] });
}

const PULLED_TASK_BOUND = 3;

function checkTaskBound(target: Note | undefined, items: number, asked: boolean): void {
  const pulled = target?.type === "source" && target.attributes.pulled_by !== undefined;
  if (asked && target !== undefined && !pulled) throw new BrainError("USAGE", "--asked goes only with --source naming a pulled source (pulled_by)");
  if (asked || !pulled) return;
  const total = items + (Array.isArray(target.attributes.tasks) ? target.attributes.tasks.length : 0);
  if (total > PULLED_TASK_BOUND) throw new BrainError("TASK_BOUND", `${target.id} would have ${total} tasks: at most ${PULLED_TASK_BOUND} come from one pulled source unless you choose them (--asked)`, { source: target.id, items: total, bound: PULLED_TASK_BOUND });
}

function taskWorkspace(brain: Workspace, targetId: string | undefined, input: unknown): Workspace {
  const { workspace, local } = outbound(brain);
  if (local.none) return workspace;
  if (local.has(targetId)) throw new BrainError("INPUT_INVALID", `${targetId} stays on your computer (reach: local), so no task in Notion is made from it: one you want anyway is a --direct task, in your words`);
  const items = isRecord(input) && Array.isArray(input.items) ? input.items : [];
  assertNoProblems(items.flatMap((item, index) => (isRecord(item) ? namingLocal(local, item, `/items/${index}`) : [])));
  return workspace;
}

export function renderTasks(brain: Workspace, targetId: string | undefined, input: unknown, asked = false): TaskPayloads {
  if (!isRecord(input) || !Array.isArray(input.items)) throw new BrainError("INPUT_INVALID", "tasks input needs an items list");
  const workspace = taskWorkspace(brain, targetId, input);
  if (targetId === undefined) return renderDirectTasks(workspace, input.items);
  const config = tasksConfig(workspace); const target = workspace.get(targetId); const sourceMode = target?.type === "source";
  if (target === undefined) throw new BrainError("UNKNOWN_ID", `No meeting or source has id ${targetId}`);
  if (target.type !== "meeting" && !sourceMode) throw new BrainError("INPUT_INVALID", `${targetId} is not a meeting or source`);
  if (sourceMode && target.attributes.kind === undefined) throw new BrainError("INPUT_INVALID", "minutes sources use their meeting for tasks");
  checkTaskBound(target, input.items.length, asked);
  const followUps = new Set<string>(); const warnings: TaskPayloads["warnings"] = [];
  const tasks = input.items.map((item, index) => {
    if (!isRecord(item) || typeof item.title !== "string" || item.title === "") throw new BrainError("INPUT_INVALID", "each task needs a title");
    if (item.factory !== undefined) throw new BrainError("INPUT_INVALID", "only a task from a chat names a Factory", [{ pointer: `/items/${index}/factory`, message: "is only allowed with --direct" }]);
    if (item.agent !== undefined) throw new BrainError("INPUT_INVALID", "only a task from a chat is a task for the brain", [{ pointer: `/items/${index}/agent`, message: "is only allowed with --direct" }]);
    const followUp = item.follow_up;
    if (followUp !== undefined) checkFollowUp(workspace, target, item, index, followUps);
    const projects = taskProjects(workspace, sourceMode ? undefined : target, item.projects, index);
    const properties: Record<string, unknown> = {};
    const pending_relations: Array<Record<string, unknown>> = [];
    const put = (key: string, type: string, value: unknown) => { const name = config.properties[key]; if (typeof name === "string" && name !== "") properties[name] = { type, value }; };
    if (item.status !== undefined && item.status !== "waiting_on") throw new BrainError("INPUT_INVALID", "a task status can only be waiting_on", [{ pointer: `/items/${index}/status`, message: "must be waiting_on, or absent" }]);
    const waiting = item.status === "waiting_on";
    if (waiting && (typeof item.owner !== "string" || item.owner.trim() === "")) throw new BrainError("INPUT_INVALID", "a Waiting On task needs the owner's name", [{ pointer: `/items/${index}/owner`, message: "must be the name of the person you wait on" }]);
    put("title", "title", item.title); put("status", config.status_type, waiting ? config.waiting_on_status : config.new_task_status); if (item.due !== undefined) put("due", "date", dateOutput(item.due));
    putOwner(workspace, put, config, item, index, waiting, (!sourceMode || waiting) && item.owner !== undefined, pending_relations, warnings);
    const projectProperty = config.properties.project;
    if (typeof projectProperty === "string" && projectProperty !== "") {
      const unpublished = projects.filter((id) => typeof workspace.get(id)?.attributes.notion !== "string");
      if (unpublished.length > 0) pending_relations.push({ property: projectProperty, ids: unpublished });
      put("project", "relation", publishedPages(projects, workspace));
    }
    putArea(workspace, put, config, newTaskArea(workspace, projects, sourceMode ? undefined : target.attributes.area), warnings, index, item.title, pending_relations);
    if (sourceMode) {
      if (typeof config.properties.source === "string" && config.properties.source !== "" && target.attributes.kind !== "row") {
        if (typeof target.attributes.notion !== "string") pending_relations.push({ property: config.properties.source, ids: [target.id] });
        else put("source", "relation", [target.attributes.notion]);
      }
    } else putMeeting(put, config, target, pending_relations);
    put("brain_id", "rich_text", target.id);
    const itemId = isRecord(item) ? item.item : undefined;
    if (itemId === undefined && followUp === undefined && target.attributes.extract === true) throw new BrainError("INPUT_INVALID", "a Task from an extract needs the item that authorized it", [{ pointer: `/items/${index}/item`, message: "must name an item of the extract" }]);
    if (itemId !== undefined) {
      const items = (Array.isArray(target.attributes.selection) ? target.attributes.selection : []).map((entry) => (isRecord(entry) ? entry.id : undefined));
      if (target.attributes.extract !== true || typeof itemId !== "string" || !items.includes(itemId)) throw new BrainError("INPUT_INVALID", `${String(itemId)} is not an item of the extract`, [{ pointer: `/items/${index}/item`, message: "must be an item id of the extract's selection" }]);
      const entry = (Array.isArray(target.attributes.selection) ? target.attributes.selection : []).find((candidate) => isRecord(candidate) && candidate.id === itemId);
      if (isRecord(entry) && (entry.effective !== "use" || !importedItems(target.body).has(itemId as string))) throw new BrainError("INPUT_INVALID", `${String(itemId)} is excluded from the brain or none of its paragraphs was copied, so it creates no Task`, [{ pointer: `/items/${index}/item`, message: "must be an item that is included (Use in brain)" }]);
    }
    return { database_id: config.database, properties, pending_relations, ...(itemId === undefined ? {} : { item: itemId }), ...(followUp === undefined ? {} : { follow_up: followUp }) };
  });
  return { items: tasks, warnings };
}

function checkFollowUp(workspace: Workspace, target: Note, item: Record<string, unknown>, index: number, seen: Set<string>): void {
  const refuse = (key: string, message: string): never => { throw new BrainError("INPUT_INVALID", message, [{ pointer: `/items/${index}/${key}`, message }]); };
  const followUp = item.follow_up;
  if (target.type !== "source" || target.attributes.extract !== true) refuse("follow_up", staysEnglish("a follow-up Task comes only from an extract source (--source)"));
  if (typeof followUp !== "string" || !FOLLOW_UP.test(followUp)) refuse("follow_up", staysEnglish("a follow-up is a q id: q and digits, lower case"));
  for (const key of ["item", "due", "status", "owner", "owner_person"]) if (item[key] !== undefined) refuse(key, staysEnglish(`a follow-up Task has no ${key}`));
  const id = followUp as string;
  if (seen.has(id)) refuse("follow_up", staysEnglish(`${id} is given twice`));
  seen.add(id);
  for (const source of chainOf(target, workspace.notes)) {
    const task = isRecord(source.attributes.task_items) ? source.attributes.task_items[id] : undefined;
    if (typeof task === "string") refuse("follow_up", staysEnglish(`${id} already has its Task: ${task}`));
  }
}

function renderDirectTasks(workspace: Workspace, items: unknown[]): TaskPayloads {
  const config = tasksConfig(workspace); const warnings: TaskPayloads["warnings"] = [];
  const tasks = items.map((item, index) => {
    if (!isRecord(item) || typeof item.title !== "string" || item.title === "") throw new BrainError("INPUT_INVALID", "each task needs a title", [{ pointer: `/items/${index}/title`, message: "must be a non-empty string" }]);
    if (item.item !== undefined) throw new BrainError("INPUT_INVALID", "a task from a chat has no extract item", [{ pointer: `/items/${index}/item`, message: "is only allowed with --source" }]);
    if (item.follow_up !== undefined) throw new BrainError("INPUT_INVALID", "a task from a chat is not a follow-up", [{ pointer: `/items/${index}/follow_up`, message: "is only allowed with --source naming an extract" }]);
    if (item.status !== undefined && item.status !== "waiting_on") throw new BrainError("INPUT_INVALID", "a task status can only be waiting_on", [{ pointer: `/items/${index}/status`, message: "must be waiting_on, or absent" }]);
    const waiting = item.status === "waiting_on";
    if (waiting && (typeof item.owner !== "string" || item.owner.trim() === "")) throw new BrainError("INPUT_INVALID", "a Waiting On task needs the owner's name", [{ pointer: `/items/${index}/owner`, message: "must be the name of the person you wait on" }]);
    let area: string | undefined;
    if (item.area !== undefined) {
      const note = typeof item.area === "string" ? workspace.get(item.area) : undefined;
      if (note === undefined) throw new BrainError("UNKNOWN_ID", `No note with id ${String(item.area)}`, [{ pointer: `/items/${index}/area`, message: "does not exist" }]);
      if (note.type !== "area") throw new BrainError("INPUT_INVALID", `${note.id} is not an Area`, [{ pointer: `/items/${index}/area`, message: `is a ${note.type}, not an Area` }]);
      area = note.id;
    }
    const factory = item.factory === undefined ? undefined : taskFactory(workspace, config, item.factory, index);
    const forBrain = item.agent === undefined ? false : taskForBrain(config, item.agent, waiting, index);
    const projects = taskProjects(workspace, undefined, item.projects, index);
    const properties: Record<string, unknown> = {}; const pending_relations: Array<Record<string, unknown>> = [];
    const put = (key: string, type: string, value: unknown) => { const name = config.properties[key]; if (typeof name === "string" && name !== "") properties[name] = { type, value }; };
    put("title", "title", item.title); put("status", config.status_type, waiting ? config.waiting_on_status : config.new_task_status);
    if (item.due !== undefined) put("due", "date", dateOutput(item.due));
    if (forBrain) put("agent", "select", BRAIN_AGENT);
    putOwner(workspace, put, config, item, index, waiting, waiting, pending_relations, warnings);
    const projectProperty = config.properties.project;
    if (typeof projectProperty === "string" && projectProperty !== "") {
      const unpublished = projects.filter((id) => typeof workspace.get(id)?.attributes.notion !== "string");
      if (unpublished.length > 0) pending_relations.push({ property: projectProperty, ids: unpublished });
      put("project", "relation", publishedPages(projects, workspace));
    }
    if (factory !== undefined) { if (typeof factory.notion === "string") put("factory", "relation", [factory.notion]); else pending_relations.push({ property: config.properties.factory, ids: [factory.id] }); }
    putArea(workspace, put, config, area !== undefined ? areaInUse(workspace, area) : newTaskArea(workspace, projects, undefined, factory === undefined ? [] : [factory]), warnings, index, item.title, pending_relations);
    return { database_id: config.database, properties, pending_relations };
  });
  return { items: tasks, warnings };
}

const BRAIN_AGENT = "Brain";

function taskForBrain(config: { properties: Record<string, string> }, value: unknown, waiting: boolean, index: number): true {
  const refuse = (message: string): never => { throw new BrainError("INPUT_INVALID", message, [{ pointer: `/items/${index}/agent`, message }]); };
  if (value !== "brain") refuse(staysEnglish("agent is \"brain\", or absent"));
  if (typeof config.properties.agent !== "string" || config.properties.agent === "") refuse(staysEnglish("notion.tasks.properties.agent has no mapping: tasks for the brain are off"));
  if (waiting) refuse(staysEnglish("a task for the brain is never a Waiting On task"));
  return true;
}

function taskFactory(workspace: Workspace, config: { properties: Record<string, string> }, value: unknown, index: number): Factory {
  const refuse = (message: string): never => { throw new BrainError("INPUT_INVALID", message, [{ pointer: `/items/${index}/factory`, message }]); };
  if (!factoriesOn(workspace.config)) refuse(staysEnglish("a task names a Factory only with the Factories module on"));
  if (typeof config.properties.factory !== "string" || config.properties.factory === "") refuse(staysEnglish("notion.tasks.properties.factory has no mapping"));
  const factory = factoriesOf(workspace.config).find((entry) => entry.id === value && entry.archived !== true);
  if (factory === undefined) throw new BrainError("UNKNOWN_ID", `No Factory with id ${String(value)}, or it is archived`, [{ pointer: `/items/${index}/factory`, message: "does not exist" }]);
  return factory;
}

export function renderQuestionTask(brain: Workspace, questionId: string, input: unknown): TaskPayloads {
  const workspace = taskWorkspace(brain, questionId, input);
  const question = workspace.get(questionId);
  if (question === undefined) throw new BrainError("UNKNOWN_ID", `No question has id ${questionId}`);
  if (question.type !== "question") throw new BrainError("INPUT_INVALID", `${questionId} is a ${question.type}, not a question`);
  if (!openQuestion(question)) throw new BrainError("INPUT_INVALID", `${questionId} is not open: it is answered, dropped or archived, so there is nothing to follow up`);
  if (question.attributes.task !== undefined) throw new BrainError("INPUT_INVALID", `${questionId} is tracked already, by Task ${String(question.attributes.task)}: a question is tracked once`);
  if (!isRecord(input) || !Array.isArray(input.items) || input.items.length !== 1) throw new BrainError("INPUT_INVALID", "a question is tracked by exactly one task", [{ pointer: "/items", message: "must hold exactly one item" }]);
  const item = input.items[0];
  if (!isRecord(item)) throw new BrainError("INPUT_INVALID", "the task item must be an object", [{ pointer: "/items/0", message: "must be an object" }]);
  const problems = unknownKeys(item, ["status", "owner", "owner_person", "due"], "/items/0").map((problem) => ({ ...problem, message: staysEnglish("comes from the question, or belongs to another form of sync tasks") }));
  if (item.status !== undefined && item.status !== "waiting_on") problems.push({ pointer: "/items/0/status", message: "must be waiting_on, or absent" });
  const waiting = item.status === "waiting_on";
  if (item.owner !== undefined && (!waiting || typeof item.owner !== "string" || item.owner.trim() === "")) problems.push({ pointer: "/items/0/owner", message: "is the name of the person you wait on, only with waiting_on" });
  if (item.owner_person !== undefined && !waiting) problems.push({ pointer: "/items/0/owner_person", message: "is the person you wait on, only with waiting_on" });
  assertNoProblems(problems);
  const config = tasksConfig(workspace); const a = question.attributes; const warnings: TaskPayloads["warnings"] = [];
  const properties: Record<string, unknown> = {}; const pending_relations: Array<Record<string, unknown>> = [];
  const put = (key: string, type: string, value: unknown) => { const name = config.properties[key]; if (typeof name === "string" && name !== "") properties[name] = { type, value }; };
  const label = a.kind === "risk" ? "Risk" : "Question";
  const hasKind = typeof config.properties.kind === "string" && config.properties.kind !== "";
  put("title", "title", hasKind ? a.title : `${taskOption(spaceLanguage(workspace.config), "Kind", label)}: ${String(a.title)}`);
  if (hasKind) put("kind", "select", label);
  put("status", config.status_type, waiting ? config.waiting_on_status : config.new_task_status);
  putOwner(workspace, put, config, item, 0, waiting, waiting && item.owner !== undefined, pending_relations, warnings);
  if (item.due !== undefined) put("due", "date", dateOutput(item.due));
  const projects = (Array.isArray(a.projects) ? a.projects : []).filter((id): id is string => typeof id === "string");
  if (typeof config.properties.project === "string" && config.properties.project !== "") {
    const unpublished = projects.filter((id) => typeof workspace.get(id)?.attributes.notion !== "string");
    if (unpublished.length > 0) pending_relations.push({ property: config.properties.project, ids: unpublished });
    put("project", "relation", publishedPages(projects, workspace));
  }
  putArea(workspace, put, config, newTaskArea(workspace, projects, a.area), warnings, 0, String(a.title), pending_relations);
  const meeting = typeof a.raised_in === "string" ? workspace.get(a.raised_in) : undefined;
  if (meeting !== undefined) {
    putMeeting(put, config, meeting, pending_relations);
  } else if (a.raised_in === undefined && typeof config.properties.source === "string" && config.properties.source !== "") {
    const source = (Array.isArray(a.sources) ? a.sources : []).map((id) => workspace.get(String(id))).find((note): note is Note => note !== undefined && inboxRowOf(note));
    if (source !== undefined) {
      if (typeof source.attributes.notion === "string") put("source", "relation", [source.attributes.notion]);
      else pending_relations.push({ property: config.properties.source, ids: [source.id] });
    }
  }
  put("brain_id", "rich_text", question.id);
  return { items: [{ database_id: config.database, properties, pending_relations }], warnings };
}

function inboxRowOf(note: Note): boolean {
  return note.type === "source" && note.attributes.kind !== undefined && note.attributes.kind !== "minutes" && note.attributes.kind !== "task" && note.attributes.kind !== "row" && note.attributes.attached_to === undefined;
}

function taskProjects(workspace: Workspace, meeting: Note | undefined, value: unknown, itemIndex: number): string[] {
  if (value === undefined || (Array.isArray(value) && value.length === 0)) return Array.isArray(meeting?.attributes.projects) ? meeting.attributes.projects.filter((id): id is string => typeof id === "string") : [];
  if (!Array.isArray(value)) throw new BrainError("INPUT_INVALID", "task projects must be an array", [{ pointer: `/items/${itemIndex}/projects`, message: "must be an array of project ids" }]);
  const problems: InputProblem[] = [];
  const projects: string[] = [];
  value.forEach((id, projectIndex) => {
    const pointer = staysEnglish(`/items/${itemIndex}/projects/${projectIndex}`);
    if (typeof id !== "string") { problems.push({ pointer, message: "must be a project id" }); return; }
    const note = workspace.get(id);
    if (note === undefined) throw new BrainError("UNKNOWN_ID", `No note with id ${id}`);
    if (note.type !== "project") { problems.push({ pointer, message: `${id} is not a project` }); return; }
    projects.push(id);
  });
  assertNoProblems(problems);
  return projects;
}
function publishedPages(value: unknown, workspace: Workspace): string[] { return (Array.isArray(value) ? value : []).map((id) => workspace.get(String(id))?.attributes.notion).filter((id): id is string => typeof id === "string"); }
function tasksConfig(workspace: Workspace): { database: string; properties: Record<string, string>; new_task_status: string; waiting_on_status: string; status_type: "status" | "select"; owner_type: "person_name" | "relation" } { if (!loadSchemas().brain(workspace.config)) throw new BrainError("BRAIN_CONFIG_INVALID", "brain.json fails its schema"); const notion = workspace.config.notion as Record<string, unknown>; const tasks = notion.tasks as Record<string, unknown>; if (typeof tasks.database !== "string" || tasks.database === "") throw new BrainError("BRAIN_CONFIG_INVALID", "Tasks database is not configured"); return { database: tasks.database as string, properties: tasks.properties as Record<string, string>, new_task_status: tasks.new_task_status as string, waiting_on_status: typeof tasks.waiting_on_status === "string" ? tasks.waiting_on_status : "Waiting On", status_type: tasks.status_type === "status" ? "status" : "select", owner_type: tasks.owner_type === "relation" ? "relation" : "person_name" }; }

function bindTaskItems(note: Note, attributes: Record<string, unknown>, value: unknown, recordTasks: unknown): void {
  if (!isRecord(value) || note.type !== "source" || attributes.extract !== true) throw new Error("INVALID_RESULT");
  const items = new Set((Array.isArray(attributes.selection) ? attributes.selection : []).map((entry) => (isRecord(entry) ? entry.id : undefined)));
  const known = new Set([...(Array.isArray(recordTasks) ? recordTasks : []), ...(Array.isArray(attributes.tasks) ? attributes.tasks : [])]);
  const current = isRecord(attributes.task_items) ? { ...attributes.task_items } : {};
  for (const [item, task] of Object.entries(value)) {
    if ((!items.has(item) && !FOLLOW_UP.test(item)) || typeof task !== "string" || !known.has(task)) throw new Error("INVALID_RESULT");
    if (current[item] !== undefined && current[item] !== task) throw new Error("TASK_ITEM_EXISTS");
    current[item] = task;
  }
  attributes.task_items = current;
}

export function record(workspace: Workspace, input: unknown): { records: Array<Record<string, unknown>>; warnings: Array<{ code: string; message: string; id: string }> } {
  if (!isRecord(input) || !Array.isArray(input.records)) throw new BrainError("INPUT_INVALID", "record input needs a records list"); const records: Array<Record<string, unknown>> = []; const warnings: Array<{ code: string; message: string; id: string }> = [];
  let config = workspace.config;
  for (const entry of input.records) {
    if (isRecord(entry) && typeof entry.id === "string" && isTimestamp(entry.synced_at) && factoryById(config, entry.id) !== undefined) {
      const next = recordFactory(config, factoryById(config, entry.id)!, entry);
      if (typeof next === "string") { records.push({ id: entry.id, result: "failed", reason: next, changed: [] }); continue; }
      config = next; workspace.writeText("brain.json", `${JSON.stringify(config, null, 2)}\n`);
      records.push({ id: entry.id, result: "recorded", changed: ["brain.json"] }); continue;
    }
    if (isRecord(entry) && typeof entry.id === "string" && (entry.task !== undefined || workspace.get(entry.id)?.type === "question")) { records.push(recordQuestionTask(workspace, entry)); continue; }
    if (!isRecord(entry) || typeof entry.id !== "string" || !isTimestamp(entry.synced_at)) throw new BrainError("INPUT_INVALID", "each record needs id and synced_at"); const syncedAt = normalizeTimestamp(entry.synced_at)!; const note = workspace.get(entry.id); if (note === undefined) { records.push({ id: entry.id, result: "failed", reason: "UNKNOWN_ID", changed: [] }); continue; } const checkpoint = workspace.checkpoint(); try { const doc = workspace.edit(note);
    if (REVIEWED_PAGE_TYPES.has(note.type) && isRecord(entry.published) && entry.published["@trashed"] !== undefined) { if (typeof doc.attributes.notion !== "string" || doc.attributes.notion !== entry.notion) throw new Error("NOTION_ID_MISMATCH"); for (const key of ["notion", "notion_published", "last_synced"]) delete doc.attributes[key]; workspace.save(note.path, doc); if (workspace.newErrors().length > 0) throw new Error("INVALID_RESULT"); records.push({ id: note.id, result: "recorded", changed: workspace.changedSince(checkpoint) }); continue; }
    if (typeof entry.notion === "string") { if (doc.attributes.notion !== undefined && doc.attributes.notion !== entry.notion) throw new Error("NOTION_ID_MISMATCH"); doc.attributes.notion = entry.notion; } if (isRecord(entry.published)) doc.attributes.notion_published = mergeBriefFailure(note.type, withPageRead(withClearedBaselines({ ...(isRecord(doc.attributes.notion_published) ? doc.attributes.notion_published : {}), ...entry.published }, entry.published), entry.published, doc.attributes.notion), entry.published); if ((note.type !== "view" || isReport(note) || isWeekly(note)) && note.type !== "proposal") doc.attributes.last_synced = syncedAt; if ((note.type === "meeting" || note.type === "source") && Array.isArray(entry.tasks)) doc.attributes.tasks = [...new Set([...(Array.isArray(doc.attributes.tasks) ? doc.attributes.tasks : []), ...entry.tasks.filter((id): id is string => typeof id === "string")])]; if (entry.task_items !== undefined) bindTaskItems(note, doc.attributes, entry.task_items, entry.tasks); workspace.save(note.path, doc); const errors = workspace.newErrors(); if (errors.length > 0) throw new Error("INVALID_RESULT"); records.push({ id: note.id, result: "recorded", changed: workspace.changedSince(checkpoint) }); if (bodyWithoutReadBack(entry.published)) warnings.push({ code: "NOTION_BODY_MISSING", message: staysEnglish(`${note.id}: a body was published without the read-back of its page, so the next plan holds it (cli §5.14.6, §5.14.7)`), id: note.id }); } catch (error) { workspace.restore(checkpoint); records.push({ id: entry.id, result: "failed", reason: error instanceof Error && (error.message === "NOTION_ID_MISMATCH" || error.message === "TASK_ITEM_EXISTS") ? error.message : "INVALID_RESULT", changed: [] }); } }
  return { records, warnings };
}

function recordFactory(config: Record<string, unknown>, factory: Factory, entry: Record<string, unknown>): Record<string, unknown> | string {
  if (Object.keys(entry).some((key) => !["id", "notion", "published", "synced_at"].includes(key)) || (entry.published !== undefined && !isRecord(entry.published))) return "INVALID_RESULT";
  if (factory.notion !== undefined && entry.notion !== undefined && entry.notion !== factory.notion) return "NOTION_ID_MISMATCH";
  const next = orderedFactory({ ...factory, notion: (entry.notion ?? factory.notion) as string | undefined, last_synced: normalizeTimestamp(entry.synced_at as string)!, ...(entry.published === undefined ? {} : { published: { ...factory.published, ...entry.published } }) } as Factory);
  const changed = { ...config, factories: factoriesOf(config).map((other) => (other.id === factory.id ? next : other)) };
  return loadSchemas().brain(changed) ? changed : "INVALID_RESULT";
}

function recordQuestionTask(workspace: Workspace, entry: Record<string, unknown>): Record<string, unknown> {
  const id = String(entry.id); const note = workspace.get(id);
  if (note === undefined) return { id, result: "failed", reason: "UNKNOWN_ID", changed: [] };
  const extra = Object.keys(entry).some((key) => !["id", "task", "synced_at"].includes(key));
  if (note.type !== "question" || typeof entry.task !== "string" || entry.task === "" || extra) return { id, result: "failed", reason: "INVALID_RESULT", changed: [] };
  if (note.attributes.task === entry.task) return { id, result: "recorded", changed: [] };
  if (!openQuestion(note) || note.attributes.task !== undefined) return { id, result: "failed", reason: "INVALID_RESULT", changed: [] };
  const checkpoint = workspace.checkpoint();
  const document = workspace.edit(note);
  document.attributes.task = entry.task;
  workspace.save(note.path, document);
  if (workspace.newErrors().length > 0) { workspace.restore(checkpoint); return { id, result: "failed", reason: "INVALID_RESULT", changed: [] }; }
  return { id, result: "recorded", changed: workspace.changedSince(checkpoint) };
}

export const BODY_YOURS: ReadonlySet<string> = new Set(["promoted", "session"]);

function bodyWithoutReadBack(published: unknown): boolean {
  return isRecord(published) && Object.hasOwn(published, "@git_body") && !Object.hasOwn(published, "@notion_body");
}

export function wordingDocument(note: Note): boolean {
  return note.type === "reference" && (note.attributes.origin === "promoted" || note.attributes.origin === "workflow");
}
