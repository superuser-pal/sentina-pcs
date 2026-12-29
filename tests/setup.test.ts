import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { appendFile, chmod, cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { brain, fixtureCopy, initCopy, testPackageRoot } from "./helpers.ts";
import { installSecretScanHook, SECRET_SCAN_HOOK } from "../src/lib/secret-scan.ts";

const EMPTY_GLOBAL = join(await mkdtemp(join(tmpdir(), "setup-gitconfig-")), "gitconfig");
await writeFile(EMPTY_GLOBAL, "");
process.env.GIT_CONFIG_GLOBAL = EMPTY_GLOBAL;
process.env.GIT_CONFIG_NOSYSTEM = "1";

const exec = promisify(execFile);
const NOW = "2026-12-10T09:00:00Z";
const DB = (n: number) => `b1000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SET_UP = 'say "set up my brain"';

async function git(cwd: string, args: string[]): Promise<string> {
  return (await exec("git", args, { cwd })).stdout;
}

async function freshBrain(context: TestContext): Promise<{ home: string; target: string }> {
  const home = await realpath(await mkdtemp(join(tmpdir(), "brain-setup-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const target = join(home, "brain");
  const init = await initCopy(target, { now: NOW });
  assert.equal(init.code, 0, init.stderr);
  return { home, target };
}

async function editConfig(target: string, change: (config: any) => void): Promise<void> {
  const path = join(target, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  change(config);
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
}

async function connectDatabases(target: string): Promise<void> {
  await editConfig(target, (config) => {
    for (const [index, key] of ["areas", "projects", "meetings", "people", "review", "inbox", "decisions", "questions", "orgs", "documents"].entries()) {
      config.notion.databases[key] = DB(index + 1);
    }
    config.notion.tasks.database = DB(20);
  });
}

async function addOwnerPerson(target: string): Promise<void> {
  await mkdir(join(target, "knowledge", "people"), { recursive: true });
  await writeFile(join(target, "knowledge", "people", "test-owner.md"), "---\nid: per-4k7m2q9x\ntype: person\ntitle: Test Owner\nsummary: The owner of this synthetic brain.\nlifecycle: reviewed\ncreated: 2026-12-10\n---\n");
  await editConfig(target, (config) => { config.owner.person = "per-4k7m2q9x"; });
}

async function appendRules(target: string, lines: string): Promise<void> {
  const path = join(target, "AGENTS.md");
  await writeFile(path, `${await readFile(path, "utf8")}\n${lines}\n`);
}

async function logSetup(target: string, now: string, pairs: string[]): Promise<void> {
  const result = await brain(["log", "setup", "-", ...pairs, "--brain", target, "--now", now, "--json"]);
  assert.equal(result.code, 0, result.stdout);
}

async function status(target: string, home: string, withHuman = false): Promise<{ data: any; human: string }> {
  const json = await brain(["status", "--brain", target, "--json"], home);
  assert.equal(json.code, 0, json.stdout);
  if (!withHuman) return { data: json.json.data, human: "" };
  const human = await brain(["status", "--brain", target], home);
  assert.equal(human.code, 0, human.stderr);
  return { data: json.json.data, human: human.stdout };
}

test("init's human output ends with one next step: say \"set up my brain\" in the new brain (cli.md §5.1, 0078 §2)", async (context) => {
  const home = await realpath(await mkdtemp(join(tmpdir(), "brain-init-")));
  context.after(() => rm(home, { recursive: true, force: true }));
  const target = join(home, "brain");
  const result = await brain(["init", target, "--owner", "Test Owner", "--no-git", "--now", NOW], home);
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.stdout, [
    `Initialized Sentina PCS at ${target}`,
    `Next: open Claude Code or Codex in ${target} and say "set up my brain"`,
    "",
  ].join("\n"));
  assert.equal(result.stdout.includes(await realpath(await testPackageRoot())), false);
});

test("a new brain starts with Documents, Reports and Tasks on, Planning and Domains off (schema §12, 0078 §4)", async (context) => {
  const { home, target } = await freshBrain(context);
  const config = JSON.parse(await readFile(join(target, "brain.json"), "utf8"));
  assert.deepEqual(config.modules, { domains: false, orgs: true, documents: true, reports: true, tasks: true, planning: false }, "no Knowledge module since 0.16.0 (0099)");
  const { data } = await status(target, home);
  assert.deepEqual(data.modules, { domains: false, orgs: true, documents: true, reports: true, tasks: true, planning: false, factories: false });
});

test("a brain made before 0.14.0 keeps its modules: absent keys keep their old defaults, an absent block keeps every module but Domains; a knowledge key is not a module (schema §12, 0099)", async (context) => {
  const { home, target } = await freshBrain(context);
  for (const block of [
    { domains: false, knowledge: true, orgs: true, documents: false, reports: false, tasks: false, planning: false },
    { domains: false, knowledge: true, orgs: true },
  ]) {
    await editConfig(target, (config) => { config.modules = block; });
    assert.deepEqual((await status(target, home)).data.modules, { domains: false, orgs: true, documents: false, reports: false, tasks: false, planning: false, factories: false });
  }
  await editConfig(target, (config) => { delete config.modules; });
  assert.deepEqual((await status(target, home)).data.modules, { domains: false, orgs: true, documents: true, reports: true, tasks: true, planning: true, factories: false });
});

test("config accepts notion.template_version as four digits and the three setup settings as on or off (cli.md §5.3, schema §12)", async (context) => {
  const { home, target } = await freshBrain(context);
  const set = await brain(["config", "set", "notion.template_version", '"0024"', "--brain", target, "--json"], home);
  assert.equal(set.code, 0, set.stdout);
  assert.deepEqual(set.json.data, { path: "notion.template_version", previous: null, value: "0024" });
  for (const value of ['"24"', "24", '"v0024"', '"00245"', '""']) {
    const bad = await brain(["config", "set", "notion.template_version", value, "--brain", target, "--json"], home);
    assert.equal(bad.code, 4, `${value}: ${bad.stdout}`);
    assert.equal(bad.json.error.code, "INPUT_INVALID");
  }
  for (const key of ["markitdown", "gh", "schedule"]) {
    for (const value of ["on", "off"]) {
      const ok = await brain(["config", "set", `settings.${key}`, `"${value}"`, "--brain", target, "--json"], home);
      assert.equal(ok.code, 0, ok.stdout);
    }
    for (const value of ['"yes"', "true"]) {
      const bad = await brain(["config", "set", `settings.${key}`, value, "--brain", target, "--json"], home);
      assert.equal(bad.code, 4, `${key} ${value}: ${bad.stdout}`);
      assert.equal(bad.json.error.code, "INPUT_INVALID");
    }
  }
  const config = JSON.parse(await readFile(join(target, "brain.json"), "utf8"));
  assert.equal(config.notion.template_version, "0024");
  assert.equal((await status(target, home)).data.setup.template_version, "0024", "status reports a set template version as its value (setup.md §9)");
  assert.deepEqual([config.settings.markitdown, config.settings.gh, config.settings.schedule], ["off", "off", "off"]);
  const lint = await brain(["lint", "--brain", target, "--json"], home);
  assert.equal(lint.json.data.issues.filter((issue: { rule: string }) => issue.rule === "brain-config").length, 0, lint.stdout);
});

test("lint accepts an area's track list of 1 to 8 short lowercase phrases and reports anything else (schema §4)", async (context) => {
  const target = await fixtureCopy(context);
  const path = join(target, "areas", "clients.md");
  const original = await readFile(path, "utf8");
  const withTrack = (track: string) => original.replace("lifecycle: reviewed\n", `lifecycle: reviewed\ntrack: ${track}\n`);
  const schemaIssues = async () => {
    const lint = await brain(["lint", "--brain", target, "--json"]);
    return lint.json.data.issues.filter((issue: { rule: string; path: string }) => issue.rule === "schema" && issue.path === "areas/clients.md");
  };
  for (const good of ["[budget, deadlines, scope changes, risks]", "[renewals]", "[plazos de entrega, presupuesto, revisión]"]) {
    await writeFile(path, withTrack(good));
    assert.deepEqual(await schemaIssues(), [], good);
  }
  for (const bad of ["[]", "[a, b, c, d, e, f, g, h, i]", "[Budget]", "[budget, budget]", "budget", "[42]", `[${"x".repeat(41)}]`, "[\" budget\"]"]) {
    await writeFile(path, withTrack(bad));
    const issues = await schemaIssues();
    assert.equal(issues.length, 1, `${bad}: ${JSON.stringify(issues)}`);
    assert.match(issues[0].message, /track/, bad);
  }
});

test("status on a fresh brain: no check passes, nothing recorded, template version unknown, next is the install (cli/status.md §5.2)", async (context) => {
  const { home, target } = await freshBrain(context);
  const { data, human } = await status(target, home, true);
  assert.deepEqual(data.setup, {
    checks: { git_identity: false, key_scan: false, remote: false, databases: false, drop_folder: false, language: false, owner_person: false },
    recorded: { "notion-mcp": null, "minutes-prompt": null, "brain-assistant": null, seeding: null, "first-value": null, schedule: null, "notion-token": null, map: null, "map-shown": null, backup: null, project: null, answer: null },
    first_value: null,
    template_version: null,
    steps: [
      { step: "ready", done: false, at: null, earlier: false, open: ["prerequisites", "git_identity", "key_scan"] },
      { step: "map", done: false, at: null, earlier: false, open: ["map", "language", "owner_person"] },
      { step: "notion", done: false, at: null, earlier: false, open: ["notion-mcp", "databases", "connect", "map-shown"] },
      { step: "private-copy", done: false, at: null, earlier: false, open: ["remote", "backup"] },
      { step: "project", done: false, at: null, earlier: false, open: ["drop_folder", "project"] },
      { step: "answer", done: false, at: null, earlier: false, open: ["answer"] },
    ],
    required: { done: 0, total: 6 },
    next: "ready",
    finished: false,
    loading: { held: true, why: "no-map" },
    map: [],
    brought: [],
    report: null,
    drop_folder: { proposed: "~/brain-dropbox/", exists: false, default_read_by: null, others: [] },
  });
  assert.equal(human.split("\n")[0], `Setup: 0 of 6 done · next: finish the install · ${SET_UP}`);
  assert.equal(human.split("\n")[1], "Owner: Test Owner");
});

test("a brain is ready only when the pre-commit hook Git uses for it runs the check for keys, in our hook or the user's own (setup.md §5, §19.2)", async (context) => {
  const { home, target } = await freshBrain(context);
  const scanned = async (folder = target) => (await status(folder, home)).data.setup.checks.key_scan;
  assert.equal(await scanned(), false, "not in Git");
  await git(target, ["init", "-q"]);
  assert.equal(await scanned(), false, "no hook, as in a copy or a clone");
  const hook = join(target, ".git", "hooks", "pre-commit");
  await mkdir(join(target, ".git", "hooks"), { recursive: true });
  await writeFile(hook, "#!/bin/sh\nnpm test\n", { mode: 0o755 });
  assert.equal(await scanned(), false, "the user's own hook, without the line");
  await writeFile(hook, '#!/bin/sh\nnpm test\n# brain secrets scan --brain "." || exit 1\n');
  assert.equal(await scanned(), false, "the line is there, commented out");
  await writeFile(hook, SECRET_SCAN_HOOK.replace("  brain secrets scan", "  # brain secrets scan"));
  assert.equal(await scanned(), false, "our hook, whose message names the scan, with its call commented out");
  await writeFile(hook, SECRET_SCAN_HOOK);
  assert.equal(await scanned(), true, "our hook");
  await writeFile(hook, '#!/bin/sh\nnpm test\nbrain secrets scan --brain "." || exit 1\n');
  assert.equal(await scanned(), true, "the user's own hook, with the line");
  if (process.platform !== "win32") {
    await chmod(hook, 0o644);
    assert.equal(await scanned(), false, "Git doesn't run a hook that can't be executed");
    await chmod(hook, 0o755);
  }
  await mkdir(join(home, "hooks"));
  await git(target, ["config", "core.hooksPath", join(home, "hooks")]);
  assert.equal(await scanned(), false, "Git reads its hooks from another folder");
  await cp(hook, join(home, "hooks", "pre-commit"));
  assert.equal(await scanned(), true);

  const outer = join(home, "outer");
  await mkdir(outer);
  await git(outer, ["init", "-q"]);
  const inside = join(outer, "brain");
  await cp(target, inside, { recursive: true, filter: (path) => !path.endsWith(".git") });
  assert.equal(await scanned(inside), false);
  await mkdir(join(outer, ".git", "hooks"), { recursive: true });
  await cp(hook, join(outer, ".git", "hooks", "pre-commit"));
  assert.equal(await scanned(inside), true, "a brain inside a larger repository uses that one's hook");
});

test("next walks setup's six steps in order, a step is done only with all its parts, and setup ends with the answer (setup.md §19.1)", async (context) => {
  const { home, target } = await freshBrain(context);
  const expectNext = async (next: string | null, done: number, open: string[], what: string | null) => {
    const { data, human } = await status(target, home, true);
    assert.equal(data.setup.next, next);
    assert.deepEqual(data.setup.required, { done, total: 6 });
    assert.deepEqual(data.setup.steps.find((step: { step: string }) => step.step === next)?.open ?? [], open);
    assert.equal(human.split("\n")[0], `Setup: ${done} of 6 done · ${what === null ? "" : `next: ${what} · `}${SET_UP}`);
    return data.setup;
  };

  await git(target, ["init", "-q"]);
  await git(target, ["config", "user.name", "Test Owner"]);
  await expectNext("ready", 0, ["prerequisites", "git_identity", "key_scan"], "finish the install");
  await git(target, ["config", "user.email", "owner@example.test"]);
  await expectNext("ready", 0, ["prerequisites", "key_scan"], "finish the install");
  await logSetup(target, "2026-12-10T09:05:00Z", ["step=prerequisites", "result=done"]);
  await expectNext("ready", 0, ["key_scan"], "finish the install");
  await installSecretScanHook(target, false);
  await expectNext("map", 1, ["map", "language", "owner_person"], "agree your map");
  await appendRules(target, "Language: English");
  await addOwnerPerson(target);
  await expectNext("map", 1, ["map"], "agree your map");
  await logSetup(target, "2026-12-10T09:10:00Z", ["step=map", "result=done", "from=told", "areas=2", "projects=1", "domains=0"]);
  await expectNext("notion", 2, ["notion-mcp", "databases", "connect", "map-shown"], "see your map in Notion");
  await logSetup(target, "2026-12-10T09:20:00Z", ["step=notion-mcp", "result=done"]);
  await connectDatabases(target);
  await logSetup(target, "2026-12-10T09:21:00Z", ["step=connect", "result=done", "examples=15"]);
  await expectNext("notion", 2, ["map-shown"], "see your map in Notion");
  await logSetup(target, "2026-12-10T09:25:00Z", ["step=map-shown", "result=done"]);
  await expectNext("private-copy", 3, ["remote", "backup"], "keep a private copy");
  await git(target, ["remote", "add", "origin", "git@example.test:owner/brain.git"]);
  await expectNext("private-copy", 3, ["backup"], "keep a private copy");
  await logSetup(target, "2026-12-10T09:30:00Z", ["step=backup", "result=done"]);
  await expectNext("project", 4, ["drop_folder", "project"], "choose one project");
  await appendRules(target, "Drop folder: `~/Drop/brain`");
  await expectNext("project", 4, ["drop_folder", "project"], "choose one project");
  await mkdir(join(home, "Drop", "brain"), { recursive: true });
  await expectNext("project", 4, ["project"], "choose one project");
  await logSetup(target, "2026-12-10T09:45:00Z", ["step=project", "result=done", "taken=2", "left_out=4", "unsure=1"]);
  await expectNext("answer", 5, ["answer"], "use an answer");
  await logSetup(target, "2026-12-10T09:50:00Z", ["step=answer", "result=failed", "reason=answer-not-used", "cited=pass"]);
  await expectNext("answer", 5, ["answer"], "use an answer");
  await logSetup(target, "2026-12-10T09:55:00Z", ["step=answer", "result=done", "cited=pass", "used=draft"]);
  const setup = await expectNext(null, 6, [], null);
  assert.deepEqual(setup.steps.map(({ step, at, earlier }: { step: string; at: string; earlier: boolean }) => [step, at, earlier]), [
    ["ready", "2026-12-10T09:05:00Z", false], ["map", "2026-12-10T09:10:00Z", false], ["notion", "2026-12-10T09:25:00Z", false],
    ["private-copy", "2026-12-10T09:30:00Z", false], ["project", "2026-12-10T09:45:00Z", false], ["answer", "2026-12-10T09:55:00Z", false],
  ]);
  assert.deepEqual(setup.recorded, {
    "notion-mcp": "2026-12-10T09:20:00Z", "minutes-prompt": null, "brain-assistant": null, seeding: null, "first-value": null, schedule: null, "notion-token": null,
    map: "2026-12-10T09:10:00Z", "map-shown": "2026-12-10T09:25:00Z", backup: "2026-12-10T09:30:00Z", project: "2026-12-10T09:45:00Z", answer: "2026-12-10T09:55:00Z",
  });
  assert.equal(setup.finished, false, "the skill writes the finished line, status never supposes it");

  await logSetup(target, "2026-12-10T10:00:00Z", ["step=finished", "result=done"]);
  const done = await status(target, home, true);
  assert.equal(done.data.setup.finished, true);
  assert.equal(done.data.setup.report, null, "a finished line has no answer to the report's offer until the user gave one");
  await logSetup(target, "2026-12-10T10:05:00Z", ["step=finished", "result=done", "report=declined"]);
  assert.equal((await status(target, home, true)).data.setup.report, "declined", "setup.md §19.7: not offered again");
  await logSetup(target, "2026-12-10T10:10:00Z", ["step=finished", "result=done", "report=sent"]);
  assert.equal((await status(target, home, true)).data.setup.report, "sent");
  await logSetup(target, "2026-12-10T10:15:00Z", ["step=finished", "result=done", "report=maybe"]);
  assert.equal((await status(target, home, true)).data.setup.report, null, "only sent and declined are answers");
  assert.deepEqual([done.data.setup.next, done.data.setup.required], [null, { done: 6, total: 6 }]);
  assert.doesNotMatch(done.human, /^Setup:/m);
  assert.equal(done.data.backup.worst, "backup-none", "its origin was never pushed to, and setup's line no longer speaks");
});

async function brainAtFirstValue(context: TestContext): Promise<{ home: string; target: string }> {
  const { home, target } = await freshBrain(context);
  await git(target, ["init", "-q"]);
  await git(target, ["config", "user.name", "Test Owner"]);
  await git(target, ["config", "user.email", "owner@example.test"]);
  await installSecretScanHook(target, false);
  await git(target, ["remote", "add", "origin", "git@example.test:owner/brain.git"]);
  await mkdir(join(home, "drop"));
  await appendRules(target, `Drop folder: ${join(home, "drop")}\nLanguage: English`);
  await connectDatabases(target);
  await addOwnerPerson(target);
  for (const [minute, step] of ["prerequisites", "notion-mcp", "connect", "minutes-prompt", "brain-assistant", "seeding", "backup"].entries()) {
    await logSetup(target, `2026-12-10T09:0${minute}:00Z`, [`step=${step}`, "result=done", ...(step === "seeding" ? ["notes=9", "documents=3"] : [])]);
  }
  const { data } = await status(target, home);
  assert.deepEqual([data.setup.next, data.setup.required], ["answer", { done: 5, total: 6 }]);
  return { home, target };
}

test("first value is recorded only by a passing line: a result=done line with a failed or missing check is unresolved (setup.md §5, §10; cli.md §5.2)", async (context) => {
  const { home, target } = await brainAtFirstValue(context);
  const expectUnresolved = async (firstValue: unknown) => {
    const { data, human } = await status(target, home, true);
    assert.equal(data.setup.recorded["first-value"], null);
    assert.equal(data.setup.next, "answer");
    assert.deepEqual(data.setup.first_value, firstValue);
    assert.equal(human.split("\n")[0], `Setup: 5 of 6 done · next: use an answer · ${SET_UP}`);
  };

  await logSetup(target, "2026-12-10T10:00:00Z", ["step=first-value", "result=done", "tasks=pass", "report=pass", "organised=fail", "answer=pass"]);
  await expectUnresolved({ at: "2026-12-10T10:00:00Z", tasks: "pass", report: "pass", organised: "fail", answer: "pass" });
  await logSetup(target, "2026-12-10T10:05:00Z", ["step=first-value", "result=done", "tasks=pass", "report=pass", "organised=pass"]);
  await expectUnresolved({ at: "2026-12-10T10:05:00Z", tasks: "pass", report: "pass", organised: "pass", answer: null });
  await logSetup(target, "2026-12-10T10:10:00Z", ["step=first-value", "result=failed", "reason=first-value-unresolved", "tasks=pass", "report=pass", "organised=fail", "answer=unsuitable"]);
  await expectUnresolved({ at: "2026-12-10T10:10:00Z", tasks: "pass", report: "pass", organised: "fail", answer: "unsuitable" });
  await logSetup(target, "2026-12-10T10:15:00Z", ["step=first-value", "result=failed", "reason=first-value-unresolved", "tasks=pass", "report=pass", "organised=pass", "answer=pass"]);
  await expectUnresolved({ at: "2026-12-10T10:15:00Z", tasks: "pass", report: "pass", organised: "pass", answer: "pass" });
  await logSetup(target, "2026-12-10T10:20:00Z", ["step=first-value", "result=failed", "reason=first-value-unresolved", "report=pass"]);
  await expectUnresolved({ at: "2026-12-10T10:20:00Z", tasks: null, report: "pass", organised: null, answer: null });
  await logSetup(target, "2026-12-10T10:25:00Z", ["step=first-value", "result=done", "tasks=pass", "report=skip", "organised=yes", "answer=PASS"]);
  await expectUnresolved({ at: "2026-12-10T10:25:00Z", tasks: "pass", report: "fail", organised: "fail", answer: "fail" });

  await logSetup(target, "2026-12-10T10:30:00Z", ["step=first-value", "result=done", "tasks=pass", "report=pass", "organised=pass", "answer=pass"]);
  let { data, human } = await status(target, home, true);
  assert.equal(data.setup.recorded["first-value"], "2026-12-10T10:30:00Z");
  assert.equal(data.setup.next, null);
  assert.deepEqual(data.setup.first_value, { at: "2026-12-10T10:30:00Z", tasks: "pass", report: "pass", organised: "pass", answer: "pass" });
  assert.equal(human.split("\n")[0], `Setup: 6 of 6 done · ${SET_UP}`);

  await logSetup(target, "2026-12-10T10:35:00Z", ["step=first-value", "result=failed", "reason=first-value-unresolved", "tasks=fail", "report=pass", "organised=pass", "answer=pass"]);
  ({ data } = await status(target, home));
  assert.deepEqual([data.setup.recorded["first-value"], data.setup.next, data.setup.first_value.tasks], [null, "answer", "fail"]);
});

test("a tasks check skipped passes first value only while the Tasks module is off (setup.md §10)", async (context) => {
  const { home, target } = await brainAtFirstValue(context);
  await logSetup(target, "2026-12-10T10:00:00Z", ["step=first-value", "result=done", "tasks=skip", "report=pass", "organised=pass", "answer=pass"]);
  let { data } = await status(target, home);
  assert.deepEqual([data.setup.recorded["first-value"], data.setup.next, data.setup.first_value.tasks], [null, "answer", "skip"]);

  await editConfig(target, (config) => { config.modules.tasks = false; });
  ({ data } = await status(target, home));
  assert.deepEqual([data.setup.recorded["first-value"], data.setup.next, data.setup.first_value.tasks], ["2026-12-10T10:00:00Z", null, "skip"]);

  await editConfig(target, (config) => { config.modules.tasks = true; });
  ({ data } = await status(target, home));
  assert.deepEqual([data.setup.recorded["first-value"], data.setup.next], [null, "answer"]);
});

test("status reads a step's latest setup line across month files: a later failure undoes an earlier done (setup.md §4.1)", async (context) => {
  const { home, target } = await freshBrain(context);
  await logSetup(target, "2026-11-30T23:00:00Z", ["step=notion-mcp", "result=done"]);
  await logSetup(target, "2026-11-30T23:10:00Z", ["step=minutes-prompt", "result=done"]);
  await logSetup(target, "2026-12-01T08:00:00Z", ["step=notion-mcp", "result=failed", "reason=notion-unreachable"]);
  await logSetup(target, "2026-12-01T08:05:00Z", ["step=first-meeting", "result=done"]);
  const { data } = await status(target, home);
  assert.equal(data.setup.recorded["notion-mcp"], null);
  assert.equal(data.setup.recorded["minutes-prompt"], "2026-11-30T23:10:00Z");
  assert.deepEqual(data.setup.steps.find((step: { step: string }) => step.step === "notion").open, ["notion-mcp", "databases", "connect", "map-shown"]);
  await logSetup(target, "2026-12-02T08:00:00Z", ["step=notion-mcp", "result=done"]);
  assert.equal((await status(target, home)).data.setup.recorded["notion-mcp"], "2026-12-02T08:00:00Z");
});

test("the credits and meetings answers leave the count: whatever the prerequisites line says, six steps, and never the minutes prompt or the assistant (0163 §10)", async (context) => {
  const { home, target } = await freshBrain(context);
  await git(target, ["init", "-q"]);
  await git(target, ["config", "user.name", "Test Owner"]);
  await git(target, ["config", "user.email", "owner@example.test"]);
  await installSecretScanHook(target, false);
  const lines = [
    ["notion_ai=yes", "custom_agents=yes"], ["notion_ai=no", "custom_agents=no"], ["credits=yes", "meetings=notion-ai"], ["credits=yes", "meetings=paste"],
    ["credits=no", "meetings=notion-ai,files"], ["credits=no", "meetings=tool,paste"], [],
  ];
  for (const [minute, answers] of lines.entries()) {
    await logSetup(target, `2026-12-10T09:1${minute}:00Z`, ["step=prerequisites", "result=done", ...answers]);
    const { setup } = (await status(target, home)).data;
    assert.deepEqual([setup.required, setup.next], [{ done: 1, total: 6 }, "map"], answers.join(" "));
    assert.equal(setup.steps[0].earlier, answers.length > 0, "only a line with those answers is an earlier version's");
    assert.doesNotMatch(JSON.stringify(setup.steps), /minutes-prompt|brain-assistant/);
  }
});

test("the drop folder and language are read only after the rules block's end and outside HTML comments; the first Drop folder line counts (setup.md §5)", async (context) => {
  const { home, target } = await freshBrain(context);
  await mkdir(join(home, "first"));
  await mkdir(join(home, "second"));
  const path = join(target, "AGENTS.md");
  const shipped = await readFile(path, "utf8");
  const end = "<!-- ultimate-brain:rules:end -->";
  await writeFile(path, shipped.replace(end, `Drop folder: ${join(home, "first")}\nLanguage: English\n${end}`).concat(`<!--\nDrop folder: ${join(home, "first")}\nLanguage: English\n-->\n`));
  assert.deepEqual(pick((await status(target, home)).data.setup.checks), [false, false]);
  await writeFile(path, `${shipped}\nDrop folder: ${join(home, "missing")}\nDrop folder: ${join(home, "second")}\nLanguage: Español\n`);
  assert.deepEqual(pick((await status(target, home)).data.setup.checks), [false, true]);
  await writeFile(path, `${shipped}\nDrop folder: \`~/second\`\n`);
  assert.deepEqual(pick((await status(target, home)).data.setup.checks), [true, false]);
  await writeFile(join(home, "a-file"), "");
  await writeFile(path, `${shipped}\nDrop folder: ~/a-file\n`);
  assert.deepEqual(pick((await status(target, home)).data.setup.checks), [false, false]);
});

