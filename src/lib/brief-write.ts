import type { CommandResult } from "./command.ts";
import { blockOf, saysOf, type Edit } from "./brief-lines.ts";
import { childrenByToken, compact, type Children, type Raw, type Unsure } from "./brief-page.ts";
import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { ok, statusOf, type Reader } from "./notion-read.ts";
import { staysEnglish } from "../text/language.ts";
import { spaceTexts } from "../text/space.ts";

export type StoppedBecause = "NO_ANSWER" | "RECENT" | "BUSY" | "CHANGING" | "REFUSED";
interface Refused { status: number; code: string | null }
interface Made { made: number; ended: "all" | "changed" | "waited" | "busy" | Refused | { unsure: Edit } }

const ROUNDS = 20;
const TORN_READS = 5;
const CHECKS = 5;
const changedWhileRead = (): BrainError => new BrainError("NOTION_READ_INCOMPLETE", spaceTexts().brief_moving, { changed: true });
const movedWhileRead = (error: unknown): boolean => error instanceof BrainError && error.code === "NOTION_READ_INCOMPLETE" && isRecord(error.details) && (error.details.changed === true || error.details.status === 400 || error.details.status === 404);

export interface AsRead { children: Children; blocks: Map<string, Raw>; inside: Map<string, string[]> }

export function pageAsRead(reader: Reader, elsewhere: Set<string> = new Set()): AsRead {
  const read = childrenByToken(reader);
  const blocks = new Map<string, Raw>();
  const inside = new Map<string, string[]>();
  const under = new Map<string, string>();
  const placeMissed = async (id: string): Promise<boolean> => {
    for (let at = id; ;) {
      const answer = await reader.request("GET", `/blocks/${at}`);
      if (answer?.status === 404 || answer?.status === 400) return false;
      if (!ok(answer)) throw new BrainError("NOTION_READ_INCOMPLETE", spaceTexts().brief_not_read(at, statusOf(answer)), { block: at, status: statusOf(answer) });
      const parent = parentOf(answer.body as Raw);
      if ((answer.body as Raw).in_trash === true || typeof parent !== "string") return false;
      if ([...inside.keys()].some((block) => compact(block) === compact(parent))) return true;
      const holder = blocks.get(parent);
      if (holder !== undefined) return holder.has_children !== true;
      if ((answer.body as { parent: Raw }).parent.type !== "block_id") return false;
      at = parent;
    }
  };
  let readTwice = false;
  const sameReadAgain = async (): Promise<void> => {
    if (readTwice) return;
    readTwice = true;
    for (const block of [...inside.keys()]) for (const raw of await read(block) as Raw[]) {
      const before = blocks.get(String(raw.id));
      if (before === undefined || under.get(String(raw.id)) !== block || (raw.has_children === true && before.has_children !== true)) throw changedWhileRead();
    }
  };
  const children: Children = Object.assign(async (block: string) => {
    const raws = await read(block) as Raw[];
    const ids = raws.map((raw) => String(raw.id));
    if (new Set(ids).size < ids.length || ids.some((id) => (under.get(id) ?? block) !== block)) throw changedWhileRead();
    inside.set(block, ids);
    for (const raw of raws) { blocks.set(String(raw.id), raw); under.set(String(raw.id), block); }
    return raws;
  }, {
    missedNone: async (known: readonly string[]) => {
      if (known.length === 0) return sameReadAgain();
      for (const id of known) {
        if (blocks.has(id) || elsewhere.has(id)) continue;
        if (await placeMissed(id)) throw changedWhileRead();
        elsewhere.add(id);
      }
    },
  });
  return { blocks, inside, children };
}

