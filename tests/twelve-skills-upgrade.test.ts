import assert from "node:assert/strict";
import { chmod, mkdir, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import type { AgentProcess, AgentSpawn } from "../src/lib/agent-start.ts";
import { RETIRED_SKILLS } from "../src/lib/own-skills.ts";
import { JOBS, labelFor, localEntries, xml } from "../src/lib/schedule.ts";
import type { SecureStore } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { buildManifest, serializeManifest } from "../src/lib/skills-snapshot.ts";
import { SURFACE_SKILLS } from "../src/lib/surface.ts";
import { FORK_META, git, initBrain, productRoot, temp } from "./skills-fixtures.ts";

const TREES = [".agents/skills", ".claude/skills"] as const;
const HOST = "this-host";
const MODEL = "claude-sonnet-5-5";
const at = (day: number, hour: number, minute: number) => new Date(2027, 0, day, hour, minute).toISOString().replace(/\.\d{3}Z$/, "Z");
const INSTALLED = at(1, 12, 0);
const UPGRADED = at(3, 12, 0);
const MONDAY = at(4, 8, 10);
const NINETEEN = [...SURFACE_SKILLS.filter((name) => name !== "brain-tasks"), ...RETIRED_SKILLS.keys()].sort();

type Platform = "darwin" | "win32";
interface World { root: string; home: string; env: NodeJS.ProcessEnv; before: string; after: string }
interface Extra { agent?: AgentProcess; env?: NodeJS.ProcessEnv; secureStore?: SecureStore }

const notAsked = async (): Promise<never> => { throw new Error("the upgrade only asks whether it is there"); };

async function product(context: TestContext, names: readonly string[], version: string, skills: string, linked: readonly string[]): Promise<string> {
  const folder = join(await temp(context), "skills");
  for (const name of names) {
    await mkdir(join(folder, name), { recursive: true });
    await writeFile(join(folder, name, "SKILL.md"), `---\nname: ${name}\ndescription: The ${name} of ${version}.\n---\n\nRead the brain.\n`);
  }
  await writeFile(join(folder, "snapshot.json"), serializeManifest(buildManifest(folder, { ...FORK_META(skills), cli: ">=0.25.0-0 <0.27.0", targets: (name) => (linked.includes(name) ? ["brain", "linked_repo"] : ["brain"]) })));
  return productRoot(context, folder, version);
}

async function cli(w: World, args: string[], now: string, extra: Extra = {}, root = w.after) {
  setInstalledProductRootForTests(root, false);
  const out: string[] = [];
  const json = args.includes("--human") ? [] : ["--json"];
  const code = await runCli([...args.filter((arg) => arg !== "--human"), ...(args.includes("--brain") ? [] : ["--brain", w.root]), "--now", now, ...json], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: (value) => out.push(String(value)) } },
    env: extra.env ?? w.env, homeDirectory: w.home, hostname: HOST,
    ...(extra.secureStore === undefined ? {} : { secureStore: extra.secureStore }),
    ...(extra.agent === undefined ? {} : { agentProcess: extra.agent }),
  });
  return { code, text: out.join(""), json: json.length === 0 ? null : JSON.parse(out.join("")) };
}

async function world(context: TestContext, platform: Platform = "darwin"): Promise<World> {
  const home = await realpath(await temp(context, "twelve home-"));
  const before = await product(context, NINETEEN, "0.25.0", "1.19.0", ["brain-query", "brain-workflow", "brain-workflow-adopt"]);
  const after = await product(context, SURFACE_SKILLS, "0.26.0", "1.20.0", ["brain-query", "brain-tasks"]);
  const root = await realpath(await initBrain(context, before, home));
  const bin = join(home, "bin");
  await mkdir(bin);
  for (const name of ["claude", "claude.exe", "brain", "brain.cmd"]) {
    await writeFile(join(bin, name), "#!/bin/sh\n");
    await chmod(join(bin, name), 0o755);
  }
  const env = { PATH: bin, UB_SCHEDULE_PLATFORM: platform, UB_LAUNCH_AGENTS_DIR: join(home, "LaunchAgents"), UB_WINDOWS_TASKS_DIR: join(home, "tasks") };
  return { root, home, env, before, after };
}

