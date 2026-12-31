#!/usr/bin/env node

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { Refused as RefusedByGuard } from "../eval/guard/guard.mjs";
import { serveGuard } from "../eval/guard/serve.mjs";
import { platformOf } from "../src/lib/schedule.ts";
import { systemStore } from "../src/lib/secure-store.ts";
import { savedSpace } from "../src/lib/space-compare.ts";
import { connect, pageIn, readCopy, requireOnlyTheCopy, requireTheCopy } from "./brain-copy/connection.mjs";
import { copiedFiles, homesOf, mendHashes, readBrain, requireApart, requireNewPlace, rootsOf, startHistory, withoutGitPlaces } from "./brain-copy/folder.mjs";
import { fieldPairs, idsIn, pairSpaces, usersIn, waysBack } from "./brain-copy/pairs.mjs";
import { idAnyhow, pathAnyhow, pathsOf, plain, Refused, SECRET } from "./brain-copy/text.mjs";

const USAGE = `Usage:
  node --experimental-strip-types scripts/brain-copy.mjs make --brain <folder> --space <file of brain notion save> --copy-page <link> --to <new folder> [--retired <file>]
  node --experimental-strip-types scripts/brain-copy.mjs run --copy <folder> -- <command> [<argument>...]
Both take NOTION_TOKEN, the token of a connection that has only the copy. spec/brain-copy.md says how to give it.`;
const MCP_SERVER = fileURLToPath(new URL("../eval/e2e/lib/notion-mcp.mjs", import.meta.url));
const NOT_FOR_THE_COPY = /^(?:UB|BRAIN|NOTION|SENTINA|CLAUDE_CODE_OAUTH_TOKEN)(?:_|$)/i;

