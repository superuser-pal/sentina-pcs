import { lstat, realpath, stat, writeFile } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, join, resolve } from "node:path";

import { answerWait } from "./bounded.ts";
import { ask, FolderUnread, queuedFiles, realFolderWithin } from "./drop-folder.ts";
import { BrainError } from "./errors.ts";
import { CONVERTED_KINDS, type NoText } from "./folder-look.ts";
import { inAJob, isUnder, realDownload, requireRunOutput, type KeyRequest } from "./inputs-key.ts";
import { inputId } from "./inputs-ledger.ts";
import { convert, converterLine, findMarkitdown } from "./markitdown.ts";
import { expandPath } from "./repos.ts";
import { folderNoAnswer } from "./unreadable.ts";
import { wordCount } from "./weekly-record.ts";
import { staysEnglish } from "../text/language.ts";

export const MOST_FILE_BYTES = 50 * 1024 * 1024;
export const MOST_TEXT_CHARACTERS = 10_000_000;
export const CONVERSION_MS = 100_000;

export interface TextRequest extends KeyRequest { folder: string | null; mostBytes?: number; mostCharacters?: number }
export type FileText = { output: string; converter: string; words: number } | { output: null; why: Exclude<NoText, "secret"> };

const KINDS = new Set([...CONVERTED_KINDS, ".csv"]);
const QUEUES = [".", "meetings"];
const isConverted = (path: string): boolean => KINDS.has(extname(path).toLowerCase());

const INPUT_ID = /^inp-[0-9a-f]{12}$/;

async function queuedName(id: string, { folder, env }: TextRequest): Promise<string> {
  for (const queue of folder === null ? [] : QUEUES) {
    const files = await queuedFiles(join(folder!, queue), [], answerWait(env), env).catch((error: unknown) => {
      if (error instanceof FolderUnread && error.why === "missing") return [];
      throw error instanceof FolderUnread && error.why === "no-answer" ? folderNoAnswer(folder!) : new BrainError("INPUT_UNREADABLE", `Cannot read ${folder}`);
    });
    const named = files.filter(({ hash }) => inputId(`file:sha256:${hash}`) === id);
    const file = named.find(({ name }) => isConverted(name)) ?? named[0];
    if (file !== undefined) return join(queue, file.name);
  }
  throw new BrainError("UNKNOWN_ID", `No file of the drop folder has the input id ${id}`);
}

async function queuedPlace(given: string, path: string, { folder, env }: TextRequest): Promise<string> {
  const outside = () => new BrainError("OUTSIDE_ROOT", `${given} is not in this run's own folder, nor at the top level of the drop folder or of its meetings/: it was not read`);
  if (folder === null) throw outside();
  const drop = await realFolderWithin(folder, answerWait(env), env).catch((error: unknown) => {
    if (error instanceof FolderUnread && error.why === "no-answer") throw folderNoAnswer(folder);
    throw new BrainError("INPUT_UNREADABLE", `Cannot read ${folder}`);
  });
  const asked = resolve(drop, path);
  const parent = await realpath(dirname(asked)).catch(() => null);
  if (parent === null || !QUEUES.some((queue) => join(drop, queue) === parent)) throw outside();
  const file = join(parent, basename(asked));
  if (await lstat(file).then((info) => info.isSymbolicLink(), () => false)) throw outside();
  return file;
}

async function placeToRead(given: string, request: TextRequest): Promise<string> {
  const { env, folder, root } = request;
  const path = expandPath(given, request.home);
  if (!inAJob(env)) return realDownload(isAbsolute(path) ? path : resolve(folder ?? root, path), request);
  const runFolder = env.UB_RUN_FOLDER ?? "";
  const places = runFolder === "" ? [] : [runFolder, await realpath(runFolder).catch(() => runFolder)];
  return isAbsolute(path) && places.some((place) => isUnder(place, resolve(path))) ? realDownload(path, request) : queuedPlace(given, path, request);
}

async function opens(path: string, env: NodeJS.ProcessEnv): Promise<"no-answer" | "not-here" | "cannot-read" | null> {
  try {
    const lines = await ask(["first", path], answerWait(env), env);
    return lines.some((line) => line.elsewhere !== undefined) ? "not-here" : null;
  } catch (error) {
    if (error instanceof FolderUnread && error.why === "missing") throw new BrainError("INPUT_UNREADABLE", `There is no ${path}`);
    return error instanceof FolderUnread && error.why === "no-answer" ? "no-answer" : "cannot-read";
  }
}

export async function saveTextOf(asked: string, output: string, request: TextRequest): Promise<FileText> {
  const { env, home, mostBytes = MOST_FILE_BYTES, mostCharacters = MOST_TEXT_CHARACTERS } = request;
  await requireRunOutput(output, request);
  const none = (why: Exclude<NoText, "secret">): FileText => ({ output: null, why });
  const given = INPUT_ID.test(asked) ? await queuedName(asked, request) : asked;
  if (!isConverted(given)) {
    const message = staysEnglish(`${given} isn't a kind that is converted (${[...KINDS].join(", ")}): read a text file or a picture as it is`);
    throw new BrainError("INPUT_INVALID", message, [{ pointer: "", message }]);
  }
  const path = await placeToRead(given, request);
  const held = await opens(path, env);
  if (held !== null) return none(held);
  const info = await stat(path);
  if (!info.isFile()) throw new BrainError("INPUT_UNREADABLE", `${given} is not a file`);
  if (info.size > mostBytes) return none("too-large");
  const program = await findMarkitdown(env, home);
  const waitMs = (env.UB_FOLDER_WAIT_MS ?? "") === "" ? CONVERSION_MS : answerWait(env);
  const converted = await convert(path, program, env, { waitMs, mostCharacters });
  if (typeof converted === "string") return none(converted);
  const words = wordCount(converted.text);
  if (words === 0 || converted.text.includes("\0")) return none("no-text");
  const converter = await converterLine(program!, env);
  await writeFile(output, converted.text, { flag: "wx", mode: 0o600 });
  return { output, converter, words };
}
