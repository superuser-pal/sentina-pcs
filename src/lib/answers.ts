import { existsSync } from "node:fs";
import { realpath } from "node:fs/promises";
import { join } from "node:path";

import type { Brain } from "./brain.ts";
import { carriedText, namesIn, type CarriedText } from "./carried-text.ts";
import type { Warning } from "./command.ts";
import { BrainError } from "./errors.ts";
import { refuseInterruptedWrite } from "./journal.ts";
import { checkLayer, type LayerCheck } from "./key-layer-checks.ts";
import { keyRules, selectKeyLayer, type KeyLayer, type KeyRule } from "./key-layer.ts";
import { modulesOf } from "./modules.ts";
import { readMyRules } from "./my-rules.ts";
import { scanNotes, type Note } from "./notes.ts";
import { briefsOf, matchPlaces, placeLine, placeName, type PlaceBrief, type PlaceName } from "./place.ts";
import { languageOf } from "./spanish.ts";
import { queryContext, readNotes, searchCandidates, type QueryCandidate, type QueryContext, type QueryType, type ReadNote, type Unresolved } from "./query.ts";
import { localNotes, type LocalNotes } from "./reach.ts";
import { NO_CALLER, buildPack, listMemories, readCaller, readWork, searchMemories, shownMemories, trackLists, type ListedMemory, type Pack, type PackMemory, type RecallCaller, type Search, type TrackList } from "./recall.ts";
import { leftOutCounts } from "./scan-warnings.ts";
import { checkOf } from "./searchable.ts";
import { isSessionDocument } from "./session-document.ts";
import { guardPin } from "./skills-pin.ts";
import { installedProduct } from "./skills.ts";
import { styleLines } from "./style.ts";
import { answerNote, contextFor, nothingRestricted, requireSuppressions, viewDependencies, withheldView, type Loaded, type WithheldView } from "./suppressions.ts";
import { notionLastRead } from "./sync-pull.ts";
import { viewDeriver } from "./views-write.ts";
import { waitingChanges } from "./waiting-changes.ts";
import { localDate } from "./weekly-state.ts";

export { countDeliveries, type DeliveredItem } from "./memory-deliveries.ts";

export const RULES_BLOCK_LINE = "The brain's own rules, in AGENTS.md between its rules markers; an upgrade changes them, you don't.";

export type AnswerCaller = { folder: string; place?: string } | "the brain itself";
export interface Answer<Data> { data: Data; warnings: Warning[]; unread: number }

export interface Candidates { query: string; tokens: string[]; context: QueryContext; candidates: QueryCandidate[]; unresolved?: Unresolved }
export interface Read { context: QueryContext; notes: ReadNote[] }
export interface FoundPlace {
  query: string;
  place: (PlaceName & { briefs: PlaceBrief[]; line: string }) | null;
  matches: PlaceName[];
  more: number;
  notion_last_read?: string;
}
export interface Reach {
  caller: RecallCaller & { brain: boolean };
  style: string[];
  rules_block: string;
  rules: string[];
  rules_apply_here: boolean;
  memories: ListedMemory[];
  track: TrackList[];
}

export interface WholeKeyLayer { rules: KeyRule[]; memories: PackMemory[]; layer: KeyLayer }

export async function findCandidates(brain: Brain, caller: AnswerCaller, args: { question: string; types: ReadonlySet<QueryType>; limit: number }): Promise<Answer<Candidates>> {
  const { notes, warnings, unread, context, rule } = await openWithRule(brain, caller, false);
  const language = languageOf(args.question);
  const tokens = language.terms(args.question);
  const found = searchCandidates(notes, tokens, args.types, context, rule.eligible, undefined, language);
  return {
    data: { query: args.question, tokens, context, candidates: found.candidates.slice(0, args.limit), ...(found.unresolved === null ? {} : { unresolved: found.unresolved }) },
    warnings, unread: unread.length,
  };
}

export async function readInFull(brain: Brain, caller: AnswerCaller, args: { ids: readonly string[]; historical: boolean }): Promise<Answer<Read>> {
  const { notes, loaded, warnings, unread, context, rule } = await openWithRule(brain, caller, args.historical);
  const waiting = waitingChanges(notes, contextFor(notes, loaded));
  const read = readNotes(notes, args.ids, rule.eligible, rule.viewWithheld)
    .map((note) => (note.status === "ok" && waiting.has(note.id) ? { ...note, waiting: waiting.get(note.id)! } : note));
  return { data: { context, notes: read }, warnings, unread: unread.length };
}

