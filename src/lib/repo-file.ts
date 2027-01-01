import { realpath, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";

import { BrainError } from "./errors.ts";
import { isUnder, requireRunOutput, type KeyRequest } from "./inputs-key.ts";
import { inputId } from "./inputs-ledger.ts";
import { changesToIngest } from "./repo-changes.ts";
import { blobAt, linkedRepos } from "./repos.ts";
import { inputFileTexts } from "../text/access.ts";

export interface RepoFileRequest extends KeyRequest { id: string; output: string; config: Record<string, unknown> }
export interface SavedRepoFile { output: string; name: string; bytes: number; key: string }

export async function saveRepoFile({ id, output, config, ...request }: RepoFileRequest): Promise<SavedRepoFile> {
  await requireRunOutput(output, request);
  for (const repo of linkedRepos(config)) {
    const changes = await changesToIngest(repo, request.home).catch(() => null);
    const same = changes?.files.filter(({ sha256 }) => inputId(`file:sha256:${sha256}`) === id) ?? [];
    const file = same.find(({ path }) => extname(path).toLowerCase() === extname(output).toLowerCase()) ?? same[0];
    if (changes === null || file === undefined) continue;
    const target = join(await realpath(dirname(output)), basename(output));
    if (isUnder(changes.path, target)) throw new BrainError("OUTSIDE_ROOT", inputFileTexts().repoOutput(output));
    const bytes = await blobAt(changes.path, changes.to, file.path);
    await writeFile(target, bytes, { flag: "wx", mode: 0o600 });
    return { output, name: file.path.split("/").at(-1)!, bytes: bytes.length, key: `file:sha256:${file.sha256}` };
  }
  throw new BrainError("UNKNOWN_ID", `No file that a linked repo's changes list has the input id ${id}`);
}
