import type { Note } from "./notes.ts";

export type Cited = (source: string) => Note[];

export function citedIn(notes: readonly Note[]): Cited {
  const byId = new Map(notes.map((note) => [note.id, note]));
  const byKey = new Map<string, Note[]>();
  for (const note of notes) {
    if (note.type !== "source" || typeof note.attributes.source_key !== "string") continue;
    byKey.set(note.attributes.source_key, [...(byKey.get(note.attributes.source_key) ?? []), note]);
  }
  return (source) => (byId.has(source) ? [byId.get(source)!] : (byKey.get(source) ?? []));
}

export const newestOf = (versions: readonly Note[]): Note | undefined => versions.find((note) => !versions.some((later) => later.attributes.replaces === note.id));
