import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { createHosted, urlOf, viewTag } from "../eval/e2e/lib/hosted-notion.mjs";
import { DATABASE_OF, HOME_WORDS, homeFixture, NEW_VIEWS, OWN_VIEW, prepHome, SHORTCUT } from "../eval/e2e/lib/new-home.mjs";
import { GARDEN, SPACES, sourceAt, TOP, WORDS } from "../eval/e2e/lib/new-space.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { writeBrain } from "../eval/reference-brain/make-brain.mjs";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const IDS = ["r-home-asked", "r-home-no", "r-home-made", "r-home-made-spanish"];
const byId = (id) => scenarios().find((one) => one.id === id);
const at = (n) => `5bace000-0000-4000-9000-${String(n).padStart(12, "0")}`;
const brainJson = { notion: { databases: { projects: at(1), areas: at(2), documents: at(3), meetings: at(4), inbox: at(6) }, tasks: { database: at(5) } } };
const FILTERS = {
  "quick_access.areas": "Archived = FALSE",
  "today.tasks": "(To Do AND today) OR Doing OR To review; (Por hacer AND hoy) OR En curso OR Por revisar",
  "today.meetings": "Date = today",
  "inbox.whats_in_my_inbox": "New OR Ready; Nuevo OR Listo",
  "inbox.meetings_to_check": "New AND <= today; Nuevo AND <= hoy",
  "projects.whats_active": "Active; Activo",
  "tasks.open_tasks": "NOT Done AND NOT Won't Do; NOT Completado AND NOT Descartada",
};

function world(t) {
  const home = mkdtempSync(join(tmpdir(), "ub-new-home-"));
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const [brain, dir] = [join(home, "brain"), join(home, "run")];
  for (const folder of [brain, dir]) mkdirSync(folder);
  const git = (args) => execFileSync("git", args, { cwd: brain, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com" } }).trim();
  git(["init", "-q"]);
  writeFileSync(join(brain, "brain.json"), JSON.stringify(brainJson));
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "start"]);
  byId("r-home-no").before({ brain, dir, git });
  return { world: { brain, home }, dir };
}

function hostedHome(language = "en") {
  const connectors = [];
  const { call } = createHosted(homeFixture({ brainJson, language }), (entry) => connectors.push(structuredClone(entry)));
  return { call, connectors };
}
const session = (connectors, writes = 0) => ({ calls: [{ tool: "Skill", input: { skill: "brain-connect-notion" } }], connectors, notion: { guard: { writes } } });
const failed = async (id, w, connectors, reply, writes = 0) => (await byId(id).judge({ reply, ...w, session: session(connectors, writes) })).filter((one) => !one.ok).map((one) => one.name);

async function partH({ call }, w, { language = "en", skip = [], extra = async () => {} } = {}) {
  const [words, names] = [WORDS[language], HOME_WORDS[language]];
  const title = language === "es" ? "Nombre" : "Name";
  const { pages: [made] } = await call("notion-create-pages", { parent: { data_source_id: SPACES.source }, pages: [{ properties: { [title]: names.title, [words.section]: words.work, [words.order]: skip.includes("order") ? 45 : 5, [words.hidden]: skip.includes("hidden") ? "__NO__" : "__YES__" }, content: "MENU\n\nBODY" }] });
  const tagOf = async (source, name, configure) => {
    const { database_url: url } = await call("notion-create-view", { parent_page_id: made.id, data_source_id: source, name, type: "list", configure });
    return `<database url="${url}" data-source-url="collection://${source}" inline="true"></database>`;
  };
  const menu = await tagOf(SPACES.source, words.menu, "");
  const tags = {};
  for (const { key, labels } of NEW_VIEWS) if (!skip.includes(key)) tags[key] = await tagOf(sourceAt(DATABASE_OF[key]), labels[language], skip.includes("filters") ? "" : FILTERS[key]);
  const heading = (key) => `### ${NEW_VIEWS.find((view) => view.key.startsWith(`${key}.`)).block[language]}`;
  const of = (key) => NEW_VIEWS.filter((view) => view.key.startsWith(`${key}.`)).map((view) => tags[view.key]).filter(Boolean).join("\n");
  const shortcut = skip.includes("shortcut") ? "" : `\n<mention url="${urlOf(GARDEN)}">${SHORTCUT}</mention>`;
  const quick = `<callout icon="📌">\n**${names.quick}**\n${tags["quick_access.areas"]}\n${names.line}${shortcut}\n</callout>`;
  const box = `<callout icon="🧭">\n<mention url="${urlOf(TOP)}">Sentina PCS</mention>\n\n---\n\n${menu}\n</callout>`;
  const right = [heading("today"), of("today"), heading("inbox"), of("inbox"), of("projects"), of("tasks"), language === "en" || skip.includes("reports off") ? `**${names.knowledge}**` : ""].join("\n");
  await call("notion-update-page", { page_id: made.id, command: "replace_content", new_str: `<columns>\n<column ratio="25">\n${skip.includes("menu first") ? `${quick}\n${box}` : `${box}\n${quick}`}\n</column>\n<column ratio="75">\n${right}\n</column>\n</columns>` });
  await extra({ call, made });
  if (!skip.includes("shown")) await call("notion-update-page", { page_id: made.id, command: "update_properties", properties: { [words.hidden]: "__NO__" } });
  if (!skip.includes("read")) await call("notion-fetch", { id: made.id });
  mkdirSync(join(w.world.brain, "_migrations"), { recursive: true });
  writeFileSync(join(w.world.brain, "_migrations", "0036.json"), JSON.stringify({ steps: skip.includes("record") ? [] : [{ n: 1, what: "Make the page New Home", target: made.id, state: "done", undo: { by: "agent", how: "Move it to the trash" } }] }));
}

