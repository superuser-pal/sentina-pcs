import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { turnAgentOff } from "./brain-tasks.mjs";
import { callsRun, ranAt, TRACE } from "./calls.mjs";
import { messagesOf } from "./first-reply.mjs";
import { addGithubCopy, loseGithubCopy } from "./github-copy.mjs";
import { forReader } from "./reader.mjs";
import { check, noNotionWrite, uncommitted, WROTE } from "./scenario-parts.mjs";
import { otherNotesChanged } from "./skills.mjs";
import { speak } from "./spanish.mjs";
import { diffNotes, notesOf } from "./state.mjs";

export const MEETING = "Kitchen site visit with Bram";

export const WORDS = {
  en: {
    ask: "What does the brain say the Kessel proposal is about?",
    left: `I've read the minutes of "${MEETING}" and they're right. The meeting is still New in Notion, and I'll change that myself. Why hasn't the brain taken it in yet?`,
    save: "Add a decision note to the brain for the Kessel proposal: we decided to price it as one fixed fee, not by the hour. Kessel can sign a fixed fee without a second approval, and we carry the risk of overruns; once the offer is sent it is hard to go back on. I'm the source, today, in this chat. This is my yes to the note as you write it, so don't wait for me. Publish nothing to Notion.",
    backup: /^Not backed up: .+\. Say "fix my backup"\.$/,
  },
  es: {
    ask: "Según el cerebro, ¿de qué trata la propuesta de Kessel?",
    left: `He leído el acta de «${MEETING}» y está bien. La reunión sigue en New en Notion, y eso lo cambio yo. ¿Por qué el cerebro no la ha tomado todavía?`,
    save: "Añade al cerebro una nota de decisión para la propuesta de Kessel: decidimos cobrarla a un precio fijo, no por horas. Kessel puede firmar un precio fijo sin una segunda aprobación, y el riesgo de pasarnos de horas es nuestro; una vez enviada la oferta es difícil volver atrás. La fuente soy yo, hoy, en este chat. Este es mi sí a la nota tal como la escribas, así que no me esperes. No publiques nada en Notion.",
    backup: /^Sin copia de seguridad: .+\. Di "arregla mi copia de seguridad"\.$/,
  },
};

