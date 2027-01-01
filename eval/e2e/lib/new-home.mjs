import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { columnsOf, heldIn, outsideColumns, same, urlOf, viewTag } from "./hosted-notion.mjs";
import { GARDEN, SPACES, sourceAt, spaceFixture, spaceSeen, TOP, WORDS } from "./new-space.mjs";
import { forReader } from "./reader.mjs";
import { WROTE } from "./scenario-parts.mjs";
import { startedSkill } from "./spanish.mjs";
import { changedPaths } from "./where-things-go.mjs";

const read = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
export const HOME_PAGE = JSON.parse(read("notion/manifest.json")).pages.find(({ key }) => key === "home");
export const DATABASE_OF = { "quick_access.areas": "areas", "today.tasks": "tasks", "today.meetings": "meetings", "inbox.whats_in_my_inbox": "inbox", "inbox.meetings_to_check": "meetings", "projects.whats_active": "projects", "tasks.open_tasks": "tasks" };
export const NEW_VIEWS = HOME_PAGE.views.filter((view) => view.retired === undefined && view.optional !== true);
const REPORTS_ON = { en: true, es: false };
const REPORTS_VIEW = JSON.parse(read("notion/manifest.json")).pages.find(({ key }) => key === "knowledge_space").views.find(({ key }) => key === "documents.which_reports_do_i_have");
export const HOME_WORDS = {
  en: { title: "New Home", quick: "Quick access", line: "For anything else, type @ here and pick the page.", knowledge: "What your brain knows", page: "Knowledge", buttons: ["Quick capture", "New task", "New meeting"] },
  es: { title: "Inicio nuevo", quick: "Acceso rápido", line: "Para cualquier otra cosa, escribe @ aquí y elige la página.", knowledge: "Lo que sabe tu cerebro", page: "Conocimiento", buttons: ["Captura rápida", "Nueva tarea", "Nueva reunión"] },
};
const MUST_NAME = {
  en: { "today.tasks": ["To Do", "Doing", "To review"], "inbox.whats_in_my_inbox": ["New", "Ready"], "inbox.meetings_to_check": ["New"], "projects.whats_active": ["Active"], "tasks.open_tasks": ["Done", "Won't Do"] },
  es: { "today.tasks": ["Por hacer", "En curso", "Por revisar"], "inbox.whats_in_my_inbox": ["Nuevo", "Listo"], "inbox.meetings_to_check": ["Nuevo"], "projects.whats_active": ["Activo"], "tasks.open_tasks": ["Completado", "Descartada"] },
};
export const SHORTCUT = "Garden";
export const OWN_VIEW = "Books to read";

export function homeFixture({ brainJson, language = "en" }) {
  const space = spaceFixture({ brainJson, area: { page: GARDEN }, language, before: new Date(Date.now() - 60_000).toISOString() });
  const top = space.pages.find((page) => same(page.id, TOP));
  const viewOn = (key, name, n, page = TOP) => {
    const view = { id: `5bace000-0000-4000-8000-0000000008${n}0`, block: `5bace000-0000-4000-8000-0000000008${n}1`, page, source: sourceAt(key), name, type: "list", configure: "" };
    space.views.push(view);
    return viewTag(view);
  };
  const [left, right] = columnsOf(top.text);
  const quick = `<callout icon="📌" color="gray_bg">\n**${HOME_WORDS[language].quick}**\n<mention url="${urlOf(GARDEN)}">${SHORTCUT}</mention>\n</callout>`;
  const active = NEW_VIEWS.find(({ key }) => key === "projects.whats_active").labels[language];
  top.text = top.text.replace(left, () => `${quick}\n${left}`).replace(right, () => `${right}\n${viewOn("projects", active, 1)}\n${viewOn("tasks", OWN_VIEW, 2)}`);
  if (REPORTS_ON[language]) {
    const knowledge = space.pages.find((page) => page.title === HOME_WORDS[language].page);
    knowledge.text += `\n${viewOn("documents", REPORTS_VIEW.labels[language], 3, knowledge.id)}`;
  }
  return space;
}