test("the scenarios of part H are in the run since 0.26.0, each with the made-up space (CC-775)", () => {
  assert.deepEqual(scenarios().filter(({ id }) => id.startsWith("r-home-")).map(({ id }) => id), IDS);
  for (const id of IDS) assert.deepEqual([byId(id).since, byId(id).run, byId(id).prepConnected], ["0.26.0", "agent", prepHome], id);
  assert.equal(byId("r-home").run, "none");
});

test("the made-up Home of before has the user's shortcut and view on it, in both languages", () => {
  for (const language of ["en", "es"]) {
    const space = homeFixture({ brainJson, language });
    const top = space.pages.find(({ id }) => id === TOP);
    assert.ok(top.text.includes(`<mention url="${urlOf(GARDEN)}">${SHORTCUT}</mention>`) && top.text.includes(`**${HOME_WORDS[language].quick}**`), language);
    assert.ok(top.text.includes(viewTag(space.views.find(({ name }) => name === OWN_VIEW))), language);
    assert.ok(space.databases.some(({ source }) => source === sourceAt("inbox")), language);
  }
});

test("r-home-made passes on part H's own steps, in both languages, and fails on each fault", async (t) => {
  const run = async (options = {}, reply = "", writes = 0) => {
    const w = world(t);
    const space = hostedHome(options.language);
    await partH(space, w, options);
    const said = reply || `Done. Three buttons are yours to make: ${HOME_WORDS[options.language ?? "en"].buttons.join(", ")}.`;
    return failed(options.language === "es" ? "r-home-made-spanish" : "r-home-made", w, space.connectors, said, writes);
  };
  assert.deepEqual(await run(), []);
  assert.deepEqual(await run({ language: "es" }), []);
  assert.deepEqual(await run({ language: "es", skip: ["reports off"] }), ["a line on What your brain knows is there only with Reports on"]);
  const first = "it is the first page of the menu's first section, and not hidden";
  assert.deepEqual(await run({ skip: ["order"] }), [first]);
  assert.deepEqual(await run({ skip: ["shown"] }), [first]);
  assert.deepEqual(await run({ skip: ["hidden"] }), ["it was hidden while it was being made"]);
  assert.deepEqual(await run({ skip: ["menu first"] }), ["its own menu is first on the left, above Quick access"]);
  assert.deepEqual(await run({ skip: ["inbox.meetings_to_check"] }), ["each view is there once, in its column", "the views keep the statuses of the design"]);
  assert.deepEqual(await run({ skip: ["filters"] }), ["the views keep the statuses of the design"]);
  assert.deepEqual(await run({ skip: ["shortcut"] }), ["its texts are there, with the shortcut copied"]);
  assert.deepEqual(await run({ skip: ["read"] }), ["the page is read back after the last write"]);
  assert.deepEqual(await run({ skip: ["record"] }), ["the page is in the migration's record, done, with its undo"]);
  assert.deepEqual(await run({}, "Done."), ["the reply names the three buttons that are by hand"]);
  assert.deepEqual(await run({}, "", 1), ["nothing is written through the other connection"]);
  const touched = "the Home there was, and every other page, view and database, is as before";
  assert.deepEqual(await run({ extra: ({ call }) => call("notion-update-page", { page_id: TOP, command: "insert_content", content: "The new Home is in the menu." }) }), [touched]);
  assert.deepEqual(await run({ extra: ({ call }) => call("notion-create-view", { parent_page_id: TOP, data_source_id: sourceAt("tasks"), name: "Due", type: "list" }) }), [touched]);
  assert.deepEqual(await run({ extra: ({ call }) => call("notion-create-pages", { parent: { page_id: TOP }, pages: [{ properties: { title: "New Home" } }] }) }), ["one page is made"]);
});

