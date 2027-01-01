import { inLanguage, LANGUAGES } from "../text/language.ts";
import { weeklyTexts } from "../text/weekly.ts";
import { flatBlocks, flatLines, itemOf, keyOf, linesOf, matched, nameOf, printOf, richOf, savedLine, saysOf, textOf, type Block, type Inside, type Line, type RichText, type SectionPlan } from "./brief-lines.ts";
import { isRecord } from "./input.ts";

export const ROW = "row";
const ITEM_LINE = /^- \[[ xX]\] [ACU]\d+ · /;
const TAG = /^<\/?details>$/;
const SUMMARY = /^<summary>(.*)<\/summary>$/;

type Whose = Pick<SectionPlan, "others" | "names">;
export interface FromEarlier { label: string; from: string; note: Line | null; typed: Line[] }
export interface Layout { lines: Line[]; inside: Inside }

const oneLine = (text: string): Line => linesOf(text)[0]!;
const blankNote = (): Line => oneLine(weeklyTexts().item.your_note(""));
const showTheChange = (): Line => ({ ...oneLine(SUMMARY.exec(weeklyTexts().item.toggle.trim())![1]!), type: "toggle" });
const inEach = <T>(make: () => T): T[] => LANGUAGES.map((each) => inLanguage(each, make));
const BLANK_NOTES = inEach(() => blankNote().key);
export const FORM_PRINTS: ReadonlySet<string> = new Set([...BLANK_NOTES, ...inEach(() => showTheChange().key)].map(printOf));
const LEADS = inEach(() => weeklyTexts().item.carried("\0", "\0").split("\0") as [string, string, string]);

const isNote = (key: string): boolean => BLANK_NOTES.some((blank) => key.startsWith(blank));
const noteText = (key: string): string => key.slice(key.indexOf(":") + 1).trim();
const leadOf = (key: string): string | null => LEADS.flatMap(([before, between]) => {
  const at = key.indexOf(between, before.length);
  const label = key.startsWith(before) && at > 0 ? key.slice(before.length, at) : "";
  return /^[AC]\d+$/.test(label) ? [label] : [];
})[0] ?? null;

export function weekLines(markdown: string): Line[] {
  const out: Line[] = [];
  let item: Line | null = null;
  let plain: string[] = [];
  const flush = (): void => { out.push(...linesOf(plain.join("\n"))); plain = []; };
  for (const row of markdown.split("\n")) {
    if (ITEM_LINE.test(row)) { flush(); item = oneLine(row); out.push(item); continue; }
    if (item === null || !row.startsWith("\t")) { item = null; plain.push(row); continue; }
    const text = row.trim();
    const summary = SUMMARY.exec(text)?.[1];
    const toggle = item.children.find(({ type }) => type === "toggle");
    if (TAG.test(text) || text === "") continue;
    if (summary !== undefined) item.children.push({ ...oneLine(summary), type: "toggle" });
    else if (row.startsWith("\t\t") && toggle !== undefined) toggle.children.push(...linesOf(text));
    else item.children.push(oneLine(text));
  }
  flush();
  return out;
}

export const wordsOf = (lines: readonly Line[]): string => flatLines(lines).map((line) => saysOf(line)).join(" ");

function cutRich(rich: readonly RichText[], from: number, to = Infinity): RichText[] {
  let at = 0;
  return rich.flatMap((part) => {
    const said = isRecord(part.text) && typeof part.text.content === "string" ? part.text.content : textOf({ type: "x", x: { rich_text: [part] } });
    const [start, end] = [Math.max(from - at, 0), Math.min(to - at, said.length)];
    at += said.length;
    if (start >= end) return [];
    return isRecord(part.text) ? [{ ...part, text: { ...part.text, content: said.slice(start, end) } }] : [part];
  });
}

const whose = ({ others, names }: Whose) => {
  const ids = new Set(others);
  return { yours: (block: Block): boolean => ids.has(block.id), there: (block: Block, line: Line): Line => ({ ...line, yours: "there", name: nameOf(names, block.id), key: block.key, links: [] }) };
};

