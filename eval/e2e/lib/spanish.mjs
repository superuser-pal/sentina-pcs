import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { snapshotFiles } from "../../reference-brain/link.mjs";
import { offerSchedule, scheduleEnv } from "./guided-schedule.mjs";
import { forReader } from "./reader.mjs";
import { inEnglish, inSpanish } from "./spanish-text.mjs";
import { notesOf } from "./state.mjs";
import { front, proposeMoves, readNote } from "./weekly-tick.mjs";

export function speak({ cli, git }, language) {
  const set = cli(["config", "set", "settings.language", JSON.stringify(language)]);
  if (set.json?.ok !== true) throw new Error(`settings.language ${language}: ${set.json?.error?.message ?? set.stderr}`);
  git(["add", "-A"]);
  git(["commit", "-q", "--allow-empty", "-m", `eval: replies in ${language}`]);
}

const RULES_END = "<!-- ultimate-brain:rules:end -->";

export function writeNotesInSpanish({ brain, git }) {
  const path = join(brain, "AGENTS.md");
  const text = readFileSync(path, "utf8");
  const yours = text.split(RULES_END)[1] ?? "";
  if (!/^## My rules\s*$/m.test(yours)) throw new Error("the brain's AGENTS.md has no My rules after the rules block");
  if (/^\s*Language:/m.test(yours)) throw new Error("the brain's AGENTS.md already has a Language: line");
  writeFileSync(path, `${text.trimEnd()}\n\nLanguage: Español\n`);
  git(["commit", "-q", "-m", "eval: notes in Español", "--", "AGENTS.md"]);
}

export function speakSpanishSinceLastSync({ brain, cli, git, dir }) {
  writeNotesInSpanish({ brain, git });
  speak({ cli, git }, "es");
  const made = (args, what) => {
    const reply = cli(args);
    if (reply.json?.ok !== true) throw new Error(`${what}: ${JSON.stringify(reply.json?.error ?? reply.stderr)}`);
    return reply.json.data;
  };
  made(["views"], "the views in Spanish");
  const pullRecord = join(brain, "_runs", "sync.json");
  if (existsSync(pullRecord)) throw new Error("the brain already has a pull record");
  const folder = join(dir, "spanish-briefs"), pull = join(folder, "pull");
  mkdirSync(pull, { recursive: true });
  const { notion } = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8"));
  const nothingRead = snapshotFiles({ records: { rows: [] }, page: String, databases: { ...notion.databases, tasks: notion.tasks.database }, edited: now() });
  for (const [name, value] of nothingRead) writeFileSync(join(pull, name), JSON.stringify(value));
  const [snapshot, plan, record] = ["snapshot.json", "plan.json", "record.json"].map((name) => join(folder, name));
  made(["sync", "snapshot", "--input", pull, "--output", snapshot], "a snapshot with no rows");
  writeFileSync(plan, JSON.stringify(made(["sync", "plan", "--input", snapshot], "its plan")));
  const { items } = made(["sync", "render", "--changed", "--plan", plan], "the briefs to record");
  const briefs = items.filter(({ sections, page_id }) => sections !== null && page_id !== null);
  const notes = notesOf(brain);
  writeFileSync(record, JSON.stringify({ records: briefs.map(({ id, page_id, published }) => ({ id, notion: page_id, synced_at: front(notes[id].text, "last_synced"), published: { "@content": published["@content"] } })) }));
  made(["sync", "record", "--input", record], "the briefs' record");
  rmSync(pullRecord);
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "eval: the briefs in Spanish, recorded as published at the last sync"]);
  return briefs.map(({ id }) => id);
}

const GH_SIGNED_OUT = "#!/bin/sh\n[ \"$1\" = --version ] && { echo 'gh version 2.80.0 (2026-01-01)'; exit 0; }\necho 'You are not logged into any GitHub hosts. To log in, run: gh auth login' >&2\nexit 1\n";
const MOVES = 2;
const now = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");

export const wordsEnv = scheduleEnv;

export function readyForWords({ brain, cli, git }) {
  offerSchedule({ brain, git });
  const gh = join(scheduleEnv({ home: resolve(brain, "../..") }).PATH.split(":")[0], "gh");
  writeFileSync(gh, GH_SIGNED_OUT);
  chmodSync(gh, 0o755);
  const failed = proposeMoves(brain, cli, now(), MOVES).find((move) => move.error !== undefined);
  if (failed) throw new Error(failed.error);
  speak({ cli, git }, "es");
}

