import { readFile } from "node:fs/promises";
import { access } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

import { worstBackup, type BackupFacts } from "../lib/backup.ts";
import { collectAttention } from "../lib/brain-attention.ts";
import { openBrain, type Brain } from "../lib/brain.ts";
import { brainWasChosen } from "../lib/brain-path.ts";
import type { Command, CommandContext, InputSource, Warning } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { atomicWriteFile, ensureDirectory, resolveWritableTarget } from "../lib/fs-safe.ts";
import { isRecord } from "../lib/input.ts";
import { interruptedWrite } from "../lib/journal.ts";
import { saidOf, SESSION_LIMIT_MS, takeNewerChanges, type NewerState } from "../lib/newer-changes.ts";
import { waitingProposals } from "../lib/proposals.ts";
import { logLinesOf } from "../lib/runs.ts";
import { describeErrors, loadSchemas } from "../lib/schemas.ts";
import { noStore } from "../lib/secure-store.ts";
import { Workspace } from "../lib/workspace.ts";
import { isInside } from "../lib/wrong-brain.ts";
import { inLanguage, languageOf } from "../text/language.ts";
import { statusLineTexts } from "../text/status.ts";

export const LINE_CHARS = 60;
const SETTINGS = ".claude/settings.json";
const STDIN_MS = 200;
const STDIN_BYTES = 64 * 1024;
const OURS = { type: "command", command: "brain status-line" };

type Show = "on" | "off" | "never-set";
const UNDER_PROMPT: readonly Show[] = ["on"];
const FIRST_REPLY: readonly Show[] = ["on", "never-set"];

const RUN_ITEMS: ReadonlyArray<[RegExp, (job: string) => string]> = [
  [/^agent-sign-in$/, () => statusLineTexts().cannot_sign_in],
  [/^run-problem:(.+)$/, (job) => statusLineTexts().failed(short(job))],
  [/^run-missed:(.+)$/, (job) => statusLineTexts().missed(short(job))],
  [/^run-waiting:(.+)$/, (job) => statusLineTexts().needs_you(short(job))],
];

function short(job: string): string {
  const jobs: Readonly<Record<string, string>> = statusLineTexts().jobs;
  return jobs[job] ?? job;
}

export interface StatusLine {
  line: string | null;
  items: string[];
  left_out: number;
}

export function fitLine(items: readonly string[]): StatusLine {
  if (items.length === 0) return { line: null, items: [], left_out: 0 };
  for (let kept = items.length; kept >= 1; kept -= 1) {
    const left = items.length - kept;
    const line = statusLineTexts().line(items.slice(0, kept).join(" · "), left);
    if (line.length <= LINE_CHARS) return { line, items: [...items], left_out: left };
  }
  return { line: statusLineTexts().only_count(items.length), items: [...items], left_out: items.length };
}

export const statusLineCommand: Command = {
  name: "status-line",
  usage: "brain status-line [--session] [--brain <path>] [--json]",
  summary: "Print one short line naming what waits in the brain, or nothing when nothing does. Offline, for Claude Code's status line; with --session, for a session's first reply, it first takes the newer changes in your backup when nothing has to be merged.",
  options: { session: "boolean" },
  maxPositionals: 0,
  needsBrain: false,
  async run(context) {
    const found = await findBrain(context);
    const session = context.args.options.session === true;
    const newer = session && found !== null && asksTheBackup(context, found) ? await askBackup(context, found.brain) : null;
    const brain = newer === "taken" ? await openBrain({ brainFlag: found!.brain.root }) : found?.brain ?? null;
    return inLanguage(languageOf(brain?.config ?? {}), async () => {
      const backup = newer === null ? null : { state: newer, says: saidOf(newer) };
      const print = (line: StatusLine, says: string | null) => {
        const printed = [says, line.line].filter((part) => part !== null).join(" ");
        return { data: session ? { ...line, backup } : line, resolvedBrain: brain?.root ?? null, human: printed === "" ? "" : `${printed}\n` };
      };
      if (brain === null || !(session ? FIRST_REPLY : UNDER_PROMPT).includes(showOf(brain.config))) return print(fitLine([]), null);
      const { items, setupFinished } = await waitingIn(context, brain);
      return print(fitLine(session && !setupFinished ? [] : items), backup?.says ?? null);
    });
  },
};

