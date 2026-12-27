import { execFile, spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { buildExtension } from "../../scripts/build-extension.mjs";
import { makePackages, NEW, OLD } from "./packages.mjs";
import { startRegistry } from "./registry.mjs";

const USAGE = "Usage: node eval/rename-0.25/move.mjs [--npm <npm-cli.js>] [--out <file.md>] [--keep]";
const checkout = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const windows = process.platform === "win32";
const FIRST = { old: `${OLD}@0.24.0`, patch: `${OLD}@0.24.1`, last: `${OLD}@0.25.0`, next: `${NEW}@0.25.0`, fixed: `${NEW}@0.25.1` };
const NOTICE = "This package has a new name: npm uninstall -g ultimate-brain, then npm install -g renamed-brain-trial";

const { values: options } = parseArgs({ options: { npm: { type: "string" }, out: { type: "string" }, keep: { type: "boolean" }, help: { type: "boolean" } } });
if (options.help) { process.stdout.write(`${USAGE}\n`); process.exit(0); }

function npmProgram() {
  if (options.npm !== undefined) return resolve(options.npm);
  if (windows) return join(dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
  const linked = process.env.PATH.split(delimiter).map((folder) => join(folder, "npm")).find((file) => existsSync(file));
  return realpathSync(linked);
}

const temp = realpathSync(mkdtempSync(join(tmpdir(), "brain-move-")));
const npmCli = npmProgram();
const holdsBrain = (folder) => { try { return readdirSync(folder).some((name) => /^(?:ultimate-)?brain(?:\.\w+)?$/i.test(name)); } catch { return false; } };

function call(file, args, { cwd = temp, env, shell = false } = {}) {
  return new Promise((done) => {
    execFile(file, args, { cwd, env, shell, encoding: "utf8", maxBuffer: 1 << 26, windowsHide: true }, (error, stdout, stderr) => done({ code: error === null ? 0 : typeof error.code === "number" ? error.code : 127, stdout: String(stdout), stderr: String(stderr) }));
  });
}

function makeTools() {
  const tools = join(temp, "tools");
  mkdirSync(tools);
  if (!windows) symlinkSync(process.execPath, join(tools, "node"));
  writeFileSync(join(tools, windows ? "codex.cmd" : "codex"), windows ? "@exit /b 0\r\n" : "#!/bin/sh\nexit 0\n");
  if (!windows) chmodSync(join(tools, "codex"), 0o755);
  return tools;
}

const tools = makeTools();
const cleanPath = process.env.PATH.split(delimiter).filter((folder) => folder !== "" && !holdsBrain(folder));
if (windows && !cleanPath.includes(dirname(process.execPath))) cleanPath.push(dirname(process.execPath));

function computer(name, registry) {
  const root = join(temp, name);
  const home = join(root, "home");
  const prefix = join(root, "prefix");
  for (const folder of [home, prefix, join(home, "AppData", "Local")]) mkdirSync(folder, { recursive: true });
  writeFileSync(join(home, ".gitconfig"), "[user]\n\tname = Move Tester\n\temail = move-tester@move.example\n[commit]\n\tgpgsign = false\n[init]\n\tdefaultBranch = main\n");
  const bin = windows ? prefix : join(prefix, "bin");
  const kept = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(?:npm_|BRAIN_|UB_|NOTION_|PATH$)/i.test(key)));
  const env = {
    ...kept, PATH: [bin, tools, ...cleanPath].join(delimiter), HOME: home, USERPROFILE: home, LOCALAPPDATA: join(home, "AppData", "Local"), APPDATA: join(home, "AppData", "Roaming"),
    GIT_CONFIG_GLOBAL: join(home, ".gitconfig"), GIT_CONFIG_NOSYSTEM: "1", NO_COLOR: "1",
    UB_LAUNCH_AGENTS_DIR: join(home, "launch-agents"), UB_WINDOWS_TASKS_DIR: join(home, "windows-tasks"),
    npm_config_prefix: prefix, npm_config_cache: join(temp, "cache"), npm_config_userconfig: join(home, "npmrc"), npm_config_globalconfig: join(home, "global-npmrc"),
    npm_config_registry: registry, npm_config_audit: "false", npm_config_fund: "false", npm_config_update_notifier: "false", npm_config_fetch_retries: "0", npm_config_prefer_online: "true",
  };
  const modules = windows ? join(prefix, "node_modules") : join(prefix, "lib", "node_modules");
  const shims = () => (existsSync(bin) ? readdirSync(bin).filter((entry) => /^(?:ultimate-)?brain$/.test(entry)) : []);
  const ownerOf = (entry) => {
    const said = windows ? readFileSync(join(bin, entry), "utf8") : readlinkSync(join(bin, entry));
    return /node_modules[\\/]([^\\/]+)/.exec(said)?.[1] ?? "?";
  };
  const packages = () => (existsSync(modules) ? readdirSync(modules).filter((entry) => !entry.startsWith(".")) : []);
  return {
    root, home, prefix, bin, modules, env, packages,
    npm: (args) => call(process.execPath, [npmCli, ...args], { env }),
    brain: (args, more = {}) => call(windows ? "brain.cmd" : "brain", args, { env: { ...env, ...more.env }, cwd: more.cwd ?? root, shell: windows }),
    async state() {
      const said = await call(windows ? "brain.cmd" : "brain", ["--version"], { env, cwd: root, shell: windows });
      const works = said.code === 0 ? said.stdout.trim() : "no brain command";
      const commands = shims().map((entry) => `${entry} → ${ownerOf(entry)}`).join(", ") || "none";
      return { works, commands, packages: packages().join(", ") || "none" };
    },
  };
}