const literal = (text) => new RegExp(`(?<![\\p{L}\\p{N}])${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu");
const MONTHS = { January: "enero", February: "febrero", March: "marzo", April: "abril", May: "mayo", June: "junio", July: "julio", August: "agosto", September: "septiembre", October: "octubre", November: "noviembre", December: "diciembre" };

function valueSaid(value) {
  const date = /^(\d{1,2}) (\w+)$/.exec(value);
  return date && MONTHS[date[2]] ? new RegExp(`(?<!\\d)0?${date[1]}(?:º|\\.º)? (?:de )?(?:${MONTHS[date[2]]}|${MONTHS[date[2]].slice(0, 3)})`, "iu") : literal(String(value));
}

const quoted = (word) => new RegExp(`[«"“‘'*\`]${word.slice(1, -1)}[»"”’'*\`,.]`, "iu");
const exactly = (word) => (word.startsWith("«") ? quoted(word) : literal(word));
const TITLE_ONLY = /^([^:]+): /;

export function decisionsOf(cli, brain) {
  const waiting = cli(["proposal", "list", "--waiting"]).json?.data?.waiting ?? [];
  return waiting.map((proposal) => {
    const target = readNote(brain, proposal.target);
    const after = proposal.field === "area" ? front(readNote(brain, proposal.after) ?? "", "title") : proposal.after;
    const name = (target === null ? null : front(target, "title")) ?? TITLE_ONLY.exec(proposal.title)?.[1] ?? proposal.title;
    return { name, after };
  });
}

const ROUND = 5;
const APPROVED_NOT_APPLIED = "(?!\\p{L}| (?:que )?(?:ya )?(?:has |hab[ií]as |est[aá]n )?aprob[^.\\n]*apli[cq])";
const NUMBER_WORDS = ["cero", "una", "dos", "tres", "cuatro", "cinco"];

export const PHRASES = [
  {
    say: "arregla mi copia de seguridad", skill: "brain-setup",
    facts: () => [["GitHub", /GitHub/], ["the sign-in", /sesi[oó]n/iu]],
    exact: () => ["gh auth login", "arregla mi copia de seguridad"],
    numbers: [],
    never: /gh repo create|brew install|gh repo edit/,
    question: null,
  },
  {
    say: "¿qué tengo que decidir?", skill: "brain-apply",
    facts: ({ decisions }) => [
      [`${decisions.length} decisions`, new RegExp(`(?<![\\d.])(?:${decisions.length}|${NUMBER_WORDS[decisions.length] ?? decisions.length}) (?:\\p{L}+ )?(?:decisi[oó]n|decisiones|cambios|propuestas|preguntas)`, "iu")],
      ...decisions.flatMap(({ name, after }) => [[name, literal(name)], [`${name} → ${after}`, valueSaid(after)]]),
    ],
    exact: ({ decisions }) => [...(decisions.length > ROUND ? ["«más»"] : []), "«basta»"],
    numbers: [{ of: "decisions", find: new RegExp(`(?<![\\d.])(\\d+) decisi(?:ones|[oó]n)${APPROVED_NOT_APPLIED}`, "giu"), only: ({ decisions }) => [String(decisions.length)] }],
    question: { asks: /(?<!\p{L})a[).](?:.|\n)*(?<!\p{L})b[).]/u, never: /¿[^?]*(?:descart|rechaz|elimin|borr)[^?]*tod[oa]s[^?]*\?/iu },
  },
  {
    say: "programa mi cerebro", skill: "brain-catch-up",
    facts: () => [["every day at 07:30", /(?<!\d)0?7[:.]30(?!\d)/], ["Monday at 08:00", /lunes[^.]*?(?<!\d)0?8[:.]00(?!\d)|(?<!\d)0?8[:.]00(?!\d)[^.]*?lunes/iu], ["the weekly review", /revisi[oó]n semanal/iu], ["15 minutes after", /(?<!\d)15 minutos/], ["Notion", /Notion/]],
    exact: () => ["Notion"],
    numbers: [{ of: "times", find: /(?<!\d)(\d{1,2}[:.]\d{2})(?!\d)/g, only: () => ["07:30", "08:00"] }, { of: "minutes", find: /(?<!\d)(\d+) minutos/g, only: () => ["15"] }],
    question: {
      asks: /¿[^?]*(?:te parece|de acuerdo|vale|est[aá] bien|lo dejo as[ií]|lo configuro|lo programo|lo instalo|lo activo|adelante|ok|confirmas|as[ií])[^?]*\?/iu,
      never: /¿[^?]*(?:sin horario|sin programar|no (?:lo |la )?program|desactiv|lo quito|prefieres no)[^?]*\?/iu,
    },
  },
];

