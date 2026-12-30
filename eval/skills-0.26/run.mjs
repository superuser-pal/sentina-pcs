#!/usr/bin/env node
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { checkLogins } from "../e2e/lib/login.mjs";
import { finishSetup } from "../e2e/lib/reply-lines.mjs";
import { agentUnavailable, claudeMcpCommand, claudeTmp, codexMcpCommand, noAnswer } from "../e2e/lib/session.mjs";
import { packageHash } from "../e2e/lib/verdict.mjs";
import { agentGate, buildReferenceWorld, keepAwake } from "../e2e/run.mjs";
import { codexRollout, sessionEnv } from "../memory-0.12/native/lib/agents.mjs";
import { codexRolloutModel, parseClaude, parseCodex } from "../memory-0.12/native/lib/trace.mjs";
import { brainCli, copyWorld, installPackage } from "../memory-0.12/native/lib/world.mjs";
import { madeUpServers } from "./tools.mjs";

export const PHRASES = fileURLToPath(new URL("phrases.json", import.meta.url));
const AGENTS = ["claude", "codex"];
const USAGE = "usage: run.mjs --package <version | file.tgz> --out <new folder> --claude-config <dir> --codex-home <dir> [--agents claude,codex] [--skills <name,…>] [--runs <n>] [--jobs <n for each agent>] [--timeout <s>] [--anchor <day>]";

export function phrasesOf({ skills, said_before: before }) {
  return Object.entries(skills).flatMap(([starts, languages]) => Object.entries(languages).flatMap(([language, list]) => list.map((one, at) => ({
    id: `${starts}-${language}-${at + 1}`, starts, language, say: one.say, own: one.own === true, place: one.in ?? "brain",
    prompt: one.after ? `${language === "es" ? "Acabas de decirme esto" : "You just told me this"}:\n\n> ${before[language]}\n\n${one.say}` : one.say,
  }))));
}

export function parseArgs(argv) {
  const opt = (name, fallback) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback);
  const list = (value) => value?.split(",").map((one) => one.trim()).filter(Boolean) ?? null;
  const a = {
    package: opt("--package"), out: opt("--out"), agents: list(opt("--agents", AGENTS.join(","))), skills: list(opt("--skills")), runs: Number(opt("--runs", "1")), jobs: Number(opt("--jobs", "2")),
    timeout: Number(opt("--timeout", "180")), anchor: opt("--anchor", new Date().toLocaleDateString("en-CA")), folders: { claude: opt("--claude-config"), codex: opt("--codex-home") },
  };
  const whole = [a.runs, a.jobs, a.timeout].every((n) => Number.isInteger(n) && n > 0);
  if (!a.package || !a.out || !whole || !a.agents.length || a.agents.some((agent) => !AGENTS.includes(agent) || !a.folders[agent])) throw new Error(USAGE);
  return a;
}

function skillsNamed(text, known) {
  if (!/SKILL\.md/.test(text)) return [];
  return known.map((name) => ({ name, at: text.search(new RegExp(`(?<![\\w-])${name}(?![\\w-])`)) })).filter(({ at }) => at >= 0).sort((a, b) => a.at - b.at).map(({ name }) => name);
}

export function skillsOpened(line, known) {
  let event;
  try { event = JSON.parse(line); } catch { return []; }
  if (event?.item?.type === "command_execution") return skillsNamed(String(event.item.command ?? ""), known);
  if (event?.type !== "assistant" || event.parent_tool_use_id) return [];
  return (event.message?.content ?? []).filter(({ type }) => type === "tool_use").flatMap(({ name, input }) =>
    (name === "Skill" ? [String(input?.skill ?? "")].filter(Boolean) : skillsNamed(String(input?.command ?? input?.file_path ?? ""), known)));
}

export function runUntilSkill({ command, cwd, env, prompt, known, dir, timeoutMs }) {
  return new Promise((done, failed) => {
    const started = Date.now();
    const child = spawn(command.bin, command.args, { cwd, env, stdio: ["pipe", "pipe", "pipe"], detached: process.platform !== "win32" });
    let trace = "", stderr = "", unread = "", opened = [], timedOut = false;
    const stop = () => { try { if (process.platform === "win32") child.kill("SIGKILL"); else process.kill(-child.pid, "SIGKILL"); } catch (e) { if (e.code !== "ESRCH") throw e; } };
    const timer = setTimeout(() => { timedOut = true; stop(); }, timeoutMs);
    child.stdout.setEncoding("utf8").on("data", (text) => {
      if (opened.length) return;
      trace += text;
      const lines = (unread + text).split("\n");
      unread = lines.pop();
      opened = lines.map((line) => skillsOpened(line, known)).find((names) => names.length) ?? [];
      if (opened.length) stop();
    });
    child.stderr.setEncoding("utf8").on("data", (text) => { stderr += text; });
    child.stdin.on("error", () => {});
    child.stdin.end(prompt);
    child.on("error", (e) => { clearTimeout(timer); failed(e); });
    child.on("close", (exit) => {
      clearTimeout(timer);
      writeFileSync(join(dir, "trace.jsonl"), trace);
      writeFileSync(join(dir, "stderr.txt"), stderr);
      done({ trace, stderr, opened, timedOut, exit, ms: Date.now() - started });
    });
  });
}