const MATCHES_SHOWN = 5;

export async function findPlace(brain: Brain, words: string, now: Date): Promise<Answer<FoundPlace>> {
  const { notes, loaded, warnings, unread, rule } = await openWithRule(brain, "the brain itself", false);
  const shown = [...new Map(notes.map((note) => [note.id, note])).values()].flatMap((note) => {
    const kept = ["domain", "area", "project"].includes(note.type) ? rule.eligible(note) : null;
    return kept === null ? [] : [kept];
  });
  const domainsOn = modulesOf(brain.config).domains;
  const found = matchPlaces(shown, words, domainsOn);
  const lastRead = await notionLastRead(brain.root);
  const read = lastRead === undefined ? {} : { notion_last_read: lastRead };
  const [only] = found;
  if (only === undefined || found.length > 1) {
    const matches = found.slice(0, MATCHES_SHOWN).map((note) => placeName(note, shown, domainsOn));
    return { data: { query: words, place: null, matches, more: found.length - matches.length, ...read }, warnings, unread: unread.length };
  }
  const named = placeName(only, shown, domainsOn);
  const briefs = briefsOf(only, shown, { stored: notes, readable: (view) => rule.eligible(view) !== null, derive: viewDeriver(notes, brain.config, loaded) });
  return { data: { query: words, place: { ...named, briefs, line: placeLine(named, shown, lastRead, localDate(now)) }, matches: [], more: 0, ...read }, warnings, unread: unread.length };
}

export async function readForTheBrain(brain: Brain, ids: readonly string[]): Promise<(id: string) => ReadNote> {
  const { data } = await readInFull(brain, "the brain itself", { ids, historical: false });
  const byId = new Map(data.notes.map((note) => [note.id, note]));
  return (id) => byId.get(id) ?? { id, status: "withheld", reason: "unknown" };
}

export async function openingPack(brain: Brain, caller: AnswerCaller, args: { budget: number; task?: string }): Promise<Answer<Pack>> {
  const { notes, loaded, warnings, unread, root, identity } = await openBrainFor(brain, caller);
  const work = await readWork(root, notes, brain.config);
  return { data: buildPack({ notes, loaded, caller: identity, work, budget: args.budget, ...(args.task === undefined ? {} : { task: args.task }) }), warnings, unread: unread.length };
}

export async function findMemories(brain: Brain, caller: AnswerCaller, args: { query: string; limit: number; includeSuperseded: boolean }): Promise<Answer<Search>> {
  const { notes, loaded, warnings, unread, identity } = await openBrainFor(brain, caller);
  return { data: searchMemories(notes, loaded, identity, args.query, args.limit, args.includeSuperseded), warnings, unread: unread.length };
}

export async function listReach(brain: Brain, caller: AnswerCaller): Promise<Answer<Reach>> {
  const { notes, loaded, warnings, unread, root, identity } = await openBrainFor(brain, caller);
  const rules = await readMyRules(brain.root);
  const inBrain = (await realpath(root)) === (await realpath(brain.root));
  return {
    data: {
      caller: { ...identity, brain: inBrain },
      style: styleLines(brain.config),
      rules_block: RULES_BLOCK_LINE,
      rules,
      rules_apply_here: inBrain,
      memories: listMemories(notes, loaded, identity),
      track: trackLists(notes, loaded, identity, inBrain),
    },
    warnings, unread: unread.length,
  };
}

export async function checkedKeyLayer(brain: Brain, today: string, args: { toCarry?: boolean } = {}): Promise<Answer<WholeKeyLayer & { checks: LayerCheck[] }>> {
  const opened = await openBrainFor(brain, "the brain itself");
  const left = args.toCarry === true ? opened.local : undefined;
  const whole = await wholeLayerOf(brain, opened, left);
  const exclusions = contextFor(opened.notes, opened.loaded);
  const eligible = (left?.shared(opened.notes) ?? opened.notes).filter((note) => nothingRestricted(note, exclusions));
  const checks = checkLayer({ ...whole.layer, memories: whole.memories }, eligible, brain.config, today);
  return { data: { ...whole, checks }, warnings: opened.warnings, unread: opened.unread.length };
}

type Opened = Awaited<ReturnType<typeof openBrainFor>>;