export const statusLineOnCommand: Command = {
  name: "status-line on",
  usage: "brain status-line on --agent <claude|codex> [--json]",
  summary: "Show the brain's status line: in Claude Code through the brain's .claude/settings.json, in Codex in a session's first reply.",
  options: { agent: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain }) {
    const agent = args.options.agent as string | undefined;
    if (agent !== "claude" && agent !== "codex") throw new BrainError("USAGE", "status-line on needs --agent claude or --agent codex");
    const root = brain!.root;
    const settings = isRecord(brain!.config.settings) ? brain!.config.settings : {};
    const current = isRecord(settings.status_line) ? settings.status_line : {};
    const next: Record<string, unknown> = { ...current, show: "on" };
    let written = false;
    if (agent === "claude") {
      const file = await readSettings(root);
      const value = file.statusLine;
      if (!sameValue(value, OURS)) {
        next.replaced = value === undefined ? null : value;
        await writeSettings(root, { ...file, statusLine: OURS });
        written = true;
      }
    }
    if (written || current.show !== "on") await writeConfig(root, brain!.config, next);
    return {
      data: { show: "on", agent, settings_written: written, replaced: next.replaced ?? null },
      human: agent === "claude" ? statusLineTexts().on_claude : statusLineTexts().on_codex,
    };
  },
};

export const statusLineOffCommand: Command = {
  name: "status-line off",
  usage: "brain status-line off [--json]",
  summary: "Stop showing the brain's status line, and put back what the brain's .claude/settings.json had before.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run({ brain }) {
    const root = brain!.root;
    const settings = isRecord(brain!.config.settings) ? brain!.config.settings : {};
    const current = isRecord(settings.status_line) ? settings.status_line : {};
    const warnings: Warning[] = [];
    let restored = false;
    if (await exists(join(root, SETTINGS))) {
      const file = await readSettings(root);
      if (sameValue(file.statusLine, OURS)) {
        const next = { ...file };
        const replaced = current.replaced;
        if (replaced === undefined || replaced === null) delete next.statusLine;
        else next.statusLine = replaced;
        await writeSettings(root, next);
        restored = true;
      } else if (current.show === "on" && file.statusLine !== undefined) {
        warnings.push({ code: "STATUS_LINE_CHANGED", message: statusLineTexts().changed(SETTINGS), path: SETTINGS });
      }
    }
    await writeConfig(root, brain!.config, { show: "off" });
    return { data: { show: "off", settings_written: restored }, warnings, human: statusLineTexts().off };
  },
};

export const STATUS_LINE_COMMANDS: readonly Command[] = [statusLineCommand, statusLineOnCommand, statusLineOffCommand];

function showOf(config: Record<string, unknown>): Show {
  const settings = isRecord(config.settings) ? config.settings : {};
  const status = isRecord(settings.status_line) ? settings.status_line : {};
  return status.show === "on" || status.show === "off" ? status.show : "never-set";
}

interface Found { brain: Brain; chosen: boolean }

function asksTheBackup(context: CommandContext, { brain, chosen }: Found): boolean {
  const job = (context.environment.env ?? process.env).UB_RUN_JOB ?? "";
  return job === "" && (chosen || isInside(brain.root, context.environment.currentFolder));
}

function askBackup({ now, environment }: CommandContext, brain: Brain): Promise<NewerState> {
  return takeNewerChanges(brain.root, { limitMs: SESSION_LIMIT_MS, now, env: environment.env ?? process.env, host: environment.hostname });
}

async function findBrain(context: CommandContext): Promise<Found | null> {
  const env = context.environment.env ?? process.env;
  const home = context.environment.homeDirectory ?? homedir();
  const flag = context.args.options.brain as string | undefined;
  if (flag === undefined) {
    const stdin = context.environment.stdin ?? processStdin();
    if (stdin.isTTY !== true) {
      for (const folder of foldersOf(await stdin.read(STDIN_BYTES, STDIN_MS))) {
        if (await exists(join(folder, "brain.json"))) return attempt(() => openBrain({ brainFlag: folder, env, homeDirectory: home }), true);
      }
    }
  }
  const which = { ...(flag === undefined ? {} : { brainFlag: flag }), env, homeDirectory: home };
  return attempt(() => openBrain(which), brainWasChosen(which));
}

async function attempt(open: () => Promise<Brain>, chosen: boolean): Promise<Found | null> {
  try {
    return { brain: await open(), chosen };
  } catch (error) {
    if (error instanceof BrainError && ["BRAIN_NOT_FOUND", "BRAIN_NOT_CONFIGURED", "BRAIN_IS_PRODUCT_REPO"].includes(error.code)) return null;
    throw error;
  }
}

function foldersOf(text: string): string[] {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return [];
  }
  if (!isRecord(value)) return [];
  const workspace = isRecord(value.workspace) ? value.workspace : {};
  return [workspace.project_dir, workspace.current_dir, value.cwd].filter((folder): folder is string => typeof folder === "string" && folder !== "");
}

