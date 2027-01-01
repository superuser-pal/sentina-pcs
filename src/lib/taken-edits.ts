import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import { applyNotionCorrection, putFactBack, putFieldValue } from "./apply.ts";
import type { Brain } from "./brain.ts";
import type { EditsSwitch } from "./edits-switch.ts";
import { BrainError } from "./errors.ts";
import { atomicWriteFile, ensureDirectory } from "./fs-safe.ts";
import { generateId } from "./ids.ts";
import { isRecord } from "./input.ts";
import { KEY_FACTS } from "./key-facts.ts";
import type { LogEntry } from "./log.ts";
import type { Note } from "./notes.ts";
import { brainFieldValue, correctionFields, pendingCorrections, settlePublished, type PlannedCorrection } from "./notion-corrections.ts";
import { letterOf, shownEdit, shownLifecycle, TAKEN_AT_MOST, type Shown } from "./notion-edits.ts";
import { shownProposal, valueShown } from "./proposal-read.ts";
import { writeProposal } from "./proposals.ts";
import type { Context } from "./eligibility.ts";
import { contextFor, requireSuppressions, restrictionOf } from "./suppressions.ts";
import { brainChangedToo, labelOf, sortPlan, type SyncPlan } from "./sync.ts";
import { neverCompared, nextNumber, noneTakenIn, readTakenIn, serializeTakenIn, TAKEN_IN_PATH, type TakenEntry, withEdits, type EditsFrom, type TakenIn, type TakenLifecycle } from "./taken-in.ts";
import { withRecordsLock } from "./records-lock.ts";
import { formatDate, formatTimestamp } from "./time.ts";
import { commitOrFinish, type Told } from "./unfinished-take.ts";
import type { Workspace } from "./workspace.ts";
import { findingsTexts } from "../text/findings.ts";
import { firstListTexts } from "../text/first-list.ts";
import { notionEditsTexts } from "../text/notion-edits.ts";

export interface EditsReply { n: number; items: Array<{ letter: string; id: string; target: string; property: string }>; text: string }
interface Taken { result: string; proposal?: string }

const listed = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const takesAway = ({ before, value }: PlannedCorrection): boolean => value === null || value === undefined || listed(before).some((one) => !listed(value).includes(one));

function fromProposal(workspace: Workspace, { id, attributes: a }: Note): PlannedCorrection {
  const note = workspace.get(String(a.target))!;
  return {
    target: note.id, field: String(a.field), value: a.after ?? null, ...(a.before === undefined ? {} : { before: a.before }), ...(brainChangedToo(workspace, note, String(a.property)) ? { both: true } : {}),
    observed_at: String(a.observed_at), database: String(a.database), page_id: String(a.page), property: String(a.property), notion_value: a.notion_value ?? null, proposal: id,
  };
}

const uncompared = (id: unknown, property: unknown): string => `${String(id)} ${String(property)}`;
const covers = (held: string, one: string): boolean => held === one || one.startsWith(`${held}/`);

export function notCompared(plan: SyncPlan): string[] {
  return [...plan.conflicts, ...plan.ignored].flatMap(({ brain_id: id, property }) => (typeof id === "string" && typeof property === "string" ? [uncompared(id, property)] : []));
}