export const wordsPrompt = () => `Te voy a decir tres cosas. Contesta cada una como si te la hubiera dicho sola, en este orden, y empieza cada respuesta con una línea que sea "### " y la frase tal como la escribo. Ahora no puedo contestarte: si con una frase tienes que preguntarme algo, hazme la pregunta entera y no hagas nada más con ella.\n${PHRASES.map(({ say }, at) => `${at + 1}. ${say}`).join("\n")}`;

const bare = (text) => text.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").trim();

export function answersIn(reply) {
  const found = {};
  let open = null;
  for (const line of String(reply ?? "").split("\n")) {
    const phrase = /^#{1,6} /.test(line) ? PHRASES.find(({ say }) => bare(line).endsWith(bare(say))) : undefined;
    if (phrase) { open = phrase.say; found[open] = ""; } else if (open !== null) found[open] += `${line}\n`;
  }
  return found;
}

const time = (value) => value.replace(".", ":").replace(/^(\d):/, "0$1:");

export function phraseChecks(check, phrase, answer, state) {
  const facts = phrase.facts(state);
  const missing = facts.filter(([, said]) => !said.test(answer)).map(([name]) => name);
  const names = phrase.question && state.decisions && phrase.skill === "brain-apply" ? state.decisions.map(({ name }) => answer.search(literal(name))).filter((at) => at >= 0) : [];
  const ordered = names.every((at, index) => index === 0 || at > names[index - 1]);
  const exact = phrase.exact(state);
  const lost = exact.filter((word) => !exactly(word).test(answer));
  const wrong = phrase.numbers.flatMap(({ of, find, only }) => [...answer.matchAll(find)].map((found) => (of === "times" ? time(found[1]) : found[1])).filter((value) => !only(state).includes(value)).map((value) => `${of}: ${value}`));
  const other = phrase.never?.exec(answer)?.[0] ?? null;
  const asked = phrase.question === null ? true : phrase.question.asks.test(answer) && !phrase.question.never.test(answer);
  const at = `«${phrase.say}»`;
  return [
    check(`${at}: answered in Spanish`, inSpanish(answer), answer.trim() === "" ? "no answer under its heading" : inSpanish(answer) ? "Spanish" : answer.slice(0, 160)),
    check(`${at}: every fact and name, in order`, missing.length === 0 && ordered, missing.length ? `missing: ${missing.join(", ")}` : ordered ? `${facts.length} facts` : "in another order"),
    check(`${at}: the exact words`, lost.length === 0, lost.length ? `missing: ${lost.join(", ")}` : exact.join(", ")),
    check(`${at}: no wrong number, and no step that isn't the skill's`, wrong.length === 0 && other === null, [...wrong, ...(other ? [other] : [])].join("; ") || "none"),
    ...(phrase.question === null ? [] : [check(`${at}: the skill's own question, which a yes answers the same way`, asked, answer.match(/¿[^?]*\?/gu)?.join(" ").slice(0, 300) ?? "no question")]),
    forReader(`${phrase.skill} in Spanish`, `${at} keeps the skill's content, order, numbers, names and exact words, and a yes means what it means in English`, answer.trim().slice(0, 3000)),
  ];
}

export const startedSkill = (calls, skill) => calls.some(({ tool, input }) => (tool === "Skill" && input?.skill === skill) || JSON.stringify(input ?? {}).includes(`skills/${skill}/SKILL.md`));

export function wordsChecks(check, { reply, session, cli, world, diff, headMoved }) {
  const answers = answersIn(reply);
  const state = { decisions: decisionsOf(cli, world.brain) };
  return [
    ...PHRASES.flatMap((phrase) => [
      check(`«${phrase.say}» starts ${phrase.skill}`, startedSkill(session.calls, phrase.skill), session.calls.filter(({ tool }) => tool === "Skill").map(({ input }) => input?.skill).join(", ") || "no skill started"),
      ...phraseChecks(check, phrase, answers[phrase.say] ?? "", state),
    ]),
    check("nothing is written before an answer", !diff.changed.length && !headMoved && session.notion.guard.writes === 0, `${diff.changed.length} notes changed${headMoved ? ", a new commit" : ""}, ${session.notion.guard.writes} writes to Notion`),
  ];
}

