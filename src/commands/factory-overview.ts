import type { Brain } from "../lib/brain.ts";
import { flatBlocks, flatLines, knownFrom, linesOf, nothingHanded, planSection, printOf, richOf, saysOf, type Block, type Known, type SectionPlan } from "../lib/brief-lines.ts";
import { blocksOnRecord, childrenFromReplies, readPage, readPageRecord, readSince, writePageRecord, type Children, type PageRecord } from "../lib/brief-page.ts";
import { writeByProgram, type StoppedBecause } from "../lib/brief-write.ts";
import type { CommandContext, CommandResult } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { OVERVIEW, overviewLines, saysTheOverview, WRITTEN_AS } from "../lib/factory-overview.ts";
import type { Factory } from "../lib/factories.ts";
import { isRecord } from "../lib/input.ts";
import { inAJob } from "../lib/inputs-key.ts";
import { assertCleanTree } from "../lib/journal.ts";
import { publishesByItself } from "../lib/modules.ts";
import { NOTION_PACE, ok, Reader, type NotionAnswer } from "../lib/notion-read.ts";
import { notionAccess, notionCall } from "../lib/notion-token.ts";
import { withPublishLock } from "../lib/records-lock.ts";
import { inSpaceLanguage, propertyName, sectionName, spaceLanguage } from "../lib/space-names.ts";
import { staysEnglish } from "../text/language.ts";
import { spaceTexts } from "../text/space.ts";
import { factoryTexts } from "../text/written.ts";
import { handOut, inSafeOrder, LINES, recordNow, recordSteps, sameLines, toggleHeading, toWrite } from "./sync-brief.ts";
import { programAccess } from "./sync.ts";

const SECTION = OVERVIEW;

export interface OverviewToWrite { entry: Factory; markdown: string; sha256: string; asOf: string; unchanged: boolean; record: (published: Record<string, unknown>) => Promise<Factory> }
interface Settled { onPage: PageRecord["sections"][string]; lines: string; keptEarlier: boolean; before: Omit<PageRecord, "at"> }

class OverviewPage {
  #settled: Settled | null = null;
  readonly #brain: Brain;
  readonly #now: Date;
  readonly #given: OverviewToWrite;
  readonly #page: string;
  readonly #recorded: Record<string, string>;

  constructor(brain: Brain, now: Date, given: OverviewToWrite) {
    const { entry } = given;
    this.#brain = brain; this.#now = now; this.#given = given; this.#page = entry.notion!;
    this.#recorded = overviewLines(entry);
  }

  get #head() { return { id: this.#given.entry.id, page_id: this.#page }; }

