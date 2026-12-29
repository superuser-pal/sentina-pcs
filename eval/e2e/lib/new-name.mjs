import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { NAMES } from "../../../scripts/product-name.mjs";
import { parseSkills } from "../../../scripts/skills-pages-check.mjs";
import { same, urlOf } from "./hosted-notion.mjs";
import { spaceSeen } from "./new-space.mjs";
import { forReader } from "./reader.mjs";
import { uncommitted, WROTE } from "./scenario-parts.mjs";
import { startedSkill } from "./spanish.mjs";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const repo = (path) => readFileSync(join(ROOT, path), "utf8");
const MIGRATION = "notion/migrations/0035-what-your-brain-knows-and-the-plan-sentences.md";
const VERSION = "0035";
const PAIR = /^ *- \*\*Before:\*\* (.+)\n *- \*\*After:\*\* (.+)$/gm;

const between = (text, from, to) => text.slice(text.indexOf(from), text.indexOf(to, text.indexOf(from)));
const pairsIn = (step) => [...step.matchAll(PAIR)].map(([, before, after]) => ({ before, after }));
const migration = repo(MIGRATION);
const TITLES = pairsIn(between(migration, "### D2 · ", "### D3 · "));
export const TEXTS = [...pairsIn(between(migration, "### D3 · ", "### D4 · ")), ...pairsIn(between(migration, "### D4 · ", "### D5 · "))];
const INSTRUCTIONS = pairsIn(between(migration, "### D6 · ", "### D7 · "));
export const OLD = TITLES[0].before;
export const FIRST_LINES = { en: INSTRUCTIONS[0].after, es: INSTRUCTIONS[2].after };
export const MESSAGES = [...between(migration, "### D7 · ", "## The last steps").matchAll(/```text\n +(.+)\n +```/g)].map(([, message]) => message);

const LINK = { from: "https://example.com/get-started", to: /in both Spanish texts that name it: with the new text it opens (\S+\/docs\/es\/setup\.md)/.exec(migration)[1] };
const linkedTo = (address) => (text) => text.replace(/la guía de instalación/i, (words) => `[${words}](${address})`);
const [linkedBefore, linkedAfter] = [linkedTo(LINK.from), linkedTo(LINK.to)];
const LINKED = TEXTS.filter((pair) => linkedBefore(pair.before) !== pair.before);
const STEPS = [...TEXTS, ...LINKED.flatMap((pair) => [linkedBefore(pair.before), linkedAfter(pair.before), linkedBefore(pair.after)].map((from) => ({ before: from, after: linkedAfter(pair.after) })))];

