import { readFileSync } from "node:fs";
import { parentPort, Worker, workerData } from "node:worker_threads";

export type FileRead = { text: string } | { error: string };

const READERS = 4;
export const FILES_WORTH_READERS = 2000;

function readOne(path: string): FileRead {
  try {
    return { text: readFileSync(path, "utf8") };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

function readInThread(paths: readonly string[]): Promise<FileRead[]> {
  return new Promise((resolve) => {
    let reader: Worker;
    try {
      reader = new Worker(new URL(import.meta.url), { workerData: { filesToRead: paths } });
    } catch {
      resolve(paths.map(readOne));
      return;
    }
    reader.once("message", resolve);
    reader.once("error", () => undefined);
    reader.once("exit", (code) => { if (code !== 0) resolve(paths.map(readOne)); });
  });
}

export async function readFiles(paths: readonly string[]): Promise<FileRead[]> {
  if (paths.length < FILES_WORTH_READERS) return paths.map(readOne);
  const share = Math.ceil(paths.length / READERS);
  return (await Promise.all(Array.from({ length: READERS }, (_, index) => readInThread(paths.slice(index * share, (index + 1) * share))))).flat();
}

const asked = (workerData as { filesToRead?: readonly string[] } | null)?.filesToRead;
if (asked !== undefined) parentPort?.postMessage(asked.map(readOne));
