import { createHash } from "node:crypto";

import { bodiesInGit } from "./brief-page.ts";
import type { Context } from "./eligibility.ts";
import { BrainError } from "./errors.ts";
import { assertNoProblems, isRecord, unknownKeys, type InputProblem } from "./input.ts";
import { findLogLines } from "./log-find.ts";
import type { LogEntry } from "./log.ts";
import { modulesOf } from "./modules.ts";
import { assertStagedValid, stageNotes } from "./note-new.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { namedTitle } from "./notion-corrections.ts";
import { formOf, notSent, rowSays } from "./page-form.ts";
import { compareExactly, compareLines, newIn, saidBy, unitsOf, withLines, wordOf, type Comparison, type Gap, type Unit } from "./page-lines.ts";
import { textOfReply } from "./page-text.ts";
import { publishedContentHash, renderedContent, wordingDocument, type Snapshot } from "./sync.ts";
import { contextFor, nothingRestricted, publishableNote, requireSuppressions } from "./suppressions.ts";
import { refusedArea } from "./task-areas.ts";
import { formatDate, formatTimestamp, normalizeTimestamp } from "./time.ts";
import { marksBeforeWriting, toRead, watchedDocuments, type Watched } from "./wording-candidates.ts";
import { compact, pagesToRead } from "./added-read.ts";
import { gitBodyOf, textHash } from "./wording.ts";
import type { Workspace } from "./workspace.ts";
import { addedTexts } from "../text/added-text.ts";
import { LANGUAGES } from "../text/language.ts";

const MINUTE = 60_000;
const LONGEST_SHOWN = 60;
const LONGEST_SUMMARY = 400;
const OUR_HEADINGS: ReadonlySet<string> = new Set(LANGUAGES.map((language) => unitsOf(`## ${addedTexts.all[language].your_lines}`)[0]!.key));
const onPage = (text: string): Unit[] => unitsOf(text).filter((unit) => !OUR_HEADINGS.has(unit.key));
const OUR_HEADING_ROWS: ReadonlySet<string> = new Set(LANGUAGES.map((language) => `## ${addedTexts.all[language].your_lines}`));

export interface AddedItem { letter: string; note: string; title: string; as: "body" | "input"; lines: string[]; changed: boolean }
interface Offered extends AddedItem { units: Unit[]; gaps: Gap[]; words: string[]; sent: string; page: Unit[]; sentUnits: Unit[]; compared: Comparison; edited: string }
export interface AddedList { list: string; text: string; items: AddedItem[]; unread: Array<{ note: string; title: string; reason: "block" | "text"; text: string }>; waits: number; to_read: Array<{ note: string; page_id: string }>; to_take_in: ToTakeIn[] }
export interface ToTakeIn { source: string; title: string }

