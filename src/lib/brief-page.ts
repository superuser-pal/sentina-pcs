import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { ensureIgnored } from "../commands/schedule.ts";
import { inLanguage, LANGUAGES, staysEnglish } from "../text/language.ts";
import { spaceTexts } from "../text/space.ts";
import { pageTexts } from "../text/weekly.ts";
import { areaReadPath } from "./area-read.ts";
import { blockOf, flatBlocks, flatLines, isWithdrawn, linesOf, nameOf, onceSays, printOf, richOf, savedLine, saysOf, textOf, type Block, type Line, type Names, type SectionRecord } from "./brief-lines.ts";
import { BrainError } from "./errors.ts";
import { isRecord, readJsonInput } from "./input.ts";
import { ok, statusOf, type Reader } from "./notion-read.ts";
import type { Note } from "./notes.ts";
import { RUNS_DIR } from "./run-log.ts";
import { git } from "./upgrade-git.ts";
import { areaBriefPath, projectViewPath } from "./views.ts";

export type Raw = Record<string, unknown>;
export interface ToRead { block: string; start_cursor?: string }
export interface Children { (block: string): Promise<Raw[] | ToRead>; missedNone?: (known: readonly string[]) => Promise<void> }
export interface Section { heading: string | null; blocks: Block[] }
export interface PageRead { sections: Record<string, Section>; toggles: number; missing: ToRead[] }

export const TEXTS_DIR = `${RUNS_DIR}/notion-text`;
const FRESH_MS = 600_000;
const OTHER_REPLY = /^\d{4,}\.(?!API-get-block-children[-.])/;
const IN_NAME = /[0-9a-f]{8}-?(?:[0-9a-f]{4}-?){3}[0-9a-f]{12}/i;
const EARLIER_NAME = "Brief";
const EARLIER_CALLED: ReadonlySet<string> = new Set(["Project brief", "Area brain brief"]);

export const compact = (id: string): string => id.replaceAll("-", "").toLowerCase();
const inOrder = new Intl.Collator("en", { numeric: true });

export function childrenByToken(reader: Reader): Children {
  return async (block) => {
    const out: Raw[] = [];
    for (let cursor: string | null = null; ;) {
      const answer = await reader.request("GET", staysEnglish(`/blocks/${block}/children?page_size=100${cursor === null ? "" : `&start_cursor=${encodeURIComponent(cursor)}`}`));
      const body = ok(answer) ? answer.body as Raw : null;
      if (body === null || !Array.isArray(body.results)) throw new BrainError("NOTION_READ_INCOMPLETE", spaceTexts().brief_not_read(block, statusOf(answer)), { block, status: statusOf(answer) });
      out.push(...body.results.filter(isRecord));
      if (body.has_more !== true) return out;
      if (typeof body.next_cursor !== "string") throw new BrainError("NOTION_READ_INCOMPLETE", spaceTexts().brief_not_read(block, statusOf(answer)), { block, status: statusOf(answer) });
      cursor = body.next_cursor;
    }
  };
}

const parentOf = (raw: Raw): string => isRecord(raw.parent) ? compact(String(raw.parent.block_id ?? raw.parent.page_id ?? "")) : "";

const isListOfBlocks = (reply: unknown): reply is Raw & { results: Raw[] } => isRecord(reply) && reply.object === "list" && Array.isArray(reply.results) && reply.results.every((block) => isRecord(block) && block.object === "block" && parentOf(block) !== "");

