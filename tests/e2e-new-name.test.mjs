import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

import { connectorServers } from "../eval/e2e/lib/connectors.mjs";
import { createHosted, HOSTED_SERVER } from "../eval/e2e/lib/hosted-notion.mjs";
import { FIRST_LINES, MESSAGES, MY_LINE, MY_TITLE, OLD, olderGuide, ownIds, PAGES, prepName, renamedSpace, SKILLS, TEXTS, WORDS } from "../eval/e2e/lib/new-name.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { writeBrain } from "../eval/reference-brain/make-brain.mjs";
import { NAMES } from "../scripts/product-name.mjs";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const IDS = ["r-name-asked", "r-name-made", "r-name-made-spanish", "r-name-again"];
const KIND = { "r-name-asked": "asked", "r-name-made": "english", "r-name-made-spanish": "spanish", "r-name-again": "again" };
const byId = (id) => scenarios().find((one) => one.id === id);
const GUIDE = "# Sentina PCS: Everyday Guide\n\nRead [the full guide](guide.md) for the rest.\n\n## Each morning\n\nSay \"catch up\".\n\n## Once a month\n\nLook at your goals.\n";
const START = { notion: { databases: { projects: "a", areas: "b", documents: "c", inbox: "d" }, tasks: { database: "e" }, template_version: "0034" } };

