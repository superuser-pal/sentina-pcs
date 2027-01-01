import { access, mkdir } from "node:fs/promises";
import { homedir, hostname } from "node:os";
import { dirname, join } from "node:path";

import { agentCommand, readOutcome, startAgent, type ReadOutcome } from "../lib/agent-start.ts";
import { weeklyOutcome, type Reached } from "../lib/weekly-reached.ts";
import type { Command, CommandContext } from "../lib/command.ts";
import { leftOutBy } from "../lib/inputs-outcome.ts";
import { openBrain } from "../lib/brain.ts";
import { interruptedWrite } from "../lib/journal.ts";
import { saidOf, SCHEDULED_LIMIT_MS, takeNewerChanges, type NewerState } from "../lib/newer-changes.ts";
import { ranWithoutToken } from "../lib/no-token.ts";
import { notionAccess } from "../lib/notion-access.ts";
import { createLock, lockText, newRunId, readRunLog, removeLockIf, updateRunLog, type Run, type RunLog } from "../lib/run-log.ts";
import { lockIsHeld, removeFolder, takeStaleLock } from "../lib/runs-wait.ts";
import { codexRunPrompt, makeRunFolder, runPrompt, type RunFolder } from "../lib/run-folder.ts";
import { JOBS, JOB_NAMES, jobModel, platformOf, scheduleSetting, slotOf, type Job, type ScheduleObject, type Slot } from "../lib/schedule.ts";
import { runScheduleTest, takeRequest, withEnglishWords, writeResult } from "../lib/schedule-test.ts";
import { isRecord } from "../lib/input.ts";
import { ownSkill } from "../lib/own-skills.ts";
import { competingCopies } from "../lib/skills-competing.ts";
import { gitSlotLines, pausesOf } from "../lib/schedule-status.ts";
import { spentOf, type Spent } from "../lib/run-cost.ts";
import { retryOf } from "../lib/run-retry.ts";
import { systemStore, tokenItem, type SecureStore } from "../lib/secure-store.ts";
import { LOOKBACK_DAYS, dueSlots, latestSlotTime, pauseNow, slotStamp, type Pause } from "../lib/slots.ts";
import { formatTimestamp } from "../lib/time.ts";
import { weeklySettings, weeklySnapshotPath } from "../lib/weekly-state.ts";
import { checkEarlierLaunch, checkRun, keepPending, removeCheck } from "../lib/run-check.ts";
import { saveYourChanges } from "../lib/save-first.ts";
import { takeBaseline, type Baseline } from "../lib/write-list.ts";
import { staysEnglish } from "../text/language.ts";
import { runDueTexts } from "../text/schedule.ts";
import { findAgent } from "./schedule.ts";

type Done = "nothing-scheduled" | "paused" | "locked" | "nothing-due" | "tested" | "ran";

interface RunDueData {
  done: Done;
  job: Job | null;
  slot: string | null;
  run: Run | null;
  backup: NewerState | null;
}

export const OUTCOME_IN_ENGLISH = staysEnglish("The program reads your last line, and what you give brain log: write the words Run outcome, complete, nothing, incomplete, waiting and Not run, and each key and value of brain log, in English as the skill gives them. This changes no other language: the sentence after those words in the last line, and all you write for a person, in a file for brain too, stay in the language the brain's AGENTS.md gives them.");

export const runDueCommand: Command = {
  name: "run-due",
  usage: "brain run-due [--json]",
  summary: "Start the scheduled job that is due on this computer, record its run in _runs/, and print one line. The schedule's entry runs it every 15 minutes.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run(context) {
    const data = await runDue(context);
    return { data, human: `${lineOf(data)}\n` };
  },
};

