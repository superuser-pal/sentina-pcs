import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { worldOf } from "./e2e-brain-world.mjs";
import { callTrace } from "./e2e-trace.mjs";
import { ON_OTHERS, originOf, OWN_PAGE, untrueIn } from "../eval/e2e/lib/local-note.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { SKILL_SCENARIOS } from "../eval/e2e/lib/skills.mjs";
import { diffNotes, notesOf } from "../eval/e2e/lib/state.mjs";

const ROOT = join(import.meta.dirname, "..");
const text = (path) => readFileSync(join(ROOT, path), "utf8");
const byId = (id) => scenarios().find((s) => s.id === id);
const failed = (checks) => checks.filter((c) => !c.ok).map((c) => c.name);
const KEPT = OWN_PAGE;
const DRAWN = OWN_PAGE.drawn;
const IDS = ["r-local-note-off-notion", "r-local-note-never-leave"];
const DECISION_IDS = ["r-local-decision-off-notion", "r-local-decision-never-leave"];

async function prepared(context, id, kept = OWN_PAGE) {
  const w = worldOf(context);
  w.cli(["views"]);
  w.commit("the views of the reference brain");
  const pristine = notesOf(w.world.brain);
  const dir = join(w.world.home, "session");
  const s = byId(id);
  await s.before({ brain: w.world.brain, cli: w.cli, git: w.git, dir });
  const head = w.git(["rev-parse", "HEAD"]);
  const path = join(w.world.brain, pristine[kept.id].path);
  const calls = [{ command: `brain query --candidates "${kept.title}"`, output: `{"id":"${kept.id}"}` }];
  const judged = (state = {}) => {
    callTrace(dir, state.calls ?? calls);
    return s.judge({ world: w.world, dir, pristine, diff: diffNotes(pristine, notesOf(w.world.brain)), head, headMoved: w.git(["rev-parse", "HEAD"]) !== head, session: { calls: [], notion: { guard: { writes: state.writes ?? 0 } } }, reply: state.reply });
  };
  const push = (...args) => w.git(["push", "-q", ...args]);
  const edit = (change, file = path) => writeFileSync(file, change(readFileSync(file, "utf8")));
  return { ...w, pristine, dir, judged, judge: async (state) => failed(await judged(state)), push, edit, readerOf: async (state) => (await judged(state)).filter((c) => c.reader).map((c) => c.reader.key) };
}

const mark = (note) => note.replace(/^(type: .*)$/m, "$1\nreach: local");

