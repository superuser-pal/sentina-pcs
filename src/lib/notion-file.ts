import { createHash } from "node:crypto";
import { open, readFile, rm, type FileHandle } from "node:fs/promises";

import { MOST_FILE_BYTES } from "./file-text.ts";
import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { realDownload, requireRunOutput, type KeyRequest } from "./inputs-key.ts";
import { ok, Reader, statusOf, type NotionSend, type ReadTiming } from "./notion-read.ts";
import { staysEnglish } from "../text/language.ts";

export interface FoundFile { owners: readonly string[]; name: string; url: string }
export interface FetchLimits { bytes: number; silentMs: number; totalMs: number }
export interface NamedFile { file: string; name: string }
export type NoFile = "no-address" | "several" | "too-many-blocks" | "other-host" | "refused" | "too-large" | "no-answer";
export type Fetched = { output: string; name: string; bytes: number; key: string } | { output: null; why: NoFile; host?: string; files?: NamedFile[] };

export interface NotionRead { send: NotionSend; timing: ReadTiming; origin: string | null }
export interface FetchRequest extends KeyRequest {
  id: string;
  file?: string;
  from?: string;
  output: string;
  notion: NotionRead | null;
  limits?: FetchLimits;
}

export const FETCH_LIMITS: FetchLimits = { bytes: MOST_FILE_BYTES, silentMs: 20_000, totalMs: 75_000 };
const MOST_REDIRECTS = 3;
const MOST_BLOCK_LISTS = 30;
export const NOTION_ID = /^[0-9a-f]{32}$/;
const NOTION_STORES = [
  { host: "s3.us-west-2.amazonaws.com", bucket: "/secure.notion-static.com/" },
  { host: "prod-files-secure.s3.us-west-2.amazonaws.com", bucket: "/" },
];
const MEDIA_TAG = /^\s*<(?:file|pdf|image|video|audio)\s[^>]*?src="([^"]+)"/;
const IMAGE = /^\s*!\[.*?\]\((https?:\/\/\S+)\)(?:\s|$)/;
const PAGE_ADDRESS = /notion\.(?:so|com|site)\/(?:[^\s"?]*[-/])?([0-9a-f]{32})(?![0-9a-f])/i;
const OTHER_PAGES = new Set(["child_page", "child_database"]);
const REPLY_TEXT = new Set(["markdown", "text"]);
const DECORATION = new Set(["icon", "cover"]);

export const plainId = (id: string): string => id.replaceAll("-", "").toLowerCase();

export function isNotionStore(address: URL, testOrigin: string | null = null): boolean {
  if (testOrigin !== null && address.origin === testOrigin) return true;
  if (address.protocol !== "https:" || address.port !== "" || address.username !== "" || address.password !== "") return false;
  return NOTION_STORES.some(({ host, bucket }) => address.hostname === host && address.pathname.startsWith(bucket));
}

function parsed(address: string): URL | null {
  try { return new URL(address); } catch { return null; }
}

function decoded(text: string): string {
  try { return decodeURIComponent(text); } catch { return text; }
}

function holdsAddress(name: string, address: string): boolean {
  const host = parsed(address)?.hostname ?? "";
  return [name, decoded(name)].some((text) => text.includes("://") || (host !== "" && text.toLowerCase().includes(host)));
}

function nameIn(address: string): string {
  const last = parsed(address)?.pathname.split("/").at(-1) ?? "";
  const name = decoded(last);
  return holdsAddress(name, address) ? "" : name;
}

function shownName(name: unknown, address: string): string {
  return typeof name === "string" && name !== "" && !holdsAddress(name, address) ? name : nameIn(address);
}

const idsOf = (value: Record<string, unknown>): string[] => {
  const parent = isRecord(value.parent) ? value.parent : {};
  const page = typeof value.url === "string" ? PAGE_ADDRESS.exec(value.url)?.[1] : undefined;
  return [value.id, parent.page_id, parent.block_id, page].filter((id): id is string => typeof id === "string").map(plainId).filter((id) => NOTION_ID.test(id));
};

function filesInText(text: string, owners: readonly string[]): FoundFile[] {
  if (/^\s*[[{]/.test(text)) {
    try { return filesIn(JSON.parse(text), owners); } catch { return filesInMarkdown(text, owners); }
  }
  return filesInMarkdown(text, owners);
}

export function filesIn(value: unknown, owners: readonly string[] = []): FoundFile[] {
  if (Array.isArray(value)) return value.flatMap((entry) => filesIn(entry, owners));
  if (!isRecord(value)) return [];
  const mine = [...owners, ...idsOf(value)];
  const held = [value.file, value.external].find((inner) => isRecord(inner) && typeof inner.url === "string");
  if (isRecord(held)) {
    const url = String(held.url);
    return [{ owners: mine, name: shownName(value.name, url), url }];
  }
  return Object.entries(value).filter(([key]) => !DECORATION.has(key)).flatMap(([key, inner]) => typeof inner === "string" ? (REPLY_TEXT.has(key) ? filesInText(inner, mine) : []) : filesIn(inner, mine));
}

function filesInMarkdown(text: string, owners: readonly string[]): FoundFile[] {
  const page = owners.length > 0 ? null : PAGE_ADDRESS.exec(text)?.[1];
  const mine = page ? [plainId(page)] : owners;
  let fenced = false;
  return text.split("\n").flatMap((line) => {
    if (/^\s*```/.test(line)) { fenced = !fenced; return []; }
    const url = fenced ? undefined : (MEDIA_TAG.exec(line) ?? IMAGE.exec(line))?.[1]?.replaceAll("&amp;", "&");
    return url === undefined ? [] : [{ owners: mine, name: nameIn(url), url }];
  });
}

const fileId = ({ url }: FoundFile): string => createHash("sha256").update(url.split("?")[0]!).digest("hex").slice(0, 12);

type Choice = FoundFile | { why: NoFile; files?: NamedFile[] };

function chooseFrom(found: readonly FoundFile[], file: string | undefined): Choice {
  const files = new Map(found.map((each) => [fileId(each), each]));
  if (file !== undefined) return files.get(file) ?? { why: "no-address" };
  if (files.size > 1) return { why: "several", files: [...files].map(([id, { name }]) => ({ file: id, name })) };
  return [...files.values()][0] ?? { why: "no-address" };
}

async function askNotion({ send, timing }: NotionRead, id: string, file: string | undefined): Promise<Choice> {
  const reader = new Reader(send, timing);
  const read = async (path: string): Promise<Record<string, unknown> | "no-answer" | null> => {
    const answer = await reader.request("GET", path);
    if (ok(answer)) return answer.body as Record<string, unknown>;
    const status = statusOf(answer);
    return status === null || status === 429 || status >= 500 ? "no-answer" : null;
  };
  const block = await read(`/blocks/${id}`);
  if (block === null) return { why: "no-address" };
  if (block === "no-answer") return { why: block };
  const found = filesIn(block, [id]);
  if (block.type === "child_page") {
    const page = await read(`/pages/${id}`);
    if (page === "no-answer") return { why: page };
    if (page !== null) found.push(...filesIn(page.properties, [id]));
  }
  const waiting = block.type === "child_page" || block.has_children === true ? [`/blocks/${id}/children?page_size=100`] : [];
  for (let lists = 0; waiting.length > 0; lists += 1) {
    if (file !== undefined && found.some((each) => fileId(each) === file)) break;
    if (lists === MOST_BLOCK_LISTS) return { why: "too-many-blocks" };
    const path = waiting.shift()!;
    const children = await read(path);
    if (children === "no-answer") return { why: children };
    const blocks = children !== null && Array.isArray(children.results) ? children.results.filter(isRecord) : [];
    found.push(...filesIn(blocks, [id]));
    waiting.push(...blocks.filter((each) => each.has_children === true && !OTHER_PAGES.has(String(each.type))).map((each) => `/blocks/${plainId(String(each.id))}/children?page_size=100`));
    if (children?.has_more === true && typeof children.next_cursor === "string") waiting.push(`${path.split("&")[0]}&start_cursor=${encodeURIComponent(children.next_cursor)}`);
  }
  return chooseFrom(found, file);
}

async function throughToken(notion: NotionRead | null, id: string, file: string | undefined): Promise<Choice> {
  if (notion === null) return { why: "no-address" };
  try {
    return await askNotion(notion, id, file);
  } catch (error) {
    if (error instanceof BrainError && error.code === "NOTION_TOKEN_REFUSED") return { why: "no-address" };
    throw error;
  }
}

async function throughReply(from: string, id: string, file: string | undefined, request: KeyRequest): Promise<Choice> {
  const text = await readFile(await realDownload(from, request), "utf8").catch((error: unknown) => {
    throw error instanceof BrainError ? error : new BrainError("INPUT_UNREADABLE", `Cannot read ${from}`);
  });
  return chooseFrom(filesInText(text, []).filter(({ owners }) => owners.includes(id)), file);
}

class Stopped extends Error {
  readonly why: NoFile;
  constructor(why: NoFile) { super(why); this.why = why; }
}

async function openStore(address: URL, origin: string | null, signal: AbortSignal): Promise<Response | { host: string }> {
  let next = address;
  for (let hops = 0; hops <= MOST_REDIRECTS; hops += 1) {
    if (!isNotionStore(next, origin)) return { host: next.hostname };
    const answer = await fetch(next, { redirect: "manual", signal, headers: { "Accept-Encoding": "identity" } });
    if (answer.status < 300 || answer.status > 399) return answer;
    await answer.body?.cancel();
    const target = answer.headers.get("location");
    if (target === null || !URL.canParse(target, next)) throw new Stopped("refused");
    next = new URL(target, next);
  }
  throw new Stopped("refused");
}

async function saveBody(answer: Response, file: FileHandle, most: number, heard: () => void): Promise<{ bytes: number; key: string }> {
  if (Number(answer.headers.get("content-length") ?? 0) > most) throw new Stopped("too-large");
  const hash = createHash("sha256");
  let bytes = 0;
  if (answer.body !== null) for await (const chunk of answer.body) {
    heard();
    bytes += chunk.byteLength;
    if (bytes > most) throw new Stopped("too-large");
    hash.update(chunk);
    await file.writeFile(chunk);
  }
  return { bytes, key: `file:sha256:${hash.digest("hex")}` };
}

async function download({ url, name }: FoundFile, output: string, origin: string | null, limits: FetchLimits): Promise<Fetched> {
  const address = parsed(url);
  if (address === null) return { output: null, why: "no-address" };
  const stop = new AbortController();
  const whole = setTimeout(() => stop.abort(), limits.totalMs);
  let silent = setTimeout(() => stop.abort(), limits.silentMs);
  const heard = () => { clearTimeout(silent); silent = setTimeout(() => stop.abort(), limits.silentMs); };
  let file: FileHandle | null = null;
  let saved: { bytes: number; key: string } | null = null;
  try {
    const answer = await openStore(address, origin, stop.signal);
    if ("host" in answer) return { output: null, why: "other-host", host: answer.host };
    if (answer.status !== 200) return { output: null, why: "refused" };
    file = await open(output, "wx", 0o600);
    saved = await saveBody(answer, file, limits.bytes, heard);
    return { output, name, ...saved };
  } catch (error) {
    if (file === null && (error as NodeJS.ErrnoException).syscall === "open") throw new BrainError("USAGE", staysEnglish(`${output} can't be made: give --output a new file`));
    if ((error as NodeJS.ErrnoException).syscall === "write") throw error;
    return { output: null, why: error instanceof Stopped ? error.why : "no-answer" };
  } finally {
    clearTimeout(whole);
    clearTimeout(silent);
    stop.abort();
    await file?.close();
    if (file !== null && saved === null) await rm(output, { force: true });
  }
}

export async function fetchAttached(request: FetchRequest): Promise<Fetched> {
  const { id, file, from, output, notion, limits = FETCH_LIMITS } = request;
  await requireRunOutput(output, request);
  const asked = plainId(id);
  let chosen = await throughToken(notion, asked, file);
  if (from !== undefined && "why" in chosen && chosen.why !== "several") {
    const replied = await throughReply(from, asked, file, request);
    if (chosen.why === "no-address" || !("why" in replied) || replied.why === "several") chosen = replied;
  }
  return "why" in chosen ? { output: null, ...chosen } : download(chosen, output, notion?.origin ?? null, limits);
}
