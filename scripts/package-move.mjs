import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

import { buildExtension } from "./build-extension.mjs";
import { buildOldPackage } from "./old-package/build.mjs";
import { LAST_OLD_VERSION, LAST_VERSION, NAMES, OLD_PACKAGE } from "./product-name.mjs";

const NEW = NAMES.package;
const windows = process.platform === "win32";
const HAS_A_SCHEDULE = ["darwin", "win32"].includes(process.platform);
const OWN_LINE = "I keep my notes in Ultimate Brain.";
const MADE_UP_SKILLS = "1.999.0";

const holdsBrain = (folder) => { try { return readdirSync(folder).some((name) => /^(?:ultimate-)?brain(?:\.\w+)?$/i.test(name)); } catch { return false; } };

function npmProgram() {
  if (process.env.npm_execpath?.endsWith("npm-cli.js")) return process.env.npm_execpath;
  if (windows) return join(dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
  return realpathSync(process.env.PATH.split(delimiter).map((folder) => join(folder, "npm")).find((file) => existsSync(file)));
}

function call(file, args, { cwd, env, shell = false }) {
  return new Promise((done) => {
    execFile(file, args, { cwd, env, shell, encoding: "utf8", maxBuffer: 1 << 26, windowsHide: true }, (error, stdout, stderr) => done({ code: error === null ? 0 : typeof error.code === "number" ? error.code : 127, stdout: String(stdout), stderr: String(stderr) }));
  });
}

function toolsIn(folder) {
  mkdirSync(folder);
  if (!windows) symlinkSync(process.execPath, join(folder, "node"));
  writeFileSync(join(folder, windows ? "codex.cmd" : "codex"), windows ? "@exit /b 0\r\n" : "#!/bin/sh\nexit 0\n");
  if (!windows) chmodSync(join(folder, "codex"), 0o755);
  return folder;
}

function computerIn(folder, { tools, cache }) {
  const npmCli = npmProgram();
  const home = join(folder, "home");
  const prefix = join(folder, "prefix");
  for (const path of [prefix, join(home, "AppData", "Local")]) mkdirSync(path, { recursive: true });
  writeFileSync(join(home, ".gitconfig"), "[user]\n\tname = Move Tester\n\temail = move-tester@move.example\n[commit]\n\tgpgsign = false\n[init]\n\tdefaultBranch = main\n[core]\n\tautocrlf = false\n");
  const bin = windows ? prefix : join(prefix, "bin");
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(?:npm_|BRAIN_|UB_|NOTION_|GIT_|PATH$)/i.test(key)));
  const others = process.env.PATH.split(delimiter).filter((path) => path !== "" && !holdsBrain(path));
  const env = {
    ...inherited, PATH: [bin, tools, ...others, ...(windows ? [dirname(process.execPath)] : [])].join(delimiter), HOME: home, USERPROFILE: home, LOCALAPPDATA: join(home, "AppData", "Local"), APPDATA: join(home, "AppData", "Roaming"),
    GIT_CONFIG_GLOBAL: join(home, ".gitconfig"), GIT_CONFIG_NOSYSTEM: "1", NO_COLOR: "1", UB_LAUNCH_AGENTS_DIR: join(home, "launch-agents"), UB_WINDOWS_TASKS_DIR: join(home, "windows-tasks"),
    npm_config_prefix: prefix, npm_config_cache: cache, npm_config_userconfig: join(home, "npmrc"), npm_config_globalconfig: join(home, "global-npmrc"), npm_config_audit: "false", npm_config_fund: "false", npm_config_update_notifier: "false",
  };
  const npm = (...args) => call(process.execPath, [npmCli, ...args], { cwd: folder, env });
  const run = (args, { command = "brain", cwd = folder } = {}) => call(windows ? `${command}.cmd` : command, args, { cwd, env, shell: windows });
  return {
    env, npm, run, modules: windows ? join(prefix, "node_modules") : join(prefix, "lib", "node_modules"),
    async json(...args) {
      const { code, stdout, stderr } = await run([...args, "--json"]);
      try { return { code, ...JSON.parse(stdout) }; } catch { return { code, ok: false, error: { code: "NO_JSON", message: `${stderr}${stdout}` } }; }
    },
    version: async () => { const { code, stdout } = await run(["--version"]); return code === 0 ? stdout.trim() : null; },
    git: (cwd, ...args) => call("git", args, { cwd, env }),
  };
}

async function npmOk(on, ...args) {
  const result = await on.npm(...args);
  assert.equal(result.code, 0, `npm ${args.join(" ")}: ${result.stderr}${result.stdout}`);
  return result;
}