export async function childrenFromReplies(folder: string, since: Date): Promise<Children> {
  const held = new Map<string, { blocks: Map<string, Raw>; next: string | null }>();
  const gone = new Set<string>();
  const names = (await readdir(folder).catch((error: unknown) => { throw new BrainError("INPUT_UNREADABLE", staysEnglish(`Cannot read input ${folder}: ${error instanceof Error ? error.message : String(error)}`)); })).filter((name) => name.endsWith(".json") && !OTHER_REPLY.test(name)).sort(inOrder.compare);
  for (const name of names) {
    const file = join(folder, name);
    if ((await stat(file)).mtimeMs < since.getTime()) continue;
    const reply = await readJsonInput(file, "sync brief");
    if (isRecord(reply) && reply.object === "error" && reply.status === 404 && IN_NAME.test(name)) { gone.add(compact(IN_NAME.exec(name)![0])); continue; }
    if (!isListOfBlocks(reply)) throw new BrainError("INPUT_INVALID", spaceTexts().brief_reply(file));
    const parent = reply.results.length > 0 ? parentOf(reply.results[0]!) : compact(IN_NAME.exec(name)?.[0] ?? "");
    if (parent === "") continue;
    const ids = reply.results.map((block) => compact(String(block.id)));
    const before = held.get(parent);
    const goesOn = before !== undefined && before.next !== null && !ids.some((id) => before.blocks.has(id));
    const known = goesOn ? before : { blocks: new Map<string, Raw>(), next: null };
    reply.results.forEach((block, at) => known.blocks.set(ids[at]!, block));
    known.next = reply.has_more === true ? String(reply.next_cursor) : null;
    held.set(parent, known);
  }
  return async (block) => {
    const known = held.get(compact(block));
    if (known === undefined && gone.has(compact(block))) throw new BrainError("NOTION_READ_INCOMPLETE", spaceTexts().brief_not_read(block, 404), { block, status: 404 });
    if (known === undefined) return { block };
    return known.next === null ? [...known.blocks.values()] : { block, start_cursor: known.next };
  };
}

export function readSince(now: Date, record: PageRecord | null): Date {
  const handedOut = record === null ? NaN : Date.parse(record.at);
  return new Date(Math.max(now.getTime() - FRESH_MS, Number.isNaN(handedOut) ? 0 : handedOut));
}

const HOLDS_TEXT: ReadonlySet<string> = new Set(["column_list", "column"]);

async function tree(children: Children, block: string, missing: ToRead[], columns = false): Promise<Block[]> {
  const raws = await children(block);
  if (!Array.isArray(raws)) { missing.push(raws); return []; }
  const out: Block[] = [];
  for (const raw of raws.filter((entry) => entry.in_trash !== true && entry.archived !== true)) out.push(blockOf(raw, raw.has_children === true && (richOf(raw) !== null || (columns && HOLDS_TEXT.has(String(raw.type)))) ? await tree(children, String(raw.id), missing, columns) : []));
  return out;
}

export async function readWhole(children: Children, page: string): Promise<{ blocks: Block[]; missing: ToRead[] }> {
  const missing: ToRead[] = [];
  return { blocks: await tree(children, page, missing, true), missing };
}

function isToggleHeading(raw: Raw): boolean {
  const own = raw[String(raw.type)];
  return /^heading_\d$/.test(String(raw.type)) && isRecord(own) && own.is_toggleable === true;
}

export async function readPage(children: Children, page: string, names: Readonly<Record<string, string>>): Promise<PageRead> {
  const missing: ToRead[] = [];
  const top = await children(page);
  if (!Array.isArray(top)) return { sections: {}, toggles: 0, missing: [top] };
  const toggles = top.filter((raw) => isToggleHeading(raw) && raw.in_trash !== true && raw.archived !== true);
  const called = (name: string): Raw | undefined => toggles.find((raw) => textOf(raw).trim() === name);
  const sections: Record<string, Section> = {};
  for (const [name, inSpace] of Object.entries(names)) {
    const heading = called(inSpace) ?? (EARLIER_CALLED.has(name) ? called(EARLIER_NAME) : undefined);
    sections[name] = heading === undefined ? { heading: null, blocks: [] } : { heading: String(heading.id), blocks: heading.has_children === true ? await tree(children, String(heading.id), missing) : [] };
  }
  return { sections, toggles: toggles.length, missing };
}

export interface SavedText { v: 1; id: string; page_id: string; saved_at: string; sections: Record<string, SavedBlock[] | null>; written_by_the_brain: Record<string, string[]>; names: Names }
interface SavedBlock { block: Raw; children: SavedBlock[] }