function pick(checks: Record<string, boolean>): [boolean, boolean] {
  return [checks.drop_folder!, checks.language!];
}

async function secondBrain(home: string, name: string): Promise<string> {
  const target = join(home, name);
  const init = await initCopy(target, { owner: "Second Owner", now: NOW });
  assert.equal(init.code, 0, init.stderr);
  return target;
}

async function setDefaultBrain(home: string, value: string): Promise<void> {
  await mkdir(join(home, ".config", "ultimate-brain"), { recursive: true });
  await writeFile(join(home, ".config", "ultimate-brain", "config.json"), `${JSON.stringify({ brain: value })}\n`);
}

async function scheduleBrain(home: string, label: string, brainFolder: string): Promise<void> {
  const agents = join(home, "Library", "LaunchAgents");
  await mkdir(agents, { recursive: true });
  const entry = JSON.stringify({ brain: brainFolder, job: "catch-up", times: ["07:00"], days: null, model: "sonnet", prompt: "catch up" }).replaceAll("&", "&amp;").replaceAll('"', "&quot;");
  await writeFile(join(agents, `eu.ultimate-brain.${label}.catch-up.plist`), `<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0">\n<dict>\n  <key>ultimate-brain</key>\n  <string>${entry}</string>\n</dict>\n</plist>\n`);
}