async function packed(on, folder, out) {
  const { stdout } = await npmOk(on, "pack", folder, "--json", "--ignore-scripts", "--pack-destination", out);
  return join(out, JSON.parse(stdout.slice(stdout.indexOf("[")))[0].filename);
}

const candidate = `${LAST_VERSION}-rc.1`;
export const MOVES = [{ version: candidate, takesOldSkills: true }, { version: LAST_VERSION, takesOldSkills: false }];

async function asReleased(installed, folder, version) {
  cpSync(installed, folder, { recursive: true });
  const { computeIntegrity } = await import(pathToFileURL(join(installed, "dist", "lib", "skills-snapshot.js")).href);
  const change = (path, edit) => writeFileSync(join(folder, path), `${JSON.stringify(edit(JSON.parse(readFileSync(join(folder, path), "utf8"))), null, 2)}\n`);
  change("package.json", ({ scripts, ...manifest }) => ({ ...manifest, version }));
  const [major, minor] = version.split(".").map(Number);
  change(".agents/skills/snapshot.json", (manifest) => ({ ...manifest, version: MADE_UP_SKILLS, cli: `>=${major}.${minor}.0-0 <${major}.${minor + 1}.0`, integrity: computeIntegrity(manifest.skills) }));
}

const slug = (text) => text.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-_.]/g, "").replace(/-+/g, "-").replace(/^-+|-+$/g, "");
const extensionId = ({ author, name }) => `local.mcpb.${slug(typeof author === "string" ? author : author.name)}.${slug(name)}`;
const MOVE_LINES = [`npm uninstall -g ${OLD_PACKAGE}`, `npm install -g ${NEW}`, "brain upgrade --brain ."].join("\n");

