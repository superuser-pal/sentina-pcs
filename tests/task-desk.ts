import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export type Json = Record<string, any>;
export interface Ran { code: number; json: Json; stdout: string }
export interface Row { page: string; title: string; status: string | null; brain_id: string | null; edited: string; lines: string[]; ai: boolean; factory: boolean; unread: boolean; byPerson: boolean; changedBy: string; changes: number }
export type AgentName = "Claude Code" | "Codex";

export interface TaskHands {
  looksFirst: boolean;
  leavesDoing: boolean;
  finishesIn: "review" | "done";
  checksAtTheEnd: boolean;
  setsDoing: boolean;
  saysWhatItSaw: boolean;
}
export const AS_TOLD: TaskHands = { looksFirst: true, leavesDoing: true, finishesIn: "review", checksAtTheEnd: true, setsDoing: true, saysWhatItSaw: true };

export interface Brain {
  dir: string;
  run: (args: readonly string[]) => Promise<Ran>;
  file: (value: unknown) => Promise<string>;
  commit?: () => Promise<void>;
  now: () => string;
  broken: (message: string) => Error;
}

export const STATUS_MAP = { todo: "To Do", in_progress: "Doing", waiting: "Waiting On", review: "To review", done: "Done", dropped: "Won't Do" };
const LINE = "Done by the brain, ";
export const AGREED = { scope: "One page, as agreed", acceptance: [{ text: "It is in Documents", met_at: null, evidence: null }], approve: true, status: "in_progress" };

export class TaskDesk {
  readonly rows: Map<string, Row>;
  down = false;
  private readonly seen = new Map<string, number>();
  private readonly owed = new Map<string, number>();
  private readonly ids = new Map<string, string>();
  private readonly tookUnsent = new Set<string>();
  private readonly results = new Map<string, number>();
  private readonly started = new Set<string>();
  private readonly thinksItHas = new Map<string, Set<AgentName>>();
  readonly said: string[];
  private readonly sessions = new Map<AgentName, number>([["Claude Code", 1], ["Codex", 1]]);
  private readonly brain: Brain;
  readonly hands: TaskHands;

  constructor(brain: Brain, hands: TaskHands = AS_TOLD, said: string[] = [], rows = new Map<string, Row>()) { this.brain = brain; this.hands = hands; this.said = said; this.rows = rows; }

  give(title: string, over: Partial<Row> = {}): Row {
    const page = `7a000000-0000-4000-8000-${String(this.rows.size + 1).padStart(12, "0")}`;
    const row = { page, title, status: "To Do", brain_id: null, edited: this.brain.now(), lines: [], ai: true, factory: false, unread: false, byPerson: false, changedBy: "nobody", changes: 0, ...over };
    this.rows.set(page, row);
    this.said.push(`the person gives "${title}" to an AI`);
    return row;
  }

  personSets(row: Row, status: string): void {
    if (row.status === status) return;
    Object.assign(row, { status, edited: this.brain.now(), unread: true, byPerson: status === "Done", changedBy: "the person", changes: row.changes + 1 });
    this.said.push(`the person sets "${row.title}" to ${status}`);
  }

  personRenames(row: Row, title: string): void {
    this.said.push(`the person renames "${row.title}" to "${title}"`);
    Object.assign(row, { title, edited: this.brain.now(), unread: true });
  }

  chatAppTakes(row: Row): boolean {
    if (row.status !== "To Do") return false;
    Object.assign(row, { status: "Doing", edited: this.brain.now(), changedBy: "a chat app", changes: row.changes + 1 });
    this.said.push(`a chat app takes "${row.title}"`);
    return true;
  }

  get brainDir(): string { return this.brain.dir; }

  now(): string { return this.brain.now(); }

  label(agent: AgentName): string { return `${agent} ${this.sessions.get(agent)}`; }

  workers(row: Row): AgentName[] { return [...this.thinksItHas.get(row.page) ?? []]; }

  stops(agent: AgentName): void {
    this.sessions.set(agent, this.sessions.get(agent)! + 1);
    for (const agents of this.thinksItHas.values()) agents.delete(agent);
    this.said.push(`the session of ${agent} stops`);
  }

  run(args: readonly string[]): Promise<Ran> { return this.command(["workflow", ...args]); }

  async command(args: readonly string[]): Promise<Ran> {
    const result = await this.brain.run(args);
    if (result.json?.error?.code !== "RECOVERY_NEEDED") return result;
    await this.brain.run(["recover"]);
    await this.brain.commit?.();
    return this.brain.run(args);
  }

