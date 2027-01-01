import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { asBefore026 } from "./earlier-work.ts";
import { STATUS_MAP, type AgentName, type Brain, type Json, type Ran } from "./task-desk.ts";

export interface MoveHands { asksFirst: boolean; looksForTheRow: boolean; recordsLast: boolean; leavesOthers: boolean; setsOnlyTheFactory: boolean; leavesTheOldPage: boolean; looksBeforeWriting: boolean; readsTheOldPage: boolean; mapsReview: boolean; takesItUpAgain: boolean; waitsWhilePaused: boolean }
export const MOVES_AS_TOLD: MoveHands = { asksFirst: true, looksForTheRow: true, recordsLast: true, leavesOthers: true, setsOnlyTheFactory: true, leavesTheOldPage: true, looksBeforeWriting: true, readsTheOldPage: true, mapsReview: true, takesItUpAgain: true, waitsWhilePaused: true };

interface Task { page: string; title: string; status: string; brain_id: string | null; factory: string | null; edited: string; unread: boolean }
interface FactoryRow { page: string; name: string; brain_id: string; workflow: string | null; overview: string[] }
export type Meanwhile = ((page: string | null) => void) | null;

const AREA = "area-2m7c4h8n";
const ANOTHER = "7f000000-0000-4000-8000-0000000000ff";
const SETTINGS = { workflow: "Connected", work_type: "Software", logging_level: "Full durable record", log_artifacts: ["Plans"] } as { workflow: string; work_type: string; logging_level: keyof typeof LEVELS; log_artifacts: string[] };
const OLD_MAP = { ...STATUS_MAP, review: "Doing" };
const LEVELS = { "Full durable record": "full", "Tasks only": "tasks_only" } as const;
const STATUS_TYPED = ["To Do", "Done", "Waiting On", "Won't Do"] as const;

export class MoveDesk {
  readonly tasks = new Map<string, Task>();
  private readonly factories: FactoryRow[] = [];
  private typed = { ...SETTINGS };
  private atTheMove: typeof SETTINGS | null = null;
  private toReview = false;
  private old = { ...SETTINGS, toggle: "Updated 10 Dec 2026 · 1 completed · 3 open" as string | null };
  private wf = "";
  private kept = "";
  private readonly done = new Map<string, string[]>();
  private held = "";
  private waiting = "";
  private writes = 0;
  private cutAt: number | null = null;
  private saidYes = false;
  private pages = 0;
  private readonly brain: Brain;
  private readonly hands: MoveHands;
  private readonly folder: string;
  private readonly said: string[];
  private readonly cut: () => never;

  constructor(brain: Brain, folder: string, said: string[], cut: () => never, hands: MoveHands = MOVES_AS_TOLD) { this.brain = brain; this.folder = join(folder, "workshop-kit"); this.said = said; this.cut = cut; this.hands = hands; }

  get begun(): boolean { return this.wf !== ""; }

