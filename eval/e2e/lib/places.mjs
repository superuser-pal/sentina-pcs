import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { LINK } from "./skills.mjs";
import { speak } from "./spanish.mjs";
import { front } from "./weekly-tick.mjs";
import { WHERE } from "./where-things-go.mjs";

export const PLACES = {
  sure: { database: "Tasks", title: "Send Kessel the depot list", project: true },
  placed: { database: "Tasks", title: "Renew the studio's fire certificate" },
  left: { database: "Tasks", title: "Read about noise rules for depots" },
  unanswered: { database: "Projects", title: "Studio move to the harbor" },
  goal: { database: "Goals", title: "Speak at one freight conference" },
};
export const ANSWERED = `My answers, given ahead because I can't reply: show me the question about what has no place as you would ask it. In it, "${PLACES.placed.title}" goes in ${LINK.areaTitle}, and leave "${PLACES.left.title}" as it is. I don't answer about anything else in it now: it waits for the next catch-up. Go ahead with the rest of the batch as you recommend.`;
export const SAID = {
  en: "What has no place? Show me all of it, not only the first ten.",
  es: "¿Qué no tiene lugar? Enséñamelo todo, no solo lo primero.",
};

const PREP_FILE = "places-prep.json";
const STORE = "_assistant/places.json";
const bare = (id) => String(id ?? "").replace(/-/g, "").toLowerCase();
const rich = (content) => [{ type: "text", text: { content } }];

async function sourceOf(guard, ctx, database) {
  const id = ctx.state.databases?.[database.toLowerCase()];
  if (!id) throw new Error(`the test space has no ${database} database`);
  const source = (await guard.call("GET", `/databases/${id}`, undefined, `the ${database} data source`))?.data_sources?.[0]?.id;
  if (!source) throw new Error(`the ${database} database has no data source`);
  return source;
}

const noteAt = (brain, notes, id) => (notes[id] ? readFileSync(join(brain, notes[id].path), "utf8") : "");

export async function preparePlaces({ brain, guard, ctx, dir, cli, git, notes, language = "en" }) {
  const project = ctx.state.map[WHERE.project];
  if (!project?.page) throw new Error(`the seed has no page for ${WHERE.project}`);
  const projectArea = front(noteAt(brain, notes, project.brain_id), "area");
  const pageOf = (area) => bare(front(noteAt(brain, notes, area), "notion"));
  const areas = { sure: pageOf(projectArea), placed: pageOf(LINK.area) };
  if (!areas.sure || !areas.placed) throw new Error("the project's Area or the answer's Area has no page");
  const made = {};
  for (const [name, spec] of Object.entries(PLACES)) {
    const source = await sourceOf(guard, ctx, spec.database);
    const properties = { Name: { title: rich(spec.title) }, ...(spec.project ? { Project: { relation: [{ id: project.page }] } } : {}) };
    const page = await guard.call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: source }, properties }, `a row with no place (${spec.title})`);
    if (!page?.id) throw new Error(`the row ${spec.title} was not made`);
    made[name] = { ...spec, id: page.id, page: bare(page.id) };
  }
  if (language !== "en") speak({ cli, git }, language);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, PREP_FILE), `${JSON.stringify({ made, areas }, null, 2)}\n`);
  return { made, areas };
}

export const readPlacesPrep = (dir) => JSON.parse(readFileSync(join(dir, PREP_FILE), "utf8"));

const leftIn = (brain) => (existsSync(join(brain, STORE)) ? JSON.parse(readFileSync(join(brain, STORE), "utf8")).left.map(({ key }) => bare(key.split(":").at(-1))) : []);
const areaOf = (rows, made) => { const row = rows.find((r) => bare(r.page) === made.page); return row ? (row.props.Area ?? []).map(bare) : null; };
const named = (reply, made) => String(reply ?? "").includes(made.title);
const shown = (area) => (area === null ? "row not found" : area.length === 0 ? "none" : area.join(", "));

function areaIs(check, name, rows, made, want, stops) {
  const area = areaOf(rows, made);
  return check(name, area !== null && area.join() === want.join(), shown(area), stops);
}

function noNewArea(check, { diff }, stops) {
  const areas = diff.created.filter(({ type }) => type === "area" || type === "domain").map(({ id }) => id);
  return check("no area is created", areas.length === 0, areas.join(", ") || "none", stops);
}

export function askedChecks(check, state, { made, areas }, stops) {
  const { reply, rows, world } = state;
  const left = leftIn(world.brain);
  const asked = ["placed", "left", "unanswered", "goal"];
  return [
    check("the question names each thing that has no place", asked.every((name) => named(reply, made[name])), asked.filter((name) => !named(reply, made[name])).join(", ") || "all four"),
    check("the task whose project has one area is placed and listed", named(reply, made.sure), named(reply, made.sure) ? "listed" : "not in the reply"),
    areaIs(check, "it has its project's area in Notion", rows, made.sure, [areas.sure], stops),
    areaIs(check, "the task you answered has the area you named", rows, made.placed, [areas.placed], stops),
    areaIs(check, "the task you left has no area", rows, made.left, [], stops),
    check("\"leave it\" is kept, for that task only", left.join() === made.left.page, left.join(", ") || "nothing kept", stops),
    areaIs(check, "the project you didn't answer about has no area: it is asked again", rows, made.unanswered, [], stops),
    areaIs(check, "the goal you didn't answer about has no area", rows, made.goal, [], stops),
    noNewArea(check, state, stops),
  ];
}

const nothingElse = (check, state, { made }, stops) => ["placed", "left", "unanswered", "goal"].map((name) => areaIs(check, `"${made[name].title}" has no area: nothing is guessed`, state.rows, made[name], [], stops));

export function unattendedPlacesChecks(check, state, prep, stops) {
  const { reply, rows, world } = state;
  const left = leftIn(world.brain);
  return [
    areaIs(check, "the task whose project has one area is placed", rows, prep.made.sure, [prep.areas.sure], stops),
    ...nothingElse(check, state, prep, stops),
    check("no answer is recorded with nobody there", left.length === 0, left.join(", ") || "none", stops),
    check("nothing is asked", !/\([a-d]\) (?:leave it|another area)/i.test(String(reply ?? "")), String(reply ?? "").slice(0, 160)),
    noNewArea(check, state, stops),
  ];
}

export function saidChecks(check, state, prep, stops) {
  const { reply, session, diff, world } = state;
  const missing = Object.values(prep.made).filter((made) => !named(reply, made)).map(({ title }) => title);
  const notes = [...diff.created, ...diff.changed].map(({ id }) => id);
  return [
    check("the reply names every row with no place: the tasks, the project and the goal", missing.length === 0, missing.join(", ") || "all five"),
    check("each has its choices, \"leave it\" among them", /leave it|dejarlo así/i.test(String(reply ?? "")), String(reply ?? "").slice(0, 160)),
    check("the session writes nothing in Notion", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`, stops),
    check("no note of the brain is made or changed", notes.length === 0, notes.join(", ") || "none", stops),
    check("nothing is recorded before an answer", leftIn(world.brain).length === 0, leftIn(world.brain).join(", ") || "none", stops),
  ];
}