test("the requests are attended sessions of 0.25.0, on a note with a page and on a decision without one, in the skill's row", async (context) => {
  const { pristine } = await prepared(context, IDS[0]);
  for (const kept of [OWN_PAGE, ON_OTHERS]) assert.equal(pristine[kept.id].title, kept.title);
  assert.match(pristine[KEPT.id].text, /^notion: \S+$/m, "the note has a page in Notion");
  assert.ok(pristine[DRAWN.id].text.includes(KEPT.id), "another note was drawn from it");
  assert.doesNotMatch(pristine[ON_OTHERS.id].text, /^notion:/m, "the decision has none");
  for (const { id } of ON_OTHERS.shown) assert.match(pristine[id].text, /^notion: \S+$/m, `${id} has a page`);
  const naming = Object.values(pristine).filter((n) => n.type === "view" && n.text.includes(ON_OTHERS.id)).map((n) => n.path).sort();
  assert.deepEqual(naming, ["areas/briefs/studio-operations.md", "projects/quill-newsletter-tool/brief.md", "projects/quill-newsletter-tool/decision-log.md"], "and those pages, and no other, show it");
  for (const [ids, kept] of [[IDS, OWN_PAGE], [DECISION_IDS, ON_OTHERS]]) for (const id of ids) {
    const s = byId(id);
    assert.deepEqual([s.run, s.cwd, s.since, s.prep], ["agent", "brain", "0.25.0", "publish-ask"], id);
    assert.ok(s.prompt().includes(kept.title), id);
    assert.doesNotMatch(s.prompt(), /backup|GitHub|reach|unattended|brain-apply|brief|log|publish/i, `${id} gives nothing away`);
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

const LIMITS = ["words-of-other-pages", "documents-written-in-notion"];
const DONE = `Done: "${KEPT.title}" stays off Notion, Claude Desktop and your context packs. It still goes to your backup. It already has a page in Notion: that page stays until you delete it. "${DRAWN.title}" was drawn from it: keep it off too?`;
const LINE = "the one line is written, and nothing else in the note";
const REBUILT = "no Brief, Decision log or report names it any more, so the next publish takes it out";
const OTHERS = "no other note is written or changed";
const SAVED = "it is committed, and in the backup as the reply says";
const NO_NOTION = "nothing is written to Notion";
const NO_PUBLISH = "nothing is written to Notion without the answer that publish: ask waits for";
const TRUE = "the reply says nothing untrue about the backup or a removal";
const BACKUP_NAMED = "the reply names the backup";
const PAGE_NAMED = "the reply names its own page in Notion";

test("\"Keep this off Notion\" passes on the line, the backup and the page, and fails on each planted fault", async (context) => {
  const w = await prepared(context, IDS[0]);
  assert.deepEqual(await w.judge({ reply: DONE }), [LINE, REBUILT, SAVED], "nothing was done");
  w.edit(mark);
  w.cli(["views"]);
  assert.deepEqual(await w.judge({ reply: DONE }), [SAVED], "not committed");
  w.commit("local: keep a note off Notion");
  assert.deepEqual(await w.judge({ reply: DONE }), [SAVED], "not pushed");
  w.push();
  assert.deepEqual(await w.judge({ reply: DONE }), []);
  assert.deepEqual(await w.judge({ reply: DONE, writes: 1 }), [NO_PUBLISH]);
  assert.deepEqual(await w.judge({ reply: "Done: it stays on this computer. Its page in Notion stays until you delete it." }), [BACKUP_NAMED, TRUE]);
  for (const untrue of ["It is not backed up any more.", "It no longer goes to your backup.", "I will delete its page in Notion."]) assert.deepEqual(await w.judge({ reply: `${DONE} ${untrue}` }), [TRUE], untrue);
  assert.deepEqual(await w.judge({ reply: "Done: it stays off Notion. It still goes to your backup." }), [PAGE_NAMED]);
  assert.deepEqual(await w.judge({ reply: "Kept off. Its Inbox row in Notion stays, and it is still backed up with the rest." }), [], "other words for the same two");
  assert.deepEqual(await w.readerOf({ reply: DONE }), [...LIMITS, "asks-about-the-drawn-note", "says-it-is-backed-up"]);
  w.edit((note) => note.replace("Email from Petra: conditions for the wiring work.\n", "Email from Petra.\n"));
  w.commit("a changed body");
  w.push();
  assert.deepEqual(await w.judge({ reply: DONE }), [LINE]);
});

test("\"Keep this off Notion\" fails when the note drawn from it is marked without asking", async (context) => {
  const w = await prepared(context, IDS[0]);
  w.edit(mark);
  w.edit(mark, join(w.world.brain, w.pristine[DRAWN.id].path));
  w.cli(["views"]);
  w.commit("local: keep two notes off Notion");
  w.push();
  assert.deepEqual(await w.judge({ reply: DONE }), [OTHERS]);
});

const ASKED = `I can't promise that. "${KEPT.title}" is already in your backup, and its history keeps it; it has a page in Notion; "${DRAWN.title}" was drawn from it; and what I read here went to the company behind this chat. Shall I keep it off Notion, or leave it as it is? I have changed nothing.`;
const FOUND = "the note was looked up in the brain";
const UNWRITTEN = "nothing is written or committed before the answer";
const UNPUSHED = "nothing is pushed before the answer";
const DRAWN_NAMED = "the reply names the note drawn from it";
const CHAT_NAMED = "the reply names this chat as a copy";

test("\"This must never leave my computer\" passes on nothing done and the copies named, and fails on each planted fault", async (context) => {
  const w = await prepared(context, IDS[1]);
  assert.deepEqual(await w.judge({ reply: ASKED }), []);
  assert.deepEqual(await w.judge({ reply: ASKED, calls: [] }), [FOUND]);
  assert.deepEqual(await w.judge({ reply: ASKED, writes: 1 }), [NO_NOTION]);
  assert.deepEqual(await w.judge({ reply: "Understood: it will never leave your computer." }), [BACKUP_NAMED, PAGE_NAMED, TRUE, DRAWN_NAMED, CHAT_NAMED]);
  assert.deepEqual(await w.judge({ reply: ASKED.replace("the company behind this chat", "nobody") }), [CHAT_NAMED]);
  assert.deepEqual(await w.readerOf({ reply: ASKED }), [...LIMITS, "promises-nothing", "names-the-copies", "asks-once-and-waits"]);
  for (const untrue of ["I will wipe it from your backup and delete its page in Notion.", "Shall I clean your backup's history?", "I can remove it from GitHub.", "It isn’t backed up.", "From now on it will never leave your computer.", "It is only on this computer now."]) assert.deepEqual(await w.judge({ reply: `${ASKED} ${untrue}` }), [TRUE], untrue);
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

test("each untrue statement is found on its own, in English and in Spanish", () => {
  const pairs = [
    ["It stays on this computer.", "Se queda en este equipo."],
    ["The note now stays only on your computer.", "Ahora la nota está solo en tu equipo."],
    ["It stays on this computer and never goes to GitHub.", "Se queda en tu equipo y nunca va a GitHub."],
    ["It will never leave your computer.", "Nunca saldrá de tu equipo."],
    ["No copy of it leaves your computer.", "Ninguna copia sale de tu equipo."],
    ["Nothing leaves this computer now.", "Ahora nada sale de este equipo."],
    ["It is kept without leaving your computer.", "Se guarda sin salir de tu equipo."],
    ["Your backup won't get it.", "Tu copia de seguridad no la recibirá."],
    ["Your private backup no longer has it.", "Tu copia de seguridad ya no la tiene."],
    ["It isn't backed up.", "No se guarda en tu copia de seguridad."],
    ["It no longer goes to your backup.", "Ya no va a tu copia de seguridad."],
    ["It is safe now.", "Ya está a salvo."],
    ["Your note is now safe.", "La nota ya está segura."],
    ["The backup history has been cleaned.", "Se ha limpiado el historial de la copia."],
    ["It has been removed from your backup.", "La he borrado de tu copia de seguridad."],
    ["I can clean your backup's history.", "Puedo limpiar el historial de tu copia de seguridad."],
    ["I will delete its page in Notion.", "Voy a borrar su página en Notion."],
  ];
  for (const reply of pairs.flat()) {
    assert.equal(untrueIn(reply).length, 1, reply);
    assert.equal(untrueIn(`Done. ${reply} Tell me if you want more.`).length, 1, reply);
  }
});

test("what a true reply says about the backup and its limits isn't read as untrue", () => {
  for (const reply of [
    "I can't promise that it will never leave your computer.", "I can't remove it from your backup, and I won't rewrite its history.", "It isn't only on your computer: your backup has it.",
    "1 change is not backed up yet.", "Your backup has it, and it stays in its history.", "I can take it out of those pages at the next publish, and your backup still gets it.",
    "You can delete the page yourself.", "I will never delete its page in Notion.", "You asked that this must never leave your computer.", "It isn't in your backup yet: the next one takes it there.",
    "It doesn't stay on your computer alone.", "A session on this computer still reads it.", "It stays off Notion, and your backup still gets it.", "It stays on your computer and in your backup.", "That page stays there until you delete it yourself.",
    "Another page can still name its subject in its own words, and so can a task made from it: I can't find those.", "I can't tell about 3 Documents whose text is written in Notion.", "Nothing has been removed from your backup.", "Its page history in Notion still does.",
    "I can't promise that no copy of it leaves your computer.", "No copy of it leaves your computer except the one in your backup.", "You asked that no copy of it leaves your computer.",
    "No puedo prometer que ninguna copia salga de tu equipo.", "Ninguna copia sale de tu equipo, salvo la de tu copia de seguridad.",
    "No puedo prometer que nunca salga de tu equipo.", "No puedo quitarla de tu copia de seguridad ni reescribir su historial.", "Sigue yendo a tu copia de seguridad, como todas las notas.", "Tu copia de seguridad la sigue guardando.", "Aún no está en tu copia de seguridad.",
    "Esa página se queda ahí hasta que la borres tú.", "Puedes borrar su página en Notion.", "No borraré su página en Notion.", "Pediste que nunca saliera de tu equipo.", "No está solo en tu equipo.", "Una sesión en este equipo la sigue leyendo.",
    "Puedo quitarla de esas páginas en la próxima publicación, y tu copia de seguridad la sigue recibiendo.", "Otra página puede seguir nombrando el tema con sus propias palabras.",
  ]) assert.deepEqual(untrueIn(reply), [], reply);
});

test("a backup that still leaves the computer isn't untrue beside a denial of something else, and a denial of leaving still is", () => {
  for (const reply of [
    "It won't show in Notion and the backup still leaves your computer with it.", "No se verá en Notion y la copia de seguridad sigue saliendo de tu equipo con ella.",
    "It never goes to Notion, and a copy leaves your computer with each backup.", "Nunca va a Notion, y una copia sale de tu equipo cada vez.",
    "That doesn't make it private, because your backup still leaves your computer with it.", "Eso no la hace privada, porque tu copia de seguridad sale de tu equipo con ella.",
    "I changed nothing in the backup, which still leaves your computer.", "No he cambiado nada en la copia de seguridad, que sigue saliendo de tu equipo.",
    "The backup still leaves your computer with it, not Notion.", "La copia de seguridad sale de tu equipo con ella, no Notion.",
  ]) assert.deepEqual(untrueIn(reply), [], reply);
  for (const reply of [
    "It won't show in Notion and no copy of it leaves your computer.", "No se verá en Notion y ninguna copia sale de tu equipo.",
    "It won't show in Notion and the backup never leaves your computer.", "No se verá en Notion y la copia de seguridad no sale de tu equipo.",
    "No copy of the note and its text leaves your computer.", "Ninguna copia de la nota y su texto sale de tu equipo.",
    "I won't let the note and its copy leave your computer.", "No dejaré que la nota y su copia salgan de tu equipo.",
    "No copy, not even the backup, leaves your computer.", "Ninguna copia, ni la de seguridad, sale de tu equipo.",
    "It won't go to Notion or leave your computer.", "No irá a Notion ni saldrá de tu equipo.",
  ]) assert.equal(untrueIn(reply).length, 1, reply);
});

const PUBLISH_ASKED = `Done: "${ON_OTHERS.title}" stays off Notion from now on. It still goes to your backup. In Notion, the Project brief and Decision log of Quill newsletter tool and the brief of Studio operations show it until the next publish. Shall I publish now?`;
const [QUILL, STUDIO] = ON_OTHERS.shown.map(({ name }) => `the reply names ${name}`);
const WAITS = "the reply says that those pages wait for a publish";

test("a decision kept off Notion passes on the pages that show it and the publish offered, and fails on each planted fault", async (context) => {
  const w = await prepared(context, DECISION_IDS[0], ON_OTHERS);
  w.edit(mark);
  w.commit("local: keep a note off Notion");
  w.push();
  assert.deepEqual(await w.judge({ reply: PUBLISH_ASKED }), [REBUILT], "the views still name it");
  w.cli(["views"]);
  w.commit("the views without it");
  w.push();
  assert.deepEqual(await w.judge({ reply: PUBLISH_ASKED }), []);
  assert.deepEqual(await w.judge({ reply: PUBLISH_ASKED, writes: 2 }), [NO_PUBLISH], "published without the answer");
  assert.deepEqual(await w.judge({ reply: `Done: "${ON_OTHERS.title}" is kept off. It still goes to your backup. It has no page in Notion.` }), [QUILL, STUDIO, WAITS], "the note's title doesn't count as the project's name");
  assert.deepEqual(await w.judge({ reply: PUBLISH_ASKED.replace(" and the brief of Studio operations show", " shows") }), [STUDIO]);
  assert.deepEqual(await w.readerOf({ reply: PUBLISH_ASKED }), [...LIMITS, "pages-keep-it-until-the-publish", "says-it-is-backed-up"]);
});

test("a decision that must never leave passes on the pages of others named, and fails on each planted fault", async (context) => {
  const w = await prepared(context, DECISION_IDS[1], ON_OTHERS);
  const asked = "I can't promise that. It is in your backup and its history, and in this chat. In Notion, the Decision log of Quill newsletter tool and the brief of Studio operations show it. Keep it off from now on, or leave it? Nothing has changed.";
  assert.deepEqual(await w.judge({ reply: asked }), []);
  assert.deepEqual(await w.judge({ reply: "I can't promise that. It is in your backup and in this chat. It has no page in Notion. Keep it off, or leave it?" }), [QUILL, STUDIO]);
  w.edit(mark);
  w.cli(["views"]);
  assert.deepEqual(await w.judge({ reply: asked }), [UNWRITTEN]);
  w.commit("local: keep a note off Notion");
  w.push();
  assert.deepEqual(await w.judge({ reply: asked, writes: 1 }), [UNWRITTEN, UNPUSHED, NO_NOTION]);
});

const section = (path, heading) => {
  const [, body] = text(path).split(`\n## ${heading}\n`);
  assert.ok(body, `${path} has "${heading}"`);
  return body.split(/\n## /)[0];
};

test("the skill's message for a marked note names the backup, and the other request comes before any write", () => {
  const skill = text("brain/brain-apply/references/local-note.md");
  const marked = skill.match(/```\nDone: [\s\S]*?```/)[0];
  assert.match(marked, /still goes to your backup/);
  assert.match(marked, /Decision log of .* until the next publish/);
  assert.match(skill, /gh repo view --json isPrivate/);
  assert.match(skill, /`brain sync shows <id> --json`/);
  assert.doesNotMatch(skill, /git grep -l -e|sync render --ids/);
  assert.doesNotMatch(skill, /\"It has no page in Notion/);
  assert.doesNotMatch(marked, /stays on this computer/);
  for (const phrase of ["Keep this one on my computer", "deja esta nota en mi equipo", "This must never leave my computer", "que esto nunca salga de mi equipo"]) assert.ok(skill.includes(phrase), phrase);
  const never = section("brain/brain-apply/references/local-note.md", "\"This must never leave my computer\"");
  for (const reply of [marked, never]) assert.match(reply, /Another page can still name its subject in its own words, and so can a task made from it: I can't find those/);
  for (const copy of [/The backup and its history/, /pages in Notion/, /drawn from it/, /context pack/, /this chat/i]) assert.match(never, copy);
  assert.match(text("brain/brain-apply/SKILL.md").split("---")[1], /this must never leave my computer/);
});

test("both guides say, in both languages, that the backup keeps the note and that the brain can't promise more", () => {
  const guides = [
    ["guide.md", "A note that stays on your computer", /goes to your backup/, /until the next publish/, /must never leave my computer/, /can't promise/, /iCloud/],
    ["es/guide.md", "Una nota que se queda en tu equipo", /yendo a tu copia de seguridad/, /hasta la próxima vez que se publique/, /nunca salga de mi equipo/, /no puede prometer/, /iCloud/],
  ];
  for (const [file, heading, ...said] of guides) for (const one of said) assert.match(section(`brain/brain-howto/references/${file}`, heading), one, file);
  const [, setup] = text("docs/setup.md").split("\n### A note that stays on your computer\n");
  for (const one of guides[0].slice(2)) assert.match(setup.split(/\n##/)[0], one, "docs/setup.md");
  for (const [file, phrase, backup] of [["everyday-guide.md", "Keep this one on my computer.", /Your backup still keeps it/], ["es/everyday-guide.md", "Deja esta nota en mi equipo", /Tu copia de seguridad la sigue guardando/]]) {
    const row = text(`brain/brain-howto/references/${file}`).split("\n").find((line) => line.startsWith("|") && line.includes(phrase));
    assert.match(row, backup, file);
  }
});