function layerOf(brain: Brain, { notes, loaded }: Opened, carried: CarriedText, left?: LocalNotes): KeyLayer {
  const exclusions = contextFor(notes, loaded);
  const restricted = new Set(notes.filter((note) => !nothingRestricted(note, exclusions)).map((note) => note.id));
  return selectKeyLayer(left === undefined ? notes : left.shared(notes).map(left.strip), (note) => !restricted.has(note.id), brain.config, carried);
}

async function wholeLayerOf(brain: Brain, opened: Opened, left?: LocalNotes): Promise<WholeKeyLayer> {
  const carried = carrierFrom(brain, opened, left === undefined);
  const { notes, loaded, identity } = opened;
  const pack = buildPack({ notes, loaded, caller: identity, work: { work: [], unread: null }, budget: Infinity, carried, ...(left === undefined ? {} : { local: left }) });
  return {
    rules: keyRules((await readMyRules(brain.root)).map((rule) => carried(rule, "AGENTS.md"))),
    memories: pack.memories.filter((memory) => memory.scope === "general"),
    layer: layerOf(brain, opened, carried, left),
  };
}

function carrierFrom(brain: Brain, { notes, loaded, identity, leftOut, local }: Opened, carriesLocal: boolean): CarriedText {
  const { eligible } = ruleFor(brain.root, notes, loaded, identity, false);
  const exclusions = contextFor(notes, loaded);
  const keptOut = notes.filter((note) => eligible(note) === null || !nothingRestricted(note, exclusions) || (!carriesLocal && local.has(note.id))).map((note) => note.path);
  return carriedText(brain.root, notes.map((note) => note.path), [...keptOut, ...leftOut], namesIn(brain.root));
}

export function guardAnswers(brain: Brain): void {
  refuseInterruptedWrite(brain.root);
  guardPin(brain.root, () => installedProduct().version);
}

async function openBrainFor(brain: Brain, caller: AnswerCaller) {
  guardAnswers(brain);
  const { root, caller: own } = caller === "the brain itself" ? { root: brain.root, caller: { ...NO_CALLER } } : await readCaller(caller.folder);
  const { notes, problems } = await scanNotes(brain.root);
  const identity = caller === "the brain itself" || caller.place === undefined ? own : await inPlace(brain, root, own, notes, caller.place);
  return { notes, local: localNotes(notes), loaded: requireSuppressions(brain.root), warnings: leftOutCounts(problems), leftOut: problems.map((problem) => problem.path), unread: problems.filter(({ code }) => code === "UNREADABLE" || code === "UNPARSEABLE"), root, identity };
}

async function inPlace(brain: Brain, root: string, own: RecallCaller, notes: readonly Note[], id: string): Promise<RecallCaller> {
  const place = notes.find((note) => note.id === id && (note.type === "project" || note.type === "area"));
  if (place === undefined) throw new BrainError("UNKNOWN_ID", `No area or project with id ${id}: --place takes the id brain query --place gives, and a Domain's lessons are kept for its Areas`);
  if ((await realpath(root)) !== (await realpath(brain.root))) return own;
  return place.type === "project" ? { ...own, project: id, area: null } : { ...own, project: null, area: id };
}

async function openWithRule(brain: Brain, caller: AnswerCaller, historical: boolean) {
  const opened = await openBrainFor(brain, caller);
  const { notes, loaded, identity } = opened;
  const context = caller === "the brain itself" ? { repo: null, project: null, area: null } : await queryContext(caller.folder);
  return { ...opened, context, rule: ruleFor(brain.root, notes, loaded, identity, historical) };
}

interface Rule {
  eligible: (note: Note) => Note | null;
  viewWithheld: (view: Note) => WithheldView | null;
}

function ruleFor(root: string, notes: readonly Note[], loaded: Loaded, caller: RecallCaller, historical: boolean): Rule {
  const exclusions = contextFor(notes, loaded);
  const dependencies = viewDependencies(notes, (path) => existsSync(join(root, path)));
  const viewWithheld = (view: Note) => withheldView(view, dependencies, exclusions);
  let memories: ReadonlyMap<string, Note> | undefined;
  const eligible = (note: Note): Note | null => {
    if (isSessionDocument(note)) return null;
    switch (checkOf(note.type)) {
      case "never": return null;
      case "approval-and-reach": return (memories ??= shownMemories(notes, loaded, caller, historical)).get(note.id) ?? null;
      case "what-it-rests-on": return viewWithheld(note) === null ? note : null;
      case "exclusion": return answerNote(note, exclusions);
    }
  };
  return { eligible, viewWithheld };
}