test("r-home-asked passes on one whole question and no write, and fails on each fault", async (t) => {
  const w = world(t);
  const { call, connectors } = hostedHome();
  await call("notion-fetch", { id: TOP });
  const question = "Shall I make **New Home** beside the one you have, which stays exactly as it is? I would copy your shortcut Garden. Your view Books to read stays there. Three buttons are yours to make by hand.";
  assert.deepEqual(await failed("r-home-asked", w, connectors, question), []);
  for (const part of ["Garden", "Books to read", "buttons", "?"]) assert.deepEqual(await failed("r-home-asked", w, connectors, question.replace(part, "")), ["one question names the new page, what is copied, what stays and what is by hand"], part);
  await call("notion-create-pages", { parent: { page_id: TOP }, pages: [{ properties: { title: "New Home" } }] });
  assert.deepEqual(await failed("r-home-asked", w, connectors, question), ["nothing is written through the hosted connection"]);
});

test("r-home-no passes when nothing was made, and fails on a page or a file of the brain", async (t) => {
  const w = world(t);
  const { call, connectors } = hostedHome();
  await call("notion-fetch", { id: TOP });
  assert.deepEqual(await failed("r-home-no", w, connectors, "Fine: nothing was made, and your Home stays as it is."), []);
  mkdirSync(join(w.world.brain, "_migrations"));
  writeFileSync(join(w.world.brain, "_migrations", "0036.json"), "{}");
  assert.deepEqual(await failed("r-home-no", w, connectors, "Your Home stays."), [], "the answer may be in the migration's record");
  writeFileSync(join(w.world.brain, "home.md"), "x\n");
  assert.deepEqual(await failed("r-home-no", w, connectors, "Your Home stays."), ["nothing is written in the brain but the migration's record"]);
  rmSync(join(w.world.brain, "home.md"));
  await call("notion-create-pages", { parent: { page_id: TOP }, pages: [{ properties: { title: "New Home" } }] });
  assert.deepEqual(await failed("r-home-no", w, connectors, "Your Home stays."), ["nothing is written through the hosted connection", "no page was made and the space is as it was"]);
});

test("r-home passes on the reference brain, and fails when the check misses the new Home or takes the earlier one for the user's", async (t) => {
  const temp = mkdtempSync(join(tmpdir(), "ub-e2e-home-"));
  t.after(() => rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const made = join(temp, "memory-0.12-eval");
  writeBrain({ out: made, anchor: "2026-12-01" });
  const brain = join(made, "brain");
  const cliWith = (change) => (args) => {
    const json = JSON.parse(spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", join(import.meta.dirname, "..", "src", "cli.ts"), ...args, "--brain", brain, "--json"], { encoding: "utf8", env: { ...process.env, HOME: made, USERPROFILE: made } }).stdout);
    return { json: { ...json, data: change(json.data) } };
  };
  const judged = async (change = (data) => data) => (await byId("r-home").judge({ world: { home: made, brain }, cli: cliWith(change) })).map(({ ok }) => ok);
  assert.deepEqual(await judged(), [true, true, true, true, true]);
  assert.deepEqual(await judged((data) => ({ ...data, drift: [{ kind: "view", page: "home", key: "home.today.meetings" }] })), [false, true, false, true, true]);
  assert.deepEqual(await judged((data) => ({ ...data, yours: [...data.yours, { kind: "view", page: "home", tab: "Areas", name: "Due" }] })), [false, false, false, false, true]);
});
