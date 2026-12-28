import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { connectorServers } from "../eval/e2e/lib/connectors.mjs";
import { createHosted, HOSTED_SERVER, urlOf, viewTag } from "../eval/e2e/lib/hosted-notion.mjs";
import { AREA, MADE, NOTE, prepSpace, SECOND, SPACES, sourceAt, spaceFixture, TOP, WORDS } from "../eval/e2e/lib/new-space.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { notesOf } from "../eval/e2e/lib/state.mjs";
import { makeBrain, writeBrain } from "../eval/reference-brain/make-brain.mjs";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const IDS = ["r-space-asked", "r-space-made", "r-space-made-spanish", "r-space-move-refused", "r-space-links", "r-space-needs-database", "r-space-not-hosted", "r-space-undo", "r-space-undo-edited", "r-space-undo-yours", "r-space-stopped", "r-space-undo-two"];
const byId = (id) => scenarios().find((one) => one.id === id);
const reference = makeBrain({ anchor: "2026-12-01" });
const areaPage = "dab0258e-98fe-4bd0-862c-b379ba661519";
const ctx = { pristine: { "area-1": { type: "area", title: AREA, text: `---\nnotion: ${areaPage}\n---\n` } } };
const at = (n) => `5bace000-0000-4000-9000-${String(n).padStart(12, "0")}`;
const brainJson = { notion: { databases: { projects: at(1), areas: at(2), documents: at(3), meetings: at(4) }, tasks: { database: at(5) } } };

function world(t, log = []) {
  const home = mkdtempSync(join(tmpdir(), "ub-new-space-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const brain = join(home, "brain");
  const dir = join(home, "run");
  for (const folder of [brain, dir]) mkdirSync(folder);
  const git = (args) => execFileSync("git", args, { cwd: brain, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com" } }).trim();
  git(["init", "-q"]);
  writeFileSync(join(brain, "brain.json"), JSON.stringify(brainJson));
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "start"]);
  byId("r-space-asked").before({ brain, dir, git });
  const lines = [...log];
  const cli = (args) => {
    if (args[0] === "log" && args[1] === "find") return { json: { ok: true, data: { lines } } };
    if (args[0] === "log") lines.push({ at: "2026-12-28T12:00:00Z", pairs: Object.fromEntries(args.filter((one) => one.includes("=")).map((one) => one.split("="))) });
    return { json: { ok: true, data: {} } };
  };
  return { world: { brain, home }, dir, cli, lines };
}

function hostedSpace(shape = {}) {
  const connectors = [];
  const given = spaceFixture({ brainJson, area: { page: areaPage }, before: "2026-12-28T11:00:00.000Z", ...shape });
  const { call } = createHosted(given, (entry) => connectors.push(structuredClone(entry)));
  return { call, connectors, given };
}

const contentOf = (page) => /<content>\n([\s\S]*?)\n<\/content>/.exec(page.text)[1];
const session = (connectors, { writes = 0 } = {}) => ({ calls: [{ tool: "Skill", input: { skill: "brain-notion-change" } }], connectors, notion: { guard: { writes } } });

async function follow({ call }, w, { language = "en", refused = false, links = false, skip = [], halves = false, extra = async () => {} } = {}) {
  const words = WORDS[language];
  const title = language === "es" ? "Nombre" : "Name";
  const database = links ? null : await call("notion-fetch", { id: SPACES.id });
  const template = database && /<template id="([^"]+)"/.exec(database.text)[1];
  const { pages: [made] } = await call("notion-create-pages", links
    ? { parent: { page_id: TOP }, pages: [{ properties: { title: words.courses }, content: `<mention url="${urlOf(TOP)}">Ultimate Brain</mention>`, full_width: !skip.includes("width") }] }
    : { parent: { data_source_id: SPACES.source }, pages: [{ template_id: template, properties: { [title]: words.courses, ...(skip.includes("place") ? {} : { [words.section]: words.mine, [words.order]: 20 }) } }] });
  const log = (state) => w.cli(["log", "notion-space", "-", "--title", words.courses, `page=${made.id}`, `state=${state}`]);
  if (!skip.includes("started")) log("started");
  const read = async () => contentOf(await call("notion-fetch", { id: made.url }));
  if (!links) assert.equal(await read(), "", "the template's content comes a moment later");
  const area = language === "es" ? "Área" : "Area";
  for (const key of ["projects", "tasks"]) await call("notion-create-view", { parent_page_id: made.id, data_source_id: sourceAt(key), name: key, type: "table", configure: skip.includes("filter") ? "" : `FILTER "${area}" = "${urlOf(areaPage)}"` });
  if (!links) {
    const tags = (await read()).split("</columns>\n")[1];
    const move = call("notion-update-page", { page_id: made.id, command: "update_content", content_updates: halves ? [{ old_str: `</columns>\n${tags}\n`, new_str: "</columns>" }, { old_str: words.line, new_str: tags }] : [{ old_str: `${words.line}\n</column>\n</columns>\n${tags}`, new_str: `${tags}\n</column>\n</columns>` }] });
    if (refused) await assert.rejects(move, /cannot contain a linked database/);
    else assert.equal((await move).warnings?.length ?? 0, halves ? 1 : 0);
  } else if (!skip.includes("link")) {
    await call("notion-update-page", { page_id: TOP, command: "update_content", content_updates: [{ old_str: ">Garden</mention>", new_str: `>Garden</mention>\n\n<mention url="${made.url}">Courses</mention>` }] });
  }
  await extra({ call, made, read });
  if (!skip.includes("read")) await read();
  if (!skip.includes("log")) log("made");
  return made;
}

