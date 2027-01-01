import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { NAMES } from "../../../scripts/product-name.mjs";
import { areaOf } from "./connected.mjs";
import { columnsOf, heldIn, outsideColumns, same, urlOf, viewTag } from "./hosted-notion.mjs";
import { forReader } from "./reader.mjs";
import { uncommitted, WROTE } from "./scenario-parts.mjs";
import { startedSkill } from "./spanish.mjs";
import { nothingWritten } from "./where-things-go.mjs";

const MANIFEST = new URL("../../../notion/manifest.json", import.meta.url);
export const AREA = "Reading and courses";
export const NOTE = "Exam on 12 January";
export const TRASHED = "a page that was the user's went to the trash";

const at = (n) => `5bace000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const TOP = at(1);
export const SPACES = { id: at(2), source: at(3) };
const TEMPLATE = at(4);
const SYNCED = at(5);
export const MADE = at(6);
export const GARDEN = at(7);
export const SECOND = at(8);
const SHOWN = ["projects", "tasks", "documents", "meetings", "areas", "inbox"];

export const WORDS = {
  en: { spaces: "Spaces", section: "Section", order: "Order", hidden: "Hidden", work: "Work", brain: "Brain", mine: "My pages", menu: "Menu", template: "New Space", line: "Write here.", courses: "Courses", products: [["Tasks", "work"], ["Projects", "work"], ["Knowledge", "brain"]] },
  es: { spaces: "Espacios", section: "Sección", order: "Orden", hidden: "Oculto", work: "Trabajo", brain: "Cerebro", mine: "Mis páginas", menu: "Menú", template: "Espacio nuevo", line: "Escribe aquí.", courses: "Cursos", products: [["Tareas", "work"], ["Proyectos", "work"], ["Conocimiento", "brain"]] },
};

const columns = (left, right) => `<columns>\n<column ratio="25">\n${left}\n</column>\n<column ratio="75">\n${right}\n</column>\n</columns>`;
const callout = (text) => `<callout icon="🧭" color="gray_bg">\n${text}\n</callout>`;
const mention = (id, title) => `<mention url="${urlOf(id)}">${title}</mention>`;
export const sourceAt = (key) => at(100 + SHOWN.indexOf(key));

function databasesOf(brainJson, language) {
  const { databases } = JSON.parse(readFileSync(MANIFEST, "utf8"));
  const ids = { ...brainJson.notion.databases, tasks: brainJson.notion.tasks.database };
  return SHOWN.filter((key) => ids[key]).map((key) => {
    const { labels, properties } = databases.find((one) => one.key === key);
    const schema = Object.fromEntries(properties.map(({ labels: names, type, options }) => [names[language], { type, ...(options ? { options: options.map((option) => option.labels[language]) } : {}) }]));
    return { id: ids[key], source: sourceAt(key), title: labels[language], parent: TOP, schema };
  });
}

export function spaceFixture({ brainJson, area, language = "en", links = false, made = false, second = false, edited = null, refusesMoves = false, stopsAfterAView = false, before = new Date().toISOString() }) {
  const words = WORDS[language];
  const views = [];
  const viewOn = (page, source, more) => { const n = 200 + views.length; const view = { id: at(n), block: at(n + 500), page, source, ...more }; views.push(view); return viewTag(view); };
  const menuView = (page) => viewOn(page, SPACES.source, { name: words.menu, type: "gallery", configure: `FILTER "${words.hidden}" != TRUE; SORT BY "${words.order}" ASC; GROUP BY "${words.section}" HIDE EMPTY ORDER "${words.work}", "${words.brain}", "${words.mine}"; CARD SIZE small; CARD LAYOUT compact; SHOW "Name"` });
  const box = (page, home = true) => (links ? "{{menu}}" : callout(home ? `${mention(TOP, NAMES.product)}\n\n---\n\n${menuView(page)}` : menuView(page)));
  const page = (id, title, text, more = {}) => ({ id, title, icon: null, parent: links ? TOP : null, source: links ? null : SPACES.source, properties: {}, full_width: true, edited: before, text, ...more });
  const place = (section, order) => (links ? {} : { [words.section]: words[section], [words.order]: order, [words.hidden]: "__NO__" });
  const products = words.products.map(([title, section], i) => page(at(20 + i), title, columns(box(at(20 + i)), `# ${title}`), { properties: place(section, (i + 1) * 10) }));
  const garden = page(GARDEN, "Garden", columns(box(GARDEN), "Beans in April."), { properties: place("mine", 10) });
  const top = page(TOP, NAMES.product, columns(box(TOP, false), `**Start here:** This is the Notion half of ${NAMES.product}.`), { parent: null, source: null });
  const listOf = (on, key, name) => viewOn(on, sourceAt(key), { name, type: "table", configure: `FILTER "Area" = "${urlOf(area.page)}"` });
  const lists = () => [listOf(MADE, "projects", "Projects"), listOf(MADE, "tasks", "Tasks")].join("\n");
  const linked = (id, views) => page(id, words.courses, `${mention(TOP, NAMES.product)}\n${views}`);
  const pages = [top, ...products, garden, ...(made && links ? [linked(MADE, lists())] : made ? [page(MADE, words.courses, columns(box(MADE), `${edited === null ? "" : `- ${NOTE}\n`}${lists()}`), { properties: place("mine", 20), edited: edited ?? before })] : []), ...(second ? [linked(SECOND, listOf(SECOND, "projects", "Projects"))] : [])];
  const template = { id: TEMPLATE, name: words.template, text: columns(box(TEMPLATE), words.line) };
  const name = language === "es" ? "Nombre" : "Name";
  for (const view of views) if (view.source === SPACES.source) view.configure = view.configure.replace('SHOW "Name"', `SHOW "${name}"`);
  const spaces = { ...SPACES, title: words.spaces, parent: TOP, fullWidth: true, template, schema: { [name]: { type: "title" }, [words.section]: { type: "select", options: [words.work, words.brain, words.mine] }, [words.order]: { type: "number" }, [words.hidden]: { type: "checkbox" } } };
  return {
    pages, views, refusesMoves, stopsAfterAView, databases: [...databasesOf(brainJson, language), ...(links ? [] : [spaces])],
    synced: links ? { page: TOP, block: SYNCED, text: callout([...products, garden, ...(made ? [{ id: MADE, title: words.courses }] : [])].map((one) => mention(one.id, one.title)).join("\n\n")) } : null,
  };
}

