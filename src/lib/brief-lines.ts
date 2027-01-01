import { createHash } from "node:crypto";

import { inLanguage, LANGUAGES } from "../text/language.ts";
import { pageTexts } from "../text/weekly.ts";
import { isRecord } from "./input.ts";

export type RichText = Record<string, unknown>;
interface Says { key: string; links: string[] }
export interface Line { type: string; key: string; rich: RichText[]; links: string[]; more: Record<string, unknown>; children: Line[]; yours?: "there" | "gone"; name?: string }
export interface Block { id: string; type: string; hasText: boolean; key: string; parts: Says[]; links: string[]; raw: Record<string, unknown>; children: Block[] }

export type Edit =
  | { do: "append"; block: string; after: string | null; first?: true; children: Array<Record<string, unknown>> }
  | { do: "update"; block: string; type: string; rich_text: RichText[]; holds_blocks: boolean }
  | { do: "delete"; block: string };

export interface Given { print: string; name?: string; instead?: string; children: Given[] }
export interface Handed { into: Record<string, Given>; deleted: string[]; order: Record<string, Array<string | Given>> }
export interface SectionRecord { mine: Array<[string, string]>; others: string[]; handed: Handed }
export type Names = Readonly<Record<string, string>>;
export type Sent = ReadonlyMap<string, ReadonlySet<string>>;
export type Inside = ReadonlyMap<string, readonly Line[]>;

export interface Known {
  record: SectionRecord | null;
  names: Names;
  turn: number;
  lines: string;
  once: ReadonlySet<string>;
  sent: Sent;
  yours: ReadonlySet<string>;
  out: ReadonlySet<string>;
  taken: ReadonlySet<string>;
  restoring: boolean;
  asks: boolean;
  form: ReadonlySet<string>;
  inside: Inside;
}

export interface SectionPlan {
  edits: Edit[];
  more: boolean;
  yours: string[];
  yourWords: string[];
  outWords: string[];
  removed: string[];
  instead: string[];
  lines: string;
  mine: Array<[string, string]>;
  others: string[];
  names: Names;
  record: SectionRecord;
}