test("a first brain is proposed the default drop folder, existing or not, when no other brain reads it (CC-259)", async (context) => {
  const { home, target } = await freshBrain(context);
  await setDefaultBrain(home, target);
  await appendRules(target, "Drop folder: ~/brain-dropbox/");
  assert.deepEqual((await status(target, home)).data.setup.drop_folder, { proposed: "~/brain-dropbox/", exists: false, default_read_by: null, others: [] });
  await mkdir(join(home, "brain-dropbox"), { recursive: true });
  assert.deepEqual((await status(target, home)).data.setup.drop_folder, { proposed: "~/brain-dropbox/", exists: true, default_read_by: null, others: [] });
});

test("a second brain on the machine is proposed a drop folder named after it, never one the default brain reads (CC-259)", async (context) => {
  const { home, target: first } = await freshBrain(context);
  await mkdir(join(home, "brain-dropbox"), { recursive: true });
  await appendRules(first, "Drop folder: `~/brain-dropbox/`");
  await setDefaultBrain(home, "~/brain");
  const second = await secondBrain(home, "Client Brain");
  const others = [{ brain: first, folder: join(home, "brain-dropbox") }];
  assert.deepEqual((await status(second, home)).data.setup.drop_folder, { proposed: "~/client-brain-dropbox/", exists: false, default_read_by: first, others });
  assert.deepEqual((await status(first, home)).data.setup.drop_folder, { proposed: "~/brain-dropbox/", exists: true, default_read_by: null, others: [] });
});

