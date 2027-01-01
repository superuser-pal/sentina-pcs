import type { Command, CommandContext } from "../lib/command.ts";
import { databasesOf, type DatabaseEntry } from "../lib/databases.ts";
import { BrainError } from "../lib/errors.ts";
import { atomicWriteFile } from "../lib/fs-safe.ts";
import { isRecord, readJsonInput } from "../lib/input.ts";
import { checkNotionSpace } from "../lib/notion-check.ts";
import { checkAgainstNotion, clearRefusal, databaseIds, NOTION_API, NOTION_SECRET, NOTION_TOKEN_NAME, notionTokenItem, storeFor, testApi } from "../lib/notion-token.ts";
import { describeErrors, loadSchemas } from "../lib/schemas.ts";
import { platformOf, type Platform } from "../lib/schedule.ts";
import { checkedItem, copyLeftMessage, shapeProblem, SignInUnconfirmed, type Confirm, type PromptResult, type SecureStore, type StoreItem } from "../lib/secure-store.ts";
import { switchState, withSwitch } from "../lib/switches.ts";
import { passwordWindow, type PasswordWindow, type WindowEnded } from "../lib/token-window.ts";
import { notionTokenTexts, tokenWindowTexts } from "../text/access.ts";

const checkCommand: Command = {
  name: "notion check",
  usage: "brain notion check --input <file|-> [--remove <page>.<tab|view>]... [--json]",
  summary: "Report where a snapshot of a Notion space differs from the product's design, what that holds back, and what in it is yours.",
  options: { input: "string", remove: "list" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain }) {
    const input = await readJsonInput(args.options.input as string | undefined, "notion check");
    const data = checkNotionSpace(input, brain!.config, (args.options.remove as string[] | undefined) ?? []);
    return { data, human: `${data.lines.length === 0 ? notionTokenTexts().matches : data.lines.join("\n")}\n` };
  },
};

function refusedMessage(pasted: PromptResult): string {
  const told = notionTokenTexts();
  if (pasted.problem === "top-page-not-shared") return told.notShared(Array.isArray(pasted.details?.unreached) ? pasted.details.unreached.length : 0, told.stillInUse);
  const why: Readonly<Record<string, string>> = told.whyRefused;
  return told.notUsable(why[pasted.problem!] ?? String(pasted.problem), told.stillInUse);
}

const envOf = (context: CommandContext) => context.environment.env ?? process.env;

const switchOf = (table: DatabaseEntry): string => `database:${table.name}`;

async function forgetNotionToken(context: CommandContext): Promise<DatabaseEntry[]> {
  const config = context.brain!.config;
  if (!isRecord(config.notion) || config.notion.token === undefined) return [];
  const { token: _token, ...notion } = config.notion;
  const tables = databasesOf(config).filter((table) => table.app === "notion" && table.state === "reference" && switchState(config, switchOf(table)) === "on");
  await writeConfig(context, tables.reduce((next, table) => withSwitch(next, switchOf(table), "off"), { ...config, notion } as Record<string, unknown>));
  return tables;
}

async function writeConfig(context: CommandContext, next: Record<string, unknown>): Promise<void> {
  const schemas = loadSchemas();
  if (!schemas.brain(next)) throw new BrainError("BRAIN_CONFIG_INVALID", `notion.token would make brain.json invalid: ${describeErrors(schemas.brain.errors).join("; ")}`);
  await atomicWriteFile(context.brain!.root, "brain.json", `${JSON.stringify(next, null, 2)}\n`);
}

const STOPS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

async function askInWindow(window: PasswordWindow, store: SecureStore, item: StoreItem, platform: Platform, check: Confirm): Promise<PromptResult | { ended: WindowEnded }> {
  const { save } = store;
  if (save === undefined) throw new BrainError("SECRET_STORE_UNAVAILABLE", notionTokenTexts().noStore);
  const stop = new AbortController();
  const onStop = () => stop.abort();
  for (const signal of STOPS) process.on(signal, onStop);
  try {
    const answer = await window.ask(stop.signal);
    if (answer.ended === "no-window") throw new BrainError("WINDOW_NOT_OPENED", tokenWindowTexts().notOpened[answer.why], { reason: answer.why, error: answer.error });
    if (answer.ended !== "typed") return { ended: answer.ended };
    const value = answer.value.trim();
    const problem = shapeProblem(NOTION_SECRET.rules, value);
    if (problem !== null) return { problem, copyLeft: null };
    const refused = await Promise.race([check(value), new Promise<"stopped">((resolve) => { stop.signal.addEventListener("abort", () => resolve("stopped"), { once: true }); })]);
    if (stop.signal.aborted || refused === "stopped") return { ended: "stopped" };
    if (refused !== null) return { problem: refused.reason, ...(refused.details === undefined ? {} : { details: refused.details }), copyLeft: null };
    await save(item, value);
    return { problem: null, copyLeft: await clearChecked(store, checkedItem(item), platform) };
  } finally {
    for (const signal of STOPS) process.off(signal, onStop);
  }
}

