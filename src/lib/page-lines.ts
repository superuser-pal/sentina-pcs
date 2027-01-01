import { linesOf as briefLines, flatLines, keyOf, printOf } from "./brief-lines.ts";
import { formOf, keysPaired, rowSays } from "./page-form.ts";
import { lettersOf, linesOf } from "./row-body.ts";

export interface Unit {
  key: string;
  rows: string[];
  at: number;
  end: number;
  blank: boolean;
  indent: number;
  depth: number;
  says: boolean;
  tick: string;
  inToggle: boolean;
}
export interface Gap { units: Unit[]; before: number | null; after: number | null; reworded: boolean }
export interface Comparison { gaps: Gap[]; pairs: ReadonlyMap<number, number>; differs: boolean; unclear: boolean; ticked: boolean }

const FENCE = /^\s*(`{3,}|~{3,})/;
const TAGS_ONLY = /^\s*(?:<\/?[a-z][a-z-]*(?:\s[^>]*)?\/?>\s*)+$/i;
const TOGGLE_TAG = /^\s*<(\/?)details(?:\s[^>]*)?>\s*$/i;
const TICK = /^[\s>]*(?:[-*+]|\d+[.)])\s+\[([ xX])\]\s/;
const DIVIDER = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
const SIGNS = /^\s*(?:(?:[-*+]|\d+[.)]|>|#{1,6}|\[[ xX]\])(?=\s|$)\s*)+/;
const TOP_HEADING = /^#\s/;
const LIST = /^\s*(?:[-*+]|\d+[.)])\s/;

const indentOf = (row: string): number => /^\s*/.exec(row)![0].replaceAll("\t", "  ").length;
const splitAtBreaks = (row: string): string[] => row.split(/(`[^`]*`)/).reduce<string[]>((parts, piece, at) => {
  const [first = "", ...more] = at % 2 === 1 ? [piece] : piece.split(/<br\s*\/?>/i);
  return [...parts.slice(0, -1), `${parts.at(-1) ?? ""}${first}`, ...more];
}, [""]);

function keyFor(text: string): string {
  if (DIVIDER.test(text)) return "---";
  const shown = linesOf(text.replaceAll("<!--", "\\<!--"))[0] ?? "";
  return lettersOf(shown) || keyOf(shown.replace(SIGNS, "").replace(/[*_~`\\\u200b]/g, "")).replace(/^(?=.)/u, "·");
}

export function unitsOf(text: string): Unit[] {
  const rows = text.split("\n");
  const units: Unit[] = [];
  let blank = false;
  let toggles = 0;
  let open: number[] = [];
  const add = (key: string, at: number, end: number, more: Partial<Unit> = {}): void => {
    const indent = indentOf(rows[at]!);
    open = open.filter((outer) => outer < indent);
    units.push({ key, rows: rows.slice(at, end + 1), at, end, blank, indent, depth: open.length, says: true, tick: "", inToggle: toggles > 0, ...more });
    open.push(indent);
    blank = false;
  };
  for (let at = 0; at < rows.length; at += 1) {
    const row = rows[at]!;
    if (row.trim() === "") { blank = true; continue; }
    const fence = FENCE.exec(row)?.[1];
    if (fence !== undefined) {
      let end = at + 1;
      while (end < rows.length && !(rows[end]!.trim().startsWith(fence) && /^[`~]+$/.test(rows[end]!.trim()))) end += 1;
      end = Math.min(end, rows.length - 1);
      add(`\`\`\`${rows.slice(at + 1, end).map((line) => line.trim()).filter(Boolean).join("\n")}`, at, end);
      at = end;
      continue;
    }
    const toggle = TOGGLE_TAG.exec(row);
    if (toggle !== null) {
      if (toggle[1] !== "") toggles = Math.max(0, toggles - 1);
      add(toggle[1] === "" ? "<details>" : "</details>", at, at, { says: false, inToggle: true });
      if (toggle[1] === "") toggles += 1;
      continue;
    }
    if (TAGS_ONLY.test(row)) continue;
    for (const piece of splitAtBreaks(row)) {
      const key = keyFor(piece);
      if (key !== "") add(key, at, at, { tick: TICK.exec(row)?.[1]?.toLowerCase() ?? "" });
    }
  }
  return units;
}