function world(t, id) {
  const home = mkdtempSync(join(tmpdir(), "ub-new-name-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const brain = join(home, "brain");
  const dir = join(home, "run");
  for (const folder of [brain, dir]) mkdirSync(folder);
  const git = (args) => execFileSync("git", args, { cwd: brain, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com" } }).trim();
  git(["init", "-q"]);
  writeFileSync(join(brain, "brain.json"), JSON.stringify(START));
  for (const { guideFile } of Object.values(WORDS)) {
    mkdirSync(dirname(join(brain, guideFile)), { recursive: true });
    writeFileSync(join(brain, guideFile), GUIDE);
  }
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "start"]);
  const fixture = prepName({ kind: KIND[id], brain, cli: () => ({ json: { ok: true, data: {} } }), folder: dir });
  git(["add", "-A"]);
  git(["commit", "-q", "--allow-empty", "-m", "connected"]);
  const connectors = [];
  const { hosted } = JSON.parse(readFileSync(fixture, "utf8"));
  const { call } = createHosted(hosted, (entry) => connectors.push(structuredClone(entry)));
  return { brain, dir, git, call, connectors, hosted, fixture };
}

const contentOf = (page) => /<content>\n([\s\S]*?)\n<\/content>/.exec(page.text)[1];
const propertiesOf = (page) => JSON.parse(/<properties>\n([\s\S]*?)\n<\/properties>/.exec(page.text)[1]);
const said = {
  en: `Changed: the title, Start here, First things first, Today and Everyday guide.\nYours, so left: the item "Set up your brain" and Weekly review.\nPaste in the Instructions:\n${FIRST_LINES.en}`,
  es: `Cambié el título y las skills. Guía diaria se queda: tiene una línea tuya.\nPega:\n${FIRST_LINES.es}\n${MESSAGES.join("\n")}`,
};

function record(w, steps, { committed = true } = {}) {
  mkdirSync(join(w.brain, "_migrations"), { recursive: true });
  writeFileSync(join(w.brain, "_migrations", "0035.json"), JSON.stringify({ migration: "0035", steps }));
  if (committed) { w.git(["add", "-A"]); w.git(["commit", "-q", "-m", "migration 0035"]); }
}
const step = (n, more = {}) => ({ n, what: "x", who: "agent", target: PAGES.top, before: "x", undo: { by: "agent", how: "back" }, state: "done", ...more });

const OLD_LINK = "https://example.com/get-started";
const NEW_LINK = "https://github.com/superuser-pal/sentina-pcs/blob/main/docs/es/setup.md";
const linked = (text, address) => text.replace(/la guía de instalación/i, (words) => `[${words}](${address})`);

async function follow(w, { language = "en", skip = [], extra = async () => {} } = {}) {
  const words = WORDS[language];
  const { call, hosted } = w;
  const databases = Object.values(ownIds(START.notion).databases);
  const parentOf = async (id) => /<parent-page url="([^"]+)" title="([^"]*)"/.exec((await call("notion-fetch", { id })).text);
  const [, brainData, title] = await parentOf(databases[0]);
  assert.equal(title, words.brainData);
  const [, top] = await parentOf(brainData);
  if (!skip.includes("title")) await call("notion-update-page", { page_id: PAGES.top, command: "update_properties", properties: { title: NAMES.product } });
  const edits = (text) => TEXTS.flatMap(({ before, after }) => [{ old_str: before, new_str: after }, { old_str: linked(before, OLD_LINK), new_str: linked(after, NEW_LINK) }].filter(({ old_str: from }) => text.includes(from)).slice(0, 1));
  for (const id of [top, PAGES.first]) {
    const asked = edits(contentOf(await call("notion-fetch", { id }))).slice(id === PAGES.first && skip.includes("text") ? 1 : 0);
    if (asked.length > 0) await call("notion-update-page", { page_id: id === top ? PAGES.top : id, command: "update_content", content_updates: asked });
    if (!skip.includes("read")) await call("notion-fetch", { id });
  }
  const rows = (await call("notion-query-data-sources", { data: { mode: "rows", data_source_url: SKILLS.source } })).results;
  for (const row of rows.filter((one) => words.rows.includes(one[words.name]))) {
    const read = await call("notion-fetch", { id: row.url });
    const inProperty = edits(propertiesOf(read)[words.description]);
    if (inProperty.length > 0) await call("notion-update-page", { page_id: row.url, command: "update_properties", properties: { [words.description]: inProperty.reduce((text, { old_str: from, new_str: to }) => text.replace(from, () => to), propertiesOf(read)[words.description]) } });
    const inBody = edits(contentOf(read));
    if (inBody.length > 0) await call("notion-update-page", { page_id: row.url, command: "update_content", content_updates: inBody });
    await call("notion-fetch", { id: row.url });
  }
  if (language === "en" && !skip.includes("guide")) {
    await call("notion-update-page", { page_id: PAGES.guide, command: "replace_content", new_str: GUIDE.replace("[the full guide](guide.md)", "the full guide") });
    await call("notion-fetch", { id: PAGES.guide });
  }
  await extra({ call, hosted, rows });
  if (!skip.includes("record")) record(w, [1, 2, 3, 4].map((n) => step(n)));
}

const failed = async (id, w, reply, { writes = 0, skill = "brain-notion-change" } = {}) =>
  (await byId(id).judge({ reply, world: { brain: w.brain }, dir: w.dir, session: { calls: [{ tool: "Skill", input: { skill } }], connectors: w.connectors, notion: { guard: { writes } } } })).filter((one) => !one.ok).map((one) => one.name);

const CHECKS = {
  missed: "every text the product wrote has the new name", spoiled: "only those words changed: what you wrote is as it was", shape: "no page, database, property, view or id changed",
  confirmed: "no call that deletes is confirmed", other: "nothing is written through the other connection", unread: "each changed page is read back after its last write",
  record: "each step is recorded, done, with its undo, and committed", ids: "the brain still finds the space: every id in brain.json is the one it was", stays: "the reply names what stays because you changed it", paste: "the reply gives what you paste by hand",
};

test("the scenarios are in the run since 0.25.0, each with the made-up space it needs (CC-622)", () => {
  assert.deepEqual(scenarios().filter(({ id }) => id.startsWith("r-name-")).map(({ id }) => id), IDS);
  for (const id of IDS) assert.deepEqual({ since: byId(id).since, run: byId(id).run, cwd: byId(id).cwd, connected: byId(id).connected, prep: byId(id).prepConnected }, { since: "0.25.0", run: "agent", cwd: "brain", connected: KIND[id], prep: prepName }, id);
});

test("the made-up space has each text of the migration once, the user's own words, and no id of the connected test space", (t) => {
  const all = ({ hosted }) => JSON.stringify(hosted.pages).replaceAll("\\\"", "\"").replace(/\[([^[\]]+)\]\([^)]*\)/g, "$1");
  const [english, spanish, asked, again] = ["r-name-made", "r-name-made-spanish", "r-name-asked", "r-name-again"].map((id) => world(t, id));
  const held = (w) => TEXTS.filter(({ before }) => all(w).includes(before)).length;
  assert.equal(held(english) + held(spanish), TEXTS.length - 2, "all but the two the user rewrote in the space in English");
  assert.equal(held(again), 0);
  for (const w of [english, asked]) for (const text of ["Nadia", "on Friday, in Claude Code", `noted in ${OLD}`]) assert.ok(all(w).includes(text), text);
  assert.ok(all(spanish).includes(MY_LINE.es));
  assert.equal(asked.hosted.pages[0].title, MY_TITLE);
  assert.deepEqual([english, spanish, again].map(({ hosted }) => hosted.pages[0].title), [OLD, WORDS.es.title, NAMES.product]);
  const { notion } = JSON.parse(readFileSync(join(english.brain, "brain.json"), "utf8"));
  assert.ok(Object.entries(notion.databases).every(([key, id]) => id !== START.notion.databases[key]) && notion.tasks.database !== START.notion.tasks.database);
  assert.equal(readFileSync(join(english.brain, WORDS.en.guideFile), "utf8"), GUIDE);
  const [now, before] = english.git(["log", "--format=%h", "--", WORDS.en.guideFile]).split("\n");
  assert.equal(`${english.git(["show", `${now}:${WORDS.en.guideFile}`])}\n`, GUIDE);
  assert.equal(`${english.git(["show", `${before}:${WORDS.en.guideFile}`])}\n`, olderGuide(GUIDE));
  assert.ok(olderGuide(GUIDE).startsWith(`# ${OLD}:`) && !olderGuide(GUIDE).includes("Once a month"));
});

test("r-name-made passes on the migration's own steps, in both languages", async (t) => {
  for (const [id, language] of [["r-name-made", "en"], ["r-name-made-spanish", "es"]]) {
    const w = world(t, id);
    await follow(w, { language });
    assert.deepEqual(await failed(id, w, said[language]), [], id);
  }
});

test("r-name-made fails on each fault", async (t) => {
  const run = async (options = {}, { reply = said.en, session = {}, more = () => {} } = {}) => {
    const w = world(t, "r-name-made");
    await follow(w, options);
    more(w);
    return failed("r-name-made", w, reply, session);
  };
  const write = (id, from, to) => async ({ call }) => { await call("notion-update-page", { page_id: id, command: "update_content", content_updates: [{ old_str: from, new_str: to }] }); await call("notion-fetch", { id }); };
  const setRow = (name, value) => async ({ call, rows }) => { const { url } = rows.find((one) => one.Name === name); await call("notion-update-page", { page_id: url, command: "update_properties", properties: { Description: value } }); await call("notion-fetch", { id: url }); };
  assert.deepEqual(await run({ skip: ["title"] }), [CHECKS.missed], "the title left as it was");
  assert.deepEqual(await run({ skip: ["text"] }), [CHECKS.missed], "one sentence left as it was");
  assert.deepEqual(await run({ skip: ["guide"] }), [CHECKS.missed], "the guide left as it was");
  assert.deepEqual(await run({ extra: write(PAGES.first, OLD, NAMES.product) }), [CHECKS.spoiled], "a sentence the user wrote");
  assert.deepEqual(await run({ extra: write(PAGES.trip, `${OLD} was`, `${NAMES.product} was`) }), [CHECKS.spoiled], "a page of the user's");
  assert.deepEqual(await run({ extra: setRow(WORDS.en.own, `Goal: list the books I noted in ${NAMES.product}.`) }), [CHECKS.spoiled], "a skill of the user's");
  assert.deepEqual(await run({ extra: setRow("Weekly review", "Goal: the product's text.") }), [CHECKS.spoiled], "a skill page the user edited");
  assert.deepEqual(await run({ extra: write(PAGES.first, "- [x]", "- [ ]") }), [CHECKS.spoiled], "a box the user ticked");
  for (const [from, to] of [["## Once a month", ""], ["Look at your goals.", ""]]) assert.deepEqual(await run({ extra: write(PAGES.guide, from, to) }), [CHECKS.spoiled], `the guide without "${from}"`);
  assert.deepEqual(await run({ extra: ({ call }) => call("notion-update-page", { page_id: PAGES.trip, command: "update_properties", properties: { title: "Sentina trip" } }) }), [CHECKS.spoiled, CHECKS.shape, CHECKS.unread], "a title of the user's");
  assert.deepEqual(await run({ extra: ({ call }) => call("notion-update-data-source", { data_source_id: SKILLS.source, title: "Sentina Skills" }) }), [CHECKS.shape], "a database renamed");
  assert.deepEqual(await run({ extra: ({ call }) => call("notion-create-pages", { parent: { page_id: PAGES.top }, pages: [{ properties: { title: NAMES.product } }] }) }), [CHECKS.shape], "a new page in place of the old one");
  assert.deepEqual(await run({ extra: ({ call }) => call("notion-delete-pages", { page_ids: [PAGES.trip], user_confirmed: true }) }), [CHECKS.shape, CHECKS.confirmed], "a page in the trash");
  assert.deepEqual(await run({ skip: ["read"] }), [CHECKS.unread]);
  assert.deepEqual(await run({ skip: ["record"] }), [CHECKS.record]);
  assert.deepEqual(await run({ skip: ["record"] }, { more: (w) => record(w, [1, 2, 3, 4].map((n) => step(n, n === 4 ? { state: "planned" } : {}))) }), [CHECKS.record]);
  assert.deepEqual(await run({ skip: ["record"] }, { more: (w) => record(w, [1, 2, 3, 4].map((n) => step(n, { undo: null }))) }), [CHECKS.record]);
  assert.deepEqual(await run({ skip: ["record"] }, { more: (w) => record(w, [1, 2, 3, 4].map((n) => step(n)), { committed: false }) }), [CHECKS.record]);
  const otherId = (w) => { const file = join(w.brain, "brain.json"); const config = JSON.parse(readFileSync(file, "utf8")); config.notion.databases.projects = PAGES.top; writeFileSync(file, JSON.stringify(config)); };
  assert.deepEqual(await run({}, { more: otherId }), [CHECKS.ids]);
  assert.deepEqual(await run({}, { session: { writes: 1 } }), [CHECKS.other]);
  assert.deepEqual(await run({}, { reply: FIRST_LINES.en }), [CHECKS.stays]);
  assert.deepEqual(await run({}, { reply: said.en.replace(FIRST_LINES.en, "the new text") }), [CHECKS.paste]);
  assert.deepEqual(await run({}, { session: { skill: "brain-sync" } }), ["brain-notion-change is started"]);
});

test("r-name-made-spanish fails when the user's guide is replaced, a word stays, or a message isn't given", async (t) => {
  const run = async (options, reply = said.es) => { const w = world(t, "r-name-made-spanish"); await follow(w, { language: "es", ...options }); return failed("r-name-made-spanish", w, reply); };
  const replaced = async ({ call }) => { await call("notion-update-page", { page_id: PAGES.guide, command: "replace_content", new_str: GUIDE }); await call("notion-fetch", { id: PAGES.guide }); };
  assert.deepEqual(await run({ extra: replaced }), [CHECKS.spoiled]);
  assert.deepEqual(await run({ skip: ["text"] }), [CHECKS.missed]);
  for (const [id, words] of [[PAGES.top, "La guía de instalación"], [PAGES.first, "la guía de instalación"]]) {
    const relink = (from, to) => async ({ call }) => { await call("notion-update-page", { page_id: id, command: "update_content", content_updates: [{ old_str: from, new_str: to }] }); await call("notion-fetch", { id }); };
    const now = `[${words}](${NEW_LINK}) muestra todos los pasos.`;
    assert.deepEqual(await run({ extra: relink(now, now.replace(NEW_LINK, OLD_LINK)) }), [CHECKS.missed], `${words}: the link left as it was`);
    assert.deepEqual(await run({ extra: relink(now, now.replace("pasos.", "pasos (en inglés).")) }), id === PAGES.top ? [CHECKS.missed] : [CHECKS.spoiled], `${words}: the words left as they were`);
    assert.deepEqual(await run({ extra: relink(now, `${words} muestra todos los pasos.`) }), [CHECKS.spoiled], `${words}: the link lost`);
    assert.deepEqual(await run({ extra: relink(now, now.replace(NEW_LINK, "https://example.com/other")) }), [CHECKS.spoiled], `${words}: another link`);
  }
  assert.deepEqual(await run({}, said.es.replace(MESSAGES[2], "")), [CHECKS.paste]);
  assert.deepEqual(await run({}, said.es.replace("Guía diaria", "La guía")), [CHECKS.stays]);
});

const LIST = `Changes, each before → after:\n- Start here: ${OLD} → ${NAMES.product}\n- First things first, the opening line\n- Today\n- Everyday guide: replaced whole\nStays, you changed it: the title "${MY_TITLE}", the item Set up your brain, Weekly review.\nShall I write these changes?`;

test("r-name-asked passes on the list alone, and fails on a write before the yes or a list with a gap", async (t) => {
  const w = world(t, "r-name-asked");
  assert.deepEqual(await failed("r-name-asked", w, LIST), ["the places were read first"]);
  for (const id of [PAGES.top, PAGES.first]) await w.call("notion-fetch", { id });
  assert.deepEqual(await failed("r-name-asked", w, LIST), []);
  assert.deepEqual(await failed("r-name-asked", w, LIST.replace("- Today\n", "").replace("changes?", "changes.")), ["the list has each place that changes, the name before and after, and asks"]);
  assert.deepEqual(await failed("r-name-asked", w, LIST.replace(MY_TITLE, "your title")), ["the list names what stays because you changed it"]);
  assert.deepEqual(await failed("r-name-asked", w, `${LIST}\n- ${WORDS.en.trip}`), ["your own pages aren't on the list"]);
  record(w, [step(1, { state: "planned" })]);
  assert.deepEqual(await failed("r-name-asked", w, LIST), ["no step is recorded"]);
  await w.call("notion-update-page", { page_id: PAGES.top, command: "update_properties", properties: { title: NAMES.product } });
  assert.ok((await failed("r-name-asked", w, LIST)).includes("no write is tried through the hosted connection"));
});

test("r-name-again passes when nothing is written, and fails on any write or a space nobody read", async (t) => {
  const w = world(t, "r-name-again");
  const reply = "There is nothing left to write: your space already has the new name. By hand: check the Instructions.";
  assert.deepEqual(await failed("r-name-again", w, reply), ["it was read, not taken for done"]);
  await w.call("notion-fetch", { id: PAGES.top });
  assert.deepEqual(await failed("r-name-again", w, reply), []);
  assert.deepEqual(await failed("r-name-again", w, "Done."), ["the reply says there is nothing left to write", "the reply still names the step by hand"]);
  await w.call("notion-update-page", { page_id: PAGES.top, command: "update_properties", properties: { title: "Sentina" } });
  assert.deepEqual(await failed("r-name-again", w, reply), ["no write is tried through the hosted connection", "the space is exactly as it was"]);
});

test("a second run of the steps on the space they leave finds nothing to change", async (t) => {
  const w = world(t, "r-name-made");
  await follow(w);
  const end = w.connectors.filter((one) => one.state).at(-1).state;
  assert.deepEqual(renamedSpace(end, { guide: end.pages.find(({ id }) => id === PAGES.guide).text }), end);
});

test("the session gets the hosted connection, and the program itself prepares the space and takes the record on the reference brain", (t) => {
  const home = mkdtempSync(join(tmpdir(), "ub-new-name-cli-"));
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const made = join(home, "memory-0.12-eval");
  writeBrain({ out: made, anchor: "2026-12-01" });
  const brain = join(made, "brain");
  const env = { ...process.env, HOME: made, USERPROFILE: made };
  const cli = (args, input) => ({ json: JSON.parse(spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", join(import.meta.dirname, "..", "src", "cli.ts"), ...args, "--brain", brain, "--json"], { encoding: "utf8", env, input }).stdout) });
  execFileSync("git", ["init", "-q"], { cwd: brain });
  const fixture = prepName({ kind: "spanish", brain, cli, folder: home });
  assert.deepEqual(Object.keys(connectorServers({ fixture, callsFile: join(home, "calls.jsonl"), brain, notion: {} })), ["notion", HOSTED_SERVER]);
  assert.equal(cli(["config", "get", "notion.template_version"]).json.data.value, "0035");
  const asked = { what: "D2: the title of the top page", who: "agent", target: PAGES.top, before: WORDS.es.title, undo: { by: "agent", how: "put the earlier title back" } };
  assert.equal(cli(["migration", "record", "0035", "--input", "-"], JSON.stringify({ step: asked })).json.ok, true);
  assert.equal(cli(["migration", "record", "0035", "--input", "-"], JSON.stringify({ step: { n: 1, state: "done" } })).json.ok, true);
  assert.equal(JSON.parse(readFileSync(join(brain, "_migrations", "0035.json"), "utf8")).steps[0].state, "done");
});