function processStdin(): InputSource {
  return {
    isTTY: process.stdin.isTTY === true,
    read(limitBytes, timeoutMs) {
      return new Promise((resolve) => {
        const chunks: Buffer[] = [];
        let size = 0;
        const stream = process.stdin;
        const finish = () => {
          clearTimeout(timer);
          stream.removeListener("data", onData);
          stream.removeListener("end", finish);
          stream.removeListener("error", finish);
          stream.pause();
          stream.destroy();
          resolve(Buffer.concat(chunks).subarray(0, limitBytes).toString("utf8"));
        };
        const onData = (chunk: Buffer) => {
          chunks.push(chunk);
          size += chunk.length;
          if (size >= limitBytes) finish();
        };
        const timer = setTimeout(finish, timeoutMs);
        stream.on("data", onData);
        stream.once("end", finish);
        stream.once("error", finish);
      });
    },
  };
}

async function waitingIn(context: CommandContext, brain: Brain): Promise<{ items: string[]; setupFinished: boolean }> {
  const env = context.environment.env ?? process.env;
  const root = brain.root;
  const workspace = await Workspace.open(brain);
  const { attention, input } = await collectAttention({
    root, config: brain.config, env, home: context.environment.homeDirectory ?? homedir(), now: context.now, store: noStore(), notes: workspace.notes, dropFolder: null,
    ...(context.environment.hostname === undefined ? {} : { host: context.environment.hostname }),
  });
  const said = statusLineTexts();
  const keys = attention.warnings.map((warning) => warning.key);
  const trust = [
    ...(interruptedWrite(root) !== "none" ? [said.recovery] : []),
    ...Object.entries(said.trust).filter(([key]) => keys.includes(key)).map(([, item]) => item),
    ...backupItem(input.backup, attention.warnings),
  ];
  const runs: string[] = [];
  for (const [pattern, words] of RUN_ITEMS) {
    for (const key of keys) {
      const match = pattern.exec(key);
      if (match !== null) runs.push(words(match[1] ?? ""));
    }
  }
  const waiting = waitingProposals(workspace, undefined).counts.waiting;
  const decisions = waiting === 0 ? [] : [said.decisions(waiting)];
  const week = await weekToTick(root, workspace);
  return { items: [...trust, ...runs, ...decisions, ...(week === null ? [] : [week])], setupFinished: input.setupFinished };
}

function backupItem(backup: BackupFacts | null, warnings: ReadonlyArray<{ key: string }>): string[] {
  const said = statusLineTexts();
  switch (worstBackup(warnings)) {
    case "backup-push-failed": return [said.backup.failed];
    case "backup-unreadable": return [said.backup.unreadable];
    case "backup-none":
    case "backup-not-counted": return [said.backup.none];
    case "backup-ahead": return [said.ahead(backup!.ahead!)];
    case "backup-uncommitted": return [said.uncommitted(backup!.uncommitted!)];
    case null: return [];
  }
}

async function weekToTick(root: string, workspace: Workspace): Promise<string | null> {
  const reports = workspace.notes
    .filter((note) => note.type === "view" && note.attributes.view_kind === "weekly_review" && typeof note.attributes.week === "string")
    .sort((a, b) => String(b.attributes.week).localeCompare(String(a.attributes.week)));
  const latest = reports[0];
  if (latest === undefined) return null;
  const notion = latest.attributes.notion;
  if (notion === undefined || notion === null || notion === "") return null;
  const counts = isRecord(latest.attributes.counts) ? latest.attributes.counts : {};
  const open = (typeof counts.actions === "number" ? counts.actions : 0) + (typeof counts.doubtful === "number" ? counts.doubtful : 0);
  if (open <= 0) return null;
  const read = (await logLinesOf(root, "weekly-ticks")).some((line) => line.pairs.week === latest.attributes.week);
  return read ? null : statusLineTexts().week(open);
}

async function readSettings(root: string): Promise<Record<string, unknown>> {
  await resolveWritableTarget(root, SETTINGS).catch((error: unknown) => {
    if (error instanceof BrainError) throw error;
  });
  let text: string;
  try {
    text = await readFile(join(root, SETTINGS), "utf8");
  } catch {
    return {};
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new BrainError("INPUT_INVALID", `${SETTINGS} isn't valid JSON: fix it, then try again`);
  }
  if (!isRecord(value)) throw new BrainError("INPUT_INVALID", `${SETTINGS} isn't a JSON object: fix it, then try again`);
  return value;
}

async function writeSettings(root: string, value: Record<string, unknown>): Promise<void> {
  await ensureDirectory(root, ".claude");
  await atomicWriteFile(root, SETTINGS, `${JSON.stringify(value, null, 2)}\n`);
}

async function writeConfig(root: string, config: Record<string, unknown>, statusLine: Record<string, unknown>): Promise<void> {
  const settings = isRecord(config.settings) ? config.settings : {};
  const next = { ...config, settings: { ...settings, status_line: statusLine } };
  const schemas = loadSchemas();
  if (!schemas.brain(next)) throw new BrainError("BRAIN_CONFIG_INVALID", `brain.json would be invalid: ${describeErrors(schemas.brain.errors).join("; ")}`);
  await atomicWriteFile(root, "brain.json", `${JSON.stringify(next, null, 2)}\n`);
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}
