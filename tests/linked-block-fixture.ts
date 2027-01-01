import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { lstat, readdir, readFile, readlink } from "node:fs/promises";
import { join, relative, sep } from "node:path";

const START = "<!-- ultimate-brain:start -->";
const END = "<!-- ultimate-brain:end -->";

export function blockOf(text: string): string | undefined {
  const start = text.indexOf(`${START}\n`);
  const end = text.indexOf(`\n${END}`);
  if (start < 0 || end < start || text.indexOf(`${START}\n`, start + 1) >= 0 || text.indexOf(`\n${END}`, end + 1) >= 0) return undefined;
  return text.slice(start, end + 1 + END.length);
}

export function aroundBlock(text: string): { before: string; after: string } | undefined {
  const block = blockOf(text);
  if (block === undefined) return undefined;
  const at = text.indexOf(block);
  return { before: text.slice(0, at), after: text.slice(at + block.length) };
}

export async function treeDigest(root: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!existsSync(root)) return out;
  async function visit(path: string): Promise<void> {
    const info = await lstat(path);
    const key = relative(root, path).split(sep).join("/");
    if (info.isSymbolicLink()) out.set(key, `link:${await readlink(path)}`);
    else if (info.isDirectory()) {
      if (key !== "") out.set(key, "dir");
      for (const entry of (await readdir(path)).sort()) await visit(join(path, entry));
    } else out.set(key, createHash("sha256").update(await readFile(path)).digest("hex"));
  }
  await visit(root);
  return out;
}

export function changedPaths(before: Map<string, string>, after: Map<string, string>): string[] {
  const keys = new Set([...before.keys(), ...after.keys()]);
  return [...keys].filter((key) => before.get(key) !== after.get(key)).sort();
}