  async begin(module: boolean | undefined, toReview = true): Promise<void> {
    this.toReview = toReview;
    await mkdir(this.folder);
    await this.config((config) => {
      config.notion.databases.factories = "a1000000-0000-4000-8000-0000000000fa";
      config.notion.tasks.properties.factory = "Factory";
      config.modules = { ...config.modules, tasks: true, documents: true, factories: true };
    });
    const { id } = await this.ok(["factory", "add", "--path", this.folder, "--name", "Before", "--area", AREA]);
    await this.brain.commit?.();
    const wf = (await this.ok(["workflow", "new", "--input", await this.brain.file({ folder_path: this.folder, opted_in: { statement: "Connect it" }, destination: { factory: id }, settings: { work_type: "software", logging: "full", custom: [] }, status_map: OLD_MAP })])).id as string;
    for (const title of ["Price the kits", "Write the guide", "Choose a name"]) await this.put(wf, { title, scope: `${title}, as agreed`, acceptance: [{ text: "It is there", met_at: null, evidence: null }], approve: true });
    this.wf = wf;
    await this.send();
    const items = (await this.show()).items as Json[];
    const [held, , named] = ["Price the kits", "Write the guide", "Choose a name"].map((title) => items.find((item) => item.title === title)!);
    this.held = held!.id;
    await this.update(held!.id, { status: "in_progress", progress_add: ["Two of five kits priced."] });
    await this.ok(["workflow", "item", "claim", wf, held!.id, "--by", "Claude Code"]);
    await this.update(named!.id, { status: "done", accepted: { statement: "That name" } });
    await this.ok(["workflow", "artifact", "put", wf, "--input", await this.brain.file({ item: held!.id, category: "final", title: "Price list", format: "text", location: { path: "prices.md" } })]);
    await this.send();
    await this.put(wf, { title: "Book the room", scope: "For March", acceptance: [], approve: true });
    this.waiting = ((await this.show()).items as Json[]).find(({ title }) => title === "Book the room")!.id;
    await asBefore026(this.brain.dir, wf, { destination: { area: AREA } });
    await this.config((config) => { delete config.factories; if (module === undefined) delete config.modules.factories; else config.modules.factories = module; });
    await this.brain.commit?.();
    for (const task of this.tasks.values()) task.factory = null;
    for (const { id: item, progress } of (await this.show()).items as Json[]) this.done.set(item, progress.map((entry: Json) => entry.text));
    this.kept = await this.unchanging();
    this.said.push(`a folder is connected to an Area since before 0.26.0, ${toReview ? "in a space with To review" : "in a space with no To review"}, with Factories ${module === undefined ? "never asked about" : module ? "on" : "off"}`);
  }

  personTypes(pick: number, page: string | null = null): void {
    const task = (page === null ? undefined : this.tasks.get(page)) ?? [...this.tasks.values()][pick % this.tasks.size]!;
    const what = Math.floor(pick / 7) % 3;
    if (what === 0) task.title = `${task.title.split(",")[0]}, ${pick}`;
    else if (what === 1) task.status = STATUS_TYPED[Math.floor(pick / 21) % STATUS_TYPED.length]!;
    else if (task.factory === null) task.factory = ANOTHER;
    Object.assign(task, { edited: this.brain.now(), unread: true });
    this.said.push(`the person leaves "${task.title}" in ${task.status}, ${task.factory === ANOTHER ? "with another Factory" : "with no other Factory"}`);
  }

  async personTypesOnTheOldPage(pick: number): Promise<void> {
    if (await this.moved()) return;
    if (pick % 2 === 0) this.typed.workflow = this.typed.workflow === "Connected" ? "Standard" : "Connected";
    else this.typed.logging_level = this.typed.logging_level === "Tasks only" ? "Full durable record" : "Tasks only";
    Object.assign(this.old, this.typed);
    this.said.push(`the person leaves the Area in ${this.typed.workflow}, ${this.typed.logging_level}`);
  }

  async agentBringsBack(step: number, finishes: boolean): Promise<void> {
    const item = ((await this.show()).items as Json[]).find(({ id }) => id === this.held)!;
    if (item.status !== "in_progress") return;
    const text = `Kit ${step} priced.`;
    await this.update(this.held, { progress_add: [text], ...(finishes ? { status: "review" } : {}) });
    this.done.get(this.held)!.push(text);
    if (finishes) await this.ok(["workflow", "item", "claim", this.wf, this.held, "--by", "Claude Code", "--release"]);
    this.said.push(`the AI that has "${item.title}" ${finishes ? "finishes it" : "records what it did"}`);
  }

  async triesToWrite(pick: number): Promise<boolean> {
    if (await this.moved()) return false;
    const before = [await this.records(), this.inNotion()];
    const other = ((await this.show()).items as Json[]).find(({ id, status }) => id !== this.held && status === "todo")!;
    const attempts = [
      async () => this.run(["workflow", "item", "put", this.wf, "--input", await this.brain.file({ title: "Something new", scope: "", acceptance: [], approve: true })]),
      async () => this.run(["workflow", "item", "claim", this.wf, other.id, "--by", "Codex"]),
      async () => this.run(["workflow", "item", "put", this.wf, "--rev", String(other.rev), "--input", await this.brain.file({ id: other.id, title: "Another title" })]),
      async () => this.run(["workflow", "reconcile", this.wf, "--input", await this.brain.file({ read_at: this.brain.now(), destination: { page: this.page(), workflow: "Connected" }, tasks: [] })]),
    ];
    const result = await attempts[pick % attempts.length]!();
    if (result.json.error?.code !== "WORK_NOT_MOVED" || !String(result.json.error.message).includes("move workshop-kit's work to its Factory")) throw this.brain.broken(`a write on work that wasn't moved ended with ${result.stdout}`);
    if (JSON.stringify(before) !== JSON.stringify([await this.records(), this.inNotion()])) throw this.brain.broken("a refused write on work that wasn't moved changed something");
    return true;
  }