const publishedOf = (note: Note): Record<string, unknown> => (isRecord(note.attributes.notion_published) ? note.attributes.notion_published : {});
const wordsAsked = (note: Note): string[] => { const asked = publishedOf(note)["@asked_text"]; return typeof asked === "string" ? asked.split(" ").filter(Boolean) : []; };
const cut = (line: string): string => (line.length > LONGEST_SHOWN ? `${line.slice(0, LONGEST_SHOWN - 1).trimEnd()}…` : line);
const shownLine = (unit: Unit): string => { const said = unit.rows[0]!.trim(); return said.replace(/^(?:(?:[-*+]|\d+[.)]|>|#{1,6}|\[[ xX]\])\s+)+/, "") || said; };
const letterOf = (at: number): string => (at < 26 ? "" : letterOf(Math.floor(at / 26) - 1)) + String.fromCharCode(97 + (at % 26));
const listed = (titles: readonly string[]): string => (titles.length < 2 ? titles.join("") : `${titles.slice(0, -1).join(", ")} ${addedTexts().and} ${titles.at(-1)}`);

function mark(workspace: Workspace, id: string, marks: Record<string, string | null>): void {
  const note = workspace.get(id)!;
  const doc = workspace.edit(note);
  const published = { ...publishedOf(note), ...marks };
  doc.attributes.notion_published = Object.fromEntries(Object.entries(published).filter(([name, value]) => value !== null || !(name in marks)));
  workspace.save(note.path, doc);
}

const seenAt = (edited: string, readAt: string): string => {
  const minute = Math.floor(Date.parse(edited) / MINUTE);
  return formatTimestamp(new Date((Math.floor(Date.parse(readAt) / MINUTE) > minute ? minute + 1 : minute) * MINUTE));
};

interface Sent { body: string; shown: string }

function shownOf(workspace: Workspace, note: Note, body: string, context: Context): Sent & { hashes: string[] } {
  const earlier = { ...note, body };
  const publishable = publishableNote(earlier, context);
  const hashes = [publishedContentHash(publishable, workspace) ?? "", publishedContentHash(earlier, workspace) ?? ""];
  const sent = hashes[0] !== hashes[1] && hashes[1] === publishedOf(note)["@content"] ? earlier : publishable;
  return { body, shown: renderedContent(sent, workspace).body ?? body, hashes };
}

async function sentLast(workspace: Workspace, note: Note, context: Context): Promise<Sent | null> {
  const published = publishedOf(note);
  const isSent = (version: ReturnType<typeof shownOf>): boolean => (wordingDocument(note) ? textHash(gitBodyOf({ ...note, body: version.body })) === published["@git_body"] : version.hashes.includes(String(published["@content"])));
  const now = shownOf(workspace, note, note.body, context);
  if (isSent(now)) return now;
  return (await bodiesInGit(workspace.root, note)).map((body) => shownOf(workspace, note, body, context)).find(isSent) ?? null;
}

interface Looked { offers: Offered[]; unread: AddedList["unread"]; marks: Map<string, Record<string, string | null>>; waits: number }

async function look(workspace: Workspace, snapshot: Snapshot, job: boolean): Promise<Looked> {
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const rows = new Map(snapshot.rows.filter((row) => row.database === "documents").map((row) => [row.page_id, row]));
  const out: Looked = { offers: [], unread: [], marks: new Map(), waits: 0 };
  for (const watched of watchedDocuments(workspace.notes)) {
    const note = workspace.get(watched.id)!;
    const row = rows.get(watched.page_id);
    if (row === undefined || !nothingRestricted(note, context)) continue;
    if (!toRead(watched, row.last_edited)) continue;
    await compare(workspace, note, watched, row, snapshot.as_of, job, context, out);
  }
  out.offers.forEach((item, at) => { item.letter = letterOf(at); });
  return out;
}

function editedSincePublish(note: Note, edited: string): boolean {
  const synced = normalizeTimestamp(note.attributes.last_synced);
  return synced === undefined || Math.floor(Date.parse(edited) / MINUTE) > Math.floor(Date.parse(synced) / MINUTE);
}

async function compare(workspace: Workspace, note: Note, watched: Watched, row: Snapshot["rows"][number], readAt: string, job: boolean, context: Context, out: Looked): Promise<void> {
  const published = publishedOf(note);
  const title = namedTitle(note, context);
  const waits = (): void => { out.waits += 1; out.marks.set(note.id, { "@text_waits": watched.since ?? row.last_edited }); };
  const wording = row.wording;
  if (job || wording === undefined) return waits();
  const edited = wording.page_edited_at;
  const seen = { "@text_seen": seenAt(edited, readAt), "@text_waits": null };
  const unread = (reason: "block" | "text"): void => { out.unread.push({ note: note.id, title, reason, text: reason === "block" ? addedTexts().no_text(title) : addedTexts().cannot_tell(title) }); out.marks.set(note.id, seen); };
  if (wording.pending_revision || wording.pending_refresh) { out.marks.set(note.id, seen); return; }
  if (wording.unconvertible || wording.body_markdown === null) {
    if (watched.waits || editedSincePublish(note, edited)) return unread("block");
    out.marks.set(note.id, seen);
    return;
  }
  if (wordingDocument(note)) {
    if (typeof published["@notion_body"] === "string" && textHash(wording.body_markdown) === published["@notion_body"]) { out.marks.set(note.id, seen); return; }
  }
  const sent = await sentLast(workspace, note, context);
  const page = onPage(wording.body_markdown);
  if (sent === null) {
    const version = wholeOnPage(page, (await bodiesInGit(workspace.root, note)).map((body) => shownOf(workspace, note, body, context).shown));
    if (version !== null && compareLines(page, unitsOf(version))?.gaps.length === 0) { out.marks.set(note.id, seen); return; }
    return unread("text");
  }
  const sentUnits = unitsOf(sent.shown);
  const compared = compareLines(page, sentUnits);
  if (compared === null) return unread("text");
  const asked = new Set(wordsAsked(note));
  const gaps = compared.gaps.filter((gap) => !gap.reworded).map((gap) => newOnly(gap, asked)).filter((gap) => gap.units.some((unit) => unit.says));
  const noBaseline = wordingDocument(note) && typeof published["@notion_body"] !== "string";
  if (noBaseline && (compared.differs || compared.gaps.length > 0)) return unread("text");
  if (gaps.length === 0) {
    if (compared.unclear) return unread("text");
    out.marks.set(note.id, seen);
    return;
  }
  const units = gaps.flatMap((gap) => gap.units.filter((unit) => unit.says));
  out.marks.set(note.id, { "@text_waits": watched.waits ? watched.since! : row.last_edited });
  out.offers.push({
    letter: "", note: note.id, title, as: wordingDocument(note) ? "body" : "input", lines: units.map((unit) => unit.rows.join("\n").trim()), changed: compared.differs,
    units, gaps, words: units.map(wordOf), sent: sent.body, page, sentUnits, compared, edited: seenAt(edited, readAt),
  });
}

function newOnly(gap: Gap, asked: ReadonlySet<string>): Gap {
  const old = gap.units.filter((unit) => unit.says && asked.has(wordOf(unit)));
  return old.length === 0 ? gap : { ...gap, units: gap.units.filter((unit) => unit.says && !old.includes(unit)) };
}

const keyOf = ({ note, words }: Offered): string => createHash("sha256").update(JSON.stringify([note, words])).digest("hex").slice(0, 12);
const ADDED_KEY = /^agent:brain-catch-up\/\d{4}-\d{2}-\d{2}-added-([0-9a-f]{12})$/;
const addedKey = (note: Note): string | undefined => (note.type === "source" ? ADDED_KEY.exec(String(note.attributes.source_key))?.[1] : undefined);

async function toTakeIn(workspace: Workspace, { offers }: Looked): Promise<ToTakeIn[]> {
  const asked = new Set(offers.map(keyOf));
  const cited = new Set(workspace.notes.flatMap((note) => (Array.isArray(note.attributes.sources) ? note.attributes.sources : [])));
  const open = askableNotes(workspace).filter((note) => { const key = addedKey(note); return key !== undefined && !asked.has(key) && !cited.has(note.id); });
  if (open.length === 0) return [];
  const ended = new Set((await findLogLines(workspace.root, "ingest", [])).lines.map((line) => line.id));
  return open.filter((note) => !ended.has(note.id)).map((note) => ({ source: note.id, title: String(note.attributes.title) })).sort((a, b) => compareCodePoints(a.source, b.source));
}

function listOf({ offers, unread, waits }: Looked): Omit<AddedList, "to_read" | "to_take_in"> {
  const say = addedTexts();
  const blocks: string[] = [];
  if (offers.length > 0) {
    blocks.push([say.documents(offers.length), ...offers.map((item) => say.document(item.letter, item.title, item.lines.length, cut(shownLine(item.units[0]!))))].join("\n"));
    blocks.push(...offers.filter((item) => item.changed && item.as === "body").map((item) => say.also_differs(item.title)));
    blocks.push(say.shall_i);
  }
  blocks.push(...unread.map((page) => page.text));
  return {
    list: createHash("sha256").update(JSON.stringify(offers.map((item) => [item.note, item.words]))).digest("hex").slice(0, 16),
    text: blocks.join("\n\n"),
    items: offers.map(({ letter, note, title, as, lines, changed }) => ({ letter, note, title, as, lines, changed })),
    unread, waits,
  };
}

export function askableNotes(workspace: Workspace): Note[] {
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  return workspace.notes.filter((note) => nothingRestricted(note, context));
}

export async function addedList(workspace: Workspace, snapshot: Snapshot, job: boolean, now: Date, gone: readonly string[] = []): Promise<AddedList> {
  const listed = new Set(snapshot.rows.filter((row) => row.database === "documents").map((row) => compact(row.page_id)));
  const left = new Set(gone.map(compact).filter((id) => !listed.has(id)));
  const due = pagesToRead(askableNotes(workspace), snapshot);
  const toReadNow = due.filter(({ page_id }) => !left.has(compact(page_id))).map(({ id, page_id }) => ({ note: id, page_id }));
  for (const { id, page_id } of due) if (left.has(compact(page_id))) mark(workspace, id, { "@text_seen": seenAt(formatTimestamp(now), formatTimestamp(new Date(now.getTime() + MINUTE))), "@text_waits": null });
  const looked = await look(workspace, snapshot, job);
  for (const [id, marks] of looked.marks) mark(workspace, id, marks);
  await workspace.commit([], now);
  return { ...listOf(looked), to_read: job ? [] : toReadNow, to_take_in: job ? [] : await toTakeIn(workspace, looked) };
}

export interface AddedTaken { taken: Array<{ note: string; title: string; as: "body" | "input"; source: string | null }>; left: Array<{ note: string; title: string }>; to_take_in: ToTakeIn[]; text: string }
export interface OtherAdded { other_list: true; list: string; to_take_in: ToTakeIn[]; text: string }

function answersOf(value: unknown): { list: string; take: string[]; leave: string[] } {
  if (!isRecord(value)) assertNoProblems([{ pointer: "", message: "must be an object" }]);
  const given = value as Record<string, unknown>;
  const problems: InputProblem[] = unknownKeys(given, ["list", "take", "leave"], "");
  if (typeof given.list !== "string") problems.push({ pointer: "/list", message: "must be the id of the list that was shown" });
  const letters = (name: "take" | "leave"): string[] => {
    const said = given[name] ?? [];
    if (Array.isArray(said) && said.every((letter) => typeof letter === "string")) return said;
    problems.push({ pointer: `/${name}`, message: "must be a list of the letters of the list" });
    return [];
  };
  const [take, leave] = [letters("take"), letters("leave")];
  leave.forEach((letter, at) => { if (take.includes(letter)) problems.push({ pointer: `/leave/${at}`, message: `${letter} is in take too` }); });
  assertNoProblems(problems);
  return { list: given.list as string, take, leave };
}

export async function answerAdded(workspace: Workspace, snapshot: Snapshot, input: unknown, now: Date): Promise<AddedTaken | OtherAdded> {
  const answers = answersOf(input);
  const looked = await look(workspace, snapshot, false);
  const list = listOf(looked);
  if (answers.list !== list.list) return { other_list: true, list: list.list, to_take_in: await toTakeIn(workspace, looked), text: addedTexts().other_list(list.text) };
  const pick = (name: "take" | "leave"): Offered[] => {
    assertNoProblems(answers[name].flatMap((letter, at) => (looked.offers.some((item) => item.letter === letter) ? [] : [{ pointer: `/${name}/${at}`, message: `${letter} is no letter of the list` }])));
    return looked.offers.filter((item) => answers[name].includes(item.letter));
  };
  const [take, leave] = [pick("take"), pick("leave")];
  const log: LogEntry[] = [];
  const sources = new Map(take.filter((item) => item.as === "input").map((item) => [item.note, takeAsInput(workspace, workspace.get(item.note)!, item, now)]));
  await workspace.commit([], now);
  const taken = take.map((item) => {
    if (item.as === "body") takeIntoBody(workspace, workspace.get(item.note)!, item, now);
    const source = sources.get(item.note) ?? null;
    settle(workspace, item);
    log.push({ op: "text-added", id: item.note, title: item.title, pairs: [["lines", item.lines.length], ...(source === null ? [] : [["source", source] as const])] });
    return { note: item.note, title: item.title, as: item.as, source };
  });
  for (const item of leave) {
    const made = workspace.notes.find((note) => addedKey(note) === keyOf(item));
    if (made !== undefined) log.push({ op: "ingest", id: made.id, title: String(made.attributes.title), pairs: [["created", 0], ["proposals", 0], ["tasks", 0]] });
    settle(workspace, item);
    log.push({ op: "text-left", id: item.note, title: item.title, pairs: [["lines", item.lines.length]] });
  }
  assertStagedValid(workspace, new Map());
  await workspace.commit(log, now);
  const takenNow = new Set(taken.map((item) => item.source));
  const to_take_in = (await toTakeIn(workspace, { ...looked, offers: looked.offers.filter((item) => !take.includes(item) && !leave.includes(item)) })).filter(({ source }) => !takenNow.has(source));
  const say = addedTexts();
  const text = [...(take.length > 0 ? [say.taken(listed(take.map((item) => item.title)))] : []), ...(leave.length > 0 ? [say.left(listed(leave.map((item) => item.title)))] : [])].join("\n");
  return { taken, left: leave.map(({ note, title }) => ({ note, title })), to_take_in, text };
}

function settle(workspace: Workspace, item: Offered): void {
  const words = [...new Set([...wordsAsked(workspace.get(item.note)!), ...item.words])];
  mark(workspace, item.note, { "@asked_text": words.join(" "), "@text_seen": item.edited, "@text_waits": null });
}

function takeIntoBody(workspace: Workspace, note: Note, item: Offered, now: Date): void {
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const shown = shownOf(workspace, note, note.body, context).shown;
  const target = unitsOf(shown.split("\n").length === note.body.split("\n").length ? shown : note.body);
  const doc = workspace.edit(note);
  doc.body = withLines(note.body, target, item.sentUnits, item.page, item.compared, item.gaps, addedTexts().your_lines);
  doc.attributes.updated = formatDate(now);
  workspace.save(note.path, doc, ["body"]);
  const after = workspace.get(note.id)!;
  if (note.body === item.sent) mark(workspace, note.id, { "@git_body": textHash(gitBodyOf(after)), "@content": publishedContentHash(after, workspace) ?? textHash(gitBodyOf(after)) });
}

function takeAsInput(workspace: Workspace, note: Note, item: Offered, now: Date): string {
  const body = item.gaps.map((gap) => gap.units.flatMap((unit, at) => [...(at > 0 && unit.blank ? [""] : []), ...unit.rows]).join("\n")).join("\n\n");
  const { area, projects } = note.attributes;
  const pointer = (): string => "";
  const staged = stageNotes(workspace, [{
    type: "source", title: addedTexts().source_title(item.title), body,
    frontmatter: {
      source_key: `agent:brain-catch-up/${formatDate(now)}-added-${keyOf(item)}`, kind: "note", summary: cut2(addedTexts().source_summary(item.title)),
      ...(area === undefined || refusedArea(workspace, "source", area) !== undefined ? {} : { area }), ...(projects === undefined ? {} : { projects }),
    },
  }], pointer, { now });
  assertStagedValid(workspace, staged.pointers);
  return staged.created[0]?.id ?? staged.skipped[0]!.existing;
}

const cut2 = (summary: string): string => (summary.length > LONGEST_SUMMARY ? `${summary.slice(0, LONGEST_SUMMARY - 1)}…` : summary);

export interface PageToReplace { note: string; page_edited_at: string; markdown: string; whole: boolean; comments?: "none" | "some" | "unread" }
export interface Replacement { do: "replace" | "comments" | "write" | "stays"; note: string; lines: string[]; reworded: string[]; body: string | null; said: boolean; text: string }

function pageOf(value: unknown): PageToReplace {
  if (!isRecord(value)) assertNoProblems([{ pointer: "", message: "must be an object" }]);
  const given = value as Record<string, unknown>;
  const problems: InputProblem[] = unknownKeys(given, ["note", "page_edited_at", "markdown", "whole", "comments"], "");
  if (typeof given.note !== "string") problems.push({ pointer: "/note", message: "must be the id of a Document" });
  if (typeof given.markdown !== "string") problems.push({ pointer: "/markdown", message: "must be the page's Markdown, as Notion gave it" });
  if (typeof given.whole !== "boolean") problems.push({ pointer: "/whole", message: "must be true, or false when the reply was cut or left blocks out" });
  if (normalizeTimestamp(given.page_edited_at) === undefined) problems.push({ pointer: "/page_edited_at", message: "must be an ISO 8601 UTC timestamp" });
  if (given.comments !== undefined && !["none", "some", "unread"].includes(String(given.comments))) problems.push({ pointer: "/comments", message: "must be none, some or unread" });
  assertNoProblems(problems);
  return { ...given, page_edited_at: normalizeTimestamp(given.page_edited_at)! } as unknown as PageToReplace;
}

export async function beforeReplacing(workspace: Workspace, input: unknown, now: Date): Promise<Replacement> {
  const given = pageOf(input);
  const note = workspace.get(given.note);
  if (note === undefined) throw new BrainError("UNKNOWN_ID", `No note with id ${given.note}`);
  if (note.type !== "reference" || typeof note.attributes.notion !== "string") assertNoProblems([{ pointer: "/note", message: `${given.note} is no Document with a page in Notion` }]);
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const say = addedTexts();
  const title = namedTitle(note, context);
  const reply = (outcome: Partial<Replacement> & Pick<Replacement, "do">): Replacement => ({ note: note.id, lines: [], reworded: [], body: null, said: false, text: "", ...outcome });
  const asked = new Set(wordsAsked(note));
  const hasUnasked = (units: readonly Unit[]): boolean => publishedOf(note)["@text_waits"] === undefined && units.some((unit) => !asked.has(wordOf(unit)));
  const stays = async (typed: readonly Unit[] = []): Promise<Replacement> => {
    const said = publishedOf(note)["@text_kept"] === given.page_edited_at;
    if (!said) {
      mark(workspace, note.id, { "@text_kept": given.page_edited_at, ...(hasUnasked(typed) ? { "@text_waits": given.page_edited_at } : marksBeforeWriting(note, given.page_edited_at)) });
      await workspace.commit([], now);
    }
    return reply({ do: "stays", said, lines: linesIn(typed), text: said ? "" : say.stays(title) });
  };
  const onceNobodyCommented = async (then: Replacement | (() => Promise<Replacement>), typed: readonly Unit[] = []): Promise<Replacement> => {
    if (given.comments === undefined) return reply({ do: "comments", lines: linesIn(typed) });
    if (given.comments !== "none") return stays(typed);
    return typeof then === "function" ? then() : then;
  };
  if (!given.whole) return stays();
  const target = renderedContent(publishableNote(note, context), workspace).body ?? note.body;
  const sent = await sentLast(workspace, note, context);
  const versions = sent !== null ? [sent.shown] : [note.body, ...await bodiesInGit(workspace.root, note)].flatMap((body) => [shownOf(workspace, note, body, context).shown, renderedContent({ ...note, body }, workspace).body ?? body]);
  const raw = formOf(given.markdown, "notion").filter((row) => !OUR_HEADING_ROWS.has(row.says));
  const beyond = (text: string): string[] | null => notSent(raw, formOf(text, "brain"))?.map(rowSays) ?? null;
  if ([target, ...versions].some((text) => beyond(text)?.length === 0)) return onceNobodyCommented(reply({ do: "replace" }));
  const markdown = textOfReply(given.markdown);
  if (markdown === null) return stays();
  const page = onPage(markdown);
  const base = sent?.shown ?? wholeOnPage(page, versions);
  const others = base === null ? null : beyond(base);
  const baseUnits = unitsOf(base ?? "");
  const compared = compareExactly(page, baseUnits);
  if (others === null || compared === null) return stays();
  const typed = compared.gaps.flatMap((gap) => gap.units.filter((unit) => unit.says));
  const paired = new Set(compared.pairs.values());
  const ofTheBrain = new Set([...baseUnits.filter((_, index) => !paired.has(index)), ...(sent === null ? versions.flatMap(unitsOf) : [])].map((unit) => unit.key));
  if (!sameRows(others, saidBy(typed)) || typed.some((unit) => unit.inToggle || ofTheBrain.has(unit.key))) return stays(typed);
  const mine = newIn(unitsOf(target), baseUnits, compared.gaps);
  if (mine.length === 0) return onceNobodyCommented(reply({ do: "replace" }));
  return onceNobodyCommented(async () => {
    const changed = new Set(compared.gaps.filter((gap) => gap.reworded).flatMap((gap) => gap.units));
    if (hasUnasked(mine.filter((unit) => !changed.has(unit)))) {
      mark(workspace, note.id, { "@text_waits": given.page_edited_at });
      await workspace.commit([], now);
    }
    const reworded = mine.filter((unit) => changed.has(unit)).map((unit) => cut(shownLine(unit)));
    return reply({
      do: "write", lines: linesIn(mine), reworded, body: withLines(target, unitsOf(target), baseUnits, page, compared, compared.gaps, say.your_lines),
      text: [say.kept(title), ...(reworded.length > 0 ? [say.reworded(reworded)] : [])].join("\n"),
    });
  }, mine);
}

const linesIn = (units: readonly Unit[]): string[] => units.map((unit) => unit.rows.join("\n").trim());

const sameRows = (left: readonly string[], right: readonly string[]): boolean => JSON.stringify([...left].sort()) === JSON.stringify([...right].sort());

function wholeOnPage(page: readonly Unit[], versions: readonly string[]): string | null {
  const held = versions.filter((text) => { const units = unitsOf(text); return units.length > 0 && compareLines(page, units)?.differs === false; });
  return held.sort((a, b) => unitsOf(b).length - unitsOf(a).length)[0] ?? null;
}

export function requireDocuments(config: Record<string, unknown>, message: string): void {
  if (!modulesOf(config).documents) throw new BrainError("MODULE_OFF", message);
}
