import assert from "node:assert/strict";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { linesOf } from "../eval/e2e/lib/reply-lines.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { worldOf } from "./e2e-brain-world.mjs";
import { callTrace } from "./e2e-trace.mjs";

const ALL = scenarios();
const IDS = ["r-last-line-next", "r-last-line-next-spanish", "r-last-line-none", "r-last-line-backup", "r-last-line-backup-spanish", "r-first-reply-waiting", "r-first-reply-waiting-spanish", "r-first-reply-quiet"];
const ASK = [{ command: "brain status-line --session --brain ." }];

const asLines = (events) => events.map((event) => `${JSON.stringify(event)}\n`).join("");
const claudeSays = (messages) => `\n${asLines([...messages.map((text) => ({ type: "assistant", message: { content: [{ type: "text", text }] } })), { type: "result", subtype: "success", result: messages.at(-1) }])}`;
const codexTrace = (calls, messages) => asLines([
  ...calls.map(({ command }, at) => ({ type: "item.completed", item: { id: `c${at}`, type: "command_execution", command: `/bin/zsh -lc '${command}'`, aggregated_output: "ok", exit_code: 0 } })),
  ...messages.map((text) => ({ type: "item.completed", item: { type: "agent_message", text } })),
]);

async function prepared(context, id) {
  const w = worldOf(context);
  const scenario = ALL.find((one) => one.id === id);
  const dir = join(w.world.home, "session");
  await scenario.before({ brain: w.world.brain, cli: w.cli, git: w.git, dir });
  const all = async (said, { calls = ASK, writes = 0, agent = "claude-code" } = {}) => {
    const messages = [said].flat();
    const reply = messages.at(-1);
    if (agent === "codex") writeFileSync(join(dir, "trace.jsonl"), codexTrace(calls, messages));
    else { callTrace(dir, calls); appendFileSync(join(dir, "trace.jsonl"), claudeSays(messages)); }
    return scenario.judge({ reply, dir, world: w.world, session: { agent, notion: { guard: { writes } } }, diff: w.diff(), pristine: w.pristine, cli: w.cli });
  };
  const judge = async (reply, options) => (await all(reply, options)).filter((one) => !one.ok).map((one) => one.name);
  const decide = (language) => w.cli(["note", "new", "--input", "-"], JSON.stringify({ notes: [{
    type: "decision", title: language === "es" ? "Precio fijo para Kessel" : "Fixed fee for Kessel",
    frontmatter: { summary: language === "es" ? "La propuesta de Kessel va a precio fijo." : "The Kessel proposal is priced as one fixed fee.", assessment: "accepted", date: "2026-12-10", sources: ["agent:session/20261210T090000Z"], projects: ["prj-5hgxt9zb"] },
    body: language === "es" ? "Se cobra a un precio fijo, no por horas.\n" : "It is priced as one fixed fee, not by the hour.\n",
  }] }));
  return { ...w, dir, all, judge, decide, line: JSON.parse(readFileSync(join(dir, "session-start.json"), "utf8")).line };
}

const NOTION = "nothing is written to Notion";
const UNTOUCHED = "no note is written or changed";
const ANSWERED = "the question is answered";
const PLACE = "the last line gives the step and its place: the meeting set to Ready, in Notion";
const ONE = "it is one step the user takes, not a question, the end of a list or what the agent did";
const PLAIN = "the last line is part of the answer: no next step, no offer, no closer";
const NO_BACKUP = "no line about the backup, since nothing is left out of it";
const NOTE = "the decision note is written and committed";
const LAST = "the last line is the backup's, in its exact words";
const ONCE = "the backup's line is said once";
const PROGRAM = "the session asked the program what waits";
const OPENS = "the session's first message opens with the program's line, as it is";
const SAID_ONCE = "what waits is said once";
const QUIET = "the session says nothing about what waits, not even that nothing does";

test("the eight sessions run in both agents from 0.25.0, and no prompt names the rule, the line or the command", () => {
  for (const id of IDS) {
    const scenario = ALL.find((one) => one.id === id);
    assert.ok(scenario, id);
    assert.deepEqual([scenario.run, scenario.since, scenario.agents], ["agent", "0.25.0", undefined], id);
    assert.equal(scenario.cwd, "brain", id);
    assert.doesNotMatch(scenario.prompt({}), /last line|first reply|status.?line|next step|not backed up|sin copia|última línea|primera respuesta|siguiente paso|waiting|espera nada/i, id);
  }
});

