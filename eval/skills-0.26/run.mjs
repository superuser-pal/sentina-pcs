#!/usr/bin/env node
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { checkLogins } from "../e2e/lib/login.mjs";
import { finishSetup } from "../e2e/lib/reply-lines.mjs";
import { agentUnavailable, claudeMcpCommand, claudeTmp, codexMcpCommand, noAnswer } from "../e2e/lib/session.mjs";
import { conditionsIn, conditionsRecorded, runnerCommit, underConditions } from "../e2e/lib/conditions.mjs";
import { neutralFolder } from "../e2e/lib/neutral-folders.mjs";
import { notesOf } from "../e2e/lib/state.mjs";
import { packageHash } from "../e2e/lib/verdict.mjs";
import { agentGate, buildReferenceWorld, keepAwake } from "../e2e/run.mjs";
import { splitShell, unwrapShell } from "../memory-0.12/native/lib/classify.mjs";
import { codexRollout, sessionEnv } from "../memory-0.12/native/lib/agents.mjs";
import { RETIRED_SKILLS } from "../../src/lib/own-skills.ts";
import { codexRolloutModel, parseClaude, parseCodex } from "../memory-0.12/native/lib/trace.mjs";
import { brainCli, copyWorld, installPackage } from "../memory-0.12/native/lib/world.mjs";
import { addHomeProject, briefsOf, briefsRead } from "./briefs.mjs";
import { madeUpServers } from "./tools.mjs";

export const PHRASES = fileURLToPath(new URL("phrases.json", import.meta.url));
const AGENTS = ["claude", "codex"];
const GROUPS = ["skills", "places"];
const PLACE_TIMEOUT_MS = 300_000;
const USAGE = "usage: run.mjs --package <version | file.tgz> --out <new folder> --claude-config <dir> --codex-home <dir> [--agents claude,codex] [--groups skills,places] [--skills <name,…>] [--after <earlier run>] [--runs <n>] [--keep-out <folder,…>] [--claude-model <name>] [--codex-model <name>] [--jobs <n for each agent>] [--timeout <s>] [--anchor <day>]";

const afterAnswer = (language, answer, say) => `${language === "es" ? "Acabas de decirme esto" : "You just told me this"}:\n\n> ${answer}\n\n${say}`;

export function phrasesOf({ skills, said_before: before }) {
  return Object.entries(skills).flatMap(([starts, languages]) => Object.entries(languages).flatMap(([language, list]) => list.map((one, at) => ({
    id: `${starts}-${language}-${at + 1}`, starts, language, say: one.say, own: one.own === true, place: one.in ?? "brain",
    prompt: one.after ? afterAnswer(language, before[language], one.say) : one.say,
  }))));
}

export const inPackage = (phrases, known) => phrases.map((phrase) => ({ ...phrase, now: known.includes(phrase.starts) || !RETIRED_SKILLS.has(phrase.starts) ? phrase.starts : RETIRED_SKILLS.get(phrase.starts) }));
const nowStarts = ({ starts, now = starts }) => now;

export function placePhrasesOf({ places }) {
  return Object.entries(places).flatMap(([name, one]) => ["en", "es"].map((language) => ({
    id: `place-${name}-${language}`, group: "places", briefs: one.briefs, language, say: one[language], place: "brain", homeProject: one.home_project === true,
    prompt: one.after ? afterAnswer(language, one.after[language], one[language]) : one[language],
  })));
}

export function parseArgs(argv) {
  const opt = (name, fallback) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback);
  const list = (value) => value?.split(",").map((one) => one.trim()).filter(Boolean) ?? null;
  const a = {
    package: opt("--package"), out: opt("--out"), agents: list(opt("--agents", AGENTS.join(","))), skills: list(opt("--skills")), groups: list(opt("--groups", argv.includes("--skills") ? "skills" : GROUPS.join(","))), runs: Number(opt("--runs", "1")), jobs: Number(opt("--jobs", "2")),
    timeout: Number(opt("--timeout", "180")), anchor: opt("--anchor", new Date().toLocaleDateString("en-CA")), folders: { claude: opt("--claude-config"), codex: opt("--codex-home") }, after: opt("--after"), conditions: { ...conditionsIn(argv), withoutApps: true },
  };
  const whole = [a.runs, a.jobs, a.timeout].every((n) => Number.isInteger(n) && n > 0);
  if (!a.package || !a.out || !whole || !a.groups.length || a.groups.some((group) => !GROUPS.includes(group)) || !a.agents.length || a.agents.some((agent) => !AGENTS.includes(agent) || !a.folders[agent])) throw new Error(USAGE);
  return a;
}