function lineOf(data: RunDueData): string {
  const say = runDueTexts();
  if (data.done !== "ran") return say.done[data.done];
  const run = data.run!;
  const says = data.backup === null ? null : saidOf(data.backup);
  const newer = data.backup === "taken" ? say.took_first : says === null ? "" : ` ${says}`;
  const saved = run.saved === undefined ? "" : say.saved_first;
  const checked = run.check === "outside" ? say.outside((run.paths ?? []).join(", ")) : run.check === "unknown" ? say.unchecked : "";
  return say.ran({ job: data.job!, slot: data.slot!, again: run.retry === true, outcome: run.outcome, reason: run.reason, newer, saved, checked });
}

interface Bound {
  job: Job;
  slot: Slot;
  log: RunLog;
}

async function runDue(context: CommandContext): Promise<RunDueData> {
  const root = context.brain!.root;
  const config = context.brain!.config;
  const setting = scheduleSetting(config);
  const clock = () => (context.args.options.now === undefined ? new Date() : context.now);
  const host = context.environment.hostname ?? hostname();
  const none = (done: Done): RunDueData => ({ done, job: null, slot: null, run: null, backup: null });
  if (typeof setting !== "object" || setting === null) return none("nothing-scheduled");

  const home = context.environment.homeDirectory ?? homedir();
  const request = await takeRequest(home, root, context.now);
  if (request !== null) {
    const env = context.environment.env ?? process.env;
    const result = await runScheduleTest({
      root, home, config, setting, env, request, context: "scheduler", clock, output: process.stderr, host,
      executable: await findAgent(setting.agent, env, home),
      store: context.environment.secureStore ?? systemStore(platformOf(env), env),
      ...(context.environment.agentProcess === undefined ? {} : { process: context.environment.agentProcess }),
    });
    await writeResult(home, root, result);
    return none("tested");
  }

  const bound: Bound[] = [];
  for (const job of JOB_NAMES) {
    const slot = slotOf(setting, job);
    const log = await readRunLog(root, job);
    if (slot !== null && slot !== "off" && log.bound !== null) bound.push({ job, slot, log });
  }
  if (bound.length === 0) return none("nothing-scheduled");

  const now = context.now;
  const pauses = pausesOf(config);
  const pause = pauseNow(pauses, now);
  if (pause !== null) {
    await recordPaused(root, bound, pause, now);
    return none("paused");
  }

  const seen = await lockText(root);
  if (seen !== null) {
    if (await lockIsHeld(root, seen, now, host)) return none("locked");
    await context.environment.runDueHold?.("stale-lock-seen");
    const taken = await takeStaleLock(root, seen, now);
    if (!taken) return none("locked");
  }

  const dueOf = async (item: Bound, paused: readonly Pause[] = pauses): Promise<{ time: Date; retry: boolean } | undefined> => {
    const log = await readRunLog(root, item.job);
    const lines = await gitSlotLines(root, item.job);
    const counted = [...log.runs.map((run) => run.slot), ...lines.map((line) => line.pairs.slot!)];
    const latest = dueSlots({ slot: item.slot, boundSince: log.bound!.since, dismissedTo: log.dismissed_to, pauses: paused, counted }, now)[0];
    if (latest !== undefined) return { time: latest, retry: false };
    const again = await retryOf(root, log, lines, now);
    return again === null ? undefined : { time: again, retry: true };
  };
  const due: Array<{ item: Bound; time: Date; retry: boolean }> = [];
  for (const item of bound) {
    const latest = await dueOf(item);
    if (latest !== undefined) due.push({ item, ...latest });
  }
  if (due.length === 0) return none("nothing-due");
  const chosen = due.reduce((first, item) => (item.time.getTime() < first.time.getTime() ? item : first));
  const job = chosen.item.job;
  const slot = slotStamp(chosen.time);
  const started = formatTimestamp(now);
  await context.environment.runDueHold?.("due-found");
  const own = await createLock(root, { job, slot, pid: process.pid, host, started }).catch(() => null);
  if (own === null) return none("locked");
  const stillDue = async (item: Bound, paused?: readonly Pause[]): Promise<boolean> => (await dueOf(item, paused))?.time.getTime() === chosen.time.getTime();

  try {
    if (!(await stillDue(chosen.item))) return none("nothing-due");
    const earlier = await checkEarlierLaunch(root, formatTimestamp(now)).catch(() => "unreadable" as const);
    const backup = earlier === "unreadable" ? null : await takeNewerChanges(root, { limitMs: SCHEDULED_LIMIT_MS, now, env: context.environment.env ?? process.env, host, scheduled: true });
    const brain = backup === "taken" ? await openBrain({ brainFlag: root }).catch(() => null) : context.brain!;
    const asSet = brain === null ? setting : scheduleSetting(brain.config);
    if (brain !== null && backup === "taken") {
      const slotNow = typeof asSet === "object" && asSet !== null ? slotOf(asSet, job) : null;
      const pausesNow = pausesOf(brain.config);
      if (slotNow === null || slotNow === "off" || pauseNow(pausesNow, now) !== null) return none("nothing-due");
      if (!(await stillDue({ ...chosen.item, slot: slotNow }, pausesNow))) return none("nothing-due");
    }
    const id = newRunId();
    const running: Run = { id, slot, started, ended: null, outcome: "running", ...(chosen.retry ? { retry: true } : {}) };
    await updateRunLog(root, job, (log) => ({ ...log, runs: [...log.runs, running] }));
    const readable = earlier === "checked" && brain !== null;
    const ended: Attempted = readable ? await attempt({ ...context, brain }, asSet as ScheduleObject, job, slot, id) : { outcome: { outcome: "not-run", reason: "state-unreadable" }, saved: null };
    let outcome = ended.outcome;
    const runConfig = brain?.config ?? config;
    const noToken = await ranWithoutToken({ root, config: runConfig, env: context.environment.env ?? process.env, home, job, slot, started });
    if (job === "weekly-review") outcome = await weeklyOutcome(root, runConfig, started, outcome, noToken) as Ended;
    const checked = ended.baseline === undefined ? null : await checkRun(root, job, id, ended.baseline, slot, formatTimestamp(clock()));
    if (job === "catch-up" && outcome.outcome === "complete" && checked?.check === "passed") {
      const leftOut = await leftOutBy(root, running);
      if (leftOut !== null) outcome = { outcome: "failed", reason: "incomplete", ...leftOut, says: outcome.says ?? "" };
    }
    const finished: Run = { ...running, ended: formatTimestamp(clock()), ...recordOf(outcome), ...(noToken ? { notion: "no-token" as const } : {}), ...(checked ?? {}), ...(ended.saved === null ? {} : { saved: ended.saved }), ...(ended.spent ? { spent: ended.spent } : {}) };
    await updateRunLog(root, job, (log) => ({ ...log, runs: log.runs.map((run) => (run.id === id ? finished : run)) }));
    return { done: "ran", job, slot, run: finished, backup };
  } finally {
    await removeLockIf(root, clock(), own).catch(() => false);
  }
}

