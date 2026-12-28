import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { agentCommand, readOutcome, startAgent, systemAgentProcess, type AgentProcess } from "../src/lib/agent-start.ts";
import { CODEX_PRICES, CODEX_PRICES_PAGE, readMeasured, runsSpent, spentOf } from "../src/lib/run-cost.ts";
import type { Run } from "../src/lib/run-log.ts";
import type { Agent } from "../src/lib/schedule.ts";

const ANSWERS = JSON.parse(await readFile(join(import.meta.dirname, "fixtures", "run-answers.json"), "utf8")) as {
  claude: Array<{ name: string; code: number; text: string; json: string }>;
  codex: Array<{ name: string; code: number; stdout: string; stderr: string; json: string }>;
};
const claude = (name: string) => ANSWERS.claude.find((answer) => answer.name === name)!;
const codex = (name: string) => ANSWERS.codex.find((answer) => answer.name === name)!;

type Printed = { code: number | null; stdout: string; stderr?: string; timedOut?: boolean };

async function ended(agent: Agent, measured: boolean, printed: Printed, output: string[] = []) {
  const process: AgentProcess = { run: async () => ({ stderr: "", timedOut: false, ...printed }) };
  return startAgent({
    agent, measured, process, command: ["x"], root: ".", job: "weekly-review", slot: "2026-12-21T08:00:00Z", runId: "run-a1b2c3d4", folder: "files", token: null, env: {},
    output: { write: (text) => { output.push(String(text)); } },
  });
}

test("each recorded answer is read the same with its cost as without it, for both agents (CC-724)", async () => {
  const expected: Record<string, unknown> = {
    complete: { outcome: "complete", nothing: false, says: "Three things to read." },
    "refused sign-in": { outcome: "failed", reason: "sign-in" },
    "rate limit": { outcome: "failed", reason: "exit", exit: 1 },
    "spending limit": { outcome: "failed", reason: "spending-limit" },
    "two turns": { outcome: "complete", nothing: false, says: "First turn." },
    "two turns, verbose on": { outcome: "complete", nothing: false, says: "First turn." },
    "documented usage, no cache writes": { outcome: "failed", reason: "no-outcome" },
  };
  const answers = [
    ...ANSWERS.claude.map(({ name, code, text, json }) => ({ agent: "claude" as const, name, before: { code, stdout: text }, now: { code, stdout: json } })),
    ...ANSWERS.codex.map(({ name, code, stdout, stderr, json }) => ({ agent: "codex" as const, name, before: { code, stdout, stderr }, now: { code, stdout: json } })),
  ];
  assert.equal(answers.length, 10);
  for (const { agent, name, before, now } of answers) {
    const was = readOutcome(await ended(agent, false, before), "weekly-review");
    assert.deepEqual(readOutcome(await ended(agent, true, now), "weekly-review"), was, `${agent}: ${name}`);
    const wanted = expected[name] as { says?: string };
    assert.deepEqual({ ...was, ...(was.says === undefined ? {} : { says: was.says.replaceAll('"', "") }) }, wanted, `${agent}: ${name}`);
  }
});

test("a run out of time and one with no answer are read as before and have no cost (CC-724)", async () => {
  for (const agent of ["claude", "codex"] as const) for (const measured of [false, true]) {
    const late = await ended(agent, measured, { code: null, stdout: "", timedOut: true });
    assert.deepEqual(readOutcome(late, "weekly-review"), { outcome: "failed", reason: "timeout" });
    assert.equal(spentOf(agent, "m", late.measured ?? {}), null);
    assert.deepEqual(readOutcome(await ended(agent, measured, { code: null, stdout: "" }), "weekly-review"), { outcome: "failed", reason: "exit", exit: -1 });
    assert.deepEqual(readOutcome(await ended(agent, measured, { code: 0, stdout: "" }), "weekly-review"), { outcome: "failed", reason: "no-outcome" });
  }
  const cut = codex("complete").json.split("\n").slice(0, -2).join("\n");
  const stopped = await ended("codex", true, { code: null, stdout: cut, timedOut: true });
  assert.deepEqual([readOutcome(stopped, "weekly-review").reason, spentOf("codex", "gpt-6.2-sol", stopped.measured!)], ["timeout", null]);
});