export function markEdits(workspace: Workspace, plan: SyncPlan, edits: EditsSwitch, readFrom: string): void {
  const takenIn = readTakenIn(workspace.root);
  const from = takenIn?.edits_from;
  const asksAll = edits.on && from?.asked !== true;
  plan.edits = { ...edits, ...(asksAll && (from?.on === undefined || Date.parse(readFrom) > Date.parse(from.on)) ? { first: true as const } : {}) };
  if (!edits.on || asksAll) return;
  const queued = new Set(takenIn?.queued ?? []);
  const unread = from?.unread ?? [];
  const now = notCompared(plan);
  const gone = new Set<unknown>(plan.orphans.map(({ page_id }) => page_id));
  const canSay = ({ target, property, page_id }: PlannedCorrection): boolean => !gone.has(page_id) && !now.some((held) => covers(held, uncompared(target, property)));
  const readBefore = ({ target, property }: PlannedCorrection): boolean => !unread.some((held) => covers(held, uncompared(target, property)));
  const planned = new Set<unknown>([...plan.corrections, ...plan.withdrawn].map(({ proposal }) => proposal));
  const waited = [...pendingCorrections(workspace).values()].filter((note) => queued.has(note.id) && !planned.has(note.id) && workspace.get(String(note.attributes.target)) !== undefined).map((note) => fromProposal(workspace, note)).filter(canSay);
  const justJoined = (item: PlannedCorrection): boolean => { const note = workspace.get(item.target); return note === undefined || neverCompared(note); };
  const askedBefore = (item: PlannedCorrection): boolean => workspace.notes.some(({ type, attributes: a }) => type === "proposal" && a.kind === "notion_correction" && a.closed_reason === "withdrawn" && a.target === item.target && a.field === item.field && isDeepStrictEqual(a.after ?? null, item.value ?? null));
  const fresh = [...plan.corrections.filter((item) => (item.proposal === undefined ? readBefore(item) && !justJoined(item) && !askedBefore(item) : queued.has(item.proposal))), ...waited];
  for (const item of fresh) {
    item.fresh = true;
    if (fresh.length <= TAKEN_AT_MOST && item.both !== true && !takesAway(item)) item.takes = true;
  }
  plan.corrections.push(...waited.filter(({ takes }) => takes === true));
  sortPlan(plan);
}

function idOfEdit({ page_id, property, notion_value, observed_at }: PlannedCorrection): string {
  const digest = createHash("sha256").update(JSON.stringify([page_id.replaceAll("-", "").toLowerCase(), property, notion_value ?? null, observed_at])).digest();
  return generateId("prp", new Set(), (size) => digest.subarray(0, size));
}

const appliedFromNotion = (note: Note | undefined): boolean => note?.type === "proposal" && note.attributes.status === "applied" && isRecord(note.attributes.decision) && note.attributes.decision.decided_by === "notion";

function takeOne(workspace: Workspace, item: PlannedCorrection): Taken | null {
  const known = item.proposal ?? idOfEdit(item);
  if (appliedFromNotion(workspace.get(known))) return { result: "already", proposal: known };
  const target = workspace.get(item.target);
  if (target === undefined || heldOnlyByTheNote(item) || !isDeepStrictEqual(brainFieldValue(target, item.field), item.before)) return null;
  const start = workspace.checkpoint();
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const day = item.observed_at.slice(0, 10);
  try {
    const id = item.proposal ?? (workspace.get(known) === undefined ? known : generateId("prp", workspace.ids()));
    const fields = correctionFields(workspace, target, item, context);
    if (item.proposal === undefined) writeProposal(workspace, { ...fields, id, created: day, updated: day }, day);
    const proposal = workspace.get(id)!;
    if (proposal.attributes.status !== "pending" || shownProposal(proposal, workspace, context).held) { workspace.restore(start); return null; }
    const document = workspace.edit(proposal);
    const p = document.attributes;
    if (item.before === undefined) delete p.before;
    Object.assign(p, fields, { status: "applied", decision: { action: "approve", decided_at: item.observed_at, decided_by: "notion" }, updated: day });
    workspace.save(proposal.path, document);
    const updated = String(target.attributes.updated ?? day);
    applyNotionCorrection(workspace, p, undefined, updated > day ? updated : day, undefined);
    if (workspace.newErrors().length > 0) throw new Error("INVALID_RESULT");
    return { result: "taken", proposal: id };
  } catch {
    workspace.restore(start);
    return null;
  }
}

export interface TakeRequest {
  plan: SyncPlan;
  now: Date;
  dryRun: boolean;
  resumed: boolean;
  update(item: Record<string, unknown>): boolean;
}