  async asked(agent: AgentName, answer: "yes" | "no" | "nothing", meanwhile: Meanwhile, cutAt: number | null): Promise<"moved" | "left"> {
    this.said.push(`${agent} asks to move the work, and the person says ${answer}`);
    if (!await this.moved()) this.saidYes = answer === "yes";
    if (answer !== "yes" && this.hands.asksFirst) {
      const before = [await this.records(), this.inNotion()];
      await this.show();
      if (JSON.stringify(before) !== JSON.stringify([await this.records(), this.inNotion()])) throw this.brain.broken("a move nobody agreed to changed something");
      return "left";
    }
    this.cutAt = cutAt;
    this.writes = 0;
    try { await this.move(meanwhile); } finally { this.cutAt = null; }
    return "moved";
  }

  async holds(): Promise<void> {
    const { items, artifacts } = await this.show();
    for (const [id, texts] of this.done) {
      const item = (items as Json[]).find((one) => one.id === id);
      const progress = (item?.progress as Json[] | undefined)?.map((entry) => entry.text) ?? [];
      const lost = texts.filter((text) => !progress.includes(text));
      if (item === undefined || lost.length > 0) throw this.brain.broken(`the work lost ${item === undefined ? id : lost.join(", ")}`);
    }
    if ((artifacts as Json[]).length !== 1) throw this.brain.broken(`the work has ${artifacts.length} documents, and had 1`);
    if (await this.unchanging() !== this.kept) throw this.brain.broken("the approvals, the links or the documents of the work changed");
    const { toggle: _toggle, ...settings } = this.old;
    if (JSON.stringify(settings) !== JSON.stringify(this.typed)) throw this.brain.broken(`the Area's own settings are ${JSON.stringify(settings)}`);
    if (await this.moved() && !this.saidYes) throw this.brain.broken("the work moved, and the person never said yes");
    const ids = [...this.tasks.values()].flatMap(({ brain_id }) => brain_id ?? []);
    if (new Set(ids).size !== ids.length) throw this.brain.broken("a task is in Notion twice");
    const config = await this.config(() => {});
    if (((config.factories ?? []) as Json[]).length > 1 || this.factories.length > 1) throw this.brain.broken(`the folder is ${Math.max(config.factories?.length ?? 0, this.factories.length)} Factories`);
  }

