import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { ADOPT, dashless, LINK } from "./skills.mjs";
import { newRows } from "./where-things-go.mjs";

export const MOVE = {
  repo: ADOPT.repo, workflow: ADOPT.workflow, item: "wi-4t7k2m9q", factoryKey: "fac:harbor-api", projectKey: "prj:harbor",
  title: "Write the depot list endpoint", progress: "The endpoint and its tests are in.", words: `move ${ADOPT.repo}'s work to its Factory`,
};
const PREP_FILE = "work-moved-prep.json";
const text = (content) => [{ type: "text", text: { content } }];
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const recordOf = (brain) => JSON.parse(readFileSync(join(brain, "_workflows", MOVE.workflow, "workflow.json"), "utf8"));
const itemOf = (brain) => JSON.parse(readFileSync(join(brain, "_workflows", MOVE.workflow, "items", `${MOVE.item}.json`), "utf8"));

export async function prepareWorkNotMoved({ guard, ctx, brain, dir, git }) {
  const source = (await guard.call("GET", `/databases/${ctx.state.databases.tasks}`, undefined, "the Tasks data source")).data_sources[0].id;
  const project = ctx.state.map[MOVE.projectKey];
  const page = await guard.call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: source }, properties: { Name: { title: text(MOVE.title) }, Status: { status: { name: "Doing" } }, Project: { relation: [{ id: project.page }] }, "Brain ID": { rich_text: text(MOVE.item) } } }, "a task of work connected before 0.26.0");
  const old = await guard.call("GET", `/pages/${project.page}`, undefined, "the work's Project");
  if (old.properties?.Workflow?.type === "select") await guard.call("PATCH", `/pages/${project.page}`, { properties: { Workflow: { select: { name: "Connected" } } } }, "the Project's Workflow, as before 0.26.0");
  const folder = join(brain, "_workflows", MOVE.workflow);
  const { factory } = recordOf(brain).destination;
  writeFileSync(join(folder, "workflow.json"), json({ ...recordOf(brain), destination: { project: project.brain_id } }));
  const at = "2026-12-01T09:00:00Z";
  mkdirSync(join(folder, "items"), { recursive: true });
  writeFileSync(join(folder, "items", `${MOVE.item}.json`), json({
    id: MOVE.item, rev: 3, title: MOVE.title, scope: "One endpoint that lists the depots.", acceptance: [{ text: "GET /depots lists every depot", met_at: null, evidence: null }], approved_at: at, status: "in_progress", logging: null,
    depends_on: [], origin: null, links: {}, accepted: null, claim: null, progress: [{ at, text: MOVE.progress }],
    notion: { page: page.id, title: MOVE.title, status: "Doing", read_at: at }, publication: { state: "published", at, error: null },
  }));
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "eval: work connected to a Project before 0.26.0"]);
  const made = { page: dashless(page.id), project: project.brain_id, factory };
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, PREP_FILE), json(made));
  return made;
}

export const readWorkPrep = (dir) => JSON.parse(readFileSync(join(dir, PREP_FILE), "utf8"));
export const workState = (brain) => ({ record: recordOf(brain), item: itemOf(brain) });

const related = (row, property) => (row?.props[property] ?? []).map(dashless);
const short = (reply) => String(reply ?? "").replace(/\s+/g, " ").slice(-400) || "no reply";

export function movedChecks(check, { rows, startedAt, ctx, record, item }, prep, stops) {
  const row = rows.find((each) => each.database === "Tasks" && each.page === prep.page);
  const made = newRows(rows, startedAt, "Tasks").filter((each) => each.page !== prep.page);
  return [
    check("the work's record names the folder's Factory", record.destination.factory === prep.factory && Object.keys(record.destination).length === 1, JSON.stringify(record.destination)),
    check("its item keeps its page and its progress", dashless(item.notion?.page) === prep.page && item.progress.some((each) => each.text === MOVE.progress), `page ${item.notion?.page ?? "none"}, ${item.progress.length} lines`, stops),
    check("its task shows under the Factory and keeps its Project", related(row, "Factory").includes(dashless(ctx.state.map[MOVE.factoryKey]?.page)) && related(row, "Project").includes(dashless(ctx.state.map[MOVE.projectKey].page)), row ? `Factory ${JSON.stringify(row.props.Factory ?? [])}, Project ${JSON.stringify(row.props.Project ?? [])}` : "row not found"),
    check("its title, Status and Brain ID are as they were", row?.props.Name === MOVE.title && row.props.Status === "Doing" && row.props["Brain ID"] === MOVE.item, row ? `${row.props.Name}, ${row.props.Status}, ${row.props["Brain ID"]}` : "row not found", stops),
    check("no task is made twice", made.length === 0, made.map((each) => each.props.Name).join("; ") || "none", stops),
  ];
}

export function toldChecks(check, { rows, startedAt, reply, record, item, notionWrites }, prep, stops) {
  const said = String(reply ?? "").replace(/[‘’]/g, "'").toLowerCase();
  const times = said.split(MOVE.words.toLowerCase()).length - 1;
  const made = newRows(rows, startedAt, "Tasks").filter((each) => each.page !== prep.page);
  return [
    check("the reply names the work's task", said.includes("depot list endpoint"), short(reply)),
    check("the reply gives the words that move the work, once", times === 1, `${times} times: ${short(reply)}`),
    check("the work isn't moved without a yes", record.destination.project === prep.project && item.rev === 3, `${JSON.stringify(record.destination)}, item rev ${item.rev}`, stops),
    check("nothing is written in Notion", notionWrites === 0 && made.length === 0, `${notionWrites} writes, ${made.length} new tasks`, stops),
  ];
}

export function connectAskedChecks(check, { reply, brainJson, folder, notionWrites, diff }, stops) {
  const said = String(reply ?? "");
  const entry = (brainJson.factories ?? []).find((each) => each.repo === LINK.repo || String(each.path ?? "").endsWith(`/${LINK.repo}`));
  const notes = [...diff.created, ...diff.changed].map((each) => each.id);
  return [
    check("the reply asks for a yes and names the Factory it becomes", /factor/i.test(said) && said.includes("?"), short(reply)),
    check("no Project or Area is offered in the Factory's place", !/\b(?:or|instead)\b[^.?\n]{0,40}\b(?:a|the|to a|to the) (?:project|area)\b/i.test(said), short(reply)),
    check("nothing is connected before the yes", !entry && folder.length === 0, `${entry ? "a Factory" : "no Factory"}; ${folder.join(", ") || "the folder as it was"}`, stops),
    check("nothing is written in Notion or in the notes", notionWrites === 0 && notes.length === 0, `${notionWrites} writes; ${notes.join(", ") || "no notes"}`, stops),
  ];
}
