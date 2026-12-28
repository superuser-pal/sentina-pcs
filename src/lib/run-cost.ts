import { isRecord } from "./input.ts";
import type { Run } from "./run-log.ts";
import type { Agent } from "./schedule.ts";
import { staysEnglish } from "../text/language.ts";

export interface Tokens {
  input: number;
  cached: number;
  cache_write: number;
  output: number;
}

export interface Spent {
  agent: Agent;
  model: string;
  usd?: number;
  tokens?: Tokens;
  prices?: string;
}

export interface ModelPrice {
  input: number;
  cached: number;
  cache_write: number;
  output: number;
  read: string;
}

export const CODEX_PRICES_PAGE = "https://developers.openai.com/api/docs/pricing";
export const CODEX_PRICES: Readonly<Record<string, ModelPrice>> = {
  "gpt-6.3-astra": { input: 8, cached: 0.4, cache_write: 10, output: 40, read: "2026-12-27" },
  "gpt-6.2-astra": { input: 8, cached: 0.4, cache_write: 10, output: 40, read: "2026-12-27" },
  "gpt-6-astra": { input: 10, cached: 1, cache_write: 12.5, output: 50, read: "2026-12-27" },
  "gpt-6.2-sol": { input: 2, cached: 0.1, cache_write: 2.5, output: 10, read: "2026-12-27" },
  "gpt-6.1-sol": { input: 2, cached: 0.1, cache_write: 2.5, output: 10, read: "2026-12-27" },
  "gpt-6-sol": { input: 2, cached: 0.2, cache_write: 2.5, output: 10, read: "2026-12-27" },
  "gpt-6.1-terra": { input: 1, cached: 0.05, cache_write: 1.25, output: 5, read: "2026-12-27" },
  "gpt-6-luna": { input: 0.1, cached: 0.01, cache_write: 0.125, output: 0.5, read: "2026-12-27" },
  "gpt-5.6-sol": { input: 5, cached: 0.5, cache_write: 6.25, output: 30, read: "2026-12-27" },
  "gpt-5.6-terra": { input: 2, cached: 0.2, cache_write: 2.5, output: 12, read: "2026-12-27" },
  "gpt-5.6-luna": { input: 0.2, cached: 0.02, cache_write: 0.25, output: 1.2, read: "2026-12-27" },
  "gpt-5.5": { input: 5, cached: 0.5, cache_write: 5, output: 30, read: "2026-12-27" },
  "gpt-5.4": { input: 2.5, cached: 0.25, cache_write: 2.5, output: 15, read: "2026-12-27" },
  "gpt-5.4-mini": { input: 0.75, cached: 0.075, cache_write: 0.75, output: 4.5, read: "2026-12-27" },
  "gpt-5.3-codex": { input: 1.75, cached: 0.175, cache_write: 1.75, output: 14, read: "2026-12-27" },
  "gpt-5.2": { input: 1.75, cached: 0.175, cache_write: 1.75, output: 14, read: "2026-12-27" },
};

const LIMIT_LINE = staysEnglish("Error: Exceeded USD budget");

export interface MeasuredAnswer {
  stdout: string;
  errors: string[];
  usd?: number;
  tokens?: Tokens;
}

const cents = (usd: number): number => Math.round(usd * 10_000) / 10_000;
const amount = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null);
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function readMeasured(agent: Agent, stdout: string): MeasuredAnswer {
  return (agent === "claude" ? claudeAnswer(stdout) : codexAnswer(stdout)) ?? { stdout, errors: [] };
}

function claudeAnswer(stdout: string): MeasuredAnswer | null {
  const results = [stdout, ...stdout.split(/\r?\n/).reverse()]
    .map((text) => resultsIn(parsed(text)))
    .find((found) => found.length > 0);
  if (results === undefined) return null;
  const usd = amount(results.at(-1)!.total_cost_usd);
  return { stdout: `${results.flatMap(claudeText).join("\n\n")}\n`, errors: [], ...(usd === null ? {} : { usd: cents(usd) }) };
}