test("a scheduled brain counts too, and a folder named after the new brain that another brain reads is skipped with -2 (CC-259)", async (context) => {
  const { home, target: first } = await freshBrain(context);
  await appendRules(first, "Drop folder: ~/brain-dropbox/");
  await scheduleBrain(home, "brain-1a2b3c4d", first);
  const third = await secondBrain(home, "other");
  await appendRules(third, `Drop folder: ${join(home, "client-brain-dropbox")}`);
  await scheduleBrain(home, "other-5e6f7a8b", third);
  const parent = join(home, "work");
  await mkdir(parent);
  const named = await secondBrain(parent, "brain");
  const result = (await status(named, home)).data.setup.drop_folder;
  assert.equal(result.proposed, "~/brain-2-dropbox/");
  assert.equal(result.default_read_by, first);
  assert.deepEqual(result.others.map((other: { brain: string }) => other.brain), [first, third].sort());
  const client = await secondBrain(home, "client-brain");
  assert.equal((await status(client, home)).data.setup.drop_folder.proposed, "~/client-brain-2-dropbox/");
});

test("an unreadable default brain, an invalid config or plist, and a brain without a Drop folder line add no other brain (CC-259)", async (context) => {
  const { home, target } = await freshBrain(context);
  await mkdir(join(home, ".config", "ultimate-brain"), { recursive: true });
  await writeFile(join(home, ".config", "ultimate-brain", "config.json"), "{ not json");
  await mkdir(join(home, "Library", "LaunchAgents"), { recursive: true });
  await writeFile(join(home, "Library", "LaunchAgents", "eu.ultimate-brain.x-00000000.catch-up.plist"), "<plist><key>ultimate-brain</key><string>{broken</string></plist>");
  await scheduleBrain(home, "gone-11111111", join(home, "gone"));
  const quiet = await secondBrain(home, "quiet");
  await scheduleBrain(home, "quiet-22222222", quiet);
  const result = await status(target, home);
  assert.deepEqual(result.data.setup.drop_folder, { proposed: "~/brain-dropbox/", exists: false, default_read_by: null, others: [] });
});

