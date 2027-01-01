import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { promisify } from "node:util";

import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { comparableLock } from "../src/lib/own-skills-write.ts";
import { moveGithubCopy } from "./github-copy.ts";
import { published0250, thisAs0260, type Version } from "./two-versions.ts";

type Json = Record<string, any>;
type Went = { code: number; json: Json; stdout: string };
export type TripStep = "type" | "brain_writes" | "pull" | "publish" | "read_list" | "answer" | "undo";

export interface TripHands {
  language: "en" | "es";
  uses?: ReadonlyArray<readonly [kind: TripStep, cell: number, pick: number]>;
  breaks?: { after: "back" | "forward"; how: (dir: string) => Promise<void> };
}

interface Shared {
  dir: string;
  folder: string;
  said: string[];
  note: (what: string) => void;
  now: () => string;
  passes: (minutes: number) => void;
  commit: () => Promise<void>;
  file: (value: unknown) => Promise<string>;
  broken: (message: string) => Error;
  step: (kind: TripStep, cell: number, pick: number) => Promise<void>;
  stillIn: () => Promise<Array<{ n: number; values: Array<{ property: string; came: unknown }> }>>;
  asksAgain: () => void;
}

const exec = promisify(execFile);
const START = "2026-12-09T09:00:00Z";
const NOTES = ["areas", "goals", "projects", "knowledge", "meetings", "sources", "reports", "_proposals", "_suppressions"];
const USES: NonNullable<TripHands["uses"]> = [["pull", 0, 4], ["type", 5, 1], ["brain_writes", 6, 2], ["pull", 5, 1], ["publish", 6, 2], ["read_list", 5, 1], ["answer", 5, 0], ["publish", 5, 2]];
const inLinked = (folder: string): string => join(folder, "linked");

const told = (command: string, { code, stdout }: { code: number; stdout: string }): string => `${command} ended with ${code}: ${stdout.slice(0, 1500)}`;

async function must(version: Version, args: readonly string[], home: string): Promise<Json> {
  const ended = await version.run(args, home);
  if (ended.code !== 0) throw new Error(told(`brain ${args.join(" ")}`, ended));
  return ended.json.data;
}

export async function ownCopy(dir: string, copy: string): Promise<void> {
  const { stdout } = await exec("git", ["config", "--get-regexp", "^url\\..*\\.insteadof$"], { cwd: dir });
  await cp(/^url\.(.*)\.insteadof /i.exec(stdout.trim())![1]!, copy, { recursive: true });
  await moveGithubCopy(dir, copy);
}

const templates = new Map<string, Promise<string>>();
export function tripTemplate(made: string, language: "en" | "es", removes: (remove: () => Promise<void>) => void): Promise<string> {
  const known = templates.get(`${made} ${language}`);
  if (known !== undefined) return known;
  const making = (async () => {
    const folder = await mkdtemp(join(tmpdir(), "step-back-template-"));
    removes(() => rm(folder, { recursive: true, force: true, maxRetries: 5 }));
    const dir = join(folder, "brain");
    await cp(made, dir, { recursive: true });
    await ownCopy(dir, join(folder, "copy"));
    const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
    config.settings = { ...config.settings, language };
    config.notion.tasks.properties.agent = "Agent";
    await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
    await cp(join(import.meta.dirname, "..", "templates", "brain", "gitignore"), join(dir, ".gitignore"));
    await exec("git", ["add", "-A"], { cwd: dir });
    await exec("git", ["commit", "-qm", "The language"], { cwd: dir, env: { ...process.env, PATH: (await published0250()).path } });
    await must(await published0250(), ["upgrade", "--brain", dir, "--now", START], folder);
    await must(await published0250(), ["index", "--brain", dir, "--now", START], folder);
    await must(thisAs0260(), ["upgrade", "--brain", dir, "--now", START], folder);
    return dir;
  })();
  templates.set(`${made} ${language}`, making);
  return making;
}

