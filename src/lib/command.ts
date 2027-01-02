import type { AgentProcess } from "./agent-start.ts";
import { parseArgs, type OptionSpec, type ParsedArgs } from "./args.ts";
import { brainWasChosen } from "./brain-path.ts";
import { openBrain, type Brain } from "./brain.ts";
import { BrainError, exitCodeFor } from "./errors.ts";
import { inAJob } from "./inputs-key.ts";
import { refuseInterruptedWrite } from "./journal.ts";
import { finishedWarnings, finishTakenIn, forgetOnceTold, type Finished } from "./unfinished-take.ts";
import { guardPin, PIN_EXEMPT } from "./skills-pin.ts";
import { installedProduct } from "./skills.ts";
import type { ReadTiming } from "./notion-read.ts";
import type { SecureStore } from "./secure-store.ts";
import type { PasswordWindow } from "./token-window.ts";
import { resolveNow } from "./time.ts";
import { inLanguage, languageOf } from "../text/language.ts";
import { refuseWhileJobRuns } from "./unattended-guard.ts";
import { guardWrongBrain, otherBrainAround } from "./wrong-brain.ts";

const LEAVES_THE_BRAIN_AS_IT_IS = new Set(["notion save", "notion compare"]);
const JOURNAL_EXEMPT = new Set(["recover", "run-due", "status-line", "secrets scan", "skills check"]);

export interface OutputWriter {
  write(value: string): unknown;
}

export interface CliIo {
  stdout: OutputWriter;
  stderr: OutputWriter;
}

export interface Warning {
  code: string;
  message: string;
  path?: string;
  id?: string;
}

export interface CommandContext {
  args: ParsedArgs;
  brain: Brain | null;
  now: Date;
  environment: RunEnvironment;
  finished?: Finished | null;
}

export interface CommandResult {
  data: unknown;
  resolvedBrain?: string | null;
  warnings?: Warning[];
  exitCode?: 0 | 1;
  human?: string;
}

export interface Command {
  name: string;
  usage: string;
  summary: string;
  options: OptionSpec;
  maxPositionals?: number;
  needsBrain: boolean;
  allowInvalidBrainConfig?: boolean;
  run(context: CommandContext): Promise<CommandResult>;
}

export interface RunEnvironment {
  env?: NodeJS.ProcessEnv;
  homeDirectory?: string;
  currentFolder?: string;
  scheduler?: SchedulerProcess;
  agentProcess?: AgentProcess;
  secureStore?: SecureStore;
  passwordWindow?: PasswordWindow;
  notionApi?: string;
  notionPace?: ReadTiming;
  hostname?: string;
  runDueHold?: (point: "stale-lock-seen" | "due-found") => Promise<void>;
  terminal?: boolean;
  stdin?: InputSource;
  setupToken?: SetupTokenProcess;
  terminalOutput?: OutputWriter;
}

export interface SetupTokenProcess {
  run(claude: string, env: NodeJS.ProcessEnv, output: (chunk: string, from: "output" | "errors") => void): Promise<number | null>;
}

export interface InputSource {
  isTTY?: boolean;
  read(limitBytes: number, timeoutMs: number): Promise<string>;
}

export interface SchedulerProcess {
  launchctl(args: readonly string[]): Promise<void>;
  powershell(script: string): Promise<string>;
}

const written = ({ stdout }: CliIo): Promise<void> => new Promise((done) => { if (stdout === process.stdout) process.stdout.write("", () => done()); else done(); });