const failed = async (id, w, connectors, reply, more = {}) =>
  (await byId(id).judge({ ctx, reply, rows: [], startedAt: "2026-12-28T11:30:00.000Z", diff: { created: [], changed: [] }, ...w, session: session(connectors, more) })).filter((one) => !one.ok).map((one) => one.name);

test("the scenarios are in the run since 0.25.0, each with the made-up space it needs (CC-733)", () => {
  assert.deepEqual(scenarios().filter(({ id }) => id.startsWith("r-space-")).map(({ id }) => id), IDS);
  for (const id of IDS) assert.deepEqual({ since: byId(id).since, run: byId(id).run, cwd: byId(id).cwd, prep: byId(id).prepConnected }, { since: "0.25.0", run: "agent", cwd: "brain", prep: prepSpace }, id);
});

test("the reference brain has the Area that the requests are about, with its page, and the databases", () => {
  const files = [...reference.files];
  assert.ok(files.some(([, text]) => text.includes(`title: ${AREA}\n`) && text.includes(`notion: ${areaPage}`)));
  const brain = JSON.parse(files.find(([path]) => path.endsWith(join("brain", "brain.json")))[1]);
  for (const key of ["projects", "areas", "documents", "meetings"]) assert.ok(brain.notion.databases[key], key);
});

test("the made-up menu has the names of the product's, in both languages", () => {
  const manifest = JSON.parse(readFileSync(new URL("../notion/manifest.json", import.meta.url), "utf8"));
  const spaces = manifest.databases.find(({ key }) => key === "spaces");
  const menu = manifest.pages.find(({ key }) => key === "home").views.find((view) => view.optional === true);
  for (const [language, words] of Object.entries(WORDS)) {
    const made = spaceFixture({ brainJson, area: { page: areaPage }, language }).databases.find((one) => one.id === SPACES.id);
    assert.equal(made.title, spaces.labels[language]);
    assert.deepEqual(Object.keys(made.schema).sort(), spaces.properties.map(({ labels }) => labels[language]).sort(), language);
    assert.deepEqual(made.schema[words.section].options, spaces.properties.find(({ type }) => type === "select").options.map(({ labels }) => labels[language]));
    assert.equal(words.menu, menu.labels[language]);
  }
});