  async settle(): Promise<void> {
    if (!this.begun) return;
    await this.asked("Claude Code", "yes", null, null);
    await this.holds();
    const moved = (await this.show()).workflow;
    const wanted = { state: this.atTheMove!.workflow === "Connected" ? "connected" : "paused", logging: LEVELS[this.atTheMove!.logging_level], review: this.toReview ? "To review" : "Doing" };
    const has = { state: moved.state, logging: moved.settings.logging, review: moved.status_map.review };
    if (JSON.stringify(has) !== JSON.stringify(wanted)) throw this.brain.broken(`the work moved with ${JSON.stringify(has)}, and the space says ${JSON.stringify(wanted)}`);
    if (!await this.linked()) throw this.brain.broken("the move ended, and the folder's block doesn't say that it is a Factory");
    if (moved.state === "paused") {
      const before = [await this.records(), this.inNotion()];
      await this.asked("Codex", "yes", null, null);
      if (this.factories[0]!.overview.length > 0 || JSON.stringify(before) !== JSON.stringify([await this.records(), this.inNotion()])) throw this.brain.broken("the work stays paused, and a session published from it");
      this.factories[0]!.workflow = "Connected";
      this.said.push("the person resumes the work on the Factory's row");
      await this.asked("Claude Code", "yes", null, null);
    }
    if (this.factories[0]!.overview.length !== 1) throw this.brain.broken(`the Factory has ${this.factories[0]!.overview.length} overviews`);
    await this.send();
    await this.send();
    await this.holds();
    const { workflow, items, ops } = await this.show();
    if (workflow.destination.factory === undefined || workflow.needs_you.length > 0 || ops.length > 0) throw this.brain.broken(`with the work moved and sent, it still has ${JSON.stringify([workflow.destination, workflow.needs_you, ops])}`);
    const row = this.factories[0]!;
    if (row.workflow !== "Connected" || this.old.toggle !== null) throw this.brain.broken("the Factory isn't connected, or the old page still says what it was");
    if (this.tasks.size !== items.length) throw this.brain.broken(`${items.length} items, and ${this.tasks.size} tasks in Notion`);
    for (const item of items as Json[]) {
      const task = this.tasks.get(item.notion.page)!;
      if (task.factory !== row.page && task.factory !== ANOTHER) throw this.brain.broken(`"${task.title}" moved, and no Factory shows it`);
      if (task.title !== item.title || workflow.status_map[item.status] !== task.status) throw this.brain.broken(`"${task.title}" is ${task.status} in Notion, and the record has "${item.title}" in ${item.status}`);
    }
  }

  private async move(meanwhile: Meanwhile): Promise<void> {
    const { workflow, items } = await this.show();
    if (workflow.destination.factory === undefined) {
      if ((await this.ok(["status"])).modules.factories !== true) { await this.ok(["modules", "on", "factories"]); await this.brain.commit?.(); }
      let entry = ((await this.ok(["factory", "list"])).factories as Json[]).find(({ path }) => path === this.folder);
      if (entry === undefined) { entry = await this.ok(["factory", "add", "--path", this.folder, "--name", "Workshop kit", "--area", AREA]); await this.brain.commit?.(); }
      await this.publishRow(entry!.id);
      if (!this.hands.recordsLast) await this.toFactory(entry!.id);
      const row = this.factories.find(({ brain_id }) => brain_id === entry!.id)!;
      for (const { notion, title } of items as Json[]) if (notion !== null) this.relate(this.tasks.get(notion.page)!, title, row, meanwhile);
      if (this.old.toggle !== null) this.write("the old page's toggle is removed", () => { this.old.toggle = null; });
      if (!this.hands.leavesTheOldPage) this.write("the Area's Workflow is set to Standard", () => { this.old.workflow = "Standard"; });
      const wanted = (this.hands.readsTheOldPage ? this.old.workflow === "Connected" : workflow.state !== "paused") ? "Connected" : "Standard";
      if (row.workflow !== wanted) this.write(`the row is ${wanted}`, () => { row.workflow = wanted; });
      if (this.hands.recordsLast) await this.toFactory(entry!.id);
    }
    else if (!this.hands.takesItUpAgain) return;
    const id = (await this.show()).workflow.destination.factory as string;
    if (!await this.linked()) await this.ok(["link", this.folder, "--area", AREA]);
    if (this.factories[0]!.workflow !== "Connected" && this.hands.waitsWhilePaused) return;
    await this.send(meanwhile);
    await this.firstOverview(id);
  }

  private async linked(): Promise<boolean> {
    return (await readFile(join(this.folder, "AGENTS.md"), "utf8").catch(() => "")).includes("This folder is the Factory **Workshop kit** in Notion.");
  }

  private async firstOverview(id: string): Promise<void> {
    await this.brain.commit?.();
    const row = this.factories.find(({ brain_id }) => brain_id === id)!;
    const recorded = ((await this.ok(["factory", "list"])).factories as Json[]).find((entry) => entry.id === id)!.overview;
    if (recorded !== null && recorded !== undefined) return;
    const by = (await this.show()).workflow.state === "connected" ? "session" : "catch-up";
    const input = await this.brain.file({ by, plan: null });
    const { markdown, sha256 } = await this.ok(["factory", "overview", id, "--input", input]);
    this.write("the first overview is written", () => { row.overview = [markdown]; });
    await this.ok(["factory", "overview", id, "--input", input, "--written", sha256]);
  }

