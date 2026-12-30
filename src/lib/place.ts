import { printedTexts } from "../text/printed.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { QUERY_STOPWORDS } from "./query.ts";
import { activeOrUnsynced, live, oneLine } from "./structure.ts";
import { citeLabel, titleWithheld } from "./suppressions.ts";
import { areaBriefPath, projectViewPath } from "./views.ts";
import type { DeriveFor } from "./views-write.ts";

export type PlaceType = "domain" | "area" | "project";
export interface PlaceName { id: string; type: PlaceType; title: string; state: string; in: string | null }
export interface PlaceBrief { id: string; title: string | null; cite?: string; path: string | null; generated_from: string[]; body: string; user_text?: string; user_text_withheld?: true }

const TYPE_WORDS: Readonly<Record<string, PlaceType>> = { domain: "domain", dominio: "domain", area: "area", project: "project", proyecto: "project" };
const FINISHED: ReadonlySet<string> = new Set(["done", "cancelled", "archived"]);
const USER_TEXT = /^<!-- @user:start -->\r?\n([\s\S]*?)^<!-- @user:end -->/m;

function allWords(text: string): string[] {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word !== "");
}

function nameWords(text: string): string[] {
  const all = allWords(text);
  const telling = all.filter((word) => !QUERY_STOPWORDS.has(word));
  return telling.length === 0 ? all : telling;
}

function namesOf({ attributes }: Note): string[][] {
  const aliases = Array.isArray(attributes.aliases) ? attributes.aliases : [];
  return [attributes.title, ...aliases].filter((name): name is string => typeof name === "string").map(nameWords).filter((name) => name.length > 0);
}

function stateOf(note: Note): string {
  if (!live(note) || note.path.startsWith("archive/")) return "archived";
  const status = (note.attributes.notion_fields as { status?: unknown } | undefined)?.status;
  return note.type !== "project" || typeof status !== "string" ? "active" : status.toLowerCase().replaceAll(" ", "_");
}

const isFinished = (note: Note): boolean => FINISHED.has(stateOf(note));

function named(places: readonly Note[], words: readonly string[]): Note[] {
  if (words.length === 0) return [];
  const exact = places.filter((place) => namesOf(place).some((name) => name.join(" ") === words.join(" ")));
  return exact.length > 0 ? exact : places.filter((place) => namesOf(place).some((name) => words.every((word) => name.includes(word))));
}

export function matchPlaces(shown: readonly Note[], asked: string, domainsOn: boolean): Note[] {
  const places = shown
    .filter((note) => !titleWithheld(note) && (note.type === "project" || ((note.type === "area" || (note.type === "domain" && domainsOn)) && !isFinished(note))))
    .sort((left, right) => compareCodePoints(String(left.attributes.title), String(right.attributes.title)) || compareCodePoints(left.id, right.id));
  const byId = places.filter((place) => place.id === asked.trim());
  if (byId.length > 0) return byId;
  const words = nameWords(asked);
  const types = new Set(words.flatMap((word) => TYPE_WORDS[word] ?? []));
  const withoutType = words.filter((word) => TYPE_WORDS[word] === undefined);
  for (const pool of [places.filter((place) => !isFinished(place)), places.filter(isFinished)]) {
    const found = named(pool, words);
    if (found.length > 0) return found;
    const typed = types.size === 0 ? [] : named(pool.filter((place) => types.has(place.type as PlaceType)), withoutType);
    if (typed.length > 0) return typed;
  }
  return [];
}

export function placeName(note: Note, shown: readonly Note[], domainsOn: boolean): PlaceName {
  const parentId = note.type === "project" ? note.attributes.area : note.type === "area" && domainsOn ? note.attributes.domain : undefined;
  const parent = shown.find((other) => other.id === parentId && !titleWithheld(other));
  return { id: note.id, type: note.type as PlaceType, title: oneLine(String(note.attributes.title)), state: stateOf(note), in: parent === undefined ? null : oneLine(String(parent.attributes.title)) };
}

const areasOf = (domain: string, shown: readonly Note[]): Note[] => shown.filter((note) => note.type === "area" && note.attributes.domain === domain && !isFinished(note));

export function placeLine(place: PlaceName, shown: readonly Note[], lastRead: string | undefined, today: string): string {
  const say = printedTexts().place;
  const areas = place.type === "domain" ? areasOf(place.id, shown) : [];
  const holders = new Set(place.type === "domain" ? areas.map((area) => area.id) : [place.id]);
  const projects = shown.filter((note) => note.type === "project" && holders.has(String(note.attributes.area)) && !isFinished(note) && activeOrUnsynced(note)).length;
  const states: Readonly<Record<string, string>> = say.state;
  const where = place.type === "domain" ? say.in_domain(place.title, areas.length, projects)
    : place.type === "area" ? say.in_area(place.title, place.in, projects)
    : say.in_project(place.title, place.in, states[place.state] ?? "");
  return `${where}${lastRead === undefined ? "" : say.last_read(lastRead, today)}`;
}

export function briefsOf(place: Note, shown: readonly Note[], from: { stored: readonly Note[]; readable: (view: Note) => boolean; derive: DeriveFor }): PlaceBrief[] {
  const owners = place.type === "domain"
    ? areasOf(place.id, shown).sort((left, right) => compareCodePoints(String(left.attributes.title ?? ""), String(right.attributes.title ?? "")) || compareCodePoints(left.id, right.id))
    : [place];
  return owners.map((shownOwner) => {
    const note = from.stored.find((stored) => stored.id === shownOwner.id)!;
    const kind = note.type === "project" ? "brief" as const : "area_brief" as const;
    const path = kind === "brief" ? projectViewPath(note, kind) : areaBriefPath(note);
    const { owner, derived } = from.derive(note, kind);
    const withheld = titleWithheld(owner);
    const view = from.stored.find((stored) => stored.path === path && stored.type === "view" && stored.attributes.view_kind === kind);
    const written = view === undefined ? "" : USER_TEXT.exec(view.body)?.[1]?.trim() ?? "";
    return {
      id: note.id, title: withheld ? null : oneLine(String(owner.attributes.title)), ...(withheld ? { cite: citeLabel(owner) } : {}), path: withheld ? null : path,
      generated_from: derived.generatedFrom, body: derived.generatedBlock.split("\n").slice(1, -1).join("\n"),
      ...(written === "" ? {} : from.readable(view!) ? { user_text: written } : { user_text_withheld: true as const }),
    };
  });
}