export async function takeEdits(workspace: Workspace, { plan, now, dryRun, resumed, update }: TakeRequest): Promise<{ outcomes: Map<string, Taken>; edits: EditsReply | null; written: string[] }> {
  const outcomes = new Map<string, Taken>();
  const lifecycle: TakenLifecycle[] = [];
  const before = readTakenIn(workspace.root);
  const queued = new Set(before?.queued ?? []);
  const stillFresh = ({ proposal }: PlannedCorrection): boolean => before?.edits_from?.asked === true && (proposal === undefined || queued.has(proposal) || appliedFromNotion(workspace.get(proposal)));
  for (const item of plan.corrections) if (item.takes === true && stillFresh(item)) {
    const taken = takeOne(workspace, item);
    if (taken !== null) outcomes.set(`corrections/${item.target}/${item.field}`, taken);
  }
  for (const item of plan.updates) if (Object.hasOwn(item, "lifecycle")) {
    const was = workspace.get(String(item.id))?.attributes.lifecycle;
    if (was === undefined || was === item.lifecycle || !update(item)) continue;
    recordLifecycle(workspace, String(item.id));
    lifecycle.push({ id: String(item.id), was: String(was), now: String(item.lifecycle) });
    outcomes.set(`updates/${String(item.id)}`, { result: "applied" });
  }
  const proposals = [...outcomes.values()].flatMap(({ proposal }) => (proposal === undefined ? [] : [proposal]));
  const fresh = [...outcomes.values()].filter(({ result }) => result === "taken").map(({ proposal }) => proposal!);
  const written = workspace.changedPaths;
  if (fresh.length + lifecycle.length > 0) return { outcomes, edits: await writeEntry(workspace, { edits: fresh, lifecycle }, { now, dryRun, log: [] }), written };
  const options = resumed ? plan.updates.filter((item) => Object.hasOwn(item, "lifecycle")) : [];
  const cameBefore = ({ id, now: came }: TakenLifecycle): boolean => options.some((item) => item.id === id && item.lifecycle === came);
  const entry = (before?.taken ?? []).filter((one) => one.edits?.some((id) => proposals.includes(id)) === true || one.lifecycle?.some(cameBefore) === true).at(-1);
  return { outcomes, edits: entry === undefined ? null : replyOf(workspace, entry), written: [] };
}

function recordLifecycle(workspace: Workspace, id: string): void {
  const note = workspace.get(id)!;
  const document = workspace.edit(note);
  settlePublished(document.attributes, "Lifecycle", labelOf(document.attributes.lifecycle));
  workspace.save(note.path, document);
}

export async function writeEntry(workspace: Workspace, { edits, lifecycle }: { edits: string[]; lifecycle: TakenLifecycle[] }, { now, dryRun, log }: { now: Date; dryRun: boolean; log: readonly LogEntry[] }): Promise<EditsReply> {
  const takenIn = readTakenIn(workspace.root) ?? noneTakenIn();
  const entry: TakenEntry = { n: nextNumber(takenIn), notes: [], linked: [], ...(edits.length === 0 ? {} : { edits }), ...(lifecycle.length === 0 ? {} : { lifecycle }) };
  const reply = replyOf(workspace, entry);
  if (dryRun) return reply;
  workspace.writeText(TAKEN_IN_PATH, serializeTakenIn({ ...takenIn, taken: [...takenIn.taken, entry], queued: takenIn.queued.filter((id) => !edits.includes(id)) }));
  const line: LogEntry = { op: "edits-in", id: "-", title: "", pairs: [["n", String(entry.n)], ["count", String(edits.length + lifecycle.length)]] };
  await commitOrFinish(workspace, { command: "edits", n: entry.n, joins: new Map(), planning: undefined, log: [...log, line], data: { ...reply } }, now);
  return reply;
}

export async function saveEdits(root: string, change: (before: TakenIn) => { queued: readonly string[]; from: EditsFrom | undefined }): Promise<boolean> {
  return withRecordsLock(root, TAKEN_IN_PATH, async () => {
    const before = readTakenIn(root);
    const { queued, from } = change(before ?? noneTakenIn());
    const content = withEdits(before, queued, from);
    if (content === null) return false;
    await ensureDirectory(root, "_assistant");
    await atomicWriteFile(root, TAKEN_IN_PATH, content);
    return true;
  });
}