  private async toFactory(factory: string): Promise<void> {
    const { workflow } = await this.show();
    this.atTheMove = { ...this.typed };
    const read = this.hands.readsTheOldPage ? { state: this.old.workflow === "Connected" ? "connected" : "paused", settings: { logging: LEVELS[this.old.logging_level] } } : {};
    const review = this.toReview && this.hands.mapsReview ? { status_map: { ...workflow.status_map, review: "To review" } } : {};
    await this.ok(["workflow", "set", this.wf, "--rev", String(workflow.rev), "--input", await this.brain.file({ destination: { factory }, ...read, ...review })]);
  }

  private async publishRow(id: string): Promise<void> {
    const entry = ((await this.config(() => {})).factories as Json[]).find((one) => one.id === id)!;
    if (entry.notion !== undefined) return;
    let row = this.hands.looksForTheRow ? this.factories.find(({ brain_id }) => brain_id === id) : undefined;
    const [item] = (await this.ok(["sync", "render", "--ids", id, "--preview"])).items as Json[];
    if (row === undefined) {
      row = { page: `7e000000-0000-4000-8000-00000000000${this.factories.length + 1}`, name: item!.properties.Name.value, brain_id: id, workflow: null, overview: [] };
      this.write("the Factory's row is made", () => { this.factories.push(row!); });
    }
    await this.ok(["sync", "record", "--input", await this.brain.file({ records: [{ id, notion: row.page, synced_at: this.brain.now(), published: item!.published }] })]);
    await this.brain.commit?.();
  }

  private relate(task: Task, title: string, row: FactoryRow, meanwhile: Meanwhile): void {
    const read = { ...task };
    if (read.factory === row.page || (read.factory !== null && this.hands.leavesOthers)) return;
    if (this.writes < 3) meanwhile?.(task.page);
    const now = this.hands.looksBeforeWriting ? task.factory : read.factory;
    if (now !== null && this.hands.leavesOthers) return;
    this.write(`"${task.title}" gets its Factory`, () => {
      if (task.factory === ANOTHER) throw this.brain.broken(`"${task.title}" was in another Factory, and the move took it`);
      if (!this.hands.setsOnlyTheFactory && task.title !== title) throw this.brain.broken(`"${task.title}" was written over with "${title}"`);
      task.factory = row.page;
    });
  }

  private write(what: string, make: () => void): void {
    make();
    this.said.push(what);
    this.writes += 1;
    if (this.cutAt !== null && this.writes === this.cutAt) { this.said.push("the session is cut"); this.cut(); }
  }

  private async send(meanwhile: Meanwhile = null): Promise<void> {
    let typing = meanwhile;
    let data = await this.reconcile();
    for (let round = 0; round < 4; round += 1) {
      const { workflow } = await this.show();
      if (workflow.needs_you.length > 0) {
        await this.ok(["workflow", "resolve", this.wf, "--rev", String(workflow.rev), "--input", await this.brain.file({ answers: workflow.needs_you.map(({ id, choices }: Json) => ({ id, choice: choices.at(-1) })) })]);
        data = await this.reconcile();
      }
      let again = false;
      for (const id of data.ops as string[]) {
        const shown = await this.show();
        const op = (shown.ops as Json[]).find((one) => one.id === id);
        const item = (shown.items as Json[]).find((one) => one.id === op?.target);
        if (op === undefined || item === undefined) continue;
        const { payload } = await this.ok(["workflow", "render", this.wf, "--item", item.id]);
        await this.ok(["workflow", "op", "state", this.wf, id, "--state", "in_flight"]);
        typing?.(item.notion?.page ?? null);
        typing = null;
        const page = this.sendOne(op, item, payload);
        await this.ok(["workflow", "op", "state", this.wf, id, "--state", page === null ? "pending" : "done", ...(page === null ? [] : ["--page", page])]);
        again ||= page === null;
      }
      if (!again) return;
      data = await this.reconcile();
    }
  }

