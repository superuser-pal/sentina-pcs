import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { access, chmod, constants, lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { promisify } from "node:util";

import { secretScanTexts } from "../text/access.ts";
import { language, LANGUAGES, staysEnglish, type Language } from "../text/language.ts";
import type { Warning } from "./command.ts";
import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { SCAN_CALL } from "./scan-call.ts";
import { secretFingerprint, secretsAt } from "./secret-rules.ts";

const exec = promisify(execFile);
const HASH = /^sha256:[0-9a-f]{64}$/;
const HOOK_MARKER = "ultimate_brain_hook=secret-scan";

export function secretScanHook(chosen: Language): string {
  const said = secretScanTexts.all[chosen].hook;
  return staysEnglish([
    "#!/bin/sh",
    HOOK_MARKER,
    "pass=$(git config --local --get brain.secretScan)",
    "if [ -n \"$pass\" ] && ! git config --local --unset-all brain.secretScan; then pass=; fi",
    "if command -v brain >/dev/null 2>&1; then",
    "  brain secrets scan --brain .",
    "  code=$?",
    "  if [ \"$code\" -eq 0 ]; then",
    "    edited=$(brain skills check --brain . 2>&1 >/dev/null)",
    "    if [ \"$?\" -eq 5 ]; then",
    "      printf '%s\\n' \"$edited\" >&2",
    "      exit 1",
    "    fi",
    "    exit 0",
    "  fi",
    "  if [ \"$code\" -eq 5 ]; then exit 1; fi",
    said.scanFailed,
    said.upgradeIt,
    "else",
    said.notOnPath,
    said.putOnPath,
    "fi",
    "log=\"$(git rev-parse --git-common-dir)/ultimate-brain-scan-passes.log\"",
    "if [ \"$pass\" = pass-once ]; then",
    "  after=$(git rev-parse --verify --quiet --short HEAD || echo none)",
    "  if echo \"$(date -u +%Y-%m-%dT%H:%M:%SZ) after=$after cause=\\\"$cause\\\"\" >>\"$log\"; then",
    said.passed,
    "    exit 0",
    "  fi",
    "fi",
    said.stopped,
    said.fixIt,
    said.passIt,
    "exit 1",
    "",
  ].join("\n"));
}

export const SECRET_SCAN_HOOK = secretScanHook("en");

const EARLIER_HOOKS = new Set([
  "sha256:5d31ce765969e4ed671a1ae9a7c95bdd9297aacc6daffff086845abe27adf941",
  "sha256:8764251a6c57af181be519249c35a6b9532f28ffbe39911ca597744bee177622",
  "sha256:aef5605aa4f4679f93244b48bd68ba335c8803e45bb8c58cf5ec8c2729c27f40",
  "sha256:d6b88611a98c636a3bd9f037299001a8b8b2fafb5efe76b707b1aab392d96cef",
]);

export interface AddedLine {
  path: string;
  line: number;
  text: string;
}

export interface SecretFinding {
  path: string;
  line: number;
  rule: string;
  fingerprint: string;
}

export interface ScanResult {
  files: number;
  findings: SecretFinding[];
  allowed: number;
}

export async function isGitWorkTree(root: string): Promise<boolean> {
  try {
    return (await exec("git", ["rev-parse", "--is-inside-work-tree"], { cwd: root })).stdout.trim() === "true";
  } catch {
    return false;
  }
}

type Allowed = ReadonlySet<string>;

export const scanStaged = (root: string, allowed: Allowed): Promise<ScanResult> => scanGit(root, ["diff", "--cached"], allowed);
export const scanHistory = (root: string, allowed: Allowed): Promise<ScanResult> => scanGit(root, ["log", "--patch", "--root", "--diff-merges=separate", "--format="], allowed);

async function scanGit(root: string, from: readonly string[], allowed: Allowed): Promise<ScanResult> {
  const child = spawn("git", [
    "--no-replace-objects", "-c", "core.quotePath=false", "-c", "core.attributesFile=", "-c", "core.bigFileThreshold=512m", ...from, "--relative", "-M", "-U0", "--inter-hunk-context=0", "--no-color", "--no-ext-diff", "--no-textconv", "--text",
    "--src-prefix=a/", "--dst-prefix=b/",
  ], { cwd: root, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  let said = "";
  child.stderr.setEncoding("utf8").on("data", (text: string) => { said = `${said}${text}`.slice(0, 4096); });
  const ended = new Promise<number | null>((resolveCode, reject) => { child.on("error", reject); child.on("close", resolveCode); });
  const [result, code] = await Promise.all([scanDiff(child.stdout.setEncoding("utf8"), allowed), ended]);
  if (code !== 0) throw new Error(`git ${from[0]} ended with ${code}: ${said.trim()}`);
  return result;
}

const LONGEST_PIECE = 1024 * 1024;
const LONGEST_KEY = 4096;

export async function scanDiff(chunks: AsyncIterable<string> | Iterable<string>, allowed: Allowed, longest = LONGEST_PIECE): Promise<ScanResult> {
  const found = tally(allowed);
  const place = diffPlaces();
  let added: Place | null = null;
  let goesOn = false;
  const read = (piece: string, last: boolean): void => {
    if (!goesOn) added = place(piece);
    if (added !== null) {
      const text = goesOn ? piece : piece.slice(1);
      found.look(added, text, { from: goesOn ? 1 : 0, to: last ? text.length : text.length - LONGEST_KEY });
    }
    goesOn = !last;
  };
  const cut = (text: string): string => {
    let left = text;
    while (left.length > longest) {
      read(left.slice(0, longest), false);
      left = left.slice(longest - LONGEST_KEY - 1);
    }
    return left;
  };
  let held = "";
  for await (const chunk of chunks) {
    held += chunk;
    let start = 0;
    for (let end = held.indexOf("\n"); end !== -1; end = held.indexOf("\n", start)) {
      read(cut(held.slice(start, end)), true);
      start = end + 1;
    }
    held = cut(held.slice(start));
  }
  if (held !== "") read(held, true);
  return found.result();
}

interface Place { path: string; line: number }

function diffPlaces(): (raw: string) => Place | null {
  let path: string | null = null;
  let header = false;
  let line = 0;
  return (raw) => {
    if (raw.startsWith(staysEnglish("diff --git "))) {
      path = null;
      header = true;
      return null;
    }
    if (header) {
      if (raw.startsWith("+++ ")) {
        const target = raw.slice(4).replace(/\t$/, "");
        path = target === "/dev/null" ? null : withoutPrefix(unquote(target));
        return null;
      }
      if (!raw.startsWith("@@")) return null;
      header = false;
    }
    if (raw.startsWith("@@")) {
      const hunk = /^@@ -\S+ \+(\d+)(?:,\d+)? @@/.exec(raw);
      line = hunk === null ? 0 : Number(hunk[1]);
      return null;
    }
    if (!raw.startsWith("+") || path === null) return null;
    line += 1;
    return { path, line: line - 1 };
  };
}

export function parseAddedLines(diff: string): AddedLine[] {
  const place = diffPlaces();
  return diff.split("\n").flatMap((raw) => { const added = place(raw); return added === null ? [] : [{ ...added, text: raw.slice(1) }]; });
}

function withoutPrefix(target: string): string {
  return target.startsWith("b/") ? target.slice(2) : target;
}

function unquote(target: string): string {
  if (!target.startsWith("\"") || !target.endsWith("\"") || target.length < 2) return target;
  const bytes: number[] = [];
  const body = target.slice(1, -1);
  const escapes: Record<string, number> = { a: 7, b: 8, t: 9, n: 10, v: 11, f: 12, r: 13, "\"": 34, "\\": 92 };
  for (let index = 0; index < body.length; index += 1) {
    const character = body[index]!;
    if (character !== "\\") {
      bytes.push(...Buffer.from(character, "utf8"));
      continue;
    }
    const next = body[index + 1] ?? "";
    if (/[0-7]/.test(next)) {
      bytes.push(Number.parseInt(body.slice(index + 1, index + 4), 8));
      index += 3;
    } else {
      bytes.push(escapes[next] ?? next.charCodeAt(0));
      index += 1;
    }
  }
  return Buffer.from(bytes).toString("utf8");
}

export function allowedFingerprints(config: Record<string, unknown>): Set<string> {
  const scan = config.secret_scan;
  if (!isRecord(scan) || !Array.isArray(scan.allowed)) return new Set();
  const fingerprints = scan.allowed.map((entry) => (isRecord(entry) && typeof entry.fingerprint === "string" && HASH.test(entry.fingerprint) ? entry.fingerprint : null));
  return fingerprints.includes(null) ? new Set() : new Set(fingerprints as string[]);
}

function tally(allowed: Allowed): { look(place: Place, text: string, part?: { from: number; to: number }): void; result(): ScanResult } {
  const findings: SecretFinding[] = [];
  const files = new Set<string>();
  let passed = 0;
  return {
    look({ path, line }, text, { from, to } = { from: 0, to: text.length }) {
      files.add(path);
      for (const { rule, value, at } of secretsAt(text)) {
        if (at < from || at >= to) continue;
        const fingerprint = secretFingerprint(rule, path, value);
        if (allowed.has(fingerprint)) passed += 1;
        else findings.push({ path, line, rule, fingerprint });
      }
    },
    result: () => ({ files: files.size, findings: findings.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line)), allowed: passed }),
  };
}

export function scanAddedLines(lines: readonly AddedLine[], allowed: Allowed): ScanResult {
  const found = tally(allowed);
  for (const line of lines) found.look(line, line.text);
  return found.result();
}

export const onceEach = (findings: readonly SecretFinding[]): SecretFinding[] => [...new Map(findings.map((finding) => [finding.fingerprint, finding])).values()];

export function secretFoundError(findings: readonly SecretFinding[], history = false): BrainError {
  const told = secretScanTexts();
  const head = (history ? told.foundInHistory : told.found)(told.keys(findings.length));
  const human = [
    head,
    ...findings.map((finding) => `  ${finding.path}:${finding.line}  ${finding.rule}  ${finding.fingerprint}`),
    history ? told.changeIt : told.takeItOut,
    told.allowIt,
  ].join("\n");
  return new BrainError("SECRET_FOUND", head, findings, human);
}

export function scanStoppedMessage(stderr: string): string | null {
  const start = LANGUAGES.map((each) => stderr.indexOf(secretScanTexts.all[each].scanStopped)).find((found) => found !== -1);
  return start === undefined ? null : stderr.slice(start).trim().split(/\r?\n/).join(" ");
}

export type HookState = "installed" | "updated" | "unchanged" | "not_installed" | "not_git";
export type HookReason = "hooks_path" | "outer_repo" | "hook_changed" | "hook_exists" | null;

export interface HookResult {
  state: HookState;
  reason: HookReason;
}

export interface HookInstall {
  result: HookResult;
  path: string;
  folder: string;
}

export interface ChangedHook {
  path: string;
  digest: string;
}

type HookFile = "absent" | "current" | "earlier" | "changed" | "other";

const digestOf = (text: string): string => `sha256:${createHash("sha256").update(text).digest("hex")}`;

async function readHook(path: string): Promise<{ file: HookFile; digest: string }> {
  try {
    if (!(await lstat(path)).isFile()) return { file: "other", digest: "" };
    const text = await readFile(path, "utf8");
    const digest = digestOf(text);
    if (text === secretScanHook(language())) return { file: "current", digest };
    if (EARLIER_HOOKS.has(digest) || LANGUAGES.some((each) => text === secretScanHook(each))) return { file: "earlier", digest };
    return { file: text.split(/\r?\n/).includes(HOOK_MARKER) ? "changed" : "other", digest };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return { file: "absent", digest: "" };
  }
}

async function hookPlace(root: string): Promise<{ path: string; folder: string }> {
  const [prefix, path] = (await exec("git", ["rev-parse", "--show-prefix", "--git-path", "hooks/pre-commit"], { cwd: root })).stdout.split(/\r?\n/);
  return { path: path!, folder: prefix === "" ? "." : prefix!.replace(/\/$/, "") };
}

async function gitRuns(hook: string): Promise<boolean> {
  return access(hook, constants.X_OK).then(() => true, () => false);
}

export async function commitsScanned(root: string): Promise<boolean> {
  try {
    const hook = resolve(root, (await hookPlace(root)).path);
    return await gitRuns(hook) && new RegExp(SCAN_CALL, "m").test(await readFile(hook, "utf8"));
  } catch {
    return false;
  }
}

export async function installSecretScanHook(root: string, dryRun: boolean): Promise<HookInstall> {
  if (!(await isGitWorkTree(root))) return { result: { state: "not_git", reason: null }, path: "", folder: "." };
  const { path, folder } = await hookPlace(root);
  const refuse = (reason: HookReason): HookInstall => ({ result: { state: "not_installed", reason }, path, folder });
  if (await hooksPathSet(root)) return refuse("hooks_path");
  if (folder !== ".") return refuse("outer_repo");
  const target = resolve(root, path);
  const { file } = await readHook(target);
  if (file === "changed") return refuse("hook_changed");
  if (file === "other") return refuse("hook_exists");
  if (file === "current") {
    if (await gitRuns(target)) return { result: { state: "unchanged", reason: null }, path, folder };
    if (!dryRun) await chmod(target, 0o755);
    return { result: { state: "updated", reason: null }, path, folder };
  }
  if (!dryRun) {
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, secretScanHook(language()), { mode: 0o755 });
    await chmod(target, 0o755);
  }
  return { result: { state: file === "earlier" ? "updated" : "installed", reason: null }, path, folder };
}