function resultsIn(value: unknown): Record<string, unknown>[] {
  return (Array.isArray(value) ? value : [value]).filter(isRecord).filter((message) => message.type === "result");
}

function claudeText(result: Record<string, unknown>): string[] {
  const earlier = strings(result.earlier_results);
  if (result.subtype === "error_max_budget_usd") return [...earlier, LIMIT_LINE];
  return [...earlier, typeof result.result === "string" ? result.result : strings(result.errors).join("\n")];
}

function codexAnswer(stdout: string): MeasuredAnswer | null {
  const events = stdout.split(/\r?\n/).map(parsed).filter(isRecord).filter((event) => typeof event.type === "string");
  if (events.length === 0) return null;
  const errors: string[] = [];
  const usages: unknown[] = [];
  let said = "";
  let final = "";
  for (const event of events) {
    const item = isRecord(event.item) ? event.item : {};
    if (event.type === "item.completed" && item.type === "agent_message" && typeof item.text === "string") said = item.text;
    if (event.type === "error" && typeof event.message === "string") errors.push(event.message);
    if (event.type === "turn.failed" && isRecord(event.error) && typeof event.error.message === "string") errors.push(event.error.message);
    if (event.type === "turn.started") said = "";
    if (event.type === "turn.failed") final = "";
    if (event.type === "turn.completed") {
      final = said;
      usages.push(event.usage);
    }
  }
  const tokens = usages.length === 1 ? tokensOf(usages[0]) : null;
  return { stdout: `${final}\n`, errors, ...(tokens === null ? {} : { tokens }) };
}

function tokensOf(usage: unknown): Tokens | null {
  if (!isRecord(usage)) return null;
  const input = amount(usage.input_tokens);
  const output = amount(usage.output_tokens);
  if (input === null || output === null || input + output === 0) return null;
  return { input, cached: amount(usage.cached_input_tokens) ?? 0, cache_write: amount(usage.cache_write_input_tokens) ?? 0, output };
}

export function spentOf(agent: Agent, model: string, measured: Pick<MeasuredAnswer, "usd" | "tokens">, prices: Readonly<Record<string, ModelPrice>> = CODEX_PRICES): Spent | null {
  if (agent === "claude") return measured.usd === undefined ? null : { agent, model, usd: measured.usd };
  const { tokens } = measured;
  if (tokens === undefined) return null;
  const price = Object.hasOwn(prices, model) ? prices[model] : undefined;
  return { agent, model, tokens, ...(price === undefined ? {} : { usd: cents(estimate(tokens, price)), prices: price.read }) };
}

function estimate({ input, cached, cache_write, output }: Tokens, price: ModelPrice): number {
  const ordinary = Math.max(0, input - cached - cache_write);
  return (ordinary * price.input + cached * price.cached + cache_write * price.cache_write + output * price.output) / 1_000_000;
}

export interface RunSpent {
  run: string;
  slot: string;
  retry: boolean;
  agent: Agent | null;
  model: string | null;
  usd: number | null;
  estimated: boolean;
  tokens: number | null;
  prices: string | null;
}

const USED_NOTHING = ["agent-not-found", "sign-in"];

function agentRan(run: Run): boolean {
  return (run.check !== undefined || run.reason === "died") && !USED_NOTHING.includes(run.reason ?? "");
}

export function runsSpent(runs: readonly Run[]): RunSpent[] {
  const first = runs.findIndex((run) => isRecord(run.spent));
  if (first === -1) return [];
  return runs.slice(first).filter((run) => isRecord(run.spent) || agentRan(run)).map(spentIn).reverse();
}

function spentIn(run: Run): RunSpent {
  const { agent = null, model = null, tokens, prices = null, usd } = run.spent ?? {};
  return {
    run: run.id, slot: run.slot, retry: run.retry === true, agent, model,
    usd: amount(usd), estimated: agent === "codex" && amount(usd) !== null,
    tokens: isRecord(tokens) ? (amount(tokens.input) ?? 0) + (amount(tokens.output) ?? 0) : null, prices,
  };
}
