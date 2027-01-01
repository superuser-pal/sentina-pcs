import { BrainError } from "./errors.ts";
import { databasesOf, readProperties, type DatabaseEntry, type MappedProperty } from "./databases.ts";
import { isRecord } from "./input.ts";
import { ok, ReadStopped, readRows, statusOf, type NotionAnswer, type OpenSource, type Reader, type Schema } from "./notion-read.ts";
import { plainId } from "./notion-file.ts";
import { cutShort, titleOf } from "./space-read.ts";
import { tableTexts } from "../text/table.ts";

export const ROWS_SHOWN = 200;
const LINKS_GIVEN = 25;
const MOST_PARENTS = 60;

export type Unread = "not_shared" | "refused" | "no_answer" | "not_a_table" | "several_tables" | "fields_gone";
type Json = Record<string, unknown>;
interface Given { value: unknown; whole: boolean; limited: boolean }
export type Row = Record<string, unknown>;
export interface TableRows { rows: Row[]; total: number; matching: number; more: boolean; not_whole: string[]; up_to_25: string[] }
export interface NamedFields { title: MappedProperty; fields: MappedProperty[]; types: Array<{ name: string; type: string }>; table: string }

const NOT_WHOLE = Symbol();

const text = (value: unknown): string => typeof value === "string" ? value : "";
const records = (value: unknown): Json[] => Array.isArray(value) ? value.filter(isRecord) : [];

function decoded(id: string): string {
  try { return decodeURIComponent(id); } catch { return id; }
}
const sameProperty = (one: unknown, other: unknown): boolean => decoded(text(one)) === decoded(text(other));

function unread(entry: DatabaseEntry, why: Unread, status: number | null, fields?: string[]): BrainError {
  return new BrainError("NOTION_READ_INCOMPLETE", tableTexts().unread(entry.title, tableTexts().why[why], (fields ?? []).join(", ")), { database: entry.name, why, status, ...(fields === undefined ? {} : { fields }) });
}

function whyOf(answer: NotionAnswer | null): Unread {
  const status = statusOf(answer);
  const code = isRecord(answer?.body) ? answer.body.code : undefined;
  if (status === 403 || status === 404 || code === "object_not_found") return "not_shared";
  return status !== null && status >= 400 && status < 500 && status !== 429 ? "refused" : "no_answer";
}

async function opened(reader: Reader, entry: DatabaseEntry, path: string): Promise<Json> {
  const answer = await reader.request("GET", path);
  if (!ok(answer)) throw unread(entry, whyOf(answer), statusOf(answer));
  return answer.body as Json;
}

async function sourcesOf(reader: Reader, entry: DatabaseEntry): Promise<{ table: string; sources: OpenSource[] }> {
  const database = await opened(reader, entry, `/databases/${entry.id}`);
  const sources: OpenSource[] = [];
  for (const { id } of records(database.data_sources)) {
    const source = await opened(reader, entry, `/data_sources/${text(id)}`);
    const home = isRecord(source.parent) ? text(source.parent.database_id) : "";
    if (home !== "" && plainId(home) !== plainId(entry.id!)) continue;
    const schema = (isRecord(source.properties) ? source.properties : {}) as Schema;
    sources.push({ source: text(id), schema, columns: schema });
  }
  if (sources.length === 0) throw unread(entry, "not_a_table", null);
  return { table: titleOf(database), sources };
}

const folded = (name: string): string => name.normalize("NFC").trim().toLowerCase();

function propertyNamed({ schema }: OpenSource, wanted: string): MappedProperty | null {
  const names = Object.keys(schema);
  const alike = names.filter((name) => folded(name) === folded(wanted));
  const name = names.includes(wanted) ? wanted : alike.length === 1 ? alike[0]! : undefined;
  return name === undefined ? null : { name, id: text(schema[name]!.id) };
}

const titleIn = ({ schema }: OpenSource): string => Object.keys(schema).find((name) => schema[name]!.type === "title") ?? "";

export async function fieldsNamed(reader: Reader, entry: DatabaseEntry, names: readonly string[]): Promise<NamedFields> {
  const { table, sources } = await sourcesOf(reader, entry);
  const missingIn = (source: OpenSource): string[] => names.filter((name) => propertyNamed(source, name) === null);
  const whole = sources.filter((source) => missingIn(source).length === 0);
  if (whole.length > 1) throw unread(entry, "several_tables", null);
  const source = whole[0] ?? sources[0]!;
  const title = titleIn(source);
  const found = names.map((name) => propertyNamed(source, name));
  const missing = [...missingIn(source), ...(found.some((field) => field?.name === title) ? [] : [title])];
  if (missing.length > 0) {
    const all = sources.flatMap(({ schema }) => Object.keys(schema));
    throw new BrainError("INPUT_INVALID", tableTexts().not_named(entry.title, missing.join(", "), title, all.join(", ")), { missing, fields: all });
  }
  const fields = found as MappedProperty[];
  const once = fields.filter(({ name }, at) => fields.findIndex((other) => other.name === name) === at);
  const row = once.find(({ name }) => name === title)!;
  const others = once.filter((field) => field !== row);
  return { title: row, fields: others, types: [row, ...others].map(({ name }) => ({ name, type: text(source.schema[name]!.type) })), table };
}