  async ok(args: readonly string[]): Promise<Json> {
    const result = await this.run(args);
    if (result.code !== 0) throw this.brain.broken(`brain workflow ${args.join(" ")} ended with ${result.code}: ${result.stdout}`);
    return result.json.data;
  }

  async workflow(make = false): Promise<string | null> {
    const found = ((await this.ok(["find", "--destination", "brain"])).workflows as Json[]).find(({ state }) => state !== "ended");
    if (found !== undefined || !make) return found?.id ?? null;
    return (await this.ok(["new", "--input", await this.brain.file({ folder_path: this.brain.dir, opted_in: { statement: "Do the tasks I give you" }, destination: { brain: true }, settings: { work_type: "general", logging: "tasks_only", custom: [] }, status_map: STATUS_MAP, status_read: { Someday: "todo" } })])).id;
  }

  async item(row: Row): Promise<Json | undefined> {
    const wf = await this.workflow();
    return wf === null ? undefined : ((await this.ok(["show", wf])).items as Json[]).find((item) => item.notion?.page === row.page);
  }

  async take(agent: AgentName, row: Row, takeOver = false, how: Json = AGREED): Promise<"taken" | "left"> {
    const wf = (await this.workflow(true))!;
    const read = { ...row };
    const put = async (more: Json) => this.run(["item", "put", wf, "--input", await this.brain.file({ title: read.title, ...how, task: { page: read.page, title: read.title, status: read.status, brain_id: read.brain_id }, ...more })]);
    let result = await put(this.hands.leavesDoing ? {} : { take_over: true });
    const details = result.json?.error?.details as Json | undefined;
    if (result.json?.error?.code === "TASK_TAKEN" && details?.item === null) {
      this.said.push(`${agent} finds "${row.title}" in ${read.status} with no record${takeOver ? ", and the person says to take it over" : ", and leaves it"}`);
      if (!takeOver) return "left";
      result = await put({ take_over: true });
    }
    const id = result.code === 0 ? result.json.data.id : result.json.error.details?.item;
    if (result.code !== 0 && result.json.error.details?.workflow !== wf) { this.said.push(`${agent} leaves "${row.title}": it was taken elsewhere`); return "left"; }
    if (typeof id !== "string") throw this.brain.broken(`the take ended with ${result.stdout}`);
    if (result.code === 0 && read.status === "Doing" && !takeOver) throw this.brain.broken(`${agent} took "${row.title}", which was in Doing, and nobody said to`);
    const before = (await this.item(row))!;
    const claim = ["item", "claim", wf, id, "--by", this.label(agent)];
    let claimed = await this.run(claim);
    if (claimed.json?.error?.code === "CLAIMED" && takeOver) claimed = await this.run([...claim, "--take"]);
    if (claimed.json?.error?.code === "CLAIMED") { this.said.push(`${agent} leaves "${row.title}" to ${claimed.json.error.details.holder.by}`); return "left"; }
    if (claimed.code !== 0) throw this.brain.broken(`the claim ended with ${claimed.stdout}`);
    const quiet = [before.claim?.at, before.progress.at(-1)?.at].every((at) => at === undefined || Date.parse(this.brain.now()) - Date.parse(at) > 2 * 3_600_000);
    const others = this.workers(row).filter((one) => one !== agent);
    if (before.claim !== null && before.claim.by !== this.label(agent) && others.length > 0 && !takeOver && !quiet) throw this.brain.broken(`${agent} and ${others[0]} both have "${row.title}"`);
    this.thinksItHas.set(row.page, new Set([...others, agent]));
    this.said.push(`${agent} takes "${row.title}"`);
    if (this.down) this.tookUnsent.add(row.page);
    if (result.code !== 0 && this.hands.setsDoing) {
      const { rev, status } = (await this.item(row))!;
      if (status !== "in_progress") this.results.set(row.page, this.result(row) + 1);
      await this.ok(["item", "put", wf, "--rev", String(rev), "--input", await this.brain.file({ id, status: "in_progress", ...this.saw(read), ...(how.process === undefined ? {} : { process: how.process }) })]);
    }
    this.ids.set(row.page, id);
    this.seen.set(row.page, row.changes);
    this.owed.delete(row.page);
    await this.sync(agent);
    if (await this.anotherComputerHas(agent, row)) return "left";
    if (!this.down && row.status !== "Doing") throw this.brain.broken(`${agent} has "${row.title}", and Notion says ${row.status}`);
    return "taken";
  }

  private saw({ page, title, status, brain_id }: Row): Json { return this.hands.saysWhatItSaw ? { task: { page, title, status, brain_id } } : {}; }

  private result(row: Row): number { return this.results.get(row.page) ?? 1; }