function theItem(blocks: readonly Block[], label: string, yours: (block: Block) => boolean): Block | null {
  const top = new Set(blocks);
  const rank = (block: Block): number => (yours(block) ? 2 : 0) + (top.has(block) ? 0 : 1);
  return flatBlocks(blocks).filter((block) => itemOf(block) === label).sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

export function asItStands(blocks: readonly Block[], own: Whose, opening: { old: string; new: string } | null): Layout {
  const { yours, there } = whose(own);
  const old = opening === null ? "" : textOf({ type: "x", x: { rich_text: oneLine(opening.old).rich } });
  const lines = (held: readonly Block[]): Line[] => held.filter((block) => block.hasText).map((block) => {
    const line = savedLine(block.raw, lines(block.children));
    if (yours(block)) return there(block, line);
    const said = textOf(block.raw);
    if (opening === null || !said.endsWith(old)) return line;
    const end = oneLine(opening.new);
    return { ...line, rich: [...cutRich(line.rich, 0, said.length - old.length), ...end.rich], key: keyOf(said.slice(0, -old.length) + textOf({ type: "x", x: { rich_text: end.rich } })) };
  });
  const columns = flatBlocks(blocks).filter((block) => !block.hasText && block.children.length > 0);
  return { lines: lines(blocks), inside: new Map(columns.map((block) => [block.id, lines(block.children)])) };
}

export function inPageOrder(target: readonly Line[], blocks: readonly Block[], own: Whose): Layout {
  const { yours, there } = whose(own);
  const held = blocks.filter((block) => block.hasText);
  const everywhere = flatBlocks(blocks).filter((block) => block.hasText);
  const parents = new Map(flatBlocks(blocks).flatMap((block) => block.children.map((child): [string, string] => [child.id, block.id])));
  const inside = new Map<string, Line[]>();

  const placedItem = (entry: Line, label: string): Line[] => {
    const block = theItem(blocks, label, yours);
    if (block === null) return [{ ...entry, more: { checked: false } }];
    const note = block.children.find((child) => yours(child) && isNote(child.key));
    const children = entry.children.flatMap((child): Line[] => {
      if (child.type === "toggle") return block.children.some((each) => each.type === "toggle" && !yours(each)) ? [child] : [];
      return [note !== undefined && isNote(child.key) ? there(note, child) : child];
    });
    const toggle = block.children.findIndex((child) => child.type === "toggle" && !yours(child));
    if (note !== undefined && block.children.indexOf(note) < toggle) children.sort((a, b) => Number(b.yours === "there") - Number(a.yours === "there"));
    return insideOf(block, yours(block) ? { ...there(block, entry), children } : { ...entry, children });
  };
  const insideOf = (block: Block, line: Line): Line[] => {
    const parent = parents.get(block.id);
    if (parent === undefined) return [line];
    inside.set(parent, [...inside.get(parent) ?? [], line]);
    return [];
  };
  const onTop = new Set(held.map(({ key }) => key));
  const inItems = new Set(flatLines(target.flatMap(({ children }) => children)).map(({ key }) => key));
  const nested = everywhere.filter((block) => parents.has(block.id) && !yours(block) && itemOf(block) === null && !inItems.has(block.key));

  const lines = target.flatMap((entry): Line[] => {
    const label = itemOf(entry);
    if (label !== null) return placedItem(entry, label);
    const at = onTop.has(entry.key) ? -1 : nested.findIndex((block) => block.key === entry.key && block.type === entry.type);
    return at < 0 ? [entry] : insideOf(nested.splice(at, 1)[0]!, entry);
  });

  const blockKey = (block: Block): string => yours(block) ? `+${nameOf(own.names, block.id)}` : itemOf(block) ?? ` ${block.key}`;
  const lineKey = (line: Line): string => line.yours !== undefined ? `+${line.name}` : itemOf(line) ?? ` ${line.key}`;
  const keys = held.map(blockKey);
  const placed = new Map(matched(keys, lines.map(lineKey)).map(([at, line]) => [at, lines[line]!]));
  const inPlace = new Set(placed.values());
  const waiting = lines.filter((line) => !inPlace.has(line));
  const dragged = new Set<Line>();
  for (const [at, key] of keys.entries()) {
    if (placed.has(at)) continue;
    const line = waiting.find((each) => !dragged.has(each) && lineKey(each) === key);
    if (line !== undefined) { placed.set(at, line); dragged.add(line); }
  }
  const out = lines.filter((line) => !dragged.has(line));
  let before = -1;
  for (const at of keys.keys()) {
    const line = placed.get(at);
    if (line === undefined) continue;
    if (dragged.has(line)) out.splice(before + 1, 0, line);
    before = out.indexOf(line);
  }
  return { lines: out, inside };
}

export function typedOn(blocks: readonly Block[], own: Whose, label: string): Pick<FromEarlier, "note" | "typed"> {
  const { yours } = whose(own);
  const typed: Line[] = [];
  let note: Line | null = null;
  const item = theItem(blocks, label, yours);
  const another = (block: Block): boolean => { const of = itemOf(block); return of !== null && block !== item && theItem(blocks, of, yours) === block; };
  const mine = (block: Block): Line => ({ ...savedLine(block.raw, block.children.flatMap(within)), ...(itemOf(block) === null ? {} : { type: "paragraph", more: {} }), yours: "gone", name: `from:${block.id}` });
  const within = (block: Block): Line[] => another(block) ? [] : block.hasText && yours(block) ? [mine(block)] : block.children.flatMap(within);
  const inside = (block: Block): void => {
    for (const child of block.children) {
      if (another(child)) continue;
      if (!child.hasText || !yours(child)) { inside(child); continue; }
      if (!isNote(child.key)) { typed.push(mine(child)); continue; }
      const line = mine(child);
      if (noteText(child.key) !== "" && note === null) note = { ...line, children: [] };
      else if (noteText(child.key) !== "") typed.push({ ...line, children: [] });
      typed.push(...line.children);
    }
  };
  const below = (held: readonly Block[], at: number): void => {
    for (const block of held.slice(at + 1)) {
      if (block.hasText && block.key !== "" && (!yours(block) || itemOf(block) !== null || leadOf(block.key) !== null)) return;
      typed.push(...within(block));
    }
  };
  if (item !== null) {
    if (yours(item)) typed.push({ ...mine(item), children: [] });
    inside(item);
    const held = [blocks, ...flatBlocks(blocks).map(({ children }) => children)].find((list) => list.includes(item))!;
    below(held, held.indexOf(item));
  }
  for (const [at, block] of blocks.entries()) if (leadOf(block.key) === label) below(blocks, at);
  return { note, typed };
}

function arrivedAs(typed: readonly Line[], blocks: readonly Block[], yours: (block: Block) => boolean, here: Map<string, string>): void {
  const taken = new Set([...here].flatMap(([name, id]) => name === id ? [] : [id]));
  const free = blocks.filter((block) => block.hasText && yours(block) && !taken.has(block.id));
  for (const [at, own] of matched(typed.map(({ key, name }) => here.has(name!) ? "" : ` ${key}`), free.map(({ key }) => ` ${key}`))) here.set(typed[at]!.name!, free[own]!.id);
  const byId = new Map(blocks.map((block) => [block.id, block]));
  for (const line of typed) {
    const block = byId.get(here.get(line.name!) ?? "");
    if (block !== undefined) arrivedAs(line.children, block.children, yours, here);
  }
}

export function withEarlier(layout: Layout, earlier: readonly FromEarlier[], blocks: readonly Block[], own: Whose): Layout {
  const { yours } = whose(own);
  const here = new Map(flatBlocks(blocks).filter(yours).map((block): [string, string] => [nameOf(own.names, block.id), block.id]));
  const out = [...layout.lines];
  const inside = new Map(layout.inside);
  const claimed = new Set<string>();

  const missing = (typed: readonly Line[]): Line[] => typed.flatMap((line) => {
    if (claimed.has(line.name!)) return [];
    claimed.add(line.name!);
    const block = here.get(line.name!);
    const children = missing(line.children);
    if (block === undefined) return [{ ...line, children }];
    if (children.length > 0) inside.set(block, [...inside.get(block) ?? [], ...children]);
    return [];
  });

  for (const { label, from, note, typed } of earlier) {
    const said = oneLine(weeklyTexts().item.carried(label, from));
    const lead = { ...said, yours: "gone" as const, name: `lead:${label}, ${from}` };
    const at = blocks.findIndex((block) => block.key === said.key && yours(block));
    const item = theItem(blocks, label, yours);
    if (at >= 0) arrivedAs(note === null ? typed : [note, ...typed], blocks.slice(at + 1), yours, here);
    const target = [...out, ...[...inside.values()].flat()].find((line) => itemOf(line) === label);
    if (note !== null && item !== null && !here.has(note.name!)) {
      const same = item.children.find((child) => yours(child) && isNote(child.key) && noteText(child.key) === noteText(note.key));
      if (same !== undefined) here.set(note.name!, same.id);
    }
    const rest: Line[] = [];
    if (note !== null && !here.has(note.name!)) {
      const slot = target?.children.findIndex((child) => child.yours === undefined && BLANK_NOTES.includes(child.key)) ?? -1;
      if (slot < 0) rest.push(note);
      else target!.children[slot] = { ...asNote(note), children: target!.children[slot]!.children };
    }
    rest.push(...missing(typed));
    if (rest.length > 0) out.push(...(at >= 0 ? [] : [lead]), ...rest);
  }
  return { lines: out, inside };
}

function asNote(note: Line): Line {
  const blank = blankNote();
  const text = textOf({ type: "x", x: { rich_text: note.rich } });
  const start = text.indexOf(":") + 1;
  return { ...note, type: "paragraph", rich: [...blank.rich, ...cutRich(note.rich, start)], key: keyOf(blank.key + text.slice(start)) };
}