const TEXT_LIMIT = 2000;
const AT_ONCE = 100;
const KNOWN_WEIGHS = 10_000;
const PAGE_ID = /([0-9a-f]{32})(?:[?#].*)?$/i;
const LIST_ITEM = /^(\s*)(?:[-*+]\s+(\[[ xX]\]\s+)?|(\d+)[.)]\s+)(.*)$/;
const ITEM = /^([ACU]\d+) · /;
const INLINE = /\\([!-/:-@[-`{-~])|\[((?:\\.|[^\]\\])+)\]\(([^)\s]+)\)|\*\*(.+?)\*\*|`([^`]+)`|(?<![\p{L}\p{N}*])\*(?![\s*])([^*]+?)(?<!\s)\*(?![\p{L}\p{N}*])/gu;

const wordsKept = (text: string): string => text.replaceAll("\u200b", "");
export const keyOf = (text: string): string => wordsKept(text).normalize("NFC").replace(/\s+/g, " ").trim();
const labelOf = (key: string): string | null => /^([^:]{1,60}):\s/.exec(key)?.[1]!.toLocaleLowerCase("en") ?? null;
export const printOf = (key: string): string => createHash("sha256").update(key).digest("hex").slice(0, 12);

export function linkOf(url: string): string {
  const page = /^(?:https:\/\/(?:www\.|app\.)?notion\.(?:so|com)\/|\/)/i.test(url) ? PAGE_ID.exec(url.replaceAll("-", ""))?.[1] : undefined;
  return page === undefined ? (URL.parse(url)?.href ?? url).replace(/\/$/, "") : page.toLowerCase();
}

function run(content: string, link: string | undefined, marks: Record<string, boolean>): RichText[] {
  const out: RichText[] = [];
  let rest = content;
  while (rest !== "") {
    let end = rest.length;
    if (end > TEXT_LIMIT) {
      const space = rest.lastIndexOf(" ", TEXT_LIMIT - 1);
      end = space > 0 ? space + 1 : /[\uD800-\uDBFF]/.test(rest[TEXT_LIMIT - 1]!) ? TEXT_LIMIT - 1 : TEXT_LIMIT;
    }
    out.push({ type: "text", text: { content: rest.slice(0, end), ...(link === undefined ? {} : { link: { url: link } }) }, ...(Object.keys(marks).length === 0 ? {} : { annotations: marks }) });
    rest = rest.slice(end);
  }
  return out;
}

function inline(text: string, link?: string, marks: Record<string, boolean> = {}): RichText[] {
  const out: RichText[] = [];
  let plain = "";
  const flush = () => { out.push(...run(plain, link, marks)); plain = ""; };
  let at = 0;
  for (const match of text.matchAll(INLINE)) {
    plain += text.slice(at, match.index);
    at = match.index + match[0].length;
    const [, escaped, title, url, bold, code, italic] = match;
    if (escaped !== undefined) { plain += escaped; continue; }
    flush();
    if (title !== undefined) out.push(...inline(title, /^https?:\/\//.test(url!) ? url : link, marks));
    else if (bold !== undefined) out.push(...inline(bold, link, { ...marks, bold: true }));
    else if (code !== undefined) out.push(...run(code, link, { ...marks, code: true }));
    else out.push(...inline(italic!, link, { ...marks, italic: true }));
  }
  plain += text.slice(at);
  flush();
  return out;
}

function line(type: string, text: string, more: Record<string, unknown> = {}): Line {
  const rich = inline(text);
  const written = rich.map((part) => part.text as { content: string; link?: { url: string } });
  return { type, rich, more, key: keyOf(written.map((part) => part.content).join("")), links: written.flatMap((part) => part.link === undefined ? [] : [linkOf(part.link.url)]), children: [] };
}

export function linesOf(markdown: string): Line[] {
  const top: Line[] = [];
  let open: Array<{ indent: number; line: Line }> = [];
  for (const row of markdown.split("\n")) {
    if (row.trim() === "") continue;
    const item = LIST_ITEM.exec(row);
    if (item !== null) {
      const indent = item[1]!.replaceAll("\t", "  ").length;
      const made = item[2] !== undefined ? line("to_do", item[4]!, { checked: /x/i.test(item[2]) }) : line(item[3] !== undefined ? "numbered_list_item" : "bulleted_list_item", item[4]!);
      open = open.filter((entry) => entry.indent < indent);
      (open.at(-1)?.line.children ?? top).push(made);
      open.push({ indent, line: made });
      continue;
    }
    open = [];
    const heading = /^(#{1,6})\s+(.*)$/.exec(row.trim());
    if (heading !== null) top.push(line(`heading_${Math.min(heading[1]!.length, 3)}`, heading[2]!));
    else if (/^>\s?/.test(row)) top.push(line("quote", row.replace(/^>\s?/, "")));
    else top.push(line("paragraph", row.trim()));
  }
  return top.filter((entry) => entry.key !== "" || entry.children.length > 0);
}

export const flatLines = (lines: readonly Line[]): Line[] => lines.flatMap((entry) => [entry, ...flatLines(entry.children)]);
export const flatBlocks = (blocks: readonly Block[]): Block[] => blocks.flatMap((entry) => [entry, ...flatBlocks(entry.children)]);

export function richOf(raw: Record<string, unknown>): RichText[] | null {
  const own = raw[String(raw.type)];
  return isRecord(own) && Array.isArray(own.rich_text) ? own.rich_text.filter(isRecord) : null;
}

export function textOf(raw: Record<string, unknown>): string {
  return (richOf(raw) ?? []).map(wordsIn).join("");
}

function linkIn(part: RichText): string[] {
  if (isRecord(part.mention) && isRecord(part.mention.page) && typeof part.mention.page.id === "string") return [part.mention.page.id.replaceAll("-", "").toLowerCase()];
  const url = isRecord(part.text) && isRecord(part.text.link) ? part.text.link.url : part.href;
  return typeof url === "string" ? [linkOf(url)] : [];
}

const wordsIn = (part: RichText): string => typeof part.plain_text === "string" ? part.plain_text : isRecord(part.text) && typeof part.text.content === "string" ? part.text.content : "";
export const ownAddress = (words: string, link: string): boolean => ["", "https://", "http://", "mailto:"].some((start) => linkOf(`${start}${words.trim()}`) === link);
const linksSaid = (rich: readonly RichText[]): string[] => [...new Set(rich.flatMap((part) => isRecord(part.mention) ? linkIn(part) : linkIn(part).filter((link) => !ownAddress(wordsIn(part), link))))];
const LINKS_AFTER = ".";
const printSaid = ({ key, links }: Says): string => links.length === 0 ? printOf(key) : `${printOf(key)}${LINKS_AFTER}${printOf(links.join("\n"))}`;
const wordsOnly = (print: string): string => print.split(LINKS_AFTER)[0]!;
const saidBy = (entry: Line | Block): Says => ({ key: entry.key, links: linksSaid("raw" in entry ? richOf(entry.raw) ?? [] : entry.rich) });
export const saysOf = (entry: Line | Block): string => printSaid(saidBy(entry));

const PAGE_LINK = /^[0-9a-f]{32}$/;
const outsideNotion = ({ key, links }: Says): Says => ({ key, links: links.filter((link) => !PAGE_LINK.test(link)) });
export const onceSays = (entry: Line): string[] => [...new Set([printOf(entry.key), printSaid(outsideNotion(saidBy(entry)))])];
const saidOnce = (once: ReadonlySet<string>, says: Says): boolean => once.has(printSaid(outsideNotion(says)));

function partsOf(rich: readonly RichText[]): Says[] {
  const rows: Array<{ words: string; rich: RichText[] }> = [{ words: "", rich: [] }];
  for (const part of rich) for (const [at, words] of wordsIn(part).split("\n").entries()) {
    if (at > 0) rows.push({ words: "", rich: [] });
    rows.at(-1)!.words += words;
    if (words !== "") rows.at(-1)!.rich.push({ ...part, plain_text: words });
  }
  return rows.map(({ words, rich: own }) => ({ key: keyOf(words), links: linksSaid(own) })).filter(({ key }) => key !== "");
}

export function blockOf(raw: Record<string, unknown>, children: Block[]): Block {
  const rich = richOf(raw);
  const text = textOf(raw);
  const key = keyOf(text);
  return { id: String(raw.id), type: String(raw.type), hasText: rich !== null && (key !== "" || children.length > 0), key, parts: partsOf(rich ?? []), links: (rich ?? []).flatMap(linkIn), raw, children };
}

export function savedLine(raw: Record<string, unknown>, children: Line[]): Line {
  const block = blockOf(raw, []);
  const own = raw[block.type] as Record<string, unknown>;
  const more = Object.fromEntries(["color", "checked", "language", "icon", "is_toggleable"].flatMap((name) => own[name] === undefined || own[name] === null ? [] : [[name, own[name]]]));
  const rich = richOf(raw)!.map((part) => {
    const type = String(part.type ?? "text");
    return { type, [type]: part[type], ...(part.annotations === undefined ? {} : { annotations: part.annotations }) };
  });
  return { type: block.type, key: block.key, rich, links: block.links, more, children };
}

function formOf(rich: readonly RichText[]): string {
  const parts: Array<{ words: string; form: string }> = [];
  for (const part of rich) {
    const { link, content, ...own } = part[String(part.type)] as Record<string, unknown>;
    const marks = Object.entries((part.annotations ?? {}) as Record<string, unknown>).filter(([, value]) => value !== false && value !== "default").sort(([a], [b]) => (a < b ? -1 : 1));
    const next = { words: wordsKept(String(content ?? "")), form: JSON.stringify([part.type, own, isRecord(link) ? linkOf(String(link.url)) : null, marks]) };
    if (parts.at(-1)?.form === next.form) parts.at(-1)!.words += next.words; else parts.push(next);
  }
  return JSON.stringify(parts);
}

function asBlock(entry: Line, nested = true): Record<string, unknown> {
  const children = nested ? entry.children.slice(0, AT_ONCE).map((child) => asBlock(child, false)) : [];
  return { object: "block", type: entry.type, [entry.type]: { rich_text: entry.rich, ...entry.more, ...(children.length === 0 ? {} : { children }) } };
}

export function matched(left: readonly string[], right: readonly string[], weigh: (entry: string) => number = () => 1): Array<[number, number]> {
  const width = right.length + 1;
  const best = new Uint32Array((left.length + 1) * width);
  for (let i = left.length - 1; i >= 0; i--) for (let j = right.length - 1; j >= 0; j--) {
    best[i * width + j] = Math.max(left[i] === right[j] ? best[(i + 1) * width + j + 1]! + weigh(left[i]!) : 0, best[(i + 1) * width + j]!, best[i * width + j + 1]!);
  }
  const pairs: Array<[number, number]> = [];
  for (let i = 0, j = 0; i < left.length && j < right.length;) {
    if (left[i] === right[j] && best[i * width + j]! === best[(i + 1) * width + j + 1]! + weigh(left[i]!)) pairs.push([i++, j++]);
    else if (best[(i + 1) * width + j]! >= best[i * width + j + 1]!) i++;
    else j++;
  }
  return pairs;
}

function counted(keys: readonly string[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const key of keys) out.set(key, (out.get(key) ?? 0) + 1);
  return out;
}

const withdrawn = (): Line => line("paragraph", pageTexts().line_withdrawn);
export const isWithdrawn = (key: string): boolean => LANGUAGES.some((language) => inLanguage(language, withdrawn).key === key);
const notThere = (entry: Line): Line[] => entry.yours === "there" ? entry.children.flatMap(notThere) : [entry];
const toAppend = (entry: Line): Line => ({ ...entry, children: entry.children.flatMap(notThere).map(toAppend) });

interface Owned { ids: ReadonlySet<string>; absent: Array<[string, string]>; names: Names }

export const itemOf = ({ type, key }: { type: string; key: string }): string | null => type === "to_do" ? ITEM.exec(key)?.[1] ?? null : null;
export const nothingHanded = (): Handed => ({ into: {}, deleted: [], order: {} });
export const nameOf = (names: Names, id: string): string => names[id] ?? id;

function ownedByWords(page: readonly Block[], { lines, once, sent, names, asks }: Known): Owned {
  const blocks = page.filter((block) => asks || block.type === "to_do" || !ITEM.test(block.key));
  const words = lines.split(" ").filter((word) => /^\+?[0-9a-f]/.test(word));
  const linkChanged = (says: Says): boolean => { const forms = sent.get(printOf(says.key)); return forms !== undefined && !forms.has(printSaid(says)); };
  const sentAs = (block: Block): Says[] => sent.has(printOf(block.key)) ? [saidBy(block)] : block.parts;
  const relinked = blocks.filter((block) => sentAs(block).some(linkChanged) && sentAs(block).every(({ key }) => once.has(printOf(key)) || sent.has(printOf(key))));
  const ids = new Set(blocks.filter((block) => !relinked.includes(block)).filter((block) => saidOnce(once, saidBy(block)) || block.parts.every((part) => saidOnce(once, part))).map((block) => block.id));
  const absent = words.map((word, at): [string, string] => [`${at}`, word]);
  const unseen = blocks.filter((block) => !ids.has(block.id));
  const settled = new Set<string>();
  for (const [at, own] of matched(words.map((word) => word.replace("+", "")), unseen.map(saysOf)).reverse()) {
    const [[, word]] = absent.splice(at, 1) as [[string, string]];
    settled.add(unseen[own]!.id);
    if (!word.startsWith("+")) ids.add(unseen[own]!.id);
  }
  for (const block of unseen.filter(({ id, parts }) => !settled.has(id) && parts.length > 1)) {
    const from = absent.findIndex((_, at) => block.parts.every((part, next) => absent[at + next]?.[1] === printSaid(part)));
    if (from >= 0) { absent.splice(from, block.parts.length); settled.add(block.id); ids.add(block.id); }
  }
  for (const block of unseen.filter(({ id }) => !settled.has(id))) {
    const at = absent.findIndex(([, word]) => word === saysOf(block));
    if (at >= 0) { absent.splice(at, 1); ids.add(block.id); }
  }
  const replaced = relinked.flatMap(sentAs).map(({ key }, at): [string, string] => [`sent-${at}`, printOf(key)]);
  return { ids, absent: [...absent.filter(([, word]) => !word.startsWith("+")), ...replaced], names };
}

const flatGiven = (given: Given): Given[] => [given, ...given.children.flatMap(flatGiven)];

function ownedByBlock(section: string, page: readonly Block[], { mine, others, handed }: SectionRecord, { names: before, turn }: Known): Owned {
  const was = new Map(mine);
  const yours = new Set(others);
  const ids = new Set<string>(); const names: Record<string, string> = { ...before }; const settled = new Set<string>(); const arrived = new Set<Given>();
  const all = new Map(flatBlocks(page).map((block) => [block.id, saysOf(block)]));
  const childrenOf = new Map(flatBlocks(page).map((block) => [block.id, block.children]));

  const arrives = (id: string, given: Given): void => {
    arrived.add(given);
    if (given.name !== undefined) { names[id] = given.name; settled.add(id); }
    else { ids.add(id); if (yours.has(id)) names[id] = `${id}#${turn}`; }
    if (given.instead !== undefined) settled.add(given.instead);
  };
  const inOrder = (given: readonly Given[], blocks: readonly Block[]): void => {
    for (const [at, own] of matched(given.map((entry) => entry.print), blocks.map(saysOf))) {
      arrives(blocks[own]!.id, given[at]!);
      inOrder(given[at]!.children, blocks[own]!.children);
    }
  };
  const newIn = (parent: string, held: readonly Block[]): void => {
    const order = (handed.order[parent] ?? []).filter((entry) => typeof entry === "string" || entry.instead === undefined || all.get(entry.instead) !== entry.print);
    const known = new Set([...was.keys(), ...yours, ...order.filter((entry) => typeof entry === "string")]);
    const expected = order.map((entry) => typeof entry === "string" ? `#${entry}` : entry.print);
    const there = held.map((block) => known.has(block.id) ? `#${block.id}` : block.hasText ? saysOf(block) : "");
    for (const [at, own] of matched(expected, there, (entry) => entry.startsWith("#") ? KNOWN_WEIGHS : 1)) {
      const given = order[at]!;
      if (typeof given === "string") continue;
      arrives(held[own]!.id, given);
      inOrder(given.children, held[own]!.children);
    }
    for (const block of held) if (block.children.length > 0) newIn(block.id, block.children);
  };

  for (const [id, print] of all) {
    const given = handed.into[id];
    if (was.get(id) === print) { ids.add(id); if (given?.print === print) arrived.add(given); }
    else if (given?.print === print) { arrives(id, given); inOrder(given.children, childrenOf.get(id)!); }
  }
  newIn(section, page);
  const planned = [...Object.values(handed.into), ...Object.values(handed.order).flat().filter((entry) => typeof entry !== "string" && entry.instead === undefined)] as Given[];
  const notArrived = new Set(planned.flatMap(flatGiven).filter((given) => given.name === undefined && !arrived.has(given)).map(({ print }) => wordsOnly(print)));
  const deleted = new Set(handed.deleted);
  const byTheBrain = ([id, print]: [string, string]): boolean => settled.has(id) || deleted.has(id) && !notArrived.has(wordsOnly(print));
  return { ids, names, absent: mine.filter((entry) => !ids.has(entry[0]) && !byTheBrain(entry)) };
}

export function takenIn(record: SectionRecord, parent: string, after: string | null, made: ReadonlyArray<[string, string]>): SectionRecord | null {
  const order = record.handed.order[parent] ?? [];
  const fits = (from: number): boolean => made.every(([, print], at) => { const entry = order[from + at]; return typeof entry === "object" && entry.print === print; });
  const near = after === null ? order.length - made.length : order.indexOf(after) + 1;
  const from = [near, ...order.keys()].find((at) => at >= 0 && fits(at));
  if (made.length === 0 || from === undefined) return null;
  const given = order.slice(from, from + made.length) as Given[];
  return { ...record, handed: { ...record.handed, into: { ...record.handed.into, ...Object.fromEntries(made.map(([id], at) => [id, given[at]!])) }, order: { ...record.handed.order, [parent]: [...order.slice(0, from), ...made.map(([id]) => id), ...order.slice(from + made.length)] } } };
}

export function planSection(section: string, page: readonly Block[], target: readonly Line[], known: Known): SectionPlan {
  const appends: Edit[] = []; const updates: Edit[] = []; const deletes: Edit[] = [];
  const handed = nothingHanded(); const yours: Block[] = []; const removed: Line[] = []; const instead: Line[] = [];
  const settledOut: string[] = [];
  let more = false;

  const blocks = flatBlocks(page).filter((block) => block.hasText && block.key !== "");
  const owned = known.record === null ? ownedByWords(blocks, known) : ownedByBlock(section, page, known.record, known);
  const names: Record<string, string> = { ...owned.names };
  const becameYours = new Set<string>(); const becameMine = new Set<string>();
  const absent = owned.absent.filter(([, print]) => !known.form.has(print));
  const gone = counted(known.restoring ? [] : absent.map(([, print]) => wordsOnly(print)));
  const out = new Set([...known.out].map(wordsOnly));
  const takenBack = new Set([...known.taken].filter((word) => word.startsWith("-")).map(wordsOnly));
  const wanted = new Set(flatLines([...target, ...[...known.inside.values()].flat()]).map((entry) => printOf(entry.key)));
  const missing = [...gone].flatMap(([print, count]) => wanted.has(print) ? [] : Array<string>(count).fill(print));

  const isYours = (block: Block): boolean => block.key !== "" && !owned.ids.has(block.id) && !known.taken.has(`+${saysOf(block)}@${block.id}`);
  const unsettled = (block: Block): boolean => known.asks && !known.yours.has(saysOf(block));
  const holdsYours = (block: Block): boolean => !block.hasText || block.key === "" || isYours(block) || known.inside.has(block.id) || block.children.some(holdsYours);
  const wordsOf = (entry: { type: string; key: string }): string => { const item = itemOf(entry); return item === null ? ` ${entry.key}` : `#${item}`; };
  const blockKey = (block: Block): string => isYours(block) ? `+${nameOf(names, block.id)}` : wordsOf(block);
  const lineKey = (entry: Line): string => entry.yours === undefined ? wordsOf(entry) : `+${entry.name}`;
  const weigh = (key: string): number => key.startsWith("#") || (!known.asks && key.startsWith("+")) ? KNOWN_WEIGHS : 1;
  const given = (entry: Line, nested = true): Given => ({ print: saysOf(entry), ...(entry.yours === undefined ? {} : { name: entry.name! }), children: nested ? entry.children.slice(0, AT_ONCE).map((child) => given(child, false)) : [] });
  const update = (block: Block, entry: Line, holdsBlocks = block.children.length > 0): void => {
    updates.push({ do: "update", block: block.id, type: block.type, rich_text: entry.rich, holds_blocks: holdsBlocks });
    handed.into[block.id] = { ...given(entry), children: [] };
  };
  const remove = (block: Block): void => {
    deletes.push({ do: "delete", block: block.id });
    handed.deleted.push(...flatBlocks([block]).map((entry) => entry.id));
  };
  const changesNothing = (block: Block, entry: Line): boolean => formOf(savedLine(block.raw, []).rich) === formOf(entry.rich);

  const yourLabels = new Set(blocks.filter((block) => isYours(block) && unsettled(block)).map((block) => labelOf(block.key)));
  const labels = counted(flatLines(target).map((entry) => labelOf(entry.key) ?? ""));
  const replaced = ({ key }: Line): boolean => { const label = labelOf(key); return known.asks && missing.length > 0 && label !== null && yourLabels.has(label) && labels.get(label) === 1; };

  function append(parent: string, after: string | null, lines: readonly Line[]): void {
    if (lines.length > AT_ONCE) more = true;
    const batch = lines.slice(0, AT_ONCE).map(toAppend);
    appends.push({ do: "append", block: parent, after, children: batch.map((entry) => asBlock(entry)) });
    const order = handed.order[parent]!;
    order.splice(after === null ? order.length : order.indexOf(after) + 1, 0, ...batch.map((entry) => given(entry)));
  }

  function withInside(parent: string, texts: readonly Block[], lines: readonly Line[]): readonly Line[] {
    const more = known.inside.get(parent);
    if (more === undefined) return lines;
    const keys = texts.map(blockKey);
    const placed = new Map(matched(keys, lines.map(lineKey), weigh).map(([at, line]) => [at, lines[line]!]));
    const waiting = [...more];
    const out = [...lines];
    let before = -1;
    for (const [at, key] of keys.entries()) {
      const found = placed.has(at) ? -1 : waiting.findIndex((entry) => lineKey(entry) === key);
      const entry = placed.get(at) ?? (found < 0 ? undefined : waiting.splice(found, 1)[0]!);
      if (entry === undefined) continue;
      if (!placed.has(at)) out.splice(before + 1, 0, entry);
      before = out.indexOf(entry);
    }
    return [...out, ...waiting];
  }

  function level(parent: string, held: readonly Block[], said: readonly Line[]): void {
    handed.order[parent] = held.map((block) => block.id);
    const texts = held.filter((block) => block.hasText);
    const lines = withInside(parent, texts, said);
    const pairs = matched(texts.map(blockKey), lines.map(lineKey), weigh);
    let from = 0; let next = 0; let before: Block | null = null;
    for (const [i, j] of [...pairs, [texts.length, lines.length] as [number, number]]) {
      const kept = texts[i] ?? null;
      const end = kept === null ? held.length : held.indexOf(kept);
      const moved = gap(parent, before, held.slice(from, end), kept, lines.slice(next, j), lines[j]);
      if (kept !== null && !moved) {
        const goal = lines[j]!;
        if (goal.yours === undefined && !owned.ids.has(kept.id)) { becameMine.add(kept.id); names[kept.id] = `${kept.id}#${known.turn}`; }
        if (goal.links.some((link) => !kept.links.includes(link)) || (goal.yours === undefined && goal.key !== kept.key)) update(kept, goal);
        level(kept.id, kept.children, goal.children);
      }
      from = end + 1; next = j + 1; before = kept;
    }
  }

  function gap(parent: string, before: Block | null, held: readonly Block[], kept: Block | null, lines: readonly Line[], keptLine: Line | undefined): boolean {
    const own = held.filter((block) => block.hasText && (block.key === "" || isYours(block)));
    for (const block of own) { if (block.key !== "" && unsettled(block)) yours.push(block); level(block.id, block.children, []); }
    if (!known.restoring) for (const block of held) if (!block.hasText && block.children.length > 0) level(block.id, block.children, []);
    const fresh: Line[] = [];
    for (const entry of lines.flatMap(notThere)) {
      const print = printOf(entry.key);
      if (!known.asks && entry.yours !== undefined) { fresh.push(entry); continue; }
      const back = takenBack.has(`-${print}`);
      if (out.has(print) && !back) { settledOut.push(print); continue; }
      if (!back && replaced(entry)) { instead.push(entry); continue; }
      if (!known.asks && !back && gone.has(print)) continue;
      if (!back && (gone.get(print) ?? 0) > 0) { gone.set(print, gone.get(print)! - 1); removed.push(entry); continue; }
      fresh.push(entry);
    }

    const stale = held.filter((block) => block.hasText && !own.includes(block));
    const place = new Map<Line, Block>();
    const wasIn = new Set(fresh.map((entry) => entry.name));
    let at = 0;
    for (const [index, entry] of fresh.entries()) {
      const found = stale.findIndex((block, position) => position >= at && block.type === entry.type && itemOf(block) === itemOf(entry) && (block.id === entry.name || !wasIn.has(block.id)) && !(index > 0 && before === null && block === held[0] && place.size === 0));
      if (found < 0) continue;
      place.set(entry, stale[found]!); at = found + 1;
    }
    for (const [entry, block] of place) {
      if (entry.yours !== undefined && entry.key === block.key) { becameYours.add(block.id); names[block.id] = entry.name!; }
      if (!changesNothing(block, entry)) update(block, entry);
      level(block.id, block.children, entry.children);
    }
    const taken = new Set(place.values());
    for (const block of stale) {
      if (taken.has(block)) continue;
      if (known.inside.has(block.id) || block.children.some(holdsYours)) {
        level(block.id, block.children, []);
        if (block.key === withdrawn().key) continue;
        update(block, withdrawn(), true);
        continue;
      }
      remove(block);
    }

    const first = held.find((block) => taken.has(block));
    let anchor: Block | null = first === undefined ? held.at(-1) ?? before : held[held.indexOf(first) - 1] ?? before;
    let waiting: Line[] = [];
    let moved = false;
    const flush = (): void => {
      if (waiting.length === 0) return;
      if (anchor === null && kept !== null && kept.children.length === 0 && keptLine !== undefined && !isYours(kept) && itemOf(kept) === null) {
        append(parent, kept.id, [...waiting, keptLine]);
        if (waiting.length < AT_ONCE) remove(kept);
        moved = true;
      } else append(parent, (anchor ?? kept)?.id ?? null, waiting);
      waiting = [];
    };
    for (const entry of fresh) {
      const block = place.get(entry);
      if (block === undefined) { waiting.push(entry); continue; }
      flush(); anchor = block;
    }
    flush();
    return moved;
  }

  if (target.length > 0 || known.restoring) level(section, page, target);

  const isMine = (block: Block): boolean => becameMine.has(block.id) || owned.ids.has(block.id) && !becameYours.has(block.id);
  const print = (block: Block): string[] => !isMine(block) ? (known.asks && !unsettled(block) ? [`+${saysOf(block)}`] : []) : [saysOf(block)];
  const stayOut = known.asks ? settledOut : [...new Set([...out, ...gone.keys()])];
  const base = [...blocks.flatMap(print), ...stayOut.map((entry) => `-${entry}`)];
  const asked = yours.length + removed.length + instead.length > 0;
  const waiting = new Set([...removed.map(({ key }) => printOf(key)), ...(asked ? missing : [])]);
  for (const [block, line] of Object.entries(handed.into)) for (const order of Object.values(handed.order)) if (order.includes(block)) order.splice(order.indexOf(block) + 1, 0, { ...line, instead: block });
  const alike = new Set(yours.filter((block) => [...removed, ...instead].some((entry) => entry.key === block.key && saysOf(entry) !== saysOf(block))).map(({ key }) => key));
  const shown = (entry: Line | Block): string => {
    const { key, links } = saidBy(entry);
    return alike.has(key) && links.length > 0 ? `${key} (${links.map((link) => PAGE_LINK.test(link) ? `https://www.notion.so/${link}` : link).join(", ")})` : key;
  };
  const mine = blocks.filter(isMine).map((block): [string, string] => [block.id, saysOf(block)]);
  const others = blocks.filter((block) => !isMine(block)).map((block) => block.id);
  return {
    edits: more ? appends : [...appends, ...updates, ...deletes], more, yours: yours.map(shown), yourWords: yours.map((block) => `+${saysOf(block)}@${block.id}`), outWords: [...removed, ...instead].map((entry) => `-${saysOf(entry)}`), removed: removed.map(shown), instead: instead.map(shown),
    lines: [...base, ...removed.map(saysOf), ...(asked ? missing : [])].join(" "),
    mine, others, names,
    record: { mine: [...mine, ...absent.filter(([, entry]) => !known.asks || waiting.has(wordsOnly(entry)))], others, handed },
  };
}

const markedWords = (lines: string, mark: string): Set<string> => new Set(lines.split(" ").filter((word) => word.startsWith(mark)).map((word) => word.slice(1)));

export function knownFrom(lines: string, { record = null, names = {}, turn = 0, once = new Set(), sent = new Map(), taken = new Set(), asks = true, form = new Set(), inside = new Map() }: Partial<Pick<Known, "record" | "names" | "turn" | "once" | "sent" | "taken" | "asks" | "form" | "inside">> = {}): Known {
  return { record, names, turn, lines, once, sent, taken, yours: markedWords(lines, "+"), out: markedWords(lines, "-"), restoring: false, asks, form, inside };
}

export const toPutBack = (known: Known): Known => ({ ...known, out: new Set(), taken: new Set(), restoring: true });

export const holdsNoOneElses = (section: string, page: readonly Block[], known: Known): boolean => flatBlocks(page).every((block) => block.hasText) && planSection(section, page, [], known).others.length === 0;