type Ended = ReadOutcome & { paths?: string[]; open?: number; places?: string[]; skill?: string; why?: string; review?: string; reached?: Reached };

interface Attempted {
  outcome: Ended;
  baseline?: Baseline;
  saved: { commit: string; count: number } | null;
  spent?: Spent | null;
}

function recordOf(outcome: Ended): Partial<Run> {
  const out: Partial<Run> = { outcome: outcome.outcome };
  if (outcome.outcome === "complete") {
    out.nothing = outcome.nothing === true;
    out.says = outcome.says ?? "";
  }
  if (outcome.outcome === "waiting") out.says = outcome.says ?? "";
  if (outcome.reason === "notion-token" || outcome.reason === "not-published" || outcome.reason === "incomplete") out.says = outcome.says ?? "";
  if (outcome.reason !== undefined) out.reason = outcome.reason;
  if (outcome.exit !== undefined) out.exit = outcome.exit;
  if (outcome.paths !== undefined) out.paths = outcome.paths;
  if (outcome.open !== undefined) out.open = outcome.open;
  if (outcome.places !== undefined) out.places = outcome.places;
  if (outcome.skill !== undefined) out.skill = outcome.skill;
  if (outcome.why !== undefined) out.why = outcome.why;
  if (outcome.review !== undefined) out.review = outcome.review;
  if (outcome.reached !== undefined) out.reached = outcome.reached;
  return out;
}

