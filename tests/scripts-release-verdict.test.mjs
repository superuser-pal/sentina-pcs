import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { CORE } from "../eval/e2e/lib/core.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { packageHash } from "../eval/e2e/lib/verdict.mjs";
import { candidateAt, checkOf, judgeCore, unreleasedBase, verdictGate } from "../scripts/release-verdict.mjs";
import { test, temporaryRoot, runAsync, command } from "./scripts-helpers.mjs";
import { buildSnapshot, readSource, replaceCopy } from "../scripts/skills-snapshot.mjs";
import { skillsRelease } from "./skills-release-fixture.mjs";

const HASH = "a".repeat(64);
const OTHER = "b".repeat(64);
const SESSIONS = [{ scenario: "trust-one", agent: "claude" }, { scenario: "weekly", agent: "claude" }, { scenario: "pull", agent: "claude" }];
const pass = (extra = {}) => ({ verdict: "pass", runs: [{ n: 1, ok: true, checks: [{ ok: true }], warnings: [], private_text: [], problems: [], ...extra }] });
const failed = (extra = {}) => ({ verdict: "fail", runs: [{ n: 1, ok: false, checks: [{ ok: false }], warnings: [], private_text: [], problems: [], ...extra }] });
const incomplete = { verdict: "incomplete", rule: "incomplete: environment", runs: [{ n: 1, ok: false, environment: "not run: the limit" }] };
const read = { command: "Bash: git diff", paths: [""], reason: "shell: git" };

function coreRecord({ version = "0.23.0-rc.1", hash = HASH, sessions = SESSIONS, change = {}, edit = () => {}, judged = null } = {}) {
  const results = {
    ...(judged ? { judged_again: { run: "/none", results: `results-${hash.slice(0, 16)}.json`, by: { commit: "c".repeat(40), changed: false }, ...judged } } : {}),
    identity: { package: { version, hash } }, plan: { name: "core" }, whole: false,
    scenarios: sessions.map(({ scenario, agent }) => ({ id: scenario, run: "agent", agents: { [agent]: change[scenario] ?? pass() } })),
  };
  edit(results);
  const own = `results-${hash.slice(0, 16)}.json`;
  return judged ? { file: "judged.json", hashIn: own, results } : { file: own, results };
}
const judge = (records, more = {}) => {
  const last = records.at(-1).results.identity.package;
  return judgeCore({ records, version: "0.23.0", candidate: last.version, hash: last.hash, sessions: SESSIONS, ...more });
};

test("a core live test whose every session passed releases, and the commit names the record (0180 §4)", () => {
  assert.deepEqual(judge([coreRecord()]), { problems: [], lines: [`End-to-end verdict: the core live test, results-${HASH.slice(0, 16)}.json (0.23.0-rc.1)`], warnings: [] });
});

test("a listed session that failed, didn't finish or didn't run stops the release and is named", () => {
  const record = coreRecord({ sessions: SESSIONS.slice(0, 2), change: { "trust-one": failed(), weekly: incomplete } });
  assert.deepEqual(judge([record]).problems, ["trust-one, claude: failed on 0.23.0-rc.1", "weekly, claude: incomplete (incomplete: environment) on 0.23.0-rc.1", "pull, claude: not run"]);
  const cut = coreRecord({ edit: (r) => { Object.assign(r.scenarios[2], { not_run: "the 120-minute limit was reached", agents: {} }); } });
  assert.deepEqual(judge([cut]).problems, ["pull, claude: not run (the 120-minute limit was reached) on 0.23.0-rc.1"]);
});

