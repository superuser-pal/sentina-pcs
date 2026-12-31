#!/usr/bin/env node

import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { Refused as RefusedByGuard } from "../eval/guard/guard.mjs";
import { serveGuard } from "../eval/guard/serve.mjs";
import { platformOf } from "../src/lib/schedule.ts";
import { systemStore } from "../src/lib/secure-store.ts";
import { savedSpace } from "../src/lib/space-compare.ts";
import { connect, pageIn, readCopy, requireOnlyTheCopy, requireTheCopy } from "./brain-copy/connection.mjs";
import { copiedFiles, mendHashes, readBrain, requireApart, requireNewPlace, requireNoPrograms, rootsOf, startHistory } from "./brain-copy/folder.mjs";
import { fieldPairs, idsIn, pairSpaces, usersIn, waysBack } from "./brain-copy/pairs.mjs";
import { CLAUDE_HOSTS, serveDoor } from "./brain-copy/door.mjs";
import { backupsOf, identitiesOf, inSandbox, placesOf, profileOf, programOf, requireMacOS, requireOwnPlaces, leavesBy, requireSandbox, terminalOf } from "./brain-copy/sandbox.mjs";
import { isWithin, plain, Refused, shown } from "./brain-copy/text.mjs";

const USAGE = `Usage:
  node --experimental-strip-types scripts/brain-copy.mjs make --brain <folder> --space <file of brain notion save> --copy-page <link> --to <new folder> [--retired <file>]
  node --experimental-strip-types scripts/brain-copy.mjs run --copy <folder> -- <command> [<argument>...]
Both work on macOS only, and take NOTION_TOKEN, the token of a connection that has only the copy. spec/brain-copy.md says how to give it.`;
const MCP_SERVER = fileURLToPath(new URL("../eval/e2e/lib/notion-mcp.mjs", import.meta.url));
const PASSED_ON = /^(?:PATH|LANG|LC_[A-Z]+|TERM|COLORTERM|TZ|USER|LOGNAME|SHELL|NO_COLOR)$/;
const NOT_WITH_CLAUDE = /^--(?:mcp-config|chrome|settings|setting-sources|plugin-dir|plugin-url|cloud|desktop|remote|remote-control|teleport|ide)(?:=|$)/;
const NO_CONNECTORS = JSON.stringify({ disableClaudeAiConnectors: true });
const GIT_SETTINGS = "[user]\n\tname = Copy of a brain\n\temail = copy@brain.example\n[credential]\n\thelper =\n[gc]\n\tauto = 0\n[maintenance]\n\tauto = false\n";

export const CANT_PROVE = [
  "that the copy's own page has no automation, button or connected app that writes in the original: Notion doesn't show them to the program. Look at each one by hand",
  "that a person, or an agent started without \"run\", stays out of the original: only what \"run\" starts is in the sandbox and behind the guard",
  "that Claude Code leaves out what runs on its maker's side: its connectors are turned off by its documented settings, and no signed-in session has tried it",
  "that the connection isn't given the original later: \"run\" asks Notion again each time",
  "a link in a zip, a PDF, an image or a coded text, or a field that neither connection can see",
];

function retiredIn(file) {
  if (file === undefined) return new Map();
  const lines = readFileSync(file, "utf8").split(/\r?\n/).map((line) => line.split("#")[0].trim()).filter(Boolean);
  const wrong = lines.filter((line) => !/^[0-9a-f]{32}$/.test(plain(line)));
  if (wrong.length > 0) throw new Refused(`${file} has a line that isn't an id`, wrong);
  return new Map(lines.map((line) => [plain(line), createHash("sha256").update(`retired ${plain(line)}`).digest("hex").slice(0, 32)]));
}

function savedOriginal(path) {
  const file = savedSpace(JSON.parse(readFileSync(path, "utf8")));
  if (file.scope !== "space") throw new Refused("the saved file holds one page, not the whole space: run brain notion save without --page");
  if (!file.complete) throw new Refused("the saved file isn't complete, so an id of the original could be missing from it", file.unread.map(({ what, title, why }) => `${what} "${title}": ${why}`));
  return file;
}

