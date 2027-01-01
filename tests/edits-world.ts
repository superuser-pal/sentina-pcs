import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { promisify } from "node:util";

import { runCli } from "../src/cli.ts";
import { openBrain } from "../src/lib/brain.ts";
import { parseFrontmatter, serializeFrontmatter, serializeNewFile } from "../src/lib/frontmatter.ts";
import type { NotionAnswer } from "../src/lib/notion-read.ts";
import { notionValue, parsePublishRender, publishItems, readValue, sameField, type PublishResult } from "../src/lib/notion-write.ts";
import { marksAfterWriting, marksBeforeWriting } from "../src/lib/wording-candidates.ts";
import { Workspace } from "../src/lib/workspace.ts";
import { Documents, DOCUMENTS, writeDocuments, type DocumentStep, type Reading } from "./document-pages.ts";
import "./no-disk-flush.mjs";
import { cutAfter } from "./first-list-world.ts";
import { addGithubCopy } from "./github-copy.ts";
import { brain, fixtureCopy } from "./helpers.ts";
import { emptyReplies, ignoreRuns } from "./pull-fixture.ts";
import { MoveDesk, type MoveHands } from "./move-desk.ts";
import { EDITS, ProcessDesk, type ProcessHands } from "./process-desk.ts";
import { ownCopy, Trip, tripTemplate, type TripHands } from "./step-back-trip.ts";
import { AS_TOLD, TaskDesk, type AgentName, type Brain, type Ran, type TaskHands } from "./task-desk.ts";

type Json = Record<string, any>;

export type StepKind = "type" | "set_back" | "clear" | "add_fact" | "unreadable" | "brain_writes" | "brain_agrees" | "brain_drops" | "pull" | "publish" | "read_list" | "answer" | "type_many" | "switch" | "undo" | "lifecycle" | "exclude" | "share" | "task" | "process" | "move" | "trip" | DocumentStep;
export interface Step { id: number; kind: StepKind; cell: number; pick: number }
export type Answer = "all" | "none" | "some" | "fix" | "part";

export interface Hands {
  skill: "as_told" | "blind" | "knows_the_pull";
  render?: (items: Json[], world: World) => Json[];
  answer?: (input: Json) => Json;
  record?: (records: Json[]) => Json[];
  reply?: (edits: Json | null) => Json | null;
  replaces?: (reply: Json) => Json;
  tasks?: TaskHands;
  processes?: ProcessHands;
  moves?: MoveHands;
  trip?: TripHands;
}

export class Broken extends Error {}
class SessionCut extends Error {}

export const happened = new Map<string, number>();
const note = (what: string): void => { happened.set(what, (happened.get(what) ?? 0) + 1); };

interface Cell { page: string; name: string; field: string; kind: "text" | "date" | "page" | "pages" }
interface Page { note: string; database: string; database_id: string; path: string; type: string; edited: string; types: Record<string, string>; values: Record<string, unknown>; facts: Record<string, string> | null; loose: string | null }
interface Typed { cell: string; value: unknown; settled: boolean; answered?: true; asked?: true; taken?: true; queued?: true; early?: true }
interface Came { letter: string; id: string; cell: Cell; was: unknown; came: unknown; back: boolean }
interface Entry { n: number; at: number; values: Came[] }
interface Shown { items: Json[]; list: string | null; at: number }

const START = Date.parse("2026-12-10T09:00:00Z");
const HOUR = 60;
const PULL_LIMIT = 3 * HOUR;
const KEY_FACTS = "Key Facts";
const PROJECT = "2b3c4d5e-6f7a-4b9c-8d1e-2f3a4b5c6d7e";
const MARIA = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
const GOAL = "5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b";
const ORGS = [1, 2, 3, 4, 5].map((n) => ({ id: `org-aaaa000${n}`, page: `d1000000-0000-4000-8000-00000000000${n}`, title: `Client ${n}` }));
const PATHS: Record<string, string> = { [PROJECT]: "projects/acme-website/project.md", [MARIA]: "knowledge/people/maria-lopez.md", [GOAL]: "goals/grow-consulting-to-10k-eur-per-month.md", ...Object.fromEntries(DOCUMENTS.map(({ page, path }) => [page, path])) };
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

const LIFECYCLE: Cell = { page: MARIA, name: "Lifecycle", field: "lifecycle", kind: "text" };
export const EXCLUDED = "e1000000-0000-4000-8000-000000000001";

const WEIGHTS: ReadonlyArray<readonly [StepKind, number]> = [
  ["type", 7], ["set_back", 1], ["clear", 4], ["add_fact", 1], ["unreadable", 1], ["brain_writes", 5], ["brain_agrees", 1], ["brain_drops", 1], ["pull", 6], ["publish", 5], ["read_list", 4], ["answer", 5], ["type_many", 2], ["switch", 1], ["undo", 3], ["lifecycle", 2], ["exclude", 1], ["share", 1],
];

const USUAL_NEXT: Partial<Record<StepKind, readonly StepKind[]>> = {
  type: ["pull"], type_many: ["pull"], switch: ["type", "type_many", "clear"], share: ["type", "share", "pull"], undo: ["publish", "pull", "undo"], lifecycle: ["pull"], clear: ["pull"], add_fact: ["pull"], pull: ["read_list", "read_list", "undo", "undo", "brain_writes", "unreadable"], unreadable: ["pull", "brain_writes", "brain_writes"],
  read_list: ["answer", "brain_writes"], brain_writes: ["answer", "pull", "pull", "publish", "undo"], answer: ["publish"], publish: ["pull"],
};

const DOCUMENT_WEIGHTS: ReadonlyArray<readonly [StepKind, number]> = [["line", 7], ["reword", 2], ["drop_line", 1], ["picture", 1], ["brain_text", 4], ["pull", 5], ["publish", 5], ["type", 1], ["brain_writes", 1], ["undo", 1]];
const DOCUMENT_NEXT: Partial<Record<StepKind, readonly StepKind[]>> = { line: ["pull", "brain_text", "line"], brain_text: ["pull", "line"], pull: ["publish", "publish", "line", "brain_text"] };