export async function notesIn(dir: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const part of NOTES) for (const entry of await readdir(join(dir, part), { recursive: true, withFileTypes: true }).catch(() => [])) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    const text = await readFile(path, "utf8");
    const key = relative(dir, path).split(sep).join("/");
    if (!entry.name.endsWith(".md")) { out.set(key, text); continue; }
    const { attributes, body } = parseFrontmatter(text);
    const { notion_published: published, ...held } = attributes as Json;
    const sent = Object.fromEntries(Object.entries(published ?? {}).filter(([name, value]) => name !== "@lines" && value !== null));
    out.set(key, JSON.stringify({ held, sent, body }));
  }
  return out;
}

export class Trip {
  isBack = false;
  readonly newer: Version = thisAs0260();
  private older: Version | null = null;
  private readonly shared: Shared;
  private readonly hands: TripHands;

  constructor(shared: Shared, hands: TripHands) { this.shared = shared; this.hands = hands; }

  private installed(): Version { return this.isBack ? this.older! : this.newer; }

  cli(): string { return this.installed().cli; }

  env(): NodeJS.ProcessEnv { return { ...process.env, PATH: this.installed().path }; }

  async run(args: readonly string[], here: () => Promise<Went>): Promise<Went> {
    if (this.isBack) return this.older!.run(args, this.shared.folder);
    const saved = process.env.PATH;
    process.env.PATH = this.newer.path;
    try { return await here(); } finally { process.env.PATH = saved; }
  }

  saves(): Promise<void> { return this.shared.commit(); }

  private at(...args: string[]): string[] { return [...args, "--brain", this.shared.dir, "--now", this.shared.now()]; }

  private async ok(version: Version, ...args: string[]): Promise<Json> {
    const ended = await version.run(this.at(...args), this.shared.folder);
    if (ended.code !== 0) throw this.shared.broken(told(`on ${version === this.newer ? "0.26.0" : "0.25.0"}, brain ${args.join(" ")}`, ended));
    return ended.json.data;
  }

  private async config(): Promise<Json> { return JSON.parse(await readFile(join(this.shared.dir, "brain.json"), "utf8")); }

  private async recordSays(installedBy: string): Promise<void> {
    const pin = join(this.shared.dir, "skills.lock.json");
    const bytes = await readFile(pin);
    for (const how of [() => rm(pin), () => writeFile(pin, "{ \"installed_by\"")]) {
      await how();
      const found = (await comparableLock(this.shared.dir))?.installed_by;
      await writeFile(pin, bytes);
      if (found !== installedBy) throw this.shared.broken(`with its version record lost, the brain reads as ${found}, and it is ${installedBy}`);
    }
  }

  private async same(before: ReadonlyMap<string, string>, when: string): Promise<void> {
    const after = await notesIn(this.shared.dir);
    for (const path of new Set([...before.keys(), ...after.keys()])) if (before.get(path) !== after.get(path)) throw this.shared.broken(`${when} changed ${path}: ${before.get(path) ?? "nothing"} became ${after.get(path) ?? "nothing"}`);
  }

  private async opensClean(version: Version, name: string): Promise<void> {
    const { issues } = (await version.run(this.at("lint"), this.shared.folder)).json.data;
    const errors = (issues as Json[]).filter(({ severity }) => severity === "error");
    if (errors.length > 0) throw this.shared.broken(`${name} finds errors in the brain: ${JSON.stringify(errors).slice(0, 800)}`);
    if ((await version.run(this.at("status"), this.shared.folder)).code !== 0) throw this.shared.broken(`${name} doesn't open the brain`);
  }

  private async wouldSend(version: Version): Promise<Set<string>> {
    const { items } = await this.ok(version, "sync", "render", "--changed", "--preview");
    return new Set((items as Json[]).flatMap((item) => [...Object.keys(item.properties).filter((name) => !["Last Synced", "Brain ID"].includes(name)).map((name) => `${item.id} ${name}`), ...(item.body === null ? [] : [`${item.id} its text`])]));
  }