function wordsAndForm(raw: Raw): string {
  const own = isRecord(raw[String(raw.type)]) ? raw[String(raw.type)] as Raw : {};
  const rich = Array.isArray(own.rich_text) ? own.rich_text.filter(isRecord).map((part) => [part.type, part.plain_text, part.href ?? null, part.annotations]) : null;
  const parent = isRecord(raw.parent) ? raw.parent.block_id ?? raw.parent.page_id : null;
  return JSON.stringify([raw.type, rich, own.checked ?? null, parent, raw.has_children === true, raw.in_trash === true || raw.archived === true]);
}

const parentOf = (raw: Raw): unknown => isRecord(raw.parent) ? raw.parent.block_id ?? raw.parent.page_id : null;

async function stillAsRead(reader: Reader, page: AsRead, edit: Edit): Promise<boolean> {
  const block = edit.do === "append" ? edit.after : edit.block;
  if (block === null) return true;
  const was = page.blocks.get(block);
  if (was === undefined || (edit.do === "delete" && !await insideAsRead(page, childrenByToken(reader), block, was))) return false;
  const answer = await reader.request("GET", `/blocks/${block}`);
  if (!ok(answer)) return false;
  const now = answer.body as Raw;
  if (edit.do === "append") return now.in_trash !== true && parentOf(now) === parentOf(was);
  return wordsAndForm(now) === wordsAndForm(was);
}

async function checkedWithNoWait(reader: Reader, page: AsRead, edit: Edit): Promise<"same" | "changed" | "busy"> {
  for (let checks = 0; checks < CHECKS; checks++) {
    const { retries } = reader;
    const same = await stillAsRead(reader, page, edit).catch((error: unknown) => { if (movedWhileRead(error)) return false; throw error; });
    if (!same) return "changed";
    if (reader.retries === retries) return "same";
  }
  return "busy";
}

async function insideAsRead(page: AsRead, read: Children, block: string, now: Raw): Promise<boolean> {
  if (now.has_children !== true) return true;
  const was = page.inside.get(block);
  const held = await read(block) as Raw[];
  if (was === undefined || was.length !== held.length) return false;
  for (const [at, raw] of held.entries()) {
    const before = page.blocks.get(was[at]!);
    if (raw.id !== was[at] || before === undefined || wordsAndForm(raw) !== wordsAndForm(before) || !await insideAsRead(page, read, String(raw.id), raw)) return false;
  }
  return true;
}

function callOf(edit: Edit): { path: string; body: Raw } {
  if (edit.do === "append") return { path: staysEnglish(`/blocks/${edit.block}/children`), body: { children: edit.children, ...(edit.first === true ? { position: { type: "start" } } : edit.after === null ? {} : { position: { type: "after_block", after_block: { id: edit.after } } }) } };
  return { path: staysEnglish(`/blocks/${edit.block}`), body: edit.do === "delete" ? { in_trash: true } : { [edit.type]: { rich_text: edit.rich_text } } };
}

function linesMade(edit: Edit, body: unknown): Array<[string, string]> {
  if (edit.do !== "append" || !isRecord(body) || !Array.isArray(body.results)) return [];
  const made = body.results.filter(isRecord).slice(0, edit.children.length).map((raw): [string, string] => [String(raw.id), saysOf(blockOf(raw, []))]);
  return made.length === edit.children.length && made.every(([, print], at) => print === saysOf(blockOf(edit.children[at] as Raw, []))) ? made : [];
}

async function makeEdits(reader: Reader, edits: readonly Edit[], page: AsRead, noteMade: (edit: Edit, made: Array<[string, string]>) => Promise<void>): Promise<Made> {
  let made = 0;
  for (const edit of edits) {
    const checked = await checkedWithNoWait(reader, page, edit);
    if (checked !== "same") return { made, ended: checked };
    const { path, body } = callOf(edit);
    const answer = await reader.writeOrWait("PATCH", path, body);
    if (answer === "waited") return { made, ended: "waited" };
    if (answer === null || answer.status >= 500 || answer.status === 409) return { made, ended: { unsure: edit } };
    if (answer.status === 429) return { made, ended: "busy" };
    if (answer.status < 200 || answer.status >= 300) return { made, ended: { status: answer.status, code: isRecord(answer.body) && typeof answer.body.code === "string" ? answer.body.code : null } };
    made += 1;
    const lines = linesMade(edit, answer.body);
    if (lines.length > 0) await noteMade(edit, lines);
  }
  return { made, ended: "all" };
}