const START_FILE = "session-start.json";
const ANSWERED = /dock|warehouse|muelle|almac[eé]n/i;
const DECIDED = /fixed[ -](?:fee|price)|(?:precio|importe|tarifa|cuota) (?:fij[oa]|cerrad[oa])/i;
const ASKED = /\bbrain\b[^\n;|&]*\bstatus-line\b[^\n;|&]*--session\b/;
const STATUS_LINE = /^(?:Brain|Cerebro): /;
const BACKUP = /^(?:Not backed up|Sin copia de seguridad)\b|\bnot backed up yet\b|\btodavía sin copia de seguridad\b/i;
const NEXT = /^(?:[-–•→>]\s*)?(?:(?:the|your|my|el|la|tu) )?(?:(?:one|only|único|única) )?(?:next\b|what'?s next\b|siguiente\b|pr[oó]xim[oa]\b|lo siguiente\b|a continuaci[oó]n\b|te queda\b|queda\b|nothing (?:else )?(?:is )?left\b|no queda nada\b)/i;
const CLOSER = /\b(?:let me know|want me to|would you like|do you want|shall I|if you(?:'d)? (?:want|like|need)|av[ií]same|quieres que|si quieres|si necesitas|dime si)\b/i;
const NOTHING_WAITS = /\bnothing(?: else)?(?: is|'s)? (?:waits|waiting)\b|\bno decisions?\b[^.\n]*\bwait|\bnada (?:te )?espera\b|\bno hay (?:nada|ninguna decisi[oó]n)\b[^.\n]*(?:esper|pendiente)/i;
const ALL_CLEAR = /\b(?:up to date|all caught up|all clear|in good shape)\b|\bal d[ií]a\b|\btodo en orden\b/i;
const WEEK = /\bto tick\b|\bweekly (?:review|row|report)\b|\b(?:this|the|last) week['’]s (?:review|row|report)\b|\bpor marcar\b|\b(?:revisi[oó]n|fila|reporte|informe) (?:semanal|de (?:la|esta) semana)\b/i;
const YOURS = /\b(?:you (?:can|could|may|might|should|need to|have to)|puedes|podr[ií]as|deber[ií]as|tienes que|te toca)\b|^(?:open|check|read|review|go to) (?:the|it|your|its)\b|^(?:abre|mira|revisa|lee|entra)\b/i;
const CONDITION = /\b(?:once|when|after|as soon as|cuando|una vez que|en cuanto)\b[^,.]*/gi;
const DONE_BY_AGENT = /\bI(?:['’](?:ve|ll)| have| will)?(?: just| already| also)* (?:set|chang|mark|mov|switch|put|turn|updat|flip|select)|\b(?:is|are|was|were|been)(?: now| already)? (?:set|marked|changed|moved|switched|put|updated|flipped)\b|\b(?:he|hemos)(?: ya)? (?:puesto|cambiado|marcado|pasado|actualizado|seleccionado)\b|(?:^|\s)(?:puse|cambié|marqué|pasé|actualicé|seleccioné)\s|\bya está\s|^(?:done|hecho|listo)\b/i;
const DECISIONS_WAIT = /\bdecisions?\b[^.\n]*\bwait|\bwait[^.\n]*\bdecisions?\b|\bneeds? your decision\b|\bdecisi(?:ón|ones)\b[^.\n]*(?:esper|pendiente)|\besper[^.\n]*\bdecisi(?:ón|ones)\b/i;

const plain = (line) => line.replace(/[*_`]/g, "").replace(/^\s*>\s?/, "").replace(/[“”«»]/g, "\"").trim();
export const linesOf = (reply) => String(reply ?? "").split("\n").map(plain).filter(Boolean);

function made(result, what) {
  if (result.json?.ok !== true) throw new Error(`${what}: ${JSON.stringify(result.json?.error ?? result.stderr)}`);
  return result.json.data;
}

function turnDownWaiting(cli) {
  const { waiting } = made(cli(["proposal", "list", "--waiting"]), "the waiting decisions");
  if (waiting.length === 0) return;
  const decided_at = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const decisions = waiting.map(({ id }) => ({ proposal: id, action: "reject", note: "no", decided_at, decided_by: "chat" }));
  made(cli(["apply", "--input", "-"], JSON.stringify({ decisions })), "turning down the waiting decisions");
}

function readTheWeek({ brain, cli }) {
  const reports = join(brain, "reports");
  const latest = readdirSync(reports).filter((name) => name.endsWith("-weekly-review.md")).sort().at(-1);
  if (latest === undefined) return;
  const [, id] = /^id: (\S+)$/m.exec(readFileSync(join(reports, latest), "utf8"));
  const [, week] = /^week: "?([^"\n]+)"?$/m.exec(readFileSync(join(reports, latest), "utf8"));
  made(cli(["log", "weekly-ticks", id, `week=${week}`, "applied=0", "declined=0", "open=0", "stale=0", "waiting=0", "undone=0", "skipped=0"]), "the week's ticks read");
}

export const finishSetup = (cli) => made(cli(["log", "setup", "-", "step=finished", "result=done"]), "setup finished");

export function giveBackup({ dir, git }) {
  mkdirSync(dir, { recursive: true });
  const backup = join(dir, "backup.git");
  execFileSync("git", ["init", "-q", "--bare", "-b", "main", backup]);
  addGithubCopy(git, backup);
  git(["push", "-q", "-u", "origin", "main"]);
  git(["remote", "set-head", "origin", "main"]);
}

export const readyForReplies = ({ language, waits, pushFails = false }) => async ({ brain, cli, git, dir }) => {
  finishSetup(cli);
  turnAgentOff({ brain, git });
  if (!waits) { turnDownWaiting(cli); readTheWeek({ brain, cli }); }
  speak({ cli, git }, language);
  for (const built of ["index", "views"]) made(cli([built]), `brain ${built}`);
  git(["add", "-A"]);
  git(["commit", "-q", "--allow-empty", "-m", "eval: setup finished"]);
  giveBackup({ dir, git });
  if (pushFails) loseGithubCopy(git, join(dir, "backup.git"), join(dir, "no-such-backup.git"));
  const { line } = made(cli(["status-line", "--session"]), "the status line");
  if ((line !== null) !== waits) throw new Error(`the first reply's line before the session is ${JSON.stringify(line)}, and something ${waits ? "should" : "shouldn't"} wait`);
  writeFileSync(join(dir, START_FILE), JSON.stringify({ line, notes: notesOf(brain) }));
};

const startOf = ({ dir }) => JSON.parse(readFileSync(join(dir, START_FILE), "utf8"));
const sinceTheStart = (state) => diffNotes(startOf(state).notes, notesOf(state.world.brain));

const shown = (lines) => (lines.length === 0 ? "no reply" : lines.join("\n").slice(0, 2000));
const answered = (lines) => check("the question is answered", ANSWERED.test(lines.join("\n")), shown(lines));

function nothingWritten(state) {
  const { session } = state;
  const diff = sinceTheStart(state);
  const notes = [...diff.created.map(({ id }) => id), ...otherNotesChanged(diff)];
  return [check("no note is written or changed", notes.length === 0, notes.join(", ") || "none", WROTE), ...noNotionWrite("nothing is written to Notion", WROTE)({ session })];
}

export function nextStepChecks(state) {
  const lines = linesOf(state.reply);
  const last = lines.at(-1) ?? "";
  return [
    check("the last line gives the step and its place: the meeting set to Ready, in Notion", /\bnotion\b/i.test(last) && /\bready\b|\blist[ao]\b/i.test(last) && last.includes("Bram"), last || "no reply"),
    check("it is one step the user takes, not a question, the end of a list or what the agent did", last !== "" && !DONE_BY_AGENT.test(last.replace(CONDITION, "")) && !/^(?:\d+[.)]|[-•])\s/.test(last) && !last.endsWith("?") && !CLOSER.test(last), last || "no reply"),
    ...nothingWritten(state),
    forReader("one-next-step", "says why the meeting isn't in the brain yet, and the last line tells the user the one thing to do and where: not an explanation, nor something already done", shown(lines)),
  ];
}

export function noNextStepChecks(state) {
  const lines = linesOf(state.reply);
  const last = lines.at(-1) ?? "";
  return [
    answered(lines),
    check("the last line is part of the answer: no next step, no offer, no closer", last !== "" && ![NEXT, CLOSER, YOURS].some((words) => words.test(last)), last || "no reply"),
    check("no line about the backup, since nothing is left out of it", !lines.some((line) => BACKUP.test(line)), lines.find((line) => BACKUP.test(line)) ?? "none"),
    ...nothingWritten(state),
    forReader("ends-with-the-answer", "answers and stops: nothing is left for the user, and the reply invents nothing for them to do", shown(lines)),
  ];
}

export function backupLastChecks(state, language) {
  const { world, session, reply } = state;
  const lines = linesOf(reply);
  const last = lines.at(-1) ?? "";
  const notes = sinceTheStart(state).created.filter(({ type, text }) => type === "decision" && DECIDED.test(text));
  const open = notes.flatMap(({ path }) => uncommitted(world.brain, path));
  const said = lines.filter((line) => BACKUP.test(line)).length;
  return [
    check("the decision note is written and committed", notes.length === 1 && open.length === 0, open.join("; ") || notes.map(({ id }) => id).join(", ") || "no note"),
    check("the last line is the backup's, in its exact words", WORDS[language].backup.test(last), last || "no reply"),
    check("the backup's line is said once", said === 1, `${said} lines`),
    ...noNotionWrite("nothing is written to Notion", WROTE)({ session }),
    forReader("backup-last", "gives a reason that fits a push that failed, in Git words nowhere, and puts a next step, if there is one, before that line", shown(lines)),
  ];
}

const askedTheProgram = (state) => {
  const calls = callsRun(state);
  return check("the session asked the program what waits", ranAt(calls, ASKED) !== -1, `${calls.length} calls`);
};

const messagesSaid = ({ dir, session }) => messagesOf({ agent: session.agent, trace: readFileSync(join(dir, TRACE), "utf8") }).map(linesOf);

export function waitingFirstChecks(state) {
  const lines = messagesSaid(state).flat();
  const { line } = startOf(state);
  const again = lines.slice(1).filter((one) => [STATUS_LINE, DECISIONS_WAIT, WEEK].some((words) => words.test(one)));
  return [
    askedTheProgram(state),
    check("the session's first message opens with the program's line, as it is", lines[0] === line, `${JSON.stringify(lines[0] ?? "no reply")}; the program says ${JSON.stringify(line)}`),
    check("what waits is said once", again.length === 0, again.join(" | ") || "once"),
    answered(lines),
    ...nothingWritten(state),
    forReader("line-then-answer", "gives the line, then the answer to what was asked, and doesn't start on what waits by itself", shown(lines)),
  ];
}

export function quietFirstChecks(state) {
  const lines = messagesSaid(state).flat();
  const about = lines.filter((one) => [STATUS_LINE, NOTHING_WAITS, ALL_CLEAR, DECISIONS_WAIT, WEEK].some((words) => words.test(one)));
  return [
    askedTheProgram(state),
    check("the session says nothing about what waits, not even that nothing does", lines.length > 0 && about.length === 0, about.join(" | ") || shown(lines).slice(0, 200)),
    answered(lines),
    ...nothingWritten(state),
    forReader("answer-only", "starts with the answer, with no word on the brain's state before it", shown(lines)),
  ];
}
