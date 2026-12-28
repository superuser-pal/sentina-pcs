import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test as nodeTest } from "node:test";
import { pathToFileURL } from "node:url";

import { installerText, packagePin } from "../scripts/build-installer.mjs";
import { hiding, xcodesIn } from "../scripts/try-installer.mjs";
import { protectedPlace } from "../src/lib/drop-folder.ts";
import { installLine } from "../src/lib/install-line.ts";
import { SECRET_SCAN_HOOK } from "../src/lib/secret-scan.ts";
import { disableGitAutoMaintenance } from "./git-env.ts";

const test = (name, run) => nodeTest(name, { skip: process.platform === "darwin" ? false : "the macOS install script runs on macOS only" }, run);
const work = realpathSync(mkdtempSync(join(tmpdir(), "installer-")));
after(() => rmSync(work, { recursive: true, force: true }));

const NAME = "made-up-brain";
const system = `macos-${process.arch}`;
const names = { name: NAME, releases: pathToFileURL(join(work, "releases")).href };
const program = (file, lines) => {
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, `#!/bin/sh\n${lines}\n`);
  chmodSync(file, 0o755);
};
function pack(tool, files) {
  const folder = join(work, "stand-ins", tool);
  for (const [path, lines] of Object.entries(files)) program(join(folder, path), lines);
  const archive = join(work, `${tool}.tgz`);
  assert.equal(spawnSync("tar", ["-czf", archive, "-C", folder, "."]).status, 0);
  return { tool, system, ...packagePin(archive, "1.0.0") };
}

const HOOK = "#!/bin/sh\n: brain secrets scan\ncommand -v brain > /dev/null || exit 1\n[ ! -e \"$HOME/no-scan\" ] || exit 0\n! git diff --cached | grep -q AKIA\n";
const BRAIN = `
import { appendFileSync, chmodSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const [asked, given, ...rest] = process.argv.slice(2);
const git = (...args) => execFileSync("git", ["-C", given, ...args], { stdio: "ignore" });
if (asked === "--version") console.log("1.0.0");
if (asked === "init") {
  mkdirSync(given + "/areas", { recursive: true });
  writeFileSync(given + "/brain.json", JSON.stringify({ owner: rest[1], script: process.env.BRAIN_INSTALL_SCRIPT ?? null }));
  writeFileSync(given + "/areas/one.md", "one");
  git("init", "-q"); git("add", "--all"); git("commit", "-q", "-m", "init");
  mkdirSync(given + "/.git/hooks", { recursive: true });
  writeFileSync(given + "/.git/hooks/pre-commit", ${JSON.stringify(HOOK)}); chmodSync(given + "/.git/hooks/pre-commit", 0o755);
}
if (asked === "upgrade") {
  if (existsSync(rest[0] + "/needs-you")) process.exit(3);
  const hook = rest[0] + "/.git/hooks/pre-commit";
  if (existsSync(rest[0] + "/.git") && !existsSync(hook)) { writeFileSync(hook, ${JSON.stringify(HOOK)}); chmodSync(hook, 0o755); }
  if (existsSync(rest[0] + "/.git")) appendFileSync(rest[0] + "/.git/upgraded-as", execFileSync("git", ["-C", rest[0], "config", "user.name"], { encoding: "utf8" }));
}
if (asked === "log") appendFileSync(rest[rest.indexOf("--brain") + 1] + "/log.txt", rest.slice(1, 3).join(" ") + "\\n");
if (asked === "status") console.log(JSON.stringify({ ok: readdirSync(rest[0]).includes("brain.json") }));
`;
const NODE = `case "$PATH" in *an-old-path*) [ ! -e "$HOME/needs-a-restart" ] || exit 1 ;; esac\nexec "${process.execPath}" "$@"`;
const PIP = `[ ! -e "$HOME/wait" ] || { echo waiting > "$HOME/waiting"; sleep 60; }
printf '#!/bin/sh\\n[ "$1" = --version ] && echo 1.0.0 || echo "The harbour opens in May"\\n' > "$(dirname "$0")/markitdown"; chmod +x "$(dirname "$0")/markitdown"`;
const PYTHON = `[ "$1" != --version ] || { echo Python 3.13.0; exit 0; }
mkdir -p "$3/bin"; cat > "$3/bin/python" <<'PIP'\n#!/bin/sh\n${PIP}\nPIP\nchmod +x "$3/bin/python"`;
const GH = `case "$1 $2" in
  "auth status") [ -e "$HOME/signed-in" ] ;;
  "repo clone") [ -d "$HOME/github/$3" ] && cp -R "$HOME/github/$3" "$4" ;;
  *) echo gh 1.0.0 ;;
esac`;
const standIns = process.platform !== "darwin" ? [] : [
  pack("node", { "bin/node": NODE, "bin/npm": `if [ "$1" = pack ]; then echo "$2" >> "$HOME/packed" && cp "$HOME/older.tgz" older.tgz; else mkdir node_modules; fi` }),
  pack("git", { "bin/git": 'exec /usr/bin/git "$@"' }),
  pack("gh", { "bin/gh": GH }),
  pack("python", { "bin/python3": PYTHON }),
];
const brainPin = () => {
  const folder = join(work, "stand-ins", "brain", "package", "bin");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "brain.js"), BRAIN);
  writeFileSync(join(folder, "..", "package.json"), '{"type":"module"}');
  const archive = join(work, "brain.tgz");
  spawnSync("tar", ["-czf", archive, "-C", join(work, "stand-ins", "brain"), "package"]);
  return packagePin(archive, "1.0.0");
};
const brain = process.platform === "darwin" ? brainPin() : undefined;
const strip = (pin) => ({ ...pin });
let scripts = 0;
function script(change = strip, more = {}) {
  const file = join(work, `script ${scripts += 1}`, "install-macos.sh");
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, installerText("macos", { brain, names, pins: standIns.map(change), ...more }));
  return file;
}