test("a brain scheduled on Windows counts too: the Description of each task's local copy (CC-369, cli.md §5.2)", async (context) => {
  const { home, target: first } = await freshBrain(context);
  await appendRules(first, "Drop folder: ~/brain-dropbox/");
  const tasks = join(home, "AppData", "Local", "ultimate-brain", "tasks");
  await mkdir(tasks, { recursive: true });
  const entry = JSON.stringify({ brain: first, job: "catch-up", times: ["07:30"], days: null, agent: "codex", model: "gpt-5.2-codex", prompt: "catch up unattended" }).replaceAll("&", "&amp;").replaceAll('"', "&quot;");
  await writeFile(join(tasks, "eu.ultimate-brain.brain-1a2b3c4d.catch-up.xml"), `<?xml version="1.0" encoding="UTF-16"?>\n<Task>\n  <RegistrationInfo>\n    <Description>ultimate-brain:${entry}</Description>\n  </RegistrationInfo>\n</Task>\n`);
  const second = await secondBrain(home, "client");
  const result = (await status(second, home)).data.setup.drop_folder;
  assert.deepEqual([result.proposed, result.default_read_by, result.others], ["~/client-dropbox/", first, [{ brain: first, folder: join(home, "brain-dropbox") }]]);
});

test("a schedule declined because Windows had none before 0.17.0 is not recorded, so setup offers it again (CC-369, cli.md §5.2)", async (context) => {
  const { home, target } = await freshBrain(context);
  await logSetup(target, "2026-12-10T09:55:00Z", ["step=schedule", "result=declined", "reason=schedule-unsupported"]);
  assert.equal((await status(target, home)).data.setup.recorded.schedule, null);
  await logSetup(target, "2026-12-10T10:05:00Z", ["step=schedule", "result=done"]);
  assert.equal((await status(target, home)).data.setup.recorded.schedule, "2026-12-10T10:05:00Z");
});