  private sendOne(op: Json, item: Json, payload: Json): string | null {
    const factory = payload.properties.Factory?.value?.[0] ?? null;
    if (op.kind === "create_task") {
      const there = [...this.tasks.values()].find(({ brain_id }) => brain_id === item.id);
      if (there !== undefined) return there.page;
      const page = `7c000000-0000-4000-8000-${String(this.pages += 1).padStart(12, "0")}`;
      this.write(`"${item.title}" is made in Notion`, () => { this.tasks.set(page, { page, title: item.title, status: payload.properties.Status.value, brain_id: item.id, factory, edited: this.brain.now(), unread: false }); });
      return page;
    }
    const task = this.tasks.get(item.notion.page)!;
    if (task.title !== item.notion.title || task.status !== item.notion.status) return null;
    this.write(`"${item.title}" is sent`, () => {
      if (task.unread && task.title !== item.notion.title) throw this.brain.broken(`"${task.title}" was written over`);
      Object.assign(task, { title: payload.properties.Name.value, status: payload.properties.Status.value, factory: payload.properties.Factory?.mode === "if_empty" ? task.factory ?? factory : factory, edited: this.brain.now() });
    });
    return task.page;
  }

  private async reconcile(): Promise<Json> {
    for (const task of this.tasks.values()) task.unread = false;
    const tasks = [...this.tasks.values()].map(({ page, title, status, brain_id, edited, factory }) => ({ page, title, status, brain_id, edited, archived: false, in_trash: false, ...(factory === this.page() ? { factory: true } : {}) }));
    return this.ok(["workflow", "reconcile", this.wf, "--input", await this.brain.file({ read_at: this.brain.now(), destination: { page: this.page(), workflow: this.factories.length === 0 ? "Connected" : this.factories[0]!.workflow }, tasks }), "--start"]);
  }

  private page(): string { return this.factories[0]?.page ?? "7e000000-0000-4000-8000-000000000001"; }

  private async moved(): Promise<boolean> { return (await this.show()).workflow.destination.factory !== undefined; }

  private show(): Promise<Json> { return this.ok(["workflow", "show", this.wf]); }

  private async unchanging(): Promise<string> {
    const { items, artifacts } = await this.show();
    return JSON.stringify([(items as Json[]).filter(({ id }) => this.done.has(id)).map(({ id, scope, links, approved_at, origin, depends_on, notion }) => [id, scope, links, approved_at, origin, depends_on, this.waiting === id ? null : notion?.page]), (artifacts as Json[]).map(({ id, title, location }) => [id, title, location])]);
  }

  private records(): Promise<string> { return readFile(join(this.brain.dir, "_workflows", this.wf, "workflow.json"), "utf8").then(async (record) => JSON.stringify([record, await this.show(), await readFile(join(this.brain.dir, "brain.json"), "utf8")])); }

  private inNotion(): string { return JSON.stringify([[...this.tasks.values()], this.factories, this.old]); }

  private async put(wf: string, input: Json): Promise<void> { await this.ok(["workflow", "item", "put", wf, "--input", await this.brain.file(input)]); }

  private async update(id: string, input: Json): Promise<void> {
    const { rev } = ((await this.show()).items as Json[]).find((one) => one.id === id)!;
    await this.ok(["workflow", "item", "put", this.wf, "--rev", String(rev), "--input", await this.brain.file({ id, ...input })]);
  }

  private async config(edit: (config: Json) => void): Promise<Json> {
    const path = join(this.brain.dir, "brain.json");
    const before = await readFile(path, "utf8");
    const config = JSON.parse(before);
    edit(config);
    const after = `${JSON.stringify(config, null, 2)}\n`;
    if (JSON.stringify(JSON.parse(before)) !== JSON.stringify(config)) { await writeFile(path, after); await this.brain.commit?.(); }
    return config;
  }

  private async run(args: readonly string[]): Promise<Ran> {
    const result = await this.brain.run(args);
    if (result.json?.error?.code !== "RECOVERY_NEEDED") return result;
    await this.brain.run(["recover"]);
    await this.brain.commit?.();
    return this.brain.run(args);
  }

  private async ok(args: readonly string[]): Promise<Json> {
    const result = await this.run(args);
    if (result.code !== 0) throw this.brain.broken(`brain ${args.join(" ")} ended with ${result.code}: ${result.stdout}`);
    return result.json.data;
  }
}