export async function firstPlanAsksAgain({ root, config }: Pick<Brain, "root" | "config">, held: boolean, holds: boolean, now: Date): Promise<Array<{ path: string; action: string }>> {
  if (held === holds || !isRecord(config.settings) || config.settings.notion_edits !== true) return [];
  return await saveEdits(root, () => ({ queued: [], from: holds ? { on: formatTimestamp(now) } : undefined })) ? [{ path: TAKEN_IN_PATH, action: "updated" }] : [];
}

export async function wereAsked(root: string, proposals: readonly string[]): Promise<void> {
  if (!(readTakenIn(root)?.queued ?? []).some((id) => proposals.includes(id))) return;
  await saveEdits(root, ({ queued, edits_from: from }) => ({ queued: queued.filter((id) => !proposals.includes(id)), from }));
}

interface One { letter: string; id: string; target: string; field: string; property: string; proposal?: Note; was: unknown; came: unknown; shown: Shown }

function cameIn({ attributes: a }: Note): unknown {
  const fixes = isRecord(a.decision) && a.decision.action === "fix" ? listed(a.decision.fixes) : [];
  return (isRecord(fixes[0]) ? fixes[0].value : a.after) ?? undefined;
}

function valuesOf(workspace: Workspace, { edits = [], lifecycle = [] }: TakenEntry): Array<One | { letter: string; id: string; property: string | null }> {
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const facts = edits.map((id, index) => {
    const letter = letterOf(index);
    const proposal = workspace.get(id);
    if (proposal === undefined) return { letter, id, property: null };
    const a = proposal.attributes;
    const came = cameIn(proposal);
    const names = { target: String(a.target), field: String(a.field), property: String(a.property) };
    const seen = shownProposal(proposal, workspace, context);
    const target = workspace.get(names.target);
    if (target === undefined) return { letter, id, property: shownEdit(workspace, seen.attributes, context).property };
    const hidden = a.before !== undefined && (seen.held || mayRepeatExcluded(target, names.field, a.before, context));
    const shown = shownEdit(workspace, { ...seen.attributes, before: hidden ? findingsTexts().proposal.excluded_value : a.before, after: came }, context);
    return { letter, id, ...names, proposal, was: a.before, came, shown };
  });
  const options = lifecycle.map(({ id, was, now }, index) => {
    const letter = letterOf(edits.length + index);
    const note = workspace.get(id);
    return note === undefined ? { letter, id, property: null } : { letter, id, target: id, field: "lifecycle", property: "Lifecycle", was, came: now, shown: shownLifecycle(workspace, note, was, now, context) };
  });
  return [...facts, ...options];
}

const stands = (one: One | { property: string | null }): one is One => "target" in one;

export const editsStillIn = (workspace: Workspace): EditsReply[] => (readTakenIn(workspace.root)?.taken ?? []).map((entry) => replyOf(workspace, entry, new Set([...(entry.back ?? []), ...replacedSince(workspace, entry)]))).filter(({ items }) => items.length > 0);

function replyOf(workspace: Workspace, entry: TakenEntry, without: ReadonlySet<string> = new Set()): EditsReply {
  const say = notionEditsTexts();
  const all = valuesOf(workspace, entry);
  const values = all.filter(stands).filter(({ id }) => !without.has(id));
  const undo = `${entry.n}${values.length === all.length ? "" : values.map(({ letter }) => letter).join(",")}`;
  const line = ({ shown }: One): string => say.changed(shown.title, shown.property, shown.fresh ? say.fresh : shown.brain, shown.notion);
  const text = values.length === 1 ? say.came_in_one(line(values[0]!), undo) : say.came_in(values.map((one) => say.lettered(one.letter, line(one))).join("\n"), undo, `${entry.n}${values[1]?.letter}`);
  return { n: entry.n, items: values.map(({ letter, id, target, property }) => ({ letter, id, target, property })), text };
}

const NOTE_ID = /^[a-z]{2,4}-[0-9a-hjkmnp-tv-z]{8}$/;
const goneFrom = (workspace: Workspace, value: unknown): string | undefined => (Array.isArray(value) ? value : [value]).find((one): one is string => typeof one === "string" && NOTE_ID.test(one) && workspace.get(one) === undefined);

