import type { Command, CommandResult } from "../lib/command.ts";
import type { Brain } from "../lib/brain.ts";
import { BRIEF_FAILURE_REASONS } from "../lib/brief-failure.ts";
import { flatLines, holdsNoOneElses, knownFrom, linesOf, planSection, printOf, textIds, toPutBack, type Edit, type Known, type Line, type SectionPlan } from "../lib/brief-lines.ts";
import { childrenByToken, childrenFromReplies, endUnderway, forgetSaved, lastSaved, noteUnderway, onceInGit, readPage, readSince, readUnderway, saveText, toRestore, withPrints, type Children, type PageRead, type Underway } from "../lib/brief-page.ts";
import { BrainError } from "../lib/errors.ts";
import { isRecord } from "../lib/input.ts";
import type { Note } from "../lib/notes.ts";
import { NOTION_PACE, Reader } from "../lib/notion-read.ts";
import { notionAccess, notionCall } from "../lib/notion-token.ts";
import { PAGE_READ } from "../lib/page-read.ts";
import { withPublishLock } from "../lib/records-lock.ts";
import { sectionName } from "../lib/space-names.ts";
import { recordPublication } from "../lib/sync-pull.ts";
import { briefToWrite, record, type BriefToWrite } from "../lib/sync.ts";
import { formatTimestamp } from "../lib/time.ts";
import { Workspace } from "../lib/workspace.ts";
import { spaceTexts } from "../text/space.ts";

const LINES = "@lines";
const ANSWERS = ["yours", "brain"] as const;
const FAILED_BY_HAND = BRIEF_FAILURE_REASONS.filter((reason) => reason !== "SECTION_NOT_FOUND");
type Sections = Record<string, SectionPlan>;

interface Asked { answer?: string; question?: string; back: boolean; failed?: string; code?: string }

export const syncBriefCommand: Command = {
  name: "sync brief",
  usage: "brain sync brief <id> [--page <folder>] [--answer yours|brain --question <asked> | --back] [--json] | brain sync brief <id> --failed <TEMPLATE_NOT_APPLIED|WRITE_REFUSED> [--code <Notion's code>]", summary: "Read an Area's or a project's brief in Notion and say which lines to write, keeping what you wrote; with nothing left to write, record it.",
  options: { page: "string", answer: "string", question: "string", back: "boolean", failed: "string", code: "string" }, maxPositionals: 1, needsBrain: true,
  async run({ args, brain, now, environment }) {
    const id = args.positionals[0];
    if (id === undefined) throw new BrainError("USAGE", "sync brief needs the id of an Area or a project");
    const asked: Asked = { answer: args.options.answer as string | undefined, question: args.options.question as string | undefined, back: args.options.back === true, failed: args.options.failed as string | undefined, code: args.options.code as string | undefined };
    checkOptions(asked);
    return withPublishLock(brain!.root, async () => {
      const workspace = await Workspace.open(brain!);
      const note = workspace.get(id);
      if (note === undefined) throw new BrainError("UNKNOWN_ID", `No note with id ${id}`);
      const brief = briefToWrite(workspace, note);
      if (brief === null) throw new BrainError("USAGE", spaceTexts().brief_no_page(id));
      if (asked.failed !== undefined) return failed(brain!, workspace, note, brief, asked.failed, now, asked.code);
      const folder = args.options.page as string | undefined;
      const env = environment.env ?? process.env;
      let children: Children;
      if (folder !== undefined) children = await childrenFromReplies(folder, readSince(now, await readUnderway(brain!.root, brief.page)));
      else {
        const access = await notionAccess(brain!.root, brain!.config, environment.secureStore, env);
        children = access.path === "program" ? childrenByToken(new Reader(async (method, path, body) => notionCall(brain!.root, access, method, path, body), environment.notionPace ?? NOTION_PACE)) : async (block) => ({ block });
      }
      return write(brain!, workspace, note, brief, children, asked, now);
    });
  },
};

function checkOptions({ answer, question, back, failed: reason, code }: Asked): void {
  if ([answer !== undefined, back, reason !== undefined].filter(Boolean).length > 1) throw new BrainError("USAGE", "--answer, --back and --failed are separate: give one");
  if (answer !== undefined && !(ANSWERS as readonly string[]).includes(answer)) throw new BrainError("USAGE", `--answer takes ${ANSWERS.join(" or ")}`);
  if ((answer === undefined) !== (question === undefined)) throw new BrainError("USAGE", "--answer goes with --question, the asked of the question it answers");
  if (reason !== undefined && !(FAILED_BY_HAND as readonly string[]).includes(reason)) throw new BrainError("USAGE", `--failed takes ${FAILED_BY_HAND.join(" or ")}`);
  if (code !== undefined && reason !== "WRITE_REFUSED") throw new BrainError("USAGE", "--code goes with --failed WRITE_REFUSED");
}

const publishedOf = (note: Note): Record<string, unknown> => isRecord(note.attributes.notion_published) ? note.attributes.notion_published : {};

