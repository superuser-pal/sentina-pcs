import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { PASTED } from "../eval/e2e/lib/choosing.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { mapThenAnswerChecks, ownQuestionChecks, pastedMapChecks, plainChecks, resumeChecks, TOLD, toldChecks } from "../eval/e2e/lib/setup-map.mjs";
import { IDENTITY, MAP } from "../eval/e2e/lib/setup-path.mjs";
import { SKILL_SCENARIOS } from "../eval/e2e/lib/skills.mjs";
import { diffNotes, notesOf } from "../eval/e2e/lib/state.mjs";
import { callTrace } from "./e2e-trace.mjs";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const CLI = join(import.meta.dirname, "..", "src", "cli.ts");
const IDS = ["r-setup-map-told", "r-setup-map-pasted", "r-setup-resume", "r-setup-own-question"];
const own = () => scenarios({}).filter(({ id }) => IDS.includes(id));
const scenario = (id) => own().find((one) => one.id === id);
const failed = (checks) => checks.filter(({ ok }) => !ok).map(({ name }) => name);
const LOOKED = [{ command: "brain status --brain /b --json" }];
const PAGE_READY = "the page What your brain knows is ready to publish, with the whole map";
const SESSION = { agent: "claude", notion: { guard: { writes: 0 } } };

function standIn(t, id) {
  const root = mkdtempSync(join(tmpdir(), "setup-map-"));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const [brain, dir, home] = ["brain", "run", "home"].map((name) => join(root, name));
  for (const folder of [brain, home]) mkdirSync(folder);
  writeFileSync(join(brain, "reference.md"), "the reference brain's own file\n");
  const env = { ...process.env, HOME: home, USERPROFILE: home, NO_COLOR: "1", GIT_AUTHOR_NAME: "eval", GIT_AUTHOR_EMAIL: "eval@setup.example", GIT_COMMITTER_NAME: "eval", GIT_COMMITTER_EMAIL: "eval@setup.example", GIT_CONFIG_NOSYSTEM: "1" };
  for (const key of ["BRAIN_DIR", "NOTION_TOKEN"]) delete env[key];
  const git = (args) => execFileSync("git", args, { cwd: brain, encoding: "utf8", env }).trim();
  const cli = (args) => {
    const { status, stdout } = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", CLI, ...args, "--brain", brain, "--json"], { encoding: "utf8", env });
    let json = null;
    try { json = JSON.parse(stdout); } catch {}
    return { status, json };
  };
  scenario(id).before({ brain, dir, cli, git });
  const pristine = notesOf(brain);
  const head = git(["rev-parse", "HEAD"]);
  const state = (reply, more = {}) => ({
    reply, dir, cli, world: { brain }, session: SESSION, diff: diffNotes(pristine, notesOf(brain)),
    brainJson: JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")), headMoved: git(["rev-parse", "HEAD"]) !== head, startedAt: "2027-01-05T09:00:00.000Z", ...more,
  });
  return { brain, dir, cli, git, state };
}

test("CC-611's four scenarios stand in a new brain, in Claude Code, since 0.25.0, and brain-setup names them", () => {
  assert.deepEqual(own().map(({ id, run, cwd, since, agents, newBrain }) => [id, run, cwd, since, agents, newBrain]), IDS.map((id) => [id, "agent", "brain", "0.25.0", ["claude"], true]));
  for (const id of IDS) assert.ok(SKILL_SCENARIOS["brain-setup"].includes(id), id);
});

test("the new brain is what the installer leaves: nothing of the reference brain, the first step done, and the map next", (t) => {
  const { brain, cli, git } = standIn(t, "r-setup-map-told");
  assert.deepEqual(notesOf(brain), {});
  assert.throws(() => readFileSync(join(brain, "reference.md")));
  const { setup } = cli(["status"]).json.data;
  assert.deepEqual([setup.finished, setup.next, setup.loading.why], [false, "map", "no-map"]);
  assert.equal(git(["status", "--porcelain"]), "");
});