const partsOf = ({ pages, databases, sources }) => [
  ...databases.map(({ id, title }) => ({ id, title, kind: "database" })), ...sources.map(({ id, title }) => ({ id, title, kind: "data_source" })),
  ...pages.map(({ id, title, kind }) => ({ id, title, kind })),
];

function unpairedLines(unpaired, original) {
  const known = new Map(partsOf(original).map((part) => [part.id, part]));
  const blocks = idsIn(original);
  return [...unpaired].map(([id, files]) => {
    const part = known.get(id);
    const what = part !== undefined ? `${part.kind} "${part.title}", which the copy doesn't have, or has more than once` : blocks.has(id) ? "a block on a page that differs in the copy" : "not in the saved file: a page in the trash or outside the space, a view, or no Notion id at all";
    return `${id} (${what}), in ${[...files].slice(0, 5).join(", ")}${files.size > 5 ? ` and ${files.size - 5} more` : ""}`;
  });
}

export async function makeCopy({ brain, space, copyPage, to, retired, token, notion, home = homedir(), env = process.env, store = systemStore(platformOf(env), env), platform = process.platform }) {
  requireMacOS(platform);
  const roots = rootsOf(brain);
  const root = roots.at(-1);
  if (!existsSync(join(root, "brain.json"))) throw new Refused(`${root} is not a brain: it has no brain.json`);
  const work = requireNewPlace(to, root, home);
  const original = savedOriginal(space);
  const originalIds = idsIn(original);
  const copyRoot = pageIn(copyPage);
  if (originalIds.has(copyRoot)) throw new Refused("that page is in the original's saved file: it is the original, or the copy is inside it. If it is the copy, move it out, and save the original again");
  const { files, left } = readBrain(root);
  const backups = backupsOf(root);
  if (backups.folders.some((folder) => isWithin(folder, work) || isWithin(work, folder))) throw new Refused("the copy can't be inside the original's backup, nor around it");

  const connection = connect({ token, copyRoot, notion });
  const top = await requireTheCopy(connection, copyRoot);
  const copy = await readCopy(connection, copyRoot);
  const copyIds = idsIn(copy);
  if ([...copyIds].some((id) => originalIds.has(id))) throw new Refused("the copy and the original share a page, a database or a block: that is not a copy");
  await requireOnlyTheCopy(connection, { top, originals: partsOf(original), known: copyIds });

  const copyOf = pairSpaces(original, copy, copyRoot);
  const { found, links } = waysBack(original, copy, copyOf);
  if (found.length > 0) throw new Refused("the copy in Notion still leads to the original. Repair each one by hand in Notion, then start again", found);
  const made = copiedFiles({ files, work, roots, backups, home, copyOf, retired: retiredIn(retired), keep: new Set([...copyIds, ...usersIn(original)]), fieldOf: fieldPairs(original, copy, copyOf), originalIds });
  if (made.unpaired.size > 0) throw new Refused("the brain has ids with no pair in the copy. Repair the copy in Notion, or put those it can do without in a file for --retired, one on each line: each becomes an id that opens nothing", [...unpairedLines(made.unpaired, original), ...made.lost]);

  const record = { version: 2, copy: copyRoot, roots, backups, originals: { ids: [...originalIds], parts: partsOf(original).filter(({ kind, id }) => kind === "database" || kind === "data_source" || original.roots.some((each) => each.id === id)) } };
  mkdirSync(work, { mode: 0o700 });
  try {
    for (const folder of Object.values(placesOf(work))) mkdirSync(folder);
    for (const { path, mode, bytes } of made.written) {
      const file = join(work, "brain", path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, bytes, { flag: "wx" });
      chmodSync(file, mode | 0o600);
    }
    await mendHashes(root, join(work, "brain"));
    writeFileSync(join(work, "gitconfig"), GIT_SETTINGS);
    startHistory(join(work, "brain"), join(work, "gitconfig"));
    writeFileSync(join(work, "record.json"), `${JSON.stringify({ ...record, places: identitiesOf(work) })}\n`, { mode: 0o600 });
    await requireApart({ work, record, home, env, store });
  } catch (error) {
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    throw error;
  }
  return { work, brain: join(work, "brain"), files: made.written.length, left, links, ...made.counts };
}

