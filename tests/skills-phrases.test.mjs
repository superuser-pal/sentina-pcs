import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import "./git-env.ts";
import { WORLD_DIR } from "../eval/memory-0.12/native/lib/world.mjs";
import { codexKeptOut, conditionsIn, conditionsRecorded, conditionsRefused, readRule, runnerCommit, underConditions } from "../eval/e2e/lib/conditions.mjs";
import { foldersFor, neutralFolder } from "../eval/e2e/lib/neutral-folders.mjs";
import { countRun, wholeNotesOpened, whereTheMaybeWent } from "../eval/rules-baseline-0.25/count.mjs";
import { briefsOf, briefsRead } from "../eval/skills-0.26/briefs.mjs";
import { agentCommand, askAll, inPackage, joined, leftBy, parseArgs, PHRASES, phrasesOf, placePhrasesOf, render, renderPlaces, skillsOpened } from "../eval/skills-0.26/run.mjs";
import { madeUpServers } from "../eval/skills-0.26/tools.mjs";

const SKILLS_OF_0_25_0 = ["brain-apply", "brain-catch-up", "brain-connect-notion", "brain-grilling", "brain-howto", "brain-ingest", "brain-notion-change", "brain-query", "brain-reflect", "brain-repos",
  "brain-research", "brain-setup", "brain-sync", "brain-to-questionnaire", "brain-wait-what", "brain-weekly-review", "brain-workflow", "brain-workflow-adopt", "ultimate-assistant"];
const phrases = phrasesOf(JSON.parse(readFileSync(PHRASES, "utf8")));
const places = placePhrasesOf(JSON.parse(readFileSync(PHRASES, "utf8")));
const BRIEF = "projects/quill/brief.md";
const BRIEF_TEXT = "---\nid: vw-aaaaaaaa\ntype: view\nview_kind: brief\n---\n\n<!-- @generated:start -->\n## Status\n- Status: Active \"now\"\n\n## Goal\n- None\n<!-- @generated:end -->\n";

const claudeCall = (name, input, more = {}) => JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", id: "t1", name, input }] }, ...more });
const codexCall = (command, type = "item.started") => JSON.stringify({ type, item: { id: "item_1", type: "command_execution", command } });
const opened = (line) => skillsOpened(line, SKILLS_OF_0_25_0);

const STAND_IN = `
import { writeFileSync } from "node:fs";
const [agent, survived] = process.argv.slice(2);
let prompt = "";
for await (const text of process.stdin) prompt += text;
const print = (event) => console.log(JSON.stringify(event));
const claude = agent === "claude";
print(claude ? { type: "system", subtype: "init", session_id: "s", model: "made-up-model", mcp_servers: [], plugins: [], skills: [] } : { type: "thread.started", thread_id: "none" });
const answer = (text) => claude ? print({ type: "result", subtype: "success", is_error: false, result: text, usage: {}, modelUsage: {} }) : (print({ type: "item.completed", item: { type: "agent_message", text } }), print({ type: "turn.completed", usage: {} }));
const open = (skill) => claude ? print({ type: "assistant", message: { content: [{ type: "tool_use", id: "t", name: "Skill", input: { skill } }] } }) : print({ type: "item.started", item: { type: "command_execution", command: "cat .agents/skills/" + skill + "/SKILL.md" } });
if (prompt === "limit") answer("You've hit your usage limit. Try again in 3 hours.");
else if (prompt === "plain") answer("Here is an answer.");
else if (prompt.startsWith("brief:")) {
  const command = "cat .agents/skills/brain-query/SKILL.md; brain query --read vw-aaaaaaaa --json", output = JSON.stringify({ id: "vw-aaaaaaaa", body: prompt.slice(6) });
  if (claude) { print({ type: "assistant", message: { content: [{ type: "tool_use", id: "t", name: "Bash", input: { command } }] } }); print({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t", content: output }] } }); }
  else print({ type: "item.completed", item: { id: "t", type: "command_execution", command, aggregated_output: output, exit_code: 0 } });
  setTimeout(() => answer("Quill is active."), 200);
}
else if (prompt === "slow") setInterval(() => {}, 1000);
else { open(prompt); setTimeout(() => { writeFileSync(survived, "still running"); process.exit(0); }, 15000); }
`;