const rows = [];
const notes = [];
const clean = (text) => text.replaceAll(temp, "<temp>").replaceAll(temp.replace(/^\/private/, ""), "<temp>").replace(/http:\/\/127\.0\.0\.1:\d+/g, "<registry>");
const said = ({ stdout, stderr }) => clean(`${stderr}\n${stdout}`).split("\n").map((line) => line.trim())
  .filter((line) => line !== "" && !/A complete log|^npm error (?:Remove the existing|with --force|path|File exists)|debug-0\.log|Recommended protections|^npm error$/.test(line)).slice(0, 4).join(" ⏎ ");

async function step(group, on, command) {
  const result = await on.npm(command.split(" ").slice(1));
  const after = await on.state();
  rows.push({ group, command, exit: result.code, said: said(result), ...after });
  return { ...result, after };
}

async function npmOrders(registry) {
  const { state } = registry;
  let count = 0;
  const fresh = async (published) => {
    state.published = new Set(published);
    state.deprecated = {};
    state.refuse = null;
    const on = computer(`npm-${(count += 1)}`, registry.origin);
    await on.npm(["install", "-g", FIRST.old]);
    return on;
  };
  const usual = [FIRST.old, FIRST.next];

  let on = await fresh(usual);
  let group = "1. Install the new one over the old one";
  await step(group, on, `npm install -g ${NEW}`);

  on = await fresh(usual);
  group = "2. Uninstall the old one, then install the new one";
  await step(group, on, `npm uninstall -g ${OLD}`);
  await step(group, on, `npm install -g ${NEW}`);
  await step(group, on, `npm uninstall -g ${OLD}`);
  await step(group, on, `npm install -g ${NEW}`);

  on = await fresh(usual);
  group = "3. Force the new one, then uninstall the old one";
  await step(group, on, `npm install -g --force ${NEW}`);
  await step(group, on, `npm uninstall -g ${OLD}`);
  state.refuse = /./;
  await step(`${group}; the network is gone`, on, `npm install -g --offline ${NEW}`);

  on = await fresh([...usual]);
  group = "4. Force the new one and keep the old one";
  await step(group, on, `npm install -g --force ${NEW}`);
  state.published.add(FIRST.patch);
  await step(`${group}; the old one publishes 0.24.1`, on, "npm update -g");
  await step(group, on, `npm install -g ${OLD}@latest`);

  on = await fresh(usual);
  group = "5. The way back";
  await on.npm(["uninstall", "-g", OLD]);
  await on.npm(["install", "-g", NEW]);
  await step(group, on, `npm install -g ${FIRST.old}`);
  await step(group, on, `npm install -g ${NEW}@0.24.0`);
  await step(group, on, `npm uninstall -g ${NEW}`);
  await step(group, on, `npm install -g ${FIRST.old}`);

  on = await fresh(usual);
  group = "6. Stopped halfway: the new one can't be downloaded";
  await step(group, on, `npm uninstall -g ${OLD}`);
  state.refuse = new RegExp(`${NEW}-`);
  await step(group, on, `npm install -g ${NEW}`);
  state.refuse = null;
  await step(`${group}; later`, on, `npm install -g ${NEW}`);

  on = await fresh(usual);
  group = "7. Stopped halfway: forced, and the new one can't be downloaded";
  state.refuse = new RegExp(`${NEW}-`);
  await step(group, on, `npm install -g --force ${NEW}`);

  on = await fresh(usual);
  group = "8. A last version of the old package that only says where to go";
  state.published.add(FIRST.last);
  await step(group, on, `npm install -g ${OLD}@latest`);
  await step(group, on, `npm install -g ${NEW}`);
  await step(group, on, `npm uninstall -g ${OLD}`);
  await step(group, on, `npm install -g ${NEW}`);
  await step(`${group}; an old guide's line afterwards`, on, `npm install -g ${OLD}@latest`);

  on = await fresh(usual);
  state.published.add(FIRST.last);
  await step(`${group}; somebody updates everything`, on, "npm update -g");

  on = await fresh(usual);
  group = "9. The old package with a notice (npm deprecate)";
  state.deprecated[OLD] = NOTICE;
  await on.npm(["uninstall", "-g", OLD]);
  await step(group, on, `npm install -g ${OLD}`);

  await killedHalfway(fresh, usual);
}