export async function changedSecretScanHook(root: string): Promise<ChangedHook | null> {
  try {
    const { path, folder } = await hookPlace(root);
    if (folder !== ".") return null;
    const { file, digest } = await readHook(resolve(root, path));
    return file === "changed" && !(await hooksPathSet(root)) ? { path, digest } : null;
  } catch {
    return null;
  }
}

async function hooksPathSet(root: string): Promise<boolean> {
  try {
    return (await exec("git", ["config", "--get", "core.hooksPath"], { cwd: root })).stdout.trim() !== "";
  } catch {
    return false;
  }
}

export function hookWarnings({ result, path, folder }: HookInstall): Warning[] {
  if (result.state !== "not_installed") return [];
  const code = "SECRET_SCAN_NOT_INSTALLED";
  const told = secretScanTexts();
  if (result.reason === "hook_changed") return [{ code, message: told.hookChanged(path) }];
  const why = result.reason === "hooks_path" ? told.hooksPath
    : result.reason === "outer_repo" ? told.outerRepo
    : told.yourHook;
  return [{ code, message: told.notOn(why, folder) }];
}

export function hookLine({ state }: HookResult): string | null {
  if (state === "unchanged") return secretScanTexts().on;
  if (state === "installed" || state === "updated") return secretScanTexts().onFromNow;
  return null;
}