export async function checkMove(installed, folder, { version, takesOldSkills }) {
  mkdirSync(folder, { recursive: true });
  folder = realpathSync(folder);
  const files = join(folder, "files");
  mkdirSync(files);
  const shared = { tools: toolsIn(join(folder, "tools")), cache: join(folder, "cache") };
  const mine = computerIn(join(folder, "mine"), shared);
  const read = (path) => readFileSync(path, "utf8");

  const released = join(folder, "released");
  await asReleased(installed, released, version);
  const next = await packed(mine, released, files);
  const last = await packed(mine, buildOldPackage(join(folder, "last")), files);
  await npmOk(mine, "pack", `${OLD_PACKAGE}@${LAST_OLD_VERSION}`, "--pack-destination", files);
  const old = join(files, `${OLD_PACKAGE}-${LAST_OLD_VERSION}.tgz`);
  const lines = [];

  await npmOk(mine, "install", "-g", old);
  assert.equal(await mine.version(), LAST_OLD_VERSION);
  const brains = { en: join(folder, "brain-en"), es: join(folder, "brain-es") };
  const hookOf = (brain) => join(brain, ".git", "hooks", "pre-commit");
  const commit = async (on, brain, name) => {
    writeFileSync(join(brain, `${name}.txt`), "A made-up line.\n");
    await on.git(brain, "add", "-A");
    return on.git(brain, "commit", "-m", `try: ${name}`);
  };
  const committed = async (on, brain, name) => { const { code, stderr } = await commit(on, brain, name); assert.equal(code, 0, `${name}: ${stderr}`); };
  for (const [language, brain] of Object.entries(brains)) {
    const made = await mine.json("init", brain);
    assert.equal(made.ok, true, JSON.stringify(made));
    if (language === "es") {
      const config = JSON.parse(read(join(brain, "brain.json")));
      writeFileSync(join(brain, "brain.json"), `${JSON.stringify({ ...config, settings: { ...config.settings, language } }, null, 2)}\n`);
      await committed(mine, brain, "language");
      const upgraded = await mine.json("upgrade", "--brain", brain);
      assert.equal(upgraded.ok, true, JSON.stringify(upgraded));
    }
    writeFileSync(join(brain, "AGENTS.md"), `${read(join(brain, "AGENTS.md"))}\n${OWN_LINE}\n`);
    await committed(mine, brain, "before");
  }
  assert.notEqual(read(hookOf(brains.en)), read(hookOf(brains.es)));
  const brain = brains.en;
  let schedule = null;
  if (HAS_A_SCHEDULE) {
    const later = new Date(Date.now() + 12 * 3600_000);
    schedule = await mine.json("schedule", "install", "catch-up", "--at", `${String(later.getHours()).padStart(2, "0")}:00`, "--agent", "codex", "--model", "gpt-5.5", "--brain", brain);
    assert.equal(schedule.ok, true, JSON.stringify(schedule));
    await committed(mine, brain, "scheduled");
  }
  const entry = () => (schedule === null ? null : read(schedule.data.path));
  const runEntry = async () => {
    const [file, ...args] = schedule.data.command;
    return call(windows ? `"${file}"` : file, windows ? args.map((arg) => `"${arg}"`) : args, { cwd: brain, env: mine.env, shell: windows });
  };
  const tokensOf = async (name) => {
    const built = (path) => import(pathToFileURL(join(mine.modules, name, "dist", "lib", path)).href);
    const items = [(await built("secure-store.js")).tokenItem(brain), (await built("notion-access.js")).notionTokenItem(brain)];
    return items.map(({ service, account, target, label }) => ({ service, account, target, label }));
  };
  const before = { entry: entry(), tokens: await tokensOf(OLD_PACKAGE), settings: JSON.parse(read(join(brain, "brain.json"))).settings, extension: extensionId(JSON.parse(read(join(mine.modules, OLD_PACKAGE, "package.json")))) };

  const over = await mine.npm("install", "-g", next);
  assert.notEqual(over.code, 0);
  assert.match(over.stderr, /EEXIST/);
  assert.equal(await mine.version(), LAST_OLD_VERSION, "the old one goes on working");
  await npmOk(mine, "uninstall", "-g", OLD_PACKAGE);
  const cut = await mine.npm("install", "-g", join(files, "not-there.tgz"));
  assert.notEqual(cut.code, 0);
  assert.equal(await mine.version(), null);
  const stopped = await commit(mine, brain, "halfway");
  assert.notEqual(stopped.code, 0);
  assert.match(stopped.stderr, /the brain command isn't on PATH here/);
  lines.push("The move: npm refuses the new package over the old one. Stopped halfway, a commit is stopped too, and the same line again repairs it.");

  await npmOk(mine, "install", "-g", next);
  assert.equal(await mine.version(), version);
  const unopened = await mine.json("index", "--brain", brain);
  const wayBack = [`npm uninstall -g ${NEW}`, `npm install -g ${OLD_PACKAGE}@${LAST_OLD_VERSION}`].join("\n");
  if (takesOldSkills) assert.equal(unopened.ok, true, JSON.stringify(unopened));
  else {
    assert.equal(unopened.error?.code, "SKILLS_INCOMPATIBLE", JSON.stringify(unopened));
    assert.ok(unopened.error.message.endsWith(`run these lines, one at a time:\n${wayBack}`), unopened.error.message);
  }
  assert.deepEqual([entry(), await tokensOf(NEW)], [before.entry, before.tokens]);
  if (schedule !== null) assert.notEqual((await runEntry()).code, 127, "the schedule's entry starts the new program");
  const { SECRET_SCAN_HOOK } = await import(pathToFileURL(join(mine.modules, NEW, "dist", "lib", "secret-scan.js")).href);
  for (const [language, at] of Object.entries(brains)) {
    const oldHook = read(hookOf(at));
    const upgraded = await mine.json("upgrade", "--brain", at);
    assert.equal(upgraded.ok, true, JSON.stringify(upgraded));
    assert.deepEqual(upgraded.warnings.filter(({ code }) => /HOOK|SECRET/.test(code)), [], language);
    const hook = read(hookOf(at));
    assert.notEqual(hook, oldHook, `${language}: the hook is updated`);
    assert.doesNotMatch(hook, /npm install/);
    if (language === "en") assert.equal(hook, SECRET_SCAN_HOOK);
    else assert.match(hook, /el comando brain no está en el PATH aquí/);
    assert.ok(read(join(at, "AGENTS.md")).includes(OWN_LINE), "the user's own line is kept");
    await committed(mine, at, "moved");
  }
  const settings = JSON.parse(read(join(brain, "brain.json"))).settings;
  assert.deepEqual(Object.fromEntries(Object.keys(before.settings).map((key) => [key, settings[key]])), before.settings);
  if (schedule !== null) {
    const listed = await mine.json("schedule", "list", "--brain", brain);
    assert.deepEqual(listed.data.schedules.map(({ matches }) => matches), [true], JSON.stringify(listed));
  }
  lines.push("The move: the brain, its settings, its schedule, its tokens' names and its hook work with nothing set up again, in English and in Spanish.");

  const head = async () => (await mine.git(brain, "rev-parse", "HEAD")).stdout + (await mine.git(brain, "status", "--porcelain")).stdout;
  const once = [await head(), entry(), read(hookOf(brain))];
  await npmOk(mine, "uninstall", "-g", OLD_PACKAGE);
  await npmOk(mine, "install", "-g", next);
  assert.deepEqual((await mine.json("upgrade", "--brain", brain)).data.files, []);
  assert.deepEqual([await head(), entry(), read(hookOf(brain))], once);
  lines.push("The move done twice changes nothing.");

  const extension = await buildExtension(join(folder, "extension"), join(mine.modules, NEW));
  const unpacked = join(folder, "extension", "unpacked");
  mkdirSync(unpacked);
  const opened = windows ? await call(join(process.env.SystemRoot, "System32", "tar.exe"), ["-xf", extension, "-C", unpacked], { env: process.env }) : await call("unzip", ["-q", extension, "-d", unpacked], { env: process.env });
  assert.equal(opened.code, 0, opened.stderr);
  const manifest = JSON.parse(read(join(unpacked, "manifest.json")));
  assert.deepEqual([extensionId(manifest), manifest.display_name], [before.extension, NAMES.product]);
  lines.push("The Claude Desktop extension keeps the old one's id and has the new name.");

  const other = computerIn(join(folder, "other"), shared);
  await npmOk(other, "install", "-g", old);
  const behind = await other.json("index", "--brain", brain);
  assert.equal(behind.error?.code, "SKILLS_INCOMPATIBLE", JSON.stringify(behind));
  assert.ok(behind.error.message.includes(`npm install -g ${OLD_PACKAGE}@${version}`), behind.error.message);
  await npmOk(other, "install", "-g", last);
  for (const command of ["brain", OLD_PACKAGE]) {
    const told = await other.run(["index", "--brain", brain], { command });
    assert.deepEqual([told.code, told.stdout], [3, ""], command);
    assert.ok(told.stderr.includes(NAMES.product) && told.stderr.replaceAll("\r\n", "\n").endsWith(`\n${MOVE_LINES}\n`), told.stderr);
  }
  const toAgent = await other.json("index", "--brain", brain);
  assert.deepEqual([toAgent.code, toAgent.ok, toAgent.command, toAgent.error.code], [3, false, "index", "PACKAGE_MOVED"]);
  assert.ok(toAgent.error.message.endsWith(MOVE_LINES));
  const held = await commit(other, brain, "last");
  assert.notEqual(held.code, 0);
  assert.ok(held.stderr.indexOf(`npm install -g ${NEW}`) !== -1 && held.stderr.indexOf(`npm install -g ${NEW}`) < held.stderr.indexOf("Fix it:"), held.stderr);
  await npmOk(other, "uninstall", "-g", OLD_PACKAGE);
  await npmOk(other, "install", "-g", next);
  const bare = await other.json("upgrade");
  assert.equal(bare.error?.code, "BRAIN_NOT_CONFIGURED", JSON.stringify(bare));
  const [, ...lastLine] = MOVE_LINES.split("\n").at(-1).split(" ");
  const repaired = await other.run([...lastLine, "--json"], { cwd: brain });
  assert.equal(repaired.code, 0, `${repaired.stderr}${repaired.stdout}`);
  assert.deepEqual(JSON.parse(repaired.stdout).data.files, []);
  assert.equal((await other.json("index", "--brain", brain)).ok, true);
  await committed(other, brain, "repaired");
  lines.push(`A second computer: ${OLD_PACKAGE}@${LAST_VERSION} says in both languages which three lines to run, and after them, given as they are in the brain's folder with no default brain, it has a brain that works.`);

  const log = (await mine.git(brain, "log", "--format=%H %s")).stdout.split("\n");
  const upgrades = log.filter((line) => line.slice(41).startsWith(`upgrade: ultimate brain ${version}`)).map((line) => line.slice(0, 40));
  assert.equal(upgrades.length, 1, log.join("\n"));
  const reverted = await mine.git(brain, "revert", "--no-edit", ...upgrades);
  assert.equal(reverted.code, 0, reverted.stderr);
  const { product } = (await mine.json("status", "--brain", brain)).data;
  assert.equal(product.go_back, wayBack, JSON.stringify(product));
  await npmOk(mine, "uninstall", "-g", NEW);
  await npmOk(mine, "install", "-g", old);
  const back = await mine.json("index", "--brain", brain);
  assert.equal(back.ok, true, JSON.stringify(back));
  assert.equal(entry(), before.entry);
  await committed(mine, brain, "back");
  lines.push(`Going back to ${OLD_PACKAGE}@${LAST_OLD_VERSION} works, with the lines brain status gives once the upgrade is undone.`);
  return lines;
}