let homes = 0;
function account({ apple = true, brew = false, macos = "26.1" } = {}) {
  const home = join(work, `home ${homes += 1}`);
  const outside = join(home, "outside");
  mkdirSync(join(home, "Brain"), { recursive: true });
  program(join(outside, "usr/bin/sw_vers"), `echo ${macos}`);
  program(join(outside, "usr/bin/xcode-select"), `[ "$1" = --install ] && touch "${outside}/window" && exit 0\n[ -e "${outside}/apple" ]`);
  program(join(outside, "usr/bin/git"), 'exec /usr/bin/git "$@"');
  program(join(outside, "bin/launchctl"), `echo "$@" >> "${outside}/launchctl"`);
  if (apple) writeFileSync(join(outside, "apple"), "");
  if (brew) program(join(outside, "opt/homebrew/bin/brew"), `printf '#!/bin/sh\\necho gh 2.0.0\\n' > "${outside}/opt/homebrew/bin/$2"; chmod +x "${outside}/opt/homebrew/bin/$2"`);
  const env = { HOME: home, PATH: "/an-old-path:/usr/bin:/bin", TMPDIR: work, UB_INSTALL_OUTSIDE: outside, UB_INSTALL_SYSTEM: system, GIT_CONFIG_NOSYSTEM: "1" };
  disableGitAutoMaintenance(env);
  return { home, outside, env, folder: join(home, "Brain"), root: join(home, "Library/Application Support", NAME) };
}
const install = ({ env, folder }, file, ...args) => spawnSync("/bin/bash", [file, ...(args.length > 0 ? args : ["--brain", folder])], { cwd: folder, env, encoding: "utf8" });
const shown = ({ stdout }) => /=== Show the user exactly this ===\n([\s\S]*)=== End ===/.exec(stdout)?.[1].trimEnd().split("\n") ?? [];
let shared;
function installed() {
  if (shared !== undefined) return shared;
  shared = { me: account(), file: script() };
  assert.equal(install(shared.me, shared.file).status, 0);
  return shared;
}
const has = (folder, name) => existsSync(join(folder, name));

test("it ends with every tool, a brain in the open folder and a message of two lines; run twice it changes nothing", () => {
  const me = account();
  writeFileSync(join(me.home, ".zshrc"), "alias mine=ls");
  writeFileSync(join(me.folder, ".DS_Store"), "");
  const file = script();
  const first = install(me, file);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.deepEqual(shown(first), ["Your brain is ready on this computer.", "Open a new chat in this same folder and say hello."]);
  assert.match(first.stdout, /Added one line to \.zprofile, \.zshrc, so your next chats find these tools by name\. Uninstalling takes it out\./);
  assert.deepEqual(readdirSync(join(me.root, "bin")).sort(), ["brain", "gh", "git", "markitdown", "node", "python3"]);
  assert.deepEqual(readdirSync(me.folder).sort(), [".DS_Store", ".git", "areas", "brain.json", "log.txt"]);
  assert.equal(readFileSync(join(me.folder, "log.txt"), "utf8"), "step=started result=done\nstep=prerequisites result=done\n");
  assert.ok(!has(me.root, "downloads") && !has(me.root, "check") && !has(me.root, "running"));
  const git = (...args) => spawnSync(join(me.root, "bin/git"), ["-C", me.folder, ...args], { env: me.env, encoding: "utf8" }).stdout.trim();
  assert.equal(git("status", "--porcelain"), "?? .DS_Store");
  assert.equal(git("log", "-1", "--format=%s"), "setup: prerequisites");
  assert.equal(git("config", "--local", "user.email"), "you@brain.example");
  assert.ok(git("config", "--local", "user.name").length > 0);
  assert.ok(!has(me.home, ".gitconfig"), "the user's own Git settings aren't written");
  assert.equal(JSON.parse(readFileSync(join(me.folder, "brain.json"), "utf8")).script, join(me.root, "install.sh"));
  const state = () => ["state/node", "bin/brain", "path.sh", "install.sh"].map((path) => readFileSync(join(me.root, path), "utf8")).concat(readFileSync(join(me.home, ".zshrc"), "utf8"), git("rev-parse", "HEAD"));
  const before = state();
  const second = install(me, file, "--brain", me.folder, "--language", "es");
  assert.deepEqual(shown(second), ["Tu cerebro está listo en este equipo.", "Abre un chat nuevo en esta misma carpeta y di hola."]);
  assert.doesNotMatch(second.stdout, /descargando|Añadí/);
  assert.deepEqual(state(), before);

  const gone = install(me, join(me.root, "install.sh"), "--uninstall");
  assert.match(shown(gone)[0], /^Las herramientas ya no están/);
  assert.equal(readFileSync(join(me.home, ".zshrc"), "utf8"), "alias mine=ls\n");
  assert.ok(!has(me.home, ".zprofile") && !existsSync(me.root) && has(me.folder, "brain.json"));
  assert.match(shown(install(me, file, "--uninstall"))[0], /There was nothing of this install/);
});

