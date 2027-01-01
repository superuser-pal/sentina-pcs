export type SearchCheck = "exclusion" | "approval-and-reach" | "what-it-rests-on" | "never";

export interface SearchableKind {
  readonly kind: string;
  readonly check: SearchCheck;
  readonly query: "by-default" | "when-named" | "never";
}

export const SEARCHABLE_KINDS = [
  { kind: "area", check: "exclusion", query: "by-default" },
  { kind: "goal", check: "exclusion", query: "by-default" },
  { kind: "project", check: "exclusion", query: "by-default" },
  { kind: "person", check: "exclusion", query: "by-default" },
  { kind: "org", check: "exclusion", query: "by-default" },
  { kind: "meeting", check: "exclusion", query: "by-default" },
  { kind: "decision", check: "exclusion", query: "by-default" },
  { kind: "question", check: "exclusion", query: "by-default" },
  { kind: "reference", check: "exclusion", query: "by-default" },
  { kind: "source", check: "exclusion", query: "by-default" },
  { kind: "view", check: "what-it-rests-on", query: "when-named" },
  { kind: "memory", check: "approval-and-reach", query: "when-named" },
  { kind: "proposal", check: "never", query: "never" },
  { kind: "domain", check: "exclusion", query: "never" },
] as const satisfies readonly SearchableKind[];

const checkByKind = new Map<string, SearchCheck>(SEARCHABLE_KINDS.map(({ kind, check }) => [kind, check]));

export const checkOf = (kind: string): SearchCheck => checkByKind.get(kind) ?? "exclusion";
