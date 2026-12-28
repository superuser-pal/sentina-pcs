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
export type NoFile = "no-address" | "several" | "other-host" | "refused" | "too-large" | "no-answer";
export type Fetched = { output: string; bytes: number; key: string } | { output: null; why: NoFile; host?: string };

export interface NotionRead { send: NotionSend; timing: ReadTiming; origin: string | null }
export interface FetchRequest extends KeyRequest {
  id: string;
  name?: string;
  from?: string;
  output: string;
  notion: NotionRead | null;
  limits?: FetchLimits;
}

export const FETCH_LIMITS: FetchLimits = { bytes: MOST_FILE_BYTES, silentMs: 20_000, totalMs: 75_000 };
const MOST_REDIRECTS = 3;
const MOST_CHILD_PAGES = 5;
export const NOTION_ID = /^[0-9a-f]{32}$/;
const PATH_STORE = /^s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/;
const NAMED_STORE = /^prod-files-secure\.s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/;
const NOTION_FOLDER = /^\/(?:secure\.notion-static\.com|prod-files-secure)\/./;
const ADDRESS = /https?:\/\/[^\s"'<>\\?]+(?:\?[^\s"'<>\\)]*)?/g;
const DECORATION = new Set(["icon", "cover"]);

export const plainId = (id: string): string => id.replaceAll("-", "").toLowerCase();

export function isNotionStore(address: URL, testOrigin: string | null = null): boolean {
  if (testOrigin !== null && address.origin === testOrigin) return true;
  if (address.protocol !== "https:" || address.port !== "" || address.username !== "" || address.password !== "") return false;
  return NAMED_STORE.test(address.hostname) || (PATH_STORE.test(address.hostname) && NOTION_FOLDER.test(address.pathname));
}

function parsed(address: string): URL | null {
  try { return new URL(address); } catch { return null; }
}

function nameIn(address: string): string {
  const last = parsed(address)?.pathname.split("/").at(-1) ?? "";
  try { return decodeURIComponent(last); } catch { return last; }
}

const idsOf = (value: Record<string, unknown>): string[] => {
  const parent = isRecord(value.parent) ? value.parent : {};
  return [value.id, parent.page_id, parent.block_id].filter((id): id is string => typeof id === "string").map(plainId).filter((id) => NOTION_ID.test(id));
};

export function filesIn(value: unknown, owners: readonly string[] = []): FoundFile[] {
  if (typeof value === "string") {
    if (/^\s*[[{]/.test(value)) try { return filesIn(JSON.parse(value), owners); } catch { return addressesIn(value, owners); }
    return addressesIn(value, owners);
  }
  if (Array.isArray(value)) return value.flatMap((entry) => filesIn(entry, owners));
  if (!isRecord(value)) return [];
  const mine = [...owners, ...idsOf(value)];
  const held = [value.file, value.external].find((inner) => isRecord(inner) && typeof inner.url === "string");
  if (isRecord(held)) {
    const url = String(held.url);
    return [{ owners: mine, name: typeof value.name === "string" && value.name !== "" ? value.name : nameIn(url), url }];
  }
  return Object.entries(value).filter(([key]) => !DECORATION.has(key)).flatMap(([, inner]) => filesIn(inner, mine));
}

function addressesIn(text: string, owners: readonly string[]): FoundFile[] {
  return [...text.replaceAll("&amp;", "&").matchAll(ADDRESS)].map(([url]) => ({ owners, name: nameIn(url), url })).filter(({ url }) => { const address = parsed(url); return address !== null && isNotionStore(address); });
}

const sameName = (name: string): string => name.normalize("NFC").toLowerCase().replaceAll(/[\s_]+/g, "_");
const placeOf = (url: string): string => url.split("?")[0]!;

function chooseFrom(found: readonly FoundFile[], id: string, name: string | undefined): FoundFile | "no-address" | "several" {
  const fitting = found.filter((file) => (file.owners.length === 0 || file.owners.includes(id)) && (name === undefined || sameName(file.name) === sameName(name)));
  if (fitting.length === 0) return "no-address";
  return new Set(fitting.map(({ url }) => placeOf(url))).size > 1 ? "several" : fitting.at(-1)!;
}

async function askNotion({ send, timing }: NotionRead, id: string, name: string | undefined): Promise<FoundFile | "no-address" | "several" | "no-answer"> {
  const reader = new Reader(send, timing);
  const read = async (path: string): Promise<Record<string, unknown> | "no-answer" | null> => {
    const answer = await reader.request("GET", path);
    if (ok(answer)) return answer.body as Record<string, unknown>;
    const status = statusOf(answer);
    return status === null || status === 429 || status >= 500 ? "no-answer" : null;
  };
  const block = await read(`/blocks/${id}`);
  if (block === null) return "no-address";
  if (block === "no-answer") return block;
  if (block.type !== "child_page") return chooseFrom(filesIn(block), id, undefined);
  const page = await read(`/pages/${id}`);
  if (page === "no-answer") return page;
  const found = page === null ? [] : filesIn(page.properties, [id]);
  let cursor = "";
  for (let pages = 0; pages < MOST_CHILD_PAGES; pages += 1) {
    const children = await read(`/blocks/${id}/children?page_size=100${cursor}`);
    if (children === "no-answer") return children;
    if (children === null) break;
    found.push(...filesIn(children.results, [id]));
    if (children.has_more !== true || typeof children.next_cursor !== "string") break;
    cursor = `&start_cursor=${encodeURIComponent(children.next_cursor)}`;
  }
  return chooseFrom(found, id, name);
}

async function throughToken(notion: NotionRead | null, id: string, name: string | undefined) {
  if (notion === null) return "no-address";
  try {
    return await askNotion(notion, id, name);
  } catch (error) {
    if (error instanceof BrainError && error.code === "NOTION_TOKEN_REFUSED") return "no-address";
    throw error;
  }
}

async function throughReply(from: string, id: string, name: string | undefined, request: KeyRequest) {
  const text = await readFile(await realDownload(from, request), "utf8").catch((error: unknown) => {
    throw error instanceof BrainError ? error : new BrainError("INPUT_UNREADABLE", `Cannot read ${from}`);
  });
  return chooseFrom(filesIn(text), id, name);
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

async function download(address: URL, output: string, origin: string | null, limits: FetchLimits): Promise<Fetched> {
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
    return { output, ...saved };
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
  const { id, name, from, output, notion, limits = FETCH_LIMITS } = request;
  await requireRunOutput(output, request);
  const asked = plainId(id);
  let file = await throughToken(notion, asked, name);
  if (from !== undefined && (file === "no-address" || file === "no-answer")) {
    const replied = await throughReply(from, asked, name, request);
    if (file === "no-address" || typeof replied !== "string") file = replied;
  }
  if (typeof file === "string") return { output: null, why: file };
  const address = parsed(file.url);
  return address === null ? { output: null, why: "no-address" } : download(address, output, notion?.origin ?? null, limits);
}