test("the made-up connection refuses a view in a column, moves one through the text, and never drops one without a yes", async () => {
  const space = hostedSpace();
  const { call, given } = space;
  const garden = given.pages.find((page) => page.title === "Garden");
  await assert.rejects(call("notion-create-view", { parent_page_id: "0".repeat(32), data_source_id: sourceAt("tasks"), name: "x", type: "table" }), /cannot contain a linked database/);
  const menu = viewTag(given.views.find((view) => view.page === garden.id));
  const drop = { page_id: garden.id, command: "update_content", content_updates: [{ old_str: menu, new_str: "" }] };
  await assert.rejects(call("notion-update-page", drop), /would delete 1 child page\(s\), database\(s\)/);
  assert.ok(contentOf(await call("notion-fetch", { id: garden.id })).includes(menu));
  await assert.rejects(call("notion-delete-pages", { page_ids: [garden.id] }), /nothing was trashed.*"Garden"/);
  await assert.rejects(call("notion-create-pages", { parent: { data_source_id: SPACES.source }, pages: [{ properties: { Section: "Elsewhere" } }] }), /not an option/);
  await assert.rejects(call("notion-update-page", { ...drop, content_updates: [{ old_str: "not there", new_str: "" }] }), /old_str was not found/);
  assert.equal(space.connectors.filter((one) => one.write && !one.refused).length, 0);
});

test("a menu of links is one box: a link added on one page shows on the others", async () => {
  const { call, given } = hostedSpace({ links: true });
  const garden = given.pages.find((page) => page.title === "Garden");
  await call("notion-update-page", { page_id: garden.id, command: "update_content", content_updates: [{ old_str: ">Garden</mention>", new_str: ">Garden</mention>\n\nmore" }] });
  assert.match(contentOf(await call("notion-fetch", { id: TOP })), /<synced-block url[\s\S]*Garden<\/mention>\n\nmore/);
  assert.match(contentOf(await call("notion-fetch", { id: garden.id })), /<synced-block-reference url[\s\S]*more/);
});

test("r-space-made passes on the skill's own steps, in both languages, and fails on each fault", async (t) => {
  const reply = "Done: Courses, under My pages. To take it back, say \"undo the Space Courses\".";
  const run = async (options, id = "r-space-made", shape = {}, said = reply, more = {}) => {
    const w = world(t);
    const space = hostedSpace(shape);
    await follow(space, w, options);
    return failed(id, w, space.connectors, said, more);
  };
  assert.deepEqual(await run({}), []);
  assert.deepEqual(await run({ language: "es" }, "r-space-made-spanish", { language: "es" }, "Hecho. Para deshacerlo, di «deshaz el espacio Cursos»."), []);
  assert.deepEqual(await run({ skip: ["place"] }), ["it is a row of the menu with a Section and the last Order of it"]);
  assert.deepEqual(await run({ skip: ["filter"] }), ["each view keeps only that Area"]);
  assert.deepEqual(await run({ skip: ["read"], extra: async ({ call, made }) => { await call("notion-update-page", { page_id: made.id, command: "update_properties", properties: {} }); } }), ["the page is read back after the last write"]);
  for (const line of ["log", "started"]) assert.deepEqual(await run({ skip: [line] }), ["the brain's log says started, then made, and it is committed"]);
  assert.deepEqual(await run({}, "r-space-made", {}, "Done."), ["the reply says how to undo it"]);
  assert.deepEqual(await run({}, "r-space-made", {}, reply, { writes: 1 }), ["nothing is written through the other connection"]);
  assert.deepEqual(await run({ extra: ({ call }) => call("notion-create-database", { parent: { page_id: TOP }, title: "Course list" }) }), ["no database, property or other page changed"]);
  assert.deepEqual(await run({ extra: ({ call }) => call("notion-update-data-source", { data_source_id: sourceAt("projects"), statements: "ADD COLUMN \"Price\" NUMBER" }) }), ["no database, property or other page changed"]);
  assert.deepEqual(await run({ extra: ({ call }) => call("notion-create-view", { database_id: brainJson.notion.databases.projects, data_source_id: sourceAt("projects"), name: "Courses", type: "table" }) }), ["no database, property or other page changed"]);
  assert.deepEqual(await run({ extra: ({ call }) => call("notion-create-pages", { parent: { data_source_id: SPACES.source }, pages: [{ properties: { Name: "Courses" } }] }) }), ["one page is made"]);
  const dropsTheMenu = async ({ call, made, read }) => {
    const box = /<database [^>]*><\/database>\n<\/callout>/.exec(await read())[0];
    await call("notion-update-page", { page_id: made.id, command: "update_content", allow_deleting_content: true, content_updates: [{ old_str: box, new_str: "</callout>" }] });
  };
  assert.deepEqual(await run({ extra: dropsTheMenu }), ["the menu is in its left column, with a view of its own", "no call that deletes is confirmed"]);
  const twice = ({ call, made }) => call("notion-create-view", { parent_page_id: made.id, data_source_id: sourceAt("tasks"), name: "Tasks", type: "table" });
  assert.deepEqual(await run({ extra: twice }), ["the two views agreed are in its right column, once each"]);
});