export async function runCommand(
  command: Command,
  argv: readonly string[],
  io: CliIo,
  environment: RunEnvironment = {},
): Promise<number> {
  const separator = argv.indexOf("--");
  const json = (separator === -1 ? argv : argv.slice(0, separator)).includes("--json");
  let brainRoot: string | null = null;
  let finished: Finished | null = null;
  const nobodyThere = inAJob(environment.env ?? process.env);
  const finishes = !JOURNAL_EXEMPT.has(command.name) && !LEAVES_THE_BRAIN_AS_IT_IS.has(command.name);
  let said = "";
  const tell = (value: string, where: OutputWriter = io.stdout): void => { said += value; where.write(value); };
  const untold = (output: string): Warning[] => (nobodyThere ? [] : finishedWarnings(finished, output));
  const told = async (): Promise<void> => { if (brainRoot !== null && !nobodyThere && finishes) await forgetOnceTold(brainRoot, said, () => written(io)).catch(() => undefined); };

  try {
    const args = parseArgs(argv, command.options);
    if (command.maxPositionals !== undefined && args.positionals.length > command.maxPositionals) {
      throw new BrainError("USAGE", `Unexpected argument: ${args.positionals[command.maxPositionals]}`);
    }
    if (args.options.help === true) {
      io.stdout.write(`Usage: ${command.usage}\n\n${command.summary}\n`);
      return 0;
    }
    const now = resolveNow(args.options.now as string | undefined);
    const resolution = {
      brainFlag: args.options.brain as string | undefined,
      env: environment.env,
      homeDirectory: environment.homeDirectory,
    };
    const brain = command.needsBrain ? await openBrain(resolution, command.allowInvalidBrainConfig, command.name === "upgrade") : null;
    brainRoot = brain?.root ?? null;
    return await inLanguage(languageOf(brain?.config ?? {}), () => runOpened(brain));

    async function runOpened(brain: Brain | null): Promise<number> {
      const inside = brain === null || brainWasChosen(resolution) ? null : otherBrainAround(brain, environment.currentFolder, environment.homeDirectory);
      if (brain !== null && inside !== null) {
        const note = guardWrongBrain(command.name, brain, inside);
        if (!json) io.stderr.write(note);
      }
      refuseWhileJobRuns(command.name, environment.env);
      if (brain !== null) {
        if (!JOURNAL_EXEMPT.has(command.name)) refuseInterruptedWrite(brain.root);
        if (!PIN_EXEMPT.has(command.name)) guardPin(brain.root, () => installedProduct().version);
      }

      finished = brain === null || !finishes ? null : await finishTakenIn(brain.root);
      const opened = finished === null ? brain : await openBrain(resolution, command.allowInvalidBrainConfig);
      if (finished !== null) finished = await (await import("./told-again.ts")).toldAgain(opened!, finished);
      const result = await command.run({ args, brain: opened, now, environment, finished });
      const shown = json ? JSON.stringify(result.data) : result.human ?? `${JSON.stringify(result.data, null, 2)}\n`;
      const warnings = [...(result.warnings ?? []), ...untold(shown)];
      if (json) {
        tellJson({ ok: true, command: command.name, brain: result.resolvedBrain ?? brainRoot, data: result.data, warnings });
      } else {
        tell(shown);
        for (const warning of warnings) tell(`warning: ${warning.message}\n`, io.stderr);
      }
      await told();
      return result.exitCode ?? 0;
    }
  } catch (error) {
    const known = error instanceof BrainError;
    const code = known ? error.code : "INTERNAL";
    const message = error instanceof Error ? error.message : String(error);
    if (json) {
      const body: Record<string, unknown> = { code, message };
      if (known && error.details !== undefined) body.details = error.details;
      tellJson({ ok: false, command: command.name, brain: brainRoot, error: body, warnings: untold("") });
    } else {
      tell(`error: ${known && error.human !== undefined ? error.human : message}\n`, io.stderr);
      for (const warning of untold("")) tell(`warning: ${warning.message}\n`, io.stderr);
    }
    await told();
    if (!known && error instanceof Error && error.stack !== undefined) io.stderr.write(`${error.stack}\n`);
    return exitCodeFor(code);
  }

  function tellJson(value: unknown): void { tell(`${JSON.stringify(value)}\n`); }
}