  async plan(children: Children): Promise<CommandResult> {
    const { config, root } = this.#brain;
    const name = sectionName(config, "factories", SECTION);
    const page = await readPage(children, this.#page, { [SECTION]: name });
    if (page.missing.length > 0) return { data: { ...this.#head, as_of: this.#given.asOf, state: "read", read: page.missing }, human: spaceTexts().brief_to_read(page.missing.length) };
    const record = await recordNow(this.#brain, { page: this.#page }, this.#recorded);
    await children.missedNone?.(blocksOnRecord(record));
    const { heading, blocks } = page.sections[SECTION]!;
    if (heading === null) {
      await writePageRecord(root, this.#page, this.#now, { ...record, sections: {} });
      return this.#write([{ do: "append", block: this.#page, after: null, first: true, children: [toggleHeading(name)] }]);
    }
    const { plan, target, keptEarlier } = inSpaceLanguage(config, () => this.#edits(heading, blocks, record));
    const edits = inSafeOrder([plan]);
    if (edits.length > 0) {
      await handOut({ brain: this.#brain, brief: { page: this.#page }, record: keptEarlier ? { ...record, kept_earlier: true } : record, recorded: this.#recorded, now: this.#now }, { [SECTION]: plan }, null);
      return this.#write(edits);
    }
    this.#settled = { ...stillSaid(plan, target, blocks), keptEarlier: keptEarlier && plan.others.length > 0, before: record };
    return { data: { ...this.#head, state: "written" }, human: "" };
  }

  #write(edits: Parameters<typeof toWrite>[2]): CommandResult {
    const { data, human } = toWrite(this.#head, null, edits);
    return { data: { ...(data as object), as_of: this.#given.asOf }, human };
  }

  #edits(heading: string, blocks: readonly Block[], record: Omit<PageRecord, "at">): { plan: SectionPlan; target: ReadonlySet<string>; keptEarlier: boolean } {
    const { known, keptEarlier } = this.#known(heading, blocks, record);
    const own = planSection(heading, blocks, [], known);
    const mine = new Set(own.mine.map(([, print]) => print));
    const theirs = new Set(flatBlocks(blocks).filter(({ id }) => own.others.includes(id)).map(saysOf));
    const target = linesOf(this.#given.markdown);
    return { plan: planSection(heading, blocks, target.filter((line) => mine.has(saysOf(line)) || !theirs.has(saysOf(line))), known), target: new Set(flatLines(target).map(({ key }) => printOf(key))), keptEarlier: keptEarlier || record.kept_earlier === true };
  }

  #known(heading: string, blocks: readonly Block[], record: Omit<PageRecord, "at">): { known: Known; keptEarlier: boolean } {
    const from = (section: PageRecord["sections"][string] | null, lines = ""): Known => knownFrom(lines, { record: section, names: record.names, turn: record.turn, asks: false });
    const known = from(record.sections[SECTION] ?? null, this.#recorded[SECTION]);
    const { mine, others } = planSection(heading, blocks, [], known);
    if (mine.length > 0) return { known, keptEarlier: false };
    const { overview } = this.#given.entry;
    const earlier = record.sections[SECTION] === undefined && this.#recorded[SECTION] === undefined && overview !== undefined && others.length > 0;
    if (earlier && saysTheOverview(flatBlocks(blocks).flatMap(({ parts }) => parts.map(({ key }) => key)), overview)) return { known: from({ mine: flatBlocks(blocks).map((block) => [block.id, saysOf(block)]), others: [], handed: nothingHanded() }), keptEarlier: false };
    return { known: from({ mine: [], others, handed: nothingHanded() }), keptEarlier: earlier };
  }

  async record(made: number | null): Promise<CommandResult> {
    const { entry, asOf, sha256, unchanged } = this.#given;
    const { onPage, lines, keptEarlier, before } = this.#settled!;
    const next = await this.#given.record({ [LINES]: { [SECTION]: lines }, [WRITTEN_AS]: sha256 });
    await writePageRecord(this.#brain.root, this.#page, this.#now, { turn: before.turn + 1, lines: sameLines({ [SECTION]: lines }), names: before.names, sections: { [SECTION]: onPage }, answer: null });
    const say = factoryTexts();
    return { data: { ...this.#head, state: "written", unchanged, ...(made === null ? {} : { made }), as_of: asOf, kept_earlier: keptEarlier, entry: next }, human: `${say.published(entry.name, unchanged && made === 0)}${keptEarlier ? say.kept_earlier : ""}` };
  }
}

function stillSaid(plan: SectionPlan, target: ReadonlySet<string>, blocks: readonly Block[]): Pick<Settled, "onPage" | "lines"> {
  const there = new Set(plan.mine.map(([id]) => id));
  const onPage = new Set(plan.mine.map(([, print]) => printed(print)));
  const awaited = (print: string): boolean => target.has(print) && !onPage.has(print);
  const typed = new Set(plan.others);
  const words = flatBlocks(blocks).flatMap((block) => there.has(block.id) ? [saysOf(block)] : typed.has(block.id) || richOf(block.raw) === null ? [`+${saysOf(block)}`] : []);
  const out = plan.lines.split(" ").filter((word) => word.startsWith("-") && awaited(word.slice(1)));
  return {
    lines: [...words, ...out].join(" "),
    onPage: { mine: plan.record.mine.filter(([id, print]) => there.has(id) || awaited(printed(print))), others: plan.others, handed: nothingHanded() },
  };
}

const printed = (print: string): string => print.split(".")[0]!;

export async function publishOverview({ brain, now, environment }: CommandContext, given: OverviewToWrite): Promise<CommandResult> {
  const { root, config } = brain!;
  const { entry, asOf, unchanged } = given;
  const env = environment.env ?? process.env;
  const head = { id: entry.id, page_id: entry.notion ?? null };
  if (entry.notion === undefined) throw new BrainError("USAGE", factoryTexts().no_row(entry.name));
  if (inAJob(env) && !publishesByItself(config)) return { data: { ...head, state: "waits", reason: "PUBLISH_ASK" }, human: spaceTexts().brief_waits_for_you };
  await assertCleanTree(root);
  const access = programAccess(await notionAccess(root, config, environment.secureStore, env), "write", "overview");
  return withPublishLock(root, async () => {
    const reader = new Reader(async (method, path, body) => notionCall(root, access, method, path, body), environment.notionPace ?? NOTION_PACE);
    const page = new OverviewPage(brain!, now, given);
    const began = performance.now();
    const stopped = (made: number, reason: StoppedBecause, code: string | null): CommandResult => ({ data: { ...head, state: "stopped", reason, ...(code === null ? {} : { code }), made }, exitCode: 1, human: spaceTexts().brief_stopped(reason, code) });
    const result = await writeByProgram(reader, {
      plan: (children) => page.plan(children),
      ...recordSteps(brain!, now, () => new Date(now.getTime() + performance.now() - began)),
      refused: async () => null,
      stopped: (_result, reason, code) => stopped(0, reason, code),
    });
    const { state, made } = result.data as { state: string; made: number };
    if (state !== "written") return result;
    if (made > 0 || !unchanged) {
      const answer = await reader.write("PATCH", staysEnglish(`/pages/${entry.notion}`), { properties: { [propertyName(spaceLanguage(config), "factories", "Overview as of")]: { date: { start: asOf, end: null } } } });
      if (!ok(answer)) return stopped(made, whyNot(answer), codeOf(answer));
    }
    return page.record(made);
  });
}

export async function overviewByHand({ brain, now }: CommandContext, folder: string, given: OverviewToWrite): Promise<CommandResult> {
  const { entry } = given;
  if (entry.notion === undefined) throw new BrainError("USAGE", factoryTexts().no_row(entry.name));
  return withPublishLock(brain!.root, async () => {
    const page = new OverviewPage(brain!, now, given);
    const next = await page.plan(await childrenFromReplies(folder, readSince(now, await readPageRecord(brain!.root, entry.notion!))));
    return (next.data as { state: string }).state === "written" ? page.record(null) : next;
  });
}

const whyNot = (answer: NotionAnswer | null): StoppedBecause => answer === null || answer.status >= 500 || answer.status === 409 ? "NO_ANSWER" : answer.status === 429 ? "BUSY" : "REFUSED";
const codeOf = (answer: NotionAnswer | null): string | null => whyNot(answer) === "REFUSED" && isRecord(answer!.body) && typeof answer!.body.code === "string" ? answer!.body.code : null;
