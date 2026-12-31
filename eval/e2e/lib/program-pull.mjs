import { readFileSync, realpathSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const NAME = /^[a-z0-9][a-z0-9-]*$/;
const RUNS = {
  "sync pull": { flags: ["--json", "--catch-up", "--ready"], values: ["--output"], needs: ["--output"], says: "--output <file> [--catch-up | --ready]" },
  "sync publish": { flags: ["--json", "--tasks"], values: ["--render"], needs: ["--render", "--tasks"], says: "(--render <file> [--tasks] | --tasks)" },
  "database look": { flags: ["--json"], values: ["--field"], repeats: ["--field"], first: /^[^-$`][^$`]*$/, needs: ["--field"], says: "<link> --field <name>…" },
  "database read": { flags: ["--json"], values: ["--contains"], first: NAME, says: "<name> [--contains <text>]" },
  "database connect": { flags: ["--json"], values: ["--input", "--mode", "--field"], repeats: ["--field"], first: NAME, needs: ["--field", "--input"], says: "<name> --mode reference (--field <name>… | --input <file>)" },
};
export const PROGRAM_COMMANDS = Object.keys(RUNS).map((run) => `brain ${run} *`);
export const PULL_ALONE = `Nothing ran. In this session these commands run only as the whole command, with nothing before it, after it or piped: ${Object.entries(RUNS).map(([run, { says }]) => `brain ${run} ${says} [--brain .] [--json]`).join("; ")}. Run it alone from the brain's folder, then go on. To search for these words, use the Grep tool.`;

const WORD = /"[^"$`\\\n]*"|'[^'\n]*'|[\w./:@%+=,-]+/.source;
const ALONE = new RegExp(`^brain (${Object.keys(RUNS).join("|")})(?: (?:${WORD}))+$`);
const realOf = (path) => { try { return realpathSync(path); } catch { return path; } };
const names = (command) => /sync\s+pu(ll|blish)|database\s+(look|read|connect)/i.test(command.replace(/\\\r?\n/g, "").replace(/["'\\]/g, ""));

export function alone(command, cwd, brain) {
  const run = RUNS[ALONE.exec(command)?.[1]];
  if (run === undefined) return false;
  const words = command.match(new RegExp(WORD, "g")).slice(3).map((word) => word.replace(/^(["'])(.*)\1$/, "$2"));
  const roots = [brain, realOf(brain)].map((path) => resolve(path));
  const isBrain = (path) => (path === "." ? typeof cwd === "string" && roots.includes(resolve(cwd)) : isAbsolute(path ?? "") && roots.includes(resolve(path)));
  if (run.first && !run.first.test(words.shift() ?? "")) return false;
  const given = new Set();
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (run.flags.includes(word)) { given.add(word); continue; }
    if (word === "--brain") { if (!isBrain(words[++i])) return false; continue; }
    if (!run.values.includes(word) || (given.has(word) && !run.repeats?.includes(word))) return false;
    const value = words[++i];
    if (value === undefined || value.startsWith("-") || /[$`]/.test(value)) return false;
    given.add(word);
  }
  return run.needs === undefined || run.needs.some((word) => given.has(word));
}

export function allowProgramPull(settings, brain) {
  const command = [process.execPath, resolve(fileURLToPath(import.meta.url)), brain].map((part) => `"${part.replaceAll("\\", "/")}"`).join(" ");
  return {
    ...settings,
    sandbox: { ...settings.sandbox, excludedCommands: PROGRAM_COMMANDS },
    hooks: { ...settings.hooks, PreToolUse: [...(settings.hooks?.PreToolUse ?? []), { matcher: "Bash", hooks: [{ type: "command", command }] }] },
  };
}

export function answerTo({ hook_event_name: event, tool_input: input, cwd }, brain) {
  if (event !== "PreToolUse") return null;
  return names(String(input?.command ?? "")) && !alone(input.command, cwd, brain) ? { permissionDecision: "deny", permissionDecisionReason: PULL_ALONE } : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const asked = JSON.parse(readFileSync(0, "utf8"));
  const answer = answerTo(asked, process.argv[2]);
  if (answer) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: asked.hook_event_name, ...answer } }));
}
