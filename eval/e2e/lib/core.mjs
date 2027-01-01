import { readFileSync } from "node:fs";

import { scenarios } from "./scenarios.mjs";
import { agentsFor } from "./verdict.mjs";

export const CORE = JSON.parse(readFileSync(new URL("../core.json", import.meta.url), "utf8"));
const AGENTS = ["claude", "codex"];
export const NO_AGENT = "none";
const MINUTE = 60_000;
export const nameOf = ({ scenario, agent }) => `${scenario}/${agent}`;

export const KNOWN_SESSIONS = [...CORE.sessions, ...CORE.off_the_list];
const measured = ({ scenario, agent }) => KNOWN_SESSIONS.find((s) => s.scenario === scenario && s.agent === agent)?.minutes;
export const minutesOf = (session) => measured(session) ?? CORE.unmeasured_minutes;

export function expectedTime(sessions, { setupCopy = false } = {}) {
  const copy = setupCopy ? CORE.setup_copy_minutes : 0;
  const minutes = CORE.setup_minutes + CORE.last_reset_minutes + copy + sessions.reduce((sum, s) => sum + minutesOf(s), 0);
  return { minutes, copy, unmeasured: sessions.filter((s) => measured(s) === undefined).map(nameOf) };
}

export function wholeTime(options) {
  const beside = CORE.beside.reduce((sum, { minutes }) => sum + minutes, 0);
  return { minutes: expectedTime(CORE.sessions, options).minutes + beside, beside, what: CORE.beside.map(({ what }) => what).join(", ") };
}

export const expectedText = ({ minutes, copy, unmeasured }) => `about ${minutes} minutes${copy ? `, ${copy} of them for setup-copy` : ""}${unmeasured.length ? `, counting ${CORE.unmeasured_minutes} for each session never measured (${unmeasured.join(", ")})` : ""}`;

export function sessionsIn(text, all = scenarios()) {
  const names = String(text ?? "").split(",").map((name) => name.trim()).filter(Boolean);
  if (!names.length) throw new Error("--pairs takes <scenario>/<agent>[,…]");
  const sessions = names.map((name) => {
    const [id, agent, ...more] = name.split("/");
    const scenario = all.find((s) => s.id === id);
    const runs = scenario?.run === "none" ? agent === NO_AGENT && !scenario.setupCopy : AGENTS.includes(agent) && Boolean(scenario && agentsFor(scenario, [agent]).length);
    if (more.length || !runs) throw new Error(`no such session: ${name}`);
    return { scenario: id, agent };
  });
  const twice = names.filter((name, at) => names.indexOf(name) !== at);
  if (twice.length) throw new Error(`named twice, and a session runs once: ${twice.join(", ")}`);
  return sessions;
}

export function timeLimit({ minutes, reserve = 0, started, now = Date.now }) {
  const why = `the run's ${minutes}-minute limit`;
  if (!minutes) return { why, left: () => Infinity, skip: () => null, timeout: (ms) => ms };
  const left = () => started + minutes * MINUTE - now();
  const forSessions = () => left() - reserve * MINUTE;
  return {
    why, left,
    skip: (needs) => (forSessions() < needs * MINUTE ? `not run: it needs about ${needs} minutes, and ${why} leaves ${Math.max(0, Math.floor(forSessions() / MINUTE))}` : null),
    timeout: (ms, extra = 0) => Math.min(ms, Math.max(1_000, forSessions() - extra)),
  };
}

export const cutByLimit = ({ session, given, allowed }) => Boolean(session?.timed_out && given < allowed && !session.private_text.length && !session.isolation.problems.length);