function modelsIn(agent, trace, login) {
  if (agent === "codex") {
    const { session } = parseCodex(trace);
    return [codexRolloutModel(codexRollout(login, session) ?? "")].filter(Boolean);
  }
  return [parseClaude(trace).init?.model].filter(Boolean);
}

export function resultOf({ phrase, agent, n, ran, models }) {
  const result = { id: phrase.id, agent, run: n, starts: phrase.starts, opened: ran.opened, models, ms: ran.ms };
  if (ran.opened.length) return { ...result, ended: "skill", right: ran.opened.includes(phrase.starts) };
  if (ran.timedOut) return { ...result, ended: "timeout", right: false };
  const parsed = (agent === "claude" ? parseClaude : parseCodex)(ran.trace);
  const missing = noAnswer(parsed, ran);
  const unavailable = agentUnavailable({ reply: parsed.reply, error: parsed.error, stderr: ran.stderr.slice(-2000), answered: !missing }) ?? missing;
  return unavailable ? { ...result, ended: "not run", why: unavailable } : { ...result, ended: "reply", right: false };
}

export function agentCommand({ agent, bin, dir, cwd, brain, tmp }) {
  const { notion: server, ...others } = madeUpServers();
  return agent === "claude" ? claudeMcpCommand({ bin, sessionRoot: dir, server, others, tmp }) : codexMcpCommand({ bin, sessionRoot: dir, cwd, replyFile: join(dir, "reply.md"), server, others, brain });
}

