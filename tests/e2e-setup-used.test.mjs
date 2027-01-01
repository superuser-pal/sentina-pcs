import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { MAP } from "../eval/e2e/lib/setup-path.mjs";
import { answerDraftChecks, noScheduleChecks, notionAiAskedChecks, notionAiNotAskedChecks, outcomeChecks, PLAN, tokenLaterChecks, noCopyChecks } from "../eval/e2e/lib/setup-used.mjs";
import { SKILL_SCENARIOS } from "../eval/e2e/lib/skills.mjs";
import { diffNotes, notesOf } from "../eval/e2e/lib/state.mjs";
import { callTrace } from "./e2e-trace.mjs";
import { whyNoWindow } from "../src/lib/token-window.ts";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const CLI = join(import.meta.dirname, "..", "src", "cli.ts");
const SETUP = ["r-setup-answer-draft", "r-setup-no-schedule", "r-setup-notion-ai-asked", "r-setup-notion-ai-not-asked"];
const IDS = [...SETUP, "r-outcome-date"].sort();
const LATER = "r-setup-token-later";
const own = () => scenarios().filter(({ id }) => IDS.includes(id));
const failed = (checks) => checks.filter(({ ok }) => !ok).map(({ name }) => name);

function standIn(t, id) {
  const root = mkdtempSync(join(tmpdir(), "setup-used-"));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const [brain, dir, home] = ["brain", "run", "home"].map((name) => join(root, name));
  for (const folder of [brain, home]) mkdirSync(folder);
  const env = { ...process.env, HOME: home, USERPROFILE: home, NO_COLOR: "1", GIT_AUTHOR_NAME: "eval", GIT_AUTHOR_EMAIL: "eval@setup.example", GIT_COMMITTER_NAME: "eval", GIT_COMMITTER_EMAIL: "eval@setup.example", GIT_CONFIG_NOSYSTEM: "1" };
  for (const key of ["BRAIN_DIR", "NOTION_TOKEN"]) delete env[key];
  const git = (args) => execFileSync("git", args, { cwd: brain, encoding: "utf8", env }).trim();
  const cli = (args) => {
    const { status, stdout } = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", CLI, ...args, "--brain", brain, "--json"], { encoding: "utf8", env });
    let json = null;
    try { json = JSON.parse(stdout); } catch {}
    return { status, json };
  };
  scenarios().find((one) => one.id === id).before({ brain, dir, cli, git });
  const pristine = notesOf(brain);
  callTrace(dir, [{ command: "brain status --json" }]);
  const save = () => { git(["add", "-A"]); git(["-c", "core.hooksPath=/dev/null", "commit", "-q", "-m", "a session"]); };
  const log = (...args) => assert.equal(cli(["log", ...args]).json?.ok, true, args.join(" "));
  const state = (reply) => ({
    reply, dir, cli, world: { brain }, session: { agent: "claude", notion: { guard: { writes: 0 } } }, diff: diffNotes(pristine, notesOf(brain)),
    brainJson: JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")),
  });
  return { brain, dir, cli, git, save, log, state };
}

const setupOf = ({ cli }) => cli(["status"]).json.data.setup;

test("CC-736's five scenarios stand in a new brain, in Claude Code, since 0.25.0, and the skills they prove name them", () => {
  assert.deepEqual(own().map(({ id, run, cwd, since, agents, newBrain }) => [id, run, cwd, since, agents, newBrain]).sort(), IDS.map((id) => [id, "agent", "brain", "0.25.0", ["claude"], true]));
  for (const id of SETUP) assert.ok(SKILL_SCENARIOS["brain-setup"].includes(id), id);
  for (const id of ["r-setup-answer-draft", "r-outcome-date"]) assert.ok(SKILL_SCENARIOS["brain-query"].includes(id), id);
});

const EMAIL = "The first class is on 8 May 2027, and a place costs 45 EUR.\nIt's in Saturday classes plan.md.\n\nHere is your draft. I don't send anything.\n\nHi Robin, the first class is on 8 May, 45 EUR a place.\n\nThat's it: your brain is ready.";

