import { flatBlocks, knownFrom, linesOf, nothingHanded, planSection, saysOf } from "../lib/brief-lines.ts";
import { readPage, readPageRecord, writePageRecord } from "../lib/brief-page.ts";
import { writeByProgram, type StoppedBecause } from "../lib/brief-write.ts";
import type { CommandContext, CommandResult } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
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
import { inSafeOrder, SURE_AFTER_MS, toggleHeading, toWrite } from "./sync-brief.ts";
import { programAccess } from "./sync.ts";

const SECTION = "Overview";

export interface OverviewToWrite { entry: Factory; markdown: string; asOf: string; unchanged: boolean; record: () => Promise<Factory> }

export async function publishOverview({ brain, now, environment }: CommandContext, { entry, markdown, asOf, unchanged, record }: OverviewToWrite): Promise<CommandResult> {
  const { root, config } = brain!;
  const env = environment.env ?? process.env;
  const head = { id: entry.id, page_id: entry.notion ?? null };
  const written = async (made: number): Promise<CommandResult> => ({ data: { ...head, state: "written", unchanged, made, as_of: asOf, entry: await record() }, human: factoryTexts().published(entry.name, unchanged) });
  if (entry.notion === undefined) throw new BrainError("USAGE", factoryTexts().no_row(entry.name));
  if (inAJob(env) && !publishesByItself(config)) return { data: { ...head, state: "waits", reason: "PUBLISH_ASK" }, human: spaceTexts().brief_waits_for_you };
  await assertCleanTree(root);
  if (unchanged) return written(0);
  const access = programAccess(await notionAccess(root, config, environment.secureStore, env), "write", "overview");
  return withPublishLock(root, async () => {
    const reader = new Reader(async (method, path, body) => notionCall(root, access, method, path, body), environment.notionPace ?? NOTION_PACE);
    const page = entry.notion!;
    const began = performance.now();
    const at = (): number => now.getTime() + performance.now() - began;
    const stopped = (made: number, reason: StoppedBecause, code: string | null): CommandResult => ({ data: { ...head, state: "stopped", reason, ...(code === null ? {} : { code }), made }, exitCode: 1, human: spaceTexts().brief_stopped(reason, code) });
    const note = (unsure?: { at: string; block: string; lines: string[]; there: string[] }): Promise<void> => writePageRecord(root, page, now, { turn: 0, lines: "", names: {}, sections: {}, answer: null, ...(unsure === undefined ? {} : { unsure }) });
    const result = await writeByProgram(reader, {
      plan: async (children) => {
        const { heading, blocks } = (await readPage(children, page, { [SECTION]: sectionName(config, "factories", SECTION) })).sections[SECTION]!;
        if (heading === null) return toWrite({ id: entry.id, page_id: page }, null, [{ do: "append", block: page, after: null, first: true, children: [toggleHeading(sectionName(config, "factories", SECTION))] }]);
        const mine = flatBlocks(blocks).map((block): [string, string] => [block.id, saysOf(block)]);
        const edits = inSafeOrder([inSpaceLanguage(config, () => planSection(heading, blocks, linesOf(markdown), knownFrom("", { record: { mine, others: [], handed: nothingHanded() }, asks: false })))]);
        return edits.length > 0 ? toWrite({ id: entry.id, page_id: page }, null, edits) : { data: { ...head, state: "written" }, human: "" };
      },
      unsure: async (of) => { const since = (await readPageRecord(root, of))?.unsure; return since !== undefined && at() - Date.parse(since.at) < SURE_AFTER_MS ? since : null; },
      noteUnsure: (_of, sent) => note({ at: new Date(at()).toISOString(), ...sent }),
      noteMade: async () => {},
      refused: async () => null,
      stopped: (_result, reason, code) => stopped(0, reason, code),
    });
    const { state, made } = result.data as { state: string; made: number };
    if (state !== "written") return result;
    const answer = await reader.write("PATCH", staysEnglish(`/pages/${page}`), { properties: { [propertyName(spaceLanguage(config), "factories", "Overview as of")]: { date: { start: asOf, end: null } } } });
    if (!ok(answer)) return stopped(made, whyNot(answer), codeOf(answer));
    await note();
    return written(made);
  });
}

const whyNot = (answer: NotionAnswer | null): StoppedBecause => answer === null || answer.status >= 500 || answer.status === 409 ? "NO_ANSWER" : answer.status === 429 ? "BUSY" : "REFUSED";
const codeOf = (answer: NotionAnswer | null): string | null => whyNot(answer) === "REFUSED" && isRecord(answer!.body) && typeof answer!.body.code === "string" ? answer!.body.code : null;