const PLACES: ReadonlyArray<readonly [string, string]> = [["page_id", "pages"], ["block_id", "blocks"], ["data_source_id", "data_sources"], ["database_id", "databases"]];

export async function inSavedCopy(reader: Reader, entry: DatabaseEntry, { databases, tasks }: { databases: readonly string[]; tasks: string | null }): Promise<boolean> {
  const over = new Map<string, { path: string; id: string } | null | "closed">();
  const above = async (path: string, id: string): Promise<{ path: string; id: string } | null | "closed"> => {
    if (!over.has(id)) {
      const answer = await reader.request("GET", `/${path}/${id}`);
      if (!ok(answer) && whyOf(answer) !== "not_shared") throw unread(entry, whyOf(answer), statusOf(answer));
      const parent = ok(answer) && isRecord((answer.body as Json).parent) ? (answer.body as Json).parent as Json : {};
      const place = PLACES.find(([field]) => typeof parent[field] === "string");
      over.set(id, !ok(answer) ? "closed" : place === undefined ? null : { path: place[1], id: plainId(text(parent[place[0]])) });
    }
    return over.get(id)!;
  };
  const climb = async (database: string): Promise<string[]> => {
    const opened: string[] = [];
    let at: { path: string; id: string } | null = { path: "databases", id: plainId(database) };
    while (at !== null && opened.length < MOST_PARENTS) {
      const next: { path: string; id: string } | null | "closed" = await above(at.path, at.id);
      if (next === "closed") break;
      if (at.path === "pages" || at.path === "databases") opened.push(at.id);
      at = next;
    }
    return opened;
  };
  const mine = new Set(await climb(entry.id!));
  if (tasks !== null && mine.has(plainId(tasks))) return true;
  for (const database of databases) {
    const top = (await climb(database)).at(-1);
    if (top !== undefined && mine.has(top)) return true;
  }
  return false;
}

function personName(value: unknown): unknown {
  return isRecord(value) && typeof value.name === "string" ? value.name : NOT_WHOLE;
}

function dated(value: unknown): unknown {
  if (!isRecord(value)) return null;
  return value.end == null ? value.start ?? null : { start: value.start, end: value.end };
}

const plain = (value: unknown): unknown => ["string", "number", "boolean"].includes(typeof value) ? value : value === null ? null : NOT_WHOLE;
const optionName = (value: unknown): unknown => isRecord(value) ? text(value.name) : null;

const counted = (what: "linked" | "values") => (count: number, more: boolean): Json => more ? { [what]: count, or_more: true } : { [what]: count };
const [linked, listed] = [counted("linked"), counted("values")];

function related({ relation, has_more: more }: Json): Given {
  const count = records(relation).length;
  const cut = more === true || (more !== false && count >= LINKS_GIVEN);
  return { value: linked(count, cut), whole: !cut, limited: false };
}

function figure(item: Json): unknown {
  const inner = item.type === "formula" && isRecord(item.formula) ? item.formula : item;
  return inner.type === "number" ? plain(inner.number) : inner.type === "date" ? dated(inner.date) : NOT_WHOLE;
}

function rolledUp({ rollup }: Json): Given {
  const given = isRecord(rollup) ? rollup : {};
  if (given.type === "number") {
    if (given.function === "count" && typeof given.number === "number") {
      const cut = given.number >= LINKS_GIVEN;
      return { value: cut ? linked(given.number, true) : given.number, whole: !cut, limited: false };
    }
    return { value: plain(given.number), whole: true, limited: true };
  }
  if (given.type === "date") return { value: dated(given.date), whole: true, limited: true };
  if (given.type !== "array") return { value: null, whole: false, limited: true };
  const items = records(given.array);
  const cut = items.length >= LINKS_GIVEN;
  const limited = cut || given.function !== "show_original";
  const figures = items.map(figure);
  if (figures.includes(NOT_WHOLE)) return { value: listed(items.length, cut), whole: !cut, limited };
  return { value: figures.filter((each) => each !== null), whole: !cut, limited };
}

function workedOut({ formula }: Json, reachesRows: boolean): Given {
  const given = isRecord(formula) ? formula : {};
  const value = given.type === "date" ? dated(given.date) : ["string", "number", "boolean"].includes(text(given.type)) ? plain(given[text(given.type)]) : NOT_WHOLE;
  return { value: value === NOT_WHOLE ? null : value, whole: value !== NOT_WHOLE, limited: reachesRows };
}

