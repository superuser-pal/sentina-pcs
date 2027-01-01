import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { appendFile, chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { backUp, backupFacts, copyNow } from "../src/lib/backup.ts";
import { branchCheck } from "../src/lib/branch.ts";
import { editsSwitch } from "../src/lib/edits-switch.ts";
import { backupLine } from "../src/lib/private-copy.ts";
import { installSecretScanHook } from "../src/lib/secret-scan.ts";
import { addGithubCopy, GITHUB_ADDRESS } from "./github-copy.ts";
import { brain, initCopy } from "./helpers.ts";

const exec = promisify(execFile);
const EMPTY_GLOBAL = join(await mkdtemp(join(tmpdir(), "no-copy-gitconfig-")), "gitconfig");
await writeFile(EMPTY_GLOBAL, "");
process.env.GIT_CONFIG_GLOBAL = EMPTY_GLOBAL;
process.env.GIT_CONFIG_NOSYSTEM = "1";

const NOW = "2027-01-10T09:00:00Z";
const BY_CHOICE = 'Not backed up: your brain is only on this computer, as you chose. Say "fix my backup".';

interface Made { home: string; target: string }
const git = async (cwd: string, ...args: string[]) => (await exec("git", args, { cwd })).stdout.trim();

async function newBrain(context: TestContext, folder = "brain"): Promise<Made> {
  const home = await realpath(await mkdtemp(join(tmpdir(), "no-copy-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const target = join(home, folder);
  await mkdir(join(target, ".."), { recursive: true });
  assert.equal((await initCopy(target, { now: NOW })).code, 0);
  await git(target, "init", "-q", "-b", "main");
  await git(target, "config", "user.name", "Test Owner");
  await git(target, "config", "user.email", "owner@example.test");
  await installSecretScanHook(target, false);
  await save(target, "the start");
  return { home, target };
}

async function save(target: string, message: string): Promise<void> {
  await git(target, "add", "-A");
  await git(target, "commit", "-q", "--no-verify", "--allow-empty", "-m", message);
}

let minute = 0;
async function step({ home, target }: Made, ...pairs: string[]): Promise<void> {
  minute += 1;
  const made = await brain(["log", "setup", "-", ...pairs, "--brain", target, "--now", new Date(Date.parse(NOW) + minute * 60_000).toISOString().replace(".000Z", "Z"), "--json"], home);
  assert.equal(made.code, 0, made.stdout);
}

async function read({ home, target }: Made) {
  const { code, json, stdout } = await brain(["status", "--brain", target, "--json"], home);
  assert.equal(code, 0, stdout);
  return json.data;
}

const configure = async (target: string, change: (config: any) => void) => {
  const path = join(target, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  change(config);
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
};

async function mapInNotion(made: Made): Promise<void> {
  const { home, target } = made;
  await appendFile(join(target, "AGENTS.md"), "\nLanguage: English\n");
  const input = join(home, "notes.json");
  await writeFile(input, JSON.stringify({ notes: [{ type: "person", id: "per-4k7m2q9x", title: "Test Owner", frontmatter: { summary: "The owner." }, body: "The owner.\n" }] }));
  assert.equal((await brain(["note", "new", "--input", input, "--brain", target, "--now", NOW, "--json"])).code, 0);
  await configure(target, (config) => {
    config.owner.person = "per-4k7m2q9x";
    for (const [index, key] of ["areas", "projects", "meetings", "people", "inbox", "orgs", "documents"].entries()) config.notion.databases[key] = `b1000000-0000-4000-8000-00000000000${index + 1}`;
    config.notion.tasks.database = "b1000000-0000-4000-8000-000000000020";
  });
  for (const pairs of [["step=started", "result=done"], ["step=prerequisites", "result=done"], ["step=map", "result=done", "from=told", "areas=1", "projects=1", "domains=0"], ["step=notion-mcp", "result=done"], ["step=connect", "result=done", "examples=0"], ["step=map-shown", "result=done"]]) await step(made, ...pairs);
}

const copyOf = async (made: Made) => (await read(made)).backup.copy;

for (const token of ["result=done", "result=failed reason=later"]) {
  test(`setup ends with no GitHub account and no gh, the Notion token ${token} (0197 §4, setup.md §19.4)`, async (context) => {
    const made = await newBrain(context);
    const bin = join(made.home, "bin");
    await mkdir(bin);
    const called = join(made.home, "gh-was-called");
    await writeFile(join(bin, "gh"), `#!/bin/sh\ntouch '${called}'\nexit 127\n`);
    await chmod(join(bin, "gh"), 0o755);
    await writeFile(join(bin, "gh.cmd"), `@echo off\r\ntype nul > "${called}"\r\nexit /b 127\r\n`);
    const path = process.env.PATH;
    process.env.PATH = `${bin}${delimiter}${path}`;
    context.after(() => { process.env.PATH = path; });

    await mapInNotion(made);
    await step(made, "step=notion-token", ...token.split(" "));
    const asked = await read(made);
    assert.deepEqual([asked.setup.next, asked.setup.loading], ["private-copy", { held: true, why: "no-private-copy" }]);

    await step(made, "step=backup", "result=declined");
    const went = await read(made);
    assert.deepEqual([went.setup.next, went.setup.loading, went.setup.steps.find((one: any) => one.step === "private-copy").open], ["project", { held: false, why: null }, []]);
    await mkdir(join(made.home, "drop"));
    await appendFile(join(made.target, "AGENTS.md"), `\nDrop folder: ${join(made.home, "drop")}\n`);
    await step(made, "step=project", "result=done", "taken=1", "left_out=0", "unsure=0");
    await step(made, "step=answer", "result=done", "cited=pass", "used=draft");
    await step(made, "step=finished", "result=done");
    await save(made.target, "setup: finished");
    const ended = await read(made);
    assert.deepEqual([ended.setup.finished, ended.setup.next, ended.setup.required], [true, null, { done: 6, total: 6 }]);
    assert.deepEqual(ended.backup.copy, { works: false, send: false, declined: true, why: "by-choice", reason: "your brain is only on this computer, as you chose" });
    assert.deepEqual([ended.backup.worst, ended.attention.warnings.filter(({ key }: { key: string }) => key.startsWith("backup-"))], [null, []], "a choice is no warning");
    assert.deepEqual(ended.attention.off_by_choice.filter(({ key }: { key: string }) => key === "private-copy"), [{ key: "private-copy", message: "A private copy: off by your choice. Your brain is only on this computer." }]);
    assert.equal(existsSync(called), false, "nothing asked for gh");
  });
}

test("no copy by choice, one that failed, and one never made are three different things, and only GitHub's private one counts (cli/status.md)", async (context) => {
  const made = await newBrain(context, join("OneDrive", "brain"));
  const { home, target } = made;
  const why = async () => { const { works, why, reason } = await copyOf(made); return [works, why, reason]; };
  assert.deepEqual(await why(), [false, "not-set-up", "no backup is set up"], "a brain in a synced folder has no copy either");
  await step(made, "step=backup", "result=failed", "reason=gh-signed-out");
  assert.deepEqual(await why(), [false, "failed", "no backup is set up"]);
  await step(made, "step=backup", "result=declined");
  assert.deepEqual(await why(), [false, "by-choice", "your brain is only on this computer, as you chose"]);

  const disk = join(home, "disk.git");
  await git(home, "init", "-q", "--bare", "-b", "main", disk);
  const elsewhere = [false, "not-github", "only a private copy on GitHub counts, and I can't tell that yours is one"];
  await git(target, "remote", "add", "origin", disk);
  await git(target, "push", "-q", "-u", "origin", "main");
  assert.deepEqual(await why(), elsewhere, "a folder");
  await step(made, "step=backup", "result=done");
  assert.deepEqual(await why(), elsewhere, "a folder never counts, whatever the line says");
  await git(target, "remote", "set-url", "origin", "git@work-alias:example/brain.git");
  assert.deepEqual(await why(), elsewhere, "an SSH alias nobody checked: the done was of the folder");
  await step(made, "step=backup", "result=done");
  assert.deepEqual(await why(), [true, null, null], "an SSH alias that the session asked GitHub about");
  await git(target, "remote", "set-url", "origin", "git@gitlab.example:example/brain.git");
  assert.deepEqual(await why(), elsewhere, "the origin moved after the check");

  await git(target, "remote", "set-url", "origin", GITHUB_ADDRESS);
  assert.deepEqual(await why(), [true, null, null]);
  await step(made, "step=backup", "result=failed", "reason=remote-public");
  assert.deepEqual(await why(), [false, "public", "anyone can open your copy on GitHub right now"]);
  await step(made, "step=backup", "result=failed", "reason=push-failed");
  assert.deepEqual(await why(), [false, "failed", "the last time I checked your copy, it didn't work"]);
});

test("another host counts only once the session checked it, and a github.com address made before 0.25.0 needs no line (cli/status.md)", async (context) => {
  const made = await newBrain(context);
  const folder = join(made.home, "copy.git");
  await addGithubCopy(made.target, folder);
  await git(made.target, "push", "-q", "-u", "origin", "main");
  for (const address of [GITHUB_ADDRESS, "git@github.com:example/brain.git", "ssh://git@github.com/example/brain.git", "ssh://git@ssh.github.com:443/example/brain.git", "https://someone@github.com/example/brain"]) {
    await git(made.target, "remote", "set-url", "origin", address);
    assert.equal((await copyOf(made)).works, true, address);
  }
  for (const address of ["https://gitlab.example/example/brain.git", "https://github.com.example/a/brain.git", "https://example.test/github.com/brain.git", "C:\\copies\\brain.git", "file:///copies/github.com/brain.git", "//server/share/brain.git"]) {
    await git(made.target, "remote", "set-url", "origin", address);
    assert.equal((await copyOf(made)).why, "not-github", address);
  }
});

test("each run ends with the line while there is no copy, in both languages, and no push is tried (setup.md §15.1)", async (context) => {
  const made = await newBrain(context);
  await step(made, "step=backup", "result=declined");
  for (const push of ["auto", "remind"] as const) assert.deepEqual(await backUp(made.target, push, new Date(NOW)), { state: "failed", reason: "your brain is only on this computer, as you chose" }, push);
  assert.equal(existsSync(join(made.target, "_runs", "push.json")), false);

  await git(made.target, "config", "core.hooksPath", join(made.home, "no-hooks-so-the-commit-needs-no-installed-brain"));
  const upgraded = async () => {
    await rm(join(made.target, ".agents", "skills", "brain-query", "SKILL.md"));
    await save(made.target, "drift");
    const run = await brain(["upgrade", "--brain", made.target, "--now", NOW, "--json"], made.home);
    return run.json.warnings.find(({ code }: { code: string }) => code === "PUSH_SKIPPED")?.message;
  };
  assert.equal(await upgraded(), BY_CHOICE);
  await configure(made.target, (config) => { config.settings = { ...config.settings, language: "es" }; });
  assert.equal(await upgraded(), "Sin copia de seguridad: tu cerebro está solo en este equipo, como elegiste. Di «arregla mi copia de seguridad».");
  assert.equal((await copyOf(made)).reason, "tu cerebro está solo en este equipo, como elegiste");
});

test("the copy made later holds the whole history, and the line ends (0197 §4)", async (context) => {
  const made = await newBrain(context);
  await step(made, "step=backup", "result=declined");
  for (const day of ["one", "two", "three"]) await save(made.target, day);
  const folder = join(made.home, "copy.git");
  await addGithubCopy(made.target, folder);
  await git(made.target, "push", "-q", "-u", "origin", "main");
  await step(made, "step=backup", "result=done");
  await save(made.target, "setup: private copy");
  assert.deepEqual(await backUp(made.target, "auto", new Date(NOW)), { state: "done", reason: null });
  const history = (folderOf: string) => git(folderOf, "log", "--format=%H %s", "main");
  assert.equal(await history(folder), await history(made.target));
  assert.match(await history(folder), /the start$/);
  const { copy, ahead } = (await read(made)).backup;
  assert.deepEqual([copy, ahead], [{ works: true, send: true, declined: false, why: null, reason: null }, 0]);
});

const TELLS = { public: "anyone can open your copy on GitHub right now", other: "only a private copy on GitHub counts, and I can't tell that yours is one", failed: "the last time I checked your copy, it didn't work", none: "no backup is set up", chosen: "your brain is only on this computer, as you chose" };
const CHECKS = ["none", "done", "remote-public", "remote-failed", "push-failed", "gh-signed-out", "gh-missing"];

function expectedOf(place: string, checks: readonly string[]) {
  const check = checks.filter((one) => one !== "declined" && one !== "none").at(-1);
  const declined = checks.filter((one) => one !== "none").at(-1) === "declined";
  const failed = check !== undefined && check !== "done";
  if (place === "no origin") return { declined, works: false, send: false, why: declined ? "by-choice" : failed ? "failed" : "not-set-up", reason: declined ? TELLS.chosen : TELLS.none };
  const isPublic = check === "remote-public";
  if (isPublic) return { declined, works: false, send: false, why: "public", reason: TELLS.public };
  if (place !== "GitHub" && !(place === "GitLab" && check === "done")) return { declined, works: false, send: true, why: "not-github", reason: TELLS.other };
  return { declined, works: !failed, send: true, why: failed ? "failed" : null, reason: failed ? TELLS.failed : null };
}

test("a no never makes a copy count, in any order of checks and noes, wherever the copy is and with reminders (0197 §4, cli/status.md)", async (context) => {
  const made = await newBrain(context);
  const { home, target } = made;
  await configure(target, (config) => { config.settings = { ...config.settings, notion_edits: true }; config.notion.shared = false; });
  await save(target, "settings");
  const folder = join(home, "copy.git");
  await addGithubCopy(target, folder);
  await git(target, "push", "-q", "-u", "origin", "main");
  await git(target, "commit", "-q", "--no-verify", "--allow-empty", "-m", "one that waits");
  const places = { GitHub: GITHUB_ADDRESS, folder, GitLab: "git@gitlab.example:example/brain.git", "no origin": null };
  const log = join(target, "log", "2027-01.md");
  const started = await readFile(log, "utf8").catch(() => "");
  for (const [place, address] of Object.entries(places)) {
    if (address === null) await git(target, "config", "--unset", "remote.origin.url");
    else await git(target, "config", "remote.origin.url", address);
    const mark = place === "GitLab" ? ` address=${createHash("sha256").update(address!).digest("hex").slice(0, 16)}` : "";
    for (const check of CHECKS) for (const order of [[check], [check, "declined"], ["declined", check], ["done", check, "declined"], [check, "declined", "done"], [check, "declined", "declined"]]) {
      const lines = order.filter((one) => one !== "none").map((one, n) => `- 2027-01-10T10:0${n}:00Z setup - "" step=backup result=${one === "done" ? `done${mark}` : one === "declined" ? one : `failed reason=${one}`}\n`);
      await writeFile(log, `${started}${lines.join("")}`);
      const name = `${place}: ${order.join(", ")}`;
      const expected = expectedOf(place, order);
      const copy = (await copyNow(target))!;
      assert.deepEqual(copy, expected, name);
      assert.equal((await editsSwitch({ root: target, config: { settings: { notion_edits: true }, notion: { shared: false } } })).on, expected.works, name);
      const { ahead } = (await backupFacts(target, (await branchCheck(target)).branch))!;
      const facts = { working: "main", uncommitted: 0, upstream: null, ahead, push_failed: null, unreadable: [] };
      const told = expected.reason === null ? null : `Not backed up: ${expected.reason}. Say "fix my backup".`;
      assert.equal(backupLine(facts, copy, true, "auto"), told, name);
      assert.equal(backupLine(facts, copy, true, "remind"), told ?? "1 change not backed up yet (Back up after each run: remind me).", name);
      assert.deepEqual(await backUp(target, "remind", new Date(NOW)), expected.works ? { state: "remind", reason: null } : { state: "failed", reason: expected.reason }, name);
    }
  }
});

test("going on without a copy that is public or gone frees what waited, and the warning, the line and the questions stay (setup.md §19.4)", async (context) => {
  for (const reason of ["remote-public", "remote-failed"]) {
    const made = await newBrain(context);
    await mapInNotion(made);
    await save(made.target, "the map");
    await addGithubCopy(made.target, join(made.home, "copy.git"));
    await git(made.target, "push", "-q", "-u", "origin", "main");
    await step(made, "step=backup", "result=failed", `reason=${reason}`);
    assert.deepEqual((await read(made)).setup.loading, { held: true, why: "no-private-copy" });
    await step(made, "step=backup", "result=declined");
    const went = await read(made);
    assert.deepEqual([went.setup.loading, went.setup.next, went.backup.copy.works], [{ held: false, why: null }, "project", false], reason);
    assert.match(went.backup.line, /^Not backed up: /);
    await step(made, "step=finished", "result=done");
    const ended = await read(made);
    assert.equal(ended.backup.worst, "backup-not-counted", reason);
    assert.equal(ended.attention.warnings.find(({ key }: { key: string }) => key === "backup-not-counted").message, ended.backup.line);
  }
});

test("upgrade gives status's answer for a copy that doesn't count, and sends nothing to one that anyone can open (cli/upgrade.md step 8)", async (context) => {
  const made = await newBrain(context);
  const { home, target } = made;
  await git(target, "config", "core.hooksPath", join(home, "no-hooks-so-the-commit-needs-no-installed-brain"));
  const folder = join(home, "disk.git");
  await git(home, "init", "-q", "--bare", "-b", "main", folder);
  await git(target, "remote", "add", "origin", folder);
  await git(target, "push", "-q", "-u", "origin", "main");
  const upgraded = async () => {
    await rm(join(target, ".agents", "skills", "brain-query", "SKILL.md"));
    await save(target, "drift");
    const { json } = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], home);
    return [json.data.pushed, json.warnings.filter(({ code }: { code: string }) => /PUSH|BACKUP/.test(code)).map(({ code, message }: { code: string; message: string }) => [code, message])];
  };
  const line = async () => (await read(made)).backup.line;
  assert.deepEqual(await upgraded(), [true, [["BACKUP_NOT_COUNTED", await line()]]]);
  await step(made, "step=backup", "result=failed", "reason=remote-public");
  const sent = await git(folder, "rev-parse", "main");
  assert.deepEqual(await upgraded(), [false, [["PUSH_SKIPPED", await line()]]]);
  assert.equal(await git(folder, "rev-parse", "main"), sent);
  assert.match(await line(), /anyone can open your copy/);
});

test("the look at the whole history finds a key that no hook read and that is gone from the file, once, and passes once allowed (cli/secrets.md §5.45.2)", async (context) => {
  const { home, target } = await newBrain(context);
  const key = ["sk", "ant", "api03", "Q7xZ".repeat(24)].join("-");
  const note = join(target, "old.md");
  await writeFile(note, `One.\n${key}\n`);
  await save(target, "with a key");
  await writeFile(note, "One.\n");
  await save(target, "without it");
  const scan = (...more: string[]) => brain(["secrets", "scan", ...more, "--brain", target, "--json"], home);
  assert.equal((await scan()).code, 0, "the staged changes hold none");
  const found = await scan("--history");
  assert.deepEqual([found.code, found.json.error.code, found.json.error.details.map(({ path, line }: { path: string; line: number }) => [path, line])], [5, "SECRET_FOUND", [["old.md", 2]]]);
  assert.match(found.json.error.message, /in your brain's history/);
  assert.ok(!found.stdout.includes(key));
  assert.equal((await brain(["secrets", "allow", found.json.error.details[0].fingerprint, "--reason", "changed where it was made", "--brain", target, "--json"], home)).code, 0);
  assert.equal((await scan("--history")).code, 0);
});

test("no Git setting of the person's hides a commit from the scan, nor changes what it names (cli/secrets.md §5.45.2)", async (context) => {
  const { home, target } = await newBrain(context);
  const keyOf = (mark: string) => ["sk", "ant", "api03", mark.repeat(24)].join("-");
  await git(target, "checkout", "-q", "--orphan", "fresh");
  await writeFile(join(target, "first ñ.md"), `One.\n${keyOf("Q7xZ")}\n`);
  await save(target, "the first commit holds a key");
  await git(target, "checkout", "-q", "-b", "side");
  await writeFile(join(target, "side.md"), "Side.\n");
  await save(target, "side");
  await git(target, "checkout", "-q", "fresh");
  await writeFile(join(target, "main.md"), "Main.\n");
  await save(target, "main");
  await git(target, "merge", "-q", "--no-ff", "--no-commit", "side");
  await writeFile(join(target, "merged.md"), `Two.\n${keyOf("W8yT")}\n`);
  await save(target, "the merge itself adds a key");
  const attributes = join(home, "attributes");
  await writeFile(attributes, "*.md -diff\n");
  const settings: ReadonlyArray<readonly [string, string]> = [
    ["log.showRoot", "false"], ["log.diffMerges", "off"], ["log.diffMerges", "combined"], ["core.attributesFile", attributes], ["core.bigFileThreshold", "1"],
    ["diff.external", "true"], ["diff.renames", "copies"], ["diff.noprefix", "true"], ["diff.mnemonicPrefix", "true"], ["diff.interHunkContext", "50"], ["diff.context", "9"],
    ["color.ui", "always"], ["color.diff", "always"], ["core.quotePath", "true"], ["diff.wsErrorHighlight", "all"], ["diff.relative", "false"], ["log.showSignature", "true"], ["log.decorate", "full"], ["format.pretty", "fuller"],
  ];
  const found = async (...more: string[]) => {
    const { json } = await brain(["secrets", "scan", ...more, "--brain", target, "--json"], home);
    return json.error?.code === "SECRET_FOUND" ? json.error.details.map(({ path, line }: { path: string; line: number }) => `${path}:${line}`).sort() : json;
  };
  const history = ["first ñ.md:2", "merged.md:2"];
  assert.deepEqual(await found("--history"), history);
  await writeFile(join(target, "staged ñ.md"), `Three.\n${keyOf("R5vK")}\n`);
  await git(target, "add", "-A");
  for (const [name, value] of settings) {
    await git(target, "config", name, value);
    assert.deepEqual(await found("--history"), history, `${name}=${value}`);
    assert.deepEqual(await found(), ["staged ñ.md:2"], `staged, ${name}=${value}`);
    await git(target, "config", "--unset", name);
  }
  await git(target, "reset", "-q", "--hard");
  const first = await git(target, "rev-list", "--max-parents=0", "HEAD");
  const clean = await git(target, "commit-tree", "-m", "clean", "4b825dc642cb6eb9a060e54bf8d69288fbee4904");
  await git(target, "replace", first, clean);
  assert.ok((await found("--history")).includes("first ñ.md:2"), "a commit put in the place of another");
});

test("no attribute hides a file from either scan, a binary mark and a filter included (cli/secrets.md §5.45.2)", async (context) => {
  const { home, target } = await newBrain(context);
  const keyOf = (mark: string) => ["sk", "ant", "api03", mark.repeat(24)].join("-");
  const found = async (...more: string[]) => {
    const { json } = await brain(["secrets", "scan", ...more, "--brain", target, "--json"], home);
    return json.error?.code === "SECRET_FOUND" ? json.error.details.map(({ path, line }: { path: string; line: number }) => `${path}:${line}`).sort() : json;
  };
  await git(target, "config", "filter.own.clean", "git stripspace");
  await git(target, "config", "diff.own.binary", "true");
  await git(target, "config", "diff.own.textconv", "true");
  const expected: string[] = [];
  for (const [n, file] of [".git/info/attributes", ".gitattributes"].entries()) {
    for (const [m, attribute] of ["-diff", "binary", "-text -diff", "filter=own diff=own"].entries()) {
      const name = `kept-${n}-${m}.md`;
      await mkdir(join(target, ".git", "info"), { recursive: true });
      await writeFile(join(target, file), `*.md ${attribute}\n`);
      await writeFile(join(target, name), `One.\n${keyOf(`Q${n}x${m}`)}\n`);
      await git(target, "add", "-A");
      assert.deepEqual(await found(), [`${name}:2`], `staged, ${file}: ${attribute}`);
      await save(target, name);
      expected.push(`${name}:2`);
      assert.deepEqual(await found("--history"), expected, `${file}: ${attribute}`);
    }
    await rm(join(target, file));
  }
  await writeFile(join(target, "picture.bin"), Buffer.concat([Buffer.from([0, 255, 10, 0]), Buffer.from(keyOf("B7nR")), Buffer.from([0, 10])]));
  await git(target, "add", "-A");
  assert.deepEqual(await found(), ["picture.bin:2"], "a file with bytes that are no text");
});