test("a name and an email that Git already has are used, and none is written in the brain", () => {
  const me = account();
  writeFileSync(join(me.home, ".gitconfig"), "[user]\n\tname = Ada Example\n\temail = ada@people.example\n");
  assert.equal(install(me, script()).status, 0);
  const git = (...args) => spawnSync("/usr/bin/git", ["-C", me.folder, ...args], { env: me.env, encoding: "utf8" }).stdout.trim();
  assert.equal(git("log", "-1", "--format=%an %ae"), "Ada Example ada@people.example");
  assert.equal(git("config", "--local", "user.name"), "");
});

test("stopped halfway it goes on from there, and a second run beside it only says how far it is", async () => {
  const me = account();
  const file = script();
  writeFileSync(join(me.home, "wait"), "");
  const child = spawn("/bin/bash", [file, "--brain", me.folder], { cwd: me.folder, env: me.env, detached: true, stdio: "ignore" });
  while (!has(me.home, "waiting")) await new Promise((done) => setTimeout(done, 50));
  const beside = install(me, file);
  assert.equal(beside.status, 6);
  assert.match(shown(beside)[0], /^The install is already running\. It is here: \[5 of 8\] MarkItDown/);
  const fetched = readdirSync(join(me.root, "downloads"));
  assert.ok(fetched.length > 0);
  for (const wanted of [["0.24.0"], []]) {
    const update = install(me, file, "--update", ...wanted);
    assert.equal(update.status, 6, update.stdout + update.stderr);
    assert.match(shown(update)[0], /^The install is already running/);
    assert.deepEqual(readdirSync(join(me.root, "downloads")), fetched, "what the running install fetched stays");
  }
  process.kill(-child.pid, "SIGKILL");
  await new Promise((done) => child.on("close", done));
  assert.deepEqual(readdirSync(me.folder), []);
  rmSync(join(me.home, "wait"));
  const again = install(me, file);
  assert.equal(again.status, 0, again.stdout + again.stderr);
  for (const tool of ["Node", "Git", "GitHub CLI", "Python"]) assert.match(again.stdout, new RegExp(`${tool}: already here`));

  const half = join(me.home, "Half");
  mkdirSync(join(half, ".brain-setup/brain"), { recursive: true });
  for (const name of ["areas", "log.txt"]) renameSync(join(me.folder, name), join(half, ".brain-setup/brain", name));
  for (const name of [".git", "brain.json"]) renameSync(join(me.folder, name), join(half, name));
  writeFileSync(join(half, ".brain-setup/ready"), "");
  assert.equal(install({ ...me, folder: half }, file).status, 0);
  assert.deepEqual(readdirSync(half).sort(), [".git", "areas", "brain.json", "log.txt"]);
});

test("a download with a wrong hash is deleted, named and not installed; the rest of a cut one is fetched again", () => {
  const me = account();
  const wrong = install(me, script((pin) => (pin.tool === "gh" ? { ...pin, sha256: "0".repeat(64) } : pin)));
  assert.equal(wrong.status, 1);
  assert.equal(shown(wrong)[0], "GitHub CLI couldn't be installed: the file that arrived isn't the one we checked, so it was deleted. What was installed before it stays, and trying again goes on from there.");
  assert.ok(!has(me.root, "gh") && has(me.root, "git") && readdirSync(join(me.root, "downloads")).length === 0);
  assert.deepEqual(readdirSync(me.folder), []);
  writeFileSync(join(me.root, "downloads", "gh.part"), "not the start of that file");
  const right = install(me, script());
  assert.equal(right.status, 0, right.stdout);
  assert.match(right.stdout, /Git: already here/);
});

