import { realpath, stat } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";

import { BrainError } from "./errors.ts";
import { hashFile } from "./inputs-places.ts";
import { expandPath } from "./repos.ts";

export interface KeyRequest { root: string; home?: string; env: NodeJS.ProcessEnv }

function isUnder(folder: string, path: string): boolean {
  const place = relative(folder, path);
  return place !== "" && !isAbsolute(place) && place.split(sep)[0] !== "..";
}

async function requireDownloadPlace(given: string, real: string, { root, env }: KeyRequest): Promise<void> {
  if ((env.UB_RUN_JOB ?? "") !== "") {
    const files = await realpath(env.UB_RUN_FOLDER ?? "").catch(() => null);
    if (files === null || !isUnder(files, real)) throw new BrainError("OUTSIDE_ROOT", `${given} is not in this run's own folder, run_folder in brain status: it was not read`);
  } else if (isUnder(await realpath(root), real)) {
    throw new BrainError("OUTSIDE_ROOT", `${given} is in the brain: an attachment is downloaded outside it, and this file was not read`);
  }
}

export async function keyOfDownload(given: string, request: KeyRequest): Promise<string> {
  const unreadable = () => new BrainError("INPUT_UNREADABLE", `Cannot read the file ${given}`);
  const real = await realpath(resolve(expandPath(given, request.home))).catch(() => { throw unreadable(); });
  await requireDownloadPlace(given, real, request);
  if (!await stat(real).then((info) => info.isFile(), () => false)) throw unreadable();
  return `file:sha256:${await hashFile(real).catch(() => { throw unreadable(); })}`;
}