const saved = (blocks: readonly Block[]): SavedBlock[] => blocks.map((block) => ({ block: block.raw, children: saved(block.children) }));

export interface Restored { lines: Line[]; leftOut: number }
export interface PageNow { brief: readonly Line[]; page: readonly Block[]; yours: ReadonlySet<string>; names: Names; savedNames: Names }

export function toRestore(was: readonly SavedBlock[], brains: ReadonlySet<string>, { brief, page, yours, names, savedNames }: PageNow): Restored {
  let leftOut = 0;
  const there = new Map(flatBlocks(page).filter((block) => yours.has(block.id)).map((block) => [nameOf(names, block.id), saysOf(block)]));
  const given = new Set<string>();
  const yoursNow = (line: Line, id: string): Line => {
    const own = nameOf(savedNames, id);
    const writtenBack = [...there].filter(([name, key]) => name.startsWith(own) && /^'*$/.test(name.slice(own.length)) && key === saysOf(line) && !given.has(name)).map(([name]) => name);
    let name = writtenBack.sort((a, b) => a.length - b.length)[0] ?? own;
    while (given.has(name) || (there.has(name) && there.get(name) !== saysOf(line))) name += "'";
    given.add(name);
    return there.has(name) ? { ...line, name, links: [], yours: "there" } : { ...line, name, yours: "gone" };
  };
  const saysNow = [...brief];
  const linesFrom = (blocks: readonly SavedBlock[]): Line[] => blocks.filter(({ block }) => richOf(block) !== null).flatMap(({ block, children }) => {
    const line = savedLine(block, linesFrom(children));
    if (line.key === "") return flatLines(line.children).some(({ yours: whose }) => whose === "gone") ? [line] : line.children;
    if (!brains.has(String(block.id))) return [yoursNow(line, String(block.id))];
    const said = saysNow.findIndex(({ key }) => key === line.key);
    const now = said < 0 ? undefined : saysNow.splice(said, 1)[0];
    if (now === undefined) { if (!isWithdrawn(line.key)) leftOut++; return line.children; }
    return [now.links.every((link) => line.links.includes(link)) ? line : { ...line, rich: now.rich, links: now.links }];
  });
  return { lines: linesFrom(was), leftOut };
}

async function writeWhole(root: string, name: string, value: unknown): Promise<string> {
  await ensureIgnored(root, `${RUNS_DIR}/`);
  await mkdir(join(root, TEXTS_DIR), { recursive: true });
  const path = join(root, TEXTS_DIR, name);
  await writeFile(`${path}.new`, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  await rename(`${path}.new`, path);
  return `${TEXTS_DIR}/${name}`;
}

async function savedNames(root: string, page: string, setAsideToo = false): Promise<string[]> {
  const names = await readdir(join(root, TEXTS_DIR)).catch(() => [] as string[]);
  return names.filter((name) => name.startsWith(`${compact(page)}.`) && (setAsideToo ? /^[0-9a-f]+\.\d+\.(kept\.)?json$/ : /^[0-9a-f]+\.\d+\.json$/).test(name)).sort(inOrder.compare);
}

export async function saveText(root: string, text: Omit<SavedText, "v" | "sections">, sections: Readonly<Record<string, Section>>, again: boolean): Promise<string> {
  const names = await savedNames(root, text.page_id);
  if (names.length > 0 && !again) return `${TEXTS_DIR}/${names.at(-1)}`;
  const count = Math.max(0, ...(await savedNames(root, text.page_id, true)).map((name) => Number(name.split(".")[1]))) + 1;
  const whole: SavedText = { v: 1, ...text, sections: Object.fromEntries(Object.entries(sections).map(([name, section]) => [name, section.heading === null ? null : saved(section.blocks)])) };
  return writeWhole(root, `${compact(text.page_id)}.${count}.json`, whole);
}

export async function lastSaved(root: string, page: string): Promise<{ path: string; text: SavedText } | null> {
  const name = (await savedNames(root, page)).at(-1);
  return name === undefined ? null : { path: `${TEXTS_DIR}/${name}`, text: JSON.parse(await readFile(join(root, TEXTS_DIR, name), "utf8")) as SavedText };
}

export async function setAside(root: string, path: string): Promise<string> {
  const kept = path.replace(/\.json$/, ".kept.json");
  await rename(join(root, path), join(root, kept));
  return kept;
}

export function notText(was: readonly SavedBlock[], page: readonly Block[]): string[] {
  const there = new Set(flatBlocks(page).map(({ id }) => id));
  return was.flatMap(({ block, children }) => [...(richOf(block) === null && !there.has(String(block.id)) ? [String(block.type)] : []), ...notText(children, page)]);
}

export const forgetSaved = (root: string, path: string): Promise<void> => rm(join(root, path), { force: true });

export type Prints = Record<string, string[]>;
export interface Unsure { block: string; lines: string[]; there: string[] }
export interface AnswerInHand { question: string; words: Prints }
export interface PageRecord { at: string; turn: number; lines: string; names: Names; sections: Record<string, SectionRecord>; answer: AnswerInHand | null; unsure?: Unsure & { at: string }; kept_earlier?: true }
export const blocksOnRecord = (record: Pick<PageRecord, "sections">): string[] => {
  const all = Object.values(record.sections).flatMap(({ mine, others, handed }) => [...mine.map(([id]) => id), ...others, ...Object.keys(handed.into)].filter((id) => !handed.deleted.includes(id)));
  return [...new Set(all)];
};
const recordName = (page: string): string => `${compact(page)}.record.json`;

export async function readPageRecord(root: string, page: string): Promise<PageRecord | null> {
  try {
    return JSON.parse(await readFile(join(root, TEXTS_DIR, recordName(page)), "utf8")) as PageRecord;
  } catch {
    return null;
  }
}

export async function writePageRecord(root: string, page: string, now: Date, next: Omit<PageRecord, "at">): Promise<void> {
  await writeWhole(root, recordName(page), { ...next, at: now.toISOString() });
}

export const briefPaths = (note: Note): string[] => note.type === "area" ? [areaBriefPath(note), areaReadPath(note)] : [projectViewPath(note, "brief"), projectViewPath(note, "decision_log")];

export async function onceInGit(root: string, note: Note): Promise<ReadonlySet<string>> {
  const paths = briefPaths(note);
  const log = await git(root, ["log", "--format=", "-p", "--unified=0", "--no-color", "--no-ext-diff", "--", ...paths], { literal: true }).then(({ stdout }) => stdout.toString("utf8"), () => "");
  const texts = LANGUAGES.map((language) => inLanguage(language, pageTexts));
  const prints = new Set<string>(texts.flatMap((said) => [said.withheld, said.out_of_date]).map((text) => printOf(linesOf(text)[0]!.key)));
  for (const row of log.split("\n")) {
    if (!row.startsWith("+") || row.startsWith("+++")) continue;
    for (const said of texts) {
      const [line] = linesOf(row.slice(1).replace(/\^\[inferred\]/g, said.inferred).replace(/\^\[ambiguous\]/g, said.ambiguous));
      if (line !== undefined) for (const print of onceSays(line)) prints.add(print);
    }
  }
  return prints;
}

const VERSIONS_READ = 40;

export async function bodiesInGit(root: string, note: Note): Promise<string[]> {
  const read = (args: string[]): Promise<string> => git(root, args, { literal: true }).then(({ stdout }) => stdout.toString("utf8"), () => "");
  const commits = (await read(["log", "--format=%H", `--max-count=${VERSIONS_READ}`, "--", note.path])).split("\n").filter(Boolean);
  const files = await Promise.all(commits.map((commit) => read(["show", `${commit}:${note.path}`])));
  return files.map((file) => file.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "")).filter((body) => body !== "");
}