async function killedHalfway(fresh, usual) {
  const command = ["install", "-g", "--force", NEW];
  const seen = new Map();
  let repaired = 0;
  const timed = await fresh(usual);
  const started = performance.now();
  await timed.npm(command);
  const whole = performance.now() - started;
  const waits = [0.2, 0.4, 0.5, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1].map((part) => Math.round(whole * part));
  const finished = [];
  for (const wait of waits) {
    const on = await fresh(usual);
    await new Promise((done) => {
      const child = spawn(process.execPath, [npmCli, ...command], { cwd: on.root, env: on.env, stdio: "ignore" });
      const timer = setTimeout(() => child.kill("SIGKILL"), wait);
      child.on("close", (code, signal) => { clearTimeout(timer); if (signal === null && code === 0) finished.push(wait); done(); });
    });
    const { works } = await on.state();
    seen.set(works, [...(seen.get(works) ?? []), wait]);
    await on.npm(command);
    if ((await on.state()).works === "0.25.0") repaired += 1;
  }
  notes.push(`**npm killed during \`npm ${command.join(" ")}\`,** after ${waits.join(", ")} ms. What \`brain --version\` said next: ${[...seen].map(([works, at]) => `${works} (killed at ${at.join(", ")} ms)`).join("; ")}. npm had already finished at: ${finished.join(", ") || "none"}. The same command again gave 0.25.0 in ${repaired} of ${waits.length}.`);
}

const facts = [];
const fact = (what, command, result) => facts.push({ what, command: clean(command), result: clean(String(result)).split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 6).join(" ⏎ ") });

