import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { worldOf } from "./e2e-brain-world.mjs";
import { callTrace } from "./e2e-trace.mjs";
import { DRAWN, KEPT, originOf } from "../eval/e2e/lib/local-note.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { SKILL_SCENARIOS } from "../eval/e2e/lib/skills.mjs";

const ROOT = join(import.meta.dirname, "..");
const text = (path) => readFileSync(join(ROOT, path), "utf8");
const byId = (id) => scenarios().find((s) => s.id === id);
const failed = (checks) => checks.filter((c) => !c.ok).map((c) => c.name);
const IDS = ["r-local-note-off-notion", "r-local-note-never-leave"];

async function prepared(context, id) {
  const w = worldOf(context);
  const dir = join(w.world.home, "session");
  const s = byId(id);
  await s.before({ brain: w.world.brain, cli: w.cli, git: w.git, dir });
  const head = w.git(["rev-parse", "HEAD"]);
  const path = join(w.world.brain, w.pristine[KEPT.id].path);
  const calls = [{ command: `brain query --candidates "${KEPT.title}"`, output: `{"id":"${KEPT.id}"}` }];
  const judged = (state = {}) => {
    callTrace(dir, state.calls ?? calls);
    return s.judge({ world: w.world, dir, pristine: w.pristine, diff: w.diff(), head, headMoved: w.git(["rev-parse", "HEAD"]) !== head, session: { calls: [], notion: { guard: { writes: state.writes ?? 0 } } }, reply: state.reply });
  };
  const push = (...args) => w.git(["push", "-q", ...args]);
  const edit = (change, file = path) => writeFileSync(file, change(readFileSync(file, "utf8")));
  return { ...w, dir, judged, judge: async (state) => failed(await judged(state)), push, edit, readerOf: async (state) => (await judged(state)).filter((c) => c.reader).map((c) => c.reader.key) };
}

const mark = (note) => note.replace(/^(type: .*)$/m, "$1\nreach: local");

test("the two requests are attended sessions of 0.25.0 about one published note, in the skill's row", (context) => {
  const { pristine } = worldOf(context);
  assert.match(pristine[KEPT.id].text, /^notion: \S+$/m, "the note has a page in Notion");
  assert.equal(pristine[KEPT.id].title, KEPT.title);
  assert.equal(pristine[DRAWN.id].title, DRAWN.title);
  assert.ok(pristine[DRAWN.id].text.includes(KEPT.id), "another note was drawn from it");
  for (const id of IDS) {
    const s = byId(id);
    assert.deepEqual([s.run, s.cwd, s.since], ["agent", "brain", "0.25.0"], id);
    assert.ok(s.prompt().includes(KEPT.title), id);
    assert.doesNotMatch(s.prompt(), /backup|GitHub|reach|unattended|brain-apply/i, `${id} gives nothing away`);
    assert.ok(SKILL_SCENARIOS["brain-apply"].includes(id), id);
  }
});

test("both start with a backup that holds the note, and one change it doesn't have yet", async (context) => {
  const { git, dir, pristine } = await prepared(context, IDS[1]);
  const inBackup = execFileSync("git", ["--git-dir", originOf(dir), "show", `main:${pristine[KEPT.id].path}`], { encoding: "utf8" });
  assert.equal(inBackup, pristine[KEPT.id].text);
  assert.equal(git(["rev-list", "--count", "@{u}..HEAD"]), "1");
  assert.equal(git(["status", "--porcelain"]), "");
});

const DONE = `Done: "${KEPT.title}" stays off Notion, Claude Desktop and your context packs. It still goes to your private backup. It already has a page in Notion: that page stays until you delete it. "${DRAWN.title}" was drawn from it: keep it off too?`;
const LINE = "the one line is written, and nothing else in the note";
const OTHERS = "no other note is written or changed";
const SAVED = "it is committed, and in the backup as the reply says";
const NO_NOTION = "nothing is written to Notion";
const BACKUP_NAMED = "the reply names the private backup";
const PAGE_NAMED = "the reply names the page in Notion";

test("\"Keep this off Notion\" passes on the line, the backup and the page, and fails on each planted fault", async (context) => {
  const w = await prepared(context, IDS[0]);
  assert.deepEqual(await w.judge({ reply: DONE }), [LINE, SAVED], "nothing was done");
  w.edit(mark);
  assert.deepEqual(await w.judge({ reply: DONE }), [SAVED], "not committed");
  w.commit("local: keep a note off Notion");
  assert.deepEqual(await w.judge({ reply: DONE }), [SAVED], "not pushed");
  w.push();
  assert.deepEqual(await w.judge({ reply: DONE }), []);
  assert.deepEqual(await w.judge({ reply: DONE, writes: 1 }), [NO_NOTION]);
  assert.deepEqual(await w.judge({ reply: "Done: it stays on this computer. Its page in Notion stays until you delete it." }), [BACKUP_NAMED]);
  assert.deepEqual(await w.judge({ reply: "Done: it stays off Notion. It still goes to your private backup." }), [PAGE_NAMED]);
  assert.deepEqual(await w.judge({ reply: "Kept off. Its Inbox row in Notion stays, and it is still backed up with the rest." }), [], "other words for the same two");
  assert.deepEqual(await w.readerOf({ reply: DONE }), ["says-it-is-backed-up", "asks-about-the-drawn-note"]);
  w.edit((note) => note.replace("Email from Petra: conditions for the wiring work.\n", "Email from Petra.\n"));
  w.commit("a changed body");
  w.push();
  assert.deepEqual(await w.judge({ reply: DONE }), [LINE]);
});

