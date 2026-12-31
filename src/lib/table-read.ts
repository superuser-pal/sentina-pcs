import { BrainError } from "./errors.ts";
import { databasesOf, readProperties, type DatabaseEntry, type MappedProperty } from "./databases.ts";
import { isRecord } from "./input.ts";
import { ok, ReadStopped, readRows, statusOf, type NotionAnswer, type OpenSource, type Reader, type Schema } from "./notion-read.ts";
import { plainId } from "./notion-file.ts";
import { cutShort } from "./space-read.ts";
import { tableTexts } from "../text/table.ts";

export const ROWS_SHOWN = 200;

export type Unread = "not_shared" | "refused" | "no_answer" | "not_a_table" | "several_tables" | "fields_gone";
type Json = Record<string, unknown>;
export type Row = Record<string, unknown>;
export interface TableRows { rows: Row[]; total: number; matching: number; more: boolean; not_whole: string[] }
export interface NamedFields { title: MappedProperty; fields: MappedProperty[] }

const NOT_WHOLE = Symbol("not whole");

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

async function sourcesOf(reader: Reader, entry: DatabaseEntry): Promise<OpenSource[]> {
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
  return sources;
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
  const sources = await sourcesOf(reader, entry);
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
  return { title: fields.find(({ name }) => name === title)!, fields: fields.filter(({ name }, at) => name !== title && fields.findIndex((other) => other.name === name) === at) };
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

function rolledUp(value: unknown): unknown {
  if (!isRecord(value)) return NOT_WHOLE;
  if (value.type === "array") return records(value.array).flatMap((each) => valueOf(each));
  if (value.type === "date") return dated(value.date);
  return plain(value[text(value.type)]);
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
  relation: (value) => ({ linked: records(value).length }),
  unique_id: (value) => isRecord(value) ? [value.prefix, value.number].filter((part) => part != null).join("-") : null,
  formula: rolledUp, rollup: rolledUp,
};

function valueOf(property: Json): unknown {
  const type = text(property.type);
  return Object.hasOwn(VALUES, type) && type in property ? VALUES[type]!(property[type]) : NOT_WHOLE;
}

function shown(property: Json | undefined): { value: unknown; whole: boolean } {
  if (property === undefined) return { value: null, whole: false };
  const value = valueOf(property);
  const parts = Array.isArray(value) ? value : [value];
  const whole = !parts.includes(NOT_WHOLE) && property.type !== "relation" && !cutShort(text(property.type), property[text(property.type)]);
  const kept = parts.filter((part) => part !== NOT_WHOLE);
  return { value: Array.isArray(value) ? kept : kept[0] ?? null, whole };
}

const searchable = (value: unknown): string => (Array.isArray(value) ? value.map(searchable).join("\n") : isRecord(value) ? Object.values(value).map(searchable).join("\n") : String(value ?? "")).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export async function readTable(reader: Reader, entry: DatabaseEntry, contains: string | undefined): Promise<TableRows> {
  const wanted = readProperties(entry);
  const sources = await sourcesOf(reader, entry);
  const nameIn = ({ schema }: OpenSource, { id }: MappedProperty): string | undefined => Object.keys(schema).find((name) => sameProperty(schema[name]!.id, id));
  const whole = sources.filter((source) => wanted.every((field) => nameIn(source, field) !== undefined));
  if (whole.length > 1) throw unread(entry, "several_tables", null);
  if (whole.length === 0) throw unread(entry, "fields_gone", null, wanted.filter((field) => nameIn(sources[0]!, field) === undefined).map(({ name }) => name));
  const source = whole[0]!;
  const rows = new Map<string, Row>();
  const notWhole = new Set<string>();
  try {
    await readRows(reader, source, wanted.map((field) => nameIn(source, field)!), undefined, ({ results }) => {
      for (const page of records(results)) {
        if (page.in_trash === true || page.archived === true || page.is_archived === true) continue;
        const properties = isRecord(page.properties) ? Object.values(page.properties).filter(isRecord) : [];
        rows.set(text(page.id), Object.fromEntries(wanted.map(({ name, id }) => {
          const { value, whole: complete } = shown(properties.find((property) => sameProperty(property.id, id)));
          if (!complete) notWhole.add(name);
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
  return { rows: matching.slice(0, ROWS_SHOWN), total: all.length, matching: matching.length, more: matching.length > ROWS_SHOWN, not_whole: wanted.map(({ name }) => name).filter((name) => notWhole.has(name)) };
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
