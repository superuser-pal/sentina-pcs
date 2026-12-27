import { carriedText, namesIn } from "./carried-text.ts";
import { citedIn, newestOf } from "./cited.ts";
import { isRecord } from "./input.ts";
import { keyRules, selectKeyLayer, type KeyNote } from "./key-layer.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { localNotes } from "./reach.ts";
import { readMyRulesNow } from "./my-rules.ts";
import { mapParts, mapsOwn, setupsOwnRule } from "./setup-steps.ts";
import { live } from "./structure.ts";
import { contextFor, nothingRestricted, type Loaded } from "./suppressions.ts";
import { escapeLinkText, noteLink } from "./views.ts";
import type { Workspace } from "./workspace.ts";
import { keyContextPageTexts } from "../text/key-context-page.ts";
import type { Language } from "../text/language.ts";
import { KEY_CONTEXT_PAGE_TITLE } from "../text/words.ts";

export const KEY_CONTEXT_PAGE = "reports/what-your-brain-knows.md";
export const KEY_CONTEXT_KIND = "key_context";

export interface KeyContextPage { title: string; body: string; generatedFrom: string[]; hasMap: boolean }

const AGENT_SESSION = /^agent:[^/]+\/(\d{4}-\d{2}-\d{2})/;
const SETUP_FROM_ANOTHER_AI = /-setup-from-/;
const NO_SOURCE = "";

export const isKeyContextPage = (note: Note): boolean => note.type === "view" && note.attributes.view_kind === KEY_CONTEXT_KIND;