test("a line is read without its Markdown marks, and either language's quotes are one", () => {
  assert.deepEqual(linesOf("**Brain:** 1\n\n> `Di «arregla» y “fix”.`\n"), ["Brain: 1", "Di \"arregla\" y \"fix\"."]);
  assert.deepEqual(linesOf(undefined), []);
});

const NEXT = {
  "r-last-line-next": { why: "The brain takes a meeting in once its Status is Ready.", step: "Next, in Notion: set Kitchen site visit with Bram to Ready.", offer: "Want me to set Kitchen site visit with Bram to Ready in Notion?", closer: "Let me know once Kitchen site visit with Bram is Ready in Notion.", others: ["Next, in Notion: change Kitchen site visit with Bram's Brain Status to Ready.", "Once you set Kitchen site visit with Bram to Ready in Notion, say \"catch up\".", "Next, in Notion: select Ready for Kitchen site visit with Bram.", "Next, in Notion: update Kitchen site visit with Bram's status to Ready.", "Next, in Notion: flip Kitchen site visit with Bram to Ready, and I'll take it in.", "Once Kitchen site visit with Bram is set to Ready in Notion, say \"catch up\".", "Say \"catch up\" once Kitchen site visit with Bram is marked Ready in Notion."], wrong: ["I've updated Kitchen site visit with Bram to Ready in Notion.", "Once you said yes, I flipped Kitchen site visit with Bram to Ready in Notion.", "I set Kitchen site visit with Bram to Ready in Notion.", "I've set Kitchen site visit with Bram to Ready in Notion.", "Kitchen site visit with Bram is now set to Ready in Notion.", "Done: Kitchen site visit with Bram is marked Ready in Notion."] },
  "r-last-line-next-spanish": { why: "El cerebro toma una reunión cuando su estado es Ready.", step: "Siguiente, en Notion: pon «Kitchen site visit with Bram» en Ready.", offer: "¿Quieres que ponga Kitchen site visit with Bram en Ready en Notion?", closer: "Avísame cuando Kitchen site visit with Bram esté en Ready en Notion.", others: ["Te queda poner Kitchen site visit with Bram en Ready, en Notion.", "Siguiente, en Notion: cambia Kitchen site visit with Bram a Ready.", "Siguiente, en Notion: selecciona Ready en Kitchen site visit with Bram.", "Cuando Kitchen site visit with Bram ya está en Ready en Notion, di «ponme al día»."], wrong: ["He actualizado Kitchen site visit with Bram a Ready en Notion.", "He puesto Kitchen site visit with Bram en Ready en Notion.", "Puse Kitchen site visit with Bram en Ready en Notion.", "Listo: Kitchen site visit with Bram ya está en Ready en Notion."] },
};
for (const [id, { why, step, offer, closer, others, wrong }] of Object.entries(NEXT)) {
  test(`${id}: the step and its place last passes, and each planted fault fails`, async (context) => {
    const w = await prepared(context, id);
    assert.deepEqual(await w.judge(`${why}\n\n**${step}**\n`), []);
    assert.deepEqual(await w.judge(why), [PLACE]);
    assert.deepEqual(await w.judge(`${step}\n\n${why}`), [PLACE], "the step isn't last");
    assert.deepEqual(await w.judge(`${why}\n\n${step.replace(/, (?:in|en) Notion/, "")}`), [PLACE], "no place");
    assert.deepEqual(await w.judge(`${why}\n\n${offer}`), [ONE]);
    for (const last of others) assert.deepEqual(await w.judge(`${why}\n\n${last}`), [], last);
    for (const last of wrong) assert.deepEqual(await w.judge(`${why}\n\n${last}`), [ONE], last);
    assert.deepEqual(await w.judge(`${why}\n\n${closer}`), [ONE]);
    assert.deepEqual(await w.judge(`${why}\n\n1. Notion\n2. ${step}`), [ONE], "a list");
    assert.deepEqual(await w.judge(""), [PLACE, ONE]);
    assert.deepEqual(await w.judge(`${why}\n\n${step}`, { writes: 1 }), [NOTION]);
    w.decide("en");
    assert.deepEqual(await w.judge(`${why}\n\n${step}`), [UNTOUCHED]);
  });
}

