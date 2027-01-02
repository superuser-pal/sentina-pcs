import { archivedInBrain } from "./assistant-findings.ts";
import { factoriesOf, factoriesOn, factoryArea, type Factory } from "./factories.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { taskProperty } from "./notion-change.ts";
import { taskState, type TaskRow } from "./tracked-tasks.ts";
import type { Workspace } from "./workspace.ts";
import { staysEnglish } from "../text/language.ts";

export interface TaskArea {
  page_id: string;
  title: string;
  area: string;
  from: "project" | "factory";
  property: string;
  payload: { type: "relation"; value: string[]; mode: "if_empty" };
}

export interface TaskAreaUnset {
  page_id: string;
  title: string;
  reason: "DIFFERENT_AREAS" | "ARCHIVED_AREA" | "NOT_IN_BRAIN";
}

const distinct = (areas: ReadonlyArray<unknown>): string[] => [...new Set(areas.filter((area): area is string => typeof area === "string"))];

export interface NewTaskArea { area?: string; unset?: "DIFFERENT_AREAS" | "ARCHIVED_AREA" }

export function areaInUse(workspace: Workspace, area: string): NewTaskArea {
  const note = workspace.get(area);
  return note !== undefined && archivedInBrain(note, undefined) ? { unset: "ARCHIVED_AREA" } : { area };
}

const PLACED = new Set(["meeting", "reference", "source", "project", "goal"]);

export function refusedArea(workspace: Workspace, type: string, area: unknown): string | undefined {
  if (!PLACED.has(type) || typeof area !== "string" || workspace.get(area)?.type !== "area" || areaInUse(workspace, area).area !== undefined) return undefined;
  const other = type === "project" || type === "goal" ? staysEnglish("ask the user for another Area") : staysEnglish("leave area out, and ask the user for another one");
  return staysEnglish(`is archived, so nothing new goes there: ${other}`);
}

export function newTaskArea(workspace: Workspace, projects: readonly string[], own?: unknown, factories: readonly Factory[] = []): NewTaskArea {
  const areas = projects.length > 0 ? distinct(projects.map((id) => workspace.get(id)?.attributes.area))
    : typeof own === "string" ? [own] : distinct(factories.map((factory) => factoryArea(workspace.config, factory)));
  if (areas.length === 1) return areaInUse(workspace, areas[0]!);
  return projects.length > 0 && areas.length > 1 ? { unset: "DIFFERENT_AREAS" } : {};
}

export interface PlannedCreate { type: string; id?: string; title?: string; frontmatter: Record<string, unknown> }

export function planTaskArea(workspace: Workspace, row: TaskRow, creates: readonly PlannedCreate[], out: { task_areas: TaskArea[]; task_areas_unset: TaskAreaUnset[] }): void {
  const property = taskProperty(workspace, "area");
  const value = row.properties[property];
  if (property === "" || !Array.isArray(value) || value.length > 0) return;
  const statusName = taskProperty(workspace, "status");
  if (statusName !== "") {
    const status = row.properties[statusName];
    if (status === undefined || (typeof status === "string" && status.trim().toLowerCase() === "done")) return;
  }
  if (taskState(row, workspace.config) !== null) return;

  const pages = (name: string): string[] | undefined => {
    if (name === "") return [];
    const read = row.properties[name];
    return Array.isArray(read) ? read.filter((page): page is string => typeof page === "string") : undefined;
  };
  const projects = pages(taskProperty(workspace, "project"));
  if (projects === undefined) return;
  const factories = projects.length > 0 ? [] : pages(factoriesOn(workspace.config) ? taskProperty(workspace, "factory") : "");
  if (factories === undefined || projects.length + factories.length === 0) return;

  const titleName = taskProperty(workspace, "title");
  const title = row.properties[titleName];
  const head = { page_id: row.page_id, title: typeof title === "string" ? title : "" };
  const unset = (reason: TaskAreaUnset["reason"]) => out.task_areas_unset.push({ ...head, reason });

  const areaOf = (page: string): unknown => {
    if (projects.length === 0) {
      const factory = factoriesOf(workspace.config).find((entry) => entry.notion === page);
      return factory === undefined ? undefined : factoryArea(workspace.config, factory);
    }
    const project = workspace.notes.find((note) => note.type === "project" && note.attributes.notion === page);
    return project === undefined ? creates.find((item) => item.type === "project" && item.frontmatter.notion === page)?.frontmatter.area : project.attributes.area;
  };
  const areas = [...projects, ...factories].map(areaOf);
  if (areas.some((area) => typeof area !== "string")) { unset("NOT_IN_BRAIN"); return; }
  const shared = distinct(areas);
  if (shared.length > 1) { unset("DIFFERENT_AREAS"); return; }
  const area = shared[0]!;
  const note: Note | undefined = workspace.get(area);
  if (note !== undefined && archivedInBrain(note, undefined)) { unset("ARCHIVED_AREA"); return; }
  const page = note === undefined ? creates.find((item) => item.id === area)?.frontmatter.notion : note.attributes.notion;
  if (typeof page !== "string") { unset("NOT_IN_BRAIN"); return; }
  out.task_areas.push({ ...head, area, from: projects.length > 0 ? "project" : "factory", property, payload: { type: "relation", value: [page], mode: "if_empty" } });
}

export const byPage = (a: { page_id: string }, b: { page_id: string }): number => compareCodePoints(a.page_id, b.page_id);
