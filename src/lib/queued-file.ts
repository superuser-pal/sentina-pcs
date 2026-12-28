import { join } from "node:path";

import { answerWait } from "./bounded.ts";
import { FolderUnread, queuedFiles } from "./drop-folder.ts";
import { BrainError } from "./errors.ts";
import { inputId } from "./inputs-ledger.ts";
import { folderNoAnswer } from "./unreadable.ts";

export async function queuedName(id: string, queues: readonly string[], { folder, env }: { folder: string | null; env: NodeJS.ProcessEnv }, prefers: (name: string) => boolean = () => true): Promise<string> {
  for (const queue of folder === null ? [] : queues) {
    const files = await queuedFiles(join(folder!, queue), [], answerWait(env), env).catch((error: unknown) => {
      if (error instanceof FolderUnread && error.why === "missing") return [];
      throw error instanceof FolderUnread && error.why === "no-answer" ? folderNoAnswer(folder!) : new BrainError("INPUT_UNREADABLE", `Cannot read ${folder}`);
    });
    const named = files.filter(({ hash }) => inputId(`file:sha256:${hash}`) === id);
    const file = named.find(({ name }) => prefers(name)) ?? named[0];
    if (file !== undefined) return join(queue, file.name);
  }
  throw new BrainError("UNKNOWN_ID", `No file of the drop folder has the input id ${id}`);
}
