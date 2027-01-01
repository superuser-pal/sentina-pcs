import { posix } from "node:path";

import { inLanguage, LANGUAGES } from "../text/language.ts";
import type { Brain } from "./brain.ts";
import { flatLines, linesOf, printOf, saysOf, type Sent } from "./brief-lines.ts";
import { briefPaths } from "./brief-page.ts";
import { decodePath, linkTargets } from "./lint-links.ts";
import { parseNote, type Note } from "./notes.ts";
import { briefSectionSent, contentHash } from "./sync.ts";
import { git } from "./upgrade-git.ts";
import { Workspace } from "./workspace.ts";

export async function sentInGit(brain: Brain, note: Note, content: string): Promise<Sent> {
  const sent = new Map<string, Set<string>>();
  const commit = await git(brain.root, ["log", "-1", "--format=%H", `-S${content}`, "--", note.path], { literal: true }).then(({ stdout }) => stdout.toString("utf8").trim(), () => "");
  if (commit === "") return sent;
  const views = await notesAt(brain.root, commit, briefPaths(note));
  const named = new Set(views.flatMap((view) => linkTargets(view.body).map((target) => posix.normalize(posix.join(posix.dirname(view.path), decodePath(target.split(/[?#]/)[0]!))))));
  const paths = [...named].filter((path) => path.endsWith(".md") && !views.some((view) => view.path === path));
  const linked = await notesAt(brain.root, commit, paths);
  const hadPage = new Set((await notesAt(brain.root, `${commit}^`, paths)).filter((one) => typeof one.attributes.notion === "string").map((one) => one.path));
  const recorded = Workspace.of(brain, [...views, ...linked]);
  const beforeItsPages = Workspace.of(brain, [...views, ...linked.map((one) => hadPage.has(one.path) ? one : { ...one, attributes: { ...one.attributes, notion: undefined } })]);
  const sentBy = (then: Workspace) => LANGUAGES.find((language) => inLanguage(language, () => contentHash(note, then)) === content);
  const then = sentBy(recorded) === undefined && sentBy(beforeItsPages) !== undefined ? beforeItsPages : recorded;
  for (const language of LANGUAGES) for (const view of views) for (const line of flatLines(linesOf(inLanguage(language, () => briefSectionSent(view, then))))) {
    const words = printOf(line.key);
    sent.set(words, (sent.get(words) ?? new Set()).add(saysOf(line)));
  }
  return sent;
}

async function notesAt(root: string, commit: string, paths: readonly string[]): Promise<Note[]> {
  const asked = paths.filter((path) => !path.includes("\n"));
  if (asked.length === 0) return [];
  const { stdout } = await git(root, ["cat-file", "--batch"], { input: asked.map((path) => `${commit}:${path}\n`).join("") }).catch(() => ({ stdout: Buffer.alloc(0) }));
  const notes: Note[] = [];
  let at = 0;
  for (const path of asked) {
    const end = stdout.indexOf("\n", at);
    if (end < 0) break;
    const size = / blob (\d+)$/.exec(stdout.toString("utf8", at, end))?.[1];
    at = end + 1;
    if (size === undefined) continue;
    const read = parseNote(path, stdout.toString("utf8", at, at + Number(size)));
    at += Number(size) + 1;
    if ("attributes" in read) notes.push(read);
  }
  return notes;
}
