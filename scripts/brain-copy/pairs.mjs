import { createHash } from "node:crypto";

import { normalName } from "../../src/lib/notion-manifest.ts";
import { nodesOf, pairs } from "../../src/lib/space-compare.ts";
import { plain, Refused, withIds } from "./text.mjs";

const NOT_CONTENTS = new Set(["relation", "people", "formula", "rollup", "created_time", "created_by", "last_edited_time", "last_edited_by", "unique_id", "button", "files", "verification"]);
const isObject = (value) => typeof value === "object" && value !== null;
const decoded = (id) => { try { return decodeURIComponent(id); } catch { return id; } };
const fieldsOf = (source) => Object.entries(source.object.properties ?? {});

function everyObject(value, visit, key = "") {
  if (Array.isArray(value)) for (const each of value) everyObject(each, visit, key);
  else if (isObject(value)) {
    visit(value, key);
    for (const [name, each] of Object.entries(value)) everyObject(each, visit, name);
  }
}

function wordsIn(value) {
  const said = [];
  everyObject(value, (each) => { if (typeof each.plain_text === "string") said.push(each.plain_text); });
  return said.join("");
}

function contentsOf({ object, blocks }) {
  const fields = Object.entries(object.properties).filter(([, { type }]) => !NOT_CONTENTS.has(type)).map(([name, { type, [type]: value }]) => {
    if (type === "title" || type === "rich_text") return [name, wordsIn(value)];
    if (type === "select" || type === "status") return [name, value?.name ?? null];
    if (type === "multi_select") return [name, value.map((option) => option.name).sort()];
    return [name, value];
  }).sort(([a], [b]) => (a < b ? -1 : 1));
  const said = JSON.stringify([fields, object.is_archived === true, blocks.map((block) => [block.type, wordsIn(block[block.type])])]);
  return createHash("sha256").update(withIds(said, () => "0".repeat(32))).digest("hex");
}

export function idsIn(space) {
  const ids = new Set(nodesOf(space).keys());
  for (const { blocks } of space.pages) for (const { id } of blocks) if (id) ids.add(plain(id));
  return ids;
}

export function usersIn(space) {
  const users = new Set();
  everyObject([space.pages, space.databases, space.sources], (each) => { if (each.object === "user" && typeof each.id === "string") users.add(plain(each.id)); });
  return users;
}

function rootsPaired(original, copy, copyRoot) {
  const tops = original.roots.filter(({ kind }) => kind === "page");
  if (tops.length !== 1) throw new Refused(`the saved file starts from ${tops.length} top pages, and this tool copies a space with one`);
  const known = new Map([[copyRoot, tops[0].id]]);
  const [there, here] = [nodesOf(original), [...nodesOf(copy).values()]];
  for (const { id } of original.roots.filter((root) => root !== tops[0])) {
    const wanted = there.get(id);
    const found = here.filter(({ kind, title }) => kind === wanted?.kind && normalName(title) === normalName(wanted.title));
    if (found.length === 1) known.set(found[0].id, id);
  }
  return known;
}

export function pairSpaces(original, copy, copyRoot) {
  const known = rootsPaired(original, copy, copyRoot);
  const [there, here] = [nodesOf(original), nodesOf(copy)];
  const contents = new Map([...original.pages, ...copy.pages].map((page) => [page.id, contentsOf(page)]));
  const titled = (node, withContents) => withContents ? `${normalName(node.title)} ${contents.get(node.id) ?? ""}` : node.title;
  const view = (nodes, idOf, withContents) => new Map([...nodes.values()].map((node) => {
    const id = idOf(node.id);
    return [id, { ...node, id, inside: node.inside === null ? null : idOf(node.inside), title: titled(node, withContents) }];
  }));
  for (let before = -1; before !== known.size;) {
    before = known.size;
    for (const withContents of [false, true]) {
      const found = pairs(view(there, (id) => id, withContents), view(here, (id) => known.get(id) ?? id, withContents));
      for (const [is, was] of found) if (is !== was) known.set(is, was);
    }
  }
  const copyOf = new Map([...known].map(([is, was]) => [was, is]));
  const copies = new Map(copy.pages.map((page) => [page.id, page]));
  for (const page of original.pages) {
    const same = copies.get(copyOf.get(page.id));
    if (same === undefined || same.blocks.length !== page.blocks.length || same.blocks.some(({ type }, at) => type !== page.blocks[at].type)) continue;
    for (const [at, { id }] of page.blocks.entries()) if (!copyOf.has(plain(id))) copyOf.set(plain(id), plain(same.blocks[at].id));
  }
  return copyOf;
}

export function waysBack(original, copy, copyOf) {
  const [there, here] = [idsIn(original), idsIn(copy)];
  const copies = new Map(copy.sources.map((source) => [source.id, source]));
  const found = [];
  for (const source of original.sources) {
    const same = copies.get(copyOf.get(source.id));
    if (same === undefined) continue;
    for (const [name, field] of fieldsOf(source)) {
      const held = same.object.properties?.[name];
      if (held === undefined) found.push(`"${source.title}": the field "${name}" doesn't show in the copy${field.type === "relation" ? ". It may still link to a database outside the copy" : ""}`);
      else if (held.type !== field.type) found.push(`"${source.title}": the field "${name}" has another type in the copy`);
    }
  }
  for (const source of copy.sources) for (const [name, field] of fieldsOf(source)) {
    if (field.type === "relation" && !here.has(plain(field.relation?.data_source_id ?? ""))) found.push(`"${source.title}": the field "${name}" links to a database outside the copy`);
  }
  for (const { title, views_of: shown } of copy.databases) for (const { source } of shown) if (!here.has(source)) found.push(`the view "${title}" shows a database outside the copy`);
  let links = 0;
  for (const page of copy.pages) {
    for (const [name, field] of Object.entries(page.object.properties)) {
      if (field.type === "relation" && field.relation.some(({ id }) => !here.has(plain(id)))) found.push(`"${page.title}": the field "${name}" links to a row outside the copy`);
    }
    everyObject(page.blocks, (block) => {
      if (block.type !== "synced_block" || !isObject(block.synced_block?.synced_from)) return;
      if (!here.has(plain(block.synced_block.synced_from.block_id ?? ""))) found.push(`"${page.title}" has a synced block whose original is outside the copy: an edit in one changes the other`);
    });
    withIds(JSON.stringify([page.object.properties, page.blocks]), (id) => { if (there.has(id)) links += 1; return id; });
  }
  return { found: [...new Set(found)], links };
}

export function fieldPairs(original, copy, copyOf) {
  return (database, id) => {
    const source = original.sources.find((each) => each.inside === plain(database) && fieldsOf(each).some(([, field]) => decoded(field.id) === decoded(id)));
    const name = source && fieldsOf(source).find(([, field]) => decoded(field.id) === decoded(id))[0];
    return source && copy.sources.find((each) => each.id === copyOf.get(source.id))?.object.properties?.[name]?.id;
  };
}