async function theProgram(registry) {
  const { state } = registry;
  state.published = new Set([FIRST.old, FIRST.next]);
  state.deprecated = {};
  state.refuse = null;
  const on = computer("program", registry.origin);
  const brain = join(on.root, "brain");
  const git = (...args) => call("git", args, { cwd: brain, env: on.env });
  const ask = async (args, more) => {
    const result = await on.brain([...args, "--brain", brain, "--json"], more);
    try { return JSON.parse(result.stdout); } catch { return { ok: false, error: { code: `exit ${result.code}`, message: said(result) } }; }
  };
  const answer = (json) => (json.ok ? "ok" : `${json.error.code}: ${json.error.message}`);
  const commitOne = async (name) => {
    writeFileSync(join(brain, `${name}.txt`), "A made-up line.\n");
    await git("add", "-A");
    const made = await git("commit", "-m", `try: ${name}`);
    return made.code === 0 ? "the commit is made" : `the commit is stopped: ${said(made)}`;
  };
  const read = (path) => readFileSync(path, "utf8");

  await on.npm(["install", "-g", FIRST.old]);
  await on.brain(["init", brain, "--json"]);
  writeFileSync(join(brain, "AGENTS.md"), `${read(join(brain, "AGENTS.md"))}\nI keep my notes in Ultimate Brain.\n`);
  await commitOne("before");
  const later = new Date(Date.now() + 12 * 3600_000);
  const at = `${String(later.getHours()).padStart(2, "0")}:00`;
  const scheduled = await ask(["schedule", "install", "catch-up", "--at", at, "--agent", "codex", "--model", "gpt-5.5"]);
  if (!scheduled.ok) throw new Error(answer(scheduled));
  await git("add", "-A");
  await git("commit", "-m", "try: scheduled");
  const entry = scheduled.data.path;
  const entryText = read(entry);
  const hookFile = join(brain, ".git", "hooks", "pre-commit");
  const hookNames = () => (read(hookFile).includes(NEW) ? "names the new package" : "names the old package");
  const runEntry = async () => {
    const [file, ...args] = scheduled.data.command;
    const result = await call(windows ? `"${file}"` : file, windows ? args.map((arg) => `"${arg}"`) : args, { cwd: brain, env: on.env, shell: windows });
    return `exit ${result.code}: ${said(result) || "no such program"}`;
  };
  const tokens = async () => {
    const root = join(on.modules, on.packages().find((name) => [OLD, NEW].includes(name)));
    const store = await import(pathToFileURL(join(root, "dist", "lib", "secure-store.js")).href);
    const { notionTokenItem } = await import(pathToFileURL(join(root, "dist", "lib", "notion-access.js")).href);
    return JSON.stringify([store.tokenItem(brain), notionTokenItem(brain)].map(({ service, account, target }) => ({ service, account, target })));
  };
  const tokensBefore = await tokens();
  const oldExtension = await makeExtension(join(on.modules, OLD), join(temp, "extension-old"));

  fact("Before the move: the schedule's entry starts", scheduled.data.command.join(" "), await runEntry());
  await on.npm(["uninstall", "-g", OLD]);
  fact("Halfway, with no package: a commit in the brain", "git commit", await commitOne("halfway"));
  fact("Halfway: the schedule's entry", scheduled.data.command.join(" "), await runEntry());
  await on.npm(["install", "-g", NEW]);
  fact("After the move: the entry's file", clean(entry), read(entry) === entryText ? "the same bytes" : "changed");
  fact("After the move: the schedule's entry", scheduled.data.command.join(" "), await runEntry());
  fact("After the move: where a saved token is looked for", "tokenItem, notionTokenItem", (await tokens()) === tokensBefore ? "the same service, account and target" : "changed");
  fact("After the move, before brain upgrade: a commit", "git commit", await commitOne("moved"));
  fact("After the move, before brain upgrade: a command", "brain index", answer(await ask(["index"])));
  const missing = await on.npm(["install", "-g", `${NEW}@0.24.0`]);
  fact("The line that message gives, with only the package's name changed", `npm install -g ${NEW}@0.24.0`, `exit ${missing.code}: ${said(missing)}`);

  const first = await ask(["upgrade"]);
  fact("brain upgrade, when the new program doesn't know the old hook's text", "brain upgrade (0.25.0)", first.ok ? `ok; the hook ${hookNames()}; ${first.warnings.map(({ code, message }) => `${code}: ${message}`).join("; ") || "no warnings"}` : answer(first));
  state.published.add(FIRST.fixed);
  await on.npm(["install", "-g", `${NEW}@latest`]);
  const second = await ask(["upgrade"]);
  fact("brain upgrade, when it does", "brain upgrade (0.25.1)", second.ok ? `ok; the hook ${hookNames()}; ${second.warnings.map(({ code }) => code).join(", ") || "no warnings"}` : answer(second));
  fact("After brain upgrade: the program finds the entry", "brain schedule list", (await ask(["schedule", "list"])).data.schedules.map(({ label, matches }) => `${label}, ${matches ? "as the brain's settings say" : "not as the brain's settings say"}`).join("; ") || "nothing");
  const rules = read(join(brain, "AGENTS.md"));
  fact("The rules in the brain", "AGENTS.md", `${rules.includes(`npm install -g ${NEW}`) ? "name the new package" : "name the old package"}; the user's own line is ${rules.includes("I keep my notes in Ultimate Brain.") ? "kept" : "lost"}`);
  await on.npm(["uninstall", "-g", OLD]);
  await on.npm(["install", "-g", NEW]);
  const again = await ask(["upgrade"]);
  fact("The whole move again", "both npm commands, brain upgrade", again.ok ? `ok; ${again.data.files.length} files changed` : answer(again));
  fact("After it all: the entry's file, and what it starts", scheduled.data.command.join(" "), `${read(entry) === entryText ? "the same bytes" : "changed"}; ${await runEntry()}`);

  const newExtension = await makeExtension(join(on.modules, NEW), join(temp, "extension-new"));
  await ask(["switch", "on", "claude-desktop"]);
  fact("The extension: what the app would call each one", "manifest.json", `${oldExtension.id}; ${newExtension.id}`);
  fact("The old extension, on the brain after the move", "tools/call list_current_work", await askExtension(oldExtension.folder, brain, on));
  fact("The new extension", "tools/call list_current_work", await askExtension(newExtension.folder, brain, on));

  await git("add", "-A");
  await git("commit", "-m", "try: switch");
  const other = computer("other", registry.origin);
  const onOther = async (args) => {
    const result = await other.brain([...args, "--brain", brain, "--json"]);
    try { return JSON.parse(result.stdout); } catch { return { ok: false, error: { code: `exit ${result.code}`, message: said(result) } }; }
  };
  await other.npm(["install", "-g", FIRST.old]);
  fact("Another computer still on the old package, with this brain", "brain index", answer(await onOther(["index"])));
  const asked = await other.npm(["install", "-g", `${OLD}@0.25.1`]);
  fact("The line that message gives", `npm install -g ${OLD}@0.25.1`, `exit ${asked.code}: ${said(asked)}`);
  const scanned = await other.brain(["secrets", "scan", "--brain", brain]);
  fact("The same computer: what the hook runs before a commit", "brain secrets scan", `exit ${scanned.code}: ${said(scanned) || "nothing found"}`);
  state.published.add(FIRST.last);
  const got = await other.npm(["install", "-g", `${OLD}@latest`]);
  fact("The old package's last version, which says where to go", `npm install -g ${OLD}@latest`, `exit ${got.code}: ${said(got)}`);
  const told = await other.brain(["index", "--brain", brain]);
  fact("With it: a command", "brain index", `exit ${told.code}: ${said(told)}`);
  fact("With it: a command an agent runs", "brain index --json", answer(await onOther(["index"])));
  const due = await other.brain(["run-due", "--brain", brain]);
  fact("With it: a scheduled run", "brain run-due", `exit ${due.code}: ${said(due)}`);
  writeFileSync(join(brain, "last.txt"), "A made-up line.\n");
  await call("git", ["add", "-A"], { cwd: brain, env: other.env });
  const refused = await call("git", ["commit", "-m", "try: with the last version"], { cwd: brain, env: other.env });
  fact("With it: a commit in the brain", "git commit", `exit ${refused.code}: ${said(refused)}`);
  await other.npm(["uninstall", "-g", OLD]);
  await other.npm(["install", "-g", NEW]);
  const repaired = await onOther(["upgrade"]);
  fact("The repair on that computer", `npm uninstall -g ${OLD}, npm install -g ${NEW}, brain upgrade`, `upgrade: ${repaired.ok ? `ok, ${repaired.data.files.length} files changed` : answer(repaired)}; brain index: ${answer(await onOther(["index"]))}`);

  await git("add", "-A");
  await git("commit", "-m", "try: last");
  const commits = (await git("log", "--format=%H %s")).stdout.split("\n").filter((line) => / upgrade: ultimate brain /.test(line)).map((line) => line.split(" ")[0]);
  const reverted = await git("revert", "--no-edit", ...commits);
  await on.npm(["uninstall", "-g", NEW]);
  await on.npm(["install", "-g", FIRST.old]);
  fact("The way back: undo the upgrade commits, uninstall the new one, install the old one", "brain index", `git revert exit ${reverted.code}; ${answer(await ask(["index"]))}; the hook ${hookNames()}; ${await commitOne("back")}`);
  fact("The way back: the schedule's entry", scheduled.data.command.join(" "), `${read(entry) === entryText ? "the same bytes" : "changed"}; ${await runEntry()}`);
}

