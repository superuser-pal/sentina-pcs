import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import type { TestContext } from "node:test";

import { brain, initCopy, type CliRun } from "./helpers.ts";

export const NOW = "2027-01-08T10:00:00Z";
export const at = (minutes: number): string => new Date(Date.parse(NOW) + minutes * 60_000).toISOString().replace(".000Z", "Z");
const KEYS = ["areas", "goals", "key_results", "projects", "people", "orgs", "inbox", "documents"] as const;
const CORE = ["areas", "goals", "key_results", "projects", "people", "orgs", "inbox", "documents"];
const LETTER: Record<string, string> = { areas: "a", goals: "9", projects: "b", people: "c", orgs: "d" };

export const page = (database: string, n: number): string => `${LETTER[database]}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export type Row = { database: string; page_id: string; last_edited: string; properties: Record<string, unknown> };
const row = (database: string, n: number, properties: Record<string, unknown>): Row => ({ database, page_id: page(database, n), last_edited: "2027-01-08T08:00:00Z", properties: { "Brain ID": "", ...properties } });
export const area = (n: number, Name: string, more = {}): Row => row("areas", n, { Name, Summary: "", Archived: false, ...more });
export const project = (n: number, Name: string, areas: number[], more = {}): Row => row("projects", n, { Name, Area: areas.map((one) => page("areas", one)), Status: "Active", Goal: [], People: [], Client: [], Archived: false, ...more });
export const goal = (n: number, Name: string, Why: string, areas: number[], more = {}): Row => row("goals", n, { Name, Why, Area: areas.map((one) => page("areas", one)), Status: "Active", ...more });
export const person = (n: number, Name: string, more = {}): Row => row("people", n, { Name, Role: "", Org: [], ...more });

export const FILLED: readonly Row[] = [
  area(1, "Clients"), area(2, "Money"),
  project(1, "Harbor Lane renovation", [1]), project(2, "New website", [1], { People: [page("people", 1), page("people", 2)] }), project(3, "New website", [1]), project(4, "Tax return", []),
  goal(1, "Open a second studio", "", [2]), goal(2, "Save six months of costs", "To sleep well", [2]),
  person(1, "Robin Vale", { Role: "Builder" }), person(2, "Robbin Vale"),
];

const KILL_AFTER = new URL("./kill-after-writes.mjs", import.meta.url).href;
const CLI = join(import.meta.dirname, "..", "src", "cli.ts");

export async function firstListWorld(context: TestContext, { language = "en" }: { language?: "en" | "es" } = {}) {
  const parent = await mkdtemp(join(tmpdir(), "brain-first-list-"));
  context.after(() => rm(parent, { recursive: true, force: true, maxRetries: 5 }));
  const dir = join(parent, "brain");
  assert.equal((await initCopy(dir, { now: "2027-01-08T09:00:00Z" })).code, 0);
  const configure = async (change: (config: any) => void): Promise<void> => {
    const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
    change(config);
    await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  };
  await configure((config) => {
    KEYS.forEach((key, index) => { config.notion.databases[key] = `e0000000-0000-4000-8000-00000000000${index}`; });
    if (language === "es") config.settings.language = "es";
  });
  gitIn(dir)("init", "-q");
  const world = worldAt(parent, dir, configure);
  world.commit("start");
  return world;
}

const gitIn = (dir: string) => (...args: string[]): string => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8" });
let counter = 0;

const KILLED_ON_WINDOWS = 1;
export function killed(args: readonly string[], writes: number): boolean { return cutAfter(args, writes).cut; }

export function cutAfter(args: readonly string[], writes: number, counts: "notes" | "every-file" = "notes", cli = CLI, env = process.env): { cut: boolean; status: number | null; stdout: string } {
  const run = spawnSync(process.execPath, ["--experimental-strip-types", "--import", KILL_AFTER, cli, ...args], { encoding: "utf8", env: { ...env, KILL_AFTER_WRITES: String(writes), KILL_COUNTS: counts } });
  const cut = run.signal === "SIGKILL" || run.status === KILLED_ON_WINDOWS;
  assert.ok(cut || run.stdout !== "", `${run.status} ${run.stderr}`);
  return { cut, status: run.status, stdout: run.stdout };
}
export type FirstListWorld = ReturnType<typeof worldAt>;

function worldAt(parent: string, dir: string, configure: (change: (config: any) => void) => Promise<void>) {
  const git = gitIn(dir);
  const commit = (subject: string): void => { git("add", "-A"); git("commit", "-q", "--no-verify", "--allow-empty", "-m", subject); };
  const file = async (value: unknown): Promise<string> => { const path = join(parent, `file-${counter += 1}.json`); await writeFile(path, JSON.stringify(value)); return path; };
  const run = (args: readonly string[], now = NOW): Promise<CliRun> => brain([...args, "--brain", dir, "--now", now, "--json"]);
  const ok = async (args: readonly string[], now = NOW): Promise<any> => { const result = await run(args, now); assert.equal(result.code, 0, `${args.join(" ")}: ${result.stdout}`); return result.json.data; };
  const snapshot = async (rows: readonly Row[], now = NOW, databases: readonly string[] = CORE): Promise<string> => {
    const folder = join(parent, `read-${counter += 1}`);
    await mkdir(folder);
    await writeFile(join(folder, "rows.json"), JSON.stringify({ rows }));
    for (const database of databases) await writeFile(join(folder, `${database}.1.json`), JSON.stringify({ object: "list", results: [], has_more: false, next_cursor: null }));
    for (const name of await readdir(folder)) await utimes(join(folder, name), new Date(now), new Date(now));
    const output = join(parent, `snapshot-${counter}.json`);
    await ok(["sync", "snapshot", "--input", folder, "--output", output], now);
    return output;
  };
  const files = async (): Promise<Record<string, string>> => {
    const out: Record<string, string> = {};
    for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const path = relative(dir, join(entry.parentPath, entry.name)).replaceAll("\\", "/");
      if (!/^(?:\.git|_runs|log|_assistant)\//.test(path) && path !== "index.md" && !path.endsWith(".tmp")) out[path] = await readFile(join(dir, path), "utf8");
    }
    return out;
  };
  return {
    clone: async () => { const copy = join(parent, `copy-${counter += 1}`); await cp(dir, copy, { recursive: true }); return worldAt(parent, copy, configure); },
    kill: (args: readonly string[], writes: number, now = NOW): boolean => killed([...args, "--brain", dir, "--now", now, "--json"], writes),
    dir, parent, configure, git, commit, file, run, ok, snapshot, files,
    plan: async (taken: string, now = NOW) => ok(["sync", "plan", "--input", taken], now),
    apply: async (taken: string, now = NOW) => ok(["sync", "apply", "--input", await file(await ok(["sync", "plan", "--input", taken], now))], now),
    list: async (taken: string, now = NOW, ...more: string[]) => ok(["sync", "list", "--input", taken, ...more], now),
    answers: async (taken: string, given: Record<string, unknown>, now = NOW) => file({ list: (await ok(["sync", "list", "--input", taken], now)).list, ...given }),
    take: async (taken: string, given: Record<string, unknown>, now = NOW) => ok(["sync", "take", "--input", taken, "--answers", await file({ list: (await ok(["sync", "list", "--input", taken], now)).list, ...given })], now),
    undo: async (n = 1, now = NOW, ...more: string[]) => ok(["sync", "undo", String(n), ...more], now),
    state: async () => JSON.parse(await readFile(join(dir, "_assistant", "taken-in.json"), "utf8")),
    note: async (input: Record<string, unknown>) => (await ok(["note", "new", "--input", await file({ notes: [{ body: "", ...input }] })])).created[0],
    titles: async (): Promise<string[]> => Object.entries(await files()).filter(([path]) => /^(?:areas|goals|projects|knowledge)\//.test(path) && !/\/brief/.test(path)).map(([, text]) => /^title: "?(.+?)"?$/m.exec(text)?.[1] ?? "").sort(),
    lint: async () => { const result = await run(["lint"]); return (result.json.data.issues as any[]).filter((issue) => issue.severity === "error"); },
  };
}

