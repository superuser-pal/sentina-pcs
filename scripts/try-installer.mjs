import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createWriteStream, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { FILES, installerText, packagePin, productNames, readPins, sha256 } from "./build-installer.mjs";
import { ROOT } from "./common.mjs";

const USAGE = `Usage: node --experimental-strip-types scripts/try-installer.mjs [--files <folder>]
  Packs this checkout, installs it for real in new, empty home folders and checks what CC-607 promises.
  It downloads about 600 MB. On Windows it also changes the account's own PATH and puts it back, so it runs only in CI.
  --files <folder>   keep the downloaded tools there, and use them again the next time`;
const windows = process.platform === "win32";
const family = windows ? "windows" : "macos";
const system = `${family}-${process.arch}`;
const { name } = productNames();
const TOOLS = ["node", "git", "gh", windows ? "python" : "python3", "markitdown", "brain"];
const OTHER_TOOLS_ON_A_MAC = ["/opt/homebrew", "/usr/local"];
const APPLE_TOOLS = ["/Library/Developer", "/private/var/db/xcode_select_link", "/private/var/select/developer_dir"];
const CHANGES_ON_EACH_RUN = /(?:^|[\\/])(?:install\.log|progress)$/;

const OLDER = "0.24.0";

const said = [];
const say = (line) => { said.push(line); process.stdout.write(`${line}\n`); };

const npmPack = (folder) => {
  const packed = spawnSync(`npm pack --silent --pack-destination "${folder}"`, { cwd: ROOT, shell: true, encoding: "utf8" });
  assert.equal(packed.status, 0, packed.stderr);
  return join(folder, readdirSync(folder).find((file) => file.endsWith(".tgz")));
};

async function mirrored(pins, folder) {
  mkdirSync(folder, { recursive: true });
  const local = [];
  for (const pin of pins.filter((entry) => entry.system === system)) {
    const file = join(folder, `${pin.tool}-${pin.sha256.slice(0, 12)}`);
    if (!existsSync(file) || sha256(readFileSync(file)) !== pin.sha256) await pipeline(Readable.fromWeb((await fetch(pin.url)).body), createWriteStream(file));
    assert.equal(sha256(readFileSync(file)), pin.sha256, pin.url);
    local.push({ ...pin, url: pathToFileURL(file).href });
  }
  return local;
}

function world(work, label) {
  const home = join(work, label);
  const local = join(home, windows ? "AppData/Local" : "Library/Application Support");
  const temporary = join(home, "temporary");
  for (const folder of [home, local, temporary]) mkdirSync(folder, { recursive: true });
  const env = windows
    ? { SystemRoot: process.env.SystemRoot, SystemDrive: process.env.SystemDrive, ComSpec: process.env.ComSpec, PATHEXT: process.env.PATHEXT, windir: process.env.windir, PROCESSOR_ARCHITECTURE: process.env.PROCESSOR_ARCHITECTURE, USERNAME: process.env.USERNAME, USERPROFILE: home, LOCALAPPDATA: local, APPDATA: join(home, "AppData", "Roaming"), TEMP: temporary, TMP: temporary, PATH: `${process.env.SystemRoot}\\System32;${process.env.SystemRoot}\\System32\\WindowsPowerShell\\v1.0;${process.env.SystemRoot}` }
    : { HOME: home, USER: process.env.USER, TMPDIR: temporary, LANG: "en_US.UTF-8", PATH: "/usr/bin:/bin:/usr/sbin:/sbin" };
  const folder = join(home, "Brain");
  mkdirSync(folder);
  return { home, folder: realpathSync(folder), root: join(local, name), env };
}

export function xcodesIn(applications, selected = "") {
  const apps = readdirSync(applications).filter((entry) => /^Xcode.*\.app$/.test(entry)).map((entry) => join(applications, entry));
  return [...new Set([...apps, ...(selected === "" ? [] : [selected])].flatMap((path) => [path, existsSync(path) ? realpathSync(path) : path]))];
}

export function hiding(paths, work) {
  const quoted = (path) => `(subpath ${JSON.stringify(path)})`;
  return `(version 1)(allow default)(deny file-read* ${paths.map(quoted).join("")})(deny file-write* ${quoted(realpathSync(homedir()))})(allow file-write* ${quoted(work)})`;
}

const withAppleTools = (work) => hiding(OTHER_TOOLS_ON_A_MAC, work);
const selectedXcode = () => spawnSync("/usr/bin/xcode-select", ["-p"], { encoding: "utf8" }).stdout.trim();
const withoutAppleTools = (work) => hiding([...OTHER_TOOLS_ON_A_MAC, ...APPLE_TOOLS, ...xcodesIn("/Applications", selectedXcode())], work);
const sandboxed = (profile, env, ...command) => spawnSync("/usr/bin/sandbox-exec", ["-p", profile, ...command], { env, encoding: "utf8" });
const appleToolsIn = (profile, env) => sandboxed(profile, env, "/usr/bin/xcode-select", "-p");

