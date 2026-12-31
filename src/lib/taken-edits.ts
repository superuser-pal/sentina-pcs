import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import { applyNotionCorrection, putFieldValue } from "./apply.ts";
import type { EditsSwitch } from "./edits-switch.ts";
import { BrainError } from "./errors.ts";
import { generateId } from "./ids.ts";
import { isRecord } from "./input.ts";
import type { LogEntry } from "./log.ts";
import type { Note } from "./notes.ts";
import { brainFieldValue, correctionFields, pendingCorrections, settlePublished, type PlannedCorrection } from "./notion-corrections.ts";
import { letterOf, shownEdit, shownLifecycle, TAKEN_AT_MOST, type Shown } from "./notion-edits.ts";
import { shownProposal } from "./proposal-read.ts";
import { writeProposal } from "./proposals.ts";
import { contextFor, requireSuppressions } from "./suppressions.ts";
import { brainChangedToo, labelOf, sortPlan, type SyncPlan } from "./sync.ts";
import { neverCompared, nextNumber, noneTakenIn, readTakenIn, serializeTakenIn, TAKEN_IN_PATH, type TakenEntry, type TakenIn, type TakenLifecycle } from "./taken-in.ts";
import { formatDate } from "./time.ts";
import { commitOrFinish } from "./unfinished-take.ts";
import type { Workspace } from "./workspace.ts";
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

export function markEdits(workspace: Workspace, plan: SyncPlan, edits: EditsSwitch): void {
  plan.edits = edits;
  if (!edits.on) return;
  const queued = new Set(readTakenIn(workspace.root)?.queued ?? []);
  const planned = new Set<unknown>([...plan.corrections, ...plan.withdrawn].map(({ proposal }) => proposal));
  const waited = [...pendingCorrections(workspace).values()].filter((note) => queued.has(note.id) && !planned.has(note.id) && workspace.get(String(note.attributes.target)) !== undefined).map((note) => fromProposal(workspace, note));
  const justJoined = (item: PlannedCorrection): boolean => { const note = workspace.get(item.target); return note === undefined || neverCompared(note); };
  const askedBefore = (item: PlannedCorrection): boolean => workspace.notes.some(({ type, attributes: a }) => type === "proposal" && a.kind === "notion_correction" && a.closed_reason === "withdrawn" && a.target === item.target && a.field === item.field && isDeepStrictEqual(a.after ?? null, item.value ?? null));
  const fresh = [...plan.corrections.filter((item) => (item.proposal === undefined ? !justJoined(item) && !askedBefore(item) : queued.has(item.proposal))), ...waited];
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
  if (target === undefined || !isDeepStrictEqual(brainFieldValue(target, item.field), item.before)) return null;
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
  update(item: Record<string, unknown>): boolean;
}

export async function takeEdits(workspace: Workspace, { plan, now, dryRun, update }: TakeRequest): Promise<{ outcomes: Map<string, Taken>; edits: EditsReply | null; written: string[] }> {
  const outcomes = new Map<string, Taken>();
  const lifecycle: TakenLifecycle[] = [];
  for (const item of plan.corrections) if (item.takes === true) {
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
  const entry = (readTakenIn(workspace.root)?.taken ?? []).find(({ edits }) => edits?.some((id) => proposals.includes(id)));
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

export function withQueue(takenIn: TakenIn | null, queued: readonly string[]): string | null {
  const before = takenIn ?? noneTakenIn();
  const next = { ...before, queued: [...queued] };
  return serializeTakenIn(before) === serializeTakenIn(next) ? null : serializeTakenIn(next);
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
    const shown = shownEdit(workspace, { ...shownProposal(proposal, workspace, context).attributes, after: came }, context);
    if (workspace.get(String(a.target)) === undefined) return { letter, id, property: shown.property };
    return { letter, id, target: String(a.target), field: String(a.field), property: String(a.property), proposal, was: a.before, came, shown };
  });
  const options = lifecycle.map(({ id, was, now }, index) => {
    const letter = letterOf(edits.length + index);
    const note = workspace.get(id);
    return note === undefined ? { letter, id, property: null } : { letter, id, target: id, field: "lifecycle", property: "Lifecycle", was, came: now, shown: shownLifecycle(workspace, note, was, now, context) };
  });
  return [...facts, ...options];
}

const stands = (one: One | { property: string | null }): one is One => "target" in one;

function replyOf(workspace: Workspace, entry: TakenEntry): EditsReply {
  const say = notionEditsTexts();
  const values = valuesOf(workspace, entry).filter(stands);
  const line = ({ shown }: One): string => say.changed(shown.title, shown.property, shown.fresh ? say.fresh : shown.brain, shown.notion);
  const text = values.length === 1 ? say.came_in_one(line(values[0]!), entry.n) : say.came_in(values.map((one) => say.lettered(one.letter, line(one))).join("\n"), entry.n);
  return { n: entry.n, items: values.map(({ letter, id, target, property }) => ({ letter, id, target, property })), text };
}