export function environmentOf({ env, work, base, door }) {
  const { brain, home, tmp, schedule, claude: settings } = placesOf(work);
  const kept = Object.entries(env).filter(([name]) => PASSED_ON.test(name));
  const claude = door === undefined ? {} : { CLAUDE_CONFIG_DIR: settings, CLAUDE_CODE_TMPDIR: tmp, ENABLE_CLAUDEAI_MCP_SERVERS: "false", HTTPS_PROXY: door, NO_PROXY: "127.0.0.1,localhost", ...(env.CLAUDE_CODE_OAUTH_TOKEN ? { CLAUDE_CODE_OAUTH_TOKEN: env.CLAUDE_CODE_OAUTH_TOKEN } : {}) };
  return {
    ...Object.fromEntries(kept), ...claude, HOME: home, TMPDIR: tmp, PWD: brain, BRAIN_DIR: brain,
    GIT_CONFIG_GLOBAL: join(work, "gitconfig"), GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0",
    UB_TEST_NOTION_API: base, UB_SCHEDULE_PLATFORM: "other", UB_LAUNCH_AGENTS_DIR: schedule, UB_WINDOWS_TASKS_DIR: schedule,
  };
}

function agentOf(command, program) {
  const names = [command, program, realpathSync.native(program)].flatMap((path) => path.toLowerCase().split(/[\\/]/));
  return ["codex", "claude"].find((agent) => names.some((name) => name.replace(/\.(?:exe|cmd|js)$/, "") === agent)) ?? null;
}

export async function runInCopy({ copy: folder, command, token, notion, home = homedir(), env = process.env, store = systemStore(platformOf(env), env), stdio = "inherit", look = requireApart, terminal, platform = process.platform, sandbox }) {
  requireMacOS(platform);
  const work = rootsOf(folder).at(-1);
  if (!existsSync(join(work, "record.json"))) throw new Refused(`${work} isn't a copy this tool made`);
  const record = JSON.parse(readFileSync(join(work, "record.json"), "utf8"));
  requireOwnPlaces(work, record.places);
  const program = programOf(command[0], env.PATH ?? "");
  if (program === null) throw new Refused(`there is no program ${command[0]}`);
  if (leavesBy(work, program)) throw new Refused(`${program} goes through a link from the copy to another place`);
  const agent = agentOf(command[0], program);
  if (agent === "codex") throw new Refused("Codex brings the Notion connections of its own settings, and this tool can't replace them. Use claude");
  const mixed = agent === "claude" ? command.slice(1).find((each) => NOT_WITH_CLAUDE.test(each)) : undefined;
  if (mixed !== undefined) throw new Refused(`leave ${mixed} out: it can bring another connection to Notion than the copy's`);
  if (!existsSync(record.roots.at(-1))) throw new Refused(`the original isn't at ${record.roots.at(-1)} any more, so it can't be kept away from the command. Make the copy again`);
  const denied = [...new Set([...record.roots, ...record.backups.folders].flatMap((each) => existsSync(each) ? [each, realpathSync.native(each)] : [each]))];
  const boundary = { work, denied, program, home, terminal: terminal === undefined ? terminalOf() : terminal };
  requireSandbox({ profile: profileOf({ ...boundary, ports: [] }), work, denied, env: environmentOf({ env, work, base: "" }), ...sandbox });

  const gitProgram = programOf("git", env.PATH ?? "");
  if (gitProgram === null) throw new Refused("there is no program git, so the copy's Git can't be checked");
  const git = (args) => {
    const [file, wrapped] = inSandbox(profileOf({ ...boundary, program: gitProgram, ports: [], terminal: null, writes: false }), [gitProgram, ...args]);
    return execFileSync(file, wrapped, { cwd: placesOf(work).brain, env: environmentOf({ env, work, base: "" }), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60_000 }).trim();
  };
  await look({ work, record, home, env, store, git });
  requireNoPrograms(placesOf(work).brain, git, "before the command");
  const connection = connect({ token, copyRoot: record.copy, notion });
  const top = await requireTheCopy(connection, record.copy);
  await requireOnlyTheCopy(connection, { top, originals: record.originals.parts });

  const log = (line) => appendFileSync(join(work, "calls.log"), `${new Date().toISOString()} ${shown(line)}\n`);
  const server = await serveGuard({ guard: connect({ token, copyRoot: record.copy, notion, log }).guard, log });
  const door = agent === "claude" ? await serveDoor({ hosts: CLAUDE_HOSTS, log }) : null;
  try {
    const servers = join(work, "notion-mcp.json");
    writeFileSync(servers, `${JSON.stringify({ mcpServers: { notion: { command: process.execPath, args: [MCP_SERVER], env: { UB_E2E_ROOT: record.copy, UB_TEST_NOTION_API: server.base } } } }, null, 2)}\n`);
    const args = agent === "claude" ? ["--mcp-config", servers, "--strict-mcp-config", "--settings", NO_CONNECTORS, "--no-chrome", ...command.slice(1)] : command.slice(1);
    const [file, wrapped] = inSandbox(profileOf({ ...boundary, ports: [new URL(server.base).port, ...(door ? [door.port] : [])] }), [program, ...args]);
    const ended = await new Promise((done, failed) => {
      const child = spawn(file, wrapped, { cwd: join(work, "brain"), env: environmentOf({ env, work, base: server.base, door: door?.url }), stdio });
      const said = { stdout: "", stderr: "" };
      for (const name of ["stdout", "stderr"]) child[name]?.setEncoding("utf8").on("data", (text) => { said[name] += text; });
      child.on("error", failed);
      child.on("close", (status) => done({ status: status ?? 1, ...said }));
    });
    requireNoPrograms(placesOf(work).brain, git, "after the command");
    return ended;
  } finally {
    await server.close();
    await door?.close();
  }
}