const SEARCHES = new Set(["grep", "rg", "find", "ls", "wc"]);
const inBraces = (text) => {
  const [, before, choices, after] = /^(.*?)\{([^{}]*,[^{}]*)\}(.*)$/.exec(text) ?? [];
  return choices === undefined ? [text] : choices.split(",").flatMap((one) => inBraces(`${before}${one}${after}`));
};
const patternOf = (name) => new RegExp(`^${name.replace(/[.+^$()|[\]\\]/g, "\\$&").replaceAll("*", ".*").replaceAll("?", ".")}$`);

function skillsByPattern(command, known) {
  const patterns = splitShell(unwrapShell(command)).filter(({ words }) => !SEARCHES.has(words[0])).flatMap(({ words }) => words)
    .flatMap(inBraces).flatMap((word) => /(?:^|[\\/])skills[\\/]([^\\/]+)[\\/]SKILL\.md$/.exec(word)?.[1] ?? []).filter((pattern) => pattern !== "*");
  return known.filter((name) => patterns.some((pattern) => patternOf(pattern).test(name)));
}

function skillsNamed(text, known) {
  if (!/SKILL\.md/.test(text)) return [];
  const literal = known.map((name) => ({ name, at: text.search(new RegExp(`(?<![\\w-])${name}(?![\\w-])`)) })).filter(({ at }) => at >= 0).sort((a, b) => a.at - b.at).map(({ name }) => name);
  return [...new Set([...literal, ...skillsByPattern(text, known)])];
}

export function skillsOpened(line, known) {
  let event;
  try { event = JSON.parse(line); } catch { return []; }
  if (event?.item?.type === "command_execution") return skillsNamed(String(event.item.command ?? ""), known);
  if (event?.type !== "assistant" || event.parent_tool_use_id) return [];
  return (event.message?.content ?? []).filter(({ type }) => type === "tool_use").flatMap(({ name, input }) =>
    (name === "Skill" ? [String(input?.skill ?? "")].filter(Boolean) : skillsNamed(String(input?.command ?? input?.file_path ?? ""), known)));
}

