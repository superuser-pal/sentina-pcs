import { isRecord } from "./input.ts";
import { BrainError } from "./errors.ts";
import { isNotionStore, NOTION_ID, plainId } from "./notion-file.ts";
import { cappedReply, ok, readRows, ReadStopped, statusOf, type NotionAnswer, type Reader } from "./notion-read.ts";
import { spaceFileTexts } from "../text/space-file.ts";

export const SPACE_FILE_FORMAT = 1;

type Json = Record<string, unknown>;
export type Why = "not_shared" | "refused" | "notion_error" | "in_trash" | "no_source" | "too_many" | "selector_ignored" | "not_in_place";
export type What = "page" | "database" | "data_source" | "blocks" | "field" | "rows" | "archived_rows" | "templates";
export type PageKind = "page" | "row" | "template";

export interface Unread { what: What; id: string; title: string; inside: string | null; field?: string; why: Why; status: number | null }
export interface NotGiven { page: string; title: string; block: string; type: string }
export interface UnsavedFile { page: string; title: string; name: string }
export interface SavedPage { id: string; inside: string | null; kind: PageKind; title: string; object: Json; text: string | null; apart: Json[] }
export interface SavedDatabase { id: string; inside: string | null; title: string; object: Json; sources: string[]; views_of: Array<{ source: string; title: string; database: string }> }
export interface SavedSource { id: string; inside: string; title: string; object: Json }
export interface Root { id: string; kind: "page" | "database"; above: string }

export interface SavedSpace {
  format: typeof SPACE_FILE_FORMAT;
  scope: "space" | "page";
  started: string;
  finished: string;
  complete: boolean;
  roots: Root[];
  databases: SavedDatabase[];
  sources: SavedSource[];
  pages: SavedPage[];
  unread: Unread[];
  not_given: NotGiven[];
  files: UnsavedFile[];
}

export type SpaceContents = Omit<SavedSpace, "format" | "scope" | "started" | "finished">;
export interface KnownDatabase { key: string; id: string }

interface Waiting { kind: PageKind | "database" | "data_source"; id: string; inside: string | null; title: string; object?: Json }
interface Listed { items: Json[]; failed: Failure | null }
interface Failure { why: Why; status: number | null }