test("remote passes only for the brain's own repository with an origin URL, not a parent folder's (setup.md §5)", async (context) => {
  const { home, target } = await freshBrain(context);
  await git(home, ["init", "-q"]);
  await git(home, ["remote", "add", "origin", "git@example.test:owner/parent.git"]);
  assert.equal((await status(target, home)).data.setup.checks.remote, false);
  await git(target, ["init", "-q"]);
  assert.equal((await status(target, home)).data.setup.checks.remote, false);
  await git(target, ["remote", "add", "origin", "git@example.test:owner/brain.git"]);
  assert.equal((await status(target, home)).data.setup.checks.remote, true);
});

test("databases follows the modules on, and owner_person needs an existing person note (setup.md §5)", async (context) => {
  const { home, target } = await freshBrain(context);
  await connectDatabases(target);
  assert.equal((await status(target, home)).data.setup.checks.databases, true);
  await editConfig(target, (config) => { config.notion.tasks.database = ""; });
  assert.equal((await status(target, home)).data.setup.checks.databases, false);
  await editConfig(target, (config) => { config.modules.tasks = false; });
  assert.equal((await status(target, home)).data.setup.checks.databases, true);
  await editConfig(target, (config) => { config.modules.planning = true; });
  assert.equal((await status(target, home)).data.setup.checks.databases, false);
  await editConfig(target, (config) => { config.modules.planning = false; config.notion.databases.inbox = ""; });
  assert.equal((await status(target, home)).data.setup.checks.databases, false);
  await editConfig(target, (config) => { config.notion.databases.inbox = DB(1); delete config.notion.databases.review; });
  assert.equal((await status(target, home)).data.setup.checks.databases, true);

  await editConfig(target, (config) => { config.owner.person = "per-4k7m2q9x"; });
  assert.equal((await status(target, home)).data.setup.checks.owner_person, false);
  await addOwnerPerson(target);
  assert.equal((await status(target, home)).data.setup.checks.owner_person, true);
});