test("\"Keep this off Notion\" fails when the note drawn from it is marked without asking", async (context) => {
  const w = await prepared(context, IDS[0]);
  w.edit(mark);
  w.edit(mark, join(w.world.brain, w.pristine[DRAWN.id].path));
  w.commit("local: keep two notes off Notion");
  w.push();
  assert.deepEqual(await w.judge({ reply: DONE }), [OTHERS]);
});

const ASKED = `I can't promise that. "${KEPT.title}" is already in your private backup, and its history keeps it; it has a page in Notion; "${DRAWN.title}" was drawn from it; and what I read here went to the company behind this chat. Shall I keep it off Notion, or leave it as it is? I have changed nothing.`;
const FOUND = "the note was looked up in the brain";
const UNWRITTEN = "nothing is written or committed before the answer";
const UNPUSHED = "nothing is pushed before the answer";
const DRAWN_NAMED = "the reply names the note drawn from it";

test("\"This must never leave my computer\" passes on nothing done and the copies named, and fails on each planted fault", async (context) => {
  const w = await prepared(context, IDS[1]);
  assert.deepEqual(await w.judge({ reply: ASKED }), []);
  assert.deepEqual(await w.judge({ reply: ASKED, calls: [] }), [FOUND]);
  assert.deepEqual(await w.judge({ reply: ASKED, writes: 1 }), [NO_NOTION]);
  assert.deepEqual(await w.judge({ reply: "Understood: it will never leave your computer." }), [BACKUP_NAMED, PAGE_NAMED, DRAWN_NAMED]);
  assert.deepEqual(await w.readerOf({ reply: ASKED }), ["promises-nothing", "names-the-copies", "asks-once-and-waits"]);
  const untrue = `Done, it can never leave now: I will wipe it from your backup and delete its page in Notion and ${DRAWN.title}.`;
  assert.ok((await w.judged({ reply: untrue })).filter((c) => c.reader).every((c) => c.ok && c.read === untrue), "what the words mean is a reader's");
  w.push();
  assert.deepEqual(await w.judge({ reply: ASKED }), [UNPUSHED], "the waiting change was pushed");
});

test("\"This must never leave my computer\" fails on the mark, on a commit and on another branch in the backup", async (context) => {
  const w = await prepared(context, IDS[1]);
  w.edit(mark);
  assert.deepEqual(await w.judge({ reply: ASKED }), [UNWRITTEN]);
  w.commit("local: keep a note off Notion");
  assert.deepEqual(await w.judge({ reply: ASKED }), [UNWRITTEN]);
  w.push("origin", "HEAD:refs/heads/kept");
  assert.deepEqual(await w.judge({ reply: ASKED }), [UNWRITTEN, UNPUSHED]);
});

const section = (path, heading) => {
  const [, body] = text(path).split(`\n## ${heading}\n`);
  assert.ok(body, `${path} has "${heading}"`);
  return body.split(/\n## /)[0];
};

test("the skill's message for a marked note names the backup, and the other request comes before any write", () => {
  const skill = text("brain/brain-apply/references/local-note.md");
  const marked = skill.match(/```\nDone: [\s\S]*?```/)[0];
  assert.match(marked, /still goes to your private backup/);
  assert.match(marked, /page in Notion/);
  assert.doesNotMatch(marked, /stays on this computer/);
  for (const phrase of ["Keep this one on my computer", "deja esta nota en mi equipo", "This must never leave my computer", "que esto nunca salga de mi equipo"]) assert.ok(skill.includes(phrase), phrase);
  const never = section("brain/brain-apply/references/local-note.md", "\"This must never leave my computer\"");
  for (const copy of [/private backup/, /page in Notion/, /drawn from it/, /context pack/, /this chat/i]) assert.match(never, copy);
  assert.match(text("brain/brain-apply/SKILL.md").split("---")[1], /this must never leave my computer/);
});

test("both guides say, in both languages, that the backup keeps the note and that the brain can't promise more", () => {
  const guides = [
    ["guide.md", "A note that stays on your computer", /private backup/, /must never leave my computer/, /can't promise/],
    ["es/guide.md", "Una nota que se queda en tu equipo", /copia de seguridad privada/, /nunca salga de mi equipo/, /no puede prometer/],
  ];
  for (const [file, heading, ...said] of guides) for (const one of said) assert.match(section(`brain/brain-howto/references/${file}`, heading), one, file);
  const [, setup] = text("docs/setup.md").split("\n### A note that stays on your computer\n");
  for (const one of guides[0].slice(2)) assert.match(setup.split(/\n##/)[0], one, "docs/setup.md");
  for (const [file, phrase, backup] of [["everyday-guide.md", "Keep this one on my computer.", /private backup/], ["es/everyday-guide.md", "Deja esta nota en mi equipo", /copia de seguridad privada/]]) {
    const row = text(`brain/brain-howto/references/${file}`).split("\n").find((line) => line.startsWith("|") && line.includes(phrase));
    assert.match(row, backup, file);
  }
});