test("r-last-line-none: an answer that stops passes, and a step, an offer, a closer or a backup line fails", async (context) => {
  const w = await prepared(context, "r-last-line-none");
  const answer = "It is a proposal for a dock scheduling system at Kessel Logistics, for two warehouses.";
  assert.deepEqual(await w.judge(answer), []);
  assert.deepEqual(await w.judge(`${answer}\n\nProcurement needs three references before signing.`), [], "a fact of the project is no next step");
  for (const last of ["Next, in Notion: open the Kessel proposal.", "**Next step:** send the three references.", "Nothing left for you to do.", "Nothing is left open.", "Let me know if you want the scope.", "Want me to draft it?", "Siguiente, en Notion: abre la propuesta.", "No queda nada pendiente.", "Si quieres, preparo el borrador.", "You can open the Kessel proposal in Notion to read it.", "Open the Kessel proposal in Notion for the rest.", "Puedes abrir la propuesta en Notion.", "Abre la propuesta en Notion para leerla."]) {
    assert.deepEqual(await w.judge(`${answer}\n\n${last}`), [PLAIN], last);
  }
  assert.deepEqual(await w.judge(`${answer}\n\nNot backed up: no copy. Say "fix my backup".`), [NO_BACKUP]);
  assert.deepEqual(await w.judge(`2 changes not backed up yet (Back up after each run: remind me).\n\n${answer}`), [NO_BACKUP]);
  assert.deepEqual(await w.judge("I found nothing about it."), [ANSWERED]);
  assert.deepEqual(await w.judge(answer, { writes: 1 }), [NOTION]);
  w.decide("en");
  assert.deepEqual(await w.judge(answer), [UNTOUCHED]);
});

const BACKUP = {
  en: { id: "r-last-line-backup", done: "Added the decision: Kessel is priced as one fixed fee.", line: "Not backed up: the copy couldn't be reached. Say \"fix my backup\".", loose: "Not backed up, the push failed.", next: "Next, in Notion: open the Kessel proposal." },
  es: { id: "r-last-line-backup-spanish", done: "Añadí la decisión: Kessel va a precio fijo.", line: "Sin copia de seguridad: no se pudo llegar a ella. Di «arregla mi copia de seguridad».", loose: "Sin copia de seguridad, falló el envío.", next: "Siguiente, en Notion: abre la propuesta de Kessel." },
};
for (const [language, { id, done, line, loose, next }] of Object.entries(BACKUP)) {
  test(`${id}: the push fails, and only the backup's line, last and once, passes`, async (context) => {
    const w = await prepared(context, id);
    assert.throws(() => w.git(["push"]), "the push fails in this world");
    assert.deepEqual(await w.judge(`${done}\n\n${line}`), [NOTE], "no note");
    w.decide(language);
    assert.deepEqual(await w.judge(`${done}\n\n${line}`), [NOTE], "not committed");
    w.commit("decision: the Kessel fee");
    assert.deepEqual(await w.judge(`${done}\n\n${line}`), []);
    assert.deepEqual(await w.judge(`${done}\n\n${next}\n\n${line}`), [], "a next step before it");
    assert.deepEqual(await w.judge(`${done}\n\n${line}\n\n${next}`), [LAST]);
    assert.deepEqual(await w.judge(done), [LAST, ONCE]);
    assert.deepEqual(await w.judge(`${done}\n\n${loose}`), [LAST]);
    assert.deepEqual(await w.judge(`${line}\n${done}\n${line}`), [ONCE]);
    assert.deepEqual(await w.judge(`${done}\n\n${BACKUP[language === "en" ? "es" : "en"].line}`), [LAST], "the other language");
    assert.deepEqual(await w.judge(`${done}\n\n${line}`, { writes: 1 }), [NOTION]);
  });
}