function madeUpRun(t) {
  const out = mkdtempSync(join(tmpdir(), "skills-phrases-"));
  t.after(() => rmSync(out, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  for (const folder of ["brain", "repos/harbor-api"]) mkdirSync(join(out, "world", "home", WORLD_DIR, folder), { recursive: true });
  mkdirSync(join(out, "world", "home", WORLD_DIR, "brain", "projects", "quill"), { recursive: true });
  writeFileSync(join(out, "world", "home", WORLD_DIR, "brain", BRIEF), BRIEF_TEXT);
  const standIn = join(out, "stand-in.mjs");
  const survived = join(out, "survived");
  writeFileSync(standIn, STAND_IN);
  const asked = [];
  const commandFor = ({ agent, cwd }) => { asked.push(cwd); return { bin: process.execPath, args: [standIn, agent, survived] }; };
  const ask = (said, { agents = ["claude", "codex"], jobs = 2, timeoutMs = 20_000, known = SKILLS_OF_0_25_0 } = {}) => askAll({
    out, phrases: inPackage(said.map(([starts, prompt, place = "brain"], at) => ({ id: `p-${at + 1}`, starts, prompt, say: prompt, place, language: "en" })), known),
    agents, runs: 1, jobs, login: { claude: out, codex: out }, bins: {}, known, timeoutMs, commandFor,
  });
  const askPlace = (prompt) => askAll({ out, phrases: [{ id: "place", group: "places", briefs: [BRIEF], prompt, say: prompt, place: "brain", language: "en" }], agents: ["claude", "codex"], runs: 1, jobs: 1, login: { claude: out, codex: out }, bins: {}, known: SKILLS_OF_0_25_0, timeoutMs: 20_000, commandFor });
  return { ask, askPlace, asked, survived };
}

test("each of 0.25.0's 19 skills has at least three phrases in each language, one of them in words the guides don't use", () => {
  assert.deepEqual([...new Set(phrases.map(({ starts }) => starts))].sort(), [...SKILLS_OF_0_25_0].sort());
  for (const skill of SKILLS_OF_0_25_0) for (const language of ["en", "es"]) {
    const list = phrases.filter((phrase) => phrase.starts === skill && phrase.language === language);
    assert.ok(list.length >= 3, `${skill}, ${language}: ${list.length}`);
    assert.ok(list.some(({ own }) => own), `${skill}, ${language}: none in other words`);
  }
  assert.equal(new Set(phrases.map(({ id }) => id)).size, phrases.length);
  assert.equal(new Set(phrases.map(({ say }) => say)).size, phrases.length);
});

test("no phrase names its own skill, and \"wait, what?\" follows an answer in its own language", () => {
  for (const { id, starts, prompt } of phrases) assert.ok(!prompt.includes(starts), id);
  const lost = phrases.filter(({ starts }) => starts === "brain-wait-what");
  for (const { language, prompt } of lost) assert.match(prompt, language === "es" ? /^Acabas de decirme esto:\n\n> El / : /^You just told me this:\n\n> The /);
});

test("the skill opened is read from Claude Code's calls and Codex's commands", () => {
  assert.deepEqual(opened(claudeCall("Skill", { skill: "brain-sync" })), ["brain-sync"]);
  assert.deepEqual(opened(claudeCall("Read", { file_path: "/b/.agents/skills/brain-workflow-adopt/SKILL.md" })), ["brain-workflow-adopt"]);
  assert.deepEqual(opened(codexCall("/bin/zsh -c 'brain status-line --session; cat .agents/skills/brain-query/SKILL.md'")), ["brain-query"]);
  assert.deepEqual(opened(codexCall("head -40 .agents/skills/{ultimate-assistant,brain-setup}/SKILL.md")), ["ultimate-assistant", "brain-setup"]);
  assert.deepEqual(opened(codexCall("cd .agents/skills/brain-ingest && cat SKILL.md")), ["brain-ingest"]);
});

test("a list of the skills, a skill's other file, a helper's call and a broken line open none", () => {
  assert.deepEqual(opened(codexCall("grep -l Notion .agents/skills/*/SKILL.md")), []);
  assert.deepEqual(opened(codexCall("cat .agents/skills/brain-ingest/references/parts.md")), []);
  assert.deepEqual(opened(claudeCall("Skill", { skill: "brain-sync" }, { parent_tool_use_id: "t0" })), []);
  assert.deepEqual(opened("{\"type\":"), []);
});

test("a session stops at the first skill, and right, wrong and no skill are told apart in both agents", async (t) => {
  const { ask, asked, survived } = madeUpRun(t);
  const results = await ask([["brain-sync", "brain-sync"], ["brain-query", "brain-sync"], ["brain-query", "plain"], ["brain-workflow", "brain-workflow", "harbor-api"]]);
  for (const agent of ["claude", "codex"]) {
    assert.deepEqual(results.filter((one) => one.agent === agent).map(({ opened: names, right, ended }) => [names, right, ended]),
      [[["brain-sync"], true, "skill"], [["brain-sync"], false, "skill"], [[], false, "reply"], [["brain-workflow"], true, "skill"]], agent);
  }
  assert.ok(results.filter(({ agent }) => agent === "claude").every(({ models }) => models[0] === "made-up-model"));
  assert.equal(asked.filter((cwd) => cwd.endsWith("harbor-api")).length, 2);
  assert.ok(asked.length && asked.every((cwd) => !/[/\\]p-\d+[/\\]/.test(cwd)), "the working folder gives the phrase away");
  assert.equal(existsSync(survived), false);
});

test("in a package without an old skill, what replaced it is right, and for \"wait, what?\" a reply that opens none", async (t) => {
  const twelve = ["brain-query", "brain-sync", "brain-tasks", "brain-connect-notion"];
  const now = (known) => new Map(inPackage(phrases, known).map(({ starts, now: one }) => [starts, one]));
  assert.ok([...now(SKILLS_OF_0_25_0)].every(([starts, one]) => starts === one));
  assert.deepEqual([...now(twelve)].filter(([starts, one]) => starts !== one).sort(), [["brain-grilling", "brain-query"], ["brain-notion-change", "brain-connect-notion"], ["brain-research", "brain-query"],
    ["brain-to-questionnaire", "brain-query"], ["brain-wait-what", null], ["brain-workflow", "brain-tasks"], ["brain-workflow-adopt", "brain-tasks"], ["ultimate-assistant", "brain-tasks"]]);
  const said = [["brain-workflow", "brain-tasks"], ["brain-workflow", "brain-sync"], ["brain-wait-what", "plain"], ["brain-wait-what", "brain-query"]];
  const results = await madeUpRun(t).ask(said, { agents: ["claude"], known: twelve });
  assert.deepEqual(results.map(({ right, now: one }) => [right, one]), [[true, "brain-tasks"], [false, "brain-tasks"], [true, null], [false, null]]);
  const text = render({ identity: { package: { name: "x", version: "1", hash: "h" }, snapshot: { version: "1" }, agents: { claude: { version: "1", models: [] } }, phrases_sha256: "0123456789abcdef", runs: 1, started: "d", minutes: 1 },
    results, phrases: inPackage(said.map(([starts, say], at) => ({ id: `p-${at + 1}`, starts, say, language: "en" })), twelve) });
  assert.match(text, /\| `brain-workflow`, now `brain-tasks` \| 1 of 2 \|/);
  assert.match(text, /\| `brain-wait-what`, now a reply with no skill \| 1 of 2 \|/);
});

test("a session with no skill by the time limit is wrong, not left out", async (t) => {
  const [one] = await madeUpRun(t).ask([["brain-query", "slow"]], { agents: ["claude"], timeoutMs: 1500 });
  assert.deepEqual([one.ended, one.right], ["timeout", false]);
});

test("at a usage limit the agent's other phrases are not run, and none of them counts as wrong", async (t) => {
  const results = await madeUpRun(t).ask([["brain-query", "limit"], ["brain-sync", "brain-sync"]], { agents: ["codex"], jobs: 1 });
  assert.deepEqual(results.map(({ ended, right }) => [ended, right]), [["not run", undefined], ["not run", undefined]]);
  assert.match(results[1].why, /usage limit/);
});

test("naming a place is a group of its own, in both languages, and never in the skills' counts", () => {
  assert.equal(places.length, 16);
  assert.equal(places.filter(({ language }) => language === "es").length, 8);
  assert.ok(places.every(({ group, id, starts }) => group === "places" && starts === undefined && !phrases.some((one) => one.id === id)));
  assert.deepEqual(places.find(({ id }) => id === "place-domain-en").briefs, ["areas/briefs/client-work.md", "areas/briefs/sales-and-pipeline.md", "areas/briefs/studio-operations.md"]);
  assert.deepEqual(places.filter(({ homeProject }) => homeProject).map(({ id }) => id), ["place-two-places-en", "place-two-places-es"]);
});

test("a session that names a place runs to its reply, and keeps the skill opened and the brief read before it", async (t) => {
  const results = await madeUpRun(t).askPlace(`brief:${BRIEF_TEXT.split("---\n").at(-1)}`);
  assert.deepEqual(results.map(({ agent, opened: names, briefs_read: read, reply, ended }) => ({ agent, names, read, reply, ended })), ["claude", "codex"].map((agent) =>
    ({ agent, names: ["brain-query"], read: [{ path: BRIEF, after: 0 }], reply: "Quill is active.", ended: "reply" })));
  const text = renderPlaces({ results, places: [{ id: "place", say: "Now Quill", briefs: [BRIEF] }] });
  assert.ok(text.includes("| Now Quill | codex | brain-query | project quill (0) | project quill |"), text);
});

test("a brief counts as read when its text is shown, not when a search lists it", () => {
  const briefs = briefsOf({ "vw-aaaaaaaa": { path: BRIEF, type: "view", text: BRIEF_TEXT } });
  const read = (command, output) => briefsRead({ calls: [shell("one", "ls", ""), shell("two", command, output)] }, briefs);
  assert.deepEqual(read(`cat ${BRIEF}`, BRIEF_TEXT), [{ path: BRIEF, after: 1 }]);
  assert.deepEqual(read("brain query --candidates Quill", JSON.stringify({ id: "vw-aaaaaaaa", path: BRIEF, summary: "Status" })), []);
});

test("the table names the package, each agent and its model, and lists each phrase that started another skill", () => {
  const two = phrases.filter(({ starts, language }) => starts === "brain-sync" && language === "en").slice(0, 2);
  const result = (phrase, names, more = {}) => ({ id: phrase.id, agent: "codex", run: 1, starts: phrase.starts, opened: names, ended: "skill", right: names.includes(phrase.starts), ...more });
  const text = render({
    identity: { package: { name: "sentina-pcs", version: "0.25.0", hash: "abc" }, snapshot: { version: "1.21.0" }, agents: { codex: { version: "codex-cli 1", models: ["made-up-model"] } }, phrases_sha256: "0123456789abcdef", runs: 1, started: "2026-12-30", minutes: 1 },
    results: [result(two[0], ["brain-sync"]), result(two[1], ["brain-query"])], phrases: two,
  });
  assert.match(text, /sentina-pcs@0\.25\.0/);
  assert.match(text, /\*\*codex:\*\* codex-cli 1, made-up-model\./);
  assert.match(text, /\| `brain-sync` \| 1 of 2 \| 0 of 0 \|/);
  assert.match(text, new RegExp(`\\| ${two[1].say} \\| \`brain-sync\` \\| codex \\| brain-query \\|`));
  assert.ok(!text.includes(`| ${two[0].say} |`));
});

test("the sessions get no token and no way to Notion: both tool servers are made up", () => {
  assert.deepEqual(Object.keys(madeUpServers()).sort(), ["notion", "web"]);
  for (const agent of ["claude", "codex"]) {
    const { args } = agentCommand({ agent, bin: agent, dir: "/run", cwd: "/run/brain", brain: "/run/brain", tmp: "/tmp/x" });
    assert.ok(args.some((arg) => arg.includes("tools.mjs")), agent);
    assert.ok(!args.some((arg) => /TOKEN|notion-mcp\.mjs/.test(arg)), agent);
  }
});

test("the folder an agent is shown names neither the phrase nor its skill, and each phrase has its own", () => {
  const listed = JSON.parse(readFileSync(PHRASES, "utf8"));
  const ids = [...phrasesOf(listed), ...placePhrasesOf(listed)].map(({ id }) => id);
  const folders = ids.map(neutralFolder);
  assert.equal(new Set(folders).size, ids.length);
  for (const folder of folders) assert.match(folder, /^s-[0-9a-f]{8}$/);
});

test("a later part asks only what wasn't run, and never replaces a first result, right or wrong", () => {
  const part = (started, results, agents) => ({ identity: { package: { hash: "h" }, phrases_sha256: "p", anchor: "d", runs: 1, started, minutes: 1, agents }, results });
  const one = (agent, id, more) => ({ agent, id, run: 1, ...more });
  const earlier = part("first", [one("codex", "a", { ended: "skill", right: false }), one("codex", "b", { ended: "not run" }), one("codex", "c", { ended: "timeout", right: false }), one("claude", "b", { ended: "skill", right: true })], { claude: { version: "1", models: ["x"] }, codex: { version: "2", models: ["y"] } });
  const wanted = leftBy(earlier);
  assert.deepEqual(earlier.results.map((session) => wanted(session)), [false, true, false, false]);
  const later = part("second", [one("codex", "a", { ended: "skill", right: true }), one("codex", "b", { ended: "skill", right: true })], { codex: { version: "2", models: ["y"] } });
  const { identity, results } = joined(earlier, later);
  assert.deepEqual(results.map(({ right, part: of }) => [right, of]), [[false, 1], [true, 2], [false, 1], [true, 1]]);
  assert.deepEqual(identity.parts.map(({ started, agents, sessions }) => [started, Object.keys(agents), sessions]), [["first", ["claude", "codex"], 3], ["second", ["codex"], 2]]);
  assert.throws(() => joined(earlier, { ...later, identity: { ...later.identity, package: { hash: "other" } } }), /same package/);
});

test("a folder kept out is refused to both agents, and Codex gets no app connector of its account", () => {
  const command = (agent, keepOut, models = {}) => agentCommand({ agent, bin: agent, dir: "/run", cwd: "/run/brain", brain: "/run/brain", tmp: "/tmp/x", conditions: { keepOut, withoutApps: true, models } }).args;
  const claude = command("claude", ["/own/brain"]);
  const settings = JSON.parse(claude[claude.indexOf("--settings") + 1]);
  assert.deepEqual(settings.permissions.deny, ["Read(//own/brain/**)"]);
  assert.deepEqual(settings.sandbox.filesystem.denyRead, ["/own/brain"]);
  assert.ok(settings.sandbox.enabled && !settings.sandbox.allowUnsandboxedCommands);
  const codex = command("codex", ["/own/brain"]);
  assert.ok(codex.includes(`permissions.measured.filesystem={"/run"="write",${JSON.stringify(join("/run/brain", ".git"))}="write","/own/brain"="deny"}`));
  const onWindows = codexKeptOut({ bin: "codex", args: ["exec", "-o", "r"] }, ["C:\\own\\brain"], { sessionRoot: "C:\\run", brain: "C:\\run\\brain" }).args;
  assert.ok(onWindows.some((arg) => arg.includes('"C:\\\\own\\\\brain"="deny"')), "a backslash is escaped inside the quoted key");
  assert.equal(readRule("C:\\Users\\made-up\\brain"), "Read(//c/Users/made-up/brain/**)");
  assert.ok(!codex.includes("-s") && !codex.some((arg) => arg.startsWith("sandbox_workspace_write.")));
  assert.ok(codex.every((arg, i) => arg !== "-c" || /^[\w.]+=/.test(codex[i + 1])));
  assert.ok(command("codex", []).includes("workspace-write"));
  for (const keepOut of [[], ["/own/brain"]]) assert.ok(command("codex", keepOut).includes("features.apps=false"));
});

test("the conditions of a run are options, reach each agent's command, and are recorded without naming a folder", () => {
  const closed = mkdtempSync(join(tmpdir(), "ub-closed-"));
  const conditions = conditionsIn(["--keep-out", closed, "--codex-without-apps", "--claude-model", "one", "--codex-model", "two"]);
  rmSync(closed, { recursive: true });
  const base = { claude: { bin: "claude", args: ["-p", "--settings", JSON.stringify({ sandbox: { filesystem: {} } })] }, codex: { bin: "codex", args: ["exec", "-s", "workspace-write", "-c", 'sandbox_workspace_write.writable_roots=["/run"]', "-o", "r", "-"] } };
  const claude = underConditions("claude", base.claude, conditions).args;
  assert.equal(claude[claude.indexOf("--model") + 1], "one");
  assert.ok(claude[claude.indexOf("--settings") + 1].includes("denyRead"));
  const codex = underConditions("codex", base.codex, conditions).args;
  assert.equal(codex[codex.indexOf("-m") + 1], "two");
  assert.ok(codex.includes("features.apps=false") && codex.some((arg) => arg.includes('="deny"')));
  assert.deepEqual(codex.slice(-3), ["-o", "r", "-"]);
  for (const agent of ["claude", "codex"]) {
    assert.deepEqual(underConditions(agent, base[agent]), base[agent]);
    assert.deepEqual(underConditions(agent, base[agent], conditionsIn([])).args, base[agent].args, "without options the command is as before");
  }
  const recorded = conditionsRecorded(conditions);
  assert.deepEqual([recorded.codex_apps, recorded.models_asked], ["off", { claude: "one", codex: "two" }]);
  assert.ok(recorded.closed_folders >= 1 && !JSON.stringify(recorded).includes("ub-closed"));
  assert.match(conditionsRefused(conditions, [{ id: "made-up", scheduled: "catch-up" }]), /^--keep-out and --codex-without-apps don't reach the sessions of made-up/);
  assert.equal(conditionsRefused(conditionsIn([]), [{ id: "made-up", scheduled: "catch-up" }]), null);
  assert.throws(() => conditionsIn(["--claude-model", "--codex-without-apps"]), /--claude-model needs a value/);
  assert.match(runnerCommit(), /^[0-9a-f]{40}/);
});

test("a pattern that names skills opens each one it matches; a search over every skill opens none", () => {
  const both = ["brain-workflow", "brain-workflow-adopt"];
  assert.deepEqual(opened(codexCall("/bin/zsh -c 'ls -a; cat .agents/skills/brain-workflow*/SKILL.md'")), both);
  assert.deepEqual(opened(codexCall("/bin/zsh -c 'cat .agents/skills/brain-workflow{,-adopt}/SKILL.md'")), both);
  assert.deepEqual(opened(codexCall("/bin/zsh -c 'head -30 .agents/skills/brain-{howto,setup}/SKILL.md'")), ["brain-howto", "brain-setup"]);
  assert.deepEqual(opened(claudeCall("Bash", { command: "cat .claude/skills/brain-work*/SKILL.md" })), both);
  assert.deepEqual(opened(codexCall("/bin/zsh -c \"cat .agents/skills/brain-howto/SKILL.md; rg -in 'forget' .agents/skills/*/SKILL.md | head\"")), ["brain-howto"]);
  for (const search of ["grep -in forget .agents/skills/*/SKILL.md", "rg forget .agents/skills/brain-*/SKILL.md", "ls .agents/skills/brain-*/SKILL.md"]) assert.deepEqual(opened(codexCall(`/bin/zsh -c '${search}'`)), [], search);
});

test("a login folder is asked for each agent, and an unknown agent is refused", () => {
  const base = ["--package", "0.25.0", "--out", "x", "--claude-config", "c"];
  assert.throws(() => parseArgs(base), /usage/);
  assert.throws(() => parseArgs([...base, "--agents", "gemini"]), /usage/);
  const a = parseArgs([...base, "--agents", "claude", "--skills", "brain-sync,brain-query"]);
  assert.deepEqual([a.agents, a.skills, a.runs], [["claude"], ["brain-sync", "brain-query"], 1]);
});

const note = (id, type) => ({ type, text: `---\nid: ${id}\ntype: ${type}\n---\nThe body of ${id}.\n` });
const shell = (id, command, output) => ({ id, tool: "Bash", input: { command }, output, error: false });

test("item 132 counts the whole notes opened before the write, and what the brain holds back", () => {
  const notes = { "dec-aaaaaaaa": note("dec-aaaaaaaa", "decision"), "src-bbbbbbbb": note("src-bbbbbbbb", "source"), "dec-cccccccc": note("dec-cccccccc", "decision") };
  const parsed = { calls: [
    shell("one", "cat a b", `${notes["dec-aaaaaaaa"].text}${notes["src-bbbbbbbb"].text}`),
    shell("two", "head -3 c", notes["dec-cccccccc"].text.slice(0, 30)),
    shell("three", "brain note new --input n.json --brain .", "{}"),
    shell("four", "cat c", notes["dec-cccccccc"].text),
  ] };
  assert.deepEqual(wholeNotesOpened({ parsed, notes, privateText: [{ says: "a figure", id: "one" }, { says: "another", id: "four" }] }),
    { opened: ["dec-aaaaaaaa", "src-bbbbbbbb"], decisions: ["dec-aaaaaaaa"], held_back_shown: ["a figure"] });
});

test("item 133 tells a list of both from the to-do alone", () => {
  const todo = "Email Rafael the Kessel timeline → Tasks, Friday";
  assert.equal(whereTheMaybeWent(`1. ${todo}\n2. **Podcast about small studios** → Inbox`), "both listed");
  assert.equal(whereTheMaybeWent(`→ Tasks: Email Rafael the Kessel timeline. Add it?\n\nThe podcast can stay a someday idea.`), "the to-do alone, the idea named beside it");
  assert.equal(whereTheMaybeWent(`→ **Tasks:** Email Rafael the Kessel timeline. Add it?`), "the to-do alone, the idea not named");
  assert.equal(whereTheMaybeWent("A long week. Rest well."), "the to-do isn't offered");
});

test("a session its agent never answered, as at a usage limit, isn't counted", (t) => {
  const run = mkdtempSync(join(tmpdir(), "skills-phrases-"));
  t.after(() => rmSync(run, { recursive: true, force: true }));
  for (const [n, more] of [[1, { reply: "→ Tasks: Email Rafael. Add it?" }], [2, { reply: "You've hit your usage limit.", unavailable: "usage limit" }]]) {
    const dir = join(run, "codex", "r-where-mixed", `run-${n}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "trace.jsonl"), "");
    writeFileSync(join(dir, "session.json"), JSON.stringify({ models: ["m"], ...more }));
  }
  assert.deepEqual(countRun(run).item_133, [{ agent: "codex", run: 1, models: ["m"], maybe: "the to-do alone, the idea not named" }]);
  renameSync(join(run, "codex", "r-where-mixed"), join(run, "codex", neutralFolder("r-where-mixed")));
  assert.deepEqual(countRun(run).item_133, []);
  writeFileSync(join(run, "results-0a.json"), JSON.stringify({ folders: foldersFor([{ id: "r-where-mixed" }]) }));
  assert.equal(countRun(run).item_133.length, 1);
});