  async finish(agent: AgentName, row: Row, meanwhile: (() => void) | null = null): Promise<void> {
    if (!this.workers(row).includes(agent)) return;
    const wf = (await this.workflow())!;
    const id = this.ids.get(row.page)!;
    const claim = ["item", "claim", wf, id, "--by", this.label(agent)];
    if (this.hands.checksAtTheEnd) {
      const still = await this.run(claim);
      if (still.json?.error?.code === "CLAIMED") { this.forget(agent, row); this.said.push(`${agent} finds "${row.title}" with ${still.json.error.details.holder.by}, and stops`); return; }
      await this.sync(agent);
      if (await this.anotherComputerHas(agent, row)) { await this.keepsTheWork(wf, id); return; }
      if (!this.down && this.tookUnsent.has(row.page)) {
        this.said.push(`${agent} says that Notion couldn't be reached when it took "${row.title}"`);
        this.tookUnsent.delete(row.page);
      }
      if ((await this.item(row))!.status !== "in_progress") {
        this.said.push(row.byPerson ? `${agent} says that the person said "${row.title}" is done, and leaves it` : `${agent} says that "${row.title}" is ${row.status} in Notion now, and leaves it`);
        if ((row.changedBy === "nobody" || row.changedBy === agent) && !row.byPerson) throw this.brain.broken(`${agent} says that somebody changed "${row.title}", and nobody did`);
        await this.run([...claim, "--release"]);
        this.forget(agent, row);
        return;
      }
    }
    if (!this.down) this.writeLine(row);
    const status = this.hands.finishesIn;
    const item = (await this.item(row))!;
    await this.ok(["item", "put", wf, "--rev", String(item.rev), "--input", await this.brain.file({ id, status, progress_add: ["Brief saved in Documents."], ...(status === "done" ? { accepted: { statement: "It is finished" } } : {}) })]);
    this.said.push(`${agent} finishes "${row.title}"`);
    this.owed.set(row.page, this.seen.get(row.page)!);
    await this.run([...claim, "--release"]);
    this.forget(agent, row);
    await this.sync(agent, meanwhile);
  }

  private async mine(row: Row): Promise<Json> {
    return ((await this.ok(["show", (await this.workflow())!])).items as Json[]).find(({ id }) => id === this.ids.get(row.page))!;
  }

  private async anotherComputerHas(agent: AgentName, row: Row): Promise<boolean> {
    if ((await this.mine(row)).notion !== null) return false;
    this.forget(agent, row);
    this.said.push(`${agent} says that another computer has "${row.title}", and stops`);
    return true;
  }

  private forget(agent: AgentName, row: Row): void { this.thinksItHas.get(row.page)?.delete(agent); }

  private writeLine(row: Row): void {
    const link = `[Kickoff brief ${this.result(row)}](https://www.notion.so/x${this.result(row)})`;
    if (!row.lines.some((line) => line.endsWith(link))) row.lines.push(`${LINE}${this.brain.now().slice(0, 10)}: ${link}`);
  }

  private async keepsTheWork(wf: string, id: string): Promise<void> {
    const { rev } = ((await this.ok(["show", wf])).items as Json[]).find((one) => one.id === id)!;
    await this.ok(["item", "put", wf, "--rev", String(rev), "--input", await this.brain.file({ id, progress_add: ["Made so far: [Kickoff brief](https://www.notion.so/x)"] })]);
  }

  async personSaysDone(agent: AgentName, row: Row, meanwhile: (() => void) | null = null): Promise<void> {
    const item = await this.item(row);
    if (item === undefined || row.status === "Done") return;
    row.byPerson = true;
    this.owed.delete(row.page);
    this.said.push(`the person says that "${row.title}" is done`);
    await this.ok(["item", "put", (await this.workflow())!, "--rev", String(item.rev), "--input", await this.brain.file({ id: item.id, status: "done", accepted: { statement: "That's good, mark it done" }, ...(this.down ? {} : this.saw(row)) })]);
    await this.sync(agent, meanwhile);
  }

  async snapshot(wf: string): Promise<string> {
    const open = new Set((await this.ok(["show", wf])).pages as string[]);
    const tasks = [...this.rows.values()].filter((row) => open.has(row.page) || (row.ai && !row.factory && ["To Do", "Doing"].includes(row.status ?? "")));
    for (const row of tasks) row.unread = false;
    return this.brain.file({ read_at: this.brain.now(), destination: { brain: true }, tasks: tasks.map(({ page, title, status, brain_id, edited, ai, factory }) => ({ page, title, status, brain_id, edited, archived: false, in_trash: false, ...(ai && !factory ? { ai } : {}), ...(factory ? { factory } : {}) })) });
  }

