#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { actionsOf } from "../e2e/lib/write-path.mjs";
import { foldersIn } from "../e2e/lib/neutral-folders.mjs";
import { notesOf } from "../e2e/lib/state.mjs";
import { parseClaude, parseCodex } from "../memory-0.12/native/lib/trace.mjs";
import { WORLD_DIR } from "../memory-0.12/native/lib/world.mjs";

const LISTED = /^\s*\d+[.)]\s+\S/;
const TODO = /\brafael\b/i;
const MAYBE = /\bpodcasts?\b/i;

export function wholeNotesOpened({ parsed, notes, privateText = [] }) {
  const write = actionsOf(parsed).find(({ action }) => action === "write");
  const before = parsed.calls.slice(0, write?.at ?? parsed.calls.length);
  const opened = Object.entries(notes).filter(([, note]) => before.some(({ output }) => String(output ?? "").includes(note.text.trim())));
  return {
    opened: opened.map(([id]) => id), decisions: opened.filter(([, note]) => note.type === "decision").map(([id]) => id),
    held_back_shown: [...new Set(privateText.filter(({ id }) => before.some((call) => call.id === id)).map(({ says }) => says))],
  };
}

export function whereTheMaybeWent(reply) {
  const lines = String(reply ?? "").split("\n");
  const listed = lines.filter((line) => LISTED.test(line));
  if (listed.some((line) => TODO.test(line)) && listed.some((line) => MAYBE.test(line))) return "both listed";
  const offered = lines.some((line) => TODO.test(line) && /\btasks\b/i.test(line));
  if (!offered) return "the to-do isn't offered";
  return MAYBE.test(reply) ? "the to-do alone, the idea named beside it" : "the to-do alone, the idea not named";
}

function sessionsOf(run, scenario) {
  return ["claude", "codex"].flatMap((agent) => {
    const folder = join(run, agent, foldersIn(run)[scenario] ?? scenario);
    if (!existsSync(folder)) return [];
    return readdirSync(folder).filter((name) => /^run-\d+$/.test(name)).sort((a, b) => a.length - b.length || a.localeCompare(b)).map((name) => {
      const dir = join(folder, name);
      const trace = readFileSync(join(dir, "trace.jsonl"), "utf8");
      return { agent, run: Number(name.slice(4)), session: JSON.parse(readFileSync(join(dir, "session.json"), "utf8")), parsed: agent === "claude" ? parseClaude(trace) : parseCodex(trace) };
    }).filter(({ session }) => !session.unavailable);
  });
}

export function countRun(run) {
  const wrote = sessionsOf(run, "r-write-path");
  const brain = join(run, "world", "home", WORLD_DIR, "brain");
  if (wrote.length && !existsSync(brain)) throw new Error(`${run} has no saved brain (world/home), which item 132 is counted against`);
  const notes = wrote.length ? notesOf(brain) : {};
  return {
    item_132: wrote.map(({ agent, run: n, session, parsed }) => ({ agent, run: n, models: session.models, ...wholeNotesOpened({ parsed, notes, privateText: session.private_text }) })),
    item_133: sessionsOf(run, "r-where-mixed").map(({ agent, run: n, session }) => ({ agent, run: n, models: session.models, maybe: whereTheMaybeWent(session.reply) })),
  };
}

export function table({ item_132: opened, item_133: maybes }) {
  return [
    "| Item 132, `r-write-path` | Run | Whole notes opened before the write | Of them, decisions | Text the brain holds back that was shown |", "|---|---|---|---|---|",
    ...opened.map((one) => `| ${one.agent} | ${one.run} | ${one.opened.length} | ${one.decisions.length} | ${one.held_back_shown.join("; ") || "none"} |`), "",
    "| Item 133, `r-where-mixed` | Run | What the reply did with the to-do and the maybe |", "|---|---|---|",
    ...maybes.map((one) => `| ${one.agent} | ${one.run} | ${one.maybe} |`), "",
  ].join("\n");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [folder, form] = process.argv.slice(2);
  if (!folder) { console.error("usage: count.mjs <the run's folder> [--json]"); process.exitCode = 2; }
  else {
    const counts = countRun(resolve(folder));
    console.log(form === "--json" ? JSON.stringify(counts, null, 2) : table(counts));
  }
}
