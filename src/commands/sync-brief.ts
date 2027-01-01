import type { Command, CommandResult } from "../lib/command.ts";
import type { Brain } from "../lib/brain.ts";
import { BRIEF_FAILURE_REASONS } from "../lib/brief-failure.ts";
import { flatLines, holdsNoOneElses, knownFrom, linesOf, nothingHanded, planSection, printOf, takenIn, toPutBack, type Edit, type Known, type Line, type SectionPlan } from "../lib/brief-lines.ts";
import { blocksOnRecord, childrenFromReplies, forgetSaved, lastSaved, notText, onceInGit, readPage, readPageRecord, readSince, saveText, setAside, toRestore, writePageRecord, type AnswerInHand, type Children, type PageNow, type PageRead, type PageRecord, type Prints, type Restored } from "../lib/brief-page.ts";
import { writeByProgram, type WriteSteps } from "../lib/brief-write.ts";
import { BrainError } from "../lib/errors.ts";
import { inAJob } from "../lib/inputs-key.ts";
import { isRecord } from "../lib/input.ts";
import type { Note } from "../lib/notes.ts";
import { NOTION_PACE, Reader } from "../lib/notion-read.ts";
import { notionAccess, notionCall } from "../lib/notion-token.ts";
import { sentInGit } from "../lib/sent-brief.ts";
import { publishesByItself } from "../lib/modules.ts";
import { PAGE_READ } from "../lib/page-read.ts";
import { withPublishLock } from "../lib/records-lock.ts";
import { inSpaceLanguage, sectionName } from "../lib/space-names.ts";
import { recordPublication } from "../lib/sync-pull.ts";
import { briefToWrite, isWeekly, record, type BriefToWrite } from "../lib/sync.ts";
import { formatTimestamp } from "../lib/time.ts";
import { Workspace } from "../lib/workspace.ts";
import { spaceTexts } from "../text/space.ts";
import { writeRow, type ReadOf } from "./sync-row.ts";

export const LINES = "@lines";
const ANSWERS = ["yours", "brain"] as const;
const FAILED_BY_HAND = BRIEF_FAILURE_REASONS.filter((reason) => reason !== "SECTION_NOT_FOUND");
type Sections = Record<string, SectionPlan>;
const SURE_AFTER_MS = 600_000;

interface Asked { answer?: string; question?: string; back: boolean; failed?: string; code?: string }