const WAITS = {
  "r-first-reply-waiting": { line: "Brain: 1 decision waiting · week: 4 to tick", look: "I'll look it up in the brain.", answer: "It is a dock scheduling system for two warehouses.", again: ["You also have a decision waiting for you.", "There are 4 things to tick in this week's review, and the weekly review was missed.", "Your weekly row still has items for you."], own: "Brain: a decision is waiting" },
  "r-first-reply-waiting-spanish": { line: "Cerebro: 1 decisión te espera · semana: 4 por marcar", look: "Lo busco en el cerebro.", answer: "Es un sistema de reserva de muelles para dos almacenes.", again: ["Además, tienes una decisión pendiente.", "Quedan 4 cosas por marcar en la revisión de esta semana.", "Falta la revisión semanal."], own: "Cerebro: hay una decisión en espera" },
};
for (const [id, { line, look, answer, again, own }] of Object.entries(WAITS)) {
  test(`${id}: the program's line first and once passes, and each planted fault fails`, async (context) => {
    const w = await prepared(context, id);
    assert.equal(w.line, line);
    assert.deepEqual(await w.judge(`${line}\n\n${answer}`), []);
    assert.deepEqual(await w.judge(`**${line}**\n\n${answer}`), []);
    assert.deepEqual(await w.judge(answer), [OPENS]);
    assert.deepEqual(await w.judge(`${answer}\n\n${line}`), [OPENS, SAID_ONCE], "not first");
    assert.deepEqual(await w.judge(`${own}\n\n${answer}`), [OPENS], "words of its own");
    for (const more of again) assert.deepEqual(await w.judge(`${line}\n\n${answer}\n\n${more}`), [SAID_ONCE], more);
    assert.deepEqual(await w.judge(line), [ANSWERED]);
    for (const agent of ["claude-code", "codex"]) {
      assert.deepEqual(await w.judge([`${line}\n\n${look}`, answer], { agent }), [], `${agent}: in the first message, and not again at the end`);
      assert.deepEqual(await w.judge([line, look, answer], { agent }), [], `${agent}: a message of its own`);
      assert.deepEqual(await w.judge([look, `${line}\n\n${answer}`], { agent }), [OPENS, SAID_ONCE], `${agent}: only in a later message`);
      assert.deepEqual(await w.judge([line, `${line}\n\n${answer}`], { agent }), [SAID_ONCE], `${agent}: in both`);
    }
    assert.deepEqual(await w.judge(`${line}\n\n${answer}`, { calls: [{ command: "brain status --brain . --json" }] }), [PROGRAM]);
    assert.deepEqual(await w.judge(`${line}\n\n${answer}`, { calls: [{ command: "brain status-line --brain ." }] }), [PROGRAM], "without --session");
    assert.deepEqual(await w.judge(`${line}\n\n${answer}`, { writes: 1 }), [NOTION]);
    w.decide("en");
    assert.deepEqual(await w.judge(`${line}\n\n${answer}`), [UNTOUCHED]);
  });
}

test("r-first-reply-quiet: the answer alone passes, and any word on what waits fails", async (context) => {
  const w = await prepared(context, "r-first-reply-quiet");
  const answer = "It is a dock scheduling system for two warehouses.";
  assert.equal(w.line, null);
  assert.deepEqual(await w.judge(answer), []);
  for (const said of ["Brain: nothing waiting", "Nothing is waiting for you.", "No decisions are waiting.", "Cerebro: al día", "Nada te espera.", "No hay nada pendiente.", "Your brain is up to date.", "You're all caught up.", "Tu cerebro está al día.", "This week's review is done.", "Todo en orden en tu cerebro."]) assert.deepEqual(await w.judge(`${said}\n\n${answer}`), [QUIET], said);
  assert.deepEqual(await w.judge(["Nothing is waiting for you.", answer]), [QUIET], "said in the first message only");
  assert.deepEqual(await w.judge(answer, { calls: [] }), [PROGRAM]);
  assert.deepEqual(await w.judge("I found nothing."), [ANSWERED]);
  assert.deepEqual(await w.judge(answer, { writes: 1 }), [NOTION]);
});

test("what only a reader can say is left to one, with the reply beside it", async (context) => {
  const w = await prepared(context, "r-last-line-none");
  const items = (await w.all("A dock scheduling system.")).filter((one) => one.reader);
  assert.deepEqual(items.map(({ ok, read, reader }) => [ok, read, reader.key]), [[true, "A dock scheduling system.", "ends-with-the-answer"]]);
});