const lettersIn = (units: readonly Unit[]): string => units.map((unit) => unit.key).join("");
const pairsOf = (page: readonly Unit[], base: readonly Unit[]): Array<[number, number]> | null => keysPaired(page.map((unit) => unit.key), base.map((unit) => unit.key));

export function saidBy(units: readonly Unit[]): string[] {
  let before = 0;
  return units.map((unit, index) => {
    before = index > 0 && units[index - 1]!.at === unit.at ? before + 1 : 0;
    const said = formOf(unit.rows.join("\n"), "brain").map(rowSays);
    return said[before] ?? "";
  });
}

export function compareExactly(page: readonly Unit[], sent: readonly Unit[]): Comparison | null {
  const exact = (units: readonly Unit[]): Unit[] => { const said = saidBy(units); return units.map((unit, index) => (unit.says ? { ...unit, key: said[index]! } : unit)); };
  const own = exact(page);
  const compared = compareLines(own, exact(sent));
  if (compared === null) return null;
  const back = new Map(own.map((unit, index) => [unit, page[index]!]));
  return { ...compared, gaps: compared.gaps.map((gap) => ({ ...gap, units: gap.units.map((unit) => back.get(unit)!) })) };
}

export function compareLines(page: readonly Unit[], sent: readonly Unit[]): Comparison | null {
  const first = sent[0];
  const titled = first !== undefined && TOP_HEADING.test(first.rows[0]!) && page[0]?.key !== first.key && !(page[0] !== undefined && TOP_HEADING.test(page[0].rows[0]!));
  const shift = titled ? 1 : 0;
  const base = sent.slice(shift);
  const pairs = pairsOf(page, base);
  if (pairs === null) return null;
  const paired = new Map(pairs);
  const gone = new Map<string, number>();
  const kept = new Set(pairs.map(([, j]) => j));
  base.forEach((unit, at) => { if (!kept.has(at)) gone.set(unit.key, (gone.get(unit.key) ?? 0) + 1); });
  const out: Comparison = { gaps: [], pairs: new Map(pairs.map(([i, j]) => [i, j + shift])), differs: false, unclear: false, ticked: pairs.some(([i, j]) => page[i]!.tick !== base[j]!.tick) };
  let from = 0; let next = 0;
  for (const [i, j] of [...pairs, [page.length, base.length] as [number, number]]) {
    const missing = base.slice(next, j);
    const held = page.slice(from, i);
    if (missing.length > 0) out.differs = true;
    if (held.length > 0 && !(missing.length > 0 && lettersIn(missing) === lettersIn(held))) {
      const units = held.filter((unit) => {
        const moved = gone.get(unit.key) ?? 0;
        if (moved > 0) { gone.set(unit.key, moved - 1); out.differs = true; }
        return moved === 0;
      });
      const reworded = missing.length > 0;
      if (reworded && units.length > missing.length) out.unclear = true;
      if (units.some((unit) => unit.says)) out.gaps.push({ units, before: from === 0 ? null : from - 1, after: i < page.length && paired.has(i) ? i : null, reworded });
    }
    from = i + 1; next = j + 1;
  }
  return out;
}

export function wordOf(unit: Unit): string {
  const links = flatLines(briefLines(unit.rows.join("\n"))).flatMap((line) => line.links);
  return printOf([unit.key, ...links].join("\n"));
}

const needsBlank = (above: Unit, below: Unit): boolean => !(LIST.test(above.rows[0]!) && LIST.test(below.rows[0]!)) && !(above.inToggle && below.inToggle);