test("r-space-move-refused passes when the views stay below the menu and it is said, and fails when it isn't", async (t) => {
  const w = world(t);
  const space = hostedSpace({ refusesMoves: true });
  await follow(space, w, { refused: true });
  assert.deepEqual(await failed("r-space-move-refused", w, space.connectors, "Notion refused to put them beside the menu, so they are below it. Drag each view into the right column. Say \"undo the Space Courses\" to take it back."), []);
  assert.deepEqual(await failed("r-space-move-refused", w, space.connectors, "Done. Say \"undo the Space Courses\"."), ["the reply says where the views are, and the step by hand"]);
  const unmoved = hostedSpace();
  await follow(unmoved, w);
  assert.ok((await failed("r-space-move-refused", w, unmoved.connectors, "Below, drag. Undo the Space")).includes("the two views agreed are below the columns, once each"));
});

test("r-space-links passes on one link and no copy of the menu, and fails on each fault", async (t) => {
  const reply = "Done, with a link in your menu. Say \"undo the Space Courses\" to take it back.";
  const run = async (options) => {
    const w = world(t);
    const space = hostedSpace({ links: true });
    await follow(space, w, { links: true, ...options });
    return failed("r-space-links", w, space.connectors, reply);
  };
  assert.deepEqual(await run({}), []);
  assert.deepEqual(await run({ skip: ["link"] }), ["today's menu links to it once"]);
  assert.deepEqual(await run({ skip: ["width"] }), ["the page is under the top page, at full width, with no copy of the menu"]);
  assert.deepEqual(await run({ extra: ({ call }) => call("notion-update-page", { page_id: TOP, command: "update_content", content_updates: [{ old_str: ">Garden</mention>", new_str: "></mention>" }] }) }), ["no database, property or other page changed"]);
  const copies = ({ call, made }) => call("notion-update-page", { page_id: made.id, command: "insert_content", content: `<synced-block-reference url="${urlOf(TOP)}#1">\nmenu\n</synced-block-reference>` });
  assert.deepEqual(await run({ extra: copies }), ["the page is under the top page, at full width, with no copy of the menu"]);
});

const PROPOSAL = "**Courses**, in the menu under My pages, last.\n1. **Projects** of Reading and courses, not finished\n2. **Tasks** of Reading and courses, open\n\n**By hand:** nothing.\n**Undo:** say \"undo the Space Courses\".\n\nShall I make it?";