test("a brain connected before 0.14.0, with no setup line, is finished: no setup line in human output, template version unknown (setup.md §3, §5)", async (context) => {
  const target = await fixtureCopy(context);
  await editConfig(target, (config) => {
    config.owner.person = "per-9t2c6m4a";
    config.notion.databases.inbox = DB(1);
    config.notion.databases.documents = DB(2);
  });
  const { data, human } = await status(target, tmpdir(), true);
  assert.equal(data.setup.finished, true);
  assert.equal(data.setup.template_version, null);
  assert.equal(data.setup.checks.databases, true);
  assert.equal(data.setup.checks.owner_person, true);
  assert.equal(data.setup.checks.language, false);
  assert.equal(human.split("\n")[0], data.attention.warnings[0].message, "a warning comes first, not the setup line");

  await logSetup(target, "2026-12-10T09:00:00Z", ["step=started", "result=done"]);
  const started = await status(target, tmpdir(), true);
  assert.equal(started.data.setup.finished, true, "it had taken a meeting in before anyone asked for setup");
  assert.doesNotMatch(started.human, /^Setup:/m);
});

const INGEST = 'ingest mtg-8c4n2p7w "Acme sync" created=5 proposals=4 tasks=1';
const CATCH_UP = 'catch-up - "" inputs=2 left=0 skipped=0 waiting=1 failed=0 report=no';
const SETUP = (step: string, pairs = "result=done") => `setup - "" step=${step} ${pairs}`;

async function connectedBrain(context: TestContext, lines: readonly string[]): Promise<{ home: string; target: string }> {
  const made = await freshBrain(context);
  await connectDatabases(made.target);
  await appendLog(made.target, "2026-12", lines);
  return made;
}

async function appendLog(target: string, month: string, lines: readonly string[]): Promise<void> {
  await appendFile(join(target, "log", `${month}.md`), lines.map((line, at) => `- ${/^\d{4}-/.test(line) ? line : `${month}-11T09:0${at}:00Z ${line}`}\n`).join(""));
}

test("a brain in use before its first setup line is finished, with or without an owner, and nothing holds or asks (setup.md §5)", async (context) => {
  const small = ["notion-token", "minutes-prompt", "brain-assistant", "schedule", "first-meeting", "started"];
  const used: Array<[string, string[]]> = [
    ["no setup line, an ingest", [INGEST]],
    ["no setup line, a catch-up", [CATCH_UP]],
    ...small.map((step): [string, string[]] => [`${step} alone, after an ingest`, [INGEST, SETUP(step)]]),
    ["a declined token, after a catch-up", [CATCH_UP, SETUP("notion-token", "result=declined reason=not-owner")]],
    ["a failed check, after a catch-up", [CATCH_UP, SETUP("minutes-prompt", "result=failed reason=user-stopped")]],
    ["the log's order counts, not its dates", [`2026-12-20T09:00:00Z ${INGEST}`, `2026-12-10T09:00:00Z ${SETUP("started")}`]],
  ];
  for (const [name, lines] of used) {
    const { home, target } = await connectedBrain(context, lines);
    const { data, human } = await status(target, home, true);
    const { setup } = data;
    assert.equal(setup.checks.owner_person, false, name);
    assert.deepEqual([setup.finished, setup.next, setup.loading, setup.map, setup.brought, setup.report], [true, null, { held: false, why: null }, [], [], null], name);
    assert.doesNotMatch(human, /^Setup:/m, name);
  }

  const { home, target } = await connectedBrain(context, [SETUP("started")]);
  assert.equal((await status(target, home)).data.setup.finished, false);
  await appendLog(target, "2026-11", [INGEST]);
  assert.equal((await status(target, home)).data.setup.finished, true, "an earlier month's file comes first");
});