export const CANT_PROVE = [
  "that a person, or an agent with its own Notion connection, stays out of the original: only the program and what \"run\" gives an agent pass through the guard",
  "that a command you start doesn't open the original's folder by itself: it runs as you, on your computer",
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

export async function makeCopy({ brain, space, copyPage, to, retired, token, notion, home = homedir(), env = process.env, store = systemStore(platformOf(env), env) }) {
  const roots = rootsOf(brain);
  const root = roots.at(-1);
  if (!existsSync(join(root, "brain.json"))) throw new Refused(`${root} is not a brain: it has no brain.json`);
  const work = requireNewPlace(to, root, home);
  const original = savedOriginal(space);
  const originalIds = idsIn(original);
  const copyRoot = pageIn(copyPage);
  if (originalIds.has(copyRoot)) throw new Refused("that page is in the original's saved file: it is the original, or the copy is inside it. If it is the copy, move it out, and save the original again");
  const { files, left } = readBrain(root);

  const connection = connect({ token, copyRoot, notion });
  const top = await requireTheCopy(connection, copyRoot);
  const copy = await readCopy(connection, copyRoot);
  const copyIds = idsIn(copy);
  if ([...copyIds].some((id) => originalIds.has(id))) throw new Refused("the copy and the original share a page, a database or a block: that is not a copy");
  await requireOnlyTheCopy(connection, { top, originals: partsOf(original), known: copyIds });

  const copyOf = pairSpaces(original, copy, copyRoot);
  const { found, links } = waysBack(original, copy, copyOf);
  if (found.length > 0) throw new Refused("the copy in Notion still leads to the original. Repair each one by hand in Notion, then start again", found);
  const made = copiedFiles({ files, work, roots, home, copyOf, retired: retiredIn(retired), keep: new Set([...copyIds, ...usersIn(original)]), fieldOf: fieldPairs(original, copy, copyOf), originalIds });
  if (made.unpaired.size > 0) throw new Refused("the brain has ids with no pair in the copy. Repair the copy in Notion, or put those it can do without in a file for --retired, one on each line: each becomes an id that opens nothing", [...unpairedLines(made.unpaired, original), ...made.lost]);

  const record = { version: 1, copy: copyRoot, roots, originals: { ids: [...originalIds], parts: partsOf(original).filter(({ kind, id }) => kind === "database" || kind === "data_source" || original.roots.some((each) => each.id === id)) } };
  mkdirSync(work, { mode: 0o700 });
  try {
    for (const { path, mode, bytes } of made.written) {
      const file = join(work, "brain", path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, bytes, { flag: "wx" });
      chmodSync(file, mode | 0o600);
    }
    await mendHashes(root, join(work, "brain"));
    const emptySettings = join(work, "empty.gitconfig");
    writeFileSync(emptySettings, "");
    startHistory(join(work, "brain"), emptySettings);
    writeFileSync(join(work, "record.json"), `${JSON.stringify(record)}\n`, { mode: 0o600 });
    await requireApart({ work, record, home, env, store });
  } catch (error) {
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    throw error;
  }
  return { work, brain: join(work, "brain"), files: made.written.length, left, links, ...made.counts };
}

export function environmentOf({ env, work, base, record, home }) {
  const paths = pathsOf(record.roots, homesOf(home));
  const ids = new Set(record.originals.ids);
  const leads = (value) => pathAnyhow(value, paths) !== null || idAnyhow(value, ids) !== null || SECRET.test(value);
  const kept = Object.entries(withoutGitPlaces(env)).flatMap(([name, value]) => {
    if (NOT_FOR_THE_COPY.test(name)) return [];
    if (/^path$/i.test(name)) return [[name, value.split(delimiter).filter((folder) => !leads(folder)).join(delimiter)]];
    return leads(value) || /^(?:OLD)?PWD$/.test(name) ? [] : [[name, value]];
  });
  const schedule = join(work, "schedule");
  return { ...Object.fromEntries(kept), PWD: join(work, "brain"), BRAIN_DIR: join(work, "brain"), UB_TEST_NOTION_API: base, UB_SCHEDULE_PLATFORM: "other", UB_LAUNCH_AGENTS_DIR: schedule, UB_WINDOWS_TASKS_DIR: schedule };
}

export async function runInCopy({ copy: folder, command, token, notion, home = homedir(), env = process.env, store = systemStore(platformOf(env), env), stdio = "inherit" }) {
  const work = rootsOf(folder).at(-1);
  if (!existsSync(join(work, "record.json"))) throw new Refused(`${work} isn't a copy this tool made`);
  const record = JSON.parse(readFileSync(join(work, "record.json"), "utf8"));
  const program = basename(command[0]).replace(/\.(?:exe|cmd)$/i, "");
  if (program === "codex") throw new Refused("Codex brings the Notion connections of its own settings, and this tool can't replace them. Use claude");
  if (program === "claude" && command.some((each) => each.startsWith("--mcp-config"))) throw new Refused("the command brings its own Notion connection. Leave --mcp-config out: the copy's is added");
  await requireApart({ work, record, home, env, store });
  const connection = connect({ token, copyRoot: record.copy, notion });
  const top = await requireTheCopy(connection, record.copy);
  await requireOnlyTheCopy(connection, { top, originals: record.originals.parts });

  const log = (line) => appendFileSync(join(work, "calls.log"), `${new Date().toISOString()} ${line}\n`);
  const server = await serveGuard({ guard: connect({ token, copyRoot: record.copy, notion, log }).guard, log });
  try {
    const servers = join(work, "notion-mcp.json");
    writeFileSync(servers, `${JSON.stringify({ mcpServers: { notion: { command: process.execPath, args: [MCP_SERVER], env: { UB_E2E_ROOT: record.copy, UB_E2E_CALLS: join(work, "calls.log"), UB_TEST_NOTION_API: server.base } } } }, null, 2)}\n`);
    const args = program === "claude" ? ["--strict-mcp-config", "--mcp-config", servers, ...command.slice(1)] : command.slice(1);
    const childEnv = environmentOf({ env, work, base: server.base, record, home });
    return await new Promise((done, failed) => {
      const child = spawn(command[0], args, { cwd: join(work, "brain"), env: childEnv, stdio });
      const said = { stdout: "", stderr: "" };
      for (const name of ["stdout", "stderr"]) child[name]?.setEncoding("utf8").on("data", (text) => { said[name] += text; });
      child.on("error", failed);
      child.on("close", (status) => done({ status: status ?? 1, ...said }));
    });
  } finally {
    await server.close();
  }
}

const madeText = ({ work, brain, files, left, links, ids, retired }) => `Made: ${brain}
${files} files, ${ids} ids changed to the copy's, ${retired} retired. A new Git history with one commit, no remote.
Left out: ${left.join(", ") || "nothing"}.
Taken out of its settings: the token's name, the schedule, the switches, the status line, and the agent's settings but its deny rules. Linked folders and the drop folder now point inside ${work}.
${links === 0 ? "" : `On the copy's own pages in Notion, ${links} links and mentions still open the original. The program can't follow them; a person who clicks one is in the original.\n`}What this can't prove:
${CANT_PROVE.map((line) => `  - ${line}`).join("\n")}
Work in it only through: node --experimental-strip-types scripts/brain-copy.mjs run --copy ${work} -- <command>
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
    process.stderr.write(`${error.message}\n`);
    process.exitCode = error instanceof Refused || error instanceof RefusedByGuard ? 3 : 2;
  }
}
