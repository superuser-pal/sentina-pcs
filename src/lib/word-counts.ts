import { hasCjk } from "./cjk.ts";

export interface WeightedText { text: string; times: number }

export interface Counting {
  terms: (text: string) => string[];
  stopwords: ReadonlySet<string>;
  starts: ReadonlySet<string>;
  seen: (term: string, times: number) => void;
}

const NOT_ASCII = /[^\0-\x7f]/gu;
const LETTERS = "abcdefghijklmnopqrstuvwxyz0123456789";
const PLACE = new Uint8Array(128);
for (const [index, letter] of [...LETTERS].entries()) PLACE[letter.charCodeAt(0)] = index + 1;

const CJK = Symbol("Chinese, Japanese or Korean");
const folds = new Map<string, string | typeof CJK>();

function foldOf(char: string): string | typeof CJK {
  let fold = folds.get(char);
  if (fold === undefined) {
    fold = hasCjk(char) ? CJK : char.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, " ");
    folds.set(char, fold);
  }
  return fold;
}

function plainLetters(text: string): string | null {
  let cjk = false;
  const plain = text.replace(NOT_ASCII, (char) => {
    const fold = foldOf(char);
    if (fold !== CJK) return fold;
    cjk = true;
    return "";
  });
  return cjk ? null : plain.toLowerCase();
}

function packed(word: string): number {
  let number = 0;
  for (const letter of word) number = number * (LETTERS.length + 1) + PLACE[letter.charCodeAt(0)]!;
  return number;
}

export function wordCounter({ terms, stopwords, starts, seen }: Counting): (texts: readonly WeightedText[]) => number {
  const left = new Set([...stopwords].map(packed));
  const longest = Math.max(...[...stopwords].map((word) => word.length));
  const lookedUp = Uint8Array.from(`\0${LETTERS}`, (letter) => (starts.has(letter) ? 1 : 0));

  const count = (plain: string, times: number): number => {
    let words = 0;
    let length = 0;
    let first = 0;
    let number = 0;
    for (let at = 0; at <= plain.length; at += 1) {
      const place = at === plain.length ? 0 : PLACE[plain.charCodeAt(at)]!;
      if (place !== 0) {
        if (length === 0) first = place;
        if (length < longest) number = number * (LETTERS.length + 1) + place;
        length += 1;
        continue;
      }
      if (length >= 2 && (length > longest || !left.has(number))) {
        words += 1;
        if (lookedUp[first] === 1) seen(plain.slice(at - length, at), times);
      }
      length = 0;
      number = 0;
    }
    return words * times;
  };

  return (texts) => {
    let total = 0;
    for (const { text, times } of texts) {
      const plain = plainLetters(text);
      if (plain !== null) { total += count(plain, times); continue; }
      const found = terms(text);
      for (const term of found) seen(term, times);
      total += found.length * times;
    }
    return total;
  };
}
