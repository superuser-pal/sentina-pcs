import type { Context } from "./eligibility.ts";
import { isRecord } from "./input.ts";
import type { Note } from "./notes.ts";
import { shownProposal } from "./proposal-read.ts";

const CHANGES_NO_NOTE = new Set(["new_item", "new_task"]);
const CHANGED = ["target", "supersedes", "merge_into"] as const;

const records = (value: unknown): Record<string, unknown>[] => Array.isArray(value) ? value.filter(isRecord) : [];

export function waitingChanges(notes: readonly Note[], context: Context): ReadonlyMap<string, number> {
  const byId = new Map(notes.map((note) => [note.id, note]));
  const waiting = new Map<string, number>();
  for (const note of notes) {
    if (note.type !== "proposal" || note.attributes.status !== "pending" || CHANGES_NO_NOTE.has(String(note.attributes.kind))) continue;
    const { held, attributes } = shownProposal(note, byId, context);
    if (held) continue;
    const changes = attributes.kind === "review_notes" ? [...records(attributes.changes), ...records(attributes.links)] : [attributes];
    for (const change of changes) {
      for (const id of new Set(CHANGED.map((key) => change[key]))) if (typeof id === "string") waiting.set(id, (waiting.get(id) ?? 0) + 1);
    }
  }
  return waiting;
}
