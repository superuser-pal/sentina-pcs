import assert from "node:assert/strict";
import { test } from "node:test";

import { ENGLISH, QUERY_STOPWORDS, queryTerms } from "../src/lib/query.ts";
import { SPANISH } from "../src/lib/spanish.ts";
import { wordCounter } from "../src/lib/word-counts.ts";
import { speedNotes } from "./speed-notes.ts";

const ALPHABET = [..."abcdefghijklmnopqrstuvwxyz"];
const EVERY_START = new Set([...ALPHABET, ..."0123456789"]);

function counted(text: string, starts: ReadonlySet<string> = EVERY_START): { total: number; words: string[] } {
  const words: string[] = [];
  const total = wordCounter({ terms: queryTerms, stopwords: QUERY_STOPWORDS, starts, seen: (term) => words.push(term) })([{ text, times: 1 }]);
  return { total, words };
}

function sameAsTerms(text: string): void {
  const terms = queryTerms(text);
  assert.deepEqual(counted(text), { total: terms.length, words: terms }, JSON.stringify(text));
}

test("every character splits, folds and joins words as the search's own word list does", () => {
  const AT_ONCE = 128;
  for (let first = 0; first < 0x110000; first += AT_ONCE) {
    const chars = Array.from({ length: AT_ONCE }, (_, index) => String.fromCodePoint(first + index));
    const apart = chars.filter((char) => queryTerms(`ax${char}`).every((term) => /^[a-z0-9]+$/.test(term)));
    sameAsTerms(apart.map((char) => `ax${char}yb ${char}cd`).join(" . "));
    if (apart.length < chars.length) for (const char of chars.filter((other) => !apart.includes(other)).slice(0, 4)) sameAsTerms(`ax${char}yb the ${char} cd`);
  }
});

test("whole texts give the same words, and one that weighs three times counts three times", () => {
  for (const text of [
    "", " ", "a", "ab", "The budget, the where and THE WHICH", "wheres whic x9 9 42", "Decisión: ¿CUÁNTO? Mañana ﬁnal ½ m² ™", "e\u0301xito a\u0301\u0301b \u0301x", "İstanbul K ſt ß æ", "\ud800ab\udc00cd 𝐁𝐮𝐝𝐠𝐞𝐭 😀ok",
    "東京の予算 budget", "ㅎㅏㄴ x", "a".repeat(400), `${"z".repeat(37)} of`,
  ]) sameAsTerms(text);
  for (const source of [...speedNotes(600).files.values()].slice(0, 200)) sameAsTerms(source);

  const seen: [string, number][] = [];
  const total = wordCounter({ terms: queryTerms, stopwords: QUERY_STOPWORDS, starts: EVERY_START, seen: (term, times) => seen.push([term, times]) })([{ text: "The budget", times: 3 }, { text: "予算", times: 2 }, { text: "price", times: 1 }]);
  assert.deepEqual([total, seen], [10, [["budget", 3], ["予", 2], ["算", 2], ["予算", 2], ["price", 1]]]);
});

test("a word is handed over only when it starts with a letter that was asked for, and is counted all the same", () => {
  assert.deepEqual(counted("budget price web Bill 2026", new Set(["b", "2"])), { total: 5, words: ["budget", "bill", "2026"] });
});

test("a word form starts as its word does, except after the letters its language names", () => {
  const written = new Set([...speedNotes(600).files.values()].flatMap(queryTerms));
  for (const a of ALPHABET) for (const b of ALPHABET) for (const c of ALPHABET) for (const d of ALPHABET) written.add(`${a}${b}${c}${d}`);
  for (const [name, { stem, startsMoved }] of Object.entries({ ENGLISH, SPANISH })) {
    const wrong = [...written].filter((word) => !startsMoved.includes(word[0]!) && stem(word)[0] !== word[0]);
    assert.deepEqual(wrong.slice(0, 5), [], name);
  }
  assert.equal(SPANISH.stem("uefa")[0], "o");
});