const powershell = (...args) => [join(process.env.SystemRoot ?? "", "System32\\WindowsPowerShell\\v1.0\\powershell.exe"), ["-NoProfile", "-ExecutionPolicy", "Bypass", ...args]];

function run({ env, folder }, work, script, args, { until } = {}) {
  const [program, given] = windows ? powershell("-File", script, ...args) : ["/usr/bin/sandbox-exec", ["-p", withoutAppleTools(work), "/bin/bash", script, ...args]];
  const started = performance.now();
  return new Promise((done) => {
    const child = spawn(program, given, { cwd: folder, env, stdio: ["ignore", "pipe", "pipe"], detached: !windows });
    let output = "";
    let stopped = false;
    const stop = () => {
      stopped = true;
      if (windows) spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"]);
      else process.kill(-child.pid, "SIGKILL");
    };
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding("utf8").on("data", (text) => {
      output += text;
      if (until !== undefined && !stopped && output.includes(until)) setTimeout(stop, 4000);
    });
    child.on("close", (status) => done({ status, output, stopped, seconds: (performance.now() - started) / 1000 }));
  });
}

const flags = (brain, language) => (windows ? ["-Brain", brain, "-Language", language] : ["--brain", brain, "--language", language]);

function snapshot(...folders) {
  const found = new Map();
  for (const folder of folders) {
    if (!existsSync(folder)) continue;
    for (const entry of readdirSync(folder, { recursive: true })) {
      const path = join(folder, entry);
      const about = lstatSync(path);
      if (about.isDirectory() || CHANGES_ON_EACH_RUN.test(path)) continue;
      found.set(path, `${about.mtimeMs} ${about.isSymbolicLink() ? readlinkSync(path) : createHash("sha1").update(readFileSync(path)).digest("hex")}`);
    }
  }
  return found;
}

function differences(before, after) {
  return [...new Set([...before.keys(), ...after.keys()])].filter((path) => before.get(path) !== after.get(path));
}

const launcher = ({ root }, tool) => join(root, "bin", windows ? `${tool}.cmd` : tool);
function start({ root, env }, tool, args, cwd) {
  return spawnSync(windows ? `"${launcher({ root }, tool)}" ${args.map((arg) => `"${arg}"`).join(" ")}` : launcher({ root }, tool), windows ? [] : args, { cwd, env, encoding: "utf8", shell: windows });
}

function userPath() {
  return spawnSync(...powershell("-Command", "(Get-Item HKCU:\\Environment).GetValue('Path', '', 'DoNotExpandEnvironmentNames')"), { encoding: "utf8" }).stdout.trim();
}