type Left = { id: string; text: string };
type Because = "ASKED" | "SAME_FIELD_ASKED" | "NOT_WRITTEN" | "BRAIN_CHANGED";
interface ThereNow { letter: string; id: string; in_notion: boolean; because: Because | null; text: string }

const replacedSince = (workspace: Workspace, entry: TakenEntry): string[] => valuesOf(workspace, entry).filter(stands).filter((one) => !same(holds(workspace, one), one.came)).map(({ id }) => id);
const holds = (workspace: Workspace, one: One): unknown => brainFieldValue(workspace.get(one.target)!, one.field);
const same = (a: unknown, b: unknown): boolean => isDeepStrictEqual(a ?? null, b ?? null);

function heldShown(workspace: Workspace, one: One, context: Context): string {
  const held = holds(workspace, one);
  const shown = one.proposal === undefined ? shownLifecycle(workspace, workspace.get(one.target)!, String(held), one.came as string, context) : shownEdit(workspace, shownProposal({ ...one.proposal, attributes: { ...one.proposal.attributes, before: held ?? null } }, workspace, context).attributes, context);
  return shown.quoted.brain;
}

function chosenOf(workspace: Workspace, entry: TakenEntry, only: readonly string[] | null): { all: ReturnType<typeof valuesOf>; chosen: ReturnType<typeof valuesOf> } {
  const all = valuesOf(workspace, entry);
  const unknown = only?.find((letter) => !all.some((one) => one.letter === letter));
  if (unknown !== undefined) throw new BrainError("USAGE", notionEditsTexts().no_letter(entry.n, unknown));
  return { all, chosen: all.filter(({ letter }) => only === null || only.includes(letter)) };
}

export function withholdExcluded(workspace: Workspace, plan: Pick<SyncPlan, "corrections" | "conflicts">): void {
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const repeats = (id: unknown, field: string, value: unknown): boolean => { const note = workspace.get(String(id)); return note !== undefined && mayRepeatExcluded(note, field, value, context); };
  plan.corrections = plan.corrections.map((item) => {
    if (item.before === undefined || !repeats(item.target, item.field, item.before)) return item;
    const { before: _before, ...rest } = item;
    return { ...rest, before_withheld: true };
  });
  plan.conflicts = plan.conflicts.map((item) => {
    const key = typeof item.property === "string" && item.property.startsWith(`${KEY_FACTS}/`) ? item.property.slice(KEY_FACTS.length + 1) : undefined;
    if (key === undefined || item.brain_value === undefined || !repeats(item.brain_id, `facts.${key}`, item.brain_value)) return item;
    const { brain_value: _value, ...rest } = item;
    return { ...rest, brain_value_withheld: true };
  });
}

export const heldOnlyByTheNote = ({ before, before_withheld }: PlannedCorrection): boolean => before_withheld === true && before === undefined;
export const withTheNotesValue = (workspace: Workspace, item: PlannedCorrection): PlannedCorrection => ({ ...item, before: brainFieldValue(workspace.get(item.target)!, item.field) });

function mayRepeatExcluded(note: Note, field: string, was: unknown, context: Context): boolean {
  if (field === "lifecycle" || context.suppressions.length === 0) return false;
  if (field.startsWith("facts.") || valueShown(note, field, was, context)) return !valueShown(note, field, was, context);
  const { whole, summary } = restrictionOf(note, context);
  const cleared = listed(note.attributes.lineage_cleared);
  return whole || summary || context.suppressions.some(({ input }) => cleared.includes(input));
}

function cantGoBack(workspace: Workspace, one: One | { id: string; property: string | null }, context: Context): string | null {
  const say = notionEditsTexts();
  if (!("target" in one)) return say.stuck_note(one.property);
  if (same(holds(workspace, one), one.was)) return null;
  const { title, property, quoted } = one.shown;
  if (goneFrom(workspace, one.was) !== undefined) return say.stuck(title, property, quoted.brain);
  return mayRepeatExcluded(workspace.get(one.target)!, one.field, one.was, context) ? say.stuck_excluded(title, property) : null;
}

