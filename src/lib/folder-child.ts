import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { open, readdir, realpath, stat } from "node:fs/promises";
import { join } from "node:path";

const BEAT_MS = 1_000;
const MOST_FILES = 20_000;
const ELSEWHERE_FROM_BYTES = 1_024;
const FIRST_BYTES = 16_384;
const ICLOUD_STAND_IN = /^\.(.+)\.icloud$/;

const say = (line: Record<string, unknown>) => { process.stdout.write(`${JSON.stringify(line)}\n`); };
const codeOf = (error: unknown): string => String((error as NodeJS.ErrnoException).code ?? "UNKNOWN");

async function hashOf(path: string): Promise<string> {
  const hash = createHash("sha256");
  let beat = Date.now();
  for await (const chunk of createReadStream(path)) {
    hash.update(chunk as Buffer);
    if (Date.now() - beat < BEAT_MS) continue;
    beat = Date.now();
    say({ beat: true });
  }
  return hash.digest("hex");
}

async function look(folder: string, read: boolean, inside: string): Promise<void> {
  say({ real: await realpath(folder), directory: (await stat(folder)).isDirectory() });
  if (inside !== "") {
    say(await readdir(join(folder, inside)).then((names) => ({ names }), (error: unknown) => codeOf(error) === "ENOENT" ? { names: [] } : { names: null, unread: codeOf(error) }));
  }
  if (!read) return;
  await readdir(folder);
  say({ read: true });
}

async function list(folder: string, left: readonly string[]): Promise<void> {
  const names = (await readdir(folder)).sort();
  say({ beat: true });
  for (const name of names) {
    const dot = name.lastIndexOf(".");
    if (name.startsWith(".") || (dot > 0 && left.includes(name.slice(dot).toLowerCase()))) continue;
    try {
      const path = join(folder, name);
      const info = await stat(path);
      if (info.isFile()) say({ name, hash: await hashOf(path), modified: info.mtimeMs });
    } catch (error) {
      if (codeOf(error) !== "ENOENT") throw error;
    }
  }
}

function isElsewhere({ size, blocks }: { size: number; blocks: number }): boolean {
  if (process.platform === "darwin") return size > 0 && blocks === 0;
  return process.platform === "win32" && size > ELSEWHERE_FROM_BYTES && blocks === 0;
}

async function walk(given: string, folder: string, seen: { files: number }): Promise<void> {
  say({ beat: true });
  const entries = await readdir(folder, { withFileTypes: true }).catch((error: unknown) => {
    if (folder === given) throw error;
    say({ closed: folder, code: codeOf(error) });
    return [];
  });
  if (folder !== given && entries.some((entry) => entry.name === ".git")) {
    say({ closed: folder, code: "repo" });
    return;
  }
  for (const entry of entries) {
    const path = join(folder, entry.name);
    const standIn = ICLOUD_STAND_IN.exec(entry.name)?.[1];
    if (standIn !== undefined) say({ elsewhere: join(folder, standIn) });
    if (entry.name.startsWith(".")) continue;
    if (entry.isSymbolicLink()) say({ link: path });
    else if (entry.isDirectory()) await walk(given, path, seen);
    else if (entry.isFile()) await see(path, seen);
    if (seen.files > MOST_FILES) return;
  }
}

async function see(path: string, seen: { files: number }): Promise<void> {
  seen.files += 1;
  const info = await stat(path).catch(() => null);
  if (info === null) return;
  say(isElsewhere(info) ? { elsewhere: path } : { file: path, size: info.size, modified: info.mtimeMs });
}

async function lookIn(given: readonly string[]): Promise<void> {
  const seen = { files: 0 };
  for (const path of given) {
    say({ asking: path });
    const info = await stat(path);
    say({ given: path, folder: info.isDirectory() });
    if (info.isDirectory()) await walk(path, path, seen);
    else await see(path, seen);
  }
  if (seen.files > MOST_FILES) say({ too_many: true });
}

async function hashEach(paths: readonly string[]): Promise<void> {
  for (const path of paths) {
    const hash = await hashOf(path).catch(() => null);
    say({ hashed: path, hash });
  }
}

async function firstOf(path: string): Promise<void> {
  const info = await stat(path);
  if (isElsewhere(info)) { say({ elsewhere: path }); return; }
  if (rest[0] !== "text") return;
  const file = await open(path);
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(FIRST_BYTES), 0, FIRST_BYTES, 0);
    say({ first: buffer.subarray(0, bytesRead).toString("base64"), whole: bytesRead >= info.size });
  } finally {
    await file.close();
  }
}

const [work, path, ...rest] = process.argv.slice(2) as [string, string, ...string[]];
try {
  if (work === "look") await look(path, rest[0] === "read", rest[1] ?? "");
  else if (work === "list") await list(path, rest);
  else if (work === "walk") await lookIn([path, ...rest]);
  else if (work === "hash-each") await hashEach([path, ...rest]);
  else if (work === "first") await firstOf(path);
  else say({ hash: await hashOf(path) });
  say({ done: true });
} catch (error) {
  say({ error: codeOf(error) });
}