const VALUES: Readonly<Record<string, (value: unknown) => unknown>> = {
  title: (value) => records(value).map((part) => text(part.plain_text)).join("") || null,
  rich_text: (value) => records(value).map((part) => text(part.plain_text)).join("") || null,
  number: plain, checkbox: plain, url: plain, email: plain, phone_number: plain, created_time: plain, last_edited_time: plain,
  select: optionName, status: optionName, date: dated,
  multi_select: (value) => records(value).map(optionName),
  people: (value) => records(value).map(personName),
  created_by: personName, last_edited_by: personName,
  files: (value) => records(value).map(({ name }) => text(name)),
  unique_id: (value) => isRecord(value) ? [value.prefix, value.number].filter((part) => part != null).join("-") : null,
};

function valueOf(property: Json): unknown {
  const type = text(property.type);
  return Object.hasOwn(VALUES, type) && type in property ? VALUES[type]!(property[type]) : NOT_WHOLE;
}

function shown(property: Json | undefined, reachesRows: boolean): Given {
  if (property === undefined) return { value: null, whole: false, limited: false };
  if (property.type === "relation") return related(property);
  if (property.type === "rollup") return rolledUp(property);
  if (property.type === "formula") return workedOut(property, reachesRows);
  const value = valueOf(property);
  const parts = Array.isArray(value) ? value : [value];
  const whole = !parts.includes(NOT_WHOLE) && !cutShort(text(property.type), property[text(property.type)]);
  const kept = parts.filter((part) => part !== NOT_WHOLE);
  return { value: Array.isArray(value) ? kept : kept[0] ?? null, whole, limited: false };
}

const searchable = (value: unknown): string => (Array.isArray(value) ? value.map(searchable).join("\n") : isRecord(value) ? Object.values(value).filter((each) => each !== true).map(searchable).join("\n") : String(value ?? "")).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export async function readTable(reader: Reader, entry: DatabaseEntry, contains: string | undefined): Promise<TableRows> {
  const wanted = readProperties(entry);
  const { sources } = await sourcesOf(reader, entry);
  const nameIn = ({ schema }: OpenSource, { id }: MappedProperty): string | undefined => Object.keys(schema).find((name) => sameProperty(schema[name]!.id, id));
  const whole = sources.filter((source) => wanted.every((field) => nameIn(source, field) !== undefined));
  if (whole.length > 1) throw unread(entry, "several_tables", null);
  if (whole.length === 0) throw unread(entry, "fields_gone", null, wanted.filter((field) => nameIn(sources[0]!, field) === undefined).map(({ name }) => name));
  const source = whole[0]!;
  const rows = new Map<string, Row>();
  const notWhole = new Set<string>();
  const upTo25 = new Set<string>();
  const reachesRows = Object.values(source.schema).some(({ type }) => type === "relation" || type === "rollup");
  try {
    await readRows(reader, source, wanted.map((field) => nameIn(source, field)!), undefined, ({ results }) => {
      for (const page of records(results)) {
        if (page.in_trash === true || page.archived === true || page.is_archived === true) continue;
        const properties = isRecord(page.properties) ? Object.values(page.properties).filter(isRecord) : [];
        rows.set(text(page.id), Object.fromEntries(wanted.map(({ name, id }) => {
          const { value, whole: complete, limited } = shown(properties.find((property) => sameProperty(property.id, id)), reachesRows);
          if (!complete) notWhole.add(name);
          if (limited) upTo25.add(name);
          return [name, value];
        })));
      }
    });
  } catch (error) {
    if (!(error instanceof ReadStopped)) throw error;
    throw unread(entry, error.status !== null && error.status >= 400 && error.status < 500 && error.status !== 429 ? ([403, 404].includes(error.status) ? "not_shared" : "refused") : "no_answer", error.status);
  }
  const all = [...rows.values()];
  const matching = contains === undefined ? all : all.filter((row) => Object.values(row).some((value) => searchable(value).includes(searchable(contains))));
  return { rows: matching.slice(0, ROWS_SHOWN), total: all.length, matching: matching.length, more: matching.length > ROWS_SHOWN, not_whole: wanted.map(({ name }) => name).filter((name) => notWhole.has(name)), up_to_25: wanted.map(({ name }) => name).filter((name) => upTo25.has(name)) };
}

export function brainsOwn(config: Record<string, unknown>, entry: DatabaseEntry): boolean {
  const notion = isRecord(config.notion) ? config.notion : {};
  const own = [...Object.values(isRecord(notion.databases) ? notion.databases : {}), isRecord(notion.tasks) ? notion.tasks.database : undefined];
  return own.some((id) => typeof id === "string" && id !== "" && plainId(id) === plainId(String(entry.id)));
}

export function entryToRead(config: Record<string, unknown>, name: string): DatabaseEntry {
  const entry = databasesOf(config).find((candidate) => candidate.name === name);
  if (entry?.state !== "reference") throw new BrainError("DATABASE_NOT_FOUND", tableTexts().not_connected(entry?.title ?? name), { name, state: entry?.state ?? null });
  return entry;
}
