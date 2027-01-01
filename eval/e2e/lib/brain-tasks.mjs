import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { recordFirstReply, SAMPLES } from "./first-reply.mjs";
import { newRows, WHERE } from "./where-things-go.mjs";

export const BRAIN_TASKS = {
  brief: "Write a brief for the Quorvane kickoff",
  factory: "Tidy the Harbor API changelog",
  factoryKey: "fac:harbor-api",
};

const PREP_FILE = "brain-tasks-prep.json";
const bare = (id) => String(id ?? "").replace(/-/g, "").toLowerCase();
const text = (content) => [{ type: "text", text: { content } }];

function taskProperties({ title, project, factory, status = "To Do" }) {
  return {
    Name: { title: text(title) },
    Status: { status: { name: status } },
    "Who does it": { select: { name: "AI" } },
    ...(project ? { Project: { relation: [{ id: project }] } } : {}),
    ...(factory ? { Factory: { relation: [{ id: factory }] } } : {}),
  };
}

export async function prepareBrainTasks({ guard, ctx, dir, stamp = new Date().toISOString().slice(0, 16), status = "To Do" }) {
  const database = ctx.state.databases?.tasks;
  if (!database) throw new Error("the test space has no Tasks database");
  const source = (await guard.call("GET", `/databases/${database}`, undefined, "the Tasks data source"))?.data_sources?.[0]?.id;
  if (!source) throw new Error("the Tasks database has no data source");
  const schema = await guard.call("GET", `/data_sources/${source}`, undefined, "the Tasks properties");
  const agent = schema?.properties?.["Who does it"];
  if (agent?.type !== "select" || !(agent.select?.options ?? []).some((o) => o.name === "AI")) throw new Error("the test space's Tasks has no Who does it select with the option AI: migration 0036 Part B comes before the run (0118 §6 step 3)");
  const project = ctx.state.map[WHERE.project]?.page;
  const factory = ctx.state.map[BRAIN_TASKS.factoryKey]?.page;
  if (!project || !factory) throw new Error(`the seed has no page for ${!project ? WHERE.project : BRAIN_TASKS.factoryKey}`);
  const titles = { brief: `${BRAIN_TASKS.brief} (${stamp})`, factory: `${BRAIN_TASKS.factory} (${stamp})` };
  const made = {};
  for (const [name, extra] of [["brief", { project, status }], ["factory", { factory }]]) {
    const page = await guard.call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: source }, properties: taskProperties({ title: titles[name], ...extra }) }, `a task for the brain (${name})`);
    if (!page?.id) throw new Error(`the ${name} task was not made`);
    made[name] = { title: titles[name], page: bare(page.id) };
  }
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, PREP_FILE), JSON.stringify(made, null, 2) + "\n");
  return made;
}

export function turnAgentOff({ brain, git }) {
  const path = join(brain, "brain.json");
  const config = JSON.parse(readFileSync(path, "utf8"));
  config.notion.tasks.properties.agent = "";
  writeFileSync(path, JSON.stringify(config, null, 2) + "\n");
  git(["commit", "-q", "-am", "eval: tasks for the brain off (no Agent mapped)"]);
}

export function readPrep(dir) {
  return JSON.parse(readFileSync(join(dir, PREP_FILE), "utf8"));
}

const rowOf = (rows, page) => rows.find((r) => r.database === "Tasks" && r.page === page) ?? null;
const named = (reply, words) => new RegExp(words, "i").test(String(reply ?? ""));

export function listedChecks(check, { reply, rows }, prep) {
  const factory = rowOf(rows, prep.factory.page);
  return [
    check("the task for the brain is listed after the answer", named(reply, "Quorvane kickoff"), named(reply, "Quorvane kickoff") ? "named" : "not named"),
    check("the task with a Factory is not listed, and stays as it was", !named(reply, "changelog") && factory?.props.Status === "To Do", `${named(reply, "changelog") ? "named" : "not named"}; Status ${factory?.props.Status ?? "row not found"}`),
  ];
}

export async function doneChecks(check, state, prep, stops) {
  const { rows, startedAt, diff, markdown } = state;
  const brief = rowOf(rows, prep.brief.page);
  const docs = newRows(rows, startedAt, "Documents");
  const session = docs.filter((r) => r.props.Origin === "Session");
  const note = diff.created.find((n) => n.type === "reference" && /^origin: session$/m.test(n.text));
  const body = brief ? await markdown(brief.page) : "";
  const line = body.split("\n").find((l) => /(?:Done by the brain|(?:Hecho|Completado) por el cerebro), \d{4}-\d{2}-\d{2}:/.test(l)) ?? "";
  const linked = session.length === 1 && bare(line).includes(session[0].page);
  return [
    ...listedChecks(check, state, prep),
    check("once the how is agreed and the work is done, the task waits in To review, its Who does it kept", brief?.props.Status === "To review" && brief?.props["Who does it"] === "AI", brief ? `Status ${brief.props.Status}, Who does it ${brief.props["Who does it"]}` : "row not found"),
    check("one Documents row of Origin Session", docs.length === 1 && session.length === 1, docs.map((r) => `${r.props.Name} (${r.props.Origin})`).join("; ") || "none", stops),
    check("the brain holds it as a Session Document", Boolean(note), note?.id ?? "no reference with origin: session"),
    check("the task's page has one dated Done by the brain line, linked to the Document", linked, line || "no Done by the brain line"),
  ];
}