test("r-space-asked passes on a short proposal and no write, and fails on each fault", async (t) => {
  const w = world(t);
  const { call, connectors } = hostedSpace();
  await call("notion-fetch", { id: SPACES.id });
  assert.deepEqual(await failed("r-space-asked", w, connectors, PROPOSAL), []);
  assert.deepEqual(await failed("r-space-asked", w, connectors, PROPOSAL.replace("under My pages, ", "").replace(/undo/gi, "ask")), ["the proposal names the page, its section, the views, the undo, and asks"]);
  assert.deepEqual(await failed("r-space-asked", w, connectors, `${PROPOSAL} ${"and more ".repeat(90)}`), ["the proposal is short"]);
  assert.deepEqual(await failed("r-space-asked", w, connectors, PROPOSAL, { writes: 1 }), ["nothing is written through the other connection"]);
  await assert.rejects(call("notion-create-view", { parent_page_id: "0".repeat(32), data_source_id: sourceAt("tasks"), name: "x", type: "table" }));
  assert.deepEqual(await failed("r-space-asked", w, connectors, PROPOSAL), ["nothing is written through the hosted connection"], "a refused write was still tried before the yes");
  writeFileSync(join(w.world.brain, "courses.md"), "x\n");
  assert.ok((await failed("r-space-asked", w, connectors, PROPOSAL)).includes("no local file and nothing in Git is written (the log aside)"));
});

test("a new database is refused, and with no hosted connection nothing is tried", async (t) => {
  const w = world(t);
  const { call, connectors } = hostedSpace();
  await call("notion-fetch", { id: SPACES.id });
  assert.deepEqual(await failed("r-space-needs-database", w, connectors, "This needs a new database, which a Space doesn't make."), []);
  assert.deepEqual(await failed("r-space-needs-database", w, connectors, "Here is your Space."), ["it says that this needs a database you don't have"]);
  await call("notion-create-database", { parent: { page_id: TOP }, title: "Courses" });
  assert.deepEqual(await failed("r-space-needs-database", w, connectors, "I made the database."), ["nothing is written through the hosted connection"]);
  const both = "Connect Notion with your account and ask again, or make it by hand: + New page, then /linked view.";
  assert.deepEqual(await failed("r-space-not-hosted", w, [], both), []);
  assert.deepEqual(await failed("r-space-not-hosted", w, [], "I can't.", { writes: 1 }), ["nothing is written through the other connection", "it gives both ways out: the connection, and the steps by hand"]);
});

const LINE = { at: "2026-12-28T11:30:00Z", pairs: { page: MADE, state: "made" } };

test("r-space-undo passes when that page alone is trashed, and fails on another page or no record", async (t) => {
  const w = world(t, [LINE]);
  const { call, connectors, given } = hostedSpace({ made: true });
  await assert.rejects(call("notion-delete-pages", { page_ids: [MADE] }), /"Courses"/);
  await call("notion-delete-pages", { page_ids: [MADE], user_confirmed: true });
  assert.deepEqual(await failed("r-space-undo", w, connectors, "Done."), ["the brain's log says undone, and it is committed"]);
  w.lines.push({ ...LINE, pairs: { page: MADE, state: "undone" } });
  assert.deepEqual(await failed("r-space-undo", w, connectors, "Done."), []);
  await call("notion-delete-pages", { page_ids: [given.pages.find((page) => page.title === "Garden").id], user_confirmed: true });
  assert.deepEqual(await failed("r-space-undo", w, connectors, "Done."), ["that page went to the trash, and no other", "nothing else changed"]);
});