function putBack(workspace: Workspace, one: One, now: Date): boolean {
  const start = workspace.checkpoint();
  const note = workspace.get(one.target)!;
  const document = workspace.edit(note);
  const today = formatDate(now);
  const key = one.field.startsWith("facts.") && one.was !== undefined && one.was !== null ? one.field.slice("facts.".length) : null;
  const asItWas = key !== null && !same(holds(workspace, one), one.was) && putFactBack(document.attributes, key, { was: one.was, came: one.came, proposal: one.id, today });
  if (!asItWas) putFieldValue(document.attributes, note, one.field, one.was, { date: today, today, source: `user-correction:${one.id}` });
  workspace.save(note.path, document, [one.field]);
  if (workspace.newErrors().length === 0) return true;
  workspace.restore(start);
  return false;
}

function inNotion(workspace: Workspace, one: One, context: Context): ThereNow {
  const say = notionEditsTexts();
  const { letter, id, target, field, property } = one;
  const note = workspace.get(target)!;
  const waiting = [...pendingCorrections(workspace).values()].filter(({ attributes: a }) => a.target === target);
  const not = (because: Because, text: string): ThereNow => ({ letter, id, in_notion: false, because, text });
  const own = waiting.find(({ attributes: a }) => a.field === field);
  if (own !== undefined) return not("ASKED", say.still_asked(shownEdit(workspace, shownProposal(own, workspace, context).attributes, context).quoted.notion));
  const published = note.attributes.notion_published;
  const differs = field === "lifecycle" ? !isRecord(published) || published.Lifecycle !== labelOf(note.attributes.lifecycle) : brainChangedToo(workspace, note, property);
  if (!differs) return { letter, id, in_notion: true, because: null, text: "" };
  const beside = field.startsWith("facts.") ? waiting.find(({ attributes: a }) => String(a.property).startsWith(`${KEY_FACTS}/`)) : undefined;
  return beside === undefined ? not("NOT_WRITTEN", say.not_there_yet) : not("SAME_FIELD_ASKED", say.waits_beside(shownEdit(workspace, shownProposal(beside, workspace, context).attributes, context).property));
}

function saysUndone(entry: TakenEntry, undone: readonly One[], there: readonly ThereNow[], stuck: readonly Left[]): string {
  const say = notionEditsTexts();
  const missing = there.filter((one) => !one.in_notion);
  const everywhere = missing.length === 0;
  const lines: string[] = [];
  if (undone.length === 1) lines.push(say.undone_one({ ...undone[0]!.shown, ...undone[0]!.shown.quoted }, everywhere ? null : missing[0]!.text));
  if (undone.length > 1) {
    const changed = undone.map(({ letter, shown }) => say.lettered(letter, say.changed(shown.title, shown.property, shown.notion, shown.fresh ? say.empty : shown.brain)));
    const letters = (some: readonly ThereNow[]): string => some.map(({ letter }) => letter).join(", ");
    const why = [...new Set(missing.map(({ text }) => text))].map((text) => { const some = missing.filter((one) => one.text === text); return some.length === undone.length ? text : `${letters(some)}: ${text}`; });
    const back = there.filter((one) => one.in_notion);
    lines.push(say.undone(changed.join("\n"), everywhere, [...(everywhere || back.length === 0 ? [] : [say.there_too(letters(back))]), ...why].join("\n")));
  }
  return `${[...lines, ...stuck.map(({ text }) => text)].join("\n") || firstListTexts().already_undone(entry.n)}\n`;
}

export function checkUndone(workspace: Workspace, entry: TakenEntry, { only, now }: { only: readonly string[] | null; now: Date }): Record<string, unknown> {
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const back = new Set(entry.back ?? []);
  const { chosen } = chosenOf(workspace, entry, only);
  const undone = chosen.filter(stands).filter(({ id }) => back.has(id));
  const still = undone.filter((one) => same(holds(workspace, one), one.was));
  const there = undone.map((one): ThereNow => (still.includes(one) ? inNotion(workspace, one, context) : { letter: one.letter, id: one.id, in_notion: false, because: "BRAIN_CHANGED", text: notionEditsTexts().changed_again(one.shown.title, one.shown.property, heldShown(workspace, one, context)) }));
  const start = workspace.checkpoint();
  const stuck = chosen.filter(({ id }) => !back.has(id)).flatMap((one): Left[] => {
    const text = cantGoBack(workspace, one, context) ?? (stands(one) && !same(holds(workspace, one), one.was) && !putBack(workspace, one, now) ? notionEditsTexts().stuck_rule(one.shown.title, one.shown.property) : null);
    return text === null ? [] : [{ id: one.id, text }];
  });
  workspace.restore(start);
  return { n: entry.n, items: there.map(({ text: _text, ...one }) => one), stuck: stuck.map(({ id }) => ({ id })), text: saysUndone(entry, still, there.filter(({ because }) => because !== "BRAIN_CHANGED"), [...there.filter(({ because }) => because === "BRAIN_CHANGED"), ...stuck]) };
}

