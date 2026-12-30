import { createHash } from "node:crypto";

import { pageTexts } from "../text/weekly.ts";
import { isRecord } from "./input.ts";

export type RichText = Record<string, unknown>;
export interface Line { type: string; key: string; rich: RichText[]; links: string[]; more: Record<string, unknown>; children: Line[] }
export interface Block { id: string; type: string; hasText: boolean; key: string; parts: string[]; links: string[]; raw: Record<string, unknown>; children: Block[] }

export type Edit =
  | { do: "append"; block: string; after: string | null; children: Array<Record<string, unknown>> }
  | { do: "update"; block: string; type: string; rich_text: RichText[]; holds_blocks: boolean }
  | { do: "delete"; block: string };

export interface Known {
  wrote: Map<string, number>;
  also: ReadonlySet<string>;
  dropped: ReadonlySet<string>;
  yours: ReadonlySet<string>;
  out: ReadonlySet<string>;
  theirs: ReadonlySet<string>;
  taken: ReadonlySet<string>;
  mayEmpty: boolean;
}

export interface SectionPlan {
  edits: Edit[];
  more: boolean;
  sent: string[];
  dropped: string[];
  yours: string[];
  removed: string[];
  instead: string[];
  lines: string;
  brains: string[];
}

const TEXT_LIMIT = 2000;
const AT_ONCE = 100;
const PAGE_ID = /([0-9a-f]{32})(?:[?#].*)?$/i;
const LIST_ITEM = /^(\s*)(?:[-*+]\s+(\[[ xX]\]\s+)?|(\d+)[.)]\s+)(.*)$/;
const INLINE = /\\([!-/:-@[-`{-~])|\[((?:\\.|[^\]\\])+)\]\(([^)\s]+)\)|\*\*(.+?)\*\*|`([^`]+)`|(?<![\p{L}\p{N}*])\*(?![\s*])([^*]+?)(?<!\s)\*(?![\p{L}\p{N}*])/gu;

export const keyOf = (text: string): string => text.normalize("NFC").replace(/\s+/g, " ").trim();
const labelOf = (key: string): string | null => /^([^:]{1,60}):\s/.exec(key)?.[1]!.toLocaleLowerCase("en") ?? null;
export const printOf = (key: string): string => createHash("sha256").update(key).digest("hex").slice(0, 12);

function linkOf(url: string): string {
  const page = /^(?:https:\/\/(?:www\.|app\.)?notion\.(?:so|com)\/|\/)/i.test(url) ? PAGE_ID.exec(url.replaceAll("-", ""))?.[1] : undefined;
  return page === undefined ? url.replace(/\/$/, "") : page.toLowerCase();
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
const flatBlocks = (blocks: readonly Block[]): Block[] => blocks.flatMap((entry) => [entry, ...flatBlocks(entry.children)]);

export function richOf(raw: Record<string, unknown>): RichText[] | null {
  const own = raw[String(raw.type)];
  return isRecord(own) && Array.isArray(own.rich_text) ? own.rich_text.filter(isRecord) : null;
}

export function textOf(raw: Record<string, unknown>): string {
  return (richOf(raw) ?? []).map((part) => typeof part.plain_text === "string" ? part.plain_text : isRecord(part.text) && typeof part.text.content === "string" ? part.text.content : "").join("");
}

function linkIn(part: RichText): string[] {
  if (isRecord(part.mention) && isRecord(part.mention.page) && typeof part.mention.page.id === "string") return [part.mention.page.id.replaceAll("-", "").toLowerCase()];
  const url = isRecord(part.text) && isRecord(part.text.link) ? part.text.link.url : part.href;
  return typeof url === "string" ? [linkOf(url)] : [];
}

export function blockOf(raw: Record<string, unknown>, children: Block[]): Block {
  const rich = richOf(raw);
  const text = textOf(raw);
  const key = keyOf(text);
  return { id: String(raw.id), type: String(raw.type), hasText: rich !== null && (key !== "" || children.length > 0), key, parts: text.split("\n").map(keyOf).filter((part) => part !== ""), links: (rich ?? []).flatMap(linkIn), raw, children };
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

function asBlock(entry: Line, nested = true): Record<string, unknown> {
  const children = nested ? entry.children.slice(0, AT_ONCE).map((child) => asBlock(child, false)) : [];
  return { object: "block", type: entry.type, [entry.type]: { rich_text: entry.rich, ...entry.more, ...(children.length === 0 ? {} : { children }) } };
}

export function matched(left: readonly string[], right: readonly string[]): Array<[number, number]> {
  const width = right.length + 1;
  const best = new Uint32Array((left.length + 1) * width);
  for (let i = left.length - 1; i >= 0; i--) for (let j = right.length - 1; j >= 0; j--) {
    best[i * width + j] = left[i] === right[j] ? best[(i + 1) * width + j + 1]! + 1 : Math.max(best[(i + 1) * width + j]!, best[i * width + j + 1]!);
  }
  const pairs: Array<[number, number]> = [];
  for (let i = 0, j = 0; i < left.length && j < right.length;) {
    if (left[i] === right[j]) pairs.push([i++, j++]);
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

export function planSection(section: string, page: readonly Block[], target: readonly Line[], known: Known): SectionPlan {
  const appends: Edit[] = []; const updates: Edit[] = []; const deletes: Edit[] = [];
  const sent: string[] = []; const dropped: string[] = []; const yours: string[] = []; const removed: string[] = []; const instead: string[] = [];
  const settledOut: string[] = [];
  const WITHDRAWN = (): Line => line("paragraph", pageTexts().line_withdrawn);
  let more = false;

  const blocks = flatBlocks(page).filter((block) => block.hasText && block.key !== "");
  const taken = (block: Block): boolean => known.taken.has(`+${printOf(block.key)}`);
  const counts = (block: Block): boolean => taken(block) || !known.theirs.has(block.id);
  const onPage = counted(blocks.filter(counts).map((block) => printOf(block.key)));
  const wanted = counted(flatLines(target).map((entry) => printOf(entry.key)));
  const gone = new Map(known.mayEmpty ? [] : [...known.wrote].map(([print, count]) => [print, known.dropped.has(print) ? 0 : Math.max(0, count - (onPage.get(print) ?? 0))]));
  const missing = [...gone].flatMap(([print, count]) => wanted.has(print) ? [] : Array<string>(count).fill(print));

  const wrote = (key: string): boolean => { const print = printOf(key); return known.wrote.has(print) || known.also.has(print); };
  const inExcess = (block: Block): boolean => { const print = printOf(block.key); return !taken(block) && known.wrote.has(print) && !known.also.has(print) && onPage.get(print)! > known.wrote.get(print)! + (known.mayEmpty ? wanted.get(print) ?? 0 : 0); };
  const isYours = (block: Block): boolean => !taken(block) && block.key !== "" && (inExcess(block) || known.theirs.has(block.id) || known.yours.has(printOf(block.key)) || !(wrote(block.key) || block.parts.every(wrote)));
  const unsettled = (block: Block): boolean => !known.yours.has(printOf(block.key));
  const holdsYours = (block: Block): boolean => !block.hasText || isYours(block) || block.children.some(holdsYours);

  const yourLabels = new Set(blocks.filter((block) => isYours(block) && unsettled(block)).map((block) => labelOf(block.key)));
  const labels = counted(flatLines(target).map((entry) => labelOf(entry.key) ?? ""));
  const replaced = ({ key }: Line): boolean => { const label = labelOf(key); return missing.length > 0 && label !== null && yourLabels.has(label) && labels.get(label) === 1; };

  function append(parent: string, after: string | null, lines: readonly Line[]): void {
    if (lines.length > AT_ONCE) more = true;
    const batch = lines.slice(0, AT_ONCE);
    appends.push({ do: "append", block: parent, after, children: batch.map((entry) => asBlock(entry)) });
    sent.push(...flatLines(batch).map((entry) => printOf(entry.key)));
  }

  function level(parent: string, held: readonly Block[], lines: readonly Line[]): void {
    const texts = held.filter((block) => block.hasText && counts(block));
    const pairs = matched(texts.map((block) => block.key), lines.map((entry) => entry.key));
    let from = 0; let next = 0; let before: Block | null = null;
    for (const [i, j] of [...pairs, [texts.length, lines.length] as [number, number]]) {
      const kept = texts[i] ?? null;
      const end = kept === null ? held.length : held.indexOf(kept);
      const moved = gap(parent, before, held.slice(from, end), kept, lines.slice(next, j), lines[j]);
      if (kept !== null && !moved) {
        const goal = lines[j]!;
        if (goal.links.some((link) => !kept.links.includes(link))) updates.push({ do: "update", block: kept.id, type: kept.type, rich_text: goal.rich, holds_blocks: kept.children.length > 0 });
        level(kept.id, kept.children, goal.children);
      }
      from = end + 1; next = j + 1; before = kept;
    }
  }

  function gap(parent: string, before: Block | null, held: readonly Block[], kept: Block | null, lines: readonly Line[], keptLine: Line | undefined): boolean {
    const own = held.filter((block) => block.hasText && isYours(block));
    yours.push(...own.filter(unsettled).map((block) => block.key));
    const fresh: Line[] = [];
    for (const entry of lines) {
      const print = printOf(entry.key);
      const back = known.taken.has(`-${print}`);
      if (known.out.has(print) && !back) { settledOut.push(print); continue; }
      if (!back && replaced(entry)) { instead.push(entry.key); continue; }
      if (!back && (gone.get(print) ?? 0) > 0) { gone.set(print, gone.get(print)! - 1); removed.push(entry.key); continue; }
      fresh.push(entry);
    }

    const stale = held.filter((block) => block.hasText && !isYours(block));
    const place = new Map<Line, Block>();
    let at = 0;
    for (const [index, entry] of fresh.entries()) {
      const found = stale.findIndex((block, position) => position >= at && block.type === entry.type && !(index > 0 && before === null && block === held[0] && place.size === 0));
      if (found < 0) continue;
      place.set(entry, stale[found]!); at = found + 1;
    }
    for (const [entry, block] of place) {
      updates.push({ do: "update", block: block.id, type: block.type, rich_text: entry.rich, holds_blocks: block.children.length > 0 });
      sent.push(printOf(entry.key)); dropped.push(...(block.parts.length > 1 ? block.parts : [block.key]).map(printOf));
      level(block.id, block.children, entry.children);
    }
    const taken = new Set(place.values());
    for (const block of stale) {
      if (taken.has(block)) continue;
      if (block.children.some(holdsYours)) {
        level(block.id, block.children, []);
        if (block.key === WITHDRAWN().key) continue;
        updates.push({ do: "update", block: block.id, type: block.type, rich_text: WITHDRAWN().rich, holds_blocks: true });
        sent.push(printOf(WITHDRAWN().key)); dropped.push(...(block.parts.length > 1 ? block.parts : [block.key]).map(printOf));
        continue;
      }
      deletes.push({ do: "delete", block: block.id });
      dropped.push(...flatBlocks([block]).map((entry) => printOf(entry.key)));
    }

    const first = held.find((block) => taken.has(block));
    let anchor: Block | null = first === undefined ? held.at(-1) ?? before : held[held.indexOf(first) - 1] ?? before;
    let waiting: Line[] = [];
    let moved = false;
    const flush = (): void => {
      if (waiting.length === 0) return;
      if (anchor === null && kept !== null && kept.children.length === 0 && keptLine !== undefined && wrote(kept.key)) {
        append(parent, kept.id, [...waiting, keptLine]);
        if (waiting.length < AT_ONCE) { deletes.push({ do: "delete", block: kept.id }); dropped.push(printOf(kept.key)); }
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

  if (target.length > 0 || known.mayEmpty) level(section, page, target);

  const print = (block: Block): string[] => isYours(block) ? (!unsettled(block) ? [`+${printOf(block.key)}`] : []) : [printOf(block.key)];
  const base = [...blocks.flatMap(print), ...settledOut.map((entry) => `-${entry}`)];
  const asked = yours.length + removed.length + instead.length > 0;
  return {
    edits: more ? appends : [...appends, ...updates, ...deletes], more, sent, dropped, yours, removed, instead,
    lines: [...base, ...removed.map(printOf), ...(asked ? missing : [])].join(" "),
    brains: blocks.filter((block) => !isYours(block)).map((block) => block.id),
  };
}

export function knownFrom(lines: string, also: ReadonlySet<string> = new Set(), dropped: ReadonlySet<string> = new Set(), theirs: ReadonlySet<string> = new Set(), taken: ReadonlySet<string> = new Set()): Known {
  const words = lines.split(" ").filter((word) => word !== "");
  const marked = (mark: string) => new Set(words.filter((word) => word.startsWith(mark)).map((word) => word.slice(1)));
  return { wrote: counted(words.filter((word) => /^[0-9a-f]/.test(word))), also, dropped, yours: marked("+"), out: marked("-"), theirs, taken, mayEmpty: false };
}

export const toPutBack = (known: Known): Known => ({ ...known, out: new Set(), theirs: new Set(), taken: new Set(), mayEmpty: true });

export const textIds = (page: readonly Block[]): string[] => flatBlocks(page).filter((block) => block.hasText).map((block) => block.id);

export const holdsNoOneElses = (section: string, page: readonly Block[], known: Known): boolean => flatBlocks(page).every((block) => block.hasText) && planSection(section, page, [], known).brains.length === flatBlocks(page).filter((block) => block.hasText && block.key !== "").length;
