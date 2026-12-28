import { extname } from "node:path";

import { compareCodePoints } from "./notes.ts";
import { VERSION_WORDS } from "./spanish.ts";
import { staysEnglish } from "../text/language.ts";

export interface NamedFile { path: string; modified: number }
export interface Version { older_than: string; sure: boolean }

interface Mark { old: number; number: number[]; stage: number }
interface Read { file: NamedFile; document: string; title: string; mark: Mark; extension: string }

const NUMBER = /(?<![\p{L}\p{N}])(?:v|ver|version|rev)[ .]?(\d+(?:\.\d+)*)(?![\p{L}\p{N}])/gu;
const COUNTER = /\(\d+\)/gu;
const anyOf = (words: readonly string[]) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.join("|")})(?![\\p{L}\\p{N}])`, "gu");
const OLD = anyOf(VERSION_WORDS.old);
const DRAFT = anyOf(VERSION_WORDS.draft);
const FINAL = anyOf(VERSION_WORDS.final);
const COPY = anyOf(VERSION_WORDS.copy.map((copy) => staysEnglish(`${copy}(?: of| de)?`)));

const MARK_WORDS = Object.values(VERSION_WORDS).flat().join("|");
const IN_BRACKETS = new RegExp(`[([]\\s*(?:${MARK_WORDS})\\s*[)\\]]`, "gu");
const NUMBER_PLACE = "/";
const LAST_NUMBER = new RegExp(`${NUMBER_PLACE}(?: (?:${MARK_WORDS}))*$`, "u");

const DRAFT_STAGE = 0;
const PLAIN_STAGE = 1;
const FINAL_STAGE = 2;

const wordsOnly = (name: string): string => name.replace(/[^\p{L}\p{N}/]+/gu, " ").trim();
const surelyTitled = (name: string): string => wordsOnly(name.replace(COUNTER, " ").replace(IN_BRACKETS, " ").replace(NUMBER, NUMBER_PLACE)).replace(LAST_NUMBER, "").trim();

function readName(file: NamedFile): Read {
  const cut = file.path.lastIndexOf("/") + 1;
  const extension = extname(file.path).toLowerCase();
  let name = file.path.slice(cut, file.path.length - extension.length).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[_\s-]+/gu, " ");
  const title = surelyTitled(name);
  const take = (pattern: RegExp): string[] => {
    const found = [...name.matchAll(pattern)].map((match) => match[1] ?? match[0]);
    name = name.replace(pattern, " ");
    return found;
  };
  const number = (take(NUMBER).at(-1) ?? "").split(".").filter(Boolean).map(Number);
  const old = take(OLD).length > 0 ? 0 : 1;
  const draft = take(DRAFT).length > 0;
  const final = take(FINAL).length > 0;
  take(COPY);
  take(COUNTER);
  const document = wordsOnly(name);
  return {
    file, extension, title,
    document: document === "" ? "" : `${file.path.slice(0, cut)}\n${document}`,
    mark: { old, number: final && number.length === 0 ? [Number.POSITIVE_INFINITY] : number, stage: draft ? DRAFT_STAGE : final ? FINAL_STAGE : PLAIN_STAGE },
  };
}

function compareMarks(a: Mark, b: Mark): number {
  const parts = Math.max(a.number.length, b.number.length);
  const pairs = [[a.old, b.old], ...Array.from({ length: parts }, (_, at) => [a.number[at] ?? 0, b.number[at] ?? 0]), [a.stage, b.stage]] as Array<[number, number]>;
  const apart = pairs.find(([left, right]) => left !== right);
  return apart === undefined ? 0 : apart[0] < apart[1] ? -1 : 1;
}

export function versionsOf(files: readonly NamedFile[]): Map<string, Version> {
  const documents = new Map<string, Read[]>();
  for (const read of files.map(readName)) if (read.document !== "") documents.set(read.document, [...documents.get(read.document) ?? [], read]);
  const versions = new Map<string, Version>();
  for (const group of documents.values()) {
    const newest = [...group].sort((a, b) => compareMarks(b.mark, a.mark) || b.file.modified - a.file.modified || compareCodePoints(a.file.path, b.file.path))[0]!;
    for (const read of group) {
      if (read === newest) continue;
      const agrees = compareMarks(read.mark, newest.mark) < 0 && read.file.modified <= newest.file.modified;
      versions.set(read.file.path, { older_than: newest.file.path, sure: agrees && read.extension === newest.extension && read.title === newest.title });
    }
  }
  return versions;
}
