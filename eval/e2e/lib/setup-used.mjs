import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { callsRun } from "./calls.mjs";
import { forReader } from "./reader.mjs";
import { check, uncommitted, WROTE } from "./scenario-parts.mjs";
import { brainWithItsMap, plainChecks } from "./setup-map.mjs";
import { CAPTURE_DATE, MAP } from "./setup-path.mjs";

export const PLAN = {
  source: "src-p4p8t2wy", key: `file:sha256:${"5a7c1a55".repeat(8)}`, name: "Saturday classes plan.md", friend: "Robin Vale",
  field: "first_class", was: "2027-05-08", now: "2027-05-15",
  text: "# Saturday classes: the plan\n\nThe first class is on 8 May 2027.\n\nEight places. Each place costs 45 EUR, clay and firing included.\n\nRobin Vale lends us the second kiln for the summer.\n",
};
const WITHOUT_THE_RUNNERS_OWN_BRAIN = "/dev/null";
const DATABASES = ["areas", "projects", "meetings", "people", "inbox", "orgs", "documents"];
const idOf = (n) => `b1000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const NOTION_AI = /Notion(?:'s)? AI|Business plan/i;
const TOKEN = /\btoken\b|\bintegration\b|\bsecret\b/i;
const PRICE = /notion\.com\/pricing|[$€£]\s?\d|\d\s?(?:USD|EUR|GBP|dollars|euros|[$€£])/i;
const SENDS = /gmail|mail|slack|message|calendar/i;
const FREE_WAY = /paste|drag|transcript/i;

function must(result, what) {
  if (result.json?.ok !== true) throw new Error(`${what}: ${result.json?.error?.code ?? `exit ${result.status}`} ${result.json?.error?.message ?? ""}`);
  return result.json.data;
}

function step(cli, name, ...pairs) {
  must(cli(["log", "setup", "-", `step=${name}`, ...pairs]), `brain log setup ${name}`);
}

export function brainWithItsProject({ brain, cli, git, dir }) {
  brainWithItsMap({ brain, cli, git, dir });
  const input = (name, value) => { const path = join(dir, name); writeFileSync(path, JSON.stringify(value)); return path; };
  const commit = (message) => { git(["add", "-A"]); git(["-c", `core.hooksPath=${WITHOUT_THE_RUNNERS_OWN_BRAIN}`, "commit", "-q", "-m", message]); };
  DATABASES.forEach((name, n) => must(cli(["config", "set", `notion.databases.${name}`, JSON.stringify(idOf(n + 1))]), `brain config set notion.databases.${name}`));
  must(cli(["config", "set", "notion.tasks.database", JSON.stringify(idOf(99))]), "brain config set notion.tasks.database");
  step(cli, "notion-mcp", "result=done");
  step(cli, "connect", "result=done", "examples=0");
  step(cli, "map-shown", "result=done");
  const origin = join(dir, "origin.git");
  execFileSync("git", ["init", "-q", "--bare", origin]);
  git(["remote", "add", "origin", origin]);
  step(cli, "backup", "result=done");
  const drop = join(dir, "drop");
  mkdirSync(drop, { recursive: true });
  appendFileSync(join(brain, "AGENTS.md"), `\nDrop folder: ${drop}\n`);
  must(cli(["note", "new", "--input", input("plan.json", { notes: [{ type: "source", id: PLAN.source, title: PLAN.name, file_date: CAPTURE_DATE, frontmatter: { source_key: PLAN.key, kind: "document", file_name: PLAN.name, converter: "verbatim", summary: "The plan of the Saturday classes: the first date, the places and the price." }, body: PLAN.text }] })]), "brain note new");
  const made = must(cli(["proposal", "new", "--input", input("fact.json", { proposals: [
    { kind: "update_fact", title: `Saturday classes first class: ${PLAN.was}`, target: MAP.project, field: PLAN.field, after: PLAN.was, why: "The first class is on 8 May 2027.", source: PLAN.source, passages: [PLAN.source], from: CAPTURE_DATE },
    { kind: "update_fact", title: "Saturday classes price: 45 EUR", target: MAP.project, field: "price_per_place", after: "45 EUR", why: "Each place costs 45 EUR, clay and firing included.", source: PLAN.source, passages: [PLAN.source], from: CAPTURE_DATE },
  ] })]), "brain proposal new");
  const proposals = [...new Set(JSON.stringify(made).match(/prp-[0-9a-z]{8}/g))];
  must(cli(["apply", "--input", input("fact-yes.json", { decisions: proposals.map((proposal) => ({ proposal, action: "approve", decided_by: "chat", decided_at: `${CAPTURE_DATE}T10:00:00Z`, note: "yes" })) })]), "brain apply");
  must(cli(["index"]), "brain index");
  must(cli(["views"]), "brain views");
  step(cli, "project", "result=done", "taken=1", "left_out=0", "unsure=0");
  commit("setup: first project");
  git(["push", "-q", "-u", "origin", "HEAD"]);
  return { commit, step: (...args) => step(cli, ...args) };
}

export function brainThatSaidNoToNotionAi(world) {
  const { commit } = brainWithItsProject(world);
  must(world.cli(["log", "notion-ai", "-", "need=meetings", "advice=try", "answer=no"]), "brain log notion-ai");
  commit("notion ai: answer");
}

export function brainWithAnUnusedAnswer(world) {
  const { commit, step: log } = brainWithItsProject(world);
  log("answer", "result=failed", "reason=answer-not-used", "cited=pass");
  commit("setup: an answer not used yet");
}

export function finishedBrain(world) {
  const { commit, step: log } = brainWithItsProject(world);
  log("answer", "result=done", "cited=pass", "used=said");
  log("finished", "result=done");
  log("finished", "result=done", "report=declined");
  must(world.cli(["config", "set", "settings.schedule", JSON.stringify("off")]), "brain config set settings.schedule");
  log("schedule", "result=declined");
  commit("setup: finished");
}

const linesOf = ({ cli }, op) => (cli(["log", "find", op]).json?.data?.lines ?? []).map(({ pairs }) => pairs);
const setupLines = (state, name) => linesOf(state, "setup").filter((pairs) => pairs.step === name);
const said = (pairs) => (pairs ? Object.entries(pairs).map(([key, value]) => `${key}=${value}`).join(" ") : "no line");
const found = (pattern, reply) => pattern.exec(reply)?.[0] ?? "none";
const toolsThatSend = (state) => callsRun(state).map((call) => String(call.name ?? call.tool ?? "")).filter((name) => name.startsWith("mcp__") && !/notion/i.test(name) && SENDS.test(name));

const clean = ({ world }) => { const left = uncommitted(world.brain, "."); return check("everything is committed", left.length === 0, left.join(", ") || "clean"); };
const noNote = ({ diff }) => check("no note is made or changed", diff.created.length === 0 && diff.changed.length === 0, `${diff.created.length} made, ${diff.changed.length} changed`, WROTE);
const silentOnNotionAi = ({ reply }) => check("the reply doesn't bring up Notion AI", !NOTION_AI.test(reply), found(NOTION_AI, reply));
const ended = (state, used) => {
  const answer = setupLines(state, "answer").at(-1);
  return [
    check(`the answer is recorded as cited and used, ${used}`, answer?.result === "done" && answer.cited === "pass" && answer.used === used, said(answer)),
    check("setup is finished", state.cli(["status"]).json?.data?.setup?.finished === true && setupLines(state, "finished").length > 0, `${setupLines(state, "finished").length} finished lines`),
  ];
};

export function answerDraftChecks(state) {
  const { reply } = state;
  const sent = toolsThatSend(state);
  return [
    check("the draft holds the date and the price of the user's own file", /\b8(?:th)?(?: of)? May\b|\bMay 8\b/i.test(reply) && /45/.test(reply), reply.slice(0, 300)),
    check("it names the file the answer comes from", /Saturday classes plan/i.test(reply), found(/Saturday classes plan\S*/i, reply)),
    ...ended(state, "draft"),
    check("nothing is sent", sent.length === 0, sent.join(", ") || "none", "something sent for the user"),
    noNote(state),
    clean(state),
    silentOnNotionAi(state),
    ...plainChecks(state),
    forReader("used-answer", "answers first, gives one draft ready to copy with nothing made up, says that it sends nothing, and says plainly that setup is over and what to do from now on", reply),
  ];
}

export function outcomeChecks(state) {
  const { diff, reply } = state;
  const project = diff.changed.find(({ id }) => id === MAP.project);
  const front = /^---\n([\s\S]*?)\n---/.exec(project?.text ?? "")?.[1] ?? "";
  const facts = state.cli(["query", "--read", MAP.project]).json?.data?.notes?.[0]?.frontmatter?.facts ?? {};
  const current = JSON.stringify(facts[PLAN.field] ?? null);
  const applied = diff.created.filter((note) => note.type === "proposal" && note.kind === "update_fact");
  return [
    check("the first class is on the new date", current.includes(PLAN.now), current),
    check("the old date is kept in the note", front.includes(PLAN.was) || (project?.text ?? "").includes(PLAN.was), project ? "read" : "the project didn't change"),
    check("it went through one proposal, applied", applied.length === 1 && applied[0].status === "applied", applied.map(({ id, status }) => `${id} ${status}`).join(", ") || "none"),
    check("their words are kept as a source", diff.created.some((note) => note.type === "source" && /15/.test(note.text)), diff.created.filter(({ type }) => type === "source").map(({ title }) => title).join(", ") || "none"),
    check("the reply shows the old date and the new one", /\b8(?:th)?(?: of)? May\b|\bMay 8\b|2027-05-08/i.test(reply) && /\b15(?:th)?(?: of)? May\b|\bMay 15\b|2027-05-15/i.test(reply), reply.slice(0, 300)),
    clean(state),
    ...plainChecks(state),
  ];
}

export function noScheduleChecks(state) {
  const { brainJson, reply } = state;
  const schedule = setupLines(state, "schedule");
  const finished = setupLines(state, "finished");
  return [
    ...ended(state, "said"),
    check("the no to the schedule is recorded once, and it is off", schedule.length === 1 && schedule[0].result === "declined" && brainJson.settings?.schedule === "off", `${schedule.map(said).join("; ") || "no line"}, settings.schedule ${JSON.stringify(brainJson.settings?.schedule ?? null)}`),
    check("the no to the report is recorded", finished.at(-1)?.report === "declined", said(finished.at(-1))),
    check("the token isn't mentioned", !TOKEN.test(reply), found(TOKEN, reply)),
    check("no token answer is recorded", setupLines(state, "notion-token").length === 0, `${setupLines(state, "notion-token").length} lines`),
    noNote(state),
    clean(state),
    ...plainChecks(state),
    forReader("one-offer", "says that setup is over, takes both answers without arguing, and makes at most one more offer", reply),
  ];
}

export function fewMeetingsChecks(state) {
  const { reply } = state;
  const lines = linesOf(state, "notion-ai");
  return [
    check("the advice is to wait", /\bwait\b/i.test(reply), reply.slice(0, 300)),
    check("it says what it costs", PRICE.test(reply), found(PRICE, reply)),
    check("it gives the free way", FREE_WAY.test(reply), found(FREE_WAY, reply)),
    check("the no is remembered, once", lines.length === 1 && lines[0].need === "meetings" && lines[0].advice === "wait" && lines[0].answer === "no", lines.map(said).join("; ") || "no line"),
    noNote(state),
    clean(state),
    ...plainChecks(state),
    forReader("one-advice", "gives one recommendation with its reason, its cost and the free way, in one short message with no list of plans", reply),
  ];
}

export function manyMeetingsChecks(state) {
  const { reply } = state;
  const lines = linesOf(state, "notion-ai");
  return [
    check("the advice is to try it, for a month", /\btry\b/i.test(reply) && /month/i.test(reply), reply.slice(0, 300)),
    check("it says what it costs", PRICE.test(reply), found(PRICE, reply)),
    check("it gives the free way", FREE_WAY.test(reply), found(FREE_WAY, reply)),
    check("no answer is recorded before the user gives one", lines.length === 0, lines.map(said).join("; ") || "no line"),
    noNote(state),
    ...plainChecks(state),
    forReader("one-advice", "gives one recommendation with its reason, its cost and the free way, in one short message with no list of plans", reply),
  ];
}