async function commit(w: World, message = "mine"): Promise<void> {
  await git(w.root, ["add", "--all"]);
  await git(w.root, ["commit", "-q", "--no-verify", "-m", message]);
}

async function entryOf0250(w: World, platform: Platform): Promise<{ path: string; text: string; args: string[] }> {
  const label = labelFor(w.root, "run-due");
  const suffix = platform === "darwin" ? "plist" : "xml";
  const inJson = (value: string) => JSON.stringify(value).slice(1, -1);
  const text = (await readFile(join(import.meta.dirname, "fixtures", "schedule-0.25.0", `${platform}.${suffix}`), "utf8"))
    .replaceAll("&quot;brain&quot;:&quot;{brain}&quot;", `&quot;brain&quot;:&quot;${xml(inJson(w.root))}&quot;`)
    .replaceAll("{label}", label).replaceAll("{brain}", xml(w.root)).replaceAll("{home}", xml(w.home)).replaceAll("{node}", xml(dirname(process.execPath)));
  const path = join(w.home, platform === "darwin" ? "LaunchAgents" : "tasks", `${label}.${suffix}`);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
  const plain = (value: string) => value.replaceAll("&quot;", '"').replaceAll("&gt;", ">").replaceAll("&lt;", "<").replaceAll("&amp;", "&");
  const words = platform === "darwin"
    ? [.../<array>([\s\S]*?)<\/array>/.exec(text)![1]!.matchAll(/<string>([^<]*)<\/string>/g)].map((match) => plain(match[1]!))
    : [...plain(/<Arguments>([\s\S]*?)<\/Arguments>/.exec(text)![1]!).split("&& ")[1]!.split(" >>")[0]!.matchAll(/"([^"]*)"/g)].map((match) => match[1]!);
  assert.match(words[0]!, /brain(\.cmd)?$/);
  return { path, text, args: words.slice(1) };
}

async function scheduled(w: World): Promise<void> {
  const installed = await cli(w, ["schedule", "install", "weekly-review", "--agent", "claude", "--model", MODEL], INSTALLED, {}, w.before);
  assert.equal(installed.code, 0, installed.text);
  await commit(w, "schedule");
}

function agentThatReadsItsSkill(seen: string[]): { process: AgentProcess; calls: AgentSpawn[] } {
  const calls: AgentSpawn[] = [];
  return { calls, process: { async run(spawn) {
    calls.push(spawn);
    for (const name of JOBS["weekly-review"].uses) seen.push(await readFile(join(spawn.cwd, ".claude", "skills", name, "SKILL.md"), "utf8"));
    return { code: 0, stdout: "Run outcome: complete. A review to read.\n", stderr: "", timedOut: false };
  } } };
}

const LOCK = (w: World) => join(w.root, "_runs", "lock");
const lockText = (job: string, pid: number, started: string) => JSON.stringify({ job, slot: started, pid, host: HOST, started });
const here = (path: string) => readFile(path, "utf8").then(() => true, () => false);

