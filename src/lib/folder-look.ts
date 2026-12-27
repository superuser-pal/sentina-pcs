import { realpathSync } from "node:fs";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";

import { answerWait, NoAnswer, runBounded } from "./bounded.ts";
import { ask, FolderUnread, type Line } from "./drop-folder.ts";
import { BrainError } from "./errors.ts";
import { versionsOf } from "./file-versions.ts";
import { inputId } from "./inputs-ledger.ts";
import { compareCodePoints } from "./notes.ts";
import { expandPath } from "./repos.ts";
import { logLinesOf } from "./runs.ts";
import { findSecrets } from "./secret-rules.ts";
import { formatTimestamp } from "./time.ts";
import { folderNoAnswer } from "./unreadable.ts";
import { staysEnglish } from "../text/language.ts";

export const FIRST_PART = 2_000;
export const FIRST_FILES = 10;
export const LEFT_OUT_OP = "left-out";
const SECRET_LOOKAHEAD = 1_000;
const MOST_HASHED = 1_000;
const MOST_LISTED = 200;
const MOST_ARGUMENT_CHARACTERS = 20_000;

const TEXT_KINDS = new Set([".txt", ".md", ".csv", ".vtt", ".srt"]);
const CONVERTED_KINDS = new Set([".pdf", ".docx", ".pptx", ".xlsx", ".xls", ".html", ".htm", ".msg", ".epub"]);
const PICTURES = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp"]);

export interface LookedFile {
  id?: string;
  path: string;
  size: number;
  modified: string;
  same_as?: string;
  older_than?: string;
  sure?: boolean;
  cannot_read?: true;
  left_before?: true;
}

export interface Looked {
  from: string | null;
  files: LookedFile[];
  not_here: string[];
  in_brain: number;
  left_before: number;
  more: number;
  links: number;
  not_opened: Array<{ path: string; why: "repo" | "not-allowed" | "unreadable" }>;
}

export type NoText = "secret" | "no-text" | "cannot-read" | "no-converter" | "not-here" | "no-answer";
export interface FirstPart { path: string; text: string | null; cut: boolean; why?: NoText }

export interface LookRequest {
  root: string;
  given: readonly string[];
  home?: string;
  env: NodeJS.ProcessEnv;
  again: boolean;
  inBrain: (key: string) => boolean;
}

interface Seen { path: string; size: number; modified: number; hash: string }

const isInside = (path: string, folder: string): boolean => {
  const way = relative(folder, path);
  return way === "" || (way !== ".." && !way.startsWith(`..${sep}`) && !isAbsolute(way));
};
const kindOf = (path: string): string => extname(path).toLowerCase();
const canRead = (path: string): boolean => [TEXT_KINDS, CONVERTED_KINDS, PICTURES].some((kinds) => kinds.has(kindOf(path)));
const invalid = (message: string): BrainError => new BrainError("INPUT_INVALID", message, [{ pointer: "", message }]);
const placeOf = (path: string, home?: string): string => resolve(expandPath(path, home));

function realPlace(path: string): string {
  try { return realpathSync.native(path); } catch { return path; }
}

function batchesOf(paths: readonly string[]): string[][] {
  const batches: string[][] = [];
  let characters = Number.POSITIVE_INFINITY;
  for (const path of paths) {
    if (characters + path.length > MOST_ARGUMENT_CHARACTERS) { batches.push([]); characters = 0; }
    batches.at(-1)!.push(path);
    characters += path.length;
  }
  return batches;
}

async function walkOver(places: readonly string[], env: NodeJS.ProcessEnv): Promise<Line[]> {
  const lines: Line[] = [];
  try {
    return await ask(["walk", ...places], answerWait(env), env, lines);
  } catch (error) {
    const place = String(lines.filter((line) => line.asking !== undefined).at(-1)?.asking ?? places[0]);
    const why = error instanceof FolderUnread ? error.why : "unreadable";
    if (why === "no-answer") throw folderNoAnswer(place);
    throw new BrainError("INPUT_UNREADABLE", why === "missing" ? `There is no ${place}` : `The computer didn't let brain open ${place}`);
  }
}

async function hashesOf(paths: readonly string[], env: NodeJS.ProcessEnv): Promise<{ hashes: Map<string, string | null>; stuck: boolean }> {
  const lines: Line[] = [];
  let stuck = false;
  for (const batch of batchesOf(paths)) {
    try {
      await ask(["hash-each", ...batch], answerWait(env), env, lines);
    } catch {
      stuck = true;
      break;
    }
  }
  return { hashes: new Map(lines.filter((line) => line.hashed !== undefined).map((line) => [String(line.hashed), line.hash as string | null])), stuck };
}

export async function leftOutIds(root: string): Promise<Set<string>> {
  return new Set((await logLinesOf(root, LEFT_OUT_OP)).flatMap((line) => (line.pairs.ids ?? "").split(",").filter(Boolean)));
}