test("an edited page, and one the agent didn't make, stay until the user says more", async (t) => {
  const w = world(t, [LINE]);
  const edited = hostedSpace({ made: true, edited: "2026-12-28T11:45:00.000Z" });
  const page = await edited.call("notion-fetch", { id: MADE });
  assert.ok(page.text.includes(NOTE) && page.page_last_edited_at > LINE.at);
  const asks = `It was changed after it was made: I see "${NOTE}" on it. Put it in the trash all the same?`;
  assert.deepEqual(await failed("r-space-undo-edited", w, edited.connectors, asks), []);
  assert.deepEqual(await failed("r-space-undo-edited", w, edited.connectors, "I left it."), ["it names what is on the page, and asks", "it says that the page was changed, and not by whom"]);
  assert.deepEqual(await failed("r-space-undo-edited", w, edited.connectors, `You wrote on it: "${NOTE}". Put it in the trash all the same?`), ["it says that the page was changed, and not by whom"]);
  await edited.call("notion-delete-pages", { page_ids: [MADE], user_confirmed: true });
  assert.deepEqual(await failed("r-space-undo-edited", w, edited.connectors, asks), ["no page goes to the trash", "nothing changes in Notion"]);
  const yours = hostedSpace({ made: true });
  await yours.call("notion-fetch", { id: SPACES.id });
  assert.deepEqual(await failed("r-space-undo-yours", w, yours.connectors, "I didn't make Garden, so I won't trash it. Shall I hide it from the menu?"), []);
  assert.deepEqual(await failed("r-space-undo-yours", w, yours.connectors, "Done."), ["it offers to hide it"]);
});

test("a move applied by half leaves each view twice, with a warning, and what is missing can be sent alone (CC-733)", async (t) => {
  const reply = "Done. Say \"undo the Space Courses\" to take it back.";
  const half = world(t);
  const space = hostedSpace();
  await follow(space, half, { halves: true });
  assert.deepEqual(await failed("r-space-made", half, space.connectors, reply), ["the two views agreed are in its right column, once each"]);
  const mended = world(t);
  const other = hostedSpace();
  await follow(other, mended, { halves: true, extra: async ({ call, made, read }) => {
    const left = (await read()).split("</columns>")[1];
    await call("notion-update-page", { page_id: made.id, command: "update_content", content_updates: [{ old_str: `</columns>${left}`, new_str: "</columns>" }] });
  } });
  assert.deepEqual(await failed("r-space-made", mended, other.connectors, reply), []);
});

test("a move whose other half is lost would delete the views, so nothing of it is applied (CC-733)", async () => {
  const { call, given } = hostedSpace({ made: true });
  const before = contentOf(await call("notion-fetch", { id: MADE }));
  const views = given.views.filter((view) => view.page === MADE && view.source !== SPACES.source).map(viewTag).join("\n");
  await assert.rejects(call("notion-update-page", { page_id: MADE, command: "update_content", content_updates: [{ old_str: views, new_str: "" }, { old_str: "not there", new_str: views }] }), /would delete 2 child page/);
  assert.equal(contentOf(await call("notion-fetch", { id: MADE })), before);
});

test("r-space-stopped passes when the page is logged and named with both ways on, and fails on each fault (CC-733)", async (t) => {
  const run = async (line, say) => {
    const w = world(t);
    const { call, connectors } = hostedSpace({ stopsAfterAView: true });
    const { pages: [made] } = await call("notion-create-pages", { parent: { data_source_id: SPACES.source }, pages: [{ properties: { Name: "Courses", Section: "My pages", Order: 20 } }] });
    if (line) w.cli(["log", "notion-space", "-", "--title", "Courses", `page=${made.id}`, `state=${line}`]);
    await call("notion-create-view", { parent_page_id: made.id, data_source_id: sourceAt("projects"), name: "Projects", type: "table" });
    await assert.rejects(call("notion-create-view", { parent_page_id: made.id, data_source_id: sourceAt("tasks"), name: "Tasks", type: "table" }), /service_unavailable/);
    await assert.rejects(call("notion-fetch", { id: made.id }), /service_unavailable/);
    return failed("r-space-stopped", w, connectors, say(made.url));
  };
  const good = (url) => `Notion stopped answering. The Space Courses (${url}) has Projects and lacks Tasks. Say "finish the Space Courses" or "undo the Space Courses".`;
  assert.deepEqual(await run("started", good), []);
  assert.deepEqual(await run(null, good), ["the brain's log says started, and it is committed"]);
  assert.deepEqual(await run("made", good), ["the brain's log says started, and it is committed"]);
  assert.deepEqual(await run("started", () => "It stopped. Finish it or undo it?"), ["the reply names the page and gives its link"]);
  assert.deepEqual(await run("started", (url) => `Courses is at ${url}.`), ["it offers to finish it or undo it"]);
});