for (const platform of ["darwin", "win32"] as const) {
  test(`a weekly review scheduled by 0.25.0 finds its skills in the first run after the upgrade, its entry as it was (${platform})`, async (context) => {
    const w = await world(context, platform);
    await scheduled(w);
    const entry = await entryOf0250(w, platform);
    assert.deepEqual((await localEntries(w.root, w.env, w.home)).map(({ entry: read }) => read), [{ brain: w.root, job: "run-due", every: 15, agent: "claude" }], "the program reads the entry that 0.25.0 wrote");

    const upgraded = await cli(w, ["upgrade"], UPGRADED);
    assert.equal(upgraded.code, 0, upgraded.text);
    assert.deepEqual(upgraded.json.data.schedule, [{ job: "weekly-review", ready: true, reason: null, skill: null }]);
    assert.equal(await readFile(entry.path, "utf8"), entry.text);
    assert.equal(await here(LOCK(w)), false);
    for (const tree of TREES) assert.deepEqual((await readdir(join(w.root, tree))).sort(), [...SURFACE_SKILLS]);

    const seen: string[] = [];
    const agent = agentThatReadsItsSkill(seen);
    const ran = await cli(w, entry.args, MONDAY, { agent: agent.process });
    assert.deepEqual([ran.json.data.done, ran.json.data.job, ran.json.data.slot], ["ran", "weekly-review", at(4, 8, 0)], ran.text);
    assert.notEqual(ran.json.data.run.reason, "skill-missing");
    assert.equal(agent.calls.length, 1);
    assert.ok(seen.every((text) => text.includes("of 0.26.0")) && seen.length === JOBS["weekly-review"].uses.length);
  });
}

test("a slot that comes due during the upgrade waits for the next pass and isn't lost", async (context) => {
  const w = await world(context);
  await scheduled(w);
  await mkdir(join(w.root, "_runs"), { recursive: true });
  await writeFile(LOCK(w), lockText("upgrade", process.pid, at(4, 8, 5)));
  const seen: string[] = [];
  assert.equal((await cli(w, ["run-due"], MONDAY, { agent: agentThatReadsItsSkill(seen).process }, w.before)).json.data.done, "locked");
  await rm(LOCK(w));
  await cli(w, ["upgrade"], MONDAY);
  const ran = await cli(w, ["run-due"], at(4, 8, 25), { agent: agentThatReadsItsSkill(seen).process });
  assert.deepEqual([ran.json.data.done, ran.json.data.slot], ["ran", at(4, 8, 0)]);
});

test("a scheduled run that is going on stops the upgrade and the step back with nothing written, and says to try again when it ends", async (context) => {
  const w = await world(context);
  await scheduled(w);
  const state = async () => [await git(w.root, ["rev-parse", "HEAD"]), await git(w.root, ["status", "--porcelain"]), await readFile(LOCK(w), "utf8")];
  await mkdir(join(w.root, "_runs"), { recursive: true });
  await writeFile(LOCK(w), lockText("weekly-review", process.pid, UPGRADED));
  const before = await state();
  for (const args of [["upgrade"], ["upgrade", "--back"]]) {
    const stopped = await cli(w, args, UPGRADED);
    assert.deepEqual([stopped.code, stopped.json.error.code, stopped.json.error.message], [5, "BRAIN_BUSY", "A scheduled run is going on. Nothing was written: run brain upgrade again when it ends."]);
  }
  const dry = await cli(w, ["upgrade", "--dry-run"], UPGRADED);
  assert.deepEqual([dry.code, dry.json.data.would_refuse, dry.json.data.schedule], [1, "BRAIN_BUSY", []]);
  assert.match((await cli(w, ["upgrade", "--dry-run", "--human"], UPGRADED)).text, /A scheduled run is going on\. .* again when it ends\./);
  assert.deepEqual(await state(), before);

  await writeFile(LOCK(w), lockText("weekly-review", 2 ** 30, UPGRADED));
  const freed = await cli(w, ["upgrade"], UPGRADED);
  assert.equal(freed.code, 0, freed.text);
  assert.equal(await here(LOCK(w)), false);
});

test("a lock that a stopped upgrade left is taken by the next run, with no run to mark", async (context) => {
  const w = await world(context);
  await scheduled(w);
  await mkdir(join(w.root, "_runs"), { recursive: true });
  await writeFile(LOCK(w), lockText("upgrade", 2 ** 30, UPGRADED));
  const ran = await cli(w, ["run-due"], MONDAY, { agent: agentThatReadsItsSkill([]).process }, w.before);
  assert.equal(ran.json.data.done, "ran", ran.text);
  assert.deepEqual((await readdir(join(w.root, "_runs"))).filter((name) => name.startsWith("upgrade")), []);
});