const NOTE_ID = /^[a-z]{2,4}-[0-9a-hjkmnp-tv-z]{8}$/;
const goneFrom = (workspace: Workspace, value: unknown): string | undefined => (Array.isArray(value) ? value : [value]).find((one): one is string => typeof one === "string" && NOTE_ID.test(one) && workspace.get(one) === undefined);

export async function undoEdits(workspace: Workspace, entry: TakenEntry, { only, agreed, now }: { only: readonly string[] | null; agreed: ReadonlySet<string>; now: Date }): Promise<Record<string, unknown>> {
  const say = notionEditsTexts();
  const all = valuesOf(workspace, entry);
  const unknown = only?.find((letter) => !all.some((one) => one.letter === letter));
  if (unknown !== undefined) throw new BrainError("USAGE", say.no_letter(entry.n, unknown));
  const back = new Set(entry.back ?? []);
  const chosen = all.filter(({ letter, id }) => (only === null || only.includes(letter)) && !back.has(id));
  const holds = (one: One): unknown => brainFieldValue(workspace.get(one.target)!, one.field);
  const same = (a: unknown, b: unknown): boolean => isDeepStrictEqual(a ?? null, b ?? null);
  const possible = chosen.filter(stands).filter((one) => same(holds(one), one.was) || goneFrom(workspace, one.was) === undefined);
  const changed = possible.filter((one) => !same(holds(one), one.came) && !same(holds(one), one.was));
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const named = ({ id, target, property }: One) => ({ id, target, property });
  if (changed.some(({ id }) => !agreed.has(id))) {
    const lines = changed.filter(({ id }) => !agreed.has(id)).map((one) => {
      const { title, property, quoted: { brain: was } } = one.shown;
      const current = one.proposal === undefined ? shownLifecycle(workspace, workspace.get(one.target)!, String(holds(one)), one.came as string, context).quoted.brain : shownEdit(workspace, { ...shownProposal(one.proposal, workspace, context).attributes, before: holds(one) ?? null }, context).quoted.brain;
      return say.changed_since(title, property, current, was);
    });
    return { n: entry.n, asks: true, undone: [], changed: changed.map(named), stuck: [], publish: [], text: `${lines.join("\n")}\n` };
  }
  const stuck = chosen.filter((one) => !stands(one) || !possible.includes(one)).map((one) => ({ one, text: stands(one) ? say.stuck(one.shown.title, one.shown.property, one.shown.quoted.brain) : say.stuck_note(one.property) }));
  const undone: One[] = [];
  const moved = new Set<string>();
  for (const one of possible) {
    if (same(holds(one), one.was)) { undone.push(one); continue; }
    const start = workspace.checkpoint();
    const note = workspace.get(one.target)!;
    const document = workspace.edit(note);
    const today = formatDate(now);
    putFieldValue(document.attributes, note, one.field, one.was, { date: today, today, source: `user-correction:${one.id}` });
    workspace.save(note.path, document, [one.field]);
    if (workspace.newErrors().length > 0) { workspace.restore(start); stuck.push({ one, text: say.stuck_rule(one.shown.title, one.shown.property) }); continue; }
    undone.push(one);
    moved.add(note.id);
  }
  const text = (published: boolean): string => {
    const lines = undone.length === 0 ? [] : undone.length === 1 ? [say.undone_one({ ...undone[0]!.shown, ...undone[0]!.shown.quoted }, published)] : [say.undone(undone.map(({ letter, shown }) => say.lettered(letter, say.changed(shown.title, shown.property, shown.notion, shown.fresh ? say.empty : shown.brain))).join("\n"), published)];
    return `${[...lines, ...stuck.map((one) => one.text)].join("\n") || firstListTexts().already_undone(entry.n)}\n`;
  };
  const data = { n: entry.n, undone: undone.map(named), changed: [], stuck: stuck.map(({ one }) => ({ id: one.id })), publish: [...moved], text: text(false), text_published: text(true) };
  if (undone.length === 0) return data;
  const takenIn = readTakenIn(workspace.root) ?? noneTakenIn();
  for (const { id } of undone) back.add(id);
  const next: TakenEntry = { ...entry, back: [...back], ...(all.every(({ id }) => back.has(id)) ? { undone: true as const } : {}) };
  workspace.writeText(TAKEN_IN_PATH, serializeTakenIn({ ...takenIn, taken: takenIn.taken.map((one) => (one.n === entry.n ? next : one)) }));
  const log: LogEntry[] = [{ op: "edits-undo", id: "-", title: "", pairs: [["n", String(entry.n)], ["count", String(undone.length)]] }];
  await commitOrFinish(workspace, { command: "undo", n: entry.n, ...(only === null ? {} : { list: only.join(",") }), joins: new Map(), planning: undefined, log, data }, now);
  return data;
}