async function save(brain: Brain, workspace: Workspace, note: Note, brief: BriefToWrite, published: Record<string, unknown>, now: Date): Promise<void> {
  const at = formatTimestamp(now);
  const { records } = record(workspace, { records: [{ id: note.id, notion: brief.page, synced_at: at, published: { ...published, [PAGE_READ]: at } }] });
  if (records[0]!.result !== "recorded") throw new BrainError("INPUT_INVALID", `sync brief: ${String(records[0]!.reason)}`);
  await workspace.commit([], now);
  await recordPublication(brain.root, now);
}

async function failed(brain: Brain, workspace: Workspace, note: Note, brief: BriefToWrite, reason: string, now: Date, code?: string): Promise<CommandResult> {
  await save(brain, workspace, note, brief, { "@content_failed": { hash: brief.hash, reason, ...(code === undefined ? {} : { notion_code: code }) } }, now);
  return { data: { id: note.id, page_id: brief.page, state: "failed", reason, recorded: true }, exitCode: 1, human: spaceTexts().brief_failed(reason) };
}

function linesBySection(value: unknown): Record<string, string> {
  return isRecord(value) ? Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string")) : {};
}

const toggleHeading = (name: string): Record<string, unknown> => ({ object: "block", type: "heading_2", heading_2: { rich_text: [{ type: "text", text: { content: name } }], is_toggleable: true } });
const each = <T>(sections: Sections, take: (plan: SectionPlan) => T): Record<string, T> => Object.fromEntries(Object.entries(sections).map(([name, plan]) => [name, take(plan)]));

async function write(brain: Brain, workspace: Workspace, note: Note, brief: BriefToWrite, children: Children, asked: Asked, now: Date): Promise<CommandResult> {
  const names = Object.fromEntries(Object.keys(brief.sections).map((name) => [name, sectionName(workspace.config, brief.database, name)]));
  const page = await readPage(children, brief.page, names);
  const head = { id: note.id, page_id: brief.page };
  if (page.missing.length > 0) return { data: { ...head, state: "read", read: page.missing }, human: spaceTexts().brief_to_read(page.missing.length) };

  const published = publishedOf(note);
  const recorded = linesBySection(published[LINES]);
  const once = published[LINES] === undefined && typeof published["@content"] === "string" ? await onceInGit(brain.root, note) : new Set<string>();
  const started = await readUnderway(brain.root, brief.page);
  const neverWritten = started === null && published[LINES] === undefined && typeof published["@content"] !== "string";
  let underway: Underway = started ?? { at: "", sent: {}, dropped: {}, theirs: neverWritten ? Object.fromEntries(Object.entries(page.sections).map(([name, section]) => [name, textIds(section.blocks)])) : {}, answer: null };
  const knownWith = (words: Record<string, string[]>): Record<string, Known> => Object.fromEntries(Object.keys(names).map((name) => [name, knownFrom(recorded[name] ?? "", new Set([...once, ...(underway.sent[name] ?? [])]), new Set(underway.dropped[name] ?? []), new Set(underway.theirs[name] ?? []), new Set(words[name] ?? []))]));
  const target = Object.fromEntries(Object.entries(brief.sections).map(([name, text]) => [name, linesOf(text)]));
  if (asked.back) return putBack({ brain, workspace, note, brief, page, target, underway, now }, knownWith({}));

  const absent = Object.keys(names).filter((name) => page.sections[name]!.heading === null);
  if (absent.length > 0 && (note.type === "area" || page.toggles === 0)) {
    const saved = await saveText(brain.root, { ...head, saved_at: formatTimestamp(now), written_by_the_brain: {} }, page.sections, false);
    await noteUnderway(brain.root, brief.page, now, underway);
    return toWrite(head, saved, [{ do: "append", block: brief.page, after: null, children: absent.map((name) => toggleHeading(names[name]!)) }]);
  }
  if (absent.length > 0) return failed(brain, workspace, note, brief, "SECTION_NOT_FOUND", now);

  const plan = (from: Record<string, Known>): Sections => Object.fromEntries(Object.keys(names).map((name) => [name, planSection(page.sections[name]!.heading!, page.sections[name]!.blocks, target[name]!, from[name]!)]));
  const unanswered = plan(knownWith({}));
  const keepText = (again: boolean): Promise<string> => saveText(brain.root, { ...head, saved_at: formatTimestamp(now), written_by_the_brain: each(unanswered, (section) => section.brains) }, page.sections, again);
  let known = knownWith(underway.answer?.words ?? {});
  const inHand = underway.answer !== null && underway.answer.question === asked.question ? underway.answer : null;
  const words = inHand?.words ?? (asked.answer !== undefined && askedOf(unanswered) === asked.question ? wordsOf(unanswered) : null);
  if (asked.answer === "brain" && words !== null && inHand === null) {
    await keepText(true);
    underway = await noteUnderway(brain.root, brief.page, now, { ...underway, answer: { question: asked.question!, words } });
    known = knownWith(words);
  }
  if (asked.answer === "yours" && words !== null) {
    known = Object.fromEntries(Object.entries(knownWith({})).map(([name, own]) => [name, { ...own, yours: new Set([...own.yours, ...marked(words[name], "+")]), out: new Set([...own.out, ...marked(words[name], "-")]) }]));
    underway = await noteUnderway(brain.root, brief.page, now, { ...underway, answer: null });
    await save(brain, workspace, note, brief, { [LINES]: each(plan(known), (section) => section.lines), "@content": null }, now);
  }

  const sections = plan(known);
  const edits = inSafeOrder(Object.values(sections));
  if (edits.length > 0) {
    const saved = await keepText(false);
    await noteUnderway(brain.root, brief.page, now, { ...underway, sent: withPrints(underway.sent, each(sections, (section) => section.sent)), dropped: withPrints(underway.dropped, each(sections, (section) => section.dropped)) });
    return toWrite(head, saved, edits);
  }

  const question = Object.entries(sections).filter(([, section]) => asksOf(section).length > 0)
    .map(([name, section]) => ({ section: names[name]!, yours: section.yours, removed: section.removed, instead: section.instead }));
  const lines = each(sections, (section) => section.lines);
  const same = published["@content"] === undefined && JSON.stringify(recorded) === JSON.stringify(lines);
  if (question.length === 0 || !same) await save(brain, workspace, note, brief, { [LINES]: lines, "@content": question.length === 0 ? brief.hash : null, "@content_failed": null }, now);
  if (question.length > 0) {
    await noteUnderway(brain.root, brief.page, now, { at: "", sent: {}, dropped: {}, theirs: underway.theirs, answer: null });
    return { data: { ...head, state: "asks", asked: askedOf(sections), question }, human: spaceTexts().brief_waits };
  }
  await endUnderway(brain.root, brief.page);
  return { data: { ...head, state: "written" }, human: spaceTexts().brief_written };
}

