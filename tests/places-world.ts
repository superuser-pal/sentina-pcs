import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { TestContext } from "node:test";

import { AS_OF, area, areaPage, daysAgo, domain, meeting, note, project, projectPage, stampAgo, taskPage, world, type NoteSpec, type WorldOptions } from "./assistant-world.ts";
import { brain, withPassages, type CliRun } from "./helpers.ts";

export const CLIENTS = "area-aaaaaaa1";
export const FINANCE = "area-aaaaaaa2";
export const OLD = "area-aaaaaaa3";
export const LAB = "area-aaaaaaa4";
export const DATABASES = { tasks: "0d000000-0000-4000-8000-000000000001", projects: "0d000000-0000-4000-8000-000000000002", goals: "0d000000-0000-4000-8000-000000000003" };
export type Database = keyof typeof DATABASES;

const recent = { updated: daysAgo(1) };
export const GROUND: readonly NoteSpec[] = [
  domain("dom-aaaaaaa1", "Work"),
  area(CLIENTS, "Clients", { domain: "dom-aaaaaaa1", notion: areaPage(1) }),
  area(FINANCE, "Finance", { domain: "dom-aaaaaaa1", notion: areaPage(2) }),
  area(OLD, "Old shop", { domain: "dom-aaaaaaa1", notion: areaPage(3), lifecycle: "archived" }),
  area(LAB, "Lab", { domain: "dom-aaaaaaa1" }),
  project("prj-aaaaaaa1", "Acme website", CLIENTS, { notion: projectPage(1), ...recent }),
  project("prj-aaaaaaa2", "Budget", FINANCE, { notion: projectPage(2), ...recent }),
  project("prj-aaaaaaa3", "Closing sale", OLD, { notion: projectPage(3), ...recent }),
  project("prj-aaaaaaa4", "Prototype", LAB, { notion: projectPage(4), ...recent }),
];

export const reference = (id: string, title: string, fields: Record<string, unknown> = {}) => note({ path: `knowledge/references/${id}.md`, id, type: "reference", title, origin: "part", created: daysAgo(3), ...fields });
export const capture = (id: string, title: string, fields: Record<string, unknown> = {}) => note({ id, type: "source", kind: "text", title, captured: stampAgo(3), created: daysAgo(3), ...fields });
export const call = (n: number, title: string, fields: Record<string, unknown> = {}) => meeting(`mtg-aaaaaaa${n}`, title, daysAgo(4), fields);

export interface Row { id: string; name: string; status?: string; area?: string; project?: string[]; goal?: string; archived?: boolean; trash?: boolean }
export type Space = Partial<Record<Database, Row[]>>;

const NAMES = {
  en: { Name: "Name", Status: "Status", Area: "Area", Project: "Project", Goal: "Goal", Archived: "Archived" },
  es: { Name: "Nombre", Status: "Estado", Area: "Área", Project: "Proyecto", Goal: "Objetivo", Archived: "Archivado" },
};
type Language = keyof typeof NAMES;

function pageOf(database: Database, row: Row, language: Language): Record<string, any> {
  const name = NAMES[language];
  const choice = database === "tasks" ? "status" : "select";
  const relation = (ids: readonly string[]) => ({ type: "relation", relation: ids.map((id) => ({ id })), has_more: false });
  return {
    object: "page", id: row.id, last_edited_time: "2026-11-05T09:00:00.000Z", in_trash: row.trash === true, parent: { type: "data_source_id", data_source_id: "ds", database_id: DATABASES[database] },
    properties: {
      [name.Name]: { type: "title", title: row.name === "" ? [] : [{ type: "text", plain_text: row.name }] },
      [name.Status]: { type: choice, [choice]: row.status === undefined ? null : { name: row.status } },
      [name.Area]: relation(row.area === undefined ? [] : [row.area]),
      ...(database === "tasks" ? { [name.Project]: relation(row.project ?? []) } : { [name.Archived]: { type: "checkbox", checkbox: row.archived === true } }),
      ...(database === "projects" ? { [name.Goal]: relation(row.goal === undefined ? [] : [row.goal]) } : {}),
    },
  };
}

function holds(page: Record<string, any>, clause: Record<string, any>): boolean {
  const property = page.properties[clause.property];
  assert.ok(property !== undefined, `the space has no property ${clause.property}: Notion answers 400`);
  if (clause.relation !== undefined) return clause.relation.is_empty === true && property.relation.length === 0;
  if (clause.checkbox !== undefined) return property.checkbox === clause.checkbox.equals;
  assert.ok(clause[property.type] !== undefined, `the filter of ${clause.property} isn't of its type, ${property.type}: Notion answers 400`);
  return property[property.type]?.name !== clause[property.type].does_not_equal;
}