export function dice(seed: number): () => number {
  let state = (seed * 0x9e3779b1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const TURNED_ON: readonly Step[] = [{ id: 100, kind: "pull", cell: 0, pick: 4 }, { id: 101, kind: "switch", cell: 0, pick: 0 }, { id: 102, kind: "pull", cell: 0, pick: 4 }];

export const sequence = (seed: number): Step[] => withTasks(seed, steps(seed, 20, WEIGHTS, USUAL_NEXT, seed % 3 === 0 ? [] : TURNED_ON));
export const documentSequence = (seed: number): Step[] => steps(seed, 14, DOCUMENT_WEIGHTS, DOCUMENT_NEXT, seed % 3 === 0 ? TURNED_ON : []);

function steps(seed: number, length: number, weights: ReadonlyArray<readonly [StepKind, number]>, next: Partial<Record<StepKind, readonly StepKind[]>>, first: readonly Step[]): Step[] {
  const roll = dice(seed);
  const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
  const favourite = Math.floor(roll() * CELLS.length);
  let last: StepKind | undefined;
  const own = Array.from({ length }, (_, id): Step => {
    let left = roll() * total;
    const usual = last === undefined ? undefined : next[last];
    const any = weights.find(([, weight]) => (left -= weight) < 0)![0];
    const kind = usual !== undefined && roll() < 0.8 ? usual[Math.floor(roll() * usual.length)]! : any;
    last = kind;
    const cell = roll() < 0.85 ? favourite : Math.floor(roll() * CELLS.length);
    return { id, kind, cell, pick: Math.floor(roll() * 1000) };
  });
  return [...first, ...own];
}

function withTasks(seed: number, steps: readonly Step[]): Step[] {
  const roll = dice(seed + 1_000_000);
  return steps.flatMap((step, index) => roll() < 0.15 ? [step, { id: 500 + index, kind: "task" as const, cell: 0, pick: Math.floor(roll() * 200_000) }] : [step]);
}

export const inWords = (steps: readonly Step[]): string => steps.map((step) => `${step.id}:${step.kind}(${CELLS[step.cell]!.name}, ${step.pick})`).join("\n  ");

const cellKey = (page: string, name: string): string => `${page} ${name}`;
const words = (value: unknown): string => value === undefined || value === null || (Array.isArray(value) && value.length === 0) ? "nothing" : typeof value === "string" ? value : JSON.stringify(value);
const same = (a: unknown, b: unknown): boolean => sameField("projects", "Summary", a ?? null, b ?? null) || (words(a) === "nothing" && words(b) === "nothing");

const exec = promisify(execFile);
let ready: Promise<string> | undefined;
const removals: Array<() => Promise<void>> = [];
export const removeTemplate = async (): Promise<void> => { ready = undefined; for (const remove of removals.splice(0)) await remove(); };

async function template(): Promise<string> {
  const dir = await fixtureCopy({ after: (remove: () => Promise<void>) => { removals.push(remove); } } as unknown as TestContext);
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  config.notion.databases = Object.fromEntries(["areas", "goals", "key_results", "projects", "people", "orgs"].map((name) => [name, config.notion.databases[name]]));
  config.notion.databases.documents = "a1000000-0000-4000-8000-00000000000c";
  config.notion.tasks.database = "";
  config.notion.tasks.properties.agent = "Who does it";
  config.notion.shared = false;
  await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  const project = join(dir, PATHS[PROJECT]!);
  await writeFile(project, (await readFile(project, "utf8")).replace("value: 80000 EUR\n    from: 2026-10-01\n    learned: 2026-10-01\n    source: mtg-5r2k8v3a", `value: 80000 EUR\n    from: 2026-10-01\n    learned: 2026-10-01\n    source: "notion:${EXCLUDED}"`));
  await rm(join(dir, "_proposals"), { recursive: true, force: true });
  await mkdir(join(dir, "_proposals"));
  for (const org of ORGS) await writeFile(join(dir, `knowledge/orgs/client-${org.title.at(-1)}.md`), serializeNewFile({ id: org.id, type: "org", title: org.title, summary: `${org.title}, made up.`, lifecycle: "reviewed", sources: ["mtg-5r2k8v3a"], notion: org.page, created: "2026-12-01", updated: "2026-12-01" }, "\nMade up.\n"));
  await writeDocuments(dir);
  await ignoreRuns(dir);
  for (const folder of [".claude", ".agents"]) await rm(join(dir, folder), { recursive: true, force: true });
  await backedUp(dir);
  return dir;
}

async function backedUp(dir: string): Promise<void> {
  const git = (...args: string[]) => exec("git", args, { cwd: dir });
  const copy = await mkdtemp(join(tmpdir(), "edits-world-copy-"));
  removals.push(() => rm(copy, { recursive: true, force: true, maxRetries: 5 }));
  await rm(join(dir, ".git"), { recursive: true, force: true });
  await git("init", "--initial-branch=main");
  await git("config", "user.name", "Test");
  await git("config", "user.email", "test@example.com");
  await git("add", "-A");
  await git("-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "-qm", "The start");
  await addGithubCopy(dir, copy);
  await git("push", "-qu", "origin", "main");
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
  private published = new Map<string, unknown>();
  private entries: Entry[] = [];
  private told: string[] = [];
  private takes = false;
  over = false;
  on = false;
  private answered = false;
  private shared = false;
  reply: Json | null = null;
  private deskMinute = 0;
  private cutsNext: number | null = null;
  readonly desk: TaskDesk;
  private commandsBeforeTheCut = 0;
  readonly processes: ProcessDesk;
  readonly moves: MoveDesk;
  readonly dir: string;
  readonly folder: string;
  readonly hands: Hands;
  readonly documents: Documents;
  readonly trip: Trip | null;

  private constructor(dir: string, folder: string, hands: Hands) {
    this.dir = dir;
    this.folder = folder;
    this.hands = hands;
    const session: Brain = { dir, run: (args) => this.deskRun(args), file: (value) => this.file(value), commit: () => this.commit(), now: () => this.deskNow(), broken: (message) => new Broken(message) };
    this.desk = new TaskDesk(session, hands.tasks ?? AS_TOLD, this.said);
    this.processes = new ProcessDesk(session, this.desk, hands.processes);
    this.moves = new MoveDesk(session, folder, this.said, () => { note("a move was cut at Notion"); throw new SessionCut(); }, hands.moves);
    this.trip = hands.trip === undefined ? null : new Trip({
      dir, folder, said: this.said, note, now: () => this.now(), passes: (minutes) => { this.minute += minutes; }, commit: () => this.commit(), file: (value) => this.file(value), broken: (message) => new Broken(message),
      step: (kind, cell, pick) => this.change({ id: this.at, kind, cell, pick }), stillIn: () => this.stillIn(),
      asksAgain: () => { this.plan = null; this.shown = null; if (this.on) for (const typed of this.typed.values()) if (!typed.settled) typed.early = true; },
    }, hands.trip);
    this.documents = new Documents({
      dir, said: this.said, note, now: () => this.now(), passes: (minutes) => { this.minute += minutes; }, ok: (args) => this.ok(args), inAJob: (args) => this.inAJob(args), file: (value) => this.file(value),
      cut: (args, writes) => this.cutRun(args, writes), run: (args) => this.run(args), broken: (message) => new Broken(message), page: (id) => this.pages.get(id)!, replaces: hands.replaces,
    });
  }

  private async inAJob(args: readonly string[]): Promise<Json> {
    const out: string[] = [];
    await runCli([...args, "--brain", this.dir, "--now", this.now(), "--json"], { io: { stdout: { write: (text) => out.push(String(text)) }, stderr: { write: () => true } }, env: { UB_RUN_JOB: "catch-up" }, homeDirectory: this.folder });
    const { ok, data } = JSON.parse(out.join(""));
    if (ok !== true) throw new Broken(`brain ${args.join(" ")} was refused in a scheduled run: ${out.join("")}`);
    return data;
  }

  private deskNow(): string { return new Date(START + this.deskMinute * 60_000).toISOString().replace(".000Z", "Z"); }

  private async commit(): Promise<void> {
    const env = this.trip === null ? process.env : this.trip.env();
    await exec("git", ["add", "-A"], { cwd: this.dir, env });
    await exec("git", ["commit", "-q", "--allow-empty", "-m", "The session's own"], { cwd: this.dir, env });
  }

  private async deskRun(args: readonly string[]): Promise<Ran> {
    const all = [...args, "--brain", this.dir, "--now", this.deskNow(), "--json"];
    if (this.cutsNext !== null && !["find", "show", "read", "list", "render", undefined].includes(args[1]) && (this.commandsBeforeTheCut -= 1) < 0) {
      const run = cutAfter(all, this.cutsNext, "notes", this.trip?.cli(), this.trip?.env());
      this.cutsNext = null;
      if (run.cut) { note(`a ${args[0]} command was cut`); note("a task's command was cut"); this.said.push(`"${args.slice(0, 3).join(" ")}" is cut`); throw new SessionCut(); }
      return { code: run.status ?? 0, json: JSON.parse(run.stdout), stdout: run.stdout };
    }
    return this.trip === null ? brain(all) : this.trip.run(all.slice(0, -1), () => brain(all, this.folder, this.trip!.newer.folder));
  }

  private async task(step: Step): Promise<void> {
    const unfinished = [...await readdir(join(this.dir, "_journal")).catch(() => []), ...await readFile(join(this.dir, "_assistant", "taken-in-unfinished.json"), "utf8").then(() => ["taken"], () => [])];
    if (unfinished.length > 0) return;
    const { desk } = this;
    const pick = (from: number, of: number): number => Math.floor(step.pick / from) % of;
    this.deskMinute += pick(1, 5) === 0 ? 125 : 5;
    const rows = [...desk.rows.values()];
    const row = rows.length === 0 || (rows.length < 3 && pick(5, 4) === 0) ? desk.give(`Task ${step.id}`) : rows[pick(20, rows.length)]!;
    const agent = (["Claude Code", "Codex"] as const)[pick(60, 2)]!;
    const workers = desk.workers(row);
    const holder: AgentName = workers[pick(5, 7) % Math.max(workers.length, 1)] ?? agent;
    const other = (["To Do", "Done", "Waiting On", "Doing", "Won't Do"] as const)[pick(1440, 5)]!;
    const types = (): void => { if (pick(7200, 3) === 0) desk.personRenames(row, `Task typed ${step.id}`); else desk.personSets(row, other); note("the person changed a task while it was written"); };
    const meanwhile = pick(21_600, 2) === 0 ? types : null;
    this.cutsNext = pick(43_200, 4) === 0 ? 1 + pick(5, 3) : null;
    desk.down = desk.down ? pick(7, 3) > 0 : pick(7, 9) === 0;
    if (desk.down) note("Notion couldn't be reached for a task");
    await this.commit();
    try {
      switch (pick(120, 12)) {
        case 0: case 1: case 2: note(`a task was ${await desk.take(agent, row, pick(1440, 4) === 0)}`); break;
        case 3: case 4: case 5: if (workers.length > 0) { await desk.finish(holder, row, meanwhile); note("a task was finished"); } else await desk.take(agent, row); break;
        case 6: await desk.personSaysDone(agent, row, meanwhile); break;
        case 7: case 8: desk.personSets(row, other); break;
        case 9: if (desk.chatAppTakes(row)) note("a chat app took a task"); break;
        case 10: desk.stops(holder); break;
        default: await desk.sync(agent, meanwhile);
      }
    } catch (error) {
      if (!(error instanceof SessionCut)) throw error;
      desk.stops(holder);
      if (holder !== agent) desk.stops(agent);
      if ((await desk.run(["find", "--destination", "brain"])).code !== 0) throw new Broken("after a cut, the tasks can't be read");
    } finally {
      this.cutsNext = null;
    }
  }

  private async process(step: Step): Promise<void> {
    const { desk, processes } = this;
    const pick = (from: number, of: number): number => Math.floor(step.pick / from) % of;
    this.deskMinute += 5;
    const process = processes.processes[pick(1, 2)]!;
    const edit = EDITS[pick(2, EDITS.length)]!;
    desk.down = pick(16, 9) === 0;
    await this.commit();
    try {
      switch (pick(144, 8)) {
        case 0: processes.personEdits(process, edit); break;
        case 1: processes.personRestyles(process); note("a process changed only how it looks"); break;
        case 2: if (pick(1152, 2) === 0) { await processes.withdraw(process); note("an approval was taken away"); } break;
        default: {
          const row = [...desk.rows.values()].find(({ status }) => status === "To Do") ?? desk.give(`Task ${step.id}`);
          const meanwhile = pick(2304, 4) === 0 ? () => { processes.personEdits(process, edit); note("a process changed while it was shown"); } : null;
          this.cutsNext = pick(9216, 5) === 0 ? 1 + pick(46_080, 4) : null;
          const how = await processes.start("Claude Code", row, process, pick(1152, 4) > 0, meanwhile);
          note(desk.down ? "Notion couldn't be reached for a process" : `a process was ${how}`);
        }
      }
    } catch (error) {
      if (!(error instanceof SessionCut)) throw error;
      desk.stops("Claude Code");
      await desk.run(["find", "--destination", "brain"]);
      note("a process's session was cut");
    } finally {
      this.cutsNext = null;
    }
  }

  private async move(step: Step): Promise<void> {
    const { moves } = this;
    const pick = (from: number, of: number): number => Math.floor(step.pick / from) % of;
    this.deskMinute += 5;
    await this.commit();
    if (!moves.begun) await moves.begin([undefined, false, true][pick(1, 3)], pick(24, 3) > 0);
    const agent = (["Claude Code", "Codex"] as const)[pick(3, 2)]!;
    const types = (page: string | null): void => { moves.personTypes(pick(6, 500), page); note("the person changed a task during a move"); };
    try {
      switch (pick(6, 8)) {
        case 0: if (pick(48, 2) === 0) moves.personTypes(pick(96, 500)); else { await moves.personTypesOnTheOldPage(pick(96, 2)); note("the person changed the old page's settings"); } break;
        case 1: await moves.agentBringsBack(step.id, pick(48, 3) === 0); note("an AI brought its work back"); break;
        case 2: if (await moves.triesToWrite(pick(48, 4))) note("a write on work that wasn't moved was refused"); break;
        case 3: note(`work was ${await moves.asked(agent, pick(48, 2) === 0 ? "no" : "nothing", null, null)}`); break;
        default: {
          const where = pick(48, 5);
          if (where === 1 || where === 2) [this.cutsNext, this.commandsBeforeTheCut] = [1 + pick(240, 3), pick(720, 7)];
          note(`work was ${await moves.asked(agent, "yes", pick(5040, 2) === 0 ? types : null, where > 2 ? 1 + pick(240, 7) : null)}`);
        }
      }
    } catch (error) {
      if (!(error instanceof SessionCut)) throw error;
      note("a move was cut");
    } finally {
      [this.cutsNext, this.commandsBeforeTheCut] = [null, 0];
    }
    await moves.holds();
  }

  static async make(hands: Hands): Promise<World> {
    ready ??= template();
    const folder = await mkdtemp(join(tmpdir(), "edits-world-"));
    const dir = join(folder, "brain");
    await cp(hands.trip === undefined ? await ready : await tripTemplate(await ready, hands.trip.language, (remove) => { removals.push(remove); }), dir, { recursive: true });
    if (hands.trip !== undefined) await ownCopy(dir, join(folder, "copy"));
    const world = new World(dir, folder, hands);
    await world.publishEverything();
    return world;
  }

  async remove(): Promise<void> { await rm(this.folder, { recursive: true, force: true, maxRetries: 5 }); }

  now(more = 0): string { return new Date(START + (this.minute + more) * 60_000).toISOString().replace(".000Z", "Z"); }

  async run(args: readonly string[]): Promise<{ code: number; json: Json; stdout: string }> {
    const given = [...args, "--brain", this.dir, "--now", this.now()];
    const result = this.trip === null ? await brain([...given, "--json"]) : await this.trip.run(given, () => brain([...given, "--json"], this.folder, this.trip!.newer.folder));
    for (const { code, message } of (result.json?.warnings ?? []) as Json[]) if (code === "TAKEN_IN_FINISHED") this.told.push(message);
    return result;
  }

  private async cut(args: readonly string[], step: Step): Promise<{ code: number; json: Json } | null> {
    if (step.pick % 7 !== 3 || this.trip !== null) return this.run(args);
    const run = cutAfter([...args, "--brain", this.dir, "--now", this.now(), "--json"], 1 + ((step.pick >> 3) % 14));
    if (!run.cut || run.stdout !== "") return { code: run.status ?? 0, json: JSON.parse(run.stdout) };
    note("a command was cut");
    this.said.push(`"${args.slice(0, 2).join(" ")}" is cut after ${1 + ((step.pick >> 3) % 14)} writes`);
    return null;
  }

  async ok(args: readonly string[]): Promise<Json> {
    const result = await this.run(args);
    if (result.code !== 0) throw new Broken(`brain ${args.join(" ")} ended with ${result.code}: ${result.stdout}`);
    return result.json.data;
  }

  planFile(): string { return this.plan!.file; }

  kill(args: readonly string[], writes: number): boolean { return this.cutRun(args, writes).cut; }

  cutRun(args: readonly string[], writes: number): ReturnType<typeof cutAfter> { return cutAfter([...args, "--brain", this.dir, "--now", this.now(), "--json"], writes, "notes", this.trip?.cli(), this.trip?.env()); }

  async file(value: unknown): Promise<string> {
    const path = join(this.folder, `file-${this.files += 1}.json`);
    await writeFile(path, JSON.stringify(value));
    return path;
  }

  private async publishEverything(): Promise<void> {
    const { items } = await this.ok(["sync", "render", "--changed", "--preview"]);
    const records: Json[] = [];
    const marks = await this.documents.firstMarks();
    for (const item of items as Json[]) {
      if (typeof item.page_id !== "string") continue;
      const { "Last Synced": _synced, ...properties } = item.properties;
      const values = Object.fromEntries(Object.entries(properties as Json).map(([name, property]) => [name, property.value ?? null]));
      const page: Page = { note: item.id, database: item.database, database_id: item.database_id, path: "", type: item.type, edited: this.now(-600), types: Object.fromEntries(Object.entries(properties as Json).map(([name, property]) => [name, property.type])), values, facts: null, loose: null };
      if (item.database === "projects") { page.facts = factsOf(String(values[KEY_FACTS] ?? "")); delete values[KEY_FACTS]; }
      this.pages.set(item.page_id, page);
      records.push({ id: item.id, notion: item.page_id, synced_at: this.now(-600), published: { ...values, ...marks.get(item.id), ...(page.facts === null ? {} : { [KEY_FACTS]: factsText(page) }) } });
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

  types(page: string, name: string, value: unknown): void {
    if (same(this.valueOf(page, name), value)) return;
    this.put(page, name, value);
    const key = cellKey(page, name);
    const setBack = this.published.has(key) && same(this.published.get(key), value);
    if (setBack) this.typed.delete(key); else this.typed.set(key, { cell: key, value, settled: false });
    this.said.push(`the person types ${words(value)} in ${name}${setBack ? ", as it was" : ""}`);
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

  private noteOf(page: string): string | undefined { return this.pages.get(page)?.note ?? ORGS.find((org) => org.page === page)?.id; }

  private pageOf(id: unknown): string | undefined { return [...this.pages].find(([, page]) => page.note === id)?.[0] ?? ORGS.find((org) => org.id === id)?.page; }

  async held(cell: Cell): Promise<unknown> {
    const { attributes } = await this.note(cell.page);
    return this.inNotionForm(cell, cell.field.startsWith("facts.") ? attributes.facts?.[cell.field.slice(6)] : attributes[cell.field]);
  }

  private inNotionForm(cell: Cell, value: any): unknown {
    if (cell.kind === "page") return value === undefined || value === null ? [] : [this.pageOf(value)];
    if (cell.kind === "pages") return (value ?? []).map((id: string) => this.pageOf(id)).filter((page: string | undefined) => page !== undefined).sort();
    if (value === undefined || value === null) return null;
    if (cell.field === "lifecycle") return `${String(value)[0]!.toUpperCase()}${String(value).slice(1)}`;
    return cell.kind === "date" ? { start: /^\d{4}-\d{2}$/.test(String(value)) ? `${String(value)}-01` : String(value), end: null } : String(value);
  }

  private async brainWrites(cell: Cell, value: unknown): Promise<void> {
    const { attributes, save } = await this.note(cell.page);
    const stored = cell.kind === "page" ? this.noteOf(String((value as unknown[])[0])) : cell.kind === "pages" ? (value as string[]).map((page) => this.pages.get(page)!.note) : cell.kind === "date" ? (value as Json | null)?.start : value ?? undefined;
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

  private async lastPublished(cell: Cell): Promise<unknown> {
    const published = (await this.note(cell.page)).attributes.notion_published ?? {};
    return cell.name.startsWith(KEY_FACTS) ? factsOf(String(published[KEY_FACTS] ?? ""))[cell.name.slice(KEY_FACTS.length + 1)] ?? null : published[cell.name] ?? null;
  }

  cells(): Cell[] {
    const added = Object.keys(this.pages.get(PROJECT)!.facts!).filter((key) => !CELLS.some((cell) => cell.page === PROJECT && cell.field === `facts.${key}`));
    return [...CELLS, ...added.map((key): Cell => ({ page: PROJECT, name: `${KEY_FACTS}/${key}`, field: `facts.${key}`, kind: "text" }))];
  }

  async take(step: Step): Promise<void> {
    if (this.over) return;
    if (step.kind === "task") return this.task(step);
    if (step.kind === "process") return this.process(step);
    if (step.kind === "move") return this.move(step);
    if (step.kind === "trip") {
      const tasks = await this.desk.records();
      await this.trip!.goes(step.pick);
      if (await this.desk.records() !== tasks) throw new Broken("the way back and forward changed the record of a task");
      return;
    }
    const tasks = await this.desk.records();
    await this.change(step);
    if (await this.desk.records() !== tasks) throw new Broken(`${step.kind} changed the record of a task`);
  }

  private async change(step: Step): Promise<void> {
    this.takes = false;
    this.at += 1;
    this.minute += 2 + (step.pick % 7);
    const cell = CELLS[step.cell]!;
    const before = this.before = new Map<string, unknown>();
    for (const one of this.cells()) before.set(cellKey(one.page, one.name), await this.held(one));
    for (const one of this.cells()) this.published.set(cellKey(one.page, one.name), await this.lastPublished(one));
    const was = await this.held(LIFECYCLE);
    before.set(cellKey(MARIA, "Lifecycle"), was);
    this.published.set(cellKey(MARIA, "Lifecycle"), await this.lastPublished(LIFECYCLE));
    const allowed = await this.act(step, cell);
    if (this.over) return;
    await this.everythingWasTold();
    await this.documents.nothingLost();
    const lifecycle = await this.held(LIFECYCLE);
    const typedOne = this.typed.get(cellKey(MARIA, "Lifecycle"));
    if (typedOne !== undefined && same(lifecycle, typedOne.value)) typedOne.settled = true;
    if (!same(was, lifecycle) && this.takes && !this.entries.some(({ at, values }) => at === this.at && values.some((value) => value.cell.name === "Lifecycle"))) throw new Broken(`Lifecycle went from ${words(was)} to ${words(lifecycle)}, and no reply lists it`);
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
      case "set_back": this.types(cell.page, cell.name, this.published.get(cellKey(cell.page, cell.name)) ?? null); return [];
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
      case "lifecycle": this.types(MARIA, "Lifecycle", (["Draft", "Reviewed", "Disputed"] as const)[step.pick % 3]); return [];
      case "exclude": await this.exclude(); return [];
      case "line": case "reword": case "drop_line": case "picture": case "brain_text": await this.documents.step(step.kind, step.id, step.pick); return [];
      case "pull": return this.pull(step.pick % 4 === 0, step.pick % 5 !== 0, step.pick % 9 !== 0, step);
      case "publish": await this.publish(step.pick % 2 === 0 ? "hand" : "program", cell, step); return [];
      case "type_many": for (let more = 0; more < 4 + (step.pick % 4); more += 1) { const one = CELLS[(step.cell + more) % CELLS.length]!; this.types(one.page, one.name, this.fresh(one, { ...step, id: step.id * 100 + more, pick: step.pick | 1 }, "typed")); } return [];
      case "switch": await this.turns(!this.on); return [];
      case "share": await this.shares(!this.shared); return [];
      case "undo": return this.undo(step);
      case "task": case "process": case "move": case "trip": return [];
      case "read_list": await this.read(); return [];
      case "answer": return this.answer(step.pick % 11 === 9 ? "part" : (["all", "all", "none", "some", "fix"] as const)[step.pick % 5]!, step);
    }
  }

  private async turns(on: boolean): Promise<void> {
    const result = await this.run(["sync", "edits", on ? "on" : "off"]);
    const refused = result.json.error?.code === "PULL_FIRST";
    if (result.code !== 0 && !refused) throw new Broken(`the switch was refused: ${result.stdout}`);
    if (!refused) this.answered = on;
    const holds = on && !this.shared;
    if (!refused) this.nowOn(holds);
    if (!refused && result.json.data.on !== holds) throw new Broken(`the switch doesn't go ${on ? "on" : "off"}: ${result.stdout}`);
    if (!refused && !on) await this.nowAsked();
    this.said.push(refused ? "the person turns the switch on, and Notion has to be read first" : `the person turns the switch ${on ? "on" : "off"}`);
  }

  private nowOn(on: boolean): void {
    if (on && !this.on) for (const typed of this.typed.values()) if (!typed.settled) typed.early = true;
    this.on = on;
  }

  private async shares(shared: boolean): Promise<void> {
    await this.ok(["config", "set", "notion.shared", String(shared)]);
    if (this.answered) await this.nowAsked();
    this.shared = shared;
    this.nowOn(this.answered && !shared);
    note(shared ? "the space was shared" : "the space stopped being shared");
    this.said.push(shared ? "others can edit the space" : "only the person can edit the space");
  }

  private async stillIn(): Promise<Array<{ n: number; values: Array<{ property: string; came: unknown }> }>> {
    const left: Array<{ n: number; values: Array<{ property: string; came: unknown }> }> = [];
    for (const { n, values } of this.entries) {
      const still: Came[] = [];
      for (const value of values) if (!value.back && same(await this.held(value.cell), value.came)) still.push(value); else if (!value.back) note("the brain replaced what had come in");
      if (still.length > 0) left.push({ n, values: still.map(({ cell, came }) => ({ property: cell.name, came })) });
    }
    return left;
  }

  private cellOf(page: string, name: string): Cell {
    return this.cells().find((one) => one.page === page && one.name === name) ?? { page, name, field: name === "Lifecycle" ? "lifecycle" : name.replace(`${KEY_FACTS}/`, "facts."), kind: "text" };
  }

  private async listed(given: Json | null, byItself: boolean): Promise<Came[]> {
    const edits = this.hands.reply === undefined ? given : this.hands.reply(given);
    if (edits === null || edits === undefined || (this.entries.some((entry) => entry.n === edits.n) && this.told.some((text) => text.includes(edits.text)))) return [];
    const values: Came[] = [];
    for (const { letter, id, target, property } of edits.items as Json[]) {
      const cell = this.cellOf([...this.pages].find(([, page]) => page.note === target)![0], property);
      const key = cellKey(cell.page, cell.name);
      const [was, came] = [this.before.get(key) ?? null, await this.held(cell)];
      for (const value of [was, came]) if (typeof value === "string" && !edits.text.includes(value)) throw new Broken(`${words(value)} isn't in the list of what came in: ${edits.text}`);
      note(!byItself ? "came in with a yes" : "came in by itself");
      if (byItself) this.cameByItself(cell, was, came, edits.items.length);
      values.push({ letter, id, cell, was, came, back: false });
    }
    if (this.entries.some((entry) => entry.n === edits.n)) throw new Broken(`two entries have the number ${edits.n}`);
    this.entries.push({ n: edits.n, at: this.at, values });
    this.said.push(`the reply lists: ${edits.text.replaceAll("\n", " ")}`);
    return values;
  }

  private cameByItself(cell: Cell, was: unknown, came: unknown, count: number): void {
    const typed = this.typed.get(cellKey(cell.page, cell.name));
    const at = `${words(came)} in ${cell.name}`;
    if (!this.on) throw new Broken(`${at} came in by itself with the switch off`);
    if (count > 5) throw new Broken(`${count} values came in by themselves at once`);
    if (words(came) === "nothing" || (cell.kind === "pages" && (was as unknown[]).some((one) => !(came as unknown[]).includes(one)))) throw new Broken(`${words(was)} was taken out of ${cell.name} with no question`);
    if (typed?.taken === true) throw new Broken(`${at} came in twice`);
    if (typed?.asked === true) throw new Broken(`${at} was asked about, and then came in by itself`);
    if (typed?.early === true) throw new Broken(`${at} was typed before the switch went on, and came in by itself`);
    if (typed !== undefined && same(typed.value, came)) { typed.taken = true; if (typed.queued === true) note("a queued edit came in"); }
  }

  private async undo(step: Step): Promise<Array<{ cell: string; value: unknown }>> {
    const entry = [...this.entries].reverse().find(({ values }) => values.some(({ back }) => !back));
    if (entry === undefined) return [];
    const chosen = step.pick % 3 === 0 ? [entry.values[step.pick % entry.values.length]!] : entry.values;
    const goes = chosen.filter(({ back }) => !back);
    const args = ["sync", "undo", String(entry.n), ...(chosen.length === entry.values.length ? [] : ["--only", chosen.map(({ letter }) => letter).join(",")])];
    const held = (value: Came): unknown => this.before.get(cellKey(value.cell.page, value.cell.name)) ?? null;
    const later = goes.filter((value) => !same(held(value), value.came) && !same(held(value), value.was));
    let data = await this.ok(args);
    const asks = data.asks === true;
    this.said.push(`the person asks for undo ${entry.n}${chosen.length === entry.values.length ? "" : chosen[0]!.letter}: ${data.text.replaceAll("\n", " ")}`);
    if (asks !== later.length > 0) throw new Broken(asks ? `the undo asks about a value nobody changed: ${data.text}` : `the undo wrote over ${words(held(later[0]!))} in ${later[0]!.cell.name}, which came later, and didn't ask`);
    note(asks ? "an undo asked first" : goes.length === 0 ? "an undo was done before" : chosen.length === entry.values.length ? "an undo of all" : "an undo of one");
    if (asks) {
      if (step.pick % 2 === 0) return [];
      data = await this.ok([...args, "--changed-too", (data.changed as Json[]).map(({ id }) => id).join(",")]);
      this.said.push("the person says yes, put it back anyway");
    }
    for (const value of goes) {
      const now = await this.held(value.cell);
      if (!same(now, value.was)) throw new Broken(`undo ${entry.n} left ${value.cell.name} as ${words(now)}, and it was ${words(value.was)}`);
      if (typeof value.was === "string" && !same(held(value), value.was) && !data.text.includes(value.was)) throw new Broken(`undo ${entry.n} doesn't say that ${value.cell.name} is ${value.was} again: ${data.text}`);
      value.back = true;
    }
    this.lastBrainWrite = this.at;
    await this.saysWhatNotionHas(entry, goes, chosen.length === entry.values.length ? null : chosen, step);
    return goes.map((value) => ({ cell: cellKey(value.cell.page, value.cell.name), value: value.was }));
  }

  private async saysWhatNotionHas(entry: Entry, goes: readonly Came[], only: readonly Came[] | null, step: Step): Promise<void> {
    if (step.pick % 5 !== 3) await this.publish("program", goes[0]?.cell ?? CELLS[0]!, null);
    const { items, text } = await this.ok(["sync", "undo", String(entry.n), "--check", ...(only === null ? [] : ["--only", only.map(({ letter }) => letter).join(",")])]);
    this.said.push(`after publishing, the reply says: ${text.replaceAll("\n", " ")}`);
    for (const { cell, letter, was } of goes) {
      const there = this.valueOf(cell.page, cell.name);
      const says = (items as Json[]).find((item) => item.letter === letter)?.in_notion;
      if (says === true && !same(there, was)) throw new Broken(`the undo says that ${cell.name} is ${words(was)} again in Notion, and Notion has ${words(there)}`);
      if (says !== true && /in your brain and in your Notion/.test(text) && goes.length === 1) throw new Broken(`the undo says "in your Notion" about ${cell.name}, and its own list says no`);
      const typed = this.typed.get(cellKey(cell.page, cell.name));
      if (says === false && same(there, was) && typed === undefined) throw new Broken(`the undo says that ${cell.name} isn't back in Notion, and it is`);
    }
  }

  private async everythingWasTold(): Promise<void> {
    const { taken = [] } = JSON.parse(await readFile(join(this.dir, "_assistant", "taken-in.json"), "utf8").catch(() => "{}")) as { taken?: Json[] };
    for (const { n } of taken) if (!this.entries.some((entry) => entry.n === n)) throw new Broken(`undo ${n} holds what came in, and no reply listed it`);
  }

  private async finishedOnes(byItself: boolean): Promise<Came[]> {
    const { taken = [] } = JSON.parse(await readFile(join(this.dir, "_assistant", "taken-in.json"), "utf8").catch(() => "{}")) as { taken?: Json[] };
    const came: Came[] = [];
    for (const { n, edits = [], lifecycle = [] } of taken) {
      const text = this.told.find((one) => one.includes(`undo ${n}.`));
      if (text === undefined || this.entries.some((entry) => entry.n === n)) continue;
      const facts = await Promise.all((edits as string[]).map(async (id) => { const { target, property } = (await this.proposal(id)); return { id, target, property }; }));
      const items = [...facts, ...(lifecycle as Json[]).map(({ id }) => ({ id, target: id, property: "Lifecycle" }))].map((item, index) => ({ ...item, letter: String.fromCharCode(97 + index) }));
      note("a cut one was told by the next reply");
      came.push(...await this.listed({ n, items, text }, byItself));
    }
    return came;
  }

  private async proposal(id: string): Promise<Json> {
    const folder = join(this.dir, "_proposals");
    for (const name of await readdir(folder)) { const { attributes } = parseFrontmatter(await readFile(join(folder, name), "utf8")); if (attributes.id === id) return attributes as Json; }
    throw new Broken(`the entry names ${id}, and no proposal has it`);
  }

  private async exclude(): Promise<void> {
    await mkdir(join(this.dir, "_suppressions"), { recursive: true });
    await writeFile(join(this.dir, "_suppressions", `${EXCLUDED}.json`), JSON.stringify({ input: EXCLUDED, records: [{ version: 2, passages: [{ extract_of: EXCLUDED, transcript_hash: "a".repeat(64), n: 2 }], full_copies: [], status: "active" }] }));
    this.said.push("the person excludes what the first budget came from");
    this.over = true;
    for (const entry of [...this.entries].reverse()) {
      const goes = entry.values.filter(({ back }) => !back);
      if (goes.length === 0) continue;
      const before = new Map(await Promise.all(goes.map(async (value) => [value, await this.held(value.cell)] as const)));
      let data = await this.ok(["sync", "undo", String(entry.n)]);
      if (data.asks === true) data = await this.ok(["sync", "undo", String(entry.n), "--changed-too", (data.changed as Json[]).map(({ id }) => id).join(",")]);
      for (const value of goes) {
        const now = await this.held(value.cell);
        if (value.cell.page !== PROJECT) { if (!same(now, value.was)) throw new Broken(`after the exclusion, undo ${entry.n} left ${value.cell.name} as ${words(now)}`); continue; }
        if (value.was !== "80000 EUR" || same(before.get(value), value.was)) continue;
        note("an undo met an excluded value");
        if (same(now, value.was) || !same(now, before.get(value))) throw new Broken(`undo ${entry.n} brought back ${words(value.was)}, which the person had excluded: ${data.text}`);
        if (!(data.stuck as Json[]).some(({ id }) => id === value.id)) throw new Broken(`undo ${entry.n} left an excluded value out and doesn't name it: ${data.text}`);
      }
    }
  }

  private async afterACutAnswer(chosen: ReadonlyArray<{ item: Json; action: string }>, step: Step): Promise<Array<{ cell: string; value: unknown }>> {
    const list = ["proposal", "list", "--waiting"];
    if ((await this.run(list)).code !== 0) await this.ok(["recover"]);
    const waits = new Set(((await this.ok(list)).waiting as Json[]).map(({ id }) => id));
    const came = await this.finishedOnes(false);
    const taken: Array<{ cell: string; value: unknown }> = [];
    for (const { item, action } of chosen) {
      if (waits.has(item.id)) continue;
      const cell = this.cellOf(item.page, item.property);
      const key = cellKey(cell.page, cell.name);
      const typed = this.typed.get(key);
      if (typed !== undefined && same(typed.value, item.notion_value)) Object.assign(typed, { settled: true, answered: true });
      if (action === "reject") continue;
      const value = action === "fix" ? `fixed ${step.id}` : this.inNotionForm(cell, item.after);
      taken.push({ cell: key, value });
      if (this.on && !same(this.before.get(key) ?? null, value) && !came.some((one) => cellKey(one.cell.page, one.cell.name) === key)) throw new Broken(`${words(value)} came in with a yes that was cut, and no reply listed it`);
    }
    return taken;
  }

  private async nowQueued(queued: readonly string[]): Promise<void> {
    const { waiting } = await this.ok(["proposal", "list", "--waiting"]);
    for (const item of waiting as Json[]) { const typed = queued.includes(item.id) ? this.typed.get(cellKey(item.page, item.property)) : undefined; if (typed !== undefined && same(typed.value, item.notion_value)) { typed.queued = true; note("a scheduled run queued an edit"); } }
  }

  private async nowAsked(): Promise<void> {
    const { waiting } = await this.ok(["proposal", "list", "--waiting"]);
    for (const item of waiting as Json[]) { const typed = item.kind === "notion_correction" ? this.typed.get(cellKey(item.page, item.property)) : undefined; if (typed !== undefined && same(typed.value, item.notion_value)) typed.asked = true; }
  }

  private async snapshot(rows: readonly Reading[], options: readonly string[]): Promise<string> {
    const folder = await emptyReplies(this.dir, join(this.folder, `replies-${this.files += 1}`), this.now());
    const rowsFile = join(folder, "rows.json");
    await writeFile(rowsFile, JSON.stringify({ rows }));
    await utimes(rowsFile, new Date(this.now()), new Date(this.now()));
    const output = join(this.folder, `snapshot-${this.files}.json`);
    await this.ok(["sync", "snapshot", "--input", folder, "--output", output, ...options]);
    return output;
  }

  async pull(whole: boolean, attended: boolean, applied: boolean, step: Step = { id: 0, kind: "pull", cell: 0, pick: 0 }): Promise<Array<{ cell: string; value: unknown }>> {
    const since = (await this.ok(["sync", "properties"])).since as Record<string, string | null>;
    const cut = whole ? {} : since;
    const rows = [...this.pages].filter(([, page]) => (cut[page.database] ?? null) === null || page.edited >= cut[page.database]!)
      .map(([page_id, page]) => ({ database: page.database, page_id, last_edited: page.edited, properties: { ...page.values, ...(page.facts === null ? {} : { [KEY_FACTS]: factsText(page) }) } }));
    this.atPull = new Map([...this.pages].flatMap(([id, page]) => [...Object.keys(page.values), KEY_FACTS].filter((name) => name !== KEY_FACTS || page.facts !== null).map((name): [string, unknown] => [`${id} ${name}`, this.valueOf(id, name)])));
    const options = whole ? [] : ["--since", await this.file({ since })];
    const { input, shown } = this.trip?.isBack === true ? { input: await this.snapshot(rows, options), shown: null } : await this.documents.look(await this.snapshot(rows, options), attended, (pages) => this.snapshot([...rows.filter(({ page_id }) => !pages.has(page_id)), ...[...pages].map(([id, read]) => read(this.pages.get(id)!.values))], options));
    const file = await this.file(await this.ok(["sync", "plan", "--input", input]));
    this.plan = { file, minute: this.minute };
    if (!applied) { this.said.push("a run reads Notion and plans, and applies nothing"); return []; }
    this.takes = attended && this.on && this.trip?.isBack !== true;
    const command = ["sync", "apply", "--input", file, ...(attended && this.trip?.isBack !== true ? ["--take-edits"] : attended ? [] : ["--skip-conflicted"])];
    const run = await this.cut(command, step) ?? await this.run(command);
    if (run.code !== 0 && run.json.error?.code !== "PLAN_APPLIED") throw new Broken(`brain ${command.join(" ")} ended with ${run.code}: ${JSON.stringify(run.json)}`);
    if (run.json.error !== undefined) await this.ok(["proposal", "list", "--waiting"]);
    const edits = run.json.data?.edits;
    this.lastApply = this.at;
    this.reply = edits ?? null;
    this.said.push(`${attended ? "a session" : "a scheduled run"} reads ${whole ? "all of Notion" : "what changed in Notion"} and applies the plan`);
    if (attended || !this.on || this.trip?.isBack === true) await this.nowAsked();
    const { queued = [] } = JSON.parse(await readFile(join(this.dir, "_assistant", "taken-in.json"), "utf8").catch(() => "{}")) as { queued?: string[] };
    if (attended && queued.length > 0) throw new Broken("a session leaves edits queued");
    if (!attended) { if (queued.length > 0) await this.nowQueued(queued); return []; }
    if (this.trip?.isBack === true) return [];
    await this.documents.answer(input, shown, step.pick >> 2);
    return [...await this.listed(edits, true), ...await this.finishedOnes(true)].map(({ cell, came }) => ({ cell: cellKey(cell.page, cell.name), value: came }));
  }

  private async read(): Promise<void> {
    const { waiting } = await this.ok(["proposal", "list", "--waiting"]);
    const items = (waiting as Json[]).filter((item) => item.kind === "notion_correction");
    for (const item of items) {
      const typed = this.typed.get(cellKey(item.page, item.property));
      if ((typed?.answered === true || typed?.taken === true) && same(typed.value, item.notion_value)) throw new Broken(`${words(typed.value)} in ${item.property} was answered for or listed, and it is asked about again`);
    }
    const asked = await this.run(["sync", "edits", "--all"]);
    const list = asked.code === 0 ? String(asked.json.data.list) : null;
    if (asked.code === 0) {
      const text = `${asked.json.data.text}\n${asked.json.data.deleted.text}`;
      for (const item of items) for (const value of [item.before, item.after]) if (typeof value === "string" && /^(?:typed|brain) /.test(value) && !text.includes(value)) throw new Broken(`${value} waits for an answer and the question doesn't show it: ${text}`);
    }
    if (asked.code === 0) {
      const named = new Map((asked.json.data.items as Json[]).map((item) => [item.proposal, item.emptied]));
      for (const item of items) if (named.has(item.id) && named.get(item.id) !== (NEVER_EMPTY.has(item.property) && item.after === null)) throw new Broken(`the question says ${named.get(item.id)} for "${item.property} was emptied"`);
    }
    for (const item of items) { const typed = this.typed.get(cellKey(item.page, item.property)); if (typed !== undefined && same(typed.value, item.notion_value)) typed.asked = true; }
    this.shown = { items, list, at: this.at };
    this.said.push(`the person reads the question: ${items.map((item) => `${item.property}: ${words(item.before)} → ${words(item.after)}`).join("; ") || "nothing waits"}`);
  }

  private async answer(how: Answer, step: Step): Promise<Array<{ cell: string; value: unknown }>> {
    if (this.shown === null || this.shown.items.length === 0) return [];
    const { items, list, at } = this.shown;
    this.shown = null;
    const fixable = (item: Json): boolean => typeof item.after === "string" && /^typed /.test(item.after);
    const emptied = (item: Json): boolean => NEVER_EMPTY.has(item.property) && item.after === null;
    const chosen = (how === "part" ? items.slice(0, 1) : items).map((item, index) => ({ item, action: emptied(item) ? (how === "fix" ? "fix" : "reject") : how === "none" ? "reject" : how === "some" ? (((step.pick >> index) & 1) === 1 ? "approve" : "reject") : how === "fix" && fixable(item) ? "fix" : "approve" }));
    const input = { decisions: chosen.map(({ item, action }) => ({ proposal: item.id, action, note: "the answer", ...(action === "fix" ? { fixes: [{ value: `fixed ${step.id}` }] } : {}), decided_at: this.now(), decided_by: "chat" })), ...(list === null ? {} : { list }) };
    const cut = await this.cut(["apply", "--input", await this.file(this.hands.answer?.(input) ?? input)], step);
    if (cut === null) return this.afterACutAnswer(chosen, step);
    const result = { ...cut, stdout: JSON.stringify(cut.json) };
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
    if (this.on && this.trip?.isBack !== true && taken.some(({ cell, value }) => !same(this.before.get(cell) ?? null, value)) && (result.json.data.edits ?? null) === null) throw new Broken("what came in with a yes has no undo");
    await this.listed(result.json.data.edits ?? null, false);
    return taken;
  }

  private publishes(page: string, name: string, value: unknown, who: string): void {
    const found = this.pages.get(page)!;
    const names = name === KEY_FACTS ? [...new Set([...Object.keys(found.facts!), ...Object.keys(factsOf(String(value ?? "")))])].map((key) => `${KEY_FACTS}/${key}`) : [name];
    const next = name === KEY_FACTS ? factsOf(String(value ?? "")) : null;
    if (name === KEY_FACTS && found.loose !== null && this.trip?.isBack === true) { found.loose = null; note("0.25.0 dropped a line of Key Facts that the agent had told of"); }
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
    if (this.trip?.isBack !== true) await this.namesWhatItHolds(rendered.json.data);
    const data = { ...rendered.json.data, items: this.hands.render?.(rendered.json.data.items, this) ?? rendered.json.data.items };
    const meanwhile = step !== null && step.pick % 3 === 0 ? () => { this.minute += 1; this.types(cell.page, cell.name, this.fresh(cell, { ...step, pick: step.pick + 1 }, "typed")); } : null;
    const marks = await this.marksOfDocuments(data.items);
    const records = (who === "hand" ? this.byHand(data.items, meanwhile) : await this.byProgram(data, meanwhile)).map((record) => marks.has(record.id) ? { ...record, published: withoutText({ ...record.published, ...marks.get(record.id) }) } : record);
    if (records.length > 0) await this.ok(["sync", "record", "--input", await this.file({ records: this.hands.record?.(records) ?? records })]);
    for (const item of data.items as Json[]) {
      if (!this.documents.has(item.page_id) || item.body === null || this.trip?.isBack === true) continue;
      const published = await this.documents.write(item, step !== null && step.pick % 3 === 1 ? () => this.documents.step("line", step.id, step.pick) : null);
      if ("@content" in published) await this.ok(["sync", "record", "--input", await this.file({ records: [{ id: item.id, notion: item.page_id, synced_at: this.now(), published }] })]);
    }
  }

  private async marksOfDocuments(items: readonly Json[]): Promise<Map<string, Json>> {
    const documents = items.filter(({ page_id }) => this.documents.has(page_id));
    if (documents.length === 0) return new Map();
    const workspace = await Workspace.open(await openBrain({ brainFlag: this.dir, env: {} }));
    return new Map(documents.map(({ id, page_id }) => [id, { ...marksBeforeWriting(workspace.get(id), this.pages.get(page_id)!.edited), ...marksAfterWriting(workspace.get(id), this.now(), this.now()) }]));
  }

  private async namesWhatItHolds({ items, held = [] }: Json): Promise<void> {
    const { waiting } = await this.ok(["proposal", "list", "--waiting"]);
    for (const { page, property } of waiting as Json[]) {
      const cells = property === undefined ? [] : this.cells().filter((cell) => cell.page === page && (cell.name === property || (cell.name.startsWith(KEY_FACTS) && String(property).startsWith(KEY_FACTS))));
      for (const cell of cells) if (!same(await this.held(cell), await this.lastPublished(cell)) && !(held as Json[]).some((one) => one.id === this.pages.get(page)!.note && (one.property === cell.name || cell.name.startsWith(`${one.property}/`)))) throw new Broken(`the render keeps ${cell.name} back and doesn't say so: ${JSON.stringify(held)}, ${items.length} items`);
    }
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
    if (this.over) return;
    const project = this.pages.get(PROJECT)!;
    if (project.loose !== null) { project.loose = null; project.edited = this.now(); }
    for (let round = 0; round < 3; round += 1) {
      for (const kind of ["pull", "read_list", "answer", "publish"] as const) await this.take({ id: 1000 + round, kind, cell: 0, pick: kind === "answer" ? 0 : 1 });
    }
    await this.take({ id: 1100, kind: "pull", cell: 0, pick: 4 });
    const plan = JSON.parse(await readFile(this.plan!.file, "utf8")) as Json;
    const left = [...plan.corrections, ...plan.withdrawn, ...(plan.conflicts as Json[]).filter(({ property }) => property !== "Lifecycle")].map((item: Json) => `${item.property ?? item.proposal}: ${item.code ?? item.reason ?? "asked"}`);
    if (left.length > 0) throw new Broken(`with everything answered and published, the plan still has ${left.join(", ")}`);
    for (const cell of this.cells()) {
      const [there, here] = [this.valueOf(cell.page, cell.name), await this.held(cell)];
      if (!same(there, here)) throw new Broken(`with everything answered and published, ${cell.name} is ${words(there)} in Notion and ${words(here)} in the brain`);
    }
    this.documents.everyLineWasToldOf();
    await this.commit();
    await this.desk.settle();
    await this.processes.settle();
    await this.moves.settle();
    const lint = await this.run(["lint"]);
    const errors = (lint.json.data.issues as Json[]).filter((issue) => issue.severity === "error" && issue.rule !== "product-file");
    if (errors.length > 0) throw new Broken(`the brain doesn't pass its own check: ${JSON.stringify(errors).slice(0, 600)}`);
  }
}

function factsOf(text: string): Record<string, string> {
  return Object.fromEntries(text.split(" · ").filter((part) => part.includes(": ")).map((part) => [part.slice(0, part.indexOf(": ")).toLowerCase().replaceAll(" ", "_"), part.slice(part.indexOf(": ") + 2)]));
}

const withoutText = ({ "@content": _content, "@git_body": _git, ...published }: Json): Json => published;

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

interface Broke { message: string; said: string[]; taken: number }
export interface Failure { seed: number; steps: Step[]; message: string; said: string[]; once: boolean; replayed?: string }

export async function play(steps: readonly Step[], hands: Hands, settles = true): Promise<Broke | null> {
  const world = await World.make(hands);
  let taken = 0;
  try {
    for (const step of steps) { taken += 1; await world.take(step); }
    taken += 1;
    if (settles) await world.settle();
    return null;
  } catch (error) {
    if (error instanceof Broken) return { message: error.message, said: world.said, taken };
    throw error;
  } finally {
    await world.remove();
  }
}

export async function shortest(seed: number, steps: readonly Step[], first: Broke, again: (steps: readonly Step[], settles: boolean) => Promise<Broke | null>): Promise<Failure> {
  const kind = (text: string): string => text.replace(/\d+/g, "#").split(" ").slice(0, 3).join(" ");
  const settles = first.taken > steps.length;
  const alike = (failed: Broke | null): Broke | null => failed !== null && kind(failed.message) === kind(first.message) ? failed : null;
  let left = steps.slice(0, first.taken);
  const replay = await again(left, settles);
  let seen = alike(replay);
  if (seen === null) return { seed, steps: left, message: first.message, said: first.said, once: true, ...(replay === null ? {} : { replayed: replay.message }) };
  for (let size = Math.ceil(left.length / 2); size >= 1; size = size === 1 ? 0 : Math.ceil(size / 2)) {
    for (let from = 0; from < left.length;) {
      const fewer = [...left.slice(0, from), ...left.slice(from + size)];
      const failed = alike(await again(fewer, settles));
      if (failed === null) from += size; else [left, seen] = [fewer.slice(0, failed.taken), failed];
    }
  }
  return { seed, steps: left, message: seen.message, said: seen.said, once: false };
}

export function tasksOf(seed: number): Step[] {
  const roll = dice(seed + 2_000_000);
  return Array.from({ length: 20 }, (_, id): Step => ({ id, kind: "task", cell: 0, pick: Math.floor(roll() * 200_000) }));
}

export function processesOf(seed: number): Step[] {
  const roll = dice(seed + 3_000_000);
  return Array.from({ length: 16 }, (_, id): Step => ({ id, kind: roll() < 0.8 ? "process" : "task", cell: 0, pick: Math.floor(roll() * 400_000) }));
}

export function movesOf(seed: number): Step[] {
  const roll = dice(seed + 4_000_000);
  return Array.from({ length: 10 }, (_, id): Step => ({ id, kind: "move", cell: 0, pick: Math.floor(roll() * 400_000) }));
}

export async function firstFailure(seeds: Iterable<number>, hands: Hands, of: (seed: number) => Step[] = sequence): Promise<Failure | null> {
  for (const seed of seeds) {
    const steps = of(seed);
    const failed = await play(steps, hands);
    if (failed !== null) return shortest(seed, steps, failed, (some, settles) => play(some, hands, settles));
  }
  return null;
}

export const report = (failure: Failure): string => `seed ${failure.seed}: ${failure.message}\n${!failure.once ? "The shortest sequence" : failure.replayed === undefined ? "It failed once: played again, the same sequence passed" : `Played again, the same sequence failed in another way: ${failure.replayed}\nThe sequence`}:\n  ${inWords(failure.steps)}\nWhat happened:\n  ${failure.said.join("\n  ")}`;