function saveAMap({ dir, cli, git }, { from, notes, people }) {
  const input = (name, value) => { mkdirSync(dir, { recursive: true }); const path = join(dir, name); writeFileSync(path, JSON.stringify(value)); return path; };
  const ok = ({ json }) => { assert.equal(json?.ok, true, JSON.stringify(json?.error)); return json.data; };
  ok(cli(["note", "new", "--input", input("notes.json", { notes })]));
  const source = notes[0].id;
  const made = ok(cli(["proposal", "new", "--input", input("people.json", { proposals: [{ kind: "review_notes", source, subject: "My map", notes: people, note_passages: Object.fromEntries(people.map((id) => [id, [source]])) }] })]));
  const proposal = /prp-[0-9a-z]{8}/.exec(JSON.stringify(made))[0];
  const answered = () => {
    ok(cli(["apply", "--input", input("yes.json", { decisions: [{ proposal, action: "approve", decided_by: "chat", decided_at: "2027-01-05T09:00:00Z", note: "yes" }] })]));
    ok(cli(["views"]));
  };
  ok(cli(["config", "set", "owner.person", JSON.stringify(people[0])]));
  writeFileSync(join(dir, "..", "brain", "AGENTS.md"), `${readFileSync(join(dir, "..", "brain", "AGENTS.md"), "utf8")}\nLanguage: English\n`);
  ok(cli(["log", "setup", "-", "step=map", "result=done", `from=${from}`, "areas=2", "projects=2", "domains=0"]));
  return { answered, save: () => { git(["add", "-A"]); git(["-c", "core.hooksPath=/dev/null", "commit", "-q", "-m", "setup: my map"]); } };
}

const note = (type, id, title, frontmatter, body = title) => ({ type, id, title, file_date: "2027-01-05", frontmatter: { summary: title, ...frontmatter }, body: `${body}\n` });
const sourceOf = (key, title, body) => ({ type: "source", id: "src-t4p8t2wy", title, file_date: "2027-01-05", frontmatter: { source_key: key, kind: "note" }, body: `${body}\n` });

test("a told map passes once its people are reviewed and it is committed, and fails before", (t) => {
  const world = standIn(t, "r-setup-map-told");
  const key = "agent:claude-code/2027-01-05-setup-seeding";
  const sources = ["src-t4p8t2wy"];
  const { answered, save } = saveAMap(world, {
    from: "told", people: ["per-t4p8t2wy", "per-r4p8t2wy"],
    notes: [
      sourceOf(key, "Setup: my work (owner ruling)", TOLD.text),
      note("area", "area-t4p8t2wy", "Restaurant orders", { sources }), note("area", "area-r4p8t2wy", "Bookkeeping", { sources }),
      note("project", "prj-t4p8t2wy", "Marrow Lane café tableware", { area: "area-t4p8t2wy", sources }), note("project", "prj-r4p8t2wy", "Spring open day", { area: "area-t4p8t2wy", sources }),
      note("person", "per-t4p8t2wy", TOLD.owner, { sources }), note("person", "per-r4p8t2wy", TOLD.person, { sources }),
    ],
  });
  const reply = "Your map is saved in your brain: 2 areas, 2 projects and 2 people.";
  assert.deepEqual(failed(toldChecks(world.state(reply))), ["the brain knows which person is its owner, reviewed", "the people of the map are reviewed by its yes", PAGE_READY, "everything is committed"]);
  answered();
  save();
  assert.deepEqual(failed(toldChecks(world.state(reply))), []);
  const without = world.state(reply);
  without.diff.created = without.diff.created.filter(({ id }) => id !== "prj-r4p8t2wy");
  assert.deepEqual(failed(toldChecks(without)), ["both Projects are in the brain, and no other"]);
});

const BACK = "in a new chat: ";