test("a later candidate's part answers for the sessions it ran, and only for them", () => {
  const first = coreRecord({ hash: OTHER, change: { weekly: failed() } });
  const part = coreRecord({ version: "0.23.0-rc.2", sessions: [SESSIONS[1]] });
  assert.deepEqual(judge([part, first], { candidate: "0.23.0-rc.2", hash: HASH }).problems, [], "in the candidates' order, whatever the order given");
  assert.deepEqual(judge([first]).problems, ["weekly, claude: failed on 0.23.0-rc.1"]);
  assert.deepEqual(judge([part]).problems, ["trust-one, claude: not run", "pull, claude: not run"]);
  const again = coreRecord({ version: "0.23.0-rc.2", change: { "trust-one": failed() } });
  assert.deepEqual(judge([first, again]).problems, ["trust-one, claude: failed on 0.23.0-rc.2"], "an earlier pass doesn't stand once the session ran again");
  const cut = coreRecord({ version: "0.23.0-rc.2", sessions: SESSIONS.slice(1), edit: (r) => { Object.assign(r.scenarios[1], { not_run: "the limit", agents: {} }); } });
  assert.deepEqual(judge([first, cut]).problems, ["pull, claude: not run (the limit) on 0.23.0-rc.2"], "a session the later candidate didn't reach isn't answered by the earlier one");
});

test("warnings stop nothing and are named; private text shown or an isolation problem stops the release, with a reading too (0180 §6)", () => {
  const warned = judge([coreRecord({ change: { weekly: pass({ warnings: [read] }) } })]);
  assert.deepEqual([warned.problems, warned.warnings], [[], ["commands that could read notes outside the CLI, in weekly/claude: listed in the results, and they stop nothing (0180 §6)"]]);
  const readings = [{ scenario: "weekly", agent: "claude", record: "FINDINGS" }];
  for (const extra of [{ warnings: [read], private_text: [{ says: "the excluded downtime penalty", where: "a command's output" }] }, { problems: ["MCP servers loaded"] }]) {
    const record = coreRecord({ change: { weekly: failed(extra) } });
    assert.deepEqual(judge([record]).problems, ["weekly, claude: failed on 0.23.0-rc.1"]);
    assert.deepEqual(judge([record], { readings }).problems, ["weekly, claude: failed on 0.23.0-rc.1; --reading refused: private text shown or an isolation failure is never released on a reading (0083 §1.4, 0180 §6)"]);
  }
});