async function clearChecked(store: SecureStore, left: StoreItem, platform: Platform): Promise<string | null> {
  if (await store.presence(left) !== "saved") return null;
  if ((await store.remove(left)).removed !== "refused") return null;
  return platform === "win32" ? left.target : left.service;
}

const tokenSetCommand: Command = {
  name: "notion token set",
  usage: "brain notion token set [--window]",
  summary: "Save your Notion token in this computer's secure store, once it reaches your brain's top page, so the brain's own program reads and updates your Notion. In a terminal of your own it asks there. With --window it asks in the system's password window, for an agent to start. Running it again replaces the token.",
  options: { window: "boolean" },
  maxPositionals: 0,
  needsBrain: true,
  async run(context) {
    const root = context.brain!.root;
    const env = envOf(context);
    if (testApi(env) !== null) throw new BrainError("NOTION_TEST_API_SET", "brain notion token set doesn't run while UB_TEST_NOTION_API is set: a token is checked only with Notion itself, never sent to a test address. Unset it and run the command again.");
    const databases = databaseIds(context.brain!.config);
    if (databases.length === 0) throw new BrainError("USAGE", 'Connect the brain to Notion first: say "connect the brain to Notion".');
    const base = context.environment.notionApi ?? NOTION_API;
    const store = storeFor(env, context.environment.secureStore);
    if (!store.available) throw new BrainError("SECRET_STORE_UNAVAILABLE", notionTokenTexts().noStore);
    const byWindow = context.args.options.window === true;
    const terminal = context.environment.terminal ?? (process.stdin.isTTY === true && process.stdout.isTTY === true);
    if (!byWindow && !terminal) throw new BrainError("NOT_A_TERMINAL", notionTokenTexts().ownTerminal);
    const item = notionTokenItem(root);
    let read = 0;
    const check: Confirm = async (value) => {
      const checked = await checkAgainstNotion(base, value, databases);
      read = checked.read;
      return checked.refusal;
    };
    let pasted: PromptResult | { ended: WindowEnded };
    try {
      pasted = byWindow ? await askInWindow(context.environment.passwordWindow ?? passwordWindow(platformOf(env), env), store, item, platformOf(env), check) : await store.prompt(item, check);
    } catch (error) {
      if (error instanceof BrainError) throw error;
      throw new BrainError("SECRET_STORE_UNAVAILABLE", error instanceof SignInUnconfirmed ? error.message : notionTokenTexts().notSaved(error instanceof Error ? error.message : String(error)));
    }
    if ("ended" in pasted) {
      const says = tokenWindowTexts().ended[pasted.ended];
      return { data: { name: NOTION_TOKEN_NAME, state: "not-saved", reason: pasted.ended, says }, exitCode: 1, human: `${says}\n` };
    }
    const copyLeft = pasted.copyLeft === null ? null : copyLeftMessage(pasted.copyLeft, item);
    if (pasted.problem !== null) {
      const message = refusedMessage(pasted);
      throw new BrainError("INPUT_INVALID", copyLeft === null ? message : `${message} ${copyLeft}`, { reason: pasted.problem, ...(pasted.problem === "top-page-not-shared" ? { unreached: pasted.details?.unreached ?? [] } : {}) });
    }
    const { config } = context.brain!;
    await writeConfig(context, { ...config, notion: { ...(isRecord(config.notion) ? config.notion : {}), token: NOTION_TOKEN_NAME } });
    await clearRefusal(root);
    return {
      data: { name: NOTION_TOKEN_NAME, state: "saved", databases: read },
      warnings: copyLeft === null ? [] : [{ code: "SIGN_IN_COPY_LEFT", message: copyLeft }],
      human: notionTokenTexts().saved,
    };
  },
};

const tokenRemoveCommand: Command = {
  name: "notion token remove",
  usage: "brain notion token remove [--json]",
  summary: "Delete this computer's saved Notion token and stop using one: the brain's own program no longer reads or updates your Notion.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run(context) {
    const root = context.brain!.root;
    const store = storeFor(envOf(context), context.environment.secureStore);
    const result = store.available ? await store.remove(notionTokenItem(root)) : { removed: false as const, message: "" };
    if (result.removed === "refused") throw new BrainError("SECRET_STORE_UNAVAILABLE", notionTokenTexts().notDeleted(result.message));
    const tables = await forgetNotionToken(context);
    await clearRefusal(root);
    const told = notionTokenTexts();
    const says = tables.length === 0 ? null : told.tablesOff(tables.map((table) => table.title).join(", "));
    return {
      data: { name: NOTION_TOKEN_NAME, removed: result.removed, ...(says === null ? {} : { tables_off: tables.map((table) => table.name), says }) },
      human: `${result.removed ? told.removed : told.noneSaved}${says === null ? "" : `${says}\n`}`,
    };
  },
};

export const NOTION_COMMANDS: readonly Command[] = [checkCommand, tokenSetCommand, tokenRemoveCommand];
