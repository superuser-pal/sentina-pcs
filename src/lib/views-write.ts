import { BrainError } from "./errors.ts";
import { serializeNewFile } from "./frontmatter.ts";
import { generateId } from "./ids.ts";
import { isKeyContextPage, KEY_CONTEXT_KIND, KEY_CONTEXT_PAGE, keyContextPage } from "./key-context-page.ts";
import { typeIsOn } from "./modules.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { formatDate, formatTimestamp } from "./time.ts";
import { spaceLanguage } from "./space-names.ts";
import { localNotes, NONE } from "./reach.ts";
import { eligibleNotes, contextFor, publishableNote, publishedTitle, requireSuppressions, type Loaded } from "./suppressions.ts";
import { areaBriefPath, deriveView, generatedBlockRange, projectViewPath, type DerivedView, type ViewKind } from "./views.ts";
import type { Workspace } from "./workspace.ts";
import { staysEnglish } from "../text/language.ts";
import { noteTexts } from "../text/remaining.ts";

export interface ViewTarget { owner: Note; kind: ViewKind; path: string }
export interface StagedViews { written: string[]; created: string[]; unchanged: string[]; errors: Array<{ path: string; reason: "MARKERS_INVALID" }> }

export function stageEveryView(workspace: Workspace, now: Date, { check = false, makePage = false }: { check?: boolean; makePage?: boolean } = {}, loaded?: Loaded): StagedViews {
  const state = loaded ?? requireSuppressions(workspace.root);
  const ofType = (type: string): Note[] => workspace.notes.filter((note) => note.type === type).sort((left, right) => compareCodePoints(left.path, right.path));
  const views = stageViews(workspace, viewTargets(ofType("project"), ofType("area")), now, check, state);
  const page = stageKeyContextPage(workspace, now, check, makePage, state);
  if (page === "invalid") views.errors.push({ path: KEY_CONTEXT_PAGE, reason: "MARKERS_INVALID" });
  else if (page !== "none") views[page].push(KEY_CONTEXT_PAGE);
  for (const paths of [views.written, views.created, views.unchanged]) paths.sort(compareCodePoints);
  views.errors.sort((left, right) => compareCodePoints(left.path, right.path));
  return views;
}

function stageKeyContextPage(workspace: Workspace, now: Date, check: boolean, make: boolean, loaded: Loaded): "written" | "created" | "unchanged" | "invalid" | "none" {
  const existing = workspace.notes.find((note) => note.path === KEY_CONTEXT_PAGE);
  if (existing === undefined && !make) return "none";
  if (existing === undefined ? workspace.exists(KEY_CONTEXT_PAGE) : !isKeyContextPage(existing)) return "invalid";
  const page = keyContextPage(workspace, loaded);
  if (existing === undefined) {
    if (!page.hasMap) return "none";
    const attributes = { id: generateId("vw", workspace.ids()), type: "view", title: page.title, view_kind: KEY_CONTEXT_KIND, generated_from: page.generatedFrom, generated_at: formatTimestamp(now), created: formatDate(now), updated: formatDate(now) };
    if (!check) workspace.write(KEY_CONTEXT_PAGE, serializeNewFile(attributes, page.body.replace(/^\n/, "")));
    return "created";
  }
  const from = Array.isArray(existing.attributes.generated_from) ? existing.attributes.generated_from : [];
  if (existing.attributes.title === page.title && existing.body.trim() === page.body.trim() && sameStrings(from, page.generatedFrom)) return "unchanged";
  if (!check) {
    const document = workspace.edit(existing);
    Object.assign(document.attributes, { title: page.title, generated_from: page.generatedFrom, generated_at: formatTimestamp(now), updated: formatDate(now) });
    document.body = page.body;
    workspace.save(KEY_CONTEXT_PAGE, document);
  }
  return "written";
}

export function viewTargets(projects: Note[], areas: Note[]): ViewTarget[] {
  return [
    ...projects.flatMap((project) => (["brief", "decision_log"] as const).map((kind) => ({ owner: project, kind, path: projectViewPath(project, kind) }))),
    ...areas.map((area) => ({ owner: area, kind: "area_brief" as const, path: areaBriefPath(area) })),
  ];
}