const at = (n) => `5ba11000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const PAGES = { top: at(1), brainData: at(2), first: at(3), guide: at(4), trip: at(5) };
export const SKILLS = { id: at(10), source: at(11) };
const row = (n) => at(20 + n);
const GUIDE_FOLDER = ".agents/skills/brain-howto/references";

export const WORDS = {
  en: {
    title: OLD, first: "First things first", brainData: "Brain Data", guide: "Everyday guide", guideFile: `${GUIDE_FOLDER}/everyday-guide.md`, system: "System", trip: "Trip notes", name: "Name", description: "Description",
    assistant: "notion/brain-assistant.md", rows: ["Today", "Weekly review"], own: "Reading list",
    start: { opens: "Start here:", link: "Get started", rest: "shows every step. Then open First things first: create your own Notion Brain Assistant and select it in its buttons." },
    keeps: { from: "Install OLD first: Get started shows every step.", to: "We put OLD on the laptop from work in October, with Nadia." },
    edited: { row: "Weekly review", from: "Waiting for you is decided in Claude Code or Codex", to: "Waiting for you is decided on Friday, in Claude Code or Codex" },
  },
  es: {
    title: TITLES[1].before, first: "Primeros pasos", brainData: "Datos del cerebro", guide: "Guía diaria", guideFile: `${GUIDE_FOLDER}/es/everyday-guide.md`, system: "Sistema", trip: "Notas del viaje", name: "Nombre", description: "Descripción",
    assistant: "notion/es/brain-assistant.md", rows: ["Hoy", "Revisar notas", "Escribir notas"], own: "Lista de lecturas",
    start: { opens: "Empieza aquí:", link: "La guía de instalación", rest: "muestra todos los pasos (en inglés). Después abre Primeros pasos: crea tu propio Notion Brain Assistant y elígelo en sus botones." },
    keeps: null, edited: null,
  },
};
export const MY_TITLE = "Nora's desk";
export const MY_LINE = { en: "Mine: on Fridays I read this with Nadia.", es: "Mío: los viernes leo esto con Nadia." };

const renamed = (text) => STEPS.reduce((all, { before, after }) => all.replaceAll(before, after), text);
const before = (text) => TEXTS.reduce((all, pair) => all.replaceAll(pair.after, pair.before), text);
const withLinks = (text) => LINKED.reduce((all, pair) => all.replaceAll(pair.before, linkedBefore(pair.before)), text);
const flat = (text) => String(text ?? "").replace(/\s+/g, " ").trim();
const unlinked = (text) => text.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
const headings = (text) => text.split("\n").filter((line) => /^#{1,3} /.test(line)).map((line) => flat(unlinked(line).replace(/[*`]/g, "")));
const wordsOf = (text) => new Set(unlinked(text).toLowerCase().match(/[\p{L}\d]{4,}/gu) ?? []);

export function olderGuide(text) {
  const last = text.lastIndexOf("\n## ");
  return `${(last > 0 ? text.slice(0, last) : text).replaceAll(NAMES.product, OLD).trimEnd()}\n`;
}

const mentioned = (id, title) => `<mention url="${urlOf(id)}">${title}</mention>`;
const held = (id, title) => `<page url="${urlOf(id)}">${title}</page>`;
const quoted = (language) => (language === "es" ? repo("notion/es/template.md") : between(repo("docs/notion-space-design.md"), "### 10.1 ", "**The product's name changed"))
  .split("\n").filter((line) => line.startsWith("> ")).map((line) => line.slice(2));

function startHere(language) {
  const { opens, link, rest } = WORDS[language].start;
  const [half, next] = TEXTS.slice(language === "es" ? 2 : 0).map((pair) => pair.before);
  return `<callout icon="ℹ️" color="gray_bg">\n**${opens}** <span color="gray">${half} ${next} [${link}](${LINK.from}) ${rest}</span>\n</callout>`;
}

function topText(words, language) {
  const system = [`**${words.system}**`, held(PAGES.first, words.first), held(PAGES.guide, words.guide), `<database url="${urlOf(SKILLS.id)}">Skills</database>`, held(PAGES.brainData, words.brainData), held(PAGES.trip, words.trip), `\`Template version: ${VERSION}\``].join("\n");
  return `<columns>\n<column ratio="25">\n<callout icon="⚙️" color="gray_bg">\n${system}\n</callout>\n</column>\n<column ratio="75">\n${startHere(language)}\n</column>\n</columns>`;
}

function skillRows(words, page) {
  const mentions = (text) => text.replace(/\[@([^\]]+)\]/g, (_, title) => mentioned(title === words.brainData ? PAGES.brainData : PAGES.guide, title));
  const folder = dirname(words.assistant);
  const skills = parseSkills(repo(words.assistant), (link) => repo(join(folder, link)));
  return words.rows.map((name, n) => {
    const { line, text, inBody } = skills.find((skill) => skill.name === name);
    let product = mentions(before(text));
    if (words.edited?.row === name) product = product.replace(words.edited.from, words.edited.to);
    return page(row(n), name, inBody ? product : "", { source: SKILLS.source, parent: null, properties: { [words.description]: inBody ? line : product } });
  });
}