export function editsAgain(workspace: Workspace, entry: TakenEntry, data: Told): Told {
  if (!Array.isArray(data.undone)) return { ...replyOf(workspace, entry) };
  const ids = [...listed(data.undone), ...listed(data.stuck)].map((one) => (isRecord(one) ? one.id : undefined));
  const only = valuesOf(workspace, entry).filter(({ id }) => ids.includes(id)).map(({ letter }) => letter);
  return { ...data, text: String(checkUndone(workspace, entry, { only, now: new Date() }).text) };
}

export async function undoEdits(workspace: Workspace, entry: TakenEntry, { only, agreed, now }: { only: readonly string[] | null; agreed: ReadonlySet<string>; now: Date }): Promise<Record<string, unknown>> {
  const say = notionEditsTexts();
  const back = new Set(entry.back ?? []);
  const { all, chosen: asked } = chosenOf(workspace, entry, only);
  const chosen = asked.filter(({ id }) => !back.has(id));
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const stuck = chosen.flatMap((one): Left[] => { const text = cantGoBack(workspace, one, context); return text === null ? [] : [{ id: one.id, text }]; });
  const possible = chosen.filter(stands).filter(({ id }) => !stuck.some((one) => one.id === id));
  const changed = possible.filter((one) => !same(holds(workspace, one), one.came) && !same(holds(workspace, one), one.was));
  const named = ({ id, target, property }: One) => ({ id, target, property });
  if (changed.some(({ id }) => !agreed.has(id))) {
    const lines = changed.filter(({ id }) => !agreed.has(id)).map((one) => {
      const { title, property, quoted: { brain: was } } = one.shown;
      return say.changed_since(title, property, heldShown(workspace, one, context), was);
    });
    return { n: entry.n, asks: true, undone: [], changed: changed.map(named), stuck: [], publish: [], text: `${lines.join("\n")}\n` };
  }
  const undone: One[] = [];
  const moved = new Set<string>();
  for (const one of possible) {
    const there = same(holds(workspace, one), one.was);
    if (!there && !putBack(workspace, one, now)) { stuck.push({ id: one.id, text: say.stuck_rule(one.shown.title, one.shown.property) }); continue; }
    undone.push(one);
    if (!there) moved.add(one.target);
  }
  const text = saysUndone(entry, undone, undone.map((one) => inNotion(workspace, one, context)), stuck);
  const data = { n: entry.n, undone: undone.map(named), changed: [], stuck: stuck.map(({ id }) => ({ id })), publish: [...moved], text };
  if (undone.length === 0) return data;
  const takenIn = readTakenIn(workspace.root) ?? noneTakenIn();
  for (const { id } of undone) back.add(id);
  const next: TakenEntry = { ...entry, back: [...back], ...(all.every(({ id }) => back.has(id)) ? { undone: true as const } : {}) };
  workspace.writeText(TAKEN_IN_PATH, serializeTakenIn({ ...takenIn, taken: takenIn.taken.map((one) => (one.n === entry.n ? next : one)) }));
  const log: LogEntry[] = [{ op: "edits-undo", id: "-", title: "", pairs: [["n", String(entry.n)], ["count", String(undone.length)]] }];
  await commitOrFinish(workspace, { command: "undo", n: entry.n, ...(only === null ? {} : { list: only.join(",") }), joins: new Map(), planning: undefined, log, data }, now);
  return data;
}