export function keyContextPage(workspace: Workspace, loaded: Loaded): KeyContextPage {
  const say = keyContextPageTexts();
  const { root, config, notes } = workspace;
  const local = localNotes(notes);
  const exclusions = contextFor(notes, loaded);
  const mayLeave = (note: Note): boolean => !local.has(note.id) && nothingRestricted(note, exclusions);
  const open = notes.filter(mayLeave).map(local.strip);
  const byId = new Map(open.map((note) => [note.id, note]));
  const shown = citedIn(open);
  const held = citedIn(notes.filter((note) => !mayLeave(note)));
  const carried = carriedText(root, notes.map((note) => note.path), notes.filter((note) => !mayLeave(note)).map((note) => note.path), namesIn(root));
  const layer = selectKeyLayer(open, () => true, config, carried);
  const ownerId = isRecord(config.owner) && typeof config.owner.person === "string" ? config.owner.person : null;
  const owner = ownerId === null ? undefined : byId.get(ownerId);
  const rules = readMyRulesNow(root).map((rule) => local.strip(asNote(rule)).body);
  const filled = new Map(mapParts(open, owner?.id ?? null, rules).filter((part) => part.id !== null).map((part) => [part.id!, part.filled]));

  const named = new Set<string>();
  const titleOf = (note: Note): string => carried(String(note.attributes.title ?? ""), note.path);
  const linked = (item: KeyNote): string => {
    named.add(item.id);
    return noteLink(KEY_CONTEXT_PAGE, { ...byId.get(item.id)!, attributes: { title: item.title } });
  };
  const keyNote = (note: Note): KeyNote => ({ id: note.id, path: note.path, title: titleOf(note) });
  const roleOf = (note: Note): string | null => {
    const role = isRecord(note.attributes.facts) ? note.attributes.facts.role : undefined;
    return typeof role === "string" && role.trim() !== "" ? carried(role, note.path) : null;
  };
  const inLayer = new Set(layer.people.map((person) => person.id));
  const others = open.filter((note) => note.type === "person" && live(note) && note.id !== ownerId && !inLayer.has(note.id));
  const cameWithTheMap = (note: Note): boolean => note.attributes.lifecycle === "reviewed" && sourcesOf(note).flatMap(shown).some(mapsOwn);
  const people = [...layer.people, ...others.filter(cameWithTheMap).map((note) => ({ ...keyNote(note), role: roleOf(note), projects: [] as KeyNote[] }))
    .sort((left, right) => compareCodePoints(left.title, right.title) || compareCodePoints(left.id, right.id))];
  const inProjects = new Set(layer.projects.map((project) => project.id));
  const otherProjects = open.filter((note) => note.type === "project" && live(note) && !inProjects.has(note.id)).length;
  const yourRules = keyRules(rules).filter(({ text }) => !setupsOwnRule(text)).map(({ text }) => carried(text, "AGENTS.md"));

  const state = (item: KeyNote): string => (filled.get(item.id) === true ? say.filled : say.not_started);
  const you = owner === undefined ? [say.no_owner] : [say.you(linked(keyNote(owner)), roleOf(owner))];
  const areas = layer.areas.map((area) => say.area(linked(area), state(area), area.summary));
  const projects = layer.projects.map((project) => say.project(linked(project), state(project), project.area?.title ?? null, project.summary));
  const peopleLines = people.map((person) => say.person(linked(person), person.role, person.projects.map((project) => project.title)));
  const beyond = others.length - (people.length - layer.people.length);

  const items = [...(owner === undefined ? [] : [keyNote(owner)]), ...layer.areas, ...layer.projects, ...people];
  const origins = new Map<string, string[]>();
  for (const item of items) {
    const line = sourcesOf(byId.get(item.id)!).map((source) => originOf(source)).find((origin) => origin !== undefined) ?? NO_SOURCE;
    origins.set(line, [...(origins.get(line) ?? []), escapeLinkText(item.title)]);
  }
  const unknown = origins.get(NO_SOURCE);
  origins.delete(NO_SOURCE);
  if (unknown !== undefined) origins.set(say.no_source, unknown);

  const parts: Array<[string, string[]]> = [
    [say.heading.you, you],
    [say.heading.areas, areas.length === 0 ? [say.no_areas] : areas],
    [say.heading.projects, [...(projects.length === 0 ? [say.no_projects] : projects), ...(otherProjects === 0 ? [] : [say.other_projects(otherProjects)])]],
    [say.heading.people, [...(people.length === 0 ? [say.no_people] : peopleLines), ...(beyond === 0 ? [] : [say.other_people(beyond)])]],
    [say.heading.rules, yourRules.length === 0 ? [say.no_rules] : yourRules.map((rule) => `- ${rule}`)],
    [say.heading.sources, [...[...origins].map(([origin, titles]) => say.origin(origin, titles)), ...(yourRules.length === 0 ? [] : [say.rules_origin])]],
  ];
  const body = `\n${say.intro}\n\n${say.correct_it}\n\n${parts.map(([heading, lines]) => `${heading}\n\n${lines.join("\n")}`).join("\n\n")}\n`;
  return { title: say.title, body, generatedFrom: [...named].sort(compareCodePoints), hasMap: layer.areas.length + layer.projects.length + otherProjects > 0 };

  function originOf(source: string): string | undefined {
    const note = newestOf(shown(source));
    if (note === undefined && held(source).length > 0) return undefined;
    if (note !== undefined && mapsOwn(note)) {
      named.add(note.id);
      const key = String(note.attributes.source_key);
      return (SETUP_FROM_ANOTHER_AI.test(key) ? say.brought_for_the_map : say.told_for_the_map)(AGENT_SESSION.exec(key)![1]!);
    }
    if (note?.type === "source" || note?.type === "meeting") return say.dated(linked(keyNote(note)), dayOf(note));
    if (source.startsWith("notion:")) return say.made_in_notion;
    const session = AGENT_SESSION.exec(source);
    return session === null ? undefined : say.session(session[1]!);
  }
}

export const pageWrittenIn = (note: Note): Language => (note.attributes.title === KEY_CONTEXT_PAGE_TITLE.es ? "es" : "en");

export function withRefreshedLine(note: Note): string {
  const say = keyContextPageTexts();
  const body = note.body.replace(/^\n+/, "");
  const day = String(note.attributes.generated_at).slice(0, 10);
  const firstHeading = body.search(/^## /m);
  if (firstHeading < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return body;
  return `${body.slice(0, firstHeading)}${say.refreshed(day)}\n\n${body.slice(firstHeading)}`;
}

const asNote = (text: string): Note => ({ id: "", type: "rule", path: "AGENTS.md", attributes: {}, body: text, raw: text });

const sourcesOf = (note: Note): string[] => (Array.isArray(note.attributes.sources) ? note.attributes.sources : []).filter((source): source is string => typeof source === "string");

function dayOf(note: Note): string | null {
  return /\/(\d{4}-\d{2}-\d{2})-[^/]*$/.exec(note.path)?.[1] ?? null;
}