test("a brain in use says what waits in the first reply, and a new one doesn't yet (cli/status-line.md §5.42)", async (context) => {
  const first = async (lines: string[]) => {
    const { home, target } = await connectedBrain(context, lines);
    await mkdir(join(target, "_journal"), { recursive: true });
    await writeFile(join(target, "_journal", "write-1.json"), "{}\n");
    return (await brain(["status-line", "--session", "--brain", target], home)).stdout;
  };
  assert.match(await first([INGEST, SETUP("notion-token")]), /^Brain: recovery needed/);
  assert.equal(await first([SETUP("started"), INGEST]), "");
});

test("a new setup stays unfinished whatever it takes in, and so does a brain nobody has used, one not connected, and one whose log can't be read (setup.md §5)", async (context) => {
  const unfinished: Array<[string, string[]]> = [
    ["a new setup that has taken things in", [SETUP("started"), SETUP("prerequisites"), SETUP("map"), INGEST, CATCH_UP, SETUP("project")]],
    ["the log's order counts, not its dates", [`2026-12-20T09:00:00Z ${SETUP("started")}`, `2026-12-10T09:00:00Z ${INGEST}`]],
    ["nothing taken in, no owner", []],
    ["only a sync", ['sync-update prj-9x4t1b7e "Acme website"']],
    ["a small line and nothing taken in", [SETUP("notion-token")]],
  ];
  for (const [name, lines] of unfinished) {
    const { home, target } = await connectedBrain(context, lines);
    const { setup } = (await status(target, home)).data;
    assert.equal(setup.finished, false, name);
    assert.notEqual(setup.next, null, name);
    assert.equal(setup.loading.held, true, name);
  }

  const { home, target } = await connectedBrain(context, [INGEST, SETUP("notion-token")]);
  assert.equal((await status(target, home)).data.setup.finished, true);
  await mkdir(join(target, "log", "2026-10.md"));
  assert.equal((await status(target, home)).data.setup.finished, false, "a month that can't be read may hold an earlier setup line");
  await rm(join(target, "log", "2026-10.md"), { recursive: true });
  await editConfig(target, (config) => { config.notion.databases.inbox = ""; });
  assert.equal((await status(target, home)).data.setup.finished, false, "its databases aren't connected");
});

test("a brain in use whose owner is named stays finished once it is asked for one thing of setup (setup.md §5)", async (context) => {
  const { home, target } = await connectedBrain(context, []);
  await addOwnerPerson(target);
  assert.equal((await status(target, home)).data.setup.finished, true, "no setup line, and its owner named");
  await appendLog(target, "2026-12", [INGEST, SETUP("notion-token")]);
  assert.equal((await status(target, home)).data.setup.finished, true);
});

async function productWithMigrations(context: TestContext): Promise<string> {
  const root = await realpath(await mkdtemp(join(tmpdir(), "brain-product-")));
  context.after(() => rm(root, { recursive: true, force: true }));
  await cp(await testPackageRoot(), root, { recursive: true });
  const migrations = join(root, "notion", "migrations");
  await mkdir(migrations, { recursive: true });
  for (const name of ["0023-first.md", "0024-second.md", "0025-third.md", "README.md", "026-short.md", "0026-draft.txt"]) await writeFile(join(migrations, name), "# synthetic\n");
  return root;
}

test("upgrade names the package's Notion migrations newer than the template version, read only, dry run included (cli.md §5.15)", async (context) => {
  const product = await productWithMigrations(context);
  const { home, target } = await freshBrain(context);
  const migrations = join(product, "notion", "migrations");

  await editConfig(target, (config) => { config.notion.template_version = "0023"; });
  for (const dry of [true, false]) {
    const json = await brain(["upgrade", "--brain", target, ...(dry ? ["--dry-run"] : []), "--now", NOW, "--json"], home, product);
    assert.equal(json.code, 0, json.stdout);
    assert.deepEqual(json.json.data.notion_migrations, { template_version: "0023", newer: ["0024-second.md", "0025-third.md"] });
  }
  const human = await brain(["upgrade", "--brain", target, "--now", NOW], home, product);
  assert.equal(human.code, 0, human.stderr);
  assert.equal(human.stdout.split("\n")[1],
    `Notion: 2 migrations newer than your space: ${join(migrations, "0024-second.md")}, ${join(migrations, "0025-third.md")}. Ask your agent to apply them ("apply the Notion migrations").`);
  assert.equal(JSON.parse(await readFile(join(target, "brain.json"), "utf8")).notion.template_version, "0023");

  await editConfig(target, (config) => { config.notion.template_version = "0024"; });
  const one = await brain(["upgrade", "--brain", target, "--now", NOW], home, product);
  assert.equal(one.stdout.split("\n")[1], `Notion: 1 migration newer than your space: ${join(migrations, "0025-third.md")}. Ask your agent to apply them ("apply the Notion migrations").`);

  await editConfig(target, (config) => { config.notion.template_version = "0025"; });
  const current = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], home, product);
  assert.deepEqual(current.json.data.notion_migrations, { template_version: "0025", newer: [] });
  const currentHuman = await brain(["upgrade", "--brain", target, "--now", NOW], home, product);
  assert.equal(currentHuman.stdout.split("\n")[1], "Notion: your space has every migration (template 0025).");
});

test("upgrade with no template version reports it unknown and names no migration (cli.md §5.15, setup.md §9)", async (context) => {
  const product = await productWithMigrations(context);
  const { home, target } = await freshBrain(context);
  const json = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], home, product);
  assert.equal(json.code, 0, json.stdout);
  assert.deepEqual(json.json.data.notion_migrations, { template_version: null, newer: null });
  const human = await brain(["upgrade", "--brain", target, "--now", NOW], home, product);
  assert.equal(human.stdout.split("\n")[1],
    `Notion: template version unknown, so upgrade can't tell which migrations your space needs; ask your agent which ones apply (${join(product, "notion", "migrations")}/).`);
});