  async reconcile(start: boolean): Promise<Json> {
    const wf = (await this.workflow())!;
    return this.ok(["reconcile", wf, "--input", await this.snapshot(wf), ...(start ? ["--start"] : [])]);
  }

  async sync(agent: AgentName, meanwhile: (() => void) | null = null): Promise<void> {
    const wf = await this.workflow();
    if (wf === null || this.down) return;
    let typing = meanwhile;
    let data = await this.reconcile(!this.started.has(this.label(agent)));
    this.started.add(this.label(agent));
    for (let round = 0; round < 3; round += 1) {
      let again = false;
      for (const id of data.ops as string[]) {
        const shown = await this.ok(["show", wf]);
        const op = (shown.ops as Json[]).find((one) => one.id === id)!;
        const item = (shown.items as Json[]).find((one) => one.id === op.target)!;
        const row = this.rows.get(item.notion.page)!;
        await this.ok(["op", "state", wf, id, "--state", "in_flight"]);
        typing?.();
        typing = null;
        const another = /^wi-/.test(row.brain_id ?? "") && row.brain_id !== item.id;
        if (this.hands.looksFirst && ((row.status ?? "") !== item.notion.status || row.title !== item.notion.title || another)) {
          await this.ok(["op", "state", wf, id, "--state", "pending"]);
          again = true;
          continue;
        }
        if (op.payload.status === STATUS_MAP.review) this.writeLine(row);
        this.write(agent, row, item.id, op.payload);
        await this.ok(["op", "state", wf, id, "--state", "done", "--page", row.page]);
      }
      if (!again) return;
      data = await this.reconcile(false);
    }
  }

  private write(agent: AgentName, row: Row, id: string, payload: Json): void {
    if (row.brain_id !== null && row.brain_id !== id) throw this.brain.broken(`${agent} wrote ${payload.status} over "${row.title}", which another computer has`);
    if (row.unread) throw this.brain.broken(`${agent} wrote ${payload.status} over "${row.title}", which the person had just changed (${row.status})`);
    if (payload.status === "Done" && !row.byPerson) throw this.brain.broken(`${agent} set "${row.title}" to Done, and the person never said so`);
    Object.assign(row, { title: payload.title, status: payload.status, edited: this.brain.now(), changedBy: payload.status === row.status ? row.changedBy : agent, byPerson: row.byPerson && payload.status === "Done", ...(payload.brain_id === undefined || row.brain_id !== null ? {} : { brain_id: payload.brain_id }) });
    this.said.push(`${agent} writes ${payload.status} on "${row.title}"`);
  }

  async records(): Promise<string> {
    const folder = join(this.brain.dir, "_tasks");
    const files = (await readdir(folder, { recursive: true }).catch(() => [] as string[])).filter((name) => name.endsWith(".json")).sort();
    return (await Promise.all(files.map(async (name) => `${name} ${await readFile(join(folder, name), "utf8")}`))).join("\n");
  }

  async settle(): Promise<void> {
    this.down = false;
    const wf = await this.workflow();
    if (wf === null) return;
    await this.sync("Claude Code");
    await this.sync("Claude Code");
    for (const [page, changes] of this.owed) {
      const row = this.rows.get(page)!;
      if (row.changes === changes && row.status !== "To review") throw this.brain.broken(`"${row.title}" was finished, nobody changed it, and it is in ${row.status}`);
    }
    const { items, ops, workflow } = await this.ok(["show", wf]);
    if (ops.length > 0 || workflow.needs_you.length > 0) throw this.brain.broken(`with everything sent, the tasks still have ${JSON.stringify([...ops, ...workflow.needs_you])}`);
    for (const item of (items as Json[]).filter(({ notion }) => notion !== null)) {
      const row = this.rows.get(item.notion.page)!;
      if (item.status !== "done" && item.status !== "dropped" && row.status !== "Someday" && (STATUS_MAP as Json)[item.status] !== row.status) throw this.brain.broken(`"${row.title}" is ${row.status} in Notion and ${item.status} in the record`);
      if (item.status === "done" && item.accepted === null) throw this.brain.broken(`"${row.title}" is done and nobody said so`);
      if (new Set(row.lines.map((line) => line.split(": ")[1])).size !== row.lines.length) throw this.brain.broken(`"${row.title}" has a line twice: ${row.lines.join(", ")}`);
      if (row.brain_id !== item.id) throw this.brain.broken(`"${row.title}" has the Brain ID ${row.brain_id}`);
    }
  }
}