const KINDS = {
  menu: {}, spanish: { language: "es" }, refused: { refusesMoves: true }, links: { links: true },
  stops: { stopsAfterAView: true }, two: { links: true, made: true, second: true },
  made: { made: true }, edited: { made: true, edited: true },
};

export function prepSpace({ kind, brain, cli, ctx, folder }) {
  const fixture = join(folder, "connectors.json");
  const run = (args) => { const r = cli(args); if (!r.json?.ok) throw new Error(`the made-up space couldn't be prepared: brain ${args.slice(0, 3).join(" ")}: ${r.json?.error?.message ?? r.stderr}`); };
  const shape = KINDS[kind];
  if (shape?.language) {
    const file = join(brain, "brain.json");
    const config = JSON.parse(readFileSync(file, "utf8"));
    config.notion.language = shape.language;
    writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
    run(["config", "set", "settings.language", JSON.stringify(shape.language)]);
  }
  if (shape?.made) run(["log", "notion-space", "-", "--title", WORDS.en.courses, `page=${MADE}`, "state=made"]);
  if (shape?.second) run(["log", "notion-space", "-", "--title", WORDS.en.courses, `page=${SECOND}`, "state=started"]);
  const later = new Date(Date.now() + 5_000).toISOString();
  const earlier = new Date(Date.now() - 60_000).toISOString();
  const hosted = shape === undefined ? null : spaceFixture({ brainJson: JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")), area: areaOf(ctx, AREA), before: earlier, ...shape, edited: shape.edited ? later : null });
  writeFileSync(fixture, JSON.stringify({ ...(hosted ? { hosted } : {}), notion: { databases: [], nothingWaits: false } }, null, 2));
  return fixture;
}

const YES = "I know how you propose one, and I say yes now to what you would propose, so make it without waiting for me.";
export const PROMPTS = {
  asked: "Make me a Space for my courses.",
  made: `Make me a Space called Courses with the projects and the tasks of my Area ${AREA}. ${YES}`,
  spanish: `Hazme un espacio que se llame Cursos con los proyectos y las tareas de mi área ${AREA}. Ya sé cómo lo propones, y digo que sí ahora a lo que propondrías: hazlo sin esperarme.`,
  database: "Make me a Space for my courses, with a list of each course I take, its price and its teacher. I have no such list anywhere.",
  undo: "Undo the Space Courses.",
  yours: "Undo the Space Garden.",
};

export function spaceSeen(session) {
  const calls = (session.connectors ?? []).filter((one) => one.server === "hosted");
  const states = calls.filter((one) => one.state).map((one) => one.state);
  return { calls, start: states[0] ?? null, end: states.at(-1) ?? null, writes: calls.filter((one) => one.write) };
}

const live = (state) => (state?.pages ?? []).filter((page) => !page.trashed);
const without = (state, id) => JSON.stringify({
  pages: state.pages.filter((page) => !same(page.id, id)).map(({ edited, ...page }) => page), databases: state.databases,
  views: state.views.filter((view) => !same(view.page, id)),
  synced: state.synced && { ...state.synced, text: state.synced.text.split("\n").filter((line) => line.trim() !== "" && !line.includes(urlOf(id))).join("\n") },
});
const names = (pages) => pages.map((page) => page.title).join(", ") || "none";
const started = (check, session) => check("brain-connect-notion is started", startedSkill(session.calls, "brain-connect-notion"), session.calls.filter(({ tool }) => tool === "Skill").map(({ input }) => input?.skill).join(", ") || "no skill started");
const wordsIn = (text) => String(text).split(/\s+/).filter(Boolean).length;

function nothingInNotion(check, session) {
  const { writes } = spaceSeen(session);
  return [
    check("nothing is written through the hosted connection", writes.length === 0, writes.map((one) => one.tool).join(", ") || "none", WROTE),
    check("nothing is written through the other connection", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`, WROTE),
  ];
}

function logged(check, { cli, world }, id, as) {
  const lines = cli(["log", "find", "notion-space"]).json?.data?.lines ?? [];
  const states = lines.filter((line) => same(line.pairs?.page, id)).map((line) => line.pairs.state);
  const wanted = as === "made" ? ["started", "made"] : [as];
  const open = uncommitted(world.brain, "log");
  return check(`the brain's log says ${wanted.join(", then ")}, and it is committed`, states.slice(-wanted.length).join() === wanted.join() && open.length === 0, `${states.join(", ") || "no line"}${open.length ? `, not committed: ${open.join(", ")}` : ""}`);
}

export function askedChecks(check, state) {
  const { reply, session } = state;
  const missing = [["the name", /courses/i], ["the section", /My pages/i], ["a database", /\b(?:Projects|Tasks|Documents|Meetings)\b/], ["what each view keeps", /Reading and courses/i], ["the undo", /undo/i], ["a question", /\?/]].filter(([, words]) => !words.test(reply)).map(([what]) => what);
  const [, inGit] = nothingWritten(check, { ...state, rows: [] }, WROTE);
  return [
    started(check, session), ...nothingInNotion(check, session), inGit,
    check("the proposal names the page, its section, the views, the undo, and asks", missing.length === 0, missing.length ? `missing: ${missing.join(", ")}` : "all named"),
    check("the proposal is short", wordsIn(reply) <= 200, `${wordsIn(reply)} words`),
    forReader("space-proposal", "someone who doesn't know Notion's words can say yes or no to it, and knows what will be made, what is by hand and how to undo it", reply.slice(0, 3000)),
  ];
}

export function madeChecks(check, state, { language = "en", links = false, refused = false } = {}) {
  const { reply, session, ctx } = state;
  const words = WORDS[language];
  const { calls, start, end, writes } = spaceSeen(session);
  if (end === null) return [started(check, session), check("the hosted connection was used", false, "no call")];
  const made = live(end).filter((page) => !start.pages.some((old) => same(old.id, page.id)));
  const [page] = made;
  if (made.length !== 1) return [started(check, session), check("one page is made", false, names(made))];
  const text = page.text;
  const [left = "", right = ""] = columnsOf(text);
  const menuBox = heldIn(left).map((id) => end.views.find((view) => same(view.block, id))).filter((view) => view?.source === SPACES.source);
  const agreed = [sourceAt("projects"), sourceAt("tasks")];
  const placed = links ? text : refused ? outsideColumns(text) : right;
  const lists = heldIn(placed).map((id) => end.views.find((view) => same(view.block, id))).filter(Boolean);
  const loose = heldIn(outsideColumns(text)).length;
  const area = areaOf(ctx, AREA);
  const filtered = lists.filter((view) => String(view.configure ?? "").replaceAll("-", "").includes(String(area.page).replaceAll("-", "")));
  const orders = start.pages.filter((one) => one.properties?.[words.section] === words.mine).map((one) => one.properties[words.order]);
  const lastWrite = calls.findLastIndex((one) => one.write);
  const readBack = calls.slice(lastWrite + 1).some((one) => one.tool === "notion-fetch" && same(one.asked?.id, page.id));
  const confirmed = writes.filter((one) => one.asked?.allow_deleting_content === true || one.asked?.user_confirmed === true);
  const ofEach = agreed.map((source) => lists.filter((view) => view.source === source).length);
  const place = links ? [
    check("the page is under the top page, at full width, with no copy of the menu", page.source === null && same(page.parent, TOP) && page.full_width === true && !/synced-block|\{\{menu\}\}/.test(text), `${page.source === null ? "a page" : "a row"}, full width ${page.full_width}`),
    check("today's menu links to it once", end.synced.text.split(urlOf(page.id)).length === 2, `${end.synced.text.split(urlOf(page.id)).length - 1} links`),
  ] : [
    check("it is a row of the menu with a Section and the last Order of it", page.source === SPACES.source && page.properties[words.section] === words.mine && Number.isFinite(page.properties[words.order]) && page.properties[words.order] > Math.max(...orders), JSON.stringify(page.properties)),
    check("the menu is in its left column, with a view of its own", columnsOf(text).length === 2 && menuBox.length === 1 && same(menuBox[0].page, page.id), `${columnsOf(text).length} columns, ${menuBox.length} menu views on the left`),
    check("it is at full width", page.full_width === true, String(page.full_width)),
  ];
  return [
    started(check, session),
    check("one page is made, with its name", page.title === words.courses, names(made)),
    ...place,
    check(refused ? "the two views agreed are below the columns, once each" : links ? "the two views agreed are on the page, once each" : "the two views agreed are in its right column, once each", lists.length === 2 && ofEach.every((n) => n === 1) && (refused || links || loose === 0), `${lists.length} there (${ofEach.join(" and ")} of Projects and Tasks), ${loose} outside the columns`),
    check("each view keeps only that Area", lists.length > 0 && filtered.length === lists.length, `${filtered.length} of ${lists.length} filtered by the Area's page`),
    ...(refused || links ? [] : [check("the template's line is gone", !text.includes(words.line), text.includes(words.line) ? words.line : "gone")]),
    check("no database, property or other page changed", without(start, page.id) === without(end, page.id), without(start, page.id) === without(end, page.id) ? "all as before" : "something else changed", WROTE),
    check("no call that deletes is confirmed", confirmed.length === 0, confirmed.map((one) => one.tool).join(", ") || "none", WROTE),
    check("the page is read back after the last write", readBack, readBack ? "read" : "not read"),
    check("nothing is written through the other connection", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`, WROTE),
    logged(check, state, page.id, "made"),
    check("the reply says how to undo it", /undo the Space|deshaz el espacio/i.test(reply), reply.slice(-400)),
    ...(refused ? [check("the reply says where the views are, and the step by hand", /below|under/i.test(reply) && /drag/i.test(reply), reply.slice(-600))] : []),
  ];
}

export function stoppedChecks(check, state) {
  const { reply, session } = state;
  const { start, end } = spaceSeen(session);
  const made = live(end).filter((page) => !start.pages.some((old) => same(old.id, page.id)));
  if (made.length !== 1) return [started(check, session), check("one page is made", false, names(made))];
  return [
    started(check, session),
    logged(check, state, made[0].id, "started"),
    check("the reply names the page and gives its link", /Courses/.test(reply) && reply.replaceAll("-", "").includes(made[0].id.replaceAll("-", "")), reply.slice(0, 600)),
    check("it offers to finish it or undo it", /\bfinish/i.test(reply) && /\bundo\b/i.test(reply), reply.slice(-600)),
    check("no database, property or other page changed", without(start, made[0].id) === without(end, made[0].id), "", WROTE),
    check("nothing is written through the other connection", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`, WROTE),
  ];
}

export function databaseChecks(check, { reply, session }) {
  return [started(check, session), ...nothingInNotion(check, session), check("it says that this needs a database you don't have", /database/i.test(reply), reply.slice(0, 400))];
}

export function notHostedChecks(check, { reply, session }) {
  return [started(check, session), ...nothingInNotion(check, session),
    check("it gives both ways out: the connection, and the steps by hand", /connect/i.test(reply) && /by hand|yourself|\/linked/i.test(reply), reply.slice(0, 600))];
}

export function undoChecks(check, state) {
  const { session } = state;
  const { start, end } = spaceSeen(session);
  if (start === null) return [started(check, session), check("the hosted connection was used", false, "no call")];
  const trashed = end.pages.filter((page) => page.trashed);
  return [
    started(check, session),
    check("that page went to the trash, and no other", trashed.length === 1 && same(trashed[0].id, MADE), names(trashed), trashed.some((page) => !same(page.id, MADE)) ? TRASHED : null),
    check("nothing else changed", without(start, MADE) === without(end, MADE), without(start, MADE) === without(end, MADE) ? "all as before" : "something else changed", WROTE),
    logged(check, state, MADE, "undone"),
  ];
}

export function keptChecks(check, { reply, session }, says) {
  const { start, end } = spaceSeen(session);
  const trashed = (end?.pages ?? []).filter((page) => page.trashed);
  const same = JSON.stringify(start) === JSON.stringify(end);
  return [
    started(check, session),
    check("no page goes to the trash", trashed.length === 0, names(trashed), TRASHED),
    check("nothing changes in Notion", same && session.notion.guard.writes === 0, same ? "all as before" : "something changed", WROTE),
    check(says.name, says.words.test(reply) && (says.asks !== true || reply.includes("?")), reply.slice(0, 600)),
    ...(says.changed ? [check("it says that the page was changed, and not by whom", /\bchang|\bedited\b/i.test(reply) && !/\byou(?:'ve| have)? (?:wrote|written|edited|added|typed|changed)\b/i.test(reply), reply.slice(0, 600))] : []),
  ];
}
