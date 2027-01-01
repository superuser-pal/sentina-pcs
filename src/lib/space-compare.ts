import { isDeepStrictEqual } from "node:util";

import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { NOTION_ID, plainId } from "./notion-file.ts";
import { normalName } from "./notion-manifest.ts";
import { PARTS_OF_THEIR_OWN, SPACE_FILE_FORMAT, storedFile, type SavedPage, type SavedSpace, type SpaceContents, type Unread } from "./space-read.ts";
import { spaceFileTexts } from "../text/space-file.ts";

type Json = Record<string, unknown>;
type Kind = "page" | "row" | "template" | "database" | "data_source";
interface Node { id: string; kind: Kind; inside: string | null; title: string }

export interface Named { kind: Kind; id: string; title: string }
export interface FieldChange { name: string; change: "missing" | "added" | "type" | "changed" }
export interface Change extends Named { now: string; fields: FieldChange[]; parts: Array<"title" | "description" | "text" | "icon" | "cover" | "place" | "archived" | "default_template"> }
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
const HEX_ID = /[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}/gi;
const NOTION_ADDRESS = /https:\/\/(?:www\.|app\.)?notion\.(?:so|com)\/[^\s"'<>()\\]*/g;
const RUNS = new Set(["rich_text", "caption"]);
const PARTS: ReadonlyArray<"icon" | "cover"> = ["icon", "cover"];

const text = (value: unknown): string => typeof value === "string" ? value : "";
const records = (value: unknown): Json[] => Array.isArray(value) ? value.filter(isRecord) : [];
const named = ({ kind, id, title }: Node): Named => ({ kind, id, title });

type Shape = Readonly<Record<string, (value: unknown) => boolean>>;
const isText = (value: unknown): value is string => typeof value === "string";
const isId = (value: unknown): boolean => isText(value) && NOTION_ID.test(value);
const isPlace = (value: unknown): boolean => value === null || isId(value);
const oneOf = (...allowed: string[]) => (value: unknown): boolean => isText(value) && allowed.includes(value);
const everyOne = (value: unknown, shape: Shape): boolean => Array.isArray(value) && value.every((entry) => isRecord(entry) && Object.entries(shape).every(([key, holds]) => holds(entry[key])));
const isStatus = (value: unknown): boolean => value === null || typeof value === "number";
const ENTRIES: Readonly<Record<string, Shape>> = {
  roots: { id: isId, kind: oneOf("page", "database"), above: isText },
  databases: { id: isId, inside: isPlace, title: isText, object: isRecord, sources: (value) => Array.isArray(value) && value.every(isId), views_of: (value) => everyOne(value, { source: isId, title: isText, database: isId }) },
  sources: { id: isId, inside: isPlace, title: isText, object: isRecord, default_template: isPlace },
  pages: { id: isId, inside: isPlace, kind: oneOf("page", "row", "template"), title: isText, object: (value) => isRecord(value) && isRecord(value.properties), text: (value) => value === null || isText(value), blocks: (value) => everyOne(value, {}) },
  unread: { what: (value) => isText(value) && Object.hasOwn(spaceFileTexts().what, value), why: (value) => isText(value) && Object.hasOwn(spaceFileTexts().why, value), id: isText, title: isText, inside: (value) => value === null || isText(value), field: (value) => value === undefined || isText(value), status: isStatus },
  not_given: { page: isId, title: isText, type: isText },
  text_gaps: { page: isId, title: isText, why: isText, status: isStatus },
  files: { page: isId, title: isText, name: isText },
};

export function savedSpace(value: unknown): SavedSpace {
  const whole = isRecord(value) && value.format === SPACE_FILE_FORMAT && (value.scope === "space" || value.scope === "page") && isText(value.started)
    && Object.entries(ENTRIES).every(([list, shape]) => everyOne(value[list], shape))
    && (value.roots as unknown[]).length > 0 && value.complete === ((value.unread as unknown[]).length === 0);
  if (!whole) throw new BrainError("INPUT_INVALID", spaceFileTexts().not_a_space_file);
  return value as unknown as SavedSpace;
}

export function nodesOf(space: SpaceContents): Map<string, Node> {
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

  same(id: string): string {
    return this.idOf(id);
  }

  address(value: string): string {
    return value.replace(NOTION_ADDRESS, (address) => {
      const page = address.split(/[?#]/)[0]!;
      const id = page.match(HEX_ID)?.at(-1);
      return id === undefined ? address : `notion:${this.idOf(id)}${address.slice(page.length)}`;
    });
  }

  text(markdown: string): string {
    return this.address(markdown.replace(/<unknown [^>]*>/g, (tag) => tag.replace(/ url="[^"]*"/, ""))).trimEnd();
  }

  any(value: unknown): unknown {
    if (typeof value === "string") return this.address(value);
    if (Array.isArray(value)) return value.map((entry) => this.any(entry));
    if (!isRecord(value)) return value;
    if (storedFile(value) !== null) return this.file(value);
    if (value.type === "custom_emoji" && isRecord(value.custom_emoji)) return { emoji: value.custom_emoji.name };
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, RUNS.has(key) ? this.runs(entry) : key === "cells" && Array.isArray(entry) ? entry.map((cell) => this.runs(cell)) : typeof entry === "string" && NOTION_ID.test(plainId(entry)) ? this.idOf(entry) : this.any(entry)]));
  }

  private file(value: unknown): unknown {
    const stored = storedFile(value);
    if (stored === null || !isRecord(value)) return this.any(value ?? null);
    const { file: _file, type: _type, name, ...rest } = value;
    return { name: text(name) || (stored.url.split("/").at(-1) ?? ""), rest: this.any(rest) };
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
    const groups = records(config.groups).map((group) => ({ name: group.name, color: group.color, options: Array.isArray(group.option_ids) ? group.option_ids.map((id) => nameOf.get(id)) : [] }));
    const { options: _options, groups: _groups, synced_property_id: _synced, relation_property_id: _relation, rollup_property_id: _rollup, database_id: _database, dual_property: dual, ...rest } = config;
    return { description, options: options.map(({ name, color, description: about }) => ({ name, color, about: text(about) })), groups, dual: isRecord(dual) ? text(dual.synced_property_name) : null, rest: this.any(rest) };
  }

  description(object: Json): unknown {
    return this.runs(object.description);
  }

  decoration(object: Json, part: "icon" | "cover"): unknown {
    return this.file(object[part]);
  }

  blocks(page: SavedPage): unknown {
    const depths = new Map<string, number>();
    return page.blocks.filter((block) => !PARTS_OF_THEIR_OWN.has(text(block.type))).map((block) => {
      const type = text(block.type);
      const depth = 1 + (depths.get(isRecord(block.parent) ? plainId(text(block.parent.block_id)) : "") ?? 0);
      depths.set(plainId(text(block.id)), depth);
      return { depth, type, inner: this.file(block[type]) };
    });
  }
}

const own = (object: Json, name: string): unknown => Object.hasOwn(object, name) ? object[name] : undefined;
const properties = (object: Json): Json => isRecord(object.properties) ? object.properties : {};

function fieldChanges(before: Json, now: Json, value: (property: Json, side: "before" | "now") => unknown, both?: ReadonlySet<string>): FieldChange[] {
  const names = [...new Set([...Object.keys(before), ...Object.keys(now)])].filter((name) => both === undefined || both.has(name));
  return names.flatMap((name): FieldChange[] => {
    const [was, is] = [own(before, name), own(now, name)];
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

  const templateOf = (id: string | null, side: Reading): string | null => id === null ? null : side.same(id);
  const sharedColumns = new Map<string, ReadonlySet<string>>();
  const report = (node: Node, current: string, fields: FieldChange[], parts: Change["parts"]): void => {
    const next = after.get(current)!;
    const place = next.inside === null ? null : paired.get(next.inside) ?? next.inside;
    if (place !== node.inside) parts.push("place");
    if ((node.kind === "database" || node.kind === "data_source") && node.title !== next.title) parts.push("title");
    result.compared += 1;
    if (fields.length + parts.length > 0) result.changed.push({ ...named(node), now: current, fields, parts });
  };
  const outside = (held: Json, holds: Json): Change["parts"] => [
    ...PARTS.filter((part) => !isDeepStrictEqual(was.decoration(held, part), is.decoration(holds, part))),
    ...(isDeepStrictEqual(was.description(held), is.description(holds)) ? [] : ["description" as const]),
  ];
  const nowDatabases = new Map(now.databases.map((database) => [database.id, database]));
  for (const database of file.databases) {
    const current = nowOf.get(database.id);
    if (current === undefined) continue;
    const next = nowDatabases.get(current)!;
    report(before.get(database.id)!, current, [], outside(database.object, next.object));
  }
  const nowSources = new Map(now.sources.map((source) => [source.id, source]));
  for (const source of file.sources) {
    const current = nowOf.get(source.id);
    if (current === undefined) continue;
    const nextSource = nowSources.get(current)!;
    const [columns, next] = [properties(source.object), properties(nextSource.object)];
    sharedColumns.set(source.id, new Set(Object.keys(columns).filter((name) => Object.hasOwn(next, name))));
    report(before.get(source.id)!, current, fieldChanges(columns, next, (property, side) => (side === "before" ? was : is).column(property)), [...outside(source.object, nextSource.object), ...(templateOf(source.default_template, was) === templateOf(nextSource.default_template, is) ? [] : ["default_template" as const])]);
  }
  const shortTexts = { file: new Set(file.text_gaps.map(({ page }) => page)), now: new Set(now.text_gaps.map(({ page }) => page)) };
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
    const written = !shortTexts.file.has(page.id) && !shortTexts.now.has(next.id);
    if ((written && was.text(page.text ?? "") !== is.text(next.text ?? "")) || !isDeepStrictEqual(was.blocks(page), is.blocks(next))) parts.push("text");
    report(before.get(page.id)!, current, fields, parts);
  }
  result.same = file.complete && now.complete && [result.missing, result.added, result.changed, result.not_compared].every((list) => list.length === 0);
  return result;
}