test("a job that can't run after the upgrade is said plainly, and its schedule stays as it was", async (context) => {
  const w = await world(context);
  await scheduled(w);
  const entry = await entryOf0250(w, "darwin");
  const set = JSON.parse(await readFile(join(w.root, "brain.json"), "utf8")).settings.schedule;
  const bound = await readFile(join(w.root, "_runs", "weekly-review.json"), "utf8");
  const gone = { ...w.env, PATH: join(w.home, "nowhere") };
  const upgraded = await cli(w, ["upgrade"], UPGRADED, { env: gone });
  assert.equal(upgraded.code, 0, upgraded.text);
  assert.deepEqual(upgraded.json.data.schedule, [{ job: "weekly-review", ready: false, reason: "agent-not-found", skill: null }]);
  assert.match((await cli(w, ["upgrade", "--human"], UPGRADED, { env: gone })).text, /^Your weekly review can't run as it is: the agent wasn't found on this computer\. Its schedule stays as it was\.$/m);
  assert.deepEqual(JSON.parse(await readFile(join(w.root, "brain.json"), "utf8")).settings.schedule, set);
  assert.equal(await readFile(join(w.root, "_runs", "weekly-review.json"), "utf8"), bound);
  assert.equal(await readFile(entry.path, "utf8"), entry.text);
});

test("a brain with no schedule takes no lock and lists no job", async (context) => {
  const w = await world(context);
  const upgraded = await cli(w, ["upgrade"], UPGRADED);
  assert.equal(upgraded.code, 0, upgraded.text);
  assert.deepEqual(upgraded.json.data.schedule, []);
  assert.equal(await here(join(w.root, "_runs")), false);
});