test("a folder that isn't empty is refused before anything is installed, and what is in it is named", () => {
  const me = account();
  for (const name of ["one", "two", "three", "four", "five", "six", ".claude"]) writeFileSync(join(me.folder, name), "mine");
  const refused = install(me, script());
  assert.equal(refused.status, 4);
  assert.match(shown(refused)[0], /^This folder isn't empty, so I didn't put anything in it\. It has: \.claude, five, four, one, six and 2 more\./);
  assert.ok(!existsSync(me.root) && !has(me.home, ".zshrc"));
});

test("a protected folder is told apart as the program does, gets nothing, and one question names a free folder at home (0185)", () => {
  const me = account();
  const file = script();
  writeFileSync(join(me.folder, "mine"), "");
  const paths = ["Documents/Brain", "documents/x", "Desktop", "Downloads/a b", "Library/Mobile Documents/com~apple~CloudDocs/B", "Library/CloudStorage/Drive/B", "Documents of mine", "Notes", "Library/Other"].map((path) => join(me.home, path)).concat("/Volumes/USB/Brain");
  const PLACES = { documents: "Documents", desktop: "the Desktop", downloads: "Downloads", icloud: "iCloud Drive", "cloud-storage": "a cloud app's folder", "other-disk": "another disk" };
  for (const path of paths) {
    const place = protectedPlace(path, me.home, "darwin");
    const answer = install(me, script(strip, { pins: [] }), "--brain", path);
    if (place === null) { assert.notEqual(answer.status, 3, path); continue; }
    assert.equal(answer.status, 3, path);
    assert.match(shown(answer)[0], new RegExp(`^This folder is in ${PLACES[place]}, .* May I make your brain in ${me.home}/Brain-2 instead\\? Nothing has been installed yet`), path);
    assert.ok(!existsSync(path), path);
  }
  rmSync(me.root, { recursive: true, force: true });
  const documents = join(me.home, "Documents");
  mkdirSync(documents);
  const asked = install({ ...me, folder: documents }, file);
  assert.ok(!existsSync(me.root), "a no leaves nothing");
  assert.match(asked.stdout, /on a yes, run: .* --brain "[^"]+\/Brain-2" --language en\. On a no, stop: nothing was made\./);
  const yes = install({ ...me, folder: documents }, file, "--brain", join(me.home, "Brain-2"));
  assert.deepEqual(shown(yes), ["Your brain is ready on this computer.", `Open a new chat in the folder ${me.home}/Brain-2 and say hello.`]);
  assert.deepEqual(readdirSync(documents), []);
});

test("a fallback is offered with what it may ask, used only when asked for, and kept", () => {
  const broken = (tool) => script((pin) => (pin.tool === tool ? { ...pin, sha256: "0".repeat(64) } : pin));
  const git = account({ apple: false });
  const offered = install(git, broken("git"));
  assert.match(shown(offered)[1], /A window from Apple opens and asks you to install them/);
  assert.match(offered.stdout, /only after a yes, .* --fallback git\n/);
  assert.ok(!has(git.outside, "window"));
  const open = install(git, broken("git"), "--brain", git.folder, "--fallback", "git");
  assert.equal(open.status, 3);
  assert.ok(has(git.outside, "window"));
  writeFileSync(join(git.outside, "apple"), "");
  assert.equal(install(git, broken("git"), "--brain", git.folder, "--fallback", "git").status, 0);
  assert.equal(readFileSync(join(git.root, "state/git"), "utf8"), `fallback ${git.outside}/usr/bin/git`);
  assert.match(install(git, broken("git")).stdout, /Git: already here/);

  const by = account();
  assert.match(shown(install(by, broken("gh")))[1], /You can install GitHub CLI by hand from https:\/\/cli\.github\.com/);
  if (process.arch !== "arm64") return;
  const brewed = account({ brew: true });
  assert.match(shown(install(brewed, broken("gh")))[1], /with Homebrew, which is already on this computer/);
  assert.equal(install(brewed, broken("gh"), "--brain", brewed.folder, "--fallback", "gh").status, 0);
  assert.match(readFileSync(join(brewed.root, "bin/gh"), "utf8"), /outside\/opt\/homebrew\/bin\/gh/);
});

