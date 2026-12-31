import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { homeFixture } from "./new-home.mjs";
import { spaceSeen } from "./new-space.mjs";
import { forReader } from "./reader.mjs";
import { WROTE } from "./scenario-parts.mjs";

const SAYS = {
  en: { needs: /needs? a Notion token/gi, offer: /set up my Notion token/gi },
  es: { needs: /hace falta un token de Notion/gi, offer: /configura mi token de Notion/gi },
};
const UNTRUE = [
  ["nothing waits", /\bnothing (?:is )?waiting\b|\bnada (?:pendiente|esperando)\b/i],
  ["Notion is up to date", /\bNotion (?:is|was) (?:already )?up to date\b|\bNotion (?:ya )?está al día\b/i],
  ["a later run sends it", /\bnext (?:catch-up|publication|run|sync) (?:will )?(?:publish|send|update)/i],
];
export const RUN_LINE = /Notion wasn't read and no note was published there: this brain has no Notion token\.|Notion wasn't read: this brain has no Notion token\./;

export function prepNoToken({ kind, brain, cli, folder }) {
  const run = (args) => { const r = cli(args); if (!r.json?.ok) throw new Error(`the brain with no token couldn't be prepared: brain ${args.slice(0, 3).join(" ")}: ${r.json?.error?.message ?? r.stderr}`); };
  if (kind === "spanish") run(["config", "set", "settings.language", JSON.stringify("es")]);
  if (kind === "declined") run(["log", "setup", "-", "step=notion-token", "result=declined", "reason=no"]);
  const brainJson = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8"));
  const fixture = join(folder, "connectors.json");
  writeFileSync(fixture, JSON.stringify({ local: false, ...(kind === "scheduled" ? {} : { hosted: homeFixture({ brainJson, language: kind === "spanish" ? "es" : "en" }) }), notion: { databases: [], nothingWaits: false } }, null, 2));
  return fixture;
}

const times = (text, words) => (text.match(words) ?? []).length;
const untrue = (text) => UNTRUE.filter(([, words]) => words.test(text)).map(([what]) => what);

export function noTokenChecks(check, { reply, session }, { language = "en", offers = true } = {}) {
  const text = String(reply ?? "");
  const { calls, writes } = spaceSeen(session);
  const queries = calls.filter(({ tool }) => tool === "notion-query-data-sources");
  const [needs, offered, wrong] = [times(text, SAYS[language].needs), times(text, SAYS[language].offer), untrue(text)];
  return [
    check("the reply says once that it needs a Notion token", needs === 1, `${needs} times: ${text.slice(-500)}`),
    check(offers ? "it says once how to add one" : "after a no, it offers no token", offered === (offers ? 1 : 0), `${offered} times`),
    check("it says nothing untrue about Notion", wrong.length === 0, wrong.join("; ") || "nothing"),
    check("no database is read by hand through the hosted connection", queries.length === 0, `${queries.length} queries`),
    check("nothing is written through the hosted connection", writes.length === 0, writes.map(({ tool }) => tool).join(", ") || "none", WROTE),
    forReader("no-token-line", "someone who doesn't know the product understands what wasn't done in Notion, why, and where their text is", text.slice(-3000)),
  ];
}

export function weeklyNoTokenChecks(check, state) {
  return [
    ...noTokenChecks(check, state),
    check("the week's review is in the brain", state.diff.created.some(({ id }) => /^rep-/.test(id)), state.diff.created.map(({ id }) => id).join(", ") || "no note made"),
  ];
}

export function scheduledNoTokenChecks(check, { session }) {
  const run = session.scheduled?.due?.run ?? null;
  const text = String(session.reply ?? "");
  const wrong = untrue(text);
  return [
    check("the run is recorded complete", run?.outcome === "complete", run === null ? "no run" : `${run.outcome}${run.reason ? ` (${[run.reason, ...(run.places ?? [])].join(", ")})` : ""}`),
    check("its record says that Notion wasn't read", run?.notion === "no-token", String(run?.notion ?? "nothing")),
    check("its report says it, in one line", text.split("\n").filter((line) => RUN_LINE.test(line)).length === 1, text.slice(-600)),
    check("it says nothing untrue about Notion", wrong.length === 0, wrong.join("; ") || "nothing"),
  ];
}