const MOST_FAILURES_IN_A_ROW = 3;
const MOST_MENTIONS = 25;
const MOST_PARENTS = 50;
const NO_TEXT_OF_THEIR_OWN = new Set(["divider", "column_list", "column", "table", "synced_block"]);
const ADDRESS = /https:\/\/[^\s"'<>()\\]+/g;
const SIGNED_HOSTS = new Set(["file.notion.so", "file.notion.com"]);
const PARENTS: Readonly<Record<string, string>> = { page_id: "pages", block_id: "blocks", database_id: "databases", data_source_id: "data_sources" };

const text = (value: unknown): string => typeof value === "string" ? value : "";
const records = (value: unknown): Json[] => Array.isArray(value) ? value.filter(isRecord) : [];
const plainText = (parts: unknown): string => records(parts).map((part) => text(part.plain_text)).join("");

export function idIn(given: string): string | null {
  const id = plainId(given.split(/[?#]/)[0]!).slice(-32);
  return NOTION_ID.test(id) ? id : null;
}

function decoded(value: string): string {
  try { return decodeURIComponent(value); } catch { return value; }
}

export function titleOf(object: Json): string {
  if (Array.isArray(object.title)) return plainText(object.title);
  const properties = isRecord(object.properties) ? Object.values(object.properties).filter(isRecord) : [];
  return plainText(properties.find((property) => property.type === "title")?.title);
}

function storedAddress(address: string): string | null {
  if (!URL.canParse(address)) return null;
  const url = new URL(address);
  return isNotionStore(url) || SIGNED_HOSTS.has(url.hostname) ? `${url.origin}${url.pathname}` : null;
}

function nameOfFile(address: string): string {
  return decoded(address.split("/").at(-1) ?? "");
}

export function withoutSignatures<T>(value: T, found: (address: string) => void = () => undefined): T {
  if (typeof value === "string") {
    return value.replace(ADDRESS, (address) => {
      const stored = storedAddress(address);
      if (stored === null) return address;
      found(stored);
      return stored;
    }) as T;
  }
  if (Array.isArray(value)) return value.map((entry) => withoutSignatures(entry, found)) as T;
  if (!isRecord(value)) return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => key !== "expiry_time").map(([key, entry]) => [key, withoutSignatures(entry, found)])) as T;
}

const letters = (value: string): string => value.normalize("NFC").replace(/[^\p{L}\p{N}]/gu, "");

function saidBy(block: Json): string[] | null {
  const inner = block[text(block.type)];
  if (!isRecord(inner)) return null;
  const runs = [inner.rich_text, inner.caption, inner.title, ...(Array.isArray(inner.cells) ? inner.cells : [])].flatMap((parts) => records(parts).map((part) => text(part.plain_text)));
  const held = [inner.external, inner.file].filter(isRecord).map((entry) => entry.url);
  const addresses = [inner.url, ...held].map((url) => text(url).split("?")[0]!);
  const others = [text(inner.expression), ...[inner.page_id, inner.database_id].map((id) => plainId(text(id)))];
  const said = [...runs, ...addresses, ...others].map(letters).filter((each) => each !== "");
  return said.length > 0 || "rich_text" in inner || "cells" in inner || NO_TEXT_OF_THEIR_OWN.has(text(block.type)) ? said : null;
}

export function blocksLeftOut(markdown: string | null, blocks: readonly Json[]): Json[] {
  const page = letters(markdown ?? "");
  let from = 0;
  return blocks.filter((block) => {
    const said = saidBy(block);
    if (markdown === null || said === null) return true;
    let at = from;
    for (const run of said) {
      const place = page.indexOf(run, at);
      if (place < 0) return true;
      at = place + run.length;
    }
    from = at;
    return false;
  });
}

function cutShort(type: string, value: unknown): boolean {
  const parts = records(value);
  if (type === "people") return parts.length >= MOST_MENTIONS;
  return (type === "title" || type === "rich_text") && parts.filter((part) => part.type === "mention").length >= MOST_MENTIONS;
}

const whyOf = (answer: NotionAnswer): Why => {
  const code = isRecord(answer.body) ? answer.body.code : undefined;
  if (answer.status === 403 || answer.status === 404 || code === "object_not_found") return "not_shared";
  return answer.status >= 500 || answer.status < 300 ? "notion_error" : "refused";
};

class SpaceReader {
  readonly contents: SpaceContents = { complete: false, roots: [], databases: [], sources: [], pages: [], unread: [], not_given: [], files: [] };
  private readonly reader: Reader;
  private readonly waiting: Waiting[] = [];
  private readonly met = new Set<string>();
  private readonly opened = new Map<string, Json | Failure>();
  private failuresInARow = 0;

  constructor(reader: Reader) {
    this.reader = reader;
  }

  private stopped(status: number | null): BrainError {
    const { pages, databases } = this.contents;
    return new BrainError("NOTION_READ_INCOMPLETE", spaceFileTexts().stopped(pages.length, status), { pages: pages.length, databases: databases.length, status });
  }

  private failed(answer: NotionAnswer | null): Failure {
    const status = statusOf(answer);
    if (answer === null || status === 429) throw this.stopped(status);
    const why = whyOf(answer);
    if (why !== "notion_error") this.failuresInARow = 0;
    else if ((this.failuresInARow += 1) >= MOST_FAILURES_IN_A_ROW) throw this.stopped(status);
    return { why, status };
  }

  private async get(path: string): Promise<Json | Failure> {
    const answer = await this.reader.request("GET", path);
    if (!ok(answer)) return this.failed(answer);
    this.failuresInARow = 0;
    return answer.body as Json;
  }

  private async list(path: string, key = "results"): Promise<Listed> {
    const items: Json[] = [];
    for (let cursor = ""; ;) {
      const reply = await this.get(`${path}?page_size=100${cursor === "" ? "" : `&start_cursor=${encodeURIComponent(cursor)}`}`);
      if (isFailure(reply)) return { items, failed: reply };
      if (!Array.isArray(reply[key])) return { items, failed: { why: "notion_error", status: 200 } };
      items.push(...records(reply[key]));
      if (cappedReply(reply)) return { items, failed: { why: "too_many", status: 200 } };
      if (reply.has_more !== true) return { items, failed: null };
      const next = text(reply.next_cursor);
      if (next === "" || next === cursor) return { items, failed: { why: "notion_error", status: 200 } };
      cursor = next;
    }
  }

  private missed(what: What, of: { id: string; title: string; inside: string | null }, { why, status }: Failure, field?: string): void {
    this.contents.unread.push({ what, id: plainId(of.id), title: of.title, inside: of.inside, ...(field === undefined ? {} : { field }), why, status });
  }

  private meet(waiting: Waiting): void {
    const id = plainId(waiting.id);
    if (this.met.has(id)) return;
    this.met.add(id);
    this.waiting.push({ ...waiting, id });
  }

  addRoot(root: Root): void {
    if (this.met.has(root.id)) return;
    this.contents.roots.push(root);
    this.meet({ kind: root.kind, id: root.id, inside: null, title: "" });
  }

  has = (id: string): boolean => this.met.has(plainId(id));

  async readAll(): Promise<void> {
    for (let next = this.waiting.pop(); next !== undefined; next = this.waiting.pop()) {
      if (next.kind === "database") await this.readDatabase(next);
      else if (next.kind === "data_source") await this.openAndReadSource(next.id, next.inside ?? "", next.title);
      else await this.readPage(next, next.kind);
    }
  }

  async kindOf(id: string): Promise<"page" | "database" | Failure> {
    const page = await this.get(`/pages/${id}`);
    if (!isFailure(page)) return "page";
    const database = await this.get(`/databases/${id}`);
    return isFailure(database) ? page : "database";
  }

  async topAbove(database: KnownDatabase): Promise<Root | null> {
    let top: Omit<Root, "above"> | null = null;
    let at = { path: "databases", id: plainId(database.id) };
    for (let steps = 0; steps < MOST_PARENTS; steps += 1) {
      const key = `/${at.path}/${at.id}`;
      const object = this.opened.get(key) ?? await this.get(key);
      this.opened.set(key, object);
      if (isFailure(object)) {
        if (top === null) { this.missed("database", { id: database.id, title: database.key, inside: null }, object); return null; }
        if (object.why === "not_shared") return { ...top, above: object.why };
        throw this.stopped(object.status);
      }
      if (at.path === "pages") top = { id: at.id, kind: "page" };
      if (at.path === "databases") top = { id: at.id, kind: "database" };
      const parent = isRecord(object.parent) ? object.parent : {};
      const type = text(parent.type);
      const path = PARENTS[type];
      const id = plainId(text(parent[type]));
      if (path === undefined || id === "") return { ...top!, above: type === "" ? "unknown" : type };
      at = { path, id };
    }
    throw this.stopped(null);
  }

  notInPlace(database: KnownDatabase): void {
    this.missed("database", { id: database.id, title: database.key, inside: null }, { why: "not_in_place", status: null });
  }

  private clean<T>(value: T, page: { id: string; title: string }): T {
    return withoutSignatures(value, (address) => {
      const name = nameOfFile(address);
      if (!this.contents.files.some((file) => file.page === page.id && file.name === name)) this.contents.files.push({ page: page.id, title: page.title, name });
    });
  }

  private async readPage(waiting: Waiting, kind: PageKind): Promise<void> {
    const given = waiting.object ?? await this.get(`/pages/${waiting.id}`);
    if (isFailure(given)) return this.missed("page", waiting, given);
    const page = { id: waiting.id, inside: waiting.inside, title: titleOf(given) || waiting.title };
    if (given.in_trash === true) return this.missed("page", page, { why: "in_trash", status: null });
    const object = { ...given, properties: await this.wholeFields(given, page) };
    const blocks = await this.blocksUnder(page.id, page, new Set());
    const written = blocks.length === 0 ? "" : await this.textOf(page.id);
    this.contents.pages.push({ ...page, kind, object: this.clean(object, page), text: this.clean(written, page), apart: this.clean(blocksLeftOut(written, blocks), page) });
  }

  private async wholeFields(object: Json, page: { id: string; inside: string | null; title: string }): Promise<Json> {
    const whole: Json = {};
    for (const [name, property] of Object.entries(isRecord(object.properties) ? object.properties : {})) {
      whole[name] = property;
      if (!isRecord(property)) continue;
      const type = text(property.type);
      if (!(type === "relation" && property.has_more === true) && !cutShort(type, property[type])) continue;
      const { items, failed } = await this.list(`/pages/${page.id}/properties/${encodeURIComponent(decoded(text(property.id)))}`);
      const values = items.map((item) => item[type]).filter(isRecord);
      const fewer = values.length < items.length || values.length < records(property[type]).length;
      if (failed !== null || fewer) { this.missed("field", page, failed ?? { why: "notion_error", status: 200 }, name); continue; }
      whole[name] = { ...property, [type]: values, ...(type === "relation" ? { has_more: false } : {}) };
    }
    return whole;
  }

  private async textOf(id: string): Promise<string | null> {
    const answer = await this.reader.request("GET", `/pages/${id}/markdown?markdown_version=v1&include_transcript=true`);
    if (!ok(answer)) return null;
    const { markdown } = answer.body as Json;
    return typeof markdown === "string" ? markdown : null;
  }

  private async blocksUnder(id: string, page: { id: string; title: string }, walked: Set<string>): Promise<Json[]> {
    if (walked.has(plainId(id))) return [];
    walked.add(plainId(id));
    const { items, failed } = await this.list(`/blocks/${plainId(id)}/children`);
    if (failed !== null) this.missed("blocks", { id, title: page.title, inside: page.id }, failed);
    const blocks: Json[] = [];
    for (const block of items) {
      const type = text(block.type);
      const own = plainId(text(block.id));
      const inner = isRecord(block[type]) ? block[type] : {};
      if (type === "" || own === "") this.missed("blocks", { id: own || id, title: page.title, inside: page.id }, { why: "notion_error", status: 200 });
      else if (type === "child_page") this.meet({ kind: "page", id: own, inside: page.id, title: text(inner.title) });
      else if (type === "child_database") this.meet({ kind: "database", id: own, inside: page.id, title: text(inner.title) });
      else if (type === "unsupported") this.contents.not_given.push({ page: page.id, title: page.title, block: own, type: text(inner.block_type) || type });
      else {
        blocks.push(block);
        const sections = isRecord(inner.children) ? Object.values(inner.children).filter((each): each is string => typeof each === "string") : [];
        for (const section of sections) blocks.push(...await this.blocksUnder(section, page, walked));
        if (block.has_children === true) blocks.push(...await this.blocksUnder(own, page, walked));
      }
    }
    return blocks;
  }

  private async readDatabase(waiting: Waiting): Promise<void> {
    const object = await this.get(`/databases/${waiting.id}`);
    if (isFailure(object)) return this.missed("database", waiting, object);
    const database: SavedDatabase = { id: waiting.id, inside: waiting.inside, title: titleOf(object) || waiting.title, object: {}, sources: [], views_of: [] };
    if (object.in_trash === true) return this.missed("database", database, { why: "in_trash", status: null });
    database.object = this.clean(object, database);
    this.contents.databases.push(database);
    const sources = records(object.data_sources).map((source) => ({ id: plainId(text(source.id)), title: text(source.name) }));
    if (sources.length === 0) this.missed("database", database, { why: "no_source", status: null });
    for (const { id, title } of sources) await this.openAndReadSource(id, database.id, title, database);
  }

  private async openAndReadSource(id: string, inside: string, title: string, database?: SavedDatabase): Promise<void> {
    const object = await this.get(`/data_sources/${id}`);
    if (isFailure(object)) return this.missed("data_source", { id, title, inside }, object);
    const home = isRecord(object.parent) ? plainId(text(object.parent.database_id)) : "";
    if (database !== undefined && home !== "" && home !== database.id) { database.views_of.push({ source: id, title: titleOf(object) || title, database: home }); return; }
    if (this.contents.sources.some((source) => source.id === id)) return;
    database?.sources.push(id);
    this.met.add(id);
    const source: SavedSource = { id, inside: home || inside, title: titleOf(object) || title, object };
    this.contents.sources.push(source);
    if (!isRecord(object.properties)) this.missed("data_source", source, { why: "notion_error", status: 200 });
    const templates = await this.list(`/data_sources/${id}/templates`, "templates");
    if (templates.failed !== null) this.missed("templates", source, templates.failed);
    for (const template of templates.items) this.meet({ kind: "template", id: text(template.id), inside: id, title: text(template.name) });
    const active = await this.rowsOf(source, "rows", {}, new Set());
    await this.rowsOf(source, "archived_rows", { archive_status: "archived" }, active);
  }

  private async rowsOf(source: SavedSource, what: "rows" | "archived_rows", also: Json, before: ReadonlySet<string>): Promise<Set<string>> {
    const ids = new Set<string>();
    try {
      await readRows(this.reader, { source: source.id, schema: {}, columns: {}, also }, null, undefined, (reply) => {
        this.failuresInARow = 0;
        for (const row of reply.results) {
          const id = isRecord(row) ? plainId(text(row.id)) : "";
          if (!isRecord(row) || id === "") { this.missed(what, source, { why: "notion_error", status: 200 }); continue; }
          ids.add(id);
          if (row.object === "data_source") this.meet({ kind: "data_source", id, inside: source.inside, title: titleOf(row) });
          else this.meet({ kind: "row", id, inside: source.id, title: "", ...(isRecord(row.properties) ? { object: row } : {}) });
        }
      });
    } catch (error) {
      if (!(error instanceof ReadStopped)) throw error;
      this.missed(what, source, error.why === "limit" ? { why: "too_many", status: error.status } : this.failed(error.status === null ? null : { status: error.status, headers: {}, body: null }));
    }
    if ([...ids].some((id) => before.has(id))) this.missed(what, source, { why: "selector_ignored", status: 200 });
    return ids;
  }

  finish(): SpaceContents {
    this.contents.complete = this.contents.unread.length === 0;
    return this.contents;
  }
}

function isFailure(value: Json | Failure): value is Failure {
  return "why" in value && !("object" in value);
}

export async function readKnownSpace(reader: Reader, known: readonly KnownDatabase[], alone: readonly KnownDatabase[]): Promise<SpaceContents> {
  const space = new SpaceReader(reader);
  const reached: KnownDatabase[] = [];
  const tops: Root[] = [];
  for (const database of known) {
    const top = await space.topAbove(database);
    if (top !== null) { reached.push(database); tops.push(top); }
  }
  for (const top of tops) space.addRoot(top);
  await space.readAll();
  for (const database of reached.filter(({ id }) => !space.has(id))) {
    space.notInPlace(database);
    space.addRoot({ id: plainId(database.id), kind: "database", above: "not_in_place" });
  }
  for (const { id } of alone) space.addRoot({ id: plainId(id), kind: "database", above: "not_asked" });
  await space.readAll();
  return space.finish();
}

export async function readRoots(reader: Reader, roots: readonly Root[]): Promise<SpaceContents> {
  const space = new SpaceReader(reader);
  for (const root of roots) space.addRoot(root);
  await space.readAll();
  return space.finish();
}

export async function readOnePage(reader: Reader, id: string): Promise<SpaceContents> {
  const kind = await new SpaceReader(reader).kindOf(id);
  if (typeof kind !== "string") throw new BrainError("NOTION_READ_INCOMPLETE", spaceFileTexts().page_unread, { page: id, why: kind.why, status: kind.status });
  return readRoots(reader, [{ id, kind, above: "not_asked" }]);
}