async function attempt(context: CommandContext, setting: ScheduleObject, job: Job, slot: string, runId: string): Promise<Attempted> {
  const root = context.brain!.root;
  const unreadable: Ended = { outcome: "not-run", reason: "state-unreadable" };
  const stopped = await preflight(context, setting, job);
  if ("outcome" in stopped) return { outcome: stopped, saved: null };
  const before = await saveYourChanges(root, job, context.brain!.config);
  if (!before.go) {
    const { go, saved, ...refusal } = before;
    return { outcome: { outcome: "not-run", ...refusal }, saved };
  }
  const { saved } = before;
  const baseline = await takeBaseline(root);
  if (baseline === null) return { outcome: unreadable, saved };
  try {
    await keepPending(root, job, runId, baseline);
  } catch {
    return { outcome: unreadable, saved };
  }
  const launched = await launch(context, setting, job, slot, runId, stopped);
  if (launched === null) {
    await removeCheck(root).catch(() => undefined);
    return { outcome: { outcome: "failed", reason: "run-folder" }, saved };
  }
  return { ...launched, baseline, saved };
}

interface Ready {
  executable: string;
  token: string | null;
}

async function readiness(context: CommandContext, setting: ScheduleObject, job: Job): Promise<Ended | Pick<Ready, "executable">> {
  const root = context.brain!.root;
  const env = context.environment.env ?? process.env;
  if (interruptedWrite(root) !== "none") return { outcome: "not-run", reason: "recovery-needed" };
  if (!(await exists(join(root, ".claude", "skills", JOBS[job].skill, "SKILL.md")))) return { outcome: "failed", reason: "skill-missing" };
  const uses = JOBS[job].uses;
  const twice = competingCopies({ treeRoot: root, names: uses, home: undefined, brainRoot: root, brainSettings: null }).find((copy) => copy.kind === "duplicate");
  if (twice !== undefined) return { outcome: "not-run", reason: "skill-duplicate", skill: twice.name };
  const notAllowed = uses.find((name) => ownSkill(root, name)?.unattended === false);
  if (notAllowed !== undefined) return { outcome: "not-run", reason: "skill-not-allowed", skill: notAllowed };
  const executable = await findAgent(setting.agent, env, context.environment.homeDirectory ?? homedir());
  if (executable === null) return { outcome: "failed", reason: "agent-not-found" };
  if (setting.agent === "codex" && (await notionAccess(root, context.brain!.config as Record<string, unknown>, context.environment.secureStore, env)).path === "agent") {
    return { outcome: "failed", reason: "notion-token", says: runDueTexts().codex_needs_token };
  }
  return { executable };
}

export interface JobReady { job: Job; ready: boolean; reason: string | null; skill: string | null }

export async function jobsReady(context: CommandContext): Promise<JobReady[]> {
  const { root, config } = context.brain!;
  const setting = scheduleSetting(config);
  if (typeof setting !== "object" || setting === null) return [];
  const jobs: JobReady[] = [];
  for (const job of JOB_NAMES) {
    const slot = slotOf(setting, job);
    if (slot === null || slot === "off" || (await readRunLog(root, job)).bound === null) continue;
    const checked = await readiness(context, setting, job);
    const signedOut = !("outcome" in checked) && setting.agent === "claude" && setting.token !== undefined && (await storeOf(context).presence(tokenItem(root)).catch(() => "unreadable")) !== "saved";
    const stopped = "outcome" in checked ? checked : null;
    jobs.push({ job, ready: stopped === null && !signedOut, reason: stopped?.reason ?? (signedOut ? "secret-store" : null), skill: stopped?.skill ?? null });
  }
  return jobs;
}

