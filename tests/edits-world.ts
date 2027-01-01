import { cp, mkdir, mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";

import { parseFrontmatter, serializeFrontmatter, serializeNewFile } from "../src/lib/frontmatter.ts";
import type { NotionAnswer } from "../src/lib/notion-read.ts";
import { notionValue, parsePublishRender, publishItems, readValue, sameField, type PublishResult } from "../src/lib/notion-write.ts";
import { brain, fixtureCopy } from "./helpers.ts";
import { emptyReplies, ignoreRuns } from "./pull-fixture.ts";

type Json = Record<string, any>;

export type StepKind = "type" | "set_back" | "clear" | "add_fact" | "unreadable" | "brain_writes" | "brain_agrees" | "brain_drops" | "pull" | "publish" | "read_list" | "answer";
export interface Step { id: number; kind: StepKind; cell: number; pick: number }
export type Answer = "all" | "none" | "some" | "fix";

export interface Hands {
  skill: "as_told" | "blind" | "knows_the_pull";
  render?: (items: Json[], world: World) => Json[];
  answer?: (input: Json) => Json;
  record?: (records: Json[]) => Json[];
}

export class Broken extends Error {}

interface Cell { page: string; name: string; field: string; kind: "text" | "date" | "page" | "pages" }
interface Page { note: string; database: string; database_id: string; path: string; type: string; edited: string; types: Record<string, string>; values: Record<string, unknown>; facts: Record<string, string> | null; loose: string | null }
interface Typed { cell: string; value: unknown; settled: boolean; answered?: true }
interface Shown { items: Json[]; list: string | null; at: number }

const START = Date.parse("2026-12-10T09:00:00Z");
const HOUR = 60;
const PULL_LIMIT = 3 * HOUR;
const KEY_FACTS = "Key Facts";
const PROJECT = "2b3c4d5e-6f7a-4b9c-8d1e-2f3a4b5c6d7e";
const MARIA = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
const GOAL = "5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b";
const ORGS = [1, 2, 3, 4, 5].map((n) => ({ id: `org-aaaa000${n}`, page: `d1000000-0000-4000-8000-00000000000${n}`, title: `Client ${n}` }));
const PATHS: Record<string, string> = { [PROJECT]: "projects/acme-website/project.md", [MARIA]: "knowledge/people/maria-lopez.md", [GOAL]: "goals/grow-consulting-to-10k-eur-per-month.md" };
const NEVER_EMPTY = new Set(["Name", "Summary", "Why"]);

const CELLS: readonly Cell[] = [
  { page: PROJECT, name: "Summary", field: "summary", kind: "text" },
  { page: PROJECT, name: `${KEY_FACTS}/budget`, field: "facts.budget", kind: "text" },
  { page: PROJECT, name: `${KEY_FACTS}/launch_date`, field: "facts.launch_date", kind: "text" },
  { page: PROJECT, name: "Client", field: "client", kind: "page" },
  { page: PROJECT, name: "People", field: "people", kind: "pages" },
  { page: MARIA, name: "Role", field: "facts.role", kind: "text" },
  { page: MARIA, name: "Summary", field: "summary", kind: "text" },
  { page: MARIA, name: "Org", field: "org", kind: "page" },
  { page: GOAL, name: "Why", field: "why", kind: "text" },
  { page: GOAL, name: "Deadline", field: "facts.deadline", kind: "date" },
  { page: PROJECT, name: "Name", field: "title", kind: "text" },
];

const WEIGHTS: ReadonlyArray<readonly [StepKind, number]> = [
  ["type", 7], ["set_back", 1], ["clear", 4], ["add_fact", 1], ["unreadable", 1], ["brain_writes", 5], ["brain_agrees", 1], ["brain_drops", 1], ["pull", 6], ["publish", 5], ["read_list", 4], ["answer", 5],
];

const USUAL_NEXT: Partial<Record<StepKind, readonly StepKind[]>> = {
  type: ["pull"], clear: ["pull"], add_fact: ["pull"], pull: ["read_list", "read_list", "unreadable"], unreadable: ["pull", "brain_writes", "brain_writes"],
  read_list: ["answer", "brain_writes"], brain_writes: ["answer", "pull", "pull", "publish"], answer: ["publish"], publish: ["pull"],
};

export function dice(seed: number): () => number {
  let state = (seed * 0x9e3779b1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function sequence(seed: number, length = 20): Step[] {
  const roll = dice(seed);
  const total = WEIGHTS.reduce((sum, [, weight]) => sum + weight, 0);
  const favourite = Math.floor(roll() * CELLS.length);
  let last: StepKind | undefined;
  return Array.from({ length }, (_, id) => {
    let left = roll() * total;
    const usual = last === undefined ? undefined : USUAL_NEXT[last];
    const any = WEIGHTS.find(([, weight]) => (left -= weight) < 0)![0];
    const kind = usual !== undefined && roll() < 0.8 ? usual[Math.floor(roll() * usual.length)]! : any;
    last = kind;
    const cell = roll() < 0.85 ? favourite : Math.floor(roll() * CELLS.length);
    return { id, kind, cell, pick: Math.floor(roll() * 1000) };
  });
}

export const inWords = (steps: readonly Step[]): string => steps.map((step) => `${step.id}:${step.kind}(${CELLS[step.cell]!.name}, ${step.pick})`).join("\n  ");

const cellKey = (page: string, name: string): string => `${page} ${name}`;
const words = (value: unknown): string => value === undefined || value === null || (Array.isArray(value) && value.length === 0) ? "nothing" : typeof value === "string" ? value : JSON.stringify(value);
const same = (a: unknown, b: unknown): boolean => sameField("projects", "Summary", a ?? null, b ?? null) || (words(a) === "nothing" && words(b) === "nothing");

let ready: Promise<string> | undefined;
const removals: Array<() => Promise<void>> = [];
export const removeTemplate = async (): Promise<void> => { ready = undefined; for (const remove of removals.splice(0)) await remove(); };

async function template(): Promise<string> {
  const dir = await fixtureCopy({ after: (remove: () => Promise<void>) => { removals.push(remove); } } as unknown as TestContext);
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  config.notion.databases = Object.fromEntries(["areas", "goals", "key_results", "projects", "people", "orgs"].map((name) => [name, config.notion.databases[name]]));
  config.notion.tasks.database = "";
  await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  await rm(join(dir, "_proposals"), { recursive: true, force: true });
  await mkdir(join(dir, "_proposals"));
  for (const org of ORGS) await writeFile(join(dir, `knowledge/orgs/client-${org.title.at(-1)}.md`), serializeNewFile({ id: org.id, type: "org", title: org.title, summary: `${org.title}, made up.`, lifecycle: "reviewed", sources: ["mtg-5r2k8v3a"], notion: org.page, created: "2026-12-01", updated: "2026-12-01" }, "\nMade up.\n"));
  await ignoreRuns(dir);
  for (const folder of [".claude", ".agents"]) await rm(join(dir, folder), { recursive: true, force: true });
  return dir;
}

export class World {
  minute = 0;
  at = 0;
  readonly pages = new Map<string, Page>();
  readonly typed = new Map<string, Typed>();
  readonly said: string[] = [];
  private plan: { file: string; minute: number } | null = null;
  private shown: Shown | null = null;
  private lastBrainWrite = -1;
  private lastApply = -1;
  private files = 0;
  private atPull = new Map<string, unknown>();
  private before = new Map<string, unknown>();
  readonly dir: string;
  readonly folder: string;
  readonly hands: Hands;

  private constructor(dir: string, folder: string, hands: Hands) { this.dir = dir; this.folder = folder; this.hands = hands; }

  static async make(hands: Hands): Promise<World> {
    ready ??= template();
    const folder = await mkdtemp(join(tmpdir(), "edits-world-"));
    const dir = join(folder, "brain");
    await cp(await ready, dir, { recursive: true });
    const world = new World(dir, folder, hands);
    await world.publishEverything();
    return world;
  }

  async remove(): Promise<void> { await rm(this.folder, { recursive: true, force: true, maxRetries: 5 }); }

  now(more = 0): string { return new Date(START + (this.minute + more) * 60_000).toISOString().replace(".000Z", "Z"); }

  async run(args: readonly string[]): Promise<{ code: number; json: Json; stdout: string }> { return brain([...args, "--brain", this.dir, "--now", this.now(), "--json"]); }

  async ok(args: readonly string[]): Promise<Json> {
    const result = await this.run(args);
    if (result.code !== 0) throw new Broken(`brain ${args.join(" ")} ended with ${result.code}: ${result.stdout}`);
    return result.json.data;
  }

  async file(value: unknown): Promise<string> {
    const path = join(this.folder, `file-${this.files += 1}.json`);
    await writeFile(path, JSON.stringify(value));
    return path;
  }

  private async publishEverything(): Promise<void> {
    const { items } = await this.ok(["sync", "render", "--changed", "--preview"]);
    const records: Json[] = [];
    for (const item of items as Json[]) {
      if (typeof item.page_id !== "string") continue;
      const { "Last Synced": _synced, ...properties } = item.properties;
      const values = Object.fromEntries(Object.entries(properties as Json).map(([name, property]) => [name, property.value ?? null]));
      const page: Page = { note: item.id, database: item.database, database_id: item.database_id, path: "", type: item.type, edited: this.now(-600), types: Object.fromEntries(Object.entries(properties as Json).map(([name, property]) => [name, property.type])), values, facts: null, loose: null };
      if (item.database === "projects") { page.facts = factsOf(String(values[KEY_FACTS] ?? "")); delete values[KEY_FACTS]; }
      this.pages.set(item.page_id, page);
      records.push({ id: item.id, notion: item.page_id, synced_at: this.now(-600), published: { ...values, ...(page.facts === null ? {} : { [KEY_FACTS]: factsText(page) }) } });
    }
    await this.ok(["sync", "record", "--input", await this.file({ records })]);
  }

  valueOf(page: string, name: string): unknown {
    const found = this.pages.get(page)!;
    if (name.startsWith(`${KEY_FACTS}/`)) return found.facts![name.slice(KEY_FACTS.length + 1)] ?? null;
    return name === KEY_FACTS ? factsText(found) : found.values[name] ?? null;
  }

  private put(page: string, name: string, value: unknown): void {
    const found = this.pages.get(page)!;
    if (name.startsWith(`${KEY_FACTS}/`)) { const key = name.slice(KEY_FACTS.length + 1); if (value === null) delete found.facts![key]; else found.facts![key] = String(value); }
    else found.values[name] = value;
    found.edited = this.now();
  }

  private types(page: string, name: string, value: unknown): void {
    if (same(this.valueOf(page, name), value)) return;
    this.put(page, name, value);
    this.typed.set(cellKey(page, name), { cell: cellKey(page, name), value, settled: false });
    this.said.push(`the person types ${words(value)} in ${name}`);
  }

  private fresh(cell: Cell, step: Step, who: string): unknown {
    if (cell.kind === "text") return `${who} ${step.id}`;
    if (cell.kind === "date") return { start: new Date(START + (step.id * 2 + (who === "typed" ? 0 : 1) + 200) * 86_400_000).toISOString().slice(0, 10), end: null };
    if (cell.kind === "page") return [ORGS[(step.pick + (who === "typed" ? 0 : 1)) % ORGS.length]!.page];
    const people = [...this.pages].filter(([, page]) => page.type === "person").map(([id]) => id).sort();
    return people.filter((_, index) => ((step.pick >> index) & 1) === 1);
  }

  async note(page: string): Promise<{ attributes: Json; save: (attributes: Json) => Promise<void> }> {
    const path = join(this.dir, PATHS[page]!);
    const document = parseFrontmatter(await readFile(path, "utf8"));
    return { attributes: document.attributes as Json, save: async (attributes) => { document.attributes = attributes; await writeFile(path, serializeFrontmatter(document)); } };
  }

  private pageOf(id: unknown): string | undefined { return [...this.pages].find(([, page]) => page.note === id)?.[0] ?? ORGS.find((org) => org.id === id)?.page; }

  async held(cell: Cell): Promise<unknown> {
    const { attributes } = await this.note(cell.page);
    return this.inNotionForm(cell, cell.field.startsWith("facts.") ? attributes.facts?.[cell.field.slice(6)] : attributes[cell.field]);
  }

  private inNotionForm(cell: Cell, value: any): unknown {
    if (cell.kind === "page") return value === undefined || value === null ? [] : [this.pageOf(value)];
    if (cell.kind === "pages") return (value ?? []).map((id: string) => this.pageOf(id)).filter((page: string | undefined) => page !== undefined).sort();
    if (value === undefined || value === null) return null;
    return cell.kind === "date" ? { start: /^\d{4}-\d{2}$/.test(String(value)) ? `${String(value)}-01` : String(value), end: null } : String(value);
  }

  private async brainWrites(cell: Cell, value: unknown): Promise<void> {
    const { attributes, save } = await this.note(cell.page);
    const stored = cell.kind === "page" ? this.pages.get(String((value as unknown[])[0]))?.note : cell.kind === "pages" ? (value as string[]).map((page) => this.pages.get(page)!.note) : cell.kind === "date" ? (value as Json | null)?.start : value ?? undefined;
    if (cell.field.startsWith("facts.")) {
      const field = cell.field.slice(6);
      const today = this.now().slice(0, 10);
      const { [field]: _old, ...facts } = attributes.facts ?? {};
      attributes.facts = stored === undefined ? facts : { ...facts, [field]: stored };
      if (Object.keys(attributes.facts).length === 0) delete attributes.facts;
      attributes.timeline = [
        ...(attributes.timeline ?? []).map((entry: Json) => entry.field === field && entry.assessment === "accepted" ? { ...entry, until: today, assessment: "superseded" } : entry),
        ...(stored === undefined ? [] : [{ field, value: stored, from: today, learned: today, source: "mtg-5r2k8v3a", assessment: "accepted" }]),
      ];
    } else if (stored === undefined) delete attributes[cell.field];
    else attributes[cell.field] = stored;
    await save(attributes);
    this.lastBrainWrite = this.at;
    this.said.push(`the brain has ${words(value)} for ${cell.name}`);
  }

  cells(): Cell[] {
    const added = Object.keys(this.pages.get(PROJECT)!.facts!).filter((key) => !CELLS.some((cell) => cell.page === PROJECT && cell.field === `facts.${key}`));
    return [...CELLS, ...added.map((key): Cell => ({ page: PROJECT, name: `${KEY_FACTS}/${key}`, field: `facts.${key}`, kind: "text" }))];
  }

  async take(step: Step): Promise<void> {
    this.at += 1;
    this.minute += 2 + (step.pick % 7);
    const cell = CELLS[step.cell]!;
    const before = this.before = new Map<string, unknown>();
    for (const one of this.cells()) before.set(cellKey(one.page, one.name), await this.held(one));
    const allowed = await this.act(step, cell);
    for (const one of this.cells()) {
      const key = cellKey(one.page, one.name);
      const now = await this.held(one);
      const typed = this.typed.get(key);
      if (typed !== undefined && !typed.settled && same(now, typed.value)) typed.settled = true;
      if (same(before.get(key) ?? null, now)) continue;
      if (allowed === "brain" || allowed.some((entry) => entry.cell === key && same(entry.value, now))) continue;
      throw new Broken(`the brain's ${one.name} went from ${words(before.get(key))} to ${words(now)}, which nobody was shown and said yes to`);
    }
  }

  private async act(step: Step, cell: Cell): Promise<"brain" | Array<{ cell: string; value: unknown }>> {
    switch (step.kind) {
      case "type": this.types(cell.page, cell.name, this.fresh(cell, step, "typed")); return [];
      case "set_back": {
        const published = (await this.note(cell.page)).attributes.notion_published ?? {};
        this.types(cell.page, cell.name, cell.name.startsWith(KEY_FACTS) ? factsOf(String(published[KEY_FACTS] ?? ""))[cell.name.slice(KEY_FACTS.length + 1)] ?? null : published[cell.name] ?? null);
        this.typed.delete(cellKey(cell.page, cell.name));
        return [];
      }
      case "clear": this.types(cell.page, cell.name, cell.kind.startsWith("page") ? [] : null); return [];
      case "add_fact": this.types(PROJECT, `${KEY_FACTS}/extra_${step.id}`, `typed ${step.id}`); return [];
      case "unreadable": {
        const page = this.pages.get(PROJECT)!;
        page.loose = page.loose === null ? `call legal ${step.id}` : null;
        page.edited = this.now();
        this.said.push(page.loose === null ? "the person takes the loose line out of Key Facts" : "the person types a loose line in Key Facts");
        return [];
      }
      case "brain_writes": await this.brainWrites(cell, this.fresh(cell, step, "brain")); return "brain";
      case "brain_agrees": { const value = this.valueOf(cell.page, cell.name); if (words(value) !== "nothing") await this.brainWrites(cell, value); return "brain"; }
      case "brain_drops": if (!NEVER_EMPTY.has(cell.name)) await this.brainWrites(cell, cell.kind.startsWith("page") ? [] : null); return "brain";
      case "pull": await this.pull(step.pick % 4 === 0, step.pick % 5 !== 0, step.pick % 9 !== 0); return [];
      case "publish": await this.publish(step.pick % 2 === 0 ? "hand" : "program", cell, step); return [];
      case "read_list": await this.read(); return [];
      case "answer": return this.answer((["all", "all", "none", "some", "fix"] as const)[step.pick % 5]!, step);
    }
  }

  async pull(whole: boolean, attended: boolean, applied: boolean): Promise<void> {
    const since = (await this.ok(["sync", "properties"])).since as Record<string, string | null>;
    const cut = whole ? {} : since;
    const rows = [...this.pages].filter(([, page]) => (cut[page.database] ?? null) === null || page.edited >= cut[page.database]!)
      .map(([page_id, page]) => ({ database: page.database, page_id, last_edited: page.edited, properties: { ...page.values, ...(page.facts === null ? {} : { [KEY_FACTS]: factsText(page) }) } }));
    this.atPull = new Map([...this.pages].flatMap(([id, page]) => [...Object.keys(page.values), KEY_FACTS].filter((name) => name !== KEY_FACTS || page.facts !== null).map((name): [string, unknown] => [`${id} ${name}`, this.valueOf(id, name)])));
    const folder = await emptyReplies(this.dir, join(this.folder, `replies-${this.files += 1}`), this.now());
    const rowsFile = join(folder, "rows.json");
    await writeFile(rowsFile, JSON.stringify({ rows }));
    await utimes(rowsFile, new Date(this.now()), new Date(this.now()));
    const output = join(this.folder, `snapshot-${this.files}.json`);
    await this.ok(["sync", "snapshot", "--input", folder, "--output", output, ...(whole ? [] : ["--since", await this.file({ since })])]);
    const file = await this.file(await this.ok(["sync", "plan", "--input", output]));
    this.plan = { file, minute: this.minute };
    if (!applied) { this.said.push("a run reads Notion and plans, and applies nothing"); return; }
    await this.ok(["sync", "apply", "--input", file, ...(attended ? [] : ["--skip-conflicted"])]);
    this.lastApply = this.at;
    this.said.push(`${attended ? "a session" : "a scheduled run"} reads ${whole ? "all of Notion" : "what changed in Notion"} and applies the plan`);
  }

  private async read(): Promise<void> {
    const { waiting } = await this.ok(["proposal", "list", "--waiting"]);
    const items = (waiting as Json[]).filter((item) => item.kind === "notion_correction");
    for (const item of items) {
      const typed = this.typed.get(cellKey(item.page, item.property));
      if (typed?.answered === true && same(typed.value, item.notion_value)) throw new Broken(`${words(typed.value)} in ${item.property} was answered for, and it is asked about again`);
    }
    const asked = await this.run(["sync", "edits", "--all"]);
    const list = asked.code === 0 ? String(asked.json.data.list) : null;
    if (asked.code === 0) {
      const text = `${asked.json.data.text}\n${asked.json.data.deleted.text}`;
      for (const item of items) for (const value of [item.before, item.after]) if (typeof value === "string" && /^(?:typed|brain) /.test(value) && !text.includes(value)) throw new Broken(`${value} waits for an answer and the question doesn't show it: ${text}`);
    }
    this.shown = { items, list, at: this.at };
    this.said.push(`the person reads the question: ${items.map((item) => `${item.property}: ${words(item.before)} → ${words(item.after)}`).join("; ") || "nothing waits"}`);
  }

  private async answer(how: Answer, step: Step): Promise<Array<{ cell: string; value: unknown }>> {
    if (this.shown === null || this.shown.items.length === 0) return [];
    const { items, list, at } = this.shown;
    this.shown = null;
    const fixable = (item: Json): boolean => typeof item.after === "string" && /^typed /.test(item.after);
    const emptied = (item: Json): boolean => NEVER_EMPTY.has(item.property) && item.after === null;
    const chosen = items.map((item, index) => ({ item, action: emptied(item) ? (how === "fix" ? "fix" : "reject") : how === "none" ? "reject" : how === "some" ? (((step.pick >> index) & 1) === 1 ? "approve" : "reject") : how === "fix" && fixable(item) ? "fix" : "approve" }));
    const input = { decisions: chosen.map(({ item, action }) => ({ proposal: item.id, action, note: "the answer", ...(action === "fix" ? { fixes: [{ value: `fixed ${step.id}` }] } : {}), decided_at: this.now(), decided_by: "chat" })), ...(list === null ? {} : { list }) };
    const result = await this.run(["apply", "--input", await this.file(this.hands.answer?.(input) ?? input)]);
    this.said.push(`the person answers "${how}"${at === this.at - 1 ? "" : ", late"}: ${result.json.data?.other_list === true ? "the list is another" : (result.json.data?.decisions ?? []).map((item: Json) => item.reason ?? item.result).join(", ")}`);
    if (result.json.data === undefined) throw new Broken(`the answer was refused: ${result.stdout}`);
    if (result.json.data.other_list === true) return [];
    const taken: Array<{ cell: string; value: unknown }> = [];
    for (const { item, action } of chosen) {
      const outcome = (result.json.data.decisions as Json[]).find((entry) => entry.proposal === item.id)!;
      const cell = this.cells().find((one) => one.page === item.page && one.name === item.property) ?? { page: item.page, name: item.property, field: item.field, kind: "text" as const };
      const key = cellKey(cell.page, cell.name);
      const typed = this.typed.get(key);
      const done = outcome.result === "applied" || (outcome.result === "closed" && action === "reject");
      const [saw, holds] = [this.inNotionForm(cell, item.before), this.before.get(key) ?? null];
      if (done && !same(saw, holds) && !same(this.inNotionForm(cell, item.after), holds)) throw new Broken(`the "${action}" on ${item.property} was given for ${words(saw)}, and it was applied to ${words(holds)}, which the person hadn't seen`);
      if (done && typed !== undefined && same(typed.value, item.notion_value)) Object.assign(typed, { settled: true, answered: true });
      if (outcome.result === "applied") taken.push({ cell: key, value: action === "fix" ? `fixed ${step.id}` : this.inNotionForm(cell, item.after) });
      const untouched = this.lastApply > this.lastBrainWrite && at > this.lastApply;
      if (!done && untouched) throw new Broken(`the person answered the question on ${item.property} as it stands, and it can't be answered: ${outcome.reason}`);
    }
    return taken;
  }

  private publishes(page: string, name: string, value: unknown, who: string): void {
    const found = this.pages.get(page)!;
    const names = name === KEY_FACTS ? [...new Set([...Object.keys(found.facts!), ...Object.keys(factsOf(String(value ?? "")))])].map((key) => `${KEY_FACTS}/${key}`) : [name];
    const next = name === KEY_FACTS ? factsOf(String(value ?? "")) : null;
    if (name === KEY_FACTS && found.loose !== null) throw new Broken(`${who} wrote over the line "${found.loose}" in Key Facts`);
    for (const one of names) {
      const sent = next === null ? value : next[one.slice(KEY_FACTS.length + 1)] ?? null;
      const typed = this.typed.get(cellKey(page, one));
      if (typed !== undefined && !typed.settled && !same(typed.value, sent)) throw new Broken(`${who} wrote ${words(sent)} over ${words(typed.value)}, which the person typed in ${one} and hasn't answered for`);
      this.typed.delete(cellKey(page, one));
    }
    if (next !== null) found.facts = next; else found.values[name] = value;
    found.edited = this.now();
    this.said.push(`${who} writes ${words(value)} in ${name}`);
  }

  async publish(who: "hand" | "program", cell: Cell, step: Step | null): Promise<void> {
    if (this.plan === null || this.minute - this.plan.minute > PULL_LIMIT) return;
    const rendered = await this.run(["sync", "render", "--changed", "--plan", this.plan.file]);
    if (rendered.json.error?.code === "PULL_REQUIRED") return;
    if (rendered.code !== 0) throw new Broken(`the render was refused: ${rendered.stdout}`);
    this.sendsNothingRead(rendered.json.data.items);
    const data = { ...rendered.json.data, items: this.hands.render?.(rendered.json.data.items, this) ?? rendered.json.data.items };
    const meanwhile = step !== null && step.pick % 3 === 0 ? () => { this.minute += 1; this.types(cell.page, cell.name, this.fresh(cell, { ...step, pick: step.pick + 1 }, "typed")); } : null;
    const records = who === "hand" ? this.byHand(data.items, meanwhile) : await this.byProgram(data, meanwhile);
    if (records.length > 0) await this.ok(["sync", "record", "--input", await this.file({ records: this.hands.record?.(records) ?? records })]);
  }

  private sendsNothingRead(items: readonly Json[]): void {
    for (const { cell, value, settled } of this.typed.values()) {
      const [page, name] = [cell.slice(0, cell.indexOf(" ")), cell.slice(cell.indexOf(" ") + 1)];
      const key = name.startsWith(`${KEY_FACTS}/`) ? name.slice(KEY_FACTS.length + 1) : null;
      const whole = key === null ? name : KEY_FACTS;
      const properties = items.find((item) => item.page_id === page && item.action === "update")?.properties ?? {};
      const part = (held: unknown): unknown => key === null ? held : factsOf(String(held ?? ""))[key] ?? null;
      if (settled || !Object.hasOwn(properties, whole) || !same(part(this.atPull.get(`${page} ${whole}`)), value)) continue;
      if (!same(part(properties[whole].value), value)) throw new Broken(`the render sends ${words(part(properties[whole].value))} for ${name}, where a run had read ${words(value)} and nobody has answered for it`);
    }
  }

  private byHand(items: readonly Json[], meanwhile: (() => void) | null): Json[] {
    const records: Json[] = [];
    meanwhile?.();
    for (const item of items) {
      const page = this.pages.get(item.page_id);
      if (page === undefined || item.action !== "update") continue;
      const published = { ...item.published };
      for (const [name, property] of Object.entries(item.properties as Json)) {
        if (name === "Last Synced") continue;
        const was = item.was as Json | undefined;
        const held = this.valueOf(item.page_id, name);
        if (this.hands.skill === "knows_the_pull" && words(held) !== words(this.atPull.get(`${item.page_id} ${name}`))) { delete published[name]; continue; }
        const moved = was !== undefined && Object.hasOwn(was, name) ? !sameField(page.database, name, held, was[name]) : page.edited > this.pulledAt();
        if (this.hands.skill === "as_told" && was !== undefined && moved) { delete published[name]; continue; }
        this.publishes(item.page_id, name, property.value ?? null, "an agent, by hand,");
      }
      records.push({ id: item.id, notion: item.page_id, synced_at: this.now(), published });
    }
    return records;
  }

  private pulledAt(): string { return new Date(START + this.plan!.minute * 60_000).toISOString().replace(".000Z", "Z"); }

  private async byProgram(render: Json, meanwhile: (() => void) | null): Promise<Json[]> {
    let busy = meanwhile;
    let broken: Broken | null = null;
    const send = async (method: string, path: string, body: unknown): Promise<NotionAnswer> => {
      const [, kind, id, more] = path.split("?")[0]!.split("/");
      if (kind === "databases") return { status: 200, headers: {}, body: { data_sources: [{ id: id! }] } };
      const byDatabase = [...this.pages.values()].filter((page) => page.database_id === id);
      if (kind === "data_sources" && more === undefined) return { status: 200, headers: {}, body: { properties: { ...Object.fromEntries(byDatabase.flatMap((page) => Object.entries(page.types).map(([name, type]) => [name, { id: name, name, type }]))), "Last Synced": { id: "ls", type: "date" } } } };
      const page = this.pages.get(id!);
      if (kind !== "pages" || page === undefined) return { status: 404, headers: {}, body: { code: "object_not_found" } };
      if (method === "PATCH") {
        if (busy !== null) { const types = busy; busy = null; types(); return { status: 429, headers: { "retry-after": "1" }, body: { code: "rate_limited" } }; }
        for (const [name, property] of Object.entries((body as { properties: Json }).properties)) if (name !== "Last Synced") {
          try { this.publishes(id!, name, read(page.types[name]!, property), "the program"); } catch (error) { if (error instanceof Broken) broken ??= error; throw error; }
        }
      }
      const values = { ...page.values, ...(page.facts === null ? {} : { [KEY_FACTS]: factsText(page) }) };
      return { status: 200, headers: {}, body: { object: "page", id, last_edited_time: page.edited, properties: Object.fromEntries(Object.entries(values).map(([name, value]) => [name, asNotion(page.types[name]!, value)])) } };
    };
    const baselines = new Map<string, Json>();
    for (const item of render.items as Json[]) if (PATHS[item.page_id] !== undefined) baselines.set(item.id, (await this.note(item.page_id)).attributes.notion_published ?? {});
    const results: PublishResult[] = [];
    let clock = 0;
    await publishItems(send, { root: this.dir, render: parsePublishRender(render), readFrom: this.pulledAt(), baseline: (id) => baselines.get(id) ?? {}, now: () => new Date(this.now()) }, results, { sleep: async (ms: number) => { clock += ms; }, clock: () => clock, interval: 0, timeout: 60_000, backoff: [1], patience: 60_000 } as never);
    if (broken !== null) throw broken;
    return results.filter((item) => item.result === "written").map((item) => ({ id: item.id, notion: item.page_id, synced_at: this.now(), published: item.recorded ?? {} }));
  }

  async settle(): Promise<void> {
    const project = this.pages.get(PROJECT)!;
    if (project.loose !== null) { project.loose = null; project.edited = this.now(); }
    for (let round = 0; round < 3; round += 1) {
      for (const kind of ["pull", "read_list", "answer", "publish"] as const) await this.take({ id: 1000 + round, kind, cell: 0, pick: kind === "answer" ? 0 : 1 });
    }
    await this.take({ id: 1100, kind: "pull", cell: 0, pick: 4 });
    const plan = JSON.parse(await readFile(this.plan!.file, "utf8")) as Json;
    const left = [...plan.corrections, ...plan.withdrawn, ...plan.conflicts].map((item: Json) => `${item.property ?? item.proposal}: ${item.code ?? item.reason ?? "asked"}`);
    if (left.length > 0) throw new Broken(`with everything answered and published, the plan still has ${left.join(", ")}`);
    for (const cell of this.cells()) {
      const [there, here] = [this.valueOf(cell.page, cell.name), await this.held(cell)];
      if (!same(there, here)) throw new Broken(`with everything answered and published, ${cell.name} is ${words(there)} in Notion and ${words(here)} in the brain`);
    }
    const lint = await this.run(["lint"]);
    const errors = (lint.json.data.issues as Json[]).filter((issue) => issue.severity === "error" && issue.rule !== "product-file");
    if (errors.length > 0) throw new Broken(`the brain doesn't pass its own check: ${JSON.stringify(errors).slice(0, 600)}`);
  }
}

function factsOf(text: string): Record<string, string> {
  return Object.fromEntries(text.split(" · ").filter((part) => part.includes(": ")).map((part) => [part.slice(0, part.indexOf(": ")).toLowerCase().replaceAll(" ", "_"), part.slice(part.indexOf(": ") + 2)]));
}

function factsText(page: Page): string | null {
  const parts = Object.keys(page.facts!).sort().map((key) => `${key[0]!.toUpperCase()}${key.slice(1).replaceAll("_", " ")}: ${page.facts![key]}`);
  return [...parts, ...(page.loose === null ? [] : [page.loose])].join(" · ") || null;
}

function asNotion(type: string, value: unknown): Json {
  const encoded = notionValue(type, value) as Json;
  if (type === "title" || type === "rich_text") return { type, [type]: encoded[type].map((part: Json) => ({ ...part, plain_text: part.text.content })) };
  return { type, ...encoded, ...(type === "relation" ? { has_more: false } : {}) };
}

function read(type: string, given: Json): unknown {
  return readValue(type === "title" || type === "rich_text" ? { type, [type]: given[type].map((part: Json) => ({ ...part, plain_text: part.text.content })) } : { type, ...given, has_more: false });
}

export interface Failure { seed: number; steps: Step[]; message: string; said: string[] }

export async function play(steps: readonly Step[], hands: Hands, settles = true): Promise<{ message: string; said: string[] } | null> {
  const world = await World.make(hands);
  try {
    for (const step of steps) await world.take(step);
    if (settles) await world.settle();
    return null;
  } catch (error) {
    if (error instanceof Broken) return { message: error.message, said: world.said };
    throw error;
  } finally {
    await world.remove();
  }
}

export async function shortest(steps: readonly Step[], hands: Hands, message: string, settles = true): Promise<Step[]> {
  const kind = (text: string): string => text.replace(/\d+/g, "#").split(" ").slice(0, 3).join(" ");
  let left = [...steps];
  for (let size = Math.ceil(left.length / 2); size >= 1; size = size === 1 ? 0 : Math.ceil(size / 2)) {
    for (let from = 0; from < left.length;) {
      const fewer = [...left.slice(0, from), ...left.slice(from + size)];
      const failed = await play(fewer, hands, settles);
      if (failed !== null && kind(failed.message) === kind(message)) left = fewer; else from += size;
    }
  }
  return left;
}

export async function firstFailure(seeds: Iterable<number>, hands: Hands): Promise<Failure | null> {
  for (const seed of seeds) {
    const steps = sequence(seed);
    const failed = await play(steps, hands);
    if (failed === null) continue;
    const few = await shortest(steps, hands, failed.message);
    const again = (await play(few, hands))!;
    return { seed, steps: few, ...again };
  }
  return null;
}

export const report = (failure: Failure): string => `seed ${failure.seed}: ${failure.message}\nThe shortest sequence:\n  ${inWords(failure.steps)}\nWhat happened:\n  ${failure.said.join("\n  ")}`;