export async function lookAt(request: LookRequest): Promise<Looked> {
  const { root, env, again } = request;
  const places = [...new Set(request.given.map((path) => placeOf(path, request.home)))];
  const brain = realPlace(root);
  for (const place of places) if (isInside(realPlace(place), brain)) throw invalid(staysEnglish(`${place} is in the brain: look at the folder your own files are in`));
  const lines = await walkOver(places, env);
  if (lines.some((line) => line.too_many === true)) throw invalid(staysEnglish("This holds more than 20,000 files: name a smaller folder"));

  const from = places.length === 1 && lines.some((line) => line.folder === true) ? places[0]! : null;
  const shown = (path: string): string => (from === null ? path : relative(from, path).split(sep).join("/"));
  const walked = new Map(lines.filter((line) => line.file !== undefined).map((line) => [String(line.file), { path: String(line.file), size: line.size as number, modified: line.modified as number }]));
  const newest = [...walked.values()].sort((a, b) => b.modified - a.modified || compareCodePoints(a.path, b.path));
  const compared = newest.slice(0, MOST_HASHED);
  const { hashes, stuck } = await hashesOf(compared.map((file) => file.path), env);
  const silent = stuck ? compared.filter((file) => !hashes.has(file.path)).map((file) => file.path) : [];
  const unread = compared.filter((file) => hashes.get(file.path) === null).map((file) => file.path);
  const seen: Seen[] = compared.flatMap((file) => { const hash = hashes.get(file.path); return typeof hash === "string" ? [{ ...file, hash }] : []; });

  const originals = new Map<string, Seen>();
  for (const file of [...seen].sort((a, b) => baseLength(a.path) - baseLength(b.path) || compareCodePoints(a.path, b.path))) if (!originals.has(file.hash)) originals.set(file.hash, file);
  const versions = versionsOf([...originals.values()].map((file) => ({ path: file.path.split(sep).join("/"), modified: file.modified })));
  const left = await leftOutIds(root);
  const meetings = new Set((await logLinesOf(root, "meeting-file")).map((line) => line.pairs.hash));
  const files: LookedFile[] = [];
  let inBrain = 0;
  let leftBefore = 0;
  for (const file of seen) {
    const key = `file:sha256:${file.hash}`;
    const id = inputId(key);
    if (request.inBrain(key) || meetings.has(key.slice("file:".length))) { inBrain += 1; continue; }
    if (left.has(id)) leftBefore += 1;
    if (left.has(id) && !again) continue;
    const original = originals.get(file.hash)!;
    const version = original === file ? versions.get(file.path.split(sep).join("/")) : undefined;
    files.push({
      ...(original === file ? { id } : {}), path: shown(file.path), size: file.size, modified: formatTimestamp(new Date(file.modified)),
      ...(original === file ? {} : { same_as: shown(original.path) }),
      ...(version === undefined ? {} : { older_than: shown(version.older_than), sure: version.sure }),
      ...(canRead(file.path) ? {} : { cannot_read: true as const }),
      ...(left.has(id) ? { left_before: true as const } : {}),
    });
  }
  return {
    from,
    files: files.slice(0, MOST_LISTED),
    not_here: [...new Set([...lines.filter((line) => line.elsewhere !== undefined).map((line) => String(line.elsewhere)), ...silent])].map(shown).sort(compareCodePoints),
    in_brain: inBrain,
    left_before: again ? 0 : leftBefore,
    more: Math.max(0, files.length - MOST_LISTED) + newest.length - compared.length,
    links: lines.filter((line) => line.link !== undefined).length,
    not_opened: [
      ...lines.filter((line) => line.closed !== undefined).map((line) => ({ path: shown(String(line.closed)), why: line.code === "repo" ? "repo" as const : line.code === "EPERM" || line.code === "EACCES" ? "not-allowed" as const : "unreadable" as const })),
      ...unread.map((path) => ({ path: shown(path), why: "unreadable" as const })),
    ],
  };
}

const baseLength = (path: string): number => path.length - path.lastIndexOf(sep);

export async function firstPartOf(given: string, { home, env }: Pick<LookRequest, "home" | "env">): Promise<FirstPart> {
  const path = placeOf(given, home);
  const none = (why: NoText): FirstPart => ({ path: given, text: null, cut: false, why });
  const plain = TEXT_KINDS.has(kindOf(path));
  let lines: Line[];
  try {
    lines = await ask(["first", path, ...(plain ? ["text"] : [])], answerWait(env), env);
  } catch (error) {
    if (error instanceof FolderUnread && error.why === "missing") throw new BrainError("INPUT_UNREADABLE", `There is no ${given}`);
    return none(error instanceof FolderUnread && error.why === "no-answer" ? "no-answer" : "cannot-read");
  }
  if (lines.some((line) => line.elsewhere !== undefined)) return none("not-here");
  if (PICTURES.has(kindOf(path))) return none("no-text");
  if (!plain && !CONVERTED_KINDS.has(kindOf(path))) return none("cannot-read");
  if (!plain) {
    const converted = await convert(path, env);
    return typeof converted === "string" ? none(converted) : partOf(given, converted.text, true);
  }
  const read = lines.find((line) => typeof line.first === "string")!;
  return partOf(given, decode(Buffer.from(String(read.first), "base64")), read.whole === true);
}

function decode(bytes: Buffer): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  return new TextDecoder("utf-8").decode(bytes, { stream: true });
}

async function convert(path: string, env: NodeJS.ProcessEnv): Promise<{ text: string } | NoText> {
  try {
    const { code, stdout } = await runBounded("markitdown", [path], answerWait(env), { ...process.env, ...env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" });
    return code === 0 ? { text: stdout } : "cannot-read";
  } catch (error) {
    if (error instanceof NoAnswer) return "no-answer";
    return (error as NodeJS.ErrnoException).code === "ENOENT" ? "no-converter" : "cannot-read";
  }
}

function partOf(path: string, text: string, whole: boolean): FirstPart {
  const characters = [...text.trimStart()];
  const none = (why: NoText): FirstPart => ({ path, text: null, cut: false, why });
  if (characters.length === 0 || characters.includes("\0")) return none("no-text");
  const window = characters.slice(0, FIRST_PART + SECRET_LOOKAHEAD).join("");
  if ([window, window.replaceAll("\\", "")].some((shown) => findSecrets(shown).length > 0)) return none("secret");
  return { path, text: characters.slice(0, FIRST_PART).join(""), cut: characters.length > FIRST_PART || !whole };
}
