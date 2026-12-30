import { isDeepStrictEqual } from "node:util";

import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { plainId } from "./notion-file.ts";
import { normalName } from "./notion-manifest.ts";
import { SPACE_FILE_FORMAT, type SavedPage, type SavedSpace, type SpaceContents, type Unread } from "./space-read.ts";
import { spaceFileTexts } from "../text/space-file.ts";

type Json = Record<string, unknown>;
type Kind = "page" | "row" | "template" | "database" | "data_source";
interface Node { id: string; kind: Kind; inside: string | null; title: string }

export interface Named { kind: Kind; id: string; title: string }
export interface FieldChange { name: string; change: "missing" | "added" | "type" | "changed" }
export interface Change extends Named { now: string; fields: FieldChange[]; parts: Array<"title" | "text" | "icon" | "cover" | "place" | "archived"> }
export interface NotCompared extends Named { why: "unread_in_file" | "unread_now" }
export interface Comparison {
  same: boolean;
  complete: { file: boolean; now: boolean };
  compared: number;
  missing: Named[];
  added: Named[];
  changed: Change[];
  not_compared: NotCompared[];
  unread: { file: Unread[]; now: Unread[] };
}

const WORKED_OUT = new Set(["formula", "rollup", "created_time", "created_by", "last_edited_time", "last_edited_by", "unique_id", "button"]);
const SET_BY_NOTION = new Set(["id", "created_time", "last_edited_time", "created_by", "last_edited_by", "parent", "request_id", "has_children", "expiry_time"]);
const HEX_ID = /[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}/gi;
const NOTION_ADDRESS = /https:\/\/(?:www\.|app\.)?notion\.(?:so|com)\/[^\s"'<>()\\]*/g;
const PARTS: ReadonlyArray<"icon" | "cover"> = ["icon", "cover"];

const text = (value: unknown): string => typeof value === "string" ? value : "";
const records = (value: unknown): Json[] => Array.isArray(value) ? value.filter(isRecord) : [];
const named = ({ kind, id, title }: Node): Named => ({ kind, id, title });

export function savedSpace(value: unknown): SavedSpace {
  const lists = ["roots", "databases", "sources", "pages", "unread", "not_given", "files"];
  if (!isRecord(value) || value.format !== SPACE_FILE_FORMAT || typeof value.complete !== "boolean" || lists.some((list) => !Array.isArray(value[list]) || (value[list] as unknown[]).some((entry) => !isRecord(entry)))) {
    throw new BrainError("INPUT_INVALID", spaceFileTexts().not_a_space_file);
  }
  return value as unknown as SavedSpace;
}

function nodesOf(space: SpaceContents): Map<string, Node> {
  return new Map<string, Node>([
    ...space.databases.map(({ id, inside, title }) => [id, { id, inside, title, kind: "database" }] as const),
    ...space.sources.map(({ id, inside, title }) => [id, { id, inside, title, kind: "data_source" }] as const),
    ...space.pages.map(({ id, inside, title, kind }) => [id, { id, inside, title, kind }] as const),
  ]);
}

function onlyOnes(nodes: Iterable<Node>, place: (node: Node) => string | null | undefined): Map<string, Node> {
  const met = new Map<string, Node[]>();
  for (const node of nodes) {
    const inside = place(node);
    if (inside === undefined) continue;
    const key = JSON.stringify([inside, node.kind, normalName(node.title)]);
    met.set(key, [...met.get(key) ?? [], node]);
  }
  return new Map([...met].flatMap(([key, found]) => found.length === 1 ? [[key, found[0]!]] : []));
}

export function pairs(before: ReadonlyMap<string, Node>, now: ReadonlyMap<string, Node>): Map<string, string> {
  const nowToBefore = new Map([...now.keys()].filter((id) => before.has(id)).map((id) => [id, id]));
  for (let found = true; found;) {
    found = false;
    const taken = new Set(nowToBefore.values());
    const lost = onlyOnes([...before.values()].filter(({ id }) => !taken.has(id)), ({ inside }) => inside);
    const fresh = onlyOnes([...now.values()].filter(({ id }) => !nowToBefore.has(id)), ({ inside }) => inside === null ? null : nowToBefore.get(inside));
    for (const [key, node] of fresh) {
      const match = lost.get(key);
      if (match === undefined) continue;
      nowToBefore.set(node.id, match.id);
      found = true;
    }
  }
  return nowToBefore;
}

class Reading {
  private readonly idOf: (id: string) => string;

  constructor(paired?: ReadonlyMap<string, string>) {
    this.idOf = (id) => paired?.get(plainId(id)) ?? plainId(id);
  }

  address(value: string): string {
    return value.replace(NOTION_ADDRESS, (address) => {
      const id = address.split(/[?#]/)[0]!.match(HEX_ID)?.at(-1);
      return id === undefined ? address : `notion:${this.idOf(id)}`;
    });
  }

  text(markdown: string): string {
    return this.address(markdown.replace(/<unknown [^>]*>/g, (tag) => tag.replace(/ url="[^"]*"/, ""))).trimEnd();
  }

  any(value: unknown): unknown {
    if (typeof value === "string") return this.address(value);
    if (Array.isArray(value)) return value.map((entry) => this.any(entry));
    if (!isRecord(value)) return value;
    return Object.fromEntries(Object.entries(value).filter(([key]) => !SET_BY_NOTION.has(key)).map(([key, entry]) => [key, /_id$/.test(key) && typeof entry === "string" ? this.idOf(entry) : this.any(entry)]));
  }

  private file(value: unknown): unknown {
    if (!isRecord(value)) return value ?? null;
    if (value.type === "file" || isRecord(value.file)) return { name: text(value.name) };
    return this.any(value);
  }

  private runs(value: unknown): unknown[] {
    const runs: Array<{ said: string; as: unknown }> = [];
    for (const part of records(value)) {
      const kind = text(part.type);
      const inner = kind === "mention" && isRecord(part.mention) ? part.mention : null;
      const target = inner === null ? null : inner[text(inner.type)];
      const annotations = Object.fromEntries(Object.entries(isRecord(part.annotations) ? part.annotations : {}).filter(([, on]) => on !== false && on !== "default"));
      const as = { kind, annotations, href: typeof part.href === "string" ? this.address(part.href) : null, to: isRecord(target) && typeof target.id === "string" ? this.idOf(target.id) : null };
      const said = part.plain_text === undefined && isRecord(part.text) ? text(part.text.content) : text(part.plain_text);
      const last = runs.at(-1);
      if (kind === "text" && last !== undefined && isDeepStrictEqual(last.as, as)) last.said += said;
      else runs.push({ said, as });
    }
    return runs;
  }

  value(property: Json): unknown {
    const type = text(property.type);
    const value = property[type];
    if (type === "title" || type === "rich_text") return this.runs(value);
    if (type === "relation" || type === "people") return records(value).map((entry) => this.idOf(text(entry.id))).sort();
    if (type === "select" || type === "status") return isRecord(value) ? value.name : null;
    if (type === "multi_select") return records(value).map((option) => text(option.name)).sort();
    if (type === "files") return records(value).map((file) => this.file(file));
    return this.any(value ?? null);
  }

  column(property: Json): unknown {
    const config = property[text(property.type)];
    const description = text(property.description);
    if (!isRecord(config)) return { description };
    const options = records(config.options);
    const nameOf = new Map(options.map((option) => [option.id, option.name]));
    const groups = records(config.groups).map((group) => ({ name: group.name, options: Array.isArray(group.option_ids) ? group.option_ids.map((id) => nameOf.get(id)) : [] }));
    const { options: _options, groups: _groups, synced_property_id: _synced, relation_property_id: _relation, rollup_property_id: _rollup, database_id: _database, dual_property: dual, ...rest } = config;
    return { description, options: options.map(({ name, color }) => ({ name, color })), groups, dual: isRecord(dual) ? text(dual.synced_property_name) : null, rest: this.any(rest) };
  }

  decoration(object: Json, part: "icon" | "cover"): unknown {
    return this.file(object[part]);
  }

  apart(page: SavedPage): unknown {
    return page.apart.map((block) => this.any(block));
  }
}

const properties = (object: Json): Json => isRecord(object.properties) ? object.properties : {};

function fieldChanges(before: Json, now: Json, value: (property: Json, side: "before" | "now") => unknown, both?: ReadonlySet<string>): FieldChange[] {
  const names = [...new Set([...Object.keys(before), ...Object.keys(now)])].filter((name) => both === undefined || both.has(name));
  return names.flatMap((name): FieldChange[] => {
    const [was, is] = [before[name], now[name]];
    if (!isRecord(is)) return [{ name, change: "missing" }];
    if (!isRecord(was)) return [{ name, change: "added" }];
    if (was.type !== is.type) return [{ name, change: "type" }];
    if (both !== undefined && WORKED_OUT.has(text(was.type))) return [];
    return isDeepStrictEqual(value(was, "before"), value(is, "now")) ? [] : [{ name, change: "changed" }];
  });
}

export function compareSpaces(file: SpaceContents, now: SpaceContents): Comparison {
  const [before, after] = [nodesOf(file), nodesOf(now)];
  const paired = pairs(before, after);
  const nowOf = new Map([...paired].map(([is, was]) => [was, is]));
  const was = new Reading();
  const is = new Reading(paired);
  const notRead = (list: readonly Unread[]) => new Set(list.map(({ what, id, inside }) => what === "blocks" ? inside ?? id : id));
  const unread = { file: notRead(file.unread), now: notRead(now.unread) };
  const under = (nodes: ReadonlyMap<string, Node>, ids: ReadonlySet<string>, start: Node): boolean => {
    const walked = new Set<string>();
    for (let node: Node | undefined = start; node !== undefined && !walked.has(node.id); node = node.inside === null ? undefined : nodes.get(node.inside)) {
      if (ids.has(node.id) || (node.inside !== null && ids.has(node.inside))) return true;
      walked.add(node.id);
    }
    return false;
  };
  const result: Comparison = { same: false, complete: { file: file.complete, now: now.complete }, compared: 0, missing: [], added: [], changed: [], not_compared: [], unread: { file: file.unread, now: now.unread } };
  for (const node of before.values()) {
    if (nowOf.has(node.id)) continue;
    if (under(before, unread.now, node)) result.not_compared.push({ ...named(node), why: "unread_now" });
    else result.missing.push(named(node));
  }
  for (const node of after.values()) {
    if (paired.has(node.id)) continue;
    const mapped = { ...node, inside: node.inside === null ? null : paired.get(node.inside) ?? node.inside };
    if (under(before, unread.file, mapped) || under(after, unread.file, node)) result.not_compared.push({ ...named(node), why: "unread_in_file" });
    else result.added.push(named(node));
  }

  const sharedColumns = new Map<string, ReadonlySet<string>>();
  const report = (node: Node, current: string, fields: FieldChange[], parts: Change["parts"]): void => {
    const next = after.get(current)!;
    const place = next.inside === null ? null : paired.get(next.inside) ?? next.inside;
    if (place !== node.inside) parts.push("place");
    if ((node.kind === "database" || node.kind === "data_source") && node.title !== next.title) parts.push("title");
    result.compared += 1;
    if (fields.length + parts.length > 0) result.changed.push({ ...named(node), now: current, fields, parts });
  };
  const nowDatabases = new Map(now.databases.map((database) => [database.id, database]));
  for (const database of file.databases) {
    const current = nowOf.get(database.id);
    if (current === undefined) continue;
    const next = nowDatabases.get(current)!;
    report(before.get(database.id)!, current, [], PARTS.filter((part) => !isDeepStrictEqual(was.decoration(database.object, part), is.decoration(next.object, part))));
  }
  const nowSources = new Map(now.sources.map((source) => [source.id, source]));
  for (const source of file.sources) {
    const current = nowOf.get(source.id);
    if (current === undefined) continue;
    const [columns, next] = [properties(source.object), properties(nowSources.get(current)!.object)];
    sharedColumns.set(source.id, new Set(Object.keys(columns).filter((name) => name in next)));
    report(before.get(source.id)!, current, fieldChanges(columns, next, (property, side) => (side === "before" ? was : is).column(property)), []);
  }
  const nowPages = new Map(now.pages.map((page) => [page.id, page]));
  for (const page of file.pages) {
    const current = nowOf.get(page.id);
    if (current === undefined) continue;
    const next = nowPages.get(current)!;
    const [held, holds] = [properties(page.object), properties(next.object)];
    const columns = (page.inside === null ? undefined : sharedColumns.get(page.inside)) ?? new Set([...Object.keys(held), ...Object.keys(holds)]);
    const fields = fieldChanges(held, holds, (property, side) => (side === "before" ? was : is).value(property), columns);
    const parts: Change["parts"] = PARTS.filter((part) => !isDeepStrictEqual(was.decoration(page.object, part), is.decoration(next.object, part)));
    if ((page.object.is_archived === true) !== (next.object.is_archived === true)) parts.push("archived");
    if ((page.text === null) !== (next.text === null)) result.not_compared.push({ ...named(before.get(page.id)!), why: page.text === null ? "unread_in_file" : "unread_now" });
    else if (was.text(page.text ?? "") !== is.text(next.text ?? "") || !isDeepStrictEqual(was.apart(page), is.apart(next))) parts.push("text");
    report(before.get(page.id)!, current, fields, parts);
  }
  result.same = file.complete && now.complete && [result.missing, result.added, result.changed, result.not_compared].every((list) => list.length === 0);
  return result;
}