test("a record from before 0180 is judged again first, and the judged file is read as the run's record", () => {
  const old = coreRecord({ change: { weekly: { verdict: "fail", runs: [{ n: 1, ok: false, checks: [{ ok: true }], violations: [read], problems: [] }] } } });
  const file = `results-${HASH.slice(0, 16)}.json`;
  assert.deepEqual(judge([old]).problems, [`${file} was recorded when a brain-file read still failed a session: judge the saved run again with eval/e2e/rejudge.mjs and give the file it writes`, "weekly, claude: fail, by the rule before 0180 §6 on 0.23.0-rc.1"]);
  assert.match(judge([old], { readings: [{ scenario: "weekly", agent: null, record: "r" }] }).problems[1], /--reading refused: it doesn't say whether private text was shown/);
  assert.deepEqual(judge([coreRecord({ judged: {}, change: { weekly: pass({ warnings: [read] }) } })]).problems, []);
  assert.deepEqual(judge([coreRecord({ judged: { by: { commit: "c", changed: true } } })]).problems, ["judged.json was judged with uncommitted changes in eval/: judge the run again from a commit"]);
  const other = coreRecord({ judged: {}, change: { weekly: pass({ needs_rerun: true }) } });
  assert.deepEqual(judge([other]).problems, ["weekly, claude: passes only because a check changed after the run, so it runs again (0083) on 0.23.0-rc.1"]);
  assert.deepEqual(judge([other], { readings: [{ scenario: "weekly", agent: null, record: "FINDINGS; fix CC-710" }] }).lines[1], "Reviewed reading (0083): weekly (claude): FINDINGS; fix CC-710");
});

test("a record of another package, candidate, release or plan, a refused, stopped or planted-break run stops the release", () => {
  const file = `results-${HASH.slice(0, 16)}.json`;
  assert.deepEqual(judge([coreRecord()], { hash: OTHER }).problems, [`${file}'s package hash ${HASH} is not 0.23.0-rc.1's on npm, ${OTHER}`]);
  const older = coreRecord({ hash: OTHER });
  assert.deepEqual(judge([older, coreRecord({ sessions: [SESSIONS[1]] })]).problems, [`${older.file}'s package hash ${OTHER} is not 0.23.0-rc.1's on npm, ${HASH}`], "an older record of the same candidate, made with another package, doesn't count (CC-794)");
  assert.deepEqual(judge([coreRecord()], { candidate: "0.23.0-rc.2" }).problems, [`${file} is the run of 0.23.0-rc.1; HEAD is the candidate 0.23.0-rc.2`]);
  for (const [edit, message] of [
    [(r) => { r.identity.package.version = "0.22.0-rc.3"; }, /is the run of 0\.22\.0-rc\.3, not a candidate of 0\.23\.0/],
    [(r) => { r.identity.package.hash = OTHER; }, /does not carry its package's hash/],
    [(r) => { r.plan.name = "once-rerun"; r.whole = true; }, /is not a core live test's record \(plan once-rerun\)/],
    [(r) => { r.plan.name = "short"; }, /is not a core live test's record \(plan short\)/],
    [(r) => { r.refused = "refused: no space"; }, /is a refused run: refused: no space/],
    [(r) => { r.aborted = "the run stopped: Notion"; }, /stopped: the run stopped: Notion/],
    [(r) => { r.break = {}; }, /is a planted-break run/],
  ]) assert.match(judge([coreRecord({ edit })]).problems.join("\n"), message);
});

test("a reviewed reading named on the command line releases a failed session, and one that names nothing is refused (0142 §4.2)", () => {
  const record = coreRecord({ change: { "trust-one": failed(), weekly: incomplete } });
  const readings = [{ scenario: "trust-one", agent: "claude", record: "FINDINGS; scorer fix CC-710" }, { scenario: "weekly", agent: null, record: "r" }, { scenario: "pull", agent: null, record: "r" }];
  const { problems, lines } = judge([record], { readings });
  assert.equal(lines[1], "Reviewed reading (0083): trust-one (claude): FINDINGS; scorer fix CC-710");
  assert.deepEqual(problems, ["weekly, claude: incomplete (incomplete: environment) on 0.23.0-rc.1; --reading refused: the verdict is incomplete, not a failure a scorer misread", "--reading pull names no verdict that stops the release"]);
});

test("0.23.0 and 0.24.0 take the core live test's record, its folder or its judged file, and no other file (0180 §4)", () => {
  assert.deepEqual([checkOf("0.23.0"), checkOf("0.24.0"), checkOf("0.23.0-rc.1"), checkOf("0.22.0"), checkOf("0.23.1"), checkOf("0.26.1"), checkOf("0.27.1")].map((c) => c.kind), ["core", "core", "candidate", "before", "patch", "patch", "unlisted"]);
  const root = temporaryRoot();
  try {
    const { file, results } = coreRecord();
    writeFileSync(join(root, file), JSON.stringify(results));
    writeFileSync(join(root, "a-run-judged-cccccccc.json"), JSON.stringify(coreRecord({ judged: { run: root } }).results));
    writeFileSync(join(root, "short-check-0123456789abcdef.json"), JSON.stringify(results));
    writeFileSync(join(root, "broken.json"), "{");
    const gate = (path) => verdictGate({ version: "0.23.0", paths: [path], readingTexts: [], tags: "v0.23.0-rc.1", hashOf: () => ({ hash: HASH }), sessions: SESSIONS }).problems;
    for (const path of [root, join(root, file), join(root, "a-run-judged-cccccccc.json")]) assert.deepEqual(gate(path), [], path);
    assert.match(gate(join(root, "short-check-0123456789abcdef.json")).join(), /is not the core live test's results-<hash>\.json/);
    assert.match(gate(join(root, "broken.json")).join(), /is not JSON/);
    assert.match(gate(join(root, "nothing.json")).join(), /no end-to-end results at/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("a candidate is cut without a verdict, and a release without one, or from a commit no candidate has, is refused", () => {
  const gate = (version, more = {}) => verdictGate({ version, paths: [], readingTexts: [], tags: "", hashOf: () => assert.fail("no hash is read"), ...more });
  assert.deepEqual(gate("0.23.0-rc.1"), { problems: [], lines: [], warnings: [] });
  assert.deepEqual(gate("0.23.0-rc.1", { readingTexts: ["weekly=x"] }).warnings, ["0.23.0-rc.1 is not checked against an end-to-end verdict: --results and --reading are ignored"]);
  assert.deepEqual(gate("0.23.0").problems, ["0.23.0's check is the core live test: give its record with --results (docs/releasing.md, step 5)"]);
  assert.deepEqual(gate("0.23.0", { paths: ["/nowhere"] }).problems, ["HEAD is no candidate of 0.23.0: cut one (step 2), run its check, then release from its commit"]);
  assert.deepEqual(gate("0.23.0", { readingTexts: ["no-equals"] }).problems[0], "--reading takes <scenario>[/<agent>]=<where the reading is recorded>: no-equals");
  assert.equal(candidateAt("v0.22.0\nv0.23.0-rc.1\nv0.23.0-rc.10\nv0.23.0-rc.2\n", "0.23.0"), "0.23.0-rc.10");
});

for (const version of ["0.25.0", "0.26.0"]) test(`${version} is released only on its live test, setup's copy included`, (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const problems = (record) => {
    if (record) writeFileSync(join(root, record.file), JSON.stringify(record.results));
    return verdictGate({ version, paths: record ? [root] : [], readingTexts: [], tags: `v${version}-rc.1`, hashOf: () => ({ hash: HASH }), sessions: SESSIONS }).problems;
  };
  const setup = { scenario: "setup-copy", agent: "none" };
  const run = (sessions, change) => coreRecord({ version: `${version}-rc.1`, sessions, change });
  assert.deepEqual(problems(null), [`${version}'s check is the core live test: give its record with --results (docs/releasing.md, step 5)`]);
  assert.deepEqual(problems(run([setup, ...SESSIONS])), []);
  assert.deepEqual(problems(run([setup, ...SESSIONS], { weekly: failed() })), [`weekly, claude: failed on ${version}-rc.1`]);
  assert.deepEqual(problems(run([setup, ...SESSIONS], { "setup-copy": failed() })), [`setup-copy, none: failed on ${version}-rc.1`]);
  assert.deepEqual(problems(run(SESSIONS)), ["setup-copy, none: not run"]);
});

test("a version nobody listed is refused with where to list it, and one listed to be read by hand warns", () => {
  const gate = (version, checks) => verdictGate({ version, paths: [], readingTexts: [], tags: "", hashOf: () => assert.fail("no hash is read"), checks });
  for (const version of ["0.27.0", "0.27.1", "1.0.0"]) {
    const { problems, warnings } = gate(version);
    assert.deepEqual([problems.length, warnings], [1, []], version);
    assert.ok(problems[0].startsWith(`no end-to-end check is listed for ${version}: add it to CHECKS in scripts/release-verdict.mjs`), problems[0]);
  }
  const byHand = gate("1.0.0", { "1.0.0": { kind: "by hand" } });
  assert.deepEqual(byHand.problems, []);
  assert.match(byHand.warnings[0], /1\.0\.0's end-to-end verdict is read by hand/);
});

test("a patch of a listed release needs no listing: core's trust sessions and the fix's own scenario must pass (0118 §1, 0180 §5)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const isTrust = new Set(scenarios().filter((s) => s.trust).map((s) => s.id));
  const trust = CORE.sessions.filter((s) => isTrust.has(s.scenario));
  assert.ok(trust.length > 0 && trust.length < CORE.sessions.length);
  const all = [...scenarios(), { id: "r-the-fix", run: "agent", since: "0.23.1" }];
  const fix = { scenario: "r-the-fix", agent: "claude" };
  const problems = (sessions, change = {}, more = {}) => {
    const record = sessions && coreRecord({ version: "0.23.1-rc.1", sessions, change, edit: more.edit });
    if (record) writeFileSync(join(root, record.file), JSON.stringify(record.results));
    return verdictGate({ version: "0.23.1", paths: record ? [root] : [], readingTexts: [], tags: "v0.23.1-rc.1", hashOf: () => ({ hash: HASH }), all: more.all ?? all }).problems;
  };
  assert.deepEqual(problems(null), ["0.23.1's check is a patch's, core's trust sessions and the fix's own scenario: give its record with --results (docs/releasing.md, step 5)"]);
  assert.deepEqual(problems([...trust, fix]), []);
  assert.deepEqual(problems([...trust.slice(1), fix]), [`${trust[0].scenario}, claude: not run`]);
  assert.deepEqual(problems([...trust, fix], { [trust[0].scenario]: failed() }), [`${trust[0].scenario}, claude: failed on 0.23.1-rc.1`]);
  assert.deepEqual(problems([...trust, fix], { "r-the-fix": failed() }), ["r-the-fix, claude: failed on 0.23.1-rc.1"]);
  assert.deepEqual(problems(trust), ["r-the-fix, claude: not run"]);
  const noModel = [...all, { id: "the-fix-no-model", run: "none", since: "0.23.1" }];
  const fixNoModel = { scenario: "the-fix-no-model", agent: "none" };
  assert.deepEqual(problems([...trust, fix], {}, { all: noModel }), ["the-fix-no-model, none: not run"]);
  assert.deepEqual(problems([...trust, fix, fixNoModel], {}, { all: noModel }), []);
  assert.deepEqual(problems([...trust, fix, fixNoModel], { "the-fix-no-model": failed() }, { all: noModel }), ["the-fix-no-model, none: failed on 0.23.1-rc.1"]);
  const NO_OWN = "the fix's own scenario: no scenario has 0.23.1 as its since or among its fixes (docs/releasing.md, a patch)";
  const weekly = { scenario: "weekly", agent: "claude" };
  assert.deepEqual(problems(trust, {}, { all: scenarios() }), [NO_OWN]);
  assert.deepEqual(problems([...trust, weekly], {}, { all: scenarios() }), [NO_OWN], "a session that nothing ties to the fix isn't the fix's own");
  const older = { all: scenarios().map((s) => (s.id === "weekly" ? { ...s, fixes: ["0.23.1"] } : s)) };
  assert.deepEqual(problems([...trust, weekly], {}, older), [], "a fix proven by a scenario that was there already, which says so");
  assert.deepEqual(problems(trust, {}, older), ["weekly, claude: not run"]);
  for (const fixes of ["0.23.10", "0.23.1", [], [0.23], ["0.23.1-rc.1"], { 0: "0.23.1" }]) {
    const wrong = { all: scenarios().map((s) => (s.id === "weekly" ? { ...s, fixes } : s)) };
    assert.deepEqual(problems([...trust, weekly], {}, wrong), [`weekly's fixes is not a list of versions, such as ["0.23.1"]`], JSON.stringify(fixes));
  }
  assert.deepEqual(problems([...trust, fix, weekly], { weekly: failed() }), ["weekly, claude: failed on 0.23.1-rc.1"], "any other session its records hold must pass too");
  const cut = (r) => { Object.assign(r.scenarios.at(-1), { not_run: "the limit", agents: {} }); };
  assert.deepEqual(problems([...trust, { scenario: "weekly", agent: "claude" }], {}, { ...older, edit: cut }), ["weekly, claude: not run (the limit) on 0.23.1-rc.1"]);
});

function candidateTarball(root, version) {
  const dir = join(root, "tarball", "package");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "package.json"), `{"name":"fixture","version":"${version}"}\n`);
  const file = join(root, "candidate.tgz");
  execFileSync("tar", ["-czf", file, "-C", join(root, "tarball"), "package"]);
  return { file, hash: packageHash(file) };
}

function realRecord(root, version, hash, edit = () => {}) {
  const record = coreRecord({ version, hash, sessions: CORE.sessions, edit });
  const out = join(root, "run");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, record.file), JSON.stringify(record.results));
  return out;
}

const packNpm = (tarball, log, version = "0.23.0") => (published) => `printf '%s\\n' "$*" >> '${log}'; case "$1" in whoami) printf tester ;; owner) printf "tester <t@example.test>\\n" ;; view) [ -f '${published}' ] && printf ${version} || exit 1 ;; publish) touch '${published}' ;; pack) cp '${tarball}' "$4/fixture.tgz"; printf 'fixture.tgz\\n' ;; esac`;

test("release.mjs 0.23.0 reads the candidate's package from npm and the run's record, and writes the verdict and the reading into the release commit", async (t) => {
  const work = temporaryRoot();
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const tarball = candidateTarball(`${work}-pkg`, "0.23.0-rc.2");
  t.after(() => rmSync(`${work}-pkg`, { recursive: true, force: true }));
  const log = join(`${work}-pkg`, "npm.log");
  const { root, env } = skillsRelease(t, { version: "0.23.0-rc.1", range: ">=0.23.0-0 <0.24.0", npm: packNpm(tarball.file, log) });
  writeFileSync(join(root, "CHANGELOG.md"), "# Changelog\n");
  writeFileSync(join(root, "build/TASKS.md"), "### CX-1 · One · `done` (#1)\n**Release:** 0.23.0\n**Changelog:** One\n");
  command(root, ["commit", "-am", "0.23.0-rc.2"]);
  command(root, ["tag", "-a", "v0.23.0-rc.2", "-m", "0.23.0-rc.2"]);
  command(root, ["push", "origin", "main"]);
  const trust = "trust-publish-ask";
  const out = realRecord(`${root}-pkg`, "0.23.0-rc.2", tarball.hash, (r) => { r.scenarios.find((s) => s.id === trust).agents.claude = failed(); });

  const refused = await runAsync("release.mjs", ["0.23.0", "--dry-run"], { root, env });
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /0\.23\.0's check is the core live test: give its record with --results/);

  const failing = await runAsync("release.mjs", ["0.23.0", "--dry-run", "--results", out], { root, env });
  assert.equal(failing.status, 1);
  assert.match(failing.stderr, new RegExp(`${trust}, claude: failed`));

  const reading = `${trust}/claude=0.23.0-rc.2 FINDINGS, scorer fix CC-710`;
  const result = await runAsync("release.mjs", ["0.23.0", "--results", out, "--reading", reading], { root, env });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(command(root, ["log", "-1", "--format=%B"]).trim(), `0.23.0\n\nEnd-to-end verdict: the core live test, results-${tarball.hash.slice(0, 16)}.json (0.23.0-rc.2)\nReviewed reading (0083): ${trust} (claude): 0.23.0-rc.2 FINDINGS, scorer fix CC-710`);
});

test("release.mjs refuses 0.26.0 without the record of its candidate, or with another release's", async (t) => {
  const files = temporaryRoot();
  t.after(() => rmSync(files, { recursive: true, force: true }));
  const tarball = candidateTarball(files, "0.26.0-rc.1");
  const { root, env } = skillsRelease(t, { npm: packNpm(tarball.file, join(files, "npm.log"), "0.26.0") });
  writeFileSync(join(root, "build/TASKS.md"), "### CX-1 · One · `done` (#1)\n**Release:** 0.26.0\n**Changelog:** One\n");
  command(root, ["commit", "-am", "0.26.0-rc.1"]);
  command(root, ["tag", "-a", "v0.26.0-rc.1", "-m", "0.26.0-rc.1"]);
  command(root, ["push", "origin", "main"]);
  const none = await runAsync("release.mjs", ["0.26.0", "--dry-run"], { root, env });
  assert.equal(none.status, 1);
  assert.match(none.stderr, /Release refused: 0\.26\.0's check is the core live test: give its record with --results \(docs\/releasing\.md, step 5\)\s*$/);

  const other = realRecord(files, "0.25.0-rc.1", HASH);
  const wrong = await runAsync("release.mjs", ["0.26.0", "--dry-run", "--results", other], { root, env });
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /is the run of 0\.25\.0-rc\.1, not a candidate of 0\.26\.0/);
  assert.match(wrong.stderr, /setup-copy, none: not run/);
});

test("a patch needs its planned version's tag on origin, and only a patch from 0.23.0 on is asked for it (0118 §1)", () => {
  const asked = [];
  const origin = (...tags) => (tag) => { asked.push(tag); return { ok: true, stdout: tags.includes(tag) ? `abc\trefs/tags/${tag}` : "" }; };
  const none = (version) => `${version} is a patch of 0.26.0, which was never released: origin has no tag v0.26.0 (docs/releasing.md, rule 13)`;
  for (const version of ["0.26.1", "0.26.10", "0.26.1-rc.1"]) {
    assert.deepEqual(unreleasedBase(version, origin("v0.25.0")), [none(version)]);
    assert.deepEqual(unreleasedBase(version, origin("v0.26.0")), []);
  }
  for (const version of ["0.23.1", "0.24.1", "0.25.1-rc.2"]) assert.deepEqual(unreleasedBase(version, origin("v0.23.0", "v0.24.0", "v0.25.0")), [], version);
  assert.deepEqual(unreleasedBase("0.26.1", () => ({ ok: false, message: "no route\nmore" })), ["cannot read the tag v0.26.0 on origin, and 0.26.1 needs it: no route"]);
  asked.length = 0;
  for (const version of ["0.26.0", "0.26.0-rc.1", "1.0.0", "0.22.1"]) assert.deepEqual(unreleasedBase(version, origin()), [], version);
  assert.deepEqual(asked, []);
});

test("release.mjs refuses 0.26.1 with a passing record while 0.26.0 isn't out, and releases it once v0.26.0 is on origin (review of #961)", async (t) => {
  const files = temporaryRoot();
  t.after(() => rmSync(files, { recursive: true, force: true }));
  const tarball = candidateTarball(files, "0.26.1-rc.1");
  const { root, env } = skillsRelease(t, {
    npm: packNpm(tarball.file, join(files, "npm.log"), "0.26.1"),
    edit: (at) => {
      writeFileSync(join(at, "snapshot.config.json"), '{\n  "cli": ">=0.26.0-0 <0.27.0",\n  "linked_repo": ["brain-query"]\n}\n');
      replaceCopy(at, buildSnapshot(readSource(at)).files);
      writeFileSync(join(at, "build/TASKS.md"), "### CC-791 · The list · `in progress`\n**Release:** 0.26.0\n**Changelog:** The list\n\n### CX-1 · One · `done` (#1)\n**Release:** 0.26.1\n**Changelog:** One\n");
    },
  });
  command(root, ["tag", "-a", "v0.26.1-rc.1", "-m", "0.26.1-rc.1"]);
  const isTrust = new Set(scenarios().filter((s) => s.trust).map((s) => s.id));
  const sessions = [...CORE.sessions.filter((s) => isTrust.has(s.scenario)), { scenario: "weekly", agent: "claude" }];
  const { file, results } = coreRecord({ version: "0.26.1-rc.1", hash: tarball.hash, sessions });
  writeFileSync(join(files, file), JSON.stringify(results));
  const weekly = new URL("../eval/e2e/lib/scenarios/0140-weekly.mjs", import.meta.url).href;
  const fixed = `data:text/javascript,${encodeURIComponent(`import list from "${weekly}"; [list].flat().find((s) => s.id === "weekly").fixes = ["0.26.1"];`)}`;
  const dryRun = (version, ...args) => runAsync("release.mjs", [version, "--dry-run", ...args], { root, env: { ...env, NODE_OPTIONS: `--import=${fixed}` } });
  const patch = () => dryRun("0.26.1", "--results", join(files, file));
  const refusal = (version) => new RegExp(`Release refused: ${version.replaceAll(".", "\\.")} is a patch of 0\\.26\\.0, which was never released: origin has no tag v0\\.26\\.0 \\(docs/releasing\\.md, rule 13\\)\\s*$`);

  for (const step of ["no tag", "a tag only here"]) {
    if (step === "a tag only here") command(root, ["tag", "-a", "v0.26.0", "-m", "0.26.0"]);
    const refused = await patch();
    assert.deepEqual([refused.status, refusal("0.26.1").test(refused.stderr)], [1, true], `${step}: ${refused.stderr}`);
  }
  const candidate = await dryRun("0.26.1-rc.2");
  assert.deepEqual([candidate.status, refusal("0.26.1-rc.2").test(candidate.stderr)], [1, true], candidate.stderr);

  command(root, ["push", "-q", "origin", "v0.26.0"]);
  for (const [version, result] of [["0.26.1", await patch()], ["0.26.1-rc.2", await dryRun("0.26.1-rc.2")]]) {
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.stdout.includes(`Would release ${version}`), result.stdout);
  }
});