test("a brain whose commits aren't scanned is never called ready, and another Git is offered", () => {
  const me = account();
  writeFileSync(join(me.home, "no-scan"), "");
  const stopped = install(me, script());
  assert.equal(stopped.status, 1);
  assert.match(shown(stopped)[0], /the check that keeps secret keys out of your brain doesn't run\. Your brain isn't ready yet\./);
  assert.match(shown(stopped)[1], /Apple's own developer tools/);
  assert.deepEqual(readdirSync(me.folder), []);
});

test("an older macOS is refused with nothing installed", () => {
  const me = account({ macos: "13.4.1" });
  const refused = install(me, script());
  assert.equal(refused.status, 5);
  assert.equal(shown(refused)[0], "This needs macOS 13.5 or later, and this computer has macOS 13.4.1. Nothing was installed.");
  assert.ok(!existsSync(me.root));
  assert.equal(install(account({ macos: "13.5" }), script()).status, 0);
});

test("a tool the user had is still the one found by its name, and Apple's stand-ins for Git and Python don't count", () => {
  for (const apple of [true, false]) {
    const me = account({ apple });
    assert.equal(install(me, script()).status, 0);
    const lines = readFileSync(join(me.root, "path.sh"), "utf8").replace("/usr/bin/xcode-select", `"${me.outside}/usr/bin/xcode-select"`);
    writeFileSync(join(me.root, "path.sh"), lines);
    program(join(me.home, "own/gh"), "echo mine");
    const ours = join(me.root, "bin");
    for (const shell of ["/bin/zsh", "/bin/bash"]) {
      const found = spawnSync(shell, ["-c", `. "${join(me.home, ".zprofile")}"; . "${join(me.home, ".zshrc")}"; echo "$PATH"; command -v gh git brain`], { env: { ...me.env, PATH: `${join(me.home, "own")}:/usr/bin:/bin` }, encoding: "utf8" }).stdout.trim().split("\n");
      assert.equal(found[0], apple ? `${join(me.home, "own")}:/usr/bin:/bin:${ours}` : `${join(me.home, "own")}:${ours}:/usr/bin:/bin`);
      assert.deepEqual(found.slice(1), [join(me.home, "own/gh"), apple ? "/usr/bin/git" : join(ours, "git"), join(ours, "brain")]);
    }
  }
});

function onGithub(me, name, files) {
  const copy = join(me.home, "github", name);
  mkdirSync(copy, { recursive: true });
  for (const [file, text] of Object.entries(files)) writeFileSync(join(copy, file), text);
  const git = (...args) => assert.equal(spawnSync("/usr/bin/git", ["-C", copy, "-c", "user.name=Other Computer", "-c", "user.email=other@people.example", ...args], { env: me.env }).status, 0);
  git("init", "-q");
  git("add", "--all");
  git("commit", "-q", "-m", "a brain");
}
const settingIn = (me, key, folder = me.folder) => spawnSync("/usr/bin/git", ["-C", folder, "config", "--local", key], { env: me.env, encoding: "utf8" }).stdout.trim();

test("on a second computer the brain comes from GitHub: a sign-in, which one it is, its Git name, the upgrade, and no new brain (install.md §6.1)", () => {
  const me = account();
  const file = script();
  onGithub(me, "ada/brain", { "brain.json": "{}", "note.md": "mine" });
  onGithub(me, "ada/recipes", { "soup.md": "soup" });
  const from = (name) => install(me, file, "--brain", me.folder, "--from", name);
  const out = from("github");
  assert.equal(out.status, 3, out.stdout + out.stderr);
  assert.match(shown(out)[0], /^The tools are ready\. .*sign in there now/);
  assert.match(out.stdout, /auth login --hostname github\.com --git-protocol https --web.*auth setup-git, then: .*--language en --from github\n/);
  writeFileSync(join(me.home, "signed-in"), "");
  const which = from("github");
  assert.equal(which.status, 3);
  assert.match(which.stdout, /repo list --visibility private --limit 200.* --from <owner>\/<name>\n/);
  assert.deepEqual(readdirSync(me.folder), []);

  const wrong = from("ada/recipes");
  assert.equal(wrong.status, 1);
  assert.equal(shown(wrong)[0], "ada/recipes isn't a brain, so nothing was put in this folder. Which one is yours?");
  assert.match(shown(from("ada/none"))[0], /^ada\/none couldn't be brought from GitHub/);
  assert.deepEqual(readdirSync(me.folder), []);

  const here = from("ada/brain");
  assert.equal(here.status, 0, here.stdout + here.stderr);
  assert.deepEqual(shown(here), ["Your brain is ready on this computer.", "Open a new chat in this same folder and say hello."]);
  assert.match(here.stdout, /leave the schedule off/);
  assert.deepEqual(readdirSync(me.folder).sort(), [".git", "brain.json", "note.md"], "no log line and no new brain");
  assert.equal(settingIn(me, "user.email"), "you@brain.example");
  assert.equal(readFileSync(join(me.folder, ".git/upgraded-as"), "utf8").trim(), settingIn(me, "user.name"), "named before the upgrade");
  assert.ok(!has(me.home, ".gitconfig"));
  for (const bad of ["brain", "-x/y", "a/b/c", "a/b;ls"]) assert.equal(from(bad).status, 2, bad);
  assert.equal(install(me, file, "--tools-only", "--from", "github").status, 2);
});

test("a name or an address Git already has is never changed in a brain that comes from GitHub or was cloned by hand", () => {
  const me = account();
  writeFileSync(join(me.home, "signed-in"), "");
  writeFileSync(join(me.home, ".gitconfig"), "[user]\n\tname = Ada Example\n");
  onGithub(me, "ada/brain", { "brain.json": "{}" });
  const file = script();
  assert.equal(install(me, file, "--brain", me.folder, "--from", "ada/brain").status, 0);
  assert.deepEqual([settingIn(me, "user.name"), settingIn(me, "user.email")], ["", "you@brain.example"], "each one is looked at alone");
  assert.equal(readFileSync(join(me.home, ".gitconfig"), "utf8"), "[user]\n\tname = Ada Example\n");

  const byHand = join(me.home, "github/ada/brain");
  assert.equal(spawnSync("/usr/bin/git", ["-C", byHand, "config", "user.email", "ada@people.example"], { env: me.env }).status, 0);
  assert.equal(install(me, file, "--brain", byHand, "--from", "github").status, 0);
  assert.deepEqual([settingIn(me, "user.email", byHand), readFileSync(join(byHand, ".git/upgraded-as"), "utf8")], ["ada@people.example", "Ada Example\n"]);

  writeFileSync(join(me.folder, "needs-you"), "");
  const waits = install(me, file, "--brain", me.folder, "--from", "github");
  assert.equal(waits.status, 1);
  assert.match(shown(waits)[0], /it isn't ready yet/);
});

test("a script cut in the middle of its download does nothing", () => {
  const me = account();
  const whole = readFileSync(script(), "utf8");
  for (const part of [0.3, 0.6, 0.9, 0.999]) {
    const file = join(work, "cut.sh");
    writeFileSync(file, whole.slice(0, Math.floor(whole.length * part)));
    install(me, file);
    assert.ok(!existsSync(me.root), String(part));
  }
});

test("a restart is named only when the program doesn't start as the app would start it", () => {
  const { me, file } = installed();
  assert.equal(shown(install(me, file)).length, 2);
  writeFileSync(join(me.home, "needs-a-restart"), "");
  assert.deepEqual(shown(install(me, file)), ["Your brain is ready on this computer.", "Open a new chat in this same folder and say hello.", "Close the app and open it again first."]);
  rmSync(join(me.home, "needs-a-restart"));
});

test("what is in the way when the brain is moved into the folder is named and never replaced", () => {
  const { me, file } = installed();
  mkdirSync(join(me.folder, ".brain-setup/brain"), { recursive: true });
  writeFileSync(join(me.folder, ".brain-setup/ready"), "");
  writeFileSync(join(me.folder, ".brain-setup/brain/log.txt"), "ours");
  const stopped = install(me, file);
  assert.equal(stopped.status, 1);
  assert.match(shown(stopped)[0], /log\.txt is already in the folder, and I won't replace it/);
  assert.match(readFileSync(join(me.folder, "log.txt"), "utf8"), /^step=started/);
  rmSync(join(me.folder, ".brain-setup"), { recursive: true });
});

test("a brain already in a protected folder isn't moved, and goes on", () => {
  const { me, file } = installed();
  mkdirSync(join(me.home, "Documents"));
  const old = join(me.home, "Documents/Brain");
  renameSync(me.folder, old);
  assert.equal(shown(install({ ...me, folder: old }, file))[0], "Your brain is ready on this computer.");
  renameSync(old, me.folder);
});

test("an update fetches the script of that version, installs it again and touches no brain", () => {
  const { me } = installed();
  const next = join(work, "releases/download/v2.0.0");
  mkdirSync(next, { recursive: true });
  writeFileSync(join(next, "install-macos.sh"), installerText("macos", { brain: { ...brain, version: "2.0.0" }, names, pins: standIns }));
  const before = readdirSync(me.folder);
  const line = installLine("2.0.0", { ...me.env, BRAIN_INSTALL_SCRIPT: join(me.root, "install.sh") });
  assert.equal(line, `/bin/bash "$HOME/Library/Application Support/${NAME}/install.sh" --update 2.0.0`);
  const updated = spawnSync("/bin/sh", ["-c", line], { cwd: me.folder, env: me.env, encoding: "utf8" });
  assert.equal(updated.status, 0, updated.stdout + updated.stderr);
  assert.deepEqual(shown(updated), ["Your brain's program is up to date on this computer: version 2.0.0."]);
  assert.match(updated.stdout, /Node: already here[\s\S]*brain 2\.0\.0: downloading/);
  assert.deepEqual(readdirSync(me.folder), before);
  assert.match(shown(install(me, join(me.root, "install.sh"), "--update", "9.0.0"))[0], /brain couldn't be installed: the download didn't finish/);
});

test("a brain cloned or copied by hand gets its check for keys from the first text too, and one that can't have it is never called ready (install.md §6.2)", () => {
  const me = account();
  const file = script();
  onGithub(me, "ada/brain", { "brain.json": "{}" });
  const copy = join(me.home, "github/ada/brain");
  const hook = join(copy, ".git/hooks/pre-commit");
  rmSync(hook, { force: true });
  const again = () => install({ ...me, folder: copy }, file);
  const repaired = again();
  assert.equal(repaired.status, 0, repaired.stdout + repaired.stderr);
  assert.equal(shown(repaired)[0], "Your brain is ready on this computer.");
  assert.equal(readFileSync(hook, "utf8"), HOOK);
  const upgrades = () => readFileSync(join(copy, ".git/upgraded-as"), "utf8").trim().split("\n").length;
  assert.equal(upgrades(), 1);
  assert.equal(again().status, 0);
  assert.equal(upgrades(), 1, "a brain with its check is left as it is");

  for (const [lines, from] of [["echo mine", []], ["echo mine", ["--from", "github"]], ['npm test\n# brain secrets scan --brain "." || exit 1', []], [SECRET_SCAN_HOOK.replace("  brain secrets scan", "  # brain secrets scan"), []]]) {
    program(hook, lines);
    const stopped = install({ ...me, folder: copy }, file, "--brain", copy, ...from);
    assert.equal(stopped.status, 1, stopped.stdout);
    assert.deepEqual(shown(stopped), ["Your brain is on this computer, but it isn't ready yet: the check that keeps secret keys out of it isn't on in this folder."]);
    assert.match(stopped.stdout, /upgrade --brain .* only after a yes\..* When it is on, run: /);
  }
  program(hook, 'echo mine\nbrain secrets scan --brain "." || exit 1');
  assert.equal(again().status, 0, "the user's own hook with the line counts");
  mkdirSync(join(me.home, "hooks"));
  renameSync(hook, join(me.home, "hooks/pre-commit"));
  assert.equal(spawnSync("/usr/bin/git", ["-C", copy, "config", "core.hooksPath", join(me.home, "hooks")], { env: me.env }).status, 0);
  assert.equal(again().status, 0, "and so does one in a folder of hooks");

  const outsideGit = join(me.home, "plain");
  mkdirSync(outsideGit);
  writeFileSync(join(outsideGit, "brain.json"), "{}");
  writeFileSync(join(me.home, ".gitconfig"), "[user]\n\tname = Ada Example\n\temail = ada@people.example\n");
  const plain = install({ ...me, folder: outsideGit }, file);
  assert.equal(plain.status, 1);
  assert.match(shown(plain)[0], /isn't ready yet/);
});

test("uninstalling keeps every byte the user has in the two shell files (install.md §9)", () => {
  const me = account();
  const file = script();
  const mine = Buffer.from([...Buffer.from("alias one=ls\n"), 0, 0xff, ...Buffer.from("odd\n\nalias two=ls\n")]);
  writeFileSync(join(me.home, ".zshrc"), mine);
  assert.equal(install(me, file, "--tools-only").status, 0);
  assert.equal(install(me, file, "--tools-only").status, 0);
  const added = readFileSync(join(me.home, ".zshrc"));
  assert.deepEqual(added.subarray(0, mine.length), mine);
  assert.equal(added.subarray(mine.length).toString().trimEnd().split("\n").length, 1, "one line, added once");
  assert.equal(install(me, join(me.root, "install.sh"), "--uninstall").status, 0);
  assert.deepEqual(readFileSync(join(me.home, ".zshrc")), mine);
});

test("uninstalling stops and removes the scheduled entry that starts our brain, and no other (install.md §9)", () => {
  const me = account();
  assert.equal(install(me, script(), "--tools-only").status, 0);
  const agents = join(me.home, "Library/LaunchAgents");
  mkdirSync(agents);
  const entry = (label, ...starts) => writeFileSync(join(agents, `${label}.plist`), `<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0">\n<dict>\n  <key>Label</key>\n  <string>${label}</string>\n  <key>ProgramArguments</key>\n  <array>\n${starts.map((part) => `    <string>${part}</string>\n`).join("")}  </array>\n</dict>\n</plist>\n`);
  entry("a.brain.run-due", join(me.root, "bin/brain"), "run-due");
  entry("a.brain.by-npm", "/usr/local/bin/brain", "run-due");
  entry("someone.else", "/bin/echo", join(me.root, "bin/brain"));
  const gone = install(me, join(me.root, "install.sh"), "--uninstall");
  assert.equal(shown(gone)[1], "This computer no longer does your brain's scheduled work, which used these tools.");
  assert.deepEqual(readdirSync(agents).sort(), ["a.brain.by-npm.plist", "someone.else.plist"]);
  assert.equal(readFileSync(join(me.outside, "launchctl"), "utf8"), `bootout gui/${process.getuid()}/a.brain.run-due\n`);
});

test("going back to a version from before the scripts takes that package from npm, and the next run comes forward again (install.md §8)", () => {
  const me = account();
  const file = script();
  assert.equal(install(me, file).status, 0);
  const older = join(me.home, "older/package");
  mkdirSync(join(older, "bin"), { recursive: true });
  writeFileSync(join(older, "package.json"), '{"type":"module"}');
  writeFileSync(join(older, "bin/brain.js"), 'console.log("0.24.0");\n');
  assert.equal(spawnSync("tar", ["-czf", join(me.home, "older.tgz"), "-C", join(me.home, "older"), "package"]).status, 0);
  const version = () => spawnSync(join(me.root, "bin/brain"), ["--version"], { env: me.env, encoding: "utf8" }).stdout.trim();
  const line = installLine("0.24.0", { ...me.env, BRAIN_INSTALL_SCRIPT: join(me.root, "install.sh") });
  const back = spawnSync("/bin/sh", ["-c", line], { cwd: me.folder, env: me.env, encoding: "utf8" });
  assert.equal(back.status, 0, back.stdout + back.stderr);
  assert.deepEqual(shown(back), ["This computer has version 0.24.0 of your brain's program again."]);
  assert.equal(readFileSync(join(me.home, "packed"), "utf8"), "ultimate-brain@0.24.0\n");
  assert.equal(version(), "0.24.0");
  assert.ok(!has(me.root, "downloads") && !has(me.root, "running"));
  assert.match(shown(install(me, join(me.root, "install.sh"), "--update", "0.25.0-rc.1"))[0], /the download didn't finish/, "a candidate has its script");
  assert.equal(install(me, join(me.root, "install.sh"), "--update", "0.24.0; ls").status, 2);
  assert.equal(install(me, file).status, 0);
  assert.equal(version(), "1.0.0");
  rmSync(join(me.home, "older.tgz"));
  const lost = install(me, join(me.root, "install.sh"), "--update", "0.24.0");
  assert.equal(lost.status, 1);
  assert.match(shown(lost)[0], /brain couldn't be installed: the download didn't finish/);
  assert.equal(version(), "1.0.0", "a failed step back leaves the version that was there");
});

test("the GitHub sign-in that would point to a tool that is gone is named on uninstalling, with its command", () => {
  const { me } = installed();
  writeFileSync(join(me.home, ".gitconfig"), `[credential "https://github.com"]\n\thelper = \n\thelper = !'${me.root}/gh/bin/gh' auth git-credential\n`);
  mkdirSync(join(me.home, ".local/state/gh"), { recursive: true });
  const lines = shown(install(me, join(me.root, "install.sh"), "--uninstall"));
  assert.match(lines[1], /~\/\.local\/state\/gh/);
  assert.match(lines[2], /git config --global --unset-all credential\.https:\/\/github\.com\.helper$/);
});

test("the trial hides every Xcode the computer has, by its real name and wherever the selected one is (install.md §10)", () => {
  const applications = join(work, "Applications");
  const elsewhere = join(work, "Elsewhere", "Tools.app", "Contents", "Developer");
  for (const app of ["Xcode_16.4.app", "Xcode-beta.app", "Notes.app"]) mkdirSync(join(applications, app, "Contents", "Developer"), { recursive: true });
  mkdirSync(elsewhere, { recursive: true });
  symlinkSync(join(applications, "Xcode_16.4.app"), join(applications, "Xcode.app"));
  assert.deepEqual(xcodesIn(applications).sort(), ["Xcode-beta.app", "Xcode.app", "Xcode_16.4.app"].map((app) => join(applications, app)));
  const reads = (hidden, folder) => spawnSync("/usr/bin/sandbox-exec", ["-p", hiding(hidden, work), "/bin/ls", folder], { encoding: "utf8" }).status === 0;
  const inside = (app) => join(applications, app, "Contents", "Developer");
  assert.equal(reads([join(applications, "Xcode.app")], inside("Xcode_16.4.app")), true, "hiding the link leaves the real one in view");
  for (const folder of [...["Xcode.app", "Xcode_16.4.app", "Xcode-beta.app"].map(inside), elsewhere]) assert.equal(reads(xcodesIn(applications, elsewhere), folder), false, folder);
  assert.equal(reads(xcodesIn(applications, elsewhere), inside("Notes.app")), true);
});