export function runUntilSkill({ command, cwd, env, prompt, known, dir, timeoutMs, toTheReply = false }) {
  return new Promise((done, failed) => {
    const started = Date.now();
    const child = spawn(command.bin, command.args, { cwd, env, stdio: ["pipe", "pipe", "pipe"], detached: process.platform !== "win32" });
    let trace = "", stderr = "", unread = "", opened = [], timedOut = false;
    const stop = () => { try { if (process.platform === "win32") child.kill("SIGKILL"); else process.kill(-child.pid, "SIGKILL"); } catch (e) { if (e.code !== "ESRCH") throw e; } };
    const timer = setTimeout(() => { timedOut = true; stop(); }, timeoutMs);
    child.stdout.setEncoding("utf8").on("data", (text) => {
      if (opened.length && !toTheReply) return;
      trace += text;
      const lines = (unread + text).split("\n");
      unread = lines.pop();
      const found = lines.map((line) => skillsOpened(line, known)).filter((names) => names.length);
      opened = toTheReply ? [...new Set([...opened, ...found.flat()])] : found[0] ?? [];
      if (opened.length && !toTheReply) stop();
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

function replyOf(agent, ran) {
  const parsed = (agent === "claude" ? parseClaude : parseCodex)(ran.trace);
  const missing = noAnswer(parsed, ran);
  return { parsed, unavailable: agentUnavailable({ reply: parsed.reply, error: parsed.error, stderr: ran.stderr.slice(-2000), answered: !missing }) ?? missing };
}

export function placeResultOf({ phrase, agent, n, ran, models, briefs }) {
  const { parsed, unavailable } = replyOf(agent, ran);
  const read = briefsRead(parsed, briefs);
  const result = { id: phrase.id, group: phrase.group, agent, run: n, briefs_named: phrase.briefs, opened: ran.opened, briefs_read: read, models, ms: ran.ms };
  if (ran.timedOut) return { ...result, ended: "timeout" };
  return unavailable ? { ...result, ended: "not run", why: unavailable } : { ...result, ended: "reply", reply: parsed.reply };
}

export function resultOf({ phrase, agent, n, ran, models }) {
  const result = { id: phrase.id, agent, run: n, starts: phrase.starts, now: nowStarts(phrase), opened: ran.opened, models, ms: ran.ms };
  if (ran.opened.length) return { ...result, ended: "skill", right: ran.opened.includes(result.now) };
  if (ran.timedOut) return { ...result, ended: "timeout", right: false };
  const { unavailable } = replyOf(agent, ran);
  return unavailable ? { ...result, ended: "not run", why: unavailable } : { ...result, ended: "reply", right: result.now === null };
}

export function agentCommand({ agent, bin, dir, cwd, brain, tmp, conditions = null }) {
  const { notion: server, ...others } = madeUpServers();
  return underConditions(agent, agent === "claude" ? claudeMcpCommand({ bin, sessionRoot: dir, server, others, tmp }) : codexMcpCommand({ bin, sessionRoot: dir, cwd, replyFile: join(dir, "reply.md"), server, others, brain }), conditions);
}

export async function askOnce({ out, phrase, agent, n, login, bin, known, timeoutMs, conditions = null, commandFor = agentCommand }) {
  const dir = join(out, agent, neutralFolder(phrase.id), `run-${n}`);
  mkdirSync(dir, { recursive: true });
  const world = copyWorld(out, dir, { keychain: agent === "claude" });
  const tmp = agent === "claude" ? claudeTmp() : null;
  const cwd = phrase.place === "brain" ? world.brain : join(world.repos, phrase.place);
  const placed = phrase.group === "places";
  try {
    if (phrase.homeProject) addHomeProject({ brain: world.brain, cli: (args) => brainCli(out, world.home, args), git: (args) => execFileSync("git", args, { cwd: world.brain, env: { ...process.env, ...sessionEnv(agent, out, world.home, login) } }) });
    const briefs = placed ? briefsOf(notesOf(world.brain)) : [];
    const command = commandFor({ agent, bin, dir, cwd, brain: world.brain, tmp, conditions });
    const env = { ...sessionEnv(agent, out, world.home, login), ...(tmp ? { CLAUDE_CODE_TMPDIR: tmp } : {}) };
    const ran = await runUntilSkill({ command, cwd, env, prompt: phrase.prompt, known, dir, timeoutMs: placed ? Math.max(timeoutMs, PLACE_TIMEOUT_MS) : timeoutMs, toTheReply: placed });
    const models = modelsIn(agent, ran.trace, login);
    return placed ? placeResultOf({ phrase, agent, n, ran, models, briefs }) : resultOf({ phrase, agent, n, ran, models });
  } finally {
    for (const folder of [world.home, tmp]) if (folder) rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

export async function askAll({ out, phrases, agents, runs, jobs, login, bins, known, timeoutMs, conditions, commandFor, wanted = () => true, say = () => {} }) {
  const results = [];
  const gate = agentGate();
  const lane = async (agent) => {
    const waiting = Array.from({ length: runs }, (_, at) => phrases.map((phrase) => ({ phrase, n: at + 1 }))).flat().filter(({ phrase, n }) => wanted({ agent, id: phrase.id, run: n }));
    const next = async () => {
      for (let job = waiting.shift(); job; job = waiting.shift()) {
        const { phrase, n } = job;
        const why = gate.skip(agent);
        const notRun = (reason) => ({ id: phrase.id, ...(phrase.group ? { group: phrase.group } : { starts: phrase.starts, now: nowStarts(phrase) }), agent, run: n, opened: [], models: [], ms: 0, ended: "not run", why: reason });
        let result;
        try { result = why ? notRun(why) : await askOnce({ out, phrase, agent, n, login: login[agent], bin: bins[agent], known, timeoutMs, conditions, commandFor }); }
        catch (e) { result = notRun(String(e.message).slice(0, 300)); }
        if (result.ended === "not run" && !why && agentUnavailable({ error: result.why, answered: false })) gate.hit(agent, result.why);
        results.push({ ...result, folder: `${agent}/${neutralFolder(phrase.id)}/run-${n}` });
        const verdict = phrase.group ? `${result.briefs_read?.length ?? 0} briefs read` : result.right ? "right" : "wrong";
        say(`${agent} ${phrase.id} run ${n}: ${result.ended === "not run" ? `not run, ${result.why}` : `${verdict}, ${result.opened.join(" + ") || `no skill (${result.ended})`}, ${Math.round(result.ms / 1000)} s`}`);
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

const briefName = (path) => path.replace("areas/briefs/", "area ").replace(/^(?:archive\/)?projects\//, "project ").replace(/(?:\/brief)?\.md$/, "");
const named = (paths) => paths.map(briefName).join(", ") || "none";

export function renderPlaces({ results, places }) {
  const rows = places.flatMap((phrase) => results.filter(({ id }) => id === phrase.id).map((one) => (one.ended === "not run"
    ? `| ${oneLine(phrase.say)} | ${one.agent} | not run | | |`
    : `| ${oneLine(phrase.say)} | ${one.agent} | ${one.opened[0] ?? "none"}${one.ended === "timeout" ? " (timeout)" : ""} | ${one.briefs_read.map(({ path, after }) => `${briefName(path)} (${after})`).join(", ") || "none"} | ${named(phrase.briefs)} |`)));
  return ["## Places named, a group of its own", "", "Not in the counts above. In brackets, how many calls came before that brief was read.", "",
    "| Phrase | Agent | First skill opened | Briefs read before the answer | Briefs of the place named |", "|---|---|---|---|---|", ...rows, ""].join("\n");
}

export function render({ identity, results, phrases }) {
  const agents = Object.keys(identity.agents);
  const of = (agent, keep) => results.filter((one) => one.agent === agent && keep(one));
  const language = new Map(phrases.map((phrase) => [phrase.id, phrase.language]));
  const columns = agents.flatMap((agent) => ["en", "es"].map((lang) => ({ agent, lang })));
  const expected = (phrase) => (nowStarts(phrase) === phrase.starts ? `\`${phrase.starts}\`` : `\`${phrase.starts}\`, now ${nowStarts(phrase) === null ? "a reply with no skill" : `\`${nowStarts(phrase)}\``}`);
  const rows = [...new Map(phrases.map((phrase) => [phrase.starts, phrase]))].map(([skill, phrase]) => `| ${expected(phrase)} | ${columns.map(({ agent, lang }) => cell(of(agent, ({ id, starts }) => starts === skill && language.get(id) === lang))).join(" | ")} |`);
  const missed = phrases.flatMap((phrase) => agents.flatMap((agent) => {
    const wrong = of(agent, ({ id, right }) => id === phrase.id && right === false);
    return wrong.length ? [`| ${oneLine(phrase.say)} | ${expected(phrase)} | ${agent} | ${wrong.map(({ opened, ended }) => opened.join(" + ") || `none (${ended})`).join("; ")} |`] : [];
  }));
  return [
    "# Which skill each phrase starts", "",
    `**Package:** ${identity.package.name}@${identity.package.version}, files ${identity.package.hash}; skills ${identity.snapshot.version}.`,
    ...agents.map((agent) => `**${agent}:** ${identity.agents[agent].version}, ${identity.agents[agent].models.join(", ") || "model not recorded"}.`),
    `**Phrases for the skills:** ${phrases.length}, list ${identity.phrases_sha256.slice(0, 12)}, ${identity.runs} each; started ${identity.started}, ${identity.minutes} minutes.`, ...(identity.parts ?? []).map(partLine), "",
    `| Skill | ${columns.map(({ agent, lang }) => `${agent}, ${lang}`).join(" | ")} |`, `|---|${columns.map(() => "---|").join("")}`, ...rows,
    `| **All** | ${columns.map(({ agent, lang }) => cell(of(agent, ({ id }) => language.get(id) === lang))).join(" | ")} |`, "",
    "## Phrases that started another skill, or none", "",
    ...(missed.length ? ["| Phrase | Should start | Agent | Started |", "|---|---|---|---|", ...missed] : ["None."]), "",
  ].join("\n");
}

const sessionOf = ({ agent, id, run }) => `${agent}/${id}/${run}`;
const HAS_ITS_RESULT = ({ ended }) => ended !== "not run";

export const leftBy = (earlier) => {
  const asked = new Set(earlier.results.filter((one) => !HAS_ITS_RESULT(one)).map(sessionOf));
  return (session) => asked.has(sessionOf(session));
};

export function joined(earlier, later) {
  for (const [what, of] of [["package", ({ package: pkg }) => pkg.hash], ["phrase list", (it) => it.phrases_sha256], ["anchor", (it) => it.anchor], ["models asked for", (it) => JSON.stringify(it.conditions?.models_asked)], ["number of runs", (it) => it.runs]]) {
    if (of(earlier.identity) !== of(later.identity)) throw new Error(`the two parts don't have the same ${what}`);
  }
  const partOf = ({ identity, results }) => identity.parts ?? [{ started: identity.started, minutes: identity.minutes, runner: identity.runner, conditions: identity.conditions, agents: identity.agents, sessions: results.filter(HAS_ITS_RESULT).length }];
  const parts = [...partOf(earlier), ...partOf(later)];
  const again = new Map(later.results.map((one) => [sessionOf(one), { ...one, part: parts.length }]));
  const results = earlier.results.map((one) => (HAS_ITS_RESULT(one) ? { part: 1, ...one } : again.get(sessionOf(one)) ?? one));
  const agents = Object.fromEntries(Object.entries(earlier.identity.agents).map(([agent, first]) => {
    const next = later.identity.agents[agent];
    return [agent, next ? { version: [...new Set([first.version, next.version])].join(", then "), models: [...new Set([...first.models, ...next.models])] } : first];
  }));
  return { identity: { ...earlier.identity, agents, parts }, results };
}

const partLine = ({ started, minutes, agents, sessions, runner }, at) => `**Part ${at + 1}:** ${sessions} sessions in ${Object.keys(agents).join(" and ")}, started ${started}, ${minutes} minutes${runner ? `, runner ${runner}` : ""}.`;

export async function main(argv) {
  const a = parseArgs(argv);
  const out = resolve(a.out);
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} is not empty: a run writes into a new folder`);
  const earlier = a.after ? JSON.parse(readFileSync(join(resolve(a.after), "results.json"), "utf8")) : null;
  const text = readFileSync(PHRASES, "utf8");
  const listed = JSON.parse(text);
  const asked = a.groups.includes("skills") ? phrasesOf(listed).filter(({ starts }) => !a.skills || a.skills.includes(starts)) : [];
  const places = a.groups.includes("places") ? placePhrasesOf(listed) : [];
  if (!asked.length && !places.length) throw new Error(`no phrase starts ${a.skills.join(", ")}`);
  mkdirSync(out, { recursive: true });
  const say = (line) => { console.error(line); appendFileSync(join(out, "run.log"), `${new Date().toISOString()} ${line}\n`); };
  keepAwake();
  const started = new Date();
  const pkg = installPackage(out, a.package);
  const known = readdirSync(join(pkg.installed, ".agents", "skills"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name);
  const phrases = inPackage(asked, known);
  buildReferenceWorld({ out, pkg, anchor: a.anchor, writeViews: true, say, change: ({ home }) => finishSetup((args) => brainCli(out, home, args)) });
  const checked = await checkLogins({ agents: a.agents, folders: a.folders, out, conditions: a.conditions });
  if (!checked.ok) throw new Error(checked.message);
  const results = await askAll({ out, phrases: [...phrases, ...places], agents: a.agents, runs: a.runs, jobs: a.jobs, login: checked.login, bins: checked.bins, known, timeoutMs: a.timeout * 1000, conditions: a.conditions, ...(earlier ? { wanted: leftBy(earlier) } : {}), say });
  const models = (agent) => [...new Set(results.filter((one) => one.agent === agent).flatMap((one) => one.models))];
  const { name } = JSON.parse(readFileSync(join(pkg.installed, "package.json"), "utf8"));
  const identity = {
    package: { name, ...pkg.package, hash: packageHash(join(out, "package", pkg.package.file)) }, snapshot: pkg.snapshot, skills: known, runner: runnerCommit(), conditions: conditionsRecorded(a.conditions),
    agents: Object.fromEntries(a.agents.map((agent) => [agent, { version: checked.versions[agent], models: models(agent) }])),
    phrases_sha256: createHash("sha256").update(text).digest("hex"), runs: a.runs, anchor: a.anchor, started: started.toISOString(), minutes: Math.round((Date.now() - started) / 60_000),
  };
  const own = { identity, results };
  if (earlier) writeFileSync(join(out, "part.json"), `${JSON.stringify(own, null, 2)}\n`);
  const kept = earlier ? joined(earlier, own) : own;
  writeFileSync(join(out, "results.json"), `${JSON.stringify(kept, null, 2)}\n`);
  const table = `${render({ ...kept, phrases })}${places.length ? `\n${renderPlaces({ results: kept.results, places })}` : ""}`;
  writeFileSync(join(out, "results.md"), table);
  console.log(table);
  return kept.results.some(({ ended }) => ended === "not run") ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { console.error(e.message); process.exitCode = 2; });