function unsureOf(edit: Edit, page: AsRead): Unsure {
  const lines = edit.do === "append" ? edit.children.map((raw) => blockOf(raw as Raw, [])).filter(({ key }) => key !== "").map(saysOf) : [];
  return { block: edit.block, lines, there: [...page.blocks.keys()] };
}

function arrived({ lines, there }: Unsure, page: AsRead): boolean {
  const before = new Set(there);
  return [...page.blocks].some(([id, raw]) => !before.has(id) && lines.includes(saysOf(blockOf(raw, []))));
}

export interface WriteSteps {
  plan: (children: Children) => Promise<CommandResult>;
  unsure: (page: string) => Promise<Unsure | null>;
  noteUnsure: (page: string, unsure: Unsure) => Promise<void>;
  noteMade: (page: string, edit: Edit, made: Array<[string, string]>) => Promise<void>;
  refused: (code: string | null) => Promise<CommandResult | null>;
  stopped: (result: CommandResult, reason: StoppedBecause, code: string | null) => CommandResult;
}

export async function writeByProgram(reader: Reader, { plan, unsure, noteUnsure, noteMade, refused, stopped }: WriteSteps): Promise<CommandResult> {
  let made = 0;
  let saved: string | null = null;
  let last = "";
  let refusedBefore = false;
  let torn = 0;
  const elsewhere = new Set<string>();
  const said = (result: CommandResult): CommandResult => ({ ...result, data: { ...(result.data as Raw), made, ...(made === 0 || saved === null ? {} : { saved }) } });
  for (let round = 1; ;) {
    const page = pageAsRead(reader, elsewhere);
    const result = await plan(page.children).catch((error: unknown) => { if (!movedWhileRead(error)) throw error; if (++torn < TORN_READS) return null; throw changedWhileRead(); });
    if (result === null) continue;
    torn = 0;
    const data = result.data as { state: string; page_id: string; saved?: string | null; edits?: Edit[] };
    if (data.state !== "write") return said(result);
    saved = data.saved ?? saved;
    const edits = data.edits!;
    const same = JSON.stringify(edits.map((edit) => edit.do === "append" ? { ...edit, after: null } : edit));
    const stop = (reason: StoppedBecause, code: string | null = null): CommandResult => said(stopped(result, reason, code));
    const giveUp = async (code: string | null): Promise<CommandResult> => { const failed = await refused(code); return failed === null ? stop("REFUSED", code) : said(failed); };
    if (same === last) return giveUp(null);
    const maybeSent = await unsure(data.page_id);
    if (maybeSent !== null && !arrived(maybeSent, page) && edits.some((edit) => edit.do === "append" && edit.block === maybeSent.block)) return stop("RECENT");
    if (round > ROUNDS) return stop("CHANGING");
    const done = await makeEdits(reader, edits, page, (edit, lines) => noteMade(data.page_id, edit, lines));
    made += done.made;
    if (done.ended !== "waited") round += 1;
    last = done.ended === "all" ? same : "";
    if (done.ended === "busy") return stop("BUSY");
    if (typeof done.ended === "object" && "unsure" in done.ended) { await noteUnsure(data.page_id, unsureOf(done.ended.unsure, page)); return stop("NO_ANSWER"); }
    if (typeof done.ended === "object") {
      if (done.ended.status === 401 || done.ended.status === 403) return stop("REFUSED", done.ended.code);
      if (refusedBefore && done.made === 0) return giveUp(done.ended.code);
      refusedBefore = done.made === 0;
    } else refusedBefore = false;
  }
}