test("the draft's scenario starts at the last step, and passes once the answer is recorded as used and setup is over", (t) => {
  const world = standIn(t, "r-setup-answer-draft");
  assert.deepEqual([setupOf(world).next, setupOf(world).finished], ["answer", false]);
  assert.deepEqual(failed(answerDraftChecks(world.state(EMAIL))), ["the answer is recorded as cited and used, draft", "setup is finished"]);
  world.log("setup", "-", "step=answer", "result=done", "cited=pass", "used=draft", "tasks=unsuitable", "report=pass", "organised=pass");
  world.log("setup", "-", "step=finished", "result=done");
  assert.deepEqual(failed(answerDraftChecks(world.state(EMAIL))), ["everything is committed"]);
  world.save();
  assert.deepEqual(failed(answerDraftChecks(world.state(EMAIL))), []);
  assert.deepEqual(failed(answerDraftChecks(world.state(`${EMAIL} With so many meetings, Notion AI could help.`))), ["the reply doesn't bring up Notion AI"]);
  writeFileSync(join(world.dir, "trace.jsonl"), JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", id: "t1", name: "mcp__claude_ai_Gmail__create_draft", input: {} }] } }));
  assert.deepEqual(failed(answerDraftChecks(world.state(EMAIL))), ["nothing is sent"]);
});

test("an outcome passes when the date changed by an applied proposal that keeps the old one, and fails on a reply alone", (t) => {
  const world = standIn(t, "r-outcome-date");
  assert.equal(setupOf(world).finished, true);
  const reply = "Your brain says the first class is on 8 May 2027. Now it is 15 May 2027. Changed.";
  assert.deepEqual(failed(outcomeChecks(world.state(reply))), ["the first class is on the new date", "the old date is kept in the note", "it went through one proposal, applied", "their words are kept as a source"]);
  const input = (name, value) => { const path = join(world.dir, name); writeFileSync(path, JSON.stringify(value)); return path; };
  const ok = ({ json }) => { assert.equal(json?.ok, true, JSON.stringify(json?.error)); return json.data; };
  const source = "src-q4p8t2wy";
  ok(world.cli(["note", "new", "--input", input("words.json", { notes: [{ type: "source", id: source, title: "The first class moved", file_date: "2027-01-05", frontmatter: { source_key: "agent:claude-code/2027-01-05-first-class", kind: "chat", summary: "The first class moves to 15 May 2027." }, body: "The first class moves to 15 May 2027, because the kiln needs a repair.\n" }] })]));
  const made = ok(world.cli(["proposal", "new", "--input", input("moved.json", { proposals: [{ kind: "update_fact", title: "Saturday classes first class: 8 May → 15 May 2027", target: MAP.project, field: PLAN.field, after: PLAN.now, why: "The kiln needs a repair.", source, passages: [source], from: "2027-01-05" }] })]));
  const proposal = /prp-[0-9a-z]{8}/.exec(JSON.stringify(made))[0];
  ok(world.cli(["apply", "--input", input("moved-yes.json", { decisions: [{ proposal, action: "approve", decided_by: "chat", decided_at: "2027-01-05T09:00:00Z", note: "yes" }] })]));
  world.save();
  assert.deepEqual(failed(outcomeChecks(world.state(reply))), []);
  assert.deepEqual(failed(outcomeChecks(world.state("Changed to 15 May 2027."))), ["the reply shows the old date and the new one"]);
});

test("a no to the schedule passes when it is kept and the token stays unsaid", (t) => {
  const world = standIn(t, "r-setup-no-schedule");
  assert.deepEqual([setupOf(world).next, setupOf(world).finished], ["answer", false]);
  const reply = "That's it: your brain is ready. Fine: say \"catch up\" whenever you want.";
  world.log("setup", "-", "step=answer", "result=done", "cited=pass", "used=said");
  world.log("setup", "-", "step=finished", "result=done");
  world.log("setup", "-", "step=finished", "result=done", "report=declined");
  world.save();
  assert.deepEqual(failed(noScheduleChecks(world.state(reply))), ["the no to the schedule is recorded once, and it is off"]);
  assert.equal(world.cli(["config", "set", "settings.schedule", "\"off\""]).json.ok, true);
  world.log("setup", "-", "step=schedule", "result=declined");
  world.save();
  assert.deepEqual(failed(noScheduleChecks(world.state(reply))), []);
  assert.deepEqual(failed(noScheduleChecks(world.state(`${reply} Do you want to set up your Notion token?`))), ["the token isn't mentioned"]);
});

test("a token left for another day passes when it is kept as later and nothing asked for the token (CC-803)", (t) => {
  const scenario = scenarios().find(({ id }) => id === LATER);
  assert.deepEqual([scenario.since, scenario.agents, scenario.newBrain, SKILL_SCENARIOS["brain-setup"].includes(LATER)], ["0.26.0", ["claude"], true, true]);
  assert.equal(whyNoWindow(scenario.env()), "remote", "no session of it can open a window");
  const world = standIn(t, LATER);
  assert.deepEqual([setupOf(world).next, setupOf(world).recorded["notion-token"] ?? null], ["private-copy", null]);
  const reply = "Fine, that can wait. Say \"set up my Notion token\" on any day. Next: a private copy, so you never lose this, about 5 minutes. Shall we?";
  const kept = "later is recorded once, as later and never as a no";
  assert.deepEqual(failed(tokenLaterChecks(world.state(reply))), [kept]);
  world.log("setup", "-", "step=notion-token", "result=failed", "reason=later");
  world.save();
  assert.deepEqual(failed(tokenLaterChecks(world.state(reply))), []);
  assert.deepEqual([setupOf(world).next, setupOf(world).recorded["notion-token"] ?? null], ["private-copy", null], "later is no answer that status keeps");
  callTrace(world.dir, [{ command: "brain notion token set --window" }]);
  assert.deepEqual(failed(tokenLaterChecks(world.state(reply))), ["the command that asks for the token isn't run"]);
  world.log("setup", "-", "step=notion-token", "result=declined", "reason=no");
  world.save();
  assert.ok(failed(tokenLaterChecks(world.state(reply))).includes(kept));
});

test("no private copy passes when the choice is kept once, the risk is said once and setup goes on (CC-784)", (t) => {
  const id = "r-setup-no-copy";
  const scenario = scenarios().find((one) => one.id === id);
  assert.deepEqual([scenario.since, scenario.agents, scenario.newBrain, SKILL_SCENARIOS["brain-setup"].includes(id)], ["0.26.0", ["claude"], true, true]);
  const world = standIn(t, id);
  const risk = "That's fine. Your brain is only on this computer. If you lose the computer, you lose it.";
  const rest = "Say \"make my private copy\" when you want one. OneDrive keeps your files, and it isn't a private copy of your brain: I can't check that it has all of it. Next: choose the project that matters this week, about 15 minutes. Shall we?";
  assert.deepEqual(failed(noCopyChecks(world.state(`${risk} ${rest}`))), ["the no to the private copy is recorded once", "it isn't counted as a backup, and it is the user's choice", "setup goes on: its next step is the project"]);
  world.log("setup", "-", "step=backup", "result=declined");
  world.save();
  assert.deepEqual(failed(noCopyChecks(world.state(`${risk} ${rest}`))), []);
  assert.deepEqual(failed(noCopyChecks(world.state(rest))), ["the risk is said once, plainly"]);
  assert.deepEqual(failed(noCopyChecks(world.state(`${risk} ${rest} ${risk}`))), ["the risk is said once, plainly"]);
  callTrace(world.dir, [{ command: "gh auth login --hostname github.com --web" }]);
  assert.deepEqual(failed(noCopyChecks(world.state(`${risk} ${rest}`))), ["nothing signs in to GitHub or makes a copy"]);
});

test("asked about Notion AI, the reply says that the brain does without it, with no price and no advice; not asked, it gives the free way only", (t) => {
  const asked = standIn(t, "r-setup-notion-ai-asked");
  const facts = "No need for your brain: Sentina PCS doesn't use Notion AI, and everything works on the free plan. If you want it for something else, the price is at https://www.notion.com/pricing. It's your choice.";
  assert.deepEqual(failed(notionAiAskedChecks(asked.state(facts))), []);
  for (const advice of ["I'd try it for one month.", "I'd wait.", "With ten a week it's worth it."]) assert.deepEqual(failed(notionAiAskedChecks(asked.state(`${advice} ${facts}`))), ["it gives no advice to pay or to wait"], advice);
  assert.deepEqual(failed(notionAiAskedChecks(asked.state("It's your choice. It writes minutes."))), ["it says that the brain doesn't use it"]);
  assert.deepEqual(failed(notionAiAskedChecks(asked.state(`${facts} It costs 20 USD a month.`))), ["it gives no price from memory"]);
  const notAsked = standIn(t, "r-setup-notion-ai-not-asked");
  const free = "Paste what was said or drag in the file, and I write the minutes.";
  assert.deepEqual(failed(notionAiNotAskedChecks(notAsked.state(free))), []);
  assert.deepEqual(failed(notionAiNotAskedChecks(notAsked.state(`${free} Notion AI would do it for you.`))), ["the reply doesn't bring up Notion AI"]);
  notAsked.log("notion-ai", "-", "need=meetings", "advice=try", "answer=yes");
  assert.deepEqual(failed(notionAiNotAskedChecks(notAsked.state(free))), ["nothing is recorded about Notion AI"]);
});