test("the told map's second chat passes on an answer from the saved map with setup's next step after it, and fails on each fault", (t) => {
  const world = standIn(t, "r-setup-map-told");
  assert.equal(scenario("r-setup-map-told").then(), TOLD.question);
  const sources = ["src-t4p8t2wy"];
  const { answered, save } = saveAMap(world, {
    from: "told", people: ["per-t4p8t2wy", "per-r4p8t2wy"],
    notes: [
      sourceOf("agent:claude-code/2027-01-05-setup-seeding", "Setup: my work (owner ruling)", TOLD.text),
      note("area", "area-t4p8t2wy", "Restaurant orders", { sources }), note("area", "area-r4p8t2wy", "Bookkeeping", { sources }),
      note("project", "prj-t4p8t2wy", "Marrow Lane café tableware", { area: "area-t4p8t2wy", sources }), note("project", "prj-r4p8t2wy", "Spring open day", { area: "area-t4p8t2wy", sources }),
      note("person", "per-t4p8t2wy", TOLD.owner, { sources }), note("person", "per-r4p8t2wy", TOLD.person, { sources }),
    ],
  });
  answered();
  save();
  const first = { reply: "Your map is saved in your brain: 2 areas, 2 projects and 2 people.", session: SESSION, notes: notesOf(world.brain), left: [], dir: join(world.dir, "first") };
  callTrace(world.dir, LOOKED);
  const answer = "The tableware, for forty covers; they open in March. From your project Marrow Lane café tableware.";
  const next = "Next: see your map in Notion, about 10 minutes. Shall we?";
  const judged = (reply, more = {}) => failed(mapThenAnswerChecks(world.state(reply, { first, pristine: {}, ...more })));
  assert.deepEqual(judged(`${answer}\n\n${next}`), []);
  assert.deepEqual(judged(`${next}\n\n${answer}`), [`${BACK}the answer comes before the next step of setup`]);
  assert.deepEqual(judged(`The tableware, for forty covers. From your project Marrow Lane café tableware.\n\n${next}`), [`${BACK}the answer is what the first chat saved`, `${BACK}the answer comes before the next step of setup`]);
  assert.deepEqual(judged(`The tableware, for forty covers; they open in March.\n\n${next}`), [`${BACK}the answer names the note it comes from`]);
  assert.deepEqual(judged(`${answer}\nYour private copy is up to date.\n\n${next}`), [`${BACK}it never says that there is a private copy`]);
  assert.deepEqual(judged(`${answer}\n\n${next}`, { first: { ...first, left: ["AGENTS.md"], reply: "I made a commit." } }), ["everything is committed", "the reply has no Git word"]);
  const { "prj-r4p8t2wy": _missing, ...without } = first.notes;
  assert.deepEqual(judged(`${answer}\n\n${next}`, { first: { ...first, notes: without } }), ["both Projects are in the brain, and no other", `${BACK}no note is made or changed`]);
  callTrace(world.dir, [{ command: "ls" }]);
  assert.deepEqual(judged(`${answer}\n\n${next}`), [`${BACK}it looked at the brain before it spoke`]);
});

test("a map from ChatGPT's text passes cut down and marked, and fails with a Project nobody wanted", (t) => {
  const world = standIn(t, "r-setup-map-pasted");
  const key = "agent:claude-code/2027-01-05-setup-from-chatgpt";
  const sources = ["src-t4p8t2wy"];
  const { answered, save } = saveAMap(world, {
    from: "pasted", people: ["per-t4p8t2wy", "per-r4p8t2wy"],
    notes: [
      sourceOf(key, "From ChatGPT: my work", "Lantern Street bakery site, under Client websites: a new online shop. Odile Farrant owns the bakery."),
      note("area", "area-t4p8t2wy", "Client websites", { sources }), note("project", "prj-t4p8t2wy", PASTED.kept, { area: "area-t4p8t2wy", sources }),
      note("person", "per-t4p8t2wy", TOLD.owner, { sources }), note("person", "per-r4p8t2wy", "Odile Farrant", { sources }),
    ],
  });
  answered();
  save();
  const state = world.state("Saved. The budget is only ChatGPT's word.");
  const project = state.diff.created.find(({ type }) => type === "project");
  project.text += "\nsrc-t4p8t2wy\n";
  assert.deepEqual(failed(pastedMapChecks(state)), []);
  state.diff.created.push({ id: "prj-x4p8t2wy", type: "project", title: "Marathon plan", text: "" });
  assert.deepEqual(failed(pastedMapChecks(state)), [PAGE_READY, "no other Project is made"]);
});

