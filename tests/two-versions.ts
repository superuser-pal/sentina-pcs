import { execFile } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { promisify } from "node:util";

import { computeIntegrity, serializeManifest, type Manifest } from "../src/lib/skills-snapshot.ts";

const ROOT = join(import.meta.dirname, "..");
const TAG = "v0.25.0";
const PARTS = ["src", "spec", "notion", "templates", "package.json", ".agents", "docs"];
const exec = promisify(execFile);

export interface Ended { code: number; json: any; stdout: string; cut: boolean }
export interface Version {
  folder: string;
  path: string;
  cli: string;
  run(args: readonly string[], home: string, more?: NodeJS.ProcessEnv): Promise<Ended>;
  cutAfter(writes: number, args: readonly string[], home: string, brain: string): Promise<Ended>;
  writesOf(args: readonly string[], home: string, brain: string): Promise<number>;
}

function emptyFolder(name: string): string {
  const folder = mkdtempSync(join(tmpdir(), name));
  process.on("exit", () => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  return folder;
}

const KILL_AFTER = new URL("./kill-after-writes.mjs", import.meta.url).href;
const NO_DISK_FLUSH = new URL("./no-disk-flush.mjs", import.meta.url).href;
const KILLED_ON_WINDOWS = 1;

function versionIn(folder: string): Version {
  const cli = join(folder, "dist", "cli.ts");
  const programs = join(folder, "programs");
  const compiled = emptyFolder("compiled-");
  mkdirSync(programs);
  const shell = (path: string): string => path.replaceAll("\\", "/");
  writeFileSync(join(programs, "brain"), `#!/bin/sh\nexec "${shell(process.execPath)}" --experimental-strip-types --no-warnings "${shell(cli)}" "$@"\n`, { mode: 0o755 });
  const path = `${programs}${delimiter}${process.env.PATH ?? ""}`;
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^PATH$/i.test(name)));
  const start = async (args: readonly string[], home: string, options: readonly string[], more: NodeJS.ProcessEnv): Promise<Ended & { stderr: string }> => {
    const env = { ...inherited, NODE_COMPILE_CACHE: compiled, PATH: path, HOME: home, USERPROFILE: home, UB_LAUNCH_AGENTS_DIR: join(home, "launch-agents"), UB_WINDOWS_TASKS_DIR: join(home, "windows-tasks"), ...more };
    return exec(process.execPath, ["--experimental-strip-types", "--no-warnings", "--import", NO_DISK_FLUSH, ...options, cli, ...args, "--json"], { cwd: home, env, maxBuffer: 1 << 26 }).then(({ stdout, stderr }) => ({ code: 0, stdout, stderr, cut: false, json: undefined }), (error) => ({
      code: typeof error.code === "number" ? error.code : 1, stdout: String(error.stdout), stderr: String(error.stderr), cut: String(error.stdout) === "" && (error.signal === "SIGKILL" || (process.platform === "win32" && error.code === KILLED_ON_WINDOWS)), json: undefined,
    }));
  };
  const read = (args: readonly string[], ended: Ended & { stderr: string }): Ended => {
    if (ended.cut) return ended;
    try { return { ...ended, json: JSON.parse(ended.stdout) }; } catch { throw new Error(`brain ${args.join(" ")} gave no JSON: ${ended.stdout}${ended.stderr}`); }
  };
  return {
    folder, path, cli,
    run: async (args, home, more = {}) => read(args, await start(args, home, [], more)),
    cutAfter: async (writes, args, home, brain) => read(args, await start(args, home, ["--import", KILL_AFTER], { KILL_AFTER_WRITES: String(writes), KILL_COUNTS: "the-whole-brain", KILL_IN: realpathSync(brain) })),
    async writesOf(args, home, brain) {
      const count = join(home, "writes-counted");
      const ended = read(args, await start(args, home, ["--import", KILL_AFTER], { KILL_AFTER_WRITES: "0", KILL_COUNTS: "the-whole-brain", KILL_IN: realpathSync(brain), KILL_COUNT_TO: count }));
      if (ended.code !== 0) throw new Error(`brain ${args.join(" ")} ended with ${ended.code}: ${ended.stdout}`);
      return Number(readFileSync(count, "utf8"));
    },
  };
}

let published: Promise<Version> | undefined;
export const published0250 = (): Promise<Version> => published ??= (async () => {
  const folder = emptyFolder("published-0.25.0-");
  const archive = join(emptyFolder("published-0.25.0-tar-"), "code.tar");
  await exec("git", ["archive", "--output", archive, TAG, ...PARTS], { cwd: ROOT }).catch((error) => {
    throw new Error(`The tests of going back run the published 0.25.0 and never skip. Get its tag: git fetch --depth=1 origin refs/tags/${TAG}:refs/tags/${TAG}\n${error.stderr}`);
  });
  await exec("tar", ["-xf", "code.tar", "-C", folder], { cwd: join(archive, "..") });
  renameSync(join(folder, "src"), join(folder, "dist"));
  symlinkSync(join(ROOT, "node_modules"), join(folder, "node_modules"), "junction");
  return versionIn(folder);
})();

let asReleased: Version | undefined;
export function thisAs0260(): Version {
  if (asReleased !== undefined) return asReleased;
  const folder = emptyFolder("this-as-0.26.0-");
  for (const part of PARTS) cpSync(join(ROOT, part), join(folder, part === "src" ? "dist" : part), { recursive: true });
  symlinkSync(join(ROOT, "node_modules"), join(folder, "node_modules"), "junction");
  const version = "0.26.0";
  const write = (path: string, text: string): void => writeFileSync(join(folder, path), text);
  write("package.json", `${JSON.stringify({ ...JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")), version }, null, 2)}\n`);
  const snapshot = join(".agents", "skills", "snapshot.json");
  const manifest = JSON.parse(readFileSync(join(ROOT, snapshot), "utf8")) as Manifest;
  write(snapshot, serializeManifest({ ...manifest, version: "1.26.0", cli: ">=0.26.0-0 <0.27.0", integrity: computeIntegrity(manifest.skills) }));
  asReleased = versionIn(folder);
  return asReleased;
}