test("an answer whose cost can't be read keeps its outcome and saves no cost (CC-724)", async () => {
  const line = "Run outcome: complete. Done.";
  const complete = { outcome: "complete", nothing: false, says: "Done." };
  const result = (cost: unknown) => JSON.stringify({ type: "result", subtype: "success", is_error: false, result: line, total_cost_usd: cost });
  const turn = (...usages: unknown[]) => [{ type: "item.completed", item: { type: "agent_message", text: line } }, ...usages.map((usage) => ({ type: "turn.completed", usage }))].map((event) => JSON.stringify(event)).join("\n");
  const cases: Array<[Agent, string]> = [
    ["claude", `${line}\n`],
    ...[undefined, null, "1.93", -1, {}].map((cost): [Agent, string] => ["claude", result(cost)]),
    ["codex", `${line}\n`],
    ...[undefined, null, [], {}, { input_tokens: 5 }, { input_tokens: "5", output_tokens: 5 }, { input_tokens: 0, output_tokens: 0 }].map((usage): [Agent, string] => ["codex", turn(usage)]),
    ["codex", turn({ input_tokens: 5, output_tokens: 5 }, { input_tokens: 9, output_tokens: 9 })],
  ];
  for (const [agent, stdout] of cases) {
    const run = await ended(agent, true, { code: 0, stdout });
    assert.deepEqual(readOutcome(run, "weekly-review"), complete, stdout);
    assert.equal(spentOf(agent, "gpt-6.2-sol", run.measured!), null, stdout);
  }
  for (const stdout of ["null", "[]", "{}", "[1,{\"type\":\"result\"}]", "{\"type\":\"result\"", "{\"type\":3}"]) for (const agent of ["claude", "codex"] as const) {
    assert.deepEqual(readOutcome(await ended(agent, true, { code: 0, stdout }), "weekly-review"), { outcome: "failed", reason: "no-outcome" }, stdout);
  }
});

test("a line before Claude Code's answer doesn't hide it, and a report that quotes an answer isn't one (CC-724)", async () => {
  const { json } = claude("complete");
  const measured = readMeasured("claude", `A warning.\n${json}`);
  assert.deepEqual([measured.stdout, measured.usd], [claude("complete").text, 0.0105]);
  const quoting = JSON.stringify({ type: "result", subtype: "success", result: `I saw ${claude("spending limit").json}\nRun outcome: complete. Done.`, total_cost_usd: 2 });
  assert.deepEqual(readOutcome(await ended("claude", true, { code: 0, stdout: quoting }), "weekly-review"), { outcome: "complete", nothing: false, says: "Done." });
});

test("Claude Code's cost is the one it reports, the whole run's (CC-724)", () => {
  const usd = (name: string) => spentOf("claude", "claude-sonnet-5-5", readMeasured("claude", claude(name).json));
  assert.deepEqual(usd("complete"), { agent: "claude", model: "claude-sonnet-5-5", usd: 0.0105 });
  assert.deepEqual(usd("two turns, verbose on"), { agent: "claude", model: "claude-sonnet-5-5", usd: 0.0075 }, "the last total holds the first turn's");
  assert.equal(usd("spending limit")!.usd, 40.0075, "a run its limit stopped cost what it cost");
});