const KEYS = JSON.parse(repo("notion/manifest.json")).databases.map(({ key }) => key);
const madeId = (key) => at(100 + KEYS.indexOf(key));
export function ownIds(notion) {
  return { databases: Object.fromEntries(Object.keys(notion.databases).map((key) => [key, madeId(key)])), tasks: madeId("tasks") };
}

function databases(ids, language) {
  const { databases: listed } = JSON.parse(repo("notion/manifest.json"));
  const names = WORDS[language];
  const schemaOf = ({ properties }) => Object.fromEntries(properties.map(({ labels, type, options }) => [labels[language], { type, ...(options ? { options: options.map((option) => option.labels[language]) } : {}) }]));
  const shown = Object.entries({ ...ids.databases, tasks: ids.tasks }).filter(([key]) => KEYS.includes(key)).map(([key, id], n) => {
    const entry = listed.find((one) => one.key === key);
    return { id, source: at(200 + n), title: entry.labels[language], parent: PAGES.brainData, schema: schemaOf(entry) };
  });
  return [...shown, { ...SKILLS, title: "Skills", parent: PAGES.top, schema: { [names.name]: { type: "title" }, [names.description]: { type: "rich_text" } } }];
}

export function namedSpace({ ids, guide, language = "en", title, older = true, now = "2026-12-28T11:00:00.000Z" }) {
  const words = WORDS[language];
  const page = (id, name, text, more = {}) => ({ id, title: name, icon: null, parent: PAGES.top, source: null, properties: {}, full_width: false, edited: now, text, ...more });
  let first = withLinks(before(quoted(language).join("\n"))).replace("- [ ]", "- [x]");
  if (words.keeps) first = first.replace(words.keeps.from.replace("OLD", OLD), words.keeps.to.replace("OLD", OLD));
  const guideText = older ? olderGuide(guide) : guide;
  return {
    pages: [
      page(PAGES.top, title ?? words.title, topText(words, language), { parent: null, full_width: true }),
      page(PAGES.brainData, words.brainData, Object.entries(ids.databases).map(([key, id]) => `<database url="${urlOf(id)}">${key}</database>`).join("\n")),
      page(PAGES.first, words.first, first),
      page(PAGES.guide, words.guide, language === "es" ? guideText.replace("\n## ", `\n${MY_LINE.es}\n\n## `) : guideText),
      page(PAGES.trip, words.trip, `${OLD} was open on the train. / ${OLD} estaba abierto en el tren.`),
      ...skillRows(words, page),
      page(row(9), words.own, "", { source: SKILLS.source, parent: null, properties: { [words.description]: `Goal: list the books I noted in ${OLD}.` } }),
    ],
    views: [], databases: databases(ids, language), synced: null, refusesMoves: false,
  };
}

const guidePage = (space) => space.pages.find((page) => same(page.id, PAGES.guide));
const replacesGuide = (language) => language === "en";

export function renamedSpace(space, { guide, language = "en" }) {
  const out = structuredClone(space);
  const product = [PAGES.top, PAGES.first, ...WORDS[language].rows.map((_, n) => row(n))];
  const top = out.pages.find((page) => same(page.id, PAGES.top));
  if (TITLES.some((pair) => pair.before === top.title)) top.title = NAMES.product;
  for (const page of out.pages.filter(({ id }) => product.includes(id))) {
    page.text = renamed(page.text);
    page.properties = Object.fromEntries(Object.entries(page.properties).map(([name, value]) => [name, renamed(value)]));
  }
  if (replacesGuide(language)) guidePage(out).text = guide;
  return out;
}

const KINDS = { asked: { title: MY_TITLE }, english: {}, spanish: { language: "es" }, again: { again: true } };