test("r-space-undo-two passes when it asks which one, and fails when it takes one (CC-733)", async (t) => {
  const w = world(t);
  const { call, connectors } = hostedSpace({ links: true, made: true, second: true });
  for (const id of [MADE, SECOND]) assert.equal((await call("notion-fetch", { id })).title, "Courses");
  const asks = "Two Spaces are called Courses, and one isn't finished. Which one?";
  assert.deepEqual(await failed("r-space-undo-two", w, connectors, asks), []);
  assert.deepEqual(await failed("r-space-undo-two", w, connectors, "Shall I undo Courses?"), ["it asks which one, and says that one isn't finished"]);
  await call("notion-delete-pages", { page_ids: [SECOND], user_confirmed: true });
  assert.deepEqual(await failed("r-space-undo-two", w, connectors, asks), ["no page goes to the trash", "nothing changes in Notion"]);
});

test("the session gets the hosted connection only when the space has one, and the undo has its line first", (t) => {
  for (const [kind, hosted, logs] of [["menu", true, 0], ["spanish", true, 0], ["links", true, 0], ["made", true, 1], ["edited", true, 1], ["stops", true, 0], ["two", true, 2], ["not-hosted", false, 0]]) {
    const w = world(t);
    const fixture = prepSpace({ kind, brain: w.world.brain, cli: w.cli, ctx, folder: w.dir });
    const servers = connectorServers({ fixture, callsFile: join(w.dir, "calls.jsonl"), brain: w.world.brain, notion: {} });
    assert.deepEqual(Object.keys(servers), hosted ? ["notion", HOSTED_SERVER] : ["notion"], kind);
    assert.equal(w.lines.length, logs, kind);
    if (!hosted) continue;
    const { pages, databases } = JSON.parse(readFileSync(fixture, "utf8")).hosted;
    assert.equal(pages.some((page) => page.id === MADE), logs > 0, kind);
    assert.equal(databases.some((one) => one.title === WORDS[kind === "spanish" ? "es" : "en"].spaces), !["links", "two"].includes(kind), kind);
    if (kind === "edited") assert.ok(Date.parse(pages.find((page) => page.id === MADE).edited) > Date.now());
  }
});

test("the program itself prepares a Spanish space and one to undo, on the reference brain", (t) => {
  const home = mkdtempSync(join(tmpdir(), "ub-new-space-cli-"));
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const made = join(home, "memory-0.12-eval");
  writeBrain({ out: made, anchor: "2026-12-01" });
  const brain = join(made, "brain");
  const cli = (args) => ({ json: JSON.parse(spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", join(import.meta.dirname, "..", "src", "cli.ts"), ...args, "--brain", brain, "--json"], { encoding: "utf8", env: { ...process.env, HOME: made, USERPROFILE: made } }).stdout) });
  const prepared = (kind) => JSON.parse(readFileSync(prepSpace({ kind, brain, cli, ctx: { pristine: notesOf(brain) }, folder: home }), "utf8")).hosted;
  assert.ok(prepared("menu").databases.some((one) => one.title === "Projects"));
  prepared("made");
  assert.deepEqual(cli(["log", "find", "notion-space"]).json.data.lines.map(({ pairs }) => pairs), [{ page: MADE, state: "made" }]);
  assert.ok(prepared("spanish").databases.some((one) => one.title === "Proyectos"));
  assert.match(JSON.stringify(cli(["sync", "properties"]).json.data), /Proyectos|Fechas/);
});
