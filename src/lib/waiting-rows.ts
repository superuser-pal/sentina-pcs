import { createHash } from "node:crypto";

import { generateId, TYPE_PREFIX } from "./ids.ts";
import { modulesOf } from "./modules.ts";
import type { Note } from "./notes.ts";
import type { RowsBehind, SnapshotRow } from "./sync.ts";
import { listIsDue, readTakenIn } from "./taken-in.ts";
import type { Workspace } from "./workspace.ts";

export const LIST_TYPES: Readonly<Record<string, string>> = { orgs: "org", domains: "domain", areas: "area", goals: "goal", people: "person", projects: "project" };

export interface WaitingRows { waiting: SnapshotRow[]; left: ReadonlySet<string>; behind: RowsBehind }

export function idOfPage(page: string, type: string, taken: ReadonlySet<string>): string {
  const digest = createHash("sha256").update(page.replaceAll("-", "").toLowerCase()).digest();
  const first = generateId(TYPE_PREFIX[type]!, new Set(), (size) => digest.subarray(0, size));
  return taken.has(first) ? generateId(TYPE_PREFIX[type]!, taken) : first;
}

const typeInUse = (workspace: Workspace, type: string): boolean => {
  const modules = modulesOf(workspace.config);
  return type === "domain" ? modules.domains : type === "org" ? modules.orgs : true;
};

export function waitingRows(workspace: Workspace, snapshot: { rows: readonly SnapshotRow[] }): WaitingRows {
  const takenIn = readTakenIn(workspace.root);
  const due = listIsDue(workspace, takenIn);
  const byId = new Map<string, Note>(workspace.notes.map((note) => [note.id, note]));
  const linked = new Set(workspace.notes.map((note) => note.attributes.notion).filter((page): page is string => typeof page === "string"));
  const named = new Set(takenIn?.waiting ?? []);
  const leftHere = (takenIn?.left ?? []).filter(({ page }) => !linked.has(page));
  const stays = new Set(leftHere.map(({ page }) => page));
  const waiting = snapshot.rows.filter((row) => {
    const type = LIST_TYPES[row.database];
    if (type === undefined || linked.has(row.page_id) || stays.has(row.page_id) || !(due || named.has(row.page_id)) || !typeInUse(workspace, type)) return false;
    const { Name: name, "Brain ID": id } = row.properties;
    if (typeof name !== "string" || name.trim() === "") return false;
    return typeof id !== "string" || id === "" || (!byId.has(id) && id === idOfPage(row.page_id, type, new Set()));
  });
  const ofANote = new Set(snapshot.rows.filter((row) => typeof row.properties["Brain ID"] === "string" && byId.has(row.properties["Brain ID"])).map((row) => row.page_id));
  const left = new Set([...stays].filter((page) => !ofANote.has(page)));
  const notes = new Map(leftHere.flatMap(({ page, note }) => (left.has(page) && note !== undefined && byId.has(note) ? [[page, note] as const] : [])));
  const held = new Set([...left, ...waiting.map((row) => row.page_id), ...[...named].filter((page) => !linked.has(page))].filter((page) => !notes.has(page)));
  return { waiting, left, behind: { notes, held } };
}
