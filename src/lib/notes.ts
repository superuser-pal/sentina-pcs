import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { readFrontmatter, type Frontmatter } from "./frontmatter.ts";

export const NOTE_FOLDERS = [
  "areas",
  "domains",
  "goals",
  "projects",
  "archive",
  "knowledge",
  "sources",
  "reports",
  "memories",
  "_proposals",
] as const;

export function isNotePath(path: string): boolean {
  const parts = path.split("/");
  return path.endsWith(".md") && (NOTE_FOLDERS as readonly string[]).includes(parts[0]!) && parts.length > 1 && parts.every((part) => !part.startsWith("."));
}

export interface Note {
  path: string;
  id: string;
  type: string;
  attributes: Frontmatter;
  body: string;
  raw: string;
}

export interface ScanProblem {
  path: string;
  code: "UNPARSEABLE" | "NOT_A_NOTE" | "UNREADABLE" | "SKIPPED_SYMLINK";
  message: string;
}

export interface ScanResult {
  notes: Note[];
  problems: ScanProblem[];
}

export async function scanNotes(root: string): Promise<ScanResult> {
  const paths: string[] = [];
  const problems: ScanProblem[] = [];
  for (const folder of NOTE_FOLDERS) {
    collectMarkdown(root, folder, paths, problems);
  }
  paths.sort(compareCodePoints);

  const notes: Note[] = [];
  for (const path of paths) {
    const parsed = readNote(root, path);
    if ("code" in parsed) problems.push(parsed);
    else notes.push(parsed);
  }
  problems.sort((a, b) => compareCodePoints(a.path, b.path));
  return { notes, problems };
}

function readNote(root: string, path: string): Note | ScanProblem {
  let source: string;
  try {
    source = readFileSync(join(root, path), "utf8");
  } catch (error) {
    return { path, code: "UNREADABLE", message: error instanceof Error ? error.message : String(error) };
  }
  return parseNote(path, source);
}

export function parseNote(path: string, source: string): Note | ScanProblem {
  if (source.startsWith("\uFEFF")) source = source.slice(1);
  if (!/^---\r?\n/.test(source)) return { path, code: "NOT_A_NOTE", message: "no frontmatter" };
  let attributes: Frontmatter;
  let body: string;
  try {
    ({ attributes, body } = readFrontmatter(source));
  } catch (error) {
    return { path, code: "UNPARSEABLE", message: error instanceof Error ? error.message : String(error) };
  }
  const { type } = attributes;
  const id = typeof attributes.id === "number" ? String(attributes.id) : attributes.id;
  if (typeof id !== "string" || id === "") return { path, code: "NOT_A_NOTE", message: "frontmatter has no id" };
  return { path, id, type: typeof type === "string" ? type : "", attributes, body, raw: source };
}

function collectMarkdown(
  root: string,
  relative: string,
  out: string[],
  problems: ScanProblem[],
): void {
  let entries;
  try {
    entries = readdirSync(join(root, relative), { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const child = `${relative}/${entry.name}`;
    if (entry.isSymbolicLink()) {
      problems.push({ path: child, code: "SKIPPED_SYMLINK", message: "symbolic links are not followed" });
    } else if (entry.isDirectory()) collectMarkdown(root, child, out, problems);
    else if (entry.isFile() && entry.name.endsWith(".md")) out.push(child);
  }
}

export function compareCodePoints(a: string, b: string): number {
  const left = Array.from(a);
  const right = Array.from(b);
  const length = Math.min(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const difference = left[index]!.codePointAt(0)! - right[index]!.codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}