  private async stepBack(): Promise<{ back: Json; sends: ReadonlySet<string> }> {
    for (let asked = 0; asked < 3; asked += 1) {
      await this.shared.commit();
      const dry = await this.newer.run(this.at("upgrade", "--back", "--dry-run"), this.shared.folder);
      const named = dry.code === 0 ? dry.json.data : dry.json.error.details;
      await this.namesWhatCameIn(named.edits_in);
      if (dry.code === 0) { const sends = await this.wouldSend(this.newer); return { sends, back: await this.ok(this.newer, "upgrade", "--back") }; }
      const kinds = (named.items as Json[]).map(({ kind }) => kind);
      if (kinds.some((kind) => kind !== "fact_deletion")) throw this.shared.broken(told("brain upgrade --back", dry));
      this.shared.note("a deleted fact was answered before going back");
      for (const [kind, pick] of [["pull", 1], ["read_list", 1], ["answer", 0]] as const) await this.shared.step(kind, 0, pick);
    }
    throw this.shared.broken("the same deleted fact stops the way back after it was answered");
  }

  private async namesWhatCameIn(given: Json[]): Promise<void> {
    const still = await this.shared.stillIn();
    if (JSON.stringify(given.map(({ n }) => n)) !== JSON.stringify(still.map(({ n }) => n))) throw this.shared.broken(`going back names the undos ${given.map(({ n }) => n)}, and what is still in came with ${still.map(({ n }) => n)}`);
    for (const { n, values } of still) {
      const { text } = given.find((one) => one.n === n)!;
      if (!text.includes(`${n}`) || values.some(({ came }) => typeof came === "string" && !text.includes(came))) throw this.shared.broken(`going back doesn't show all that came in with ${n}: ${text}`);
      this.shared.note("going back named what came in");
    }
  }

  async goes(pick: number): Promise<void> {
    this.older ??= await published0250();
    const { dir, folder, said } = this.shared;
    const linked = inLinked(folder);
    const first = !(await readdir(folder)).includes("linked");
    if (first) { await mkdir(linked); await exec("git", ["init", "-q"], { cwd: linked }); await this.ok(this.newer, "link", linked); }
    await writeFile(join(linked, "mine.md"), "My own line.\n");
    if (pick % 2 === 1) await this.shared.step("undo", 0, 0);

    await this.shared.commit();
    const settings = await this.config();
    const { back, sends } = await this.stepBack();
    const before = await notesIn(dir);
    said.push(`the brain goes back to 0.25.0: ${back.settings.map(({ path }: Json) => path).join(", ") || "no setting"} taken out`);
    await this.recordSays("0.25.0");
    this.isBack = true;
    if (this.hands.breaks?.after === "back") { await this.hands.breaks.how(dir); await this.shared.commit(); }
    await this.ok(this.older, "upgrade");
    await this.ok(this.older, "index");
    await this.ok(this.older, "link", linked);
    await this.shared.commit();
    await this.same(before, "going back");
    await this.opensClean(this.older, "0.25.0");
    const more = [...await this.wouldSend(this.older)].filter((one) => !sends.has(one));
    if (more.length > 0) throw this.shared.broken(`0.25.0 would send what 0.26.0 wouldn't: ${more.join(", ")}`);
    const block = await readFile(join(linked, "AGENTS.md"), "utf8");

    for (const [kind, cell, which] of this.hands.uses ?? USES) await this.shared.step(kind, cell, which);
    await this.opensClean(this.older, "0.25.0, after it was used,");
    await this.recordSays("0.25.0");

    await this.shared.commit();
    const used = await notesIn(dir);
    this.isBack = false;
    this.shared.passes(2);
    await this.ok(this.newer, "upgrade");
    if (this.hands.breaks?.after === "forward") { await this.hands.breaks.how(dir); await this.shared.commit(); }
    await this.ok(this.newer, "index");
    await this.ok(this.newer, "link", linked);
    await this.same(used, "coming forward again");
    await this.recordSays("0.26.0");
    await this.opensClean(this.newer, "0.26.0");
    const again = await this.config();
    if (JSON.stringify(sorted(again)) !== JSON.stringify(sorted(settings))) throw this.shared.broken(`the settings came back as ${JSON.stringify(again)}, and they were ${JSON.stringify(settings)}`);
    if (await readFile(join(linked, "mine.md"), "utf8") !== "My own line.\n" || block === "" ) throw this.shared.broken("the linked folder lost a line of the person's");
    await this.shared.commit();
    this.shared.asksAgain();
    this.shared.note("the brain went back and came forward again");
    said.push("the brain comes forward to 0.26.0 again");
  }
}

function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, part]) => [key, sorted(part)]));
}
