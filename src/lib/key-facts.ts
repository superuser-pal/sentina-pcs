export const KEY_FACTS = "Key Facts";

export interface KeyFacts {
  facts: Record<string, string>;
  unread: string[];
  cut: string[];
  twice: Record<string, string[]>;
}

const BREAK = /[ \t\u00a0]+·[ \t\u00a0]*|·[ \t\u00a0]+|\s*[\r\n\u2028]+\s*/;
const MARK = "\ue000";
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

function takeWhole(text: string, segment: string, mark: string): string {
  let rest = text;
  for (let at = rest.indexOf(segment); at !== -1; at = rest.indexOf(segment, at + 1)) {
    const end = at + segment.length;
    if (!/(^|·|[\r\n])[ \t\u00a0]*$/.test(rest.slice(0, at)) || !/^\s*($|·|[\r\n])/.test(rest.slice(end))) continue;
    rest = `${rest.slice(0, at)} · ${mark} · ${rest.slice(end)}`;
  }
  return rest;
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
  const read: KeyFacts = { facts: {}, unread: [], cut: [], twice: {} };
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
  const whole = ours.filter(([, value]) => BREAK.test(value)).map(([key, value]) => ({ key, value, segment: `${factLabel(key)}: ${value}` })).sort((a, b) => b.segment.length - a.segment.length);
  whole.forEach(({ segment }, index) => { left = takeWhole(left, segment, `${MARK}${index}${MARK}`); });
  const parts = left.split(BREAK).map((part) => part.trim()).filter((part) => part !== "" && part !== "·").map((part) => {
    const taken = part.startsWith(MARK) && part.endsWith(MARK) ? whole[Number(part.slice(1, -1))] : undefined;
    return taken === undefined ? { text: part, fact: nameAndValue(part, known) } : { text: taken.segment, fact: { key: taken.key, value: taken.value } };
  });
  const names = new Set(known.values());
  const mayBeCut = ({ key, value }: { key: string; value: string }): boolean => !fromTheBrain && whole.some((entry) => entry.key === key && entry.value.split(BREAK).slice(1).some((part) => nameAndValue(part, known) !== undefined)) && !ours.some(([name, held]) => name === key && held === value);
  for (let at = 0; at < parts.length;) {
    const { text: first, fact } = parts[at++]!;
    if (fact === undefined) { read.unread.push(first); continue; }
    const cut = mayBeCut(fact);
    const rest: string[] = [];
    for (let next = parts[at]; next !== undefined && (next.fact === undefined || (cut && !names.has(next.fact.key))); next = parts[at]) { rest.push(next.text); at += 1; }
    if (rest.length === 0) add(fact.key, fact.value);
    else if (fromTheBrain) add(fact.key, [fact.value, ...rest].join(" · "));
    else { read.unread.push([first, ...rest].join(" · ")); read.cut.push(fact.key); }
  }
  for (const key of new Set(read.cut)) {
    if (!Object.hasOwn(read.facts, key)) continue;
    read.unread.push(`${factLabel(key)}: ${read.facts[key]}`);
    delete read.facts[key];
  }
  return read;
}

export const factTexts = (facts: Readonly<Record<string, unknown>>): Record<string, string> => Object.fromEntries(Object.entries(facts).map(([key, value]) => [key, factText(value)]));