const NEVER_OPEN = "Never open the copy, start an agent in it or run Git in it outside \"run\", not even to look: a file left there could start a program that nothing holds. Delete it when the rehearsals end.";

const madeText = ({ work, brain, files, left, links, ids, retired }) => `Made: ${brain}
${files} files, ${ids} ids changed to the copy's, ${retired} retired. A new Git history with one commit, no remote.
Left out: ${left.join(", ") || "nothing"}.
Taken out of its settings: the token's name, the schedule, the switches, the status line, and the agent's settings but its deny rules. Linked folders and the drop folder now point inside ${work}.
${links === 0 ? "" : `On the copy's own pages in Notion, ${links} links and mentions still open the original. The program can't follow them; a person who clicks one is in the original.\n`}What this can't prove:
${CANT_PROVE.map((line) => `  - ${line}`).join("\n")}
Work in it only through: node --experimental-strip-types scripts/brain-copy.mjs run --copy ${work} -- <command>
${NEVER_OPEN}
`;

async function main(argv) {
  const [verb, ...rest] = argv;
  const token = process.env.NOTION_TOKEN;
  delete process.env.NOTION_TOKEN;
  if (process.env.UB_TEST_NOTION_API) throw new Refused("UB_TEST_NOTION_API is set, so this shell doesn't talk to Notion itself. Unset it, then start again");
  if (verb === "make") {
    const { values } = parseArgs({ args: rest, options: Object.fromEntries(["brain", "space", "copy-page", "to", "retired"].map((name) => [name, { type: "string" }])) });
    if ([values.brain, values.space, values["copy-page"], values.to].includes(undefined)) throw new Error(USAGE);
    process.stdout.write(madeText(await makeCopy({ ...values, copyPage: values["copy-page"], token })));
    return 0;
  }
  const at = rest.indexOf("--");
  const { values } = parseArgs({ args: at === -1 ? rest : rest.slice(0, at), options: { copy: { type: "string" } } });
  if (verb !== "run" || values.copy === undefined || at === -1 || rest.length === at + 1) throw new Error(USAGE);
  return (await runInCopy({ copy: resolve(values.copy), command: rest.slice(at + 1), token })).status;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${shown(error.message)}\n`);
    process.exitCode = error instanceof Refused || error instanceof RefusedByGuard ? 3 : 2;
  }
}