const asksOf = (section: SectionPlan): string[] => [...section.yours.map((key) => `+${printOf(key)}`), ...[...section.removed, ...section.instead].map((key) => `-${printOf(key)}`)];
const wordsOf = (sections: Sections): Record<string, string[]> => each(sections, asksOf);
const askedOf = (sections: Sections): string => printOf(JSON.stringify(wordsOf(sections)));
const marked = (words: readonly string[] | undefined, mark: string): string[] => (words ?? []).filter((word) => word.startsWith(mark)).map((word) => word.slice(1));

function inSafeOrder(plans: readonly SectionPlan[]): Edit[] {
  const kinds: Array<Edit["do"]> = plans.some((plan) => plan.more) ? ["append"] : ["append", "update", "delete"];
  return kinds.flatMap((kind) => plans.flatMap((plan) => plan.edits.filter((edit) => edit.do === kind)));
}

function toWrite(head: { id: string; page_id: string }, saved: string | null, edits: readonly Edit[]): CommandResult {
  return { data: { ...head, state: "write", saved, edits }, human: spaceTexts().brief_to_write(edits.length) };
}

interface Putting { brain: Brain; workspace: Workspace; note: Note; brief: BriefToWrite; page: PageRead; target: Record<string, Line[]>; underway: Underway; now: Date }

async function putBack({ brain, workspace, note, brief, page, target, underway, now }: Putting, known: Record<string, Known>): Promise<CommandResult> {
  const head = { id: note.id, page_id: brief.page };
  const last = await lastSaved(brain.root, brief.page);
  if (last === null) throw new BrainError("USAGE", spaceTexts().brief_nothing_saved(note.id));
  const plans: SectionPlan[] = [];
  const headings: Edit[] = [];
  const brains: Record<string, string[]> = {};
  let leftOut = 0;
  for (const [name, section] of Object.entries(page.sections)) {
    if (section.heading === null) continue;
    const own = toPutBack(known[name]!);
    const was = last.text.sections[name];
    if (was === null && holdsNoOneElses(section.heading, section.blocks, known[name]!)) { headings.push({ do: "delete", block: section.heading }); continue; }
    const restored = toRestore(was ?? [], new Set(last.text.written_by_the_brain[name] ?? []), new Map(flatLines(target[name]!).map((line) => [line.key, line])));
    leftOut += restored.leftOut;
    brains[name] = restored.brains;
    plans.push(planSection(section.heading, section.blocks, restored.lines, own));
  }
  const edits = [...inSafeOrder(plans), ...headings];
  if (edits.length > 0) {
    await noteUnderway(brain.root, brief.page, now, { ...underway, sent: withPrints(underway.sent, Object.fromEntries(Object.entries(brains).map(([name, prints]) => [name, prints.filter((print) => !known[name]!.wrote.has(print))]))), answer: null });
    return toWrite(head, last.path, edits);
  }
  await save(brain, workspace, note, brief, { [LINES]: Object.fromEntries(Object.entries(brains).map(([name, prints]) => [name, prints.join(" ")])), "@content": brief.hash, "@content_failed": null }, now);
  await forgetSaved(brain.root, last.path);
  await endUnderway(brain.root, brief.page);
  return { data: { ...head, state: "put_back", left_out: leftOut }, human: spaceTexts().brief_put_back(leftOut) };
}