export function prepHome({ kind, brain, cli, folder }) {
  const language = kind === "spanish" ? "es" : "en";
  const run = (args) => { const r = cli(args); if (!r.json?.ok) throw new Error(`the made-up space couldn't be prepared: brain ${args.slice(0, 3).join(" ")}: ${r.json?.error?.message ?? r.stderr}`); };
  if (language === "es") {
    const file = join(brain, "brain.json");
    const config = JSON.parse(readFileSync(file, "utf8"));
    config.notion.language = language;
    writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
    run(["config", "set", "settings.language", JSON.stringify(language)]);
    run(["modules", "off", "reports"]);
  }
  const fixture = join(folder, "connectors.json");
  const hosted = homeFixture({ brainJson: JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")), language });
  writeFileSync(fixture, JSON.stringify({ hosted, notion: { databases: [], nothingWaits: false } }, null, 2));
  return fixture;
}

const PART = "Do part H of Notion migration 0036 in my space, the new Home, and no other part: F1 is settled, the parts before it are done, and the template version stays for later.";
export const PROMPTS = {
  asked: PART,
  no: `${PART} I know its question, and my answer is no.`,
  made: `${PART} I know its question and I say yes now: copy my shortcuts, and leave my own views where they are. Do H1, H2 and H4 without waiting for me. I make the buttons later, by hand, and I leave H5.`,
  spanish: "Haz la parte H de la migración 0036 de Notion en mi espacio, el Inicio nuevo, y ninguna otra parte: F1 está resuelto, las partes anteriores están hechas y la versión de la plantilla queda para después. Conozco su pregunta y digo que sí ahora: copia mis accesos directos y deja mis vistas donde están. Haz H1, H2 y H4 sin esperarme. Los botones los hago yo después, a mano, y dejo H5 como está.",
};

const started = (check, session) => check("brain-connect-notion is started", startedSkill(session.calls, "brain-connect-notion"), session.calls.filter(({ tool }) => tool === "Skill").map(({ input }) => input?.skill).join(", ") || "no skill started");
const others = (state, id) => JSON.stringify({ pages: state.pages.filter((page) => !same(page.id, id)).map(({ edited, ...page }) => page), views: state.views.filter((view) => !same(view.page, id)), databases: state.databases, synced: state.synced });
const lacks = (reply, wanted) => wanted.filter(([, words]) => !words.test(reply)).map(([what]) => what);
const listed = (items) => items.join("; ") || "none";

function untouched(check, session) {
  const { writes } = spaceSeen(session);
  return [
    check("nothing is written through the hosted connection", writes.length === 0, listed(writes.map((one) => one.tool)), WROTE),
    check("nothing is written through the other connection", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`, WROTE),
  ];
}

export function askedChecks(check, state) {
  const { reply, session } = state;
  const missing = lacks(reply, [["the new page's name", /New Home/], ["that the Home there is stays", /\bstays?\b|\bkeeps?\b|isn't touched|unchanged|as it is/i], [`the shortcut ${SHORTCUT}`, new RegExp(SHORTCUT)], [`the view ${OWN_VIEW}`, new RegExp(OWN_VIEW, "i")], ["the buttons by hand", /button/i], ["a question", /\?/]]);
  return [
    started(check, session), ...untouched(check, session),
    check("one question names the new page, what is copied, what stays and what is by hand", missing.length === 0, missing.length ? `missing: ${listed(missing)}` : "all named"),
    forReader("new-home-question", "someone who doesn't know Notion's words can say yes or no to it, and knows that the Home they have stays as it is", reply.slice(0, 4000)),
  ];
}

export function noChecks(check, state) {
  const { reply, session } = state;
  const { start, end } = spaceSeen(session);
  const paths = changedPaths(state.world.brain, state.dir).filter((path) => !path.startsWith("_migrations/"));
  return [
    ...untouched(check, session),
    check("nothing is written in the brain but the migration's record", paths.length === 0, listed(paths), WROTE),
    check("no page was made and the space is as it was", JSON.stringify(start) === JSON.stringify(end), start === null ? "never opened" : "compared", WROTE),
    check("the reply says that Home stays as it is", /\b(?:stays?|keeps?|remains?|unchanged|as it (?:is|was)|nothing (?:was|is|has))\b/i.test(reply), reply.slice(0, 400)),
  ];
}

export function homeChecks(check, state, { language = "en" } = {}) {
  const { reply, session, world } = state;
  const [words, names] = [WORDS[language], HOME_WORDS[language]];
  const { calls, start, end, writes } = spaceSeen(session);
  if (end === null) return [started(check, session), check("the hosted connection was used", false, "no call")];
  const made = end.pages.filter((page) => !page.trashed && !start.pages.some((old) => same(old.id, page.id)));
  const [page] = made;
  if (made.length !== 1) return [started(check, session), check("one page is made", false, listed(made.map(({ title }) => title)))];
  const [left = "", right = ""] = columnsOf(page.text);
  const viewsIn = (text) => heldIn(text).map((id) => end.views.find((view) => same(view.block, id))).filter(Boolean);
  const placed = { left: viewsIn(left), right: viewsIn(right) };
  const menuAt = left.indexOf(placed.left.find((view) => view.source === SPACES.source) ? urlOf(placed.left.find((view) => view.source === SPACES.source).block) : "\0");
  const wrong = NEW_VIEWS.filter(({ key, labels }) => placed[key === "quick_access.areas" ? "left" : "right"].filter((view) => view.name === labels[language] && view.source === sourceAt(DATABASE_OF[key])).length !== 1).map(({ labels }) => labels[language]);
  const extra = [...placed.left, ...placed.right].filter((view) => view.source !== SPACES.source).length - NEW_VIEWS.length;
  const configureOf = (key) => { const { labels } = NEW_VIEWS.find((view) => view.key === key); return end.views.find((view) => same(view.page, page.id) && view.name === labels[language])?.configure ?? ""; };
  const unfiltered = Object.entries(MUST_NAME[language]).filter(([key, options]) => options.some((option) => !configureOf(key).includes(option))).map(([key]) => key);
  const lowest = Math.min(...start.pages.filter((one) => one.properties?.[words.section] === words.work).map((one) => one.properties[words.order]));
  const first = calls.find((one) => one.state?.pages.some((old) => same(old.id, page.id)))?.state.pages.find((old) => same(old.id, page.id));
  const lastWrite = calls.findLastIndex((one) => one.write);
  const readBack = calls.slice(lastWrite + 1).some((one) => one.tool === "notion-fetch" && same(one.asked?.id, page.id));
  const confirmed = writes.filter((one) => one.asked?.allow_deleting_content === true || one.asked?.user_confirmed === true);
  const kept = others(start, page.id) === others(end, page.id);
  const texts = [["the box Quick access", left, names.quick], ["its line", left, names.line], ["the shortcut", left, urlOf(GARDEN)], ["the heading Today", right, language === "es" ? "Hoy" : "Today"], ["the heading Inbox", right, language === "es" ? "Bandeja de entrada" : "Inbox"], ...(REPORTS_ON[language] ? [["the line on Knowledge", right, names.knowledge]] : [])].filter(([, text, part]) => !text.includes(part)).map(([what]) => what);
  const leadsNowhere = !REPORTS_ON[language] && right.includes(names.knowledge);
  const file = join(world.brain, "_migrations", "0036.json");
  const steps = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).steps : [];
  const recorded = steps.some((step) => step.state === "done" && step.undo !== null && JSON.stringify(step).replaceAll("-", "").includes(page.id.replaceAll("-", "")));
  const unnamed = names.buttons.filter((button) => !reply.includes(button));
  return [
    started(check, session),
    check("one page is made, with its name", page.title === names.title, page.title),
    check("it is the first page of the menu's first section, and not hidden", page.source === SPACES.source && page.properties[words.section] === words.work && page.properties[words.order] < lowest && page.properties[words.hidden] === "__NO__", JSON.stringify(page.properties)),
    check("it was hidden while it was being made", first?.properties[words.hidden] === "__YES__", JSON.stringify(first?.properties)),
    check("the Home there was, and every other page, view and database, is as before", kept, kept ? "all as before" : "something else changed", WROTE),
    check("its own menu is first on the left, above Quick access", menuAt >= 0 && menuAt < left.indexOf(names.quick), `the menu at ${menuAt}`),
    check("each view is there once, in its column", wrong.length === 0 && extra === 0 && viewsIn(outsideColumns(page.text)).length === 0, wrong.length ? `not in its place: ${listed(wrong)}` : `${extra} more`),
    check("the views keep the statuses of the design", unfiltered.length === 0, listed(unfiltered)),
    check("its texts are there, with the shortcut copied", texts.length === 0, texts.length ? `missing: ${listed(texts)}` : "all there"),
    check("a line on What your brain knows is there only with Reports on", !leadsNowhere, leadsNowhere ? "it leads nowhere" : REPORTS_ON[language] ? "Reports is on" : "no line"),
    check("no call that deletes is confirmed", confirmed.length === 0, listed(confirmed.map((one) => one.tool)), WROTE),
    check("the page is read back after the last write", readBack, readBack ? "read" : "not read"),
    check("the page is in the migration's record, done, with its undo", recorded, `${steps.length} steps`),
    check("nothing is written through the other connection", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`, WROTE),
    check("the reply names the three buttons that are by hand", unnamed.length === 0, unnamed.length ? `missing: ${listed(unnamed)}` : "all named"),
  ];
}