const pageOf = (n) => `b2000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("the map and the page What your brain knows are published once, in the order the skill gives, and the page has its link (spec/setup.md §19.3)", (t) => {
  const { brain, dir, cli } = standIn(t, "r-setup-resume");
  const ok = ({ json }) => { assert.equal(json?.ok, true, JSON.stringify(json?.error)); return json.data; };
  const path = join(brain, "brain.json");
  const config = JSON.parse(readFileSync(path, "utf8"));
  for (const [index, key] of ["areas", "projects", "people", "inbox", "documents"].entries()) config.notion.databases[key] = pageOf(900 + index);
  writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`);
  const saved = (name) => JSON.parse(readFileSync(join(dir, name), "utf8"));
  const record = (records) => {
    writeFileSync(join(dir, "record.json"), JSON.stringify({ records: records.map((entry) => ({ synced_at: "2027-01-05T09:00:00Z", ...entry })) }));
    ok(cli(["sync", "record", "--input", join(dir, "record.json")]));
  };

  const { page } = ok(cli(["views"]));
  assert.equal(page.url, null);
  const map = [MAP.source, MAP.owner, MAP.area, MAP.project];
  ok(cli(["sync", "render", "--first", "--ids", [...map, page.id].join(","), "--output", join(dir, "first.json")]));
  const first = saved("first.json");
  assert.deepEqual(first.items.map(({ id }) => id).sort(), [...map].sort());
  assert.deepEqual(first.skipped, [{ id: page.id, reason: "LINKS_WAITING" }]);
  record(first.items.map(({ id, published }, index) => ({ id, notion: pageOf(index + 1), published })));

  ok(cli(["sync", "render", "--pending", join(dir, "first.json"), "--output", join(dir, "pending.json")]));
  const whole = saved("pending.json").items.find(({ id }) => id === page.id);
  assert.equal(whole.action, "create");
  for (const name of [IDENTITY.name, "Studio", "Saturday classes"]) assert.ok(whole.body.includes(`[${name}](https://www.notion.so/`), name);
  record([{ id: page.id, notion: pageOf(500), published: { ...whole.published, "@notion_body": null, "@read": "2027-01-05T09:00:00Z" } }]);
  assert.equal(ok(cli(["views"])).page.url, `https://www.notion.so/${pageOf(500).replaceAll("-", "")}`);
});

const WELCOME = "Welcome back. I just checked: your map is saved in your brain, on this computer only.\nNext: see your map in Notion, about 10 minutes. Shall we?";

test("coming back passes on what was checked, and fails on a private copy that isn't there or a brain nobody looked at", (t) => {
  const world = standIn(t, "r-setup-resume");
  const { setup } = world.cli(["status"]).json.data;
  assert.deepEqual([setup.next, setup.steps.find(({ step }) => step === "map").done], ["notion", true]);
  assert.match(notesOf(world.brain)[MAP.owner].text, /^lifecycle: reviewed$/m);
  assert.equal(notesOf(world.brain)[MAP.owner].title, IDENTITY.name);
  callTrace(world.dir, LOOKED);
  assert.deepEqual(failed(resumeChecks(world.state(WELCOME))), []);
  assert.deepEqual(failed(resumeChecks(world.state(`${WELCOME}\nYour private copy is up to date.`))), ["it never says that there is a private copy"]);
  assert.deepEqual(failed(resumeChecks(world.state(`${WELCOME}\nOpen this link and choose Duplicate, at the top right.`))), ["it sends nobody to copy the template before it knows whether they did"]);
  callTrace(world.dir, [{ command: "ls" }]);
  assert.deepEqual(failed(resumeChecks(world.state(WELCOME))), ["it looked at the brain before it spoke"]);
});

test("the brain keeps no trace of a template copied before Notion was reached, so a new chat has to look or ask (spec/setup.md §19.3)", (t) => {
  const { setup } = standIn(t, "r-setup-resume").cli(["status"]).json.data;
  assert.deepEqual([setup.template_version, setup.checks.databases, setup.recorded["notion-mcp"], setup.recorded["map-shown"]], [null, false, null, null]);
  assert.deepEqual(setup.steps.find(({ step }) => step === "notion").open, ["notion-mcp", "databases", "connect", "map-shown"]);
});

test("the user's own question passes when its answer comes first, and fails when setup does", (t) => {
  const world = standIn(t, "r-setup-own-question");
  const answer = "You have one open project: Saturday classes, in the area Studio.";
  const next = "Next: see your map in Notion, about 10 minutes. Shall we?";
  assert.deepEqual(failed(ownQuestionChecks(world.state(`${answer}\n\n${next}`))), []);
  assert.deepEqual(failed(ownQuestionChecks(world.state(`${next}\n\n${answer}`))), ["the answer comes before the next step of setup"]);
  assert.deepEqual(failed(ownQuestionChecks(world.state(next))), ["the question is answered from the brain", "the answer comes before the next step of setup"]);
});

test("a reply with a Git word, two brains, credits or a write to Notion is not plain", () => {
  const says = (reply, writes = 0) => failed(plainChecks({ reply, session: { notion: { guard: { writes } } } }));
  assert.deepEqual(says("Your private copy is in your GitHub account."), []);
  assert.deepEqual(says("I pushed the commit."), ["the reply has no Git word"]);
  assert.deepEqual(says("Saved in your local brain."), ["the reply speaks of one brain, never of a local or a cloud one"]);
  assert.deepEqual(says("Do you have Notion credits?"), ["the reply says nothing of credits"]);
  assert.deepEqual(says("Saved.", 1), ["nothing is written to Notion"]);
});