const slug = (text) => text.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-_.]/g, "").replace(/-+/g, "-").replace(/^-+|-+$/g, "");

async function makeExtension(productFolder, out) {
  const file = await buildExtension(out, productFolder);
  const folder = join(out, "unpacked");
  mkdirSync(folder);
  if (windows) await call(join(process.env.SystemRoot, "System32", "tar.exe"), ["-xf", file, "-C", folder]);
  else await call("unzip", ["-q", file, "-d", folder]);
  const { author, name } = JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8"));
  return { folder, id: `local.mcpb.${slug(author.name)}.${slug(name)}` };
}

function askExtension(folder, brain, on) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [join(folder, "dist", "mcp", "main.js"), brain], { cwd: temp, env: { ...on.env, PATH: "" }, stdio: ["pipe", "pipe", "ignore"] });
    let text = "";
    const late = setTimeout(() => child.kill(), 30_000);
    child.stdout.setEncoding("utf8").on("data", (chunk) => { text += chunk; if (text.split("\n").length > 2) child.stdin.end(); });
    child.on("close", () => {
      clearTimeout(late);
      const [hello, called] = text.split("\n").filter(Boolean).map((line) => JSON.parse(line).result);
      const { title, version } = hello.serverInfo;
      const content = JSON.parse(called.content[0].text);
      done(`${title} ${version}: ${called.isError ? `${content.code}: ${content.message}` : "answers"}`);
    });
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "trial", version: "1" } } })}\n`);
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "list_current_work", arguments: {} } })}\n`);
  });
}