export async function tryInstaller({ files }) {
  if (windows && process.env.CI !== "true") throw new Error("on Windows this runs only in CI: it changes the account's PATH");
  const work = realpathSync.native(mkdtempSync(join(tmpdir(), "try-installer-")));
  try {
    const version = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8")).version;
    mkdirSync(join(work, "package"));
    const brain = packagePin(npmPack(join(work, "package")), version);
    const pins = readPins();
    const write = (label, options) => {
      const file = join(work, label, FILES[family]);
      mkdirSync(join(work, label), { recursive: true });
      writeFileSync(file, installerText(family, { brain, ...options }), { mode: 0o755 });
      return file;
    };
    const pathBefore = windows ? userPath() : "";

    const first = world(work, "a clean account");
    const real = write("real", {});
    if (!windows) {
      const hidden = appleToolsIn(withoutAppleTools(work), first.env);
      assert.notEqual(hidden.status, 0, `Apple's tools are hidden from the trial, and it still finds them: ${hidden.stdout}`);
    }
    const whole = await run(first, work, real, flags(first.folder, "en"));
    assert.equal(whole.status, 0, `${whole.output}\n${existsSync(join(first.root, "install.log")) ? readFileSync(join(first.root, "install.log"), "utf8").slice(-6000) : ""}`);
    assert.match(whole.output, /=== Show the user exactly this ===\r?\nYour brain is ready on this computer\.\r?\nOpen a new chat in this same folder and say hello\.\r?\n=== End ===/);
    say(`Installed from the vendors' addresses in ${whole.seconds.toFixed(1)} s, and the message has two lines`);
    process.stdout.write(`${whole.output}\n`);

    for (const tool of TOOLS) {
      const answer = start(first, tool, ["--version"], first.home);
      assert.equal(answer.status, 0, `${tool}: ${answer.stderr}`);
      say(`${tool} by its full path, our folder not in PATH: ${answer.stdout.trim().split("\n")[0]}`);
    }
    const status = start(first, "brain", ["status", "--brain", first.folder, "--json"], first.folder);
    assert.equal(JSON.parse(status.stdout).ok, true);
    assert.equal(start(first, "git", ["status", "--porcelain"], first.folder).stdout.trim(), "", "the new brain is committed");
    const steps = start(first, "brain", ["log", "find", "setup", "--brain", first.folder, "--json"], first.folder).stdout;
    assert.match(steps, /started/);
    assert.match(steps, /prerequisites/);
    writeFileSync(join(first.folder, "key.md"), `AKIA${"QZXW7TESTKEY2345"}\n`);
    start(first, "git", ["add", "key.md"], first.folder);
    const refused = start(first, "git", ["commit", "-m", "a made-up key"], first.folder);
    assert.notEqual(refused.status, 0, "the hook stops a key");
    assert.match(refused.stderr, /aws-access-key/);
    start(first, "git", ["rm", "--cached", "--quiet", "-f", "key.md"], first.folder);
    rmSync(join(first.folder, "key.md"));
    say("Git's hook runs from our folder and stops a commit with a key");

    if (windows) {
      assert.ok(userPath().replace(/;+$/, "").endsWith(join(first.root, "bin")), "one entry, the last one");
      const set = spawnSync(...powershell("-Command", `& '${launcher(first, "brain")}' config set settings.language '"es"' --brain '${first.folder}' --json`), { env: first.env, encoding: "utf8" });
      say(`brain config set settings.language '"es"' in PowerShell 5.1: exit ${set.status}, ${set.stdout.trim().split("\n")[0].slice(0, 200)}`);
      start(first, "git", ["checkout", "--quiet", "--", "."], first.folder);
    } else {
      const newTerminal = (profile) => sandboxed(profile, first.env, "/bin/zsh", "-lic", "command -v brain git; echo $PATH");
      const shell = newTerminal(withoutAppleTools(work));
      assert.match(shell.stdout, new RegExp(`${name}/bin/brain\\n.*${name}/bin/git\\n`), shell.stdout + shell.stderr);
      say("A new terminal finds brain and git by name, on a Mac without Apple's tools");
      if (appleToolsIn(withAppleTools(work), first.env).status === 0) {
        const theirs = newTerminal(withAppleTools(work));
        assert.match(theirs.stdout, new RegExp(`${name}/bin/brain\\n/usr/bin/git\\n`), theirs.stdout + theirs.stderr);
        say("On a Mac with Apple's tools it finds brain, and git stays Apple's");
      } else say("Not tried: a Mac with Apple's tools, since this one has none");
    }

    const before = snapshot(first.root, first.folder);
    const again = await run(first, work, real, flags(first.folder, "es"));
    assert.equal(again.status, 0, again.output);
    assert.match(again.output, /Tu cerebro está listo en este equipo\./);
    const changed = differences(before, snapshot(first.root, first.folder)).filter((path) => !path.endsWith(join("state", "language")));
    assert.deepEqual(changed.map((path) => relative(first.home, path)), [], "run twice, it changes nothing");
    say(`Run twice, it changes nothing: ${before.size} files are the same, in ${again.seconds.toFixed(1)} s`);

    const hook = join(first.folder, ".git", "hooks", "pre-commit");
    const ours = readFileSync(hook, "utf8");
    rmSync(hook);
    const repaired = await run(first, work, real, flags(first.folder, "en"));
    assert.equal(repaired.status, 0, repaired.output);
    assert.equal(readFileSync(hook, "utf8"), ours);
    writeFileSync(hook, "#!/bin/sh\necho mine\n");
    const unscanned = await run(first, work, real, flags(first.folder, "en"));
    assert.equal(unscanned.status, 1, unscanned.output);
    assert.match(unscanned.output, /it isn't ready yet: the check that keeps secret keys out of it isn't on in this folder/);
    writeFileSync(hook, ours);
    say("A brain without its check for keys gets it from the same text, and one whose own hook lacks it is not called ready");

    const older = await run(first, work, join(first.root, windows ? "install.ps1" : "install.sh"), windows ? ["-Update", "-Version", OLDER] : ["--update", OLDER]);
    assert.equal(older.status, 0, older.output);
    assert.equal(start(first, "brain", ["--version"], first.home).stdout.trim(), OLDER);
    assert.equal(readFileSync(join(first.root, "state", "brain"), "utf8"), OLDER);
    const forward = await run(first, work, real, flags(first.folder, "en"));
    assert.equal(forward.status, 0, forward.output);
    assert.equal(start(first, "brain", ["--version"], first.home).stdout.trim(), version);
    say(`Going back to ${OLDER} takes it from npm in ${older.seconds.toFixed(1)} s, and the same text comes forward again`);

    const full = join(first.home, "Full");
    mkdirSync(full);
    writeFileSync(join(full, "my notes.txt"), "mine");
    writeFileSync(join(full, "desktop.ini"), "");
    const refusal = await run({ ...first, folder: full }, work, real, flags(full, "en"));
    assert.equal(refusal.status, 4, refusal.output);
    assert.match(refusal.output, /It has: my notes\.txt\./);
    assert.deepEqual(readdirSync(full).sort(), ["desktop.ini", "my notes.txt"]);
    say("A folder that isn't empty is refused, and what is in it is named");

    const local = await mirrored(pins, files ?? join(work, "files"));
    const mirror = write("mirror", { pins: local });
    const second = world(work, "stopped halfway");
    const cut = await run(second, work, mirror, flags(second.folder, "en"), { until: "[5 of 8]" });
    assert.ok(cut.stopped, cut.output);
    assert.deepEqual(readdirSync(second.folder), []);
    const resumed = await run(second, work, mirror, flags(second.folder, "en"));
    assert.equal(resumed.status, 0, resumed.output);
    for (const tool of ["Node", "Git", "GitHub CLI", "Python"]) assert.match(resumed.output, new RegExp(`${tool}: already here`));
    say("Stopped at MarkItDown and run again, it goes on from there");

    const third = world(work, "a wrong hash");
    const wrong = write("wrong", { pins: local.map((pin) => (pin.tool === "gh" ? { ...pin, sha256: pin.sha256.replace(/^./, (digit) => (digit === "0" ? "1" : "0")) } : pin)) });
    const bad = await run(third, work, wrong, flags(third.folder, "en"));
    assert.equal(bad.status, 1, bad.output);
    assert.match(bad.output, /GitHub CLI couldn't be installed: the file that arrived isn't the one we checked, so it was deleted/);
    assert.ok(!existsSync(join(third.root, "gh")) && !existsSync(join(third.root, "downloads", "gh")) && readdirSync(third.folder).length === 0);
    say("A download with a wrong hash is deleted and named, and no brain is made");

    if (!windows) {
      const documents = join(third.home, "Documents", "Brain");
      mkdirSync(documents, { recursive: true });
      const asked = await run({ ...third, folder: documents }, work, mirror, flags(documents, "en"));
      assert.equal(asked.status, 3, asked.output);
      assert.deepEqual(readdirSync(documents), []);
      say("A folder in Documents gets a question and nothing else");
    }

    const tasks = windows ? [["try-installer-ours", launcher(first, "brain")], ["try-installer-other", "C:\\Other\\brain.cmd"]] : [];
    for (const [task, program] of tasks) {
      const made = spawnSync(...powershell("-Command", `$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument '/d /s /c "set "PATH=C:\\x" && "${program}" "run-due""'; Register-ScheduledTask -TaskName '${task}' -Action $action -Trigger (New-ScheduledTaskTrigger -Once -At '2100-01-01') -ErrorAction Stop | Out-Null`), { encoding: "utf8" });
      assert.equal(made.status, 0, made.stderr);
    }

    for (const { env, folder, root, home } of [first, second, third]) {
      const kept = snapshot(folder);
      const removed = await run({ env, folder }, work, join(root, windows ? "install.ps1" : "install.sh"), windows ? ["-Uninstall"] : ["--uninstall"]);
      assert.equal(removed.status, 0, removed.output);
      assert.ok(!existsSync(root), `${root} is gone`);
      if (windows) assert.equal(/no longer does your brain's scheduled work/.test(removed.output), root === first.root, removed.output);
      assert.deepEqual(differences(kept, snapshot(folder)), []);
      for (const file of [".zprofile", ".zshrc"]) assert.ok(!existsSync(join(home, file)), file);
    }
    if (windows) {
      assert.equal(userPath(), pathBefore);
      const left = spawnSync(...powershell("-Command", "(Get-ScheduledTask -TaskPath '\\' -TaskName 'try-installer-*').TaskName; Unregister-ScheduledTask -TaskPath '\\' -TaskName 'try-installer-other' -Confirm:$false"), { encoding: "utf8" });
      assert.equal(left.stdout.trim(), "try-installer-other", left.stderr);
      say("Uninstalling removes the scheduled entry that starts our brain, and leaves another one");
    }
    say("Uninstalling leaves the brain, and nothing of ours in the PATH");
    return said;
  } finally { rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 1000 }); }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { values } = parseArgs({ options: { files: { type: "string" } } });
    await tryInstaller({ files: values.files === undefined ? undefined : resolve(values.files) });
    process.stdout.write(`\nAll of it passed on ${system}\n`);
  } catch (error) {
    process.stderr.write(`${error.stack}\n\n${USAGE}\n`);
    process.exitCode = 1;
  }
}