let made = 0;
export async function jsonFile(root: string, value: unknown): Promise<string> {
  const path = join(dirname(root), `file-${made += 1}.json`);
  await writeFile(path, JSON.stringify(value));
  return path;
}

export class Places {
  root: string;
  language: Language = "en";
  constructor(root: string) { this.root = root; }
  cli(args: readonly string[], now = AS_OF): Promise<CliRun> { return brain([...args, "--brain", this.root, "--now", now, "--json"]); }
  async ok(args: readonly string[], now = AS_OF): Promise<any> {
    const run = await this.cli(args, now);
    assert.equal(run.code, 0, run.stdout + run.stderr);
    return run.json.data;
  }
  async replies(space: Space, { size = 100, without = [] as Database[], rows = {} as Record<string, string[]>, unread = [] as string[] } = {}): Promise<string> {
    const { queries, pages } = await this.ok(["sync", "places"]);
    const folder = join(dirname(this.root), `places-${made += 1}`);
    await mkdir(folder);
    for (const { database, query } of queries as Array<{ database: Database; query: any }>) {
      if (without.includes(database)) continue;
      const found = (space[database] ?? []).filter((row) => row.trash !== true).map((row) => pageOf(database, row, this.language)).filter((page) => query.filter.and.every((clause: any) => holds(page, clause)));
      for (let n = 0; n === 0 || n * size < found.length; n += 1) await writeFile(join(folder, `places.${database}.${n + 1}.json`), JSON.stringify({ object: "list", results: found.slice(n * size, (n + 1) * size), has_more: (n + 1) * size < found.length }));
    }
    for (const id of pages as string[]) if (!unread.includes(id)) await writeFile(join(folder, `places.page.${id}.json`), JSON.stringify(rows[id] === undefined ? { gone: true } : { object: "page", id, properties: { [NAMES[this.language].Area]: { type: "relation", relation: rows[id].map((area) => ({ id: area })), has_more: false } } }));
    return folder;
  }
  async plan(space: Space = {}, { now = AS_OF, plan, ...read }: { now?: string; plan?: unknown; without?: Database[]; rows?: Record<string, string[]>; unread?: string[] } = {}): Promise<any> {
    const folder = await this.replies(space, read);
    return this.ok(["sync", "places", "--input", folder, ...(plan === undefined ? [] : ["--plan", await jsonFile(this.root, plan)])], now);
  }
  async question(plan: any, suggestions: Record<string, string | null> = {}, args: readonly string[] = []): Promise<any> {
    const open = plan.ask.filter((item: any) => item.suggested.length === 0).map((item: any) => ({ key: item.key, area: suggestions[item.title] ?? null }));
    return this.ok(["sync", "places-question", "--plan", await jsonFile(this.root, plan), "--input", await jsonFile(this.root, { suggestions: open }), ...args]);
  }
  async record(plan: any, answers: ReadonlyArray<Record<string, unknown>>, now = AS_OF): Promise<CliRun> {
    return this.cli(["sync", "places-record", "--plan", await jsonFile(this.root, plan), "--input", await jsonFile(this.root, { answers })], now);
  }
  async apply(proposals: readonly unknown[], now = AS_OF): Promise<any> {
    const created = await this.ok(["proposal", "new", "--input", await jsonFile(this.root, withPassages({ proposals: [...proposals] }))], now);
    return this.ok(["apply", "--input", await jsonFile(this.root, { decisions: created.created.map((item: any) => ({ proposal: item.id, action: "approve", decided_at: now, decided_by: "chat" })) })], now);
  }
  async left(): Promise<string[]> { return JSON.parse(await readFile(join(this.root, "_assistant", "places.json"), "utf8")).left.map((entry: any) => entry.key); }
}

export async function places(context: TestContext, notes: readonly NoteSpec[] = [], { language = "en", ...options }: WorldOptions & { language?: Language } = {}): Promise<Places> {
  const root = await world(context, [...GROUND, ...notes], { ...options, modules: { planning: true, ...options.modules } });
  const path = join(root, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  Object.assign(config.notion.databases, { projects: DATABASES.projects, goals: DATABASES.goals, meetings: "0d000000-0000-4000-8000-000000000004", inbox: "0d000000-0000-4000-8000-000000000005", documents: "0d000000-0000-4000-8000-000000000006" });
  if (language === "es") {
    config.notion.language = "es";
    config.settings = { ...config.settings, language: "es" };
    config.notion.tasks.properties = { ...config.notion.tasks.properties, title: "Nombre", status: "Estado", area: "Área", project: "Proyecto" };
  }
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
  const made = new Places(root);
  made.language = language;
  return made;
}

export const taskKey = (n: number) => `no_area:notion:${taskPage(n)}`;
export const pick = (items: readonly any[], ...fields: string[]) => items.map((item) => fields.map((field) => item[field]));
