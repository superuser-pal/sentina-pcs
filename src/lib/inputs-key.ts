import { realpath, stat } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";

import { BrainError } from "./errors.ts";
import { hashFile } from "./inputs-places.ts";
import { requireNewOutput } from "./plan-file.ts";
import { expandPath } from "./repos.ts";

export interface KeyRequest { root: string; home?: string; env: NodeJS.ProcessEnv }

export const inAJob = (env: NodeJS.ProcessEnv): boolean => (env.UB_RUN_JOB ?? "") !== "";

async function runFiles(env: NodeJS.ProcessEnv): Promise<string | null> {
  return (env.UB_RUN_FOLDER ?? "") === "" ? null : realpath(env.UB_RUN_FOLDER!).catch(() => null);
}

export async function isInRunFolder(real: string, env: NodeJS.ProcessEnv): Promise<boolean> {
  const files = await runFiles(env);
  return files !== null && isUnder(files, real);
}

export function isUnder(folder: string, path: string): boolean {
  const place = relative(folder, path);
  return place !== "" && !isAbsolute(place) && place.split(sep)[0] !== "..";
}

export async function requireDownloadPlace(given: string, real: string, { root, env }: KeyRequest): Promise<void> {
  if (inAJob(env)) {
    if (!await isInRunFolder(real, env)) throw new BrainError("OUTSIDE_ROOT", `${given} is not in this run's own folder, run_folder in brain status: it was not read`);
  } else if (isUnder(await realpath(root), real)) {
    throw new BrainError("OUTSIDE_ROOT", `${given} is in the brain: an attachment is downloaded outside it, and this file was not read`);
  }
}

export async function requireRunOutput(output: string, { root, env }: KeyRequest): Promise<void> {
  await requireNewOutput(output, root);
  if (!inAJob(env)) return;
  const folder = await realpath(dirname(output));
  if (folder !== await runFiles(env) && !await isInRunFolder(folder, env)) throw new BrainError("OUTSIDE_ROOT", `${output} is not in this run's own folder, run_folder in brain status: nothing was written`);
}

export async function realDownload(given: string, request: KeyRequest): Promise<string> {
  const unreadable = () => new BrainError("INPUT_UNREADABLE", `Cannot read the file ${given}`);
  const real = await realpath(resolve(expandPath(given, request.home))).catch(() => { throw unreadable(); });
  await requireDownloadPlace(given, real, request);
  if (!await stat(real).then((info) => info.isFile(), () => false)) throw unreadable();
  return real;
}

export async function keyOfDownload(given: string, request: KeyRequest): Promise<string> {
  const real = await realDownload(given, request);
  return `file:sha256:${await hashFile(real).catch(() => { throw new BrainError("INPUT_UNREADABLE", `Cannot read the file ${given}`); })}`;
}