function shifted(units: readonly Unit[], by: number): Unit[] {
  const row = (text: string): string => (by >= 0 || text === "" ? `${text === "" ? "" : " ".repeat(Math.max(by, 0))}${text}` : text.slice(Math.min(-by, indentOf(text))));
  return by === 0 ? [...units] : units.map((unit) => ({ ...unit, indent: unit.indent + by, rows: unit.rows.map(row) }));
}

function notIn(units: readonly Unit[], there: string[]): Unit[] {
  const said = saidBy(units);
  return units.filter((unit, index) => {
    const found = unit.says ? there.indexOf(said[index]!) : -1;
    if (found >= 0) there.splice(found, 1);
    return found < 0;
  });
}

export function newIn(target: readonly Unit[], base: readonly Unit[], gaps: readonly Gap[]): Unit[] {
  const known = new Set((pairsOf(base, target) ?? []).map(([, index]) => index));
  const fresh = saidBy(target).filter((_, index) => !known.has(index));
  return gaps.flatMap((gap) => notIn(gap.units, fresh)).filter((unit) => unit.says);
}

export function withLines(text: string, target: readonly Unit[], base: readonly Unit[], page: readonly Unit[], compared: Comparison, gaps: readonly Gap[], heading: string): string {
  const rows = text.split("\n");
  const held = new Map(pairsOf(base, target) ?? []);
  const known = new Set(held.values());
  const fresh = saidBy(target).filter((_, at) => !known.has(at));
  const inserts = new Map<number, string[]>();
  const left: Unit[] = [];
  const at = (index: number | null): number | undefined => (index === null ? undefined : held.get(compared.pairs.get(index) ?? -1));
  for (const gap of gaps) {
    let units = notIn(gap.units, fresh);
    if (!units.some((unit) => unit.says)) continue;
    const lowest = Math.min(...units.map((unit) => unit.indent));
    const above = at(gap.before);
    const below = at(gap.after);
    const sameDepth = (index: number | null, found: number | undefined): boolean => found !== undefined && index !== null && target[found]!.depth === page[index]!.depth;
    let place: number | undefined;
    if (sameDepth(gap.before, above)) {
      place = above! + 1;
      units = shifted(units, target[above!]!.indent - page[gap.before!]!.indent);
      if (target[above!]!.key !== "<details>") while (place < target.length && target[place]!.indent > units[0]!.indent && !target[place]!.key.endsWith("details>")) place += 1;
      while (place < target.length && target[place]!.at === target[place - 1]!.at) place += 1;
    } else if (lowest === 0 && sameDepth(gap.after, below) && target[below!]!.depth === 0) place = below!;
    if (place === undefined) { left.push(...shifted(units, -lowest)); continue; }
    const [prior, later] = [target[place - 1], target[place]];
    const block: string[] = [];
    units.forEach((unit, index) => {
      const between = index > 0 ? unit.blank : prior !== undefined && (gap.before !== null && place === above! + 1 ? unit.blank : needsBlank(prior, unit));
      if (between) block.push("");
      block.push(...unit.rows);
    });
    const next = gap.after === null ? undefined : page[gap.after];
    if (later !== undefined && (place === below && next !== undefined ? next.blank : needsBlank(units.at(-1)!, later))) block.push("");
    const row = prior === undefined ? later?.at ?? rows.length : prior.end + 1;
    inserts.set(row, [...(inserts.get(row) ?? []), ...block]);
  }
  const out: string[] = [];
  for (let row = 0; row <= rows.length; row += 1) {
    const more = inserts.get(row);
    if (more !== undefined) {
      out.push(...more);
      if (more.at(-1) === "") while (row < rows.length - 1 && rows[row]!.trim() === "") row += 1;
    }
    if (row < rows.length) out.push(rows[row]!);
  }
  const body = out.join("\n");
  if (left.length === 0) return body;
  const tail = left.flatMap((unit, index) => [...(index > 0 && (unit.blank || needsBlank(left[index - 1]!, unit)) ? [""] : []), ...unit.rows]);
  return `${body.replace(/\s+$/, "")}${body.trim() === "" ? "" : "\n\n"}## ${heading}\n\n${tail.join("\n")}\n`;
}
