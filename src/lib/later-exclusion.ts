import { lineageOf, type Context } from "./eligibility.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { PASSAGE_REF } from "./selection.ts";
import type { ViewDependencies } from "./suppressions.ts";

const MODEL_WRITTEN = new Set<unknown>(["weekly_review", "area_read"]);
const YOUR_TITLES = new Set(["project", "area", "goal"]);
const SOURCE_ID = /^(?:src|mtg)-[0-9a-z]{8}$/;
const NOTE_ID = /\b[a-z]{2,5}-[0-9a-z]{8}\b/g;

export function stamp(value: unknown): number {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(value) ? Date.parse(value) : Number.NaN;
}

const textsOf = (value: unknown): string[] => (Array.isArray(value) ? value : [value]).filter((entry): entry is string => typeof entry === "string");

export function restsOnLaterExclusion(view: Note, dependencies: ViewDependencies, context: Context): boolean {
  if (context.suppressions.length === 0 || !MODEL_WRITTEN.has(view.attributes.view_kind)) return false;
  const written = stamp(view.attributes.generated_at);
  const captured = dependencies.captured();
  const inputs = new Set(context.suppressions
    .filter((record) => !(written > (record.kind === "forget" ? stamp(record.written) : captured.get(`${record.input}\u0000${String(record.version)}`) ?? Number.NaN)))
    .map((record) => record.input)
    .filter((input) => !(written < firstCapture(input, dependencies, context))));
  if (inputs.size === 0) return false;
  const read = view.attributes.sources_read;
  if (!Array.isArray(read)) return true;
  return read.some((id) => {
    const lineage = typeof id === "string" ? lineageOf(id, context.sources) : null;
    return lineage === null || inputs.has(lineage);
  });
}

function firstCapture(input: string, dependencies: ViewDependencies, context: Context): number {
  let first = Number.POSITIVE_INFINITY;
  let found = false;
  for (const note of dependencies.byId.values()) {
    if (note.type !== "source") continue;
    const lineage = lineageOf(note.id, context.sources);
    if (lineage !== null && lineage !== input) continue;
    found ||= lineage === input;
    const captured = stamp(note.attributes.captured);
    if (Number.isNaN(captured)) return Number.NEGATIVE_INFINITY;
    first = Math.min(first, captured);
  }
  return found ? first : Number.NEGATIVE_INFINITY;
}

function citedBy(note: Note): string[] {
  const a = note.attributes;
  const timeline = (Array.isArray(a.timeline) ? a.timeline : []) as Record<string, unknown>[];
  return [
    ...(note.type === "source" ? [note.id] : []), ...textsOf(a.sources), ...textsOf(a.source), ...textsOf(a.passages), ...textsOf(a.sources_read),
    ...timeline.flatMap((entry) => [...textsOf(entry.source), ...textsOf(entry.passage)]),
    ...[...note.body.matchAll(PASSAGE_REF)].map((match) => match[1]!),
  ].map((id) => id.split("#")[0]!).filter((id) => SOURCE_ID.test(id));
}

export function sourcesRead(whole: readonly unknown[], named: unknown, byId: ReadonlyMap<string, Note>): string[] {
  const cited = new Set<string>();
  const seen = new Set<string>();
  const add = (value: unknown, titlesOnly: boolean): void => {
    for (const [id] of (JSON.stringify(value) ?? "").matchAll(NOTE_ID)) {
      const note = byId.get(id);
      if (note === undefined || seen.has(id) || (titlesOnly && YOUR_TITLES.has(note.type))) continue;
      seen.add(id);
      for (const source of citedBy(note)) cited.add(source);
      if (note.type === "proposal") add([note.attributes, note.body], true);
      if (note.type === "view" && !Array.isArray(note.attributes.sources_read)) add(note.attributes.generated_from, false);
    }
  };
  add(whole, false);
  add(named, true);
  return [...cited].sort(compareCodePoints);
}