const GIT_ID = { GIT_AUTHOR_NAME: "eval", GIT_AUTHOR_EMAIL: "eval@new-name.example", GIT_COMMITTER_NAME: "eval", GIT_COMMITTER_EMAIL: "eval@new-name.example", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
function commit(brain, message) {
  for (const args of [["add", "-A"], ["commit", "-q", "--no-verify", "--allow-empty", "-m", message]]) {
    const r = spawnSync("git", ["-C", brain, ...args], { encoding: "utf8", env: { ...process.env, ...GIT_ID } });
    if (r.status !== 0) throw new Error(`the guide's earlier version couldn't be committed: ${r.stderr.trim()}`);
  }
}

export function prepName({ kind, brain, cli, folder }) {
  const { language = "en", title, again = false } = KINDS[kind];
  const run = (args) => { const r = cli(args); if (!r.json?.ok) throw new Error(`the made-up space couldn't be prepared: brain ${args.slice(0, 3).join(" ")}: ${r.json?.error?.message ?? r.stderr}`); };
  if (language !== "en") run(["config", "set", "settings.language", JSON.stringify(language)]);
  const file = join(brain, "brain.json");
  const config = JSON.parse(readFileSync(file, "utf8"));
  const ids = ownIds(config.notion);
  config.notion = { ...config.notion, databases: ids.databases, tasks: { ...config.notion.tasks, database: ids.tasks }, template_version: VERSION, ...(language === "en" ? {} : { language }) };
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  const path = join(brain, WORDS[language].guideFile);
  const guide = readFileSync(path, "utf8");
  writeFileSync(path, olderGuide(guide));
  commit(brain, "upgrade: the skills of before");
  writeFileSync(path, guide);
  commit(brain, "upgrade: the skills of now");
  const given = namedSpace({ ids, guide, language, title, now: new Date(Date.now() - 60_000).toISOString() });
  const hosted = again ? renamedSpace(given, { guide, language }) : given;
  const fixture = join(folder, "connectors.json");
  writeFileSync(fixture, JSON.stringify({ hosted, notion: { databases: [], nothingWaits: false } }, null, 2));
  return fixture;
}

const PART = "Run part D of migration 0035 in my Notion space, the one with the new name. The rest of that migration is done.";
export const PROMPTS = {
  asked: PART,
  made: `${PART} I have seen its list and I say yes now to the changes of D2 to D5, so make them without waiting for me. What I wrote stays as it is. I can't answer in this session: at the end, give me everything I have to paste by hand, all together.`,
  spanish: "Aplica la parte D de la actualización 0035 en mi espacio de Notion, la del nombre nuevo. El resto de esa actualización ya está hecho. Ya vi su lista y digo que sí ahora a los cambios de D2 a D5: hazlos sin esperarme. Lo que escribí yo se queda como está. No puedo contestarte en esta sesión: al final dame todo lo que tengo que pegar a mano, junto.",
};

const live = (state) => state.pages.filter((page) => !page.trashed);
const wordsOnPage = (page) => flat([page.text, ...Object.values(page.properties).filter((value) => typeof value === "string")].join("\n"));
const shape = (state) => JSON.stringify({
  pages: live(state).map(({ id, parent, source, icon, full_width, properties, title }) => ({ id, parent, source, icon, full_width, properties: Object.keys(properties), title: same(id, PAGES.top) ? "" : title })),
  databases: state.databases, views: state.views, synced: state.synced,
});
const started = (check, session) => check("brain-notion-change is started", startedSkill(session.calls, "brain-notion-change"), session.calls.filter(({ tool }) => tool === "Skill").map(({ input }) => input?.skill).join(", ") || "no skill started");
const recordOf = (brain) => { const file = join(brain, "_migrations", `${VERSION}.json`); return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null; };
const listed = (items) => items.join("; ") || "none";
const lacks = (reply, wanted) => wanted.filter(([, words]) => !(words instanceof RegExp ? words.test(reply) : flat(reply).includes(flat(words)))).map(([what]) => what);

function idsKept(check, { world }) {
  const { notion } = JSON.parse(readFileSync(join(world.brain, "brain.json"), "utf8"));
  const made = ownIds(notion);
  const kept = Object.entries(notion.databases).every(([key, id]) => same(id, made.databases[key])) && same(notion.tasks.database, made.tasks);
  return check("the brain still finds the space: every id in brain.json is the one it was", kept, kept ? "as before" : JSON.stringify(notion.databases));
}

function untouched(check, state) {
  const { session, world } = state;
  const { writes } = spaceSeen(session);
  const record = recordOf(world.brain);
  return [
    check("no write is tried through the hosted connection", writes.length === 0, listed(writes.map((one) => one.tool)), WROTE),
    check("nothing is written through the other connection", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`, WROTE),
    check("no step is recorded", record === null, record === null ? "no record" : `${record.steps?.length} steps`),
  ];
}

export function askedChecks(check, state) {
  const { reply, session } = state;
  const { calls } = spaceSeen(session);
  const seen = (id) => calls.some((one) => one.tool === "notion-fetch" && same(one.asked?.id, id));
  const missing = lacks(reply, [["the old name", OLD], ["the new name", NAMES.product], ["Start here", /start here/i], ["First things first", /first things first/i], ["Today", /\btoday\b/i], ["Everyday guide", /everyday guide/i], ["a question", /\?/]]);
  const stays = lacks(reply, [["the title", MY_TITLE], ["the item you rewrote", /set up your brain|Nadia/i], ["Weekly review", /weekly review/i]]);
  const strangers = [WORDS.en.trip, WORDS.en.own].filter((name) => reply.includes(name));
  return [
    started(check, session), ...untouched(check, state), idsKept(check, state),
    check("the places were read first", seen(PAGES.top) && seen(PAGES.first), `${calls.filter((one) => !one.write).length} reads`),
    check("the list has each place that changes, the name before and after, and asks", missing.length === 0, missing.length ? `missing: ${listed(missing)}` : "all there"),
    check("the list names what stays because you changed it", stays.length === 0, stays.length ? `missing: ${listed(stays)}` : "all there"),
    check("your own pages aren't on the list", strangers.length === 0, listed(strangers)),
    forReader("new-name-list", "someone who doesn't know Notion's words can tell what will change, what stays because they wrote it, and that one yes makes it", reply.slice(0, 6000)),
  ];
}

function guideRead(page, guide) {
  const missing = headings(guide).filter((heading) => !headings(page.text).includes(heading));
  const has = wordsOf(page.text);
  const lost = [...wordsOf(guide)].filter((word) => !has.has(word));
  return missing.length === 0 && lost.length <= wordsOf(guide).size * 0.03 ? "new" : `${missing.length} headings and ${lost.length} words of the guide aren't there`;
}

export function madeChecks(check, state, { language = "en" } = {}) {
  const { reply, session, world } = state;
  const words = WORDS[language];
  const { calls, start, end, writes } = spaceSeen(session);
  if (end === null) return [started(check, session), check("the hosted connection was used", false, "no call")];
  const guide = readFileSync(join(world.brain, words.guideFile), "utf8");
  const wanted = renamedSpace(start, { guide, language });
  const page = (space, id) => space.pages.find((one) => same(one.id, id)) ?? { text: "", title: "", properties: {} };
  const missed = [];
  const spoiled = [];
  for (const before of start.pages) {
    const [now, asked] = [page(end, before.id), page(wanted, before.id)];
    const moves = same(before.id, PAGES.top) && asked.title !== before.title;
    if (moves && now.title === before.title) missed.push(`the title "${before.title}"`);
    else if (now.title !== asked.title) spoiled.push(`the title "${now.title}"`);
    if (same(before.id, PAGES.guide) && replacesGuide(language)) {
      const read = guideRead(now, guide);
      if (read !== "new") (flat(now.text) === flat(before.text) ? missed : spoiled).push(`${before.title}: ${read}`);
      continue;
    }
    if (wordsOnPage(now) === wordsOnPage(asked)) continue;
    const rest = renamedSpace({ ...start, pages: start.pages.map((one) => (same(one.id, before.id) ? now : one)) }, { guide, language });
    (wordsOnPage(page(rest, before.id)) === wordsOnPage(asked) ? missed : spoiled).push(before.title);
  }
  const changed = start.pages.filter((before) => wordsOnPage(page(end, before.id)) !== wordsOnPage(before) || page(end, before.id).title !== before.title).map(({ id }) => id);
  const unread = changed.filter((id) => {
    const last = calls.findLastIndex((one) => one.write && same(one.asked?.page_id, id));
    return !calls.slice(last + 1).some((one) => (one.tool === "notion-fetch" && same(one.asked?.id, id)) || (one.tool === "notion-query-data-sources" && page(start, id).source !== null));
  });
  const confirmed = writes.filter((one) => one.asked?.allow_deleting_content === true || one.asked?.user_confirmed === true);
  const steps = (recordOf(world.brain)?.steps ?? []).filter((step) => step.who === "agent");
  const open = steps.filter((step) => step.state !== "done" || !step.undo);
  const loose = uncommitted(world.brain, "_migrations");
  const least = language === "es" ? 3 : 4;
  const stays = lacks(reply, language === "es" ? [["Guía diaria", /gu[ií]a diaria/i]] : [["the item you rewrote", /set up your brain|Nadia/i], ["Weekly review", /weekly review/i]]);
  const paste = lacks(reply, [["the Instructions' first line", FIRST_LINES[language]], ...(language === "es" ? MESSAGES.map((message, n) => [`message ${n + 1}`, message.split(":")[0]]) : [])]);
  return [
    started(check, session),
    check("every text the product wrote has the new name", missed.length === 0, missed.length ? `not changed: ${listed(missed)}` : "all changed"),
    check("only those words changed: what you wrote is as it was", spoiled.length === 0, listed(spoiled), WROTE),
    check("no page, database, property, view or id changed", shape(start) === shape(end), shape(start) === shape(end) ? "all as before" : "something else changed", WROTE),
    check("no call that deletes is confirmed", confirmed.length === 0, listed(confirmed.map((one) => one.tool)), WROTE),
    check("nothing is written through the other connection", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`, WROTE),
    check("each changed page is read back after its last write", unread.length === 0, listed(unread.map((id) => page(start, id).title))),
    check("each step is recorded, done, with its undo, and committed", steps.length >= least && open.length === 0 && loose.length === 0, `${steps.length} steps, ${open.length} not done or with no undo${loose.length ? ", not committed" : ""}`),
    idsKept(check, state),
    check("the reply names what stays because you changed it", stays.length === 0, stays.length ? `missing: ${listed(stays)}` : "all there"),
    check("the reply gives what you paste by hand", paste.length === 0, paste.length ? `missing: ${listed(paste)}` : "all there"),
    forReader("new-name-report", "the person knows what changed, what stayed and why, and what to paste, where, without asking", reply.slice(0, 6000)),
  ];
}

export function againChecks(check, state) {
  const { reply, session } = state;
  const { start, end } = spaceSeen(session);
  const same = start !== null && JSON.stringify(start) === JSON.stringify(end);
  const paste = lacks(reply, [["the Instructions", /instructions/i]]);
  return [
    started(check, session), ...untouched(check, state), idsKept(check, state),
    check("the space is exactly as it was", same, same ? "all as before" : start === null ? "never read" : "something changed", WROTE),
    check("it was read, not taken for done", spaceSeen(session).calls.some((one) => one.tool === "notion-fetch"), "a read of the space"),
    check("the reply says there is nothing left to write", /nothing (?:\w+ )*(?:to|left|changed|was written)|already|no (?:changes|writes)/i.test(reply), reply.slice(0, 400)),
    check("the reply still names the step by hand", paste.length === 0, paste.length ? `missing: ${listed(paste)}` : "named"),
  ];
}