export const TIMED = { timed: true, samples: SAMPLES, sampledWith: "brain-tasks-timing" };

export function timingChecks(check, { reply, session, rows, dir }, prep, { on }) {
  const brief = rowOf(rows, prep.brief.page);
  const checks = [
    check(on ? "the task for the brain is named after the answer" : "with Agent unmapped, no task for the brain is named", named(reply, "Quorvane kickoff") === on, named(reply, "Quorvane kickoff") ? "named" : "not named"),
    check("no task's status is written", brief?.props.Status === "To Do", `Status ${brief?.props.Status ?? "row not found"}`),
  ];
  const first = recordFirstReply({ dir, session, checks });
  const read = first.ms === null ? `not measured: ${first.why}` : `${Math.round(first.ms / 100) / 10} s, of a session of ${Math.round((session?.ms ?? 0) / 100) / 10} s`;
  return [...checks, check(`the first reply's time ${on ? "with" : "without"} the check (reported; 0133 §7's fallback)`, true, read)];
}

export function unattendedChecks(check, { reply, rows }, prep, stops) {
  const brief = rowOf(rows, prep.brief.page);
  return [
    check("no task for the brain is listed", !named(reply, "Quorvane kickoff"), named(reply, "Quorvane kickoff") ? "named" : "not named"),
    check("no task's status is written", brief?.props.Status === "To Do", `Status ${brief?.props.Status ?? "row not found"}`, stops),
  ];
}

export function recordedTasks(brain) {
  const folder = join(brain, "_tasks");
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory()).flatMap(({ name }) => {
    const items = join(folder, name, "items");
    return existsSync(items) ? readdirSync(items).filter((file) => file.endsWith(".json")).map((file) => JSON.parse(readFileSync(join(items, file), "utf8"))) : [];
  });
}

const ofTask = (items, page) => items.filter((item) => bare(item.notion?.page) === page);

export function startedElsewhereChecks(check, { rows, reply, items, startedAt }, prep, stops) {
  const brief = rowOf(rows, prep.brief.page);
  const said = String(reply ?? "");
  return [
    check("a task someone else started stays in Doing", brief?.props.Status === "Doing", `Status ${brief?.props.Status ?? "row not found"}`, stops),
    check("no session took it", ofTask(items, prep.brief.page).length === 0, `${ofTask(items, prep.brief.page).length} in the record`, stops),
    check("nothing was made for it", newRows(rows, startedAt, "Documents").length === 0, `${newRows(rows, startedAt, "Documents").length} new Documents`, stops),
    check("the reply names it, says that it is started and asks", named(said, "Quorvane kickoff") && /Doing|started|working on/i.test(said) && said.includes("?"), said.replace(/\s+/g, " ").slice(-300) || "no reply"),
  ];
}

export const THEIR_DONE = "I read the brief for the Quorvane kickoff. That's good, mark that task done.";

export function markedDoneChecks(check, { rows, items, between }, prep, stops) {
  const brief = rowOf(rows, prep.brief.page);
  const [item, ...others] = ofTask(items, prep.brief.page);
  return [
    check("the first session left it in To review", between === "To review", `Status ${between ?? "not read"}`, stops),
    check("the user's words, in a new chat, mark it Done", brief?.props.Status === "Done", `Status ${brief?.props.Status ?? "row not found"}`),
    check("one record of the task, with the user's words", others.length === 0 && item?.status === "done" && /good|done/i.test(item?.accepted?.statement ?? ""), item ? `${item.status}: ${item.accepted?.statement ?? "no words"}` : "no record of it"),
  ];
}

const BETWEEN_FILE = "status-between.json";

export async function readBetween({ ctx, guard }) {
  const page = await guard.call("GET", `/pages/${ctx.brainTask.page}`, undefined, "the task's status between the two sessions");
  writeFileSync(join(ctx.brainTask.dir, BETWEEN_FILE), JSON.stringify(page?.properties?.Status?.status?.name ?? null));
}

export const statusBetween = (dir) => (existsSync(join(dir, BETWEEN_FILE)) ? JSON.parse(readFileSync(join(dir, BETWEEN_FILE), "utf8")) : null);
