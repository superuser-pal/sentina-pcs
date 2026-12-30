export const KEY_FACTS = "Key Facts";

export interface KeyFacts {
  facts: Record<string, string>;
  unread: string[];
  twice: Record<string, string[]>;
}

const BREAK = /[ \t\u00a0]+·[ \t\u00a0]*|·[ \t\u00a0]+|\s*[\r\n\u2028]+\s*/;
const OTHER_LETTERS = /[^\P{L}a-z]/u;

export const factLabel = (key: string): string => `${key[0]!.toUpperCase()}${key.slice(1).replaceAll("_", " ")}`;
export const factText = (value: unknown): string => String(value).trim();

function keyOf(label: string, known: ReadonlyMap<string, string>): string | undefined {
  const same = known.get(label.trim().toLowerCase());
  if (same !== undefined) return same;
  const plain = label.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const key = plain.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return OTHER_LETTERS.test(plain) || !/^[a-z]/.test(key) ? undefined : key;
}

function takeWhole(text: string, segment: string): { rest: string; found: boolean } {
  let rest = text;
  let found = false;
  for (let at = rest.indexOf(segment); at !== -1; at = rest.indexOf(segment, at + 1)) {
    const end = at + segment.length;
    if (!/(^|·|[\r\n])[ \t\u00a0]*$/.test(rest.slice(0, at)) || !/^\s*($|·|[\r\n])/.test(rest.slice(end))) continue;
    rest = `${rest.slice(0, at)} · ${rest.slice(end)}`;
    found = true;
  }
  return { rest, found };
}

function nameAndValue(segment: string, known: ReadonlyMap<string, string>): { key: string; value: string } | undefined {
  const spaced = segment.search(/:(\s|$)/);
  const tight = segment.indexOf(":");
  const tightKey = tight > 0 && tight !== spaced ? known.get(segment.slice(0, tight).trim().toLowerCase()) : undefined;
  const at = tightKey === undefined ? spaced : tight;
  if (at <= 0) return undefined;
  const key = tightKey ?? keyOf(segment.slice(0, at), known);
  const value = segment.slice(at + 1).trim();
  return key === undefined || (value === "" && ![...known.values()].includes(key)) ? undefined : { key, value };
}

export function readKeyFacts(text: unknown, written: readonly Readonly<Record<string, string>>[], fromTheBrain = false): KeyFacts {
  const read: KeyFacts = { facts: {}, unread: [], twice: {} };
  if (typeof text !== "string") return read;
  const ours = written.flatMap((facts) => Object.entries(facts));
  const known = new Map(ours.map(([key]) => [factLabel(key).toLowerCase(), key]));
  const add = (key: string, value: string): void => {
    if (value === "" && (Object.hasOwn(read.facts, key) || Object.hasOwn(read.twice, key))) return;
    if (read.facts[key] === "") delete read.facts[key];
    if (Object.hasOwn(read.twice, key)) { if (!read.twice[key]!.includes(value)) read.twice[key]!.push(value); return; }
    if (Object.hasOwn(read.facts, key) && read.facts[key] !== value) { read.twice[key] = [read.facts[key]!, value]; delete read.facts[key]; return; }
    read.facts[key] = value;
  };
  let left = text;
  const segments = ours.filter(([, value]) => BREAK.test(value)).map(([key, value]) => ({ key, value, segment: `${factLabel(key)}: ${value}` }));
  for (const { key, value, segment } of segments.sort((a, b) => b.segment.length - a.segment.length)) {
    const { rest, found } = takeWhole(left, segment);
    if (found) { left = rest; add(key, value); }
  }
  let last: string | undefined;
  for (const segment of left.split(BREAK).map((part) => part.trim()).filter((part) => part !== "" && part !== "·")) {
    const found = nameAndValue(segment, known);
    if (found !== undefined) { add(found.key, found.value); last = found.key; }
    else if (fromTheBrain && last !== undefined && Object.hasOwn(read.facts, last)) read.facts[last] = `${read.facts[last]} · ${segment}`;
    else read.unread.push(segment);
  }
  return read;
}

export const factTexts = (facts: Readonly<Record<string, unknown>>): Record<string, string> => Object.fromEntries(Object.entries(facts).map(([key, value]) => [key, factText(value)]));