test("Codex's tokens are priced by the model's list, and kept alone for a model that isn't on it (CC-724)", () => {
  const measured = readMeasured("codex", codex("complete").json);
  const tokens = { input: 1_200_000, cached: 1_000_000, cache_write: 100_000, output: 34_567 };
  assert.deepEqual(spentOf("codex", "gpt-6.2-sol", measured), { agent: "codex", model: "gpt-6.2-sol", tokens, usd: 0.8957, prices: "2026-12-27" });
  for (const model of ["gpt-5.2-codex", "constructor"]) assert.deepEqual(spentOf("codex", model, measured), { agent: "codex", model, tokens });
  assert.deepEqual(readMeasured("codex", codex("documented usage, no cache writes").json).tokens, { input: 24_763, cached: 24_448, cache_write: 0, output: 122 });
});

test("each price has the date it was read, and the list its page (CC-724)", () => {
  assert.match(CODEX_PRICES_PAGE, /^https:\/\/developers\.openai\.com\//);
  for (const [model, price] of Object.entries(CODEX_PRICES)) {
    assert.match(price.read, /^20\d\d-\d\d-\d\d$/, model);
    assert.ok(price.cached < price.input && price.input <= price.cache_write && price.cache_write < price.output, model);
  }
});

test("only the measured run asks for an answer with its cost; the catch-up's and the test's commands are as they were (CC-724)", () => {
  const input = { executable: "x", model: "m", prompt: "p", limits: "l", folders: ["f"] };
  for (const [agent, flags] of [["claude", ["--output-format", "json"]], ["codex", ["--json"]]] as const) {
    const plain = agentCommand({ agent, ...input });
    const measured = agentCommand({ agent, ...input, measured: true });
    assert.equal(plain.some((part) => /json|output-format/.test(part)), false);
    const at = measured.indexOf("m") + 1;
    assert.deepEqual(measured.slice(at, at + flags.length), flags);
    assert.deepEqual([...measured.slice(0, at), ...measured.slice(at + flags.length)], plain);
  }
});

test("the log gets the agent's words as before, and an answer longer than the kept tail is read whole (CC-724)", async () => {
  const written: string[] = [];
  await ended("claude", true, { code: 0, stdout: claude("complete").json }, written);
  assert.deepEqual(written, [claude("complete").text]);
  const long = `process.stdout.write(JSON.stringify([{type:"user",text:"x".repeat(600000)},{type:"result",result:"Run outcome: complete. Done.",total_cost_usd:1.5}]))`;
  const log: string[] = [];
  const run = await startAgent({
    agent: "claude", measured: true, process: systemAgentProcess(), command: [process.execPath, "-e", long], root: ".", job: "weekly-review", slot: "2026-12-21T08:00:00Z", runId: "run-a1b2c3d4", folder: "files", token: null, env: process.env,
    output: { write: (text) => { log.push(String(text)); } },
  });
  assert.deepEqual([readOutcome(run, "weekly-review").outcome, run.measured, log], ["complete", { usd: 1.5 }, ["Run outcome: complete. Done.\n"]]);
});

test("the costs shown start at the first one saved, newest first, and name a run that ended without one (CC-724)", () => {
  const run = (day: string, more: Partial<Run>): Run => ({ id: `run-${day}`, slot: `2026-12-${day}T08:00:00Z`, started: `2026-12-${day}T08:01:00Z`, ended: null, outcome: "complete", check: "passed", ...more });
  const spent = { agent: "claude" as const, model: "m", usd: 2 };
  const shown = runsSpent([
    run("01", {}), run("02", { spent }), run("03", { outcome: "failed", reason: "timeout" }), run("04", { outcome: "failed", reason: "sign-in" }), run("05", { outcome: "not-run", reason: "not-saved", check: undefined } as Partial<Run>),
    run("06", { outcome: "paused", check: undefined } as Partial<Run>), run("07", { outcome: "failed", reason: "died", check: undefined } as Partial<Run>), run("08", { retry: true, spent }), run("09", { spent: "damaged" as never }),
  ]);
  assert.deepEqual(shown.map(({ run: id, usd, retry }) => [id.slice(4), usd, retry]), [["09", null, false], ["08", 2, true], ["07", null, false], ["03", null, false], ["02", 2, false]]);
  assert.deepEqual(runsSpent([run("01", {})]), []);
});