export type DeriveFor = (owner: Note, kind: ViewKind) => { owner: Note; derived: DerivedView };

export function viewDeriver(notes: readonly Note[], config: Record<string, unknown>, loaded: Loaded): DeriveFor {
  const eligible = eligibleNotes(notes, loaded);
  const local = localNotes(notes);
  const shared = local.shared(eligible).map(local.strip);
  const context = contextFor(notes, loaded);
  const options = { documents: typeIsOn(config, "reference"), space: spaceLanguage(config) };
  return (note, kind) => {
    const stays = local.has(note.id);
    const owner = (stays ? NONE : local).strip(publishableNote(note, context));
    return { owner, derived: deriveView(owner, kind, stays ? eligible : shared, options) };
  };
}

export function stageViews(workspace: Workspace, targets: ViewTarget[], now: Date, check: boolean, loaded?: Loaded): StagedViews {
  const state = loaded ?? requireSuppressions(workspace.root);
  const deriveFor = viewDeriver(workspace.notes, workspace.config, state);
  const written: string[] = [];
  const created: string[] = [];
  const unchanged: string[] = [];
  const errors: Array<{ path: string; reason: "MARKERS_INVALID" }> = [];
  const ids = workspace.ids();

  for (const { owner: project, kind, path } of targets) {
    {
      const existing = workspace.notes.find((note) => note.path === path);
      const { owner, derived } = deriveFor(project, kind);
      if (existing === undefined && workspace.exists(path)) {
        errors.push({ path, reason: "MARKERS_INVALID" });
        continue;
      }
      if (existing === undefined) {
        created.push(path);
        if (!check) {
          const id = generateId("vw", ids);
          ids.add(id);
          workspace.write(path, serializeNewFile(newViewAttributes(id, owner, kind, derived.generatedFrom, now), staysEnglish(`${derived.generatedBlock}\n\n<!-- @user:start -->\n<!-- @user:end -->\n`)));
        }
        continue;
      }
      const owned = kind === "area_brief" ? existing.attributes.area === project.id : existing.attributes.project === project.id;
      const range = existing.type === "view" && owned && existing.attributes.view_kind === kind
        ? generatedBlockRange(existing.body)
        : undefined;
      if (range === undefined) {
        errors.push({ path, reason: "MARKERS_INVALID" });
        continue;
      }
      const currentFrom = Array.isArray(existing.attributes.generated_from) ? existing.attributes.generated_from : [];
      const unchangedView = existing.body.slice(range.start, range.end) === derived.generatedBlock
        && sameStrings(currentFrom, derived.generatedFrom);
      if (unchangedView) {
        unchanged.push(path);
        continue;
      }
      written.push(path);
      if (!check) {
        const document = workspace.edit(existing);
        document.attributes.generated_from = derived.generatedFrom;
        document.attributes.generated_at = formatTimestamp(now);
        document.attributes.updated = formatDate(now);
        document.body = `${existing.body.slice(0, range.start)}${derived.generatedBlock}${existing.body.slice(range.end)}`;
        workspace.save(path, document);
      }
    }
  }

  written.sort(compareCodePoints);
  created.sort(compareCodePoints);
  unchanged.sort(compareCodePoints);
  errors.sort((left, right) => compareCodePoints(left.path, right.path));
  return { written, created, unchanged, errors };
}

function newViewAttributes(id: string, owner: Note, kind: ViewKind, generatedFrom: string[], now: Date): Record<string, unknown> {
  const suffix = kind === "decision_log" ? noteTexts().view.decision_log : noteTexts().view.brief;
  return {
    id,
    type: "view",
    title: `${String(publishedTitle(owner))} — ${suffix}`,
    view_kind: kind,
    ...(kind === "area_brief" ? { area: owner.id } : { project: owner.id }),
    generated_from: generatedFrom,
    generated_at: formatTimestamp(now),
    created: formatDate(now),
    updated: formatDate(now),
  };
}

function sameStrings(left: unknown[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}