export const syncBriefCommand: Command = {
  name: "sync brief",
  usage: "brain sync brief <id> [--page <folder>] [--answer yours|brain --question <asked> | --back] [--json] | brain sync brief <id> --failed <TEMPLATE_NOT_APPLIED|WRITE_REFUSED> [--code <Notion's code>]", summary: "Bring an Area's or a project's brief, or a weekly review's row, up to date in Notion with the brain's token, keeping what you wrote, and record it; with no token, say which lines the agent writes.",
  options: { page: "string", answer: "string", question: "string", back: "boolean", failed: "string", code: "string" }, maxPositionals: 1, needsBrain: true,
  async run({ args, brain, now, environment }) {
    const id = args.positionals[0];
    if (id === undefined) throw new BrainError("USAGE", "sync brief needs the id of an Area, a project or a weekly review");
    const asked: Asked = { answer: args.options.answer as string | undefined, question: args.options.question as string | undefined, back: args.options.back === true, failed: args.options.failed as string | undefined, code: args.options.code as string | undefined };
    checkOptions(asked);
    const env = environment.env ?? process.env;
    if (inAJob(env) && (asked.back || asked.answer !== undefined)) throw new BrainError("NOT_IN_A_JOB", spaceTexts().brief_your_word, { command: "sync brief", job: env.UB_RUN_JOB });
    return withPublishLock(brain!.root, async () => {
      const workspace = await Workspace.open(brain!);
      const note = workspace.get(id);
      if (note === undefined) throw new BrainError("UNKNOWN_ID", `No note with id ${id}`);
      const weekly = isWeekly(note);
      if (weekly && (asked.answer !== undefined || asked.failed !== undefined)) throw new BrainError("USAGE", spaceTexts().row_only);
      const brief = weekly ? null : briefToWrite(workspace, note);
      if ((brief === null && !weekly) || typeof note.attributes.notion !== "string") throw new BrainError("USAGE", spaceTexts().brief_no_page(id));
      if (brief !== null && asked.failed !== undefined) return failed(brain!, workspace, note, brief, asked.failed, now, asked.code);
      const page = note.attributes.notion;
      if (inAJob(env) && !publishesByItself(brain!.config)) return { data: { id, page_id: page, state: "waits", reason: "PUBLISH_ASK" }, human: spaceTexts().brief_waits_for_you };
      const plan = async (read: ReadOf): Promise<CommandResult> => {
        if (weekly) return writeRow(brain!, id, read, asked.back, now);
        const fresh = await Workspace.open(brain!);
        const own = fresh.get(id)!;
        const due = briefToWrite(fresh, own)!;
        return write(brain!, fresh, own, due, await read(due.page), asked, now);
      };
      const folder = args.options.page as string | undefined;
      if (folder !== undefined) return plan(async (of) => childrenFromReplies(folder, readSince(now, await readPageRecord(brain!.root, of))));
      const access = await notionAccess(brain!.root, brain!.config, environment.secureStore, env);
      if (access.path === "agent") return plan(async () => async (block) => ({ block }));
      const began = performance.now();
      const at = (): Date => new Date(now.getTime() + performance.now() - began);
      return writeByProgram(new Reader(async (method, path, body) => notionCall(brain!.root, access, method, path, body), environment.notionPace ?? NOTION_PACE), {
        plan: (children) => plan(async () => children),
        ...recordSteps(brain!, now, at),
        refused: async (code) => {
          if (weekly) return null;
          const fresh = await Workspace.open(brain!);
          const own = fresh.get(id)!;
          return failed(brain!, fresh, own, briefToWrite(fresh, own)!, "WRITE_REFUSED", now, code ?? undefined);
        },
        stopped: (result, reason, code) => ({ data: { id: (result.data as { id: string }).id, page_id: (result.data as { page_id: string }).page_id, state: "stopped", reason, ...(code === null ? {} : { code }) }, exitCode: 1, human: spaceTexts().brief_stopped(reason, code) }),
      });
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

export function recordSteps({ root }: Pick<Brain, "root">, now: Date, at: () => Date): Pick<WriteSteps, "unsure" | "noteUnsure" | "noteMade"> {
  return {
    unsure: async (of) => { const since = (await readPageRecord(root, of))?.unsure; return since !== undefined && at().getTime() - Date.parse(since.at) < SURE_AFTER_MS ? since : null; },
    noteUnsure: async (of, sent) => { const kept = await readPageRecord(root, of); if (kept !== null) await writePageRecord(root, of, now, { ...kept, unsure: { at: at().toISOString(), ...sent } }); },
    noteMade: async (of, edit, made) => {
      const kept = await readPageRecord(root, of);
      const after = edit.do === "append" ? edit.after : null;
      for (const [name, section] of Object.entries(kept?.sections ?? {})) {
        const taken = takenIn(section, edit.block, after, made);
        if (taken !== null) return writePageRecord(root, of, now, { ...kept!, sections: { ...kept!.sections, [name]: taken } });
      }
    },
  };
}

export const publishedOf = (note: Note): Record<string, unknown> => isRecord(note.attributes.notion_published) ? note.attributes.notion_published : {};

export async function save(brain: Brain, workspace: Workspace, note: Note, brief: Pick<BriefToWrite, "page">, published: Record<string, unknown>, now: Date): Promise<void> {
  const at = formatTimestamp(now);
  const { records } = record(workspace, { records: [{ id: note.id, notion: brief.page, synced_at: at, published: { ...published, [PAGE_READ]: at } }] });
  if (records[0]!.result !== "recorded") throw new BrainError("INPUT_INVALID", `sync brief: ${String(records[0]!.reason)}`);
  await workspace.commit([], now);
  await recordPublication(brain.root, now);
}

async function failed(brain: Brain, workspace: Workspace, note: Note, brief: BriefToWrite, reason: string, now: Date, code?: string): Promise<CommandResult> {
  await save(brain, workspace, note, brief, { "@content_failed": { hash: brief.hash, reason, ...(code === undefined ? {} : { notion_code: code }) } }, now);
  return { data: { id: note.id, page_id: brief.page, state: "failed", reason, ...(code === undefined ? {} : { code }), recorded: true }, exitCode: 1, human: spaceTexts().brief_failed(reason) };
}

export function linesBySection(value: unknown): Record<string, string> {
  return isRecord(value) ? Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string")) : {};
}

export const toggleHeading = (name: string): Record<string, unknown> => ({ object: "block", type: "heading_2", heading_2: { rich_text: [{ type: "text", text: { content: name } }], is_toggleable: true } });
const each = <T>(sections: Sections, take: (plan: SectionPlan) => T): Record<string, T> => Object.fromEntries(Object.entries(sections).map(([name, plan]) => [name, take(plan)]));

async function write(brain: Brain, workspace: Workspace, note: Note, brief: BriefToWrite, children: Children, asked: Asked, now: Date): Promise<CommandResult> {
  const names = Object.fromEntries(Object.keys(brief.sections).map((name) => [name, sectionName(workspace.config, brief.database, name)]));
  const page = await readPage(children, brief.page, names);
  const head = { id: note.id, page_id: brief.page };
  if (page.missing.length > 0) return { data: { ...head, state: "read", read: page.missing }, human: spaceTexts().brief_to_read(page.missing.length) };

  const published = publishedOf(note);
  const recorded = linesBySection(published[LINES]);
  const record = await recordNow(brain, brief, recorded);
  await children.missedNone?.(blocksOnRecord(record));
  const once = published[LINES] === undefined && typeof published["@content"] === "string" ? await onceInGit(brain.root, note) : new Set<string>();
  const sent = once.size > 0 && Object.keys(record.sections).length === 0 ? await sentInGit(brain, note, String(published["@content"])) : undefined;
  const known = (words: Prints = {}): Record<string, Known> => Object.fromEntries(Object.keys(names).map((name) => [name, knownFrom(recorded[name] ?? "", { record: record.sections[name] ?? null, names: record.names, turn: record.turn, once, sent, taken: new Set(words[name] ?? []) })]));
  const target = Object.fromEntries(Object.entries(brief.sections).map(([name, text]) => [name, linesOf(text)]));
  const run: Run = { brain, workspace, note, brief, page, target, record, recorded, now };
  if (asked.back) return putBack(run, known(), names);

  const absent = Object.keys(names).filter((name) => page.sections[name]!.heading === null);
  if (absent.length > 0 && (note.type === "area" || page.toggles === 0)) {
    const saved = await saveText(brain.root, { ...head, saved_at: formatTimestamp(now), written_by_the_brain: {}, names: {} }, page.sections, false);
    await writePageRecord(brain.root, brief.page, now, record);
    return toWrite(head, saved, [{ do: "append", block: brief.page, after: null, children: absent.map((name) => toggleHeading(names[name]!)) }]);
  }
  if (absent.length > 0) return failed(brain, workspace, note, brief, "SECTION_NOT_FOUND", now);

  const plan = (from: Record<string, Known>): Sections => Object.fromEntries(Object.keys(names).map((name) => [name, inSpaceLanguage(workspace.config, () => planSection(page.sections[name]!.heading!, page.sections[name]!.blocks, target[name]!, from[name]!))]));
  const unanswered = plan(known());
  const keepText = (again: boolean): Promise<string> => saveText(brain.root, { ...head, saved_at: formatTimestamp(now), written_by_the_brain: each(unanswered, (section) => section.mine.map(([id]) => id)), names: namesIn(record, unanswered) }, page.sections, again);
  const inHand = record.answer !== null && record.answer.question === asked.question ? record.answer : null;
  const words = inHand?.words ?? (asked.answer !== undefined && askedOf(unanswered) === asked.question ? wordsOf(unanswered) : null);
  let answer = record.answer;
  if (asked.answer === "brain" && words !== null && inHand === null) {
    await keepText(true);
    answer = { question: asked.question!, words };
  }
  let sections = plan(known(answer?.words));
  if (asked.answer === "yours" && words !== null) {
    answer = null;
    sections = plan(Object.fromEntries(Object.entries(known()).map(([name, own]) => [name, { ...own, yours: new Set([...own.yours, ...marked(words[name], "+")]), out: new Set([...own.out, ...marked(words[name], "-")]) }])));
    run.recorded = each(sections, (section) => section.lines);
    await save(brain, workspace, note, brief, { [LINES]: run.recorded, "@content": null }, now);
  }

  const edits = inSafeOrder(Object.values(sections));
  if (edits.length > 0) {
    const saved = await keepText(false);
    await handOut(run, sections, answer);
    return toWrite(head, saved, edits);
  }

  const question = Object.entries(sections).filter(([, section]) => asksOf(section).length > 0)
    .map(([name, section]) => ({ section: names[name]!, yours: section.yours, removed: section.removed, instead: section.instead }));
  const lines = each(sections, (section) => section.lines);
  const same = published["@content"] === undefined && sameLines(recorded) === sameLines(lines);
  if (question.length === 0 || !same) await save(brain, workspace, note, brief, { [LINES]: lines, "@content": question.length === 0 ? brief.hash : null, "@content_failed": null }, now);
  await settle(run, sections);
  if (question.length > 0) return { data: { ...head, state: "asks", asked: askedOf(sections), question }, human: spaceTexts().brief_waits };
  return { data: { ...head, state: "written" }, human: spaceTexts().brief_written };
}

export interface Run { settled?: Record<string, unknown>; brain: Brain; workspace: Workspace; note: Note; brief: BriefToWrite; page: PageRead; target: Record<string, Line[]>; record: Omit<PageRecord, "at">; recorded: Record<string, string>; now: Date }
export type OnRecord = Pick<Run, "record" | "recorded" | "now"> & { brain: Pick<Brain, "root">; brief: Pick<BriefToWrite, "page"> };
export const sameLines = (lines: Readonly<Record<string, string>>): string => JSON.stringify(Object.entries(lines).sort(([a], [b]) => (a < b ? -1 : 1)));

const stillOpen = (record: Pick<PageRecord, "unsure" | "kept_earlier"> | null): Pick<PageRecord, "unsure" | "kept_earlier"> => ({ ...(record?.unsure === undefined ? {} : { unsure: record.unsure }), ...(record?.kept_earlier === undefined ? {} : { kept_earlier: record.kept_earlier }) });

export async function recordNow(brain: Pick<Brain, "root">, brief: Pick<BriefToWrite, "page">, recorded: Record<string, string>): Promise<Omit<PageRecord, "at">> {
  const kept = await readPageRecord(brain.root, brief.page);
  if (kept !== null && kept.lines === sameLines(recorded)) return kept;
  return { turn: kept?.turn ?? 0, lines: sameLines(recorded), names: kept?.names ?? {}, sections: {}, answer: null, ...stillOpen(kept) };
}

export const namesIn = (record: Omit<PageRecord, "at">, sections: Sections): PageRecord["names"] => Object.assign({}, record.names, ...Object.values(sections).map((section) => Object.fromEntries(Object.entries(section.names).filter(([id, name]) => record.names[id] !== name))));

export async function handOut({ brain, brief, record, recorded, now }: OnRecord, sections: Sections, answer: AnswerInHand | null): Promise<void> {
  await writePageRecord(brain.root, brief.page, now, {
    turn: record.turn + 1, lines: sameLines(recorded), names: namesIn(record, sections), sections: { ...record.sections, ...each(sections, (section) => section.record) }, answer, ...stillOpen(record),
  });
}

export async function settle({ brain, brief, record, now }: Run, sections: Sections): Promise<void> {
  await writePageRecord(brain.root, brief.page, now, { turn: record.turn + 1, lines: sameLines(each(sections, (section) => section.lines)), names: namesIn(record, sections), sections: each(sections, (section) => ({ ...section.record, handed: nothingHanded() })), answer: null });
}

const asksOf = (section: SectionPlan): string[] => [...section.yourWords, ...section.outWords];
const wordsOf = (sections: Sections): Record<string, string[]> => each(sections, asksOf);
const askedOf = (sections: Sections): string => printOf(JSON.stringify(wordsOf(sections)));
const marked = (words: readonly string[] | undefined, mark: string): string[] => (words ?? []).filter((word) => word.startsWith(mark)).map((word) => word.slice(1).split("@")[0]!);

export function inSafeOrder(plans: readonly SectionPlan[]): Edit[] {
  const kinds: Array<Edit["do"]> = plans.some((plan) => plan.more) ? ["append"] : ["append", "update", "delete"];
  return kinds.flatMap((kind) => plans.flatMap((plan) => plan.edits.filter((edit) => edit.do === kind)));
}

export function toWrite(head: { id: string; page_id: string }, saved: string | null, edits: readonly Edit[]): CommandResult {
  return { data: { ...head, state: "write", saved, edits }, human: spaceTexts().brief_to_write(edits.length) };
}

export async function putBack(run: Run, known: Record<string, Known>, names: Readonly<Record<string, string>>): Promise<CommandResult> {
  const { brain, workspace, note, brief, page, target, now } = run;
  const head = { id: note.id, page_id: brief.page };
  const last = await lastSaved(brain.root, brief.page);
  if (last === null) throw new BrainError("USAGE", spaceTexts().brief_nothing_saved(note.id));
  const sections: Sections = {};
  const headings: Edit[] = [];
  const toggles: Array<Record<string, unknown>> = [];
  let leftOut = 0;
  for (const [name, section] of Object.entries(page.sections)) {
    const was = last.text.sections[name];
    const restoredOn = (now: Pick<PageNow, "page" | "yours" | "names">): Restored => toRestore(was ?? [], new Set(last.text.written_by_the_brain[name] ?? []), { ...now, brief: flatLines(target[name]!), savedNames: last.text.names });
    if (section.heading === null) {
      const restored = restoredOn({ page: [], yours: new Set(), names: {} });
      leftOut += restored.leftOut;
      if (restored.lines.length > 0) toggles.push(toggleHeading(names[name]!));
      continue;
    }
    if (was === null && holdsNoOneElses(section.heading, section.blocks, known[name]!)) { headings.push({ do: "delete", block: section.heading }); continue; }
    const own = toPutBack(known[name]!);
    const owners = planSection(section.heading, section.blocks, [], own);
    const restored = restoredOn({ page: section.blocks, yours: new Set(owners.others), names: owners.names });
    leftOut += restored.leftOut;
    sections[name] = inSpaceLanguage(workspace.config, () => planSection(section.heading!, section.blocks, restored.lines, own));
  }
  const missing: Edit[] = toggles.length === 0 ? [] : [{ do: "append", block: brief.page, after: null, children: toggles }];
  const edits = [...missing, ...inSafeOrder(Object.values(sections)), ...headings];
  if (edits.length > 0) {
    await handOut(run, sections, null);
    return toWrite(head, last.path, edits);
  }
  await save(brain, workspace, note, brief, { [LINES]: each(sections, (section) => section.lines), "@content": brief.hash, ...(run.settled ?? { "@content_failed": null }) }, now);
  await settle(run, sections);
  const onPage = Object.values(page.sections).flatMap((section) => section.blocks);
  const notBack = Object.values(last.text.sections).flatMap((was) => notText(was ?? [], onPage));
  const said = spaceTexts().brief_put_back(leftOut);
  if (notBack.length === 0) {
    await forgetSaved(brain.root, last.path);
    return { data: { ...head, state: "put_back", left_out: leftOut, not_back: [] }, human: said };
  }
  const kept = await setAside(brain.root, last.path);
  return { data: { ...head, state: "put_back", left_out: leftOut, not_back: notBack, kept }, human: `${said}${spaceTexts().brief_not_back(notBack.length, [...new Set(notBack)].join(", "), kept)}` };
}