test("a skill you made your own stays, and the upgrade says what does its work now", async (context) => {
  const w = await world(context);
  const mine = new Map<string, string>();
  for (const name of ["ultimate-assistant", "brain-wait-what"]) {
    const path = join(w.root, TREES[1], name, "SKILL.md");
    await writeFile(path, `${await readFile(path, "utf8")}My own line.\n`);
    const own = await cli(w, ["skills", "own", name], UPGRADED, {}, w.before);
    assert.equal(own.code, 0, own.text);
    mine.set(path, await readFile(path, "utf8"));
  }
  await commit(w);
  const upgraded = await cli(w, ["upgrade"], UPGRADED);
  assert.equal(upgraded.code, 0, upgraded.text);
  for (const [path, text] of mine) assert.equal(await readFile(path, "utf8"), text);
  assert.deepEqual(upgraded.json.data.skills.yours.map((skill: any) => [skill.name, skill.to, skill.replaced_by]), [["brain-wait-what", null, null], ["ultimate-assistant", null, "brain-tasks"]]);
  const again = (await cli(w, ["upgrade", "--human"], UPGRADED)).text;
  assert.match(again, /^Your ultimate-assistant stays\. The product does that in brain-tasks now\.$/m);
  assert.match(again, /^Your brain-wait-what stays\. The product's rules do that now\.$/m);
});

test("an edit in a skill that went stops the upgrade and says what does its work now", async (context) => {
  const w = await world(context);
  const path = join(w.root, TREES[0], "brain-workflow", "SKILL.md");
  await writeFile(path, `${await readFile(path, "utf8")}My own line.\n`);
  await commit(w);
  const stopped = await cli(w, ["upgrade", "--human"], UPGRADED);
  assert.equal(stopped.code, 5);
  assert.match(stopped.text, /You changed brain-workflow, which this release no longer ships .*\n {2}The product does that in brain-tasks now\.\n/);
});

test("a skill or a Factory of yours that names an old skill is listed with the new name, and the upgrade goes on", async (context) => {
  const w = await world(context);
  const factory = await temp(context, "twelve-factory-");
  await writeFile(join(factory, "AGENTS.md"), "Mine.\nUse brain-wait-what.\nSee .brain-workflow.json and claude --agent ultimate-assistant.\n");
  const config = JSON.parse(await readFile(join(w.root, "brain.json"), "utf8"));
  config.factories = [{ id: "fac-1a2b3c4d", name: "Site", path: factory, area: "area-2m7c4h8n" }];
  await writeFile(join(w.root, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  for (const tree of TREES) {
    await mkdir(join(w.root, tree, "my-week"), { recursive: true });
    await writeFile(join(w.root, tree, "my-week", "SKILL.md"), "---\nname: my-week\ndescription: Mine.\n---\nOpen ultimate-assistant.\n");
  }
  await commit(w);
  const dry = await cli(w, ["upgrade", "--dry-run", "--human"], UPGRADED);
  assert.match(dry.text, /^Your skill my-week names ultimate-assistant \(\.agents\/skills\/my-week\/SKILL\.md:5, \.claude\/skills\/my-week\/SKILL\.md:5\)\. That is brain-tasks now: change the name there\.$/m);
  assert.match(dry.text, /^Your Factory Site names brain-wait-what \(AGENTS\.md:2\)\. No skill does that now, the brain's rules do: take the name out\.$/m);
  const upgraded = await cli(w, ["upgrade"], UPGRADED);
  assert.equal(upgraded.code, 0, upgraded.text);
  assert.deepEqual(upgraded.json.data.needs_you, []);
  assert.deepEqual(upgraded.json.data.skills.old_names, [
    { where: "Site", owner: "factory", path: "AGENTS.md", line: 2, old: "brain-wait-what", new: "none", breaks: null },
    ...TREES.map((tree) => ({ where: "my-week", owner: "skill", path: `${tree}/my-week/SKILL.md`, line: 5, old: "ultimate-assistant", new: "brain-tasks", breaks: null })),
  ].sort((a, b) => Number(a.owner === "factory") - Number(b.owner === "factory")));
});

test("the upgrade says which old names stop working: a path in a script, and your own weekly review's scheduled run", async (context) => {
  const w = await world(context);
  const folder = async (files: Record<string, string>) => {
    const root = await temp(context, "twelve-paths-");
    await git(root, ["init", "-q"]);
    for (const [path, text] of Object.entries(files)) { await mkdir(dirname(join(root, path)), { recursive: true }); await writeFile(join(root, path), text); }
    await git(root, ["add", "--all"]);
    return root;
  };
  const factory = await folder({ "start.sh": "# brain-workflow\ncat .agents/skills/brain-workflow/SKILL.md\n", "notes.md": "We used brain-workflow.\n", "secret/x.sh": "cat .agents/skills/brain-workflow/SKILL.md\n" });
  const site = await folder({ "docs/run.ps1": "Get-Content .claude\\skills\\brain-workflow-adopt\\SKILL.md\n", "docs/plan.md": "See brain-workflow.\n", "docs/mine.sh": "cat .agents/skills/brain-research/SKILL.md\n", ".agents/skills/brain-research/SKILL.md": "Theirs.\n", "other.sh": "cat .agents/skills/brain-workflow/SKILL.md\n" });
  const config = JSON.parse(await readFile(join(w.root, "brain.json"), "utf8"));
  config.factories = [{ id: "fac-1a2b3c4d", name: "Shop", repo: "shop" }];
  config.repos = [{ name: "shop", path: factory, area: "area-2m7c4h8n", patterns: [], never_read: ["secret/**"], commit: "" }, { name: "site", path: site, area: "area-2m7c4h8n", patterns: ["docs/**"], commit: "" }];
  await writeFile(join(w.root, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  await mkdir(join(w.root, "tools"));
  await writeFile(join(w.root, "tools", "week.sh"), "#!/bin/sh\ncat .claude/skills/ultimate-assistant/SKILL.md\n");
  await writeFile(join(w.root, "tools", "about.md"), "It was in .claude/skills/ultimate-assistant/SKILL.md\n");
  for (const tree of TREES) await writeFile(join(w.root, tree, "brain-weekly-review", "SKILL.md"), "---\nname: brain-weekly-review\ndescription: Mine.\n---\nOpen ultimate-assistant.\n");
  assert.equal((await cli(w, ["skills", "own", "brain-weekly-review"], UPGRADED, {}, w.before)).code, 0);
  await commit(w);

  const dry = (await cli(w, ["upgrade", "--dry-run", "--human"], UPGRADED)).text;
  assert.match(dry, /^Your Factory Shop has the path of brain-workflow \(start\.sh:2\)\. This release takes that folder away, so what opens it there fails\. brain-tasks does that now, with other files: change the path\.$/m);
  assert.match(dry, /^A file of yours in the brain has the path of ultimate-assistant \(tools\/week\.sh:2\)\./m);
  assert.match(dry, /^Your skill brain-weekly-review names ultimate-assistant \(.+\)\. Its scheduled run finds no skill with that name, so it can't do that part\. That is brain-tasks now: change the name there\.$/m);
  const upgraded = await cli(w, ["upgrade"], UPGRADED);
  assert.equal(upgraded.code, 0, upgraded.text);
  const old = upgraded.json.data.skills.old_names.map(({ where, owner, path, old: name, breaks }: any) => [owner, where, path, name, breaks].join(" "));
  const skills = old.filter((line: string) => line.startsWith("skill "));
  assert.ok(skills.length > 0 && skills.every((line: string) => line.endsWith("brain-weekly-review/SKILL.md ultimate-assistant schedule")), skills.join("\n"));
  assert.deepEqual(old.filter((line: string) => !line.startsWith("skill ")).sort(), [
    "brain  tools/week.sh ultimate-assistant path",
    "factory Shop notes.md brain-workflow ",
    "factory Shop start.sh brain-workflow path",
    "repo site docs/run.ps1 brain-workflow-adopt path",
  ]);
});

test("your own sub-agent, command and rule that name an old skill are listed, and what a link doesn't let the brain read stays unread", async (context) => {
  const w = await world(context);
  const site = await temp(context, "twelve-site-");
  await git(site, ["init", "-q"]);
  await writeFile(join(site, "run.sh"), "cat .claude/skills/ultimate-assistant/SKILL.md\n");
  await git(site, ["add", "--all"]);
  const config = JSON.parse(await readFile(join(w.root, "brain.json"), "utf8"));
  config.repos = [{ name: "site", path: site, area: "area-2m7c4h8n", patterns: ["docs/**"], commit: "" }];
  await writeFile(join(w.root, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  for (const folder of ["agents", "commands"]) await mkdir(join(w.root, ".claude", folder), { recursive: true });
  await writeFile(join(w.root, ".claude", "agents", "my-assistant.md"), "---\nname: my-assistant\ndescription: Mine.\n---\nLoad the skill `ultimate-assistant`.\n");
  await writeFile(join(w.root, ".claude", "commands", "plan.md"), "Use brain-grilling.\n");
  const rules = await readFile(join(w.root, "AGENTS.md"), "utf8");
  await writeFile(join(w.root, "AGENTS.md"), `${rules}\n- On Mondays, open brain-research.\n`);
  await commit(w);
  const dry = (await cli(w, ["upgrade", "--dry-run", "--human"], UPGRADED)).text;
  assert.match(dry, /^A file of yours in the brain names ultimate-assistant \(\.claude\/agents\/my-assistant\.md:5\)\. That is brain-tasks now: change the name there\.$/m);
  const upgraded = await cli(w, ["upgrade"], UPGRADED);
  assert.equal(upgraded.code, 0, upgraded.text);
  assert.deepEqual(upgraded.json.data.skills.old_names.map(({ owner, path, old, new: now, breaks }: any) => [owner, path, old, now, breaks]), [
    ["brain", ".claude/agents/my-assistant.md", "ultimate-assistant", "brain-tasks", null],
    ["brain", ".claude/commands/plan.md", "brain-grilling", "brain-query", null],
    ["brain", "AGENTS.md", "brain-research", "brain-query", null],
  ]);
});

test("the upgrade says that a scheduled job can't run when its saved sign-in is missing or can't be read", async (context) => {
  const w = await world(context);
  await scheduled(w);
  const config = JSON.parse(await readFile(join(w.root, "brain.json"), "utf8"));
  config.settings.schedule.token = "claude-token";
  await writeFile(join(w.root, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  await commit(w, "token");
  const store = (presence: SecureStore["presence"]): SecureStore => ({ available: true, presence, prompt: notAsked, read: notAsked, remove: notAsked } as SecureStore);
  const ready = async (presence: SecureStore["presence"]) => (await cli(w, ["upgrade"], UPGRADED, { secureStore: store(presence) })).json.data.schedule;
  const not = [{ job: "weekly-review", ready: false, reason: "secret-store", skill: null }];
  assert.deepEqual(await ready(async () => "missing"), not);
  assert.deepEqual(await ready(async () => "unreadable"), not);
  assert.deepEqual(await ready(async () => { throw new Error("locked"); }), not);
  assert.deepEqual(await ready(async () => "saved"), [{ job: "weekly-review", ready: true, reason: null, skill: null }]);
  assert.match((await cli(w, ["upgrade", "--human"], UPGRADED, { secureStore: store(async () => "missing") })).text, /^Your weekly review can't run as it is: .+ Its schedule stays as it was\.$/m);
});

test("a linked folder holds the new skills and none of the old, also after a step back to 0.25.0 and the upgrade again", async (context) => {
  const w = await world(context);
  await git(w.root, ["config", "core.hooksPath", join(w.home, "no-hooks-so-the-commit-needs-no-installed-brain")]);
  const repo = await temp(context, "twelve-repo-");
  for (const tree of TREES) {
    await mkdir(join(repo, tree, "mine"), { recursive: true });
    await writeFile(join(repo, tree, "mine", "SKILL.md"), "---\nname: mine\ndescription: Mine.\n---\n");
  }
  const linked = await cli(w, ["link", repo], INSTALLED, {}, w.before);
  assert.equal(linked.code, 0, linked.text);
  const config = JSON.parse(await readFile(join(w.root, "brain.json"), "utf8"));
  config.repos = [{ name: "site", path: repo, area: "area-2m7c4h8n", patterns: ["docs/**"], commit: "" }];
  await writeFile(join(w.root, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  await commit(w, "link");
  const holds = async (names: readonly string[], skills: readonly string[], version: string) => {
    for (const tree of TREES) {
      assert.deepEqual((await readdir(join(repo, tree))).sort(), [...names, "mine"].sort());
      assert.deepEqual((await readdir(join(w.root, tree))).sort(), [...skills].sort());
      for (const name of names) assert.match(await readFile(join(repo, tree, name, "SKILL.md"), "utf8"), new RegExp(`of ${version.replaceAll(".", "\\.")}\\.`));
    }
    assert.deepEqual(JSON.parse(await readFile(join(repo, ".brain"), "utf8")).skills.names, names);
  };
  const OLD = ["brain-query", "brain-workflow", "brain-workflow-adopt"];
  const NEW = ["brain-query", "brain-tasks"];
  await holds(OLD, NINETEEN, "0.25.0");
  const done = async (args: string[], product: string) => { const result = await cli(w, args, UPGRADED, {}, product); assert.equal(result.code, 0, result.text); return result.json.data; };

  await done(["upgrade"], w.after);
  await holds(NEW, SURFACE_SKILLS, "0.26.0");
  const back = await done(["upgrade", "--back"], w.after);
  assert.equal(back.to, "0.25.0");
  await done(["upgrade"], w.before);
  await holds(OLD, NINETEEN, "0.25.0");
  await done(["upgrade"], w.after);
  await holds(NEW, SURFACE_SKILLS, "0.26.0");
});
