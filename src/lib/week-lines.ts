import { inLanguage, LANGUAGES } from "../text/language.ts";
import { weeklyTexts } from "../text/weekly.ts";
import { flatBlocks, flatLines, itemOf, keyOf, linesOf, matched, nameOf, printOf, richOf, savedLine, textOf, type Block, type Line, type RichText, type SectionPlan } from "./brief-lines.ts";
import { isRecord } from "./input.ts";

export const ROW = "row";
const ITEM_LINE = /^- \[[ xX]\] [ACU]\d+ · /;
const TAG = /^<\/?details>$/;
const SUMMARY = /^<summary>(.*)<\/summary>$/;

type Whose = Pick<SectionPlan, "others" | "names">;
export interface FromEarlier { label: string; from: string; note: Line | null; typed: Line[] }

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

export const wordsOf = (lines: readonly Line[]): string => flatLines(lines).map(({ key }) => printOf(key)).join(" ");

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

export function asItStands(blocks: readonly Block[], own: Whose, opening: { old: string; new: string } | null): Line[] {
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
  return lines(blocks);
}

export function inPageOrder(target: readonly Line[], blocks: readonly Block[], own: Whose): Line[] {
  const { yours, there } = whose(own);
  const held = blocks.filter((block) => block.hasText);
  const ticked = new Map(flatBlocks(blocks).filter((block) => itemOf(block) !== null).map((block) => [itemOf(block)!, savedLine(block.raw, []).more.checked === true]));

  const lines = target.map((entry): Line => {
    const label = itemOf(entry);
    if (label === null) return entry;
    const block = held.find((each) => itemOf(each) === label && !yours(each)) ?? held.find((each) => itemOf(each) === label);
    if (block === undefined) return { ...entry, more: { checked: ticked.get(label) ?? false } };
    const note = block.children.find((child) => yours(child) && isNote(child.key));
    const children = entry.children.flatMap((child): Line[] => {
      if (child.type === "toggle") return block.children.some((each) => each.type === "toggle" && !yours(each)) ? [child] : [];
      return [note !== undefined && isNote(child.key) ? there(note, child) : child];
    });
    return yours(block) ? { ...there(block, entry), children } : { ...entry, children };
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
  return out;
}

export function typedOn(blocks: readonly Block[], own: Whose, label: string): Pick<FromEarlier, "note" | "typed"> {
  const { yours } = whose(own);
  const typed: Line[] = [];
  let note: Line | null = null;
  const mine = (block: Block): Line => ({ ...savedLine(block.raw, block.children.filter((child) => child.hasText && yours(child)).map(mine)), ...(itemOf(block) === null ? {} : { type: "paragraph", more: {} }), yours: "gone", name: `from:${block.id}` });
  const inside = (block: Block): void => {
    for (const child of block.children) {
      if (!child.hasText || !yours(child)) { inside(child); continue; }
      if (!isNote(child.key)) { typed.push(mine(child)); continue; }
      const line = mine(child);
      if (noteText(child.key) !== "" && note === null) note = { ...line, children: [] };
      else if (noteText(child.key) !== "") typed.push({ ...line, children: [] });
      typed.push(...line.children);
    }
  };
  const below = (at: number): void => {
    for (const block of blocks.slice(at + 1)) {
      if (!block.hasText) continue;
      if (!yours(block) || itemOf(block) !== null || leadOf(block.key) !== null) return;
      typed.push(mine(block));
    }
  };
  const item = flatBlocks(blocks).filter((block) => itemOf(block) === label).sort((a, b) => Number(yours(a)) - Number(yours(b)))[0];
  if (item !== undefined) {
    if (yours(item)) typed.push({ ...mine(item), children: [] });
    inside(item);
    if (blocks.includes(item)) below(blocks.indexOf(item));
  }
  for (const [at, block] of blocks.entries()) if (leadOf(block.key) === label) below(at);
  return { note, typed };
}

export function withEarlier(target: readonly Line[], earlier: readonly FromEarlier[], blocks: readonly Block[], own: Whose): Line[] {
  const { yours } = whose(own);
  const here = new Set(blocks.length === 0 ? [] : flatBlocks(blocks).filter(yours).map((block) => nameOf(own.names, block.id)));
  const out = [...target];
  for (const { label, from, note, typed } of earlier) {
    const rest = typed.filter(({ name }) => !here.has(name!));
    if (note !== null && !here.has(note.name!)) {
      const at = out.findIndex((line) => itemOf(line) === label);
      const slot = out[at]?.children.findIndex((child) => child.yours === undefined && BLANK_NOTES.includes(child.key)) ?? -1;
      if (slot < 0) rest.unshift(note);
      else {
        const blank = blankNote();
        const text = textOf({ type: "x", x: { rich_text: note.rich } });
        const start = text.indexOf(":") + 1;
        const rich = [...oneLine(`${blank.key}`).rich, ...cutRich(note.rich, start)];
        const own = { ...note, type: "paragraph", rich, key: keyOf(blank.key + text.slice(start)) };
        out[at] = { ...out[at]!, children: out[at]!.children.map((child, place) => place === slot ? own : child) };
      }
    }
    if (rest.length === 0) continue;
    const lead = { ...oneLine(weeklyTexts().item.carried(label, from)), yours: "gone" as const, name: `lead:${rest[0]!.name}` };
    out.push(lead, ...rest);
  }
  return out;
}