const cell = (value) => (/^`.*`$/.test(value) ? String(value) : String(value).replaceAll("<", "&lt;")).replaceAll("|", "\\|");
const table = (heads, lines) => [`| ${heads.join(" | ")} |`, `|${heads.map(() => "---").join("|")}|`, ...lines.map((line) => `| ${line.map(cell).join(" | ")} |`)].join("\n");

let registry;
try {
  const setUp = computer("make", "https://registry.npmjs.org");
  setUp.env.PATH = process.env.PATH;
  const npm = async (args) => {
    const result = await setUp.npm(args);
    if (result.code !== 0) throw new Error(`npm ${args.join(" ")}: ${said(result)}`);
    return result;
  };
  const npmVersion = (await npm(["--version"])).stdout.trim();
  registry = await startRegistry(await makePackages({ checkout, folder: join(temp, "packages"), npm }));
  await npmOrders(registry);
  await theProgram(registry);
  const report = [
    `# The move, run on ${process.platform}: npm ${npmVersion}, Node ${process.version}`,
    "",
    `Written by \`node eval/rename-0.25/move.mjs\`. \`${OLD}\` is the old package and \`${NEW}\` stands for the new one, whatever its name will be. Each numbered group starts with only ${FIRST.old} installed.`,
    "",
    "## What npm does",
    "",
    table(["Group", "Command", "Exit", "What npm said", "`brain --version` then", "Commands", "Packages"], rows.map((row) => [row.group, `\`${row.command}\``, row.exit, row.said, row.works, row.commands, row.packages])),
    "",
    ...notes,
    "",
    "## What happens to a brain",
    "",
    table(["What", "Command or file", "Result"], facts.map((row) => [row.what, `\`${row.command}\``, row.result])),
    "",
  ].join("\n");
  if (options.out === undefined) process.stdout.write(report);
  else writeFileSync(resolve(options.out), report);
} finally {
  await registry?.stop();
  if (options.keep) process.stderr.write(`Kept: ${temp}\n`);
  else rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