export async function askOnce({ out, phrase, agent, n, login, bin, known, timeoutMs, commandFor = agentCommand }) {
  const dir = join(out, agent, phrase.id, `run-${n}`);
  mkdirSync(dir, { recursive: true });
  const world = copyWorld(out, dir, { keychain: agent === "claude" });
  const tmp = agent === "claude" ? claudeTmp() : null;
  const cwd = phrase.place === "brain" ? world.brain : join(world.repos, phrase.place);
  try {
    const command = commandFor({ agent, bin, dir, cwd, brain: world.brain, tmp });
    const env = { ...sessionEnv(agent, out, world.home, login), ...(tmp ? { CLAUDE_CODE_TMPDIR: tmp } : {}) };
    const ran = await runUntilSkill({ command, cwd, env, prompt: phrase.prompt, known, dir, timeoutMs });
    return resultOf({ phrase, agent, n, ran, models: modelsIn(agent, ran.trace, login) });
  } finally {
    for (const folder of [world.home, tmp]) if (folder) rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

export async function askAll({ out, phrases, agents, runs, jobs, login, bins, known, timeoutMs, commandFor, say = () => {} }) {
  const results = [];
  const gate = agentGate();
  const lane = async (agent) => {
    const waiting = Array.from({ length: runs }, (_, at) => phrases.map((phrase) => ({ phrase, n: at + 1 }))).flat();
    const next = async () => {
      for (let job = waiting.shift(); job; job = waiting.shift()) {
        const { phrase, n } = job;
        const why = gate.skip(agent);
        let result;
        try { result = why ? { id: phrase.id, agent, run: n, starts: phrase.starts, opened: [], models: [], ms: 0, ended: "not run", why } : await askOnce({ out, phrase, agent, n, login: login[agent], bin: bins[agent], known, timeoutMs, commandFor }); }
        catch (e) { result = { id: phrase.id, agent, run: n, starts: phrase.starts, opened: [], models: [], ms: 0, ended: "not run", why: String(e.message).slice(0, 300) }; }
        if (result.ended === "not run" && !why && agentUnavailable({ error: result.why, answered: false })) gate.hit(agent, result.why);
        results.push(result);
        say(`${agent} ${phrase.id} run ${n}: ${result.ended === "not run" ? `not run, ${result.why}` : `${result.right ? "right" : "wrong"}, ${result.opened.join(" + ") || `no skill (${result.ended})`}, ${Math.round(result.ms / 1000)} s`}`);
      }
    };
    await Promise.all(Array.from({ length: jobs }, next));
  };
  await Promise.all(agents.map(lane));
  const order = new Map(phrases.map(({ id }, at) => [id, at]));
  return results.sort((a, b) => a.agent.localeCompare(b.agent) || order.get(a.id) - order.get(b.id) || a.run - b.run);
}

const cell = (results) => {
  const ran = results.filter(({ ended }) => ended !== "not run");
  return `${ran.filter(({ right }) => right).length} of ${ran.length}${ran.length < results.length ? `, ${results.length - ran.length} not run` : ""}`;
};
const oneLine = (text) => text.replace(/\s*\n\s*/g, " ").replaceAll("|", "\\|");

export function render({ identity, results, phrases }) {
  const agents = Object.keys(identity.agents);
  const of = (agent, keep) => results.filter((one) => one.agent === agent && keep(one));
  const language = new Map(phrases.map((phrase) => [phrase.id, phrase.language]));
  const columns = agents.flatMap((agent) => ["en", "es"].map((lang) => ({ agent, lang })));
  const rows = [...new Set(phrases.map(({ starts }) => starts))].map((skill) => `| \`${skill}\` | ${columns.map(({ agent, lang }) => cell(of(agent, ({ id, starts }) => starts === skill && language.get(id) === lang))).join(" | ")} |`);
  const missed = phrases.flatMap((phrase) => agents.flatMap((agent) => {
    const wrong = of(agent, ({ id, right }) => id === phrase.id && right === false);
    return wrong.length ? [`| ${oneLine(phrase.say)} | \`${phrase.starts}\` | ${agent} | ${wrong.map(({ opened, ended }) => opened.join(" + ") || `none (${ended})`).join("; ")} |`] : [];
  }));
  return [
    "# Which skill each phrase starts", "",
    `**Package:** ${identity.package.name}@${identity.package.version}, files ${identity.package.hash}; skills ${identity.snapshot.version}.`,
    ...agents.map((agent) => `**${agent}:** ${identity.agents[agent].version}, ${identity.agents[agent].models.join(", ") || "model not recorded"}.`),
    `**Phrases:** ${phrases.length}, list ${identity.phrases_sha256.slice(0, 12)}, ${identity.runs} each; started ${identity.started}, ${identity.minutes} minutes.`, "",
    `| Skill | ${columns.map(({ agent, lang }) => `${agent}, ${lang}`).join(" | ")} |`, `|---|${columns.map(() => "---|").join("")}`, ...rows,
    `| **All** | ${columns.map(({ agent, lang }) => cell(of(agent, ({ id }) => language.get(id) === lang))).join(" | ")} |`, "",
    "## Phrases that started another skill, or none", "",
    ...(missed.length ? ["| Phrase | Should start | Agent | Started |", "|---|---|---|---|", ...missed] : ["None."]), "",
  ].join("\n");
}

export async function main(argv) {
  const a = parseArgs(argv);
  const out = resolve(a.out);
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} is not empty: a run writes into a new folder`);
  const text = readFileSync(PHRASES, "utf8");
  const phrases = phrasesOf(JSON.parse(text)).filter(({ starts }) => !a.skills || a.skills.includes(starts));
  if (!phrases.length) throw new Error(`no phrase starts ${a.skills.join(", ")}`);
  mkdirSync(out, { recursive: true });
  const say = (line) => { console.error(line); appendFileSync(join(out, "run.log"), `${new Date().toISOString()} ${line}\n`); };
  keepAwake();
  const started = new Date();
  const pkg = installPackage(out, a.package);
  const known = readdirSync(join(pkg.installed, ".agents", "skills"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name);
  buildReferenceWorld({ out, pkg, anchor: a.anchor, say, change: ({ home }) => finishSetup((args) => brainCli(out, home, args)) });
  const checked = await checkLogins({ agents: a.agents, folders: a.folders, out });
  if (!checked.ok) throw new Error(checked.message);
  const results = await askAll({ out, phrases, agents: a.agents, runs: a.runs, jobs: a.jobs, login: checked.login, bins: checked.bins, known, timeoutMs: a.timeout * 1000, say });
  const models = (agent) => [...new Set(results.filter((one) => one.agent === agent).flatMap((one) => one.models))];
  const { name } = JSON.parse(readFileSync(join(pkg.installed, "package.json"), "utf8"));
  const identity = {
    package: { name, ...pkg.package, hash: packageHash(join(out, "package", pkg.package.file)) }, snapshot: pkg.snapshot, skills: known,
    agents: Object.fromEntries(a.agents.map((agent) => [agent, { version: checked.versions[agent], models: models(agent) }])),
    phrases_sha256: createHash("sha256").update(text).digest("hex"), runs: a.runs, anchor: a.anchor, started: started.toISOString(), minutes: Math.round((Date.now() - started) / 60_000),
  };
  const kept = { identity, results };
  writeFileSync(join(out, "results.json"), `${JSON.stringify(kept, null, 2)}\n`);
  const table = render({ ...kept, phrases });
  writeFileSync(join(out, "results.md"), table);
  console.log(table);
  return results.some(({ ended }) => ended === "not run") ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { console.error(e.message); process.exitCode = 2; });