function storeOf({ environment }: CommandContext): SecureStore {
  const env = environment.env ?? process.env;
  return environment.secureStore ?? systemStore(platformOf(env), env);
}

async function preflight(context: CommandContext, setting: ScheduleObject, job: Job): Promise<Ended | Ready> {
  const checked = await readiness(context, setting, job);
  if ("outcome" in checked) return checked;
  const root = context.brain!.root;
  let token: string | null = null;
  if (setting.agent === "claude" && setting.token !== undefined) {
    const store = storeOf(context);
    try {
      token = await store.read(tokenItem(root));
    } catch {
      token = null;
    }
    if (token === null || token === "") return { outcome: "failed", reason: "secret-store" };
  }
  return { ...checked, token };
}

async function launch(context: CommandContext, setting: ScheduleObject, job: Job, slot: string, runId: string, ready: Ready): Promise<Pick<Attempted, "outcome" | "spent"> | null> {
  const root = context.brain!.root;
  const env = context.environment.env ?? process.env;
  const { executable } = ready;
  let { token } = ready;
  const budget = setting.agent !== "claude" ? undefined : job === "weekly-review" ? weeklySettings(context.brain!.config).max_usd : catchUpCeiling(context.brain!.config);
  const weekly = dirname(weeklySnapshotPath(root, context.environment.homeDirectory ?? homedir()));
  const folder = await runFolder(runId, setting.agent === "claude" ? weekly : null);
  if (folder === null) return null;
  const model = jobModel(setting, job);
  const measured = job === "weekly-review";
  const command = agentCommand({
    agent: setting.agent, executable, model, measured, prompt: withEnglishWords(setting.agent === "claude" ? runPrompt(job, JOBS[job].prompt, folder) : codexRunPrompt(job, JOBS[job].prompt, folder.files), OUTCOME_IN_ENGLISH), ...(budget === undefined ? {} : { budget }),
    limits: folder.limits, folders: [folder.files, weekly],
  });
  try {
    const running = startAgent({
      agent: setting.agent, command, root, job, slot, runId, folder: folder.files, token, measured, ...(job === "weekly-review" && folder.hooked ? { savedReplies: folder.replies } : {}), env, output: process.stderr,
      ...(context.environment.agentProcess === undefined ? {} : { process: context.environment.agentProcess }),
    });
    token = null;
    const ended = await running;
    return { outcome: readOutcome(ended, job), spent: spentOf(setting.agent, model, ended.measured ?? {}) };
  } catch {
    return { outcome: { outcome: "failed", reason: "agent-not-found" } };
  } finally {
    await removeFolder(runId);
  }
}

export function catchUpCeiling(config: Record<string, unknown>): number | undefined {
  const settings = isRecord(config.settings) ? config.settings : {};
  const unattended = isRecord(settings.unattended) ? settings.unattended : {};
  return typeof unattended.max_usd === "number" && unattended.max_usd > 0 ? unattended.max_usd : undefined;
}

async function runFolder(runId: string, weekly: string | null): Promise<RunFolder | null> {
  try {
    if (weekly !== null) {
      await mkdir(weekly, { recursive: true });
      if (await exists(join(weekly, ".claude"))) return null;
    }
    return await makeRunFolder(runId);
  } catch {
    return null;
  }
}

async function recordPaused(root: string, bound: readonly Bound[], pause: Pause, now: Date): Promise<void> {
  for (const item of bound) {
    const since = new Date(Math.max(Date.parse(item.log.bound!.since), now.getTime() - LOOKBACK_DAYS * 86_400_000));
    const latest = latestSlotTime(item.slot, since, now);
    if (latest === null || latest.getTime() < Date.parse(pause.since)) continue;
    const slot = slotStamp(latest);
    if (item.log.runs.some((run) => Date.parse(run.slot) === latest.getTime())) continue;
    const stamp = formatTimestamp(now);
    await updateRunLog(root, item.job, (log) => ({ ...log, runs: [...log.runs, { id: newRunId(), slot, started: stamp, ended: stamp, outcome: "paused" }] }));
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}