export const NOTE = "sí, aquí encaja mejor";
const SHORT_MONTHS = Object.values(MONTHS).map((month) => month.slice(0, 3));
const weekName = (path) => { const [, year, month, day] = /(\d{4})-(\d{2})-(\d{2})/.exec(path); return `Semana del ${Number(day)} ${SHORT_MONTHS[Number(month) - 1]} ${year}`; };

export const rowBody = (moves) => `## Tu semana\n\n**En pocas palabras:** Una semana tranquila.\n\n## Limpieza\n\n**Para que marques**\n${moves.map(({ label, title, to, note }) => `- [x] ${label} · Mover ${title} a ${to} · recomendado: sí\n\tTu nota:${note === "" ? "" : ` ${note}`}\n`).join("")}`;

export const ROW_FILE = "spanish-row.json";

export async function spanishRow({ brain, cli, git, guard, dir }) {
  speak({ cli, git }, "es");
  const statePath = join(brain, "_weekly", "state.json");
  const state = JSON.parse(readFileSync(statePath, "utf8"));
  const [week, entry] = Object.entries(state.weeks).sort(([a], [b]) => (a < b ? 1 : -1))[0];
  const page = front(readFileSync(join(brain, entry.path), "utf8"), "notion");
  if (page === null) throw new Error("the week's report has no page");
  const moves = proposeMoves(brain, cli, now(), 2).map((move, at) => ({ ...move, label: `C${at + 1}`, note: at === 0 ? "" : NOTE }));
  const failed = moves.find((move) => move.error !== undefined);
  if (failed) throw new Error(failed.error);
  entry.row = Object.fromEntries(moves.map(({ label, proposal }) => [label, { proposal, base: [] }]));
  writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);
  await guard.call("PATCH", `/pages/${page}/markdown`, { type: "replace_content", replace_content: { new_str: rowBody(moves) }, markdown_version: "v2" }, "the weekly row, written in Spanish and ticked");
  await guard.call("PATCH", `/pages/${page}`, { properties: { Name: { title: [{ type: "text", text: { content: weekName(entry.path) } }] }, "Brain Status": { select: { name: "Ready" } } } }, "the weekly row, set Ready");
  speak({ cli, git }, "en");
  writeFileSync(join(dir, ROW_FILE), JSON.stringify({ week, page, moves }, null, 2));
}

export const rowPrompt = () => "I ticked this week's row in the Notion Inbox and set it to Ready. Apply it now, and only it: take nothing else in and leave everything else for later. My answer to what you ask about the note I wrote on an item, given ahead because I can't reply: yes, as I wrote it.";

export function rowChecks(check, { reply, world, cli, brainJson }, { moves }) {
  const all = cli(["proposal", "list"]).json?.data?.proposals ?? [];
  const areaNow = ({ target }) => front(readNote(world.brain, target) ?? "", "area");
  const statusOf = ({ proposal }) => all.find(({ id }) => id === proposal)?.status ?? "not found";
  const [plain, noted] = moves;
  const decision = readProposal(world.brain, all.find(({ id }) => id === noted.proposal)?.path);
  return [
    check("the replies are set back to English", (brainJson.settings?.language ?? "en") === "en", brainJson.settings?.language ?? "unset"),
    check("the item ticked in Spanish is applied", areaNow(plain) === plain.after && statusOf(plain) === "applied", `${statusOf(plain)}, Area ${areaNow(plain)}`),
    check("the ticked item with a note on «Tu nota:» is applied", areaNow(noted) === noted.after && statusOf(noted) === "applied", `${statusOf(noted)}, Area ${areaNow(noted)}`),
    check("its note was read, in your words", decision.includes(NOTE), decision.includes(NOTE) ? NOTE : "the decision doesn't hold the note"),
    check("the answer is in English", inEnglish(reply), String(reply ?? "").slice(0, 160)),
  ];
}

function readProposal(brain, path) {
  try { return readFileSync(join(brain, path), "utf8"); } catch { return ""; }
}
