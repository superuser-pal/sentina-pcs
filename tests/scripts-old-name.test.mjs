import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

import { addressesThatChange, addressesThatStay } from "../scripts/old-name-list.mjs";
import { areaOf, filesHere, placesIn, problemsOf, readList, report, taskOf } from "../scripts/old-name.mjs";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const source = resolve(import.meta.dirname, "..");
const list = readList();
const finished = (...names) => ({ ...list, stays: list.stays.map(({ readBy, ...rule }) => ({ ...rule, from: "a test" })), finished: names });
const everyArea = list.areas.map(({ name }) => name);
const marksOf = (path, text) => placesIn({ path, text }, list).map(({ mark, rule }) => `${mark} ${rule?.id}`);

test("every place the old name is in has a mark, and nothing an installed brain depends on is gone", () => {
  assert.deepEqual(problemsOf(filesHere(), list), []);
});

test("what an installed brain depends on stays", () => {
  for (const [path, text, rule] of [
    ["src/lib/x.ts", "<!-- ultimate-brain:rules:start v1 -->", "file-markers"],
    ["src/lib/x.ts", "<!-- ultimate-brain:end -->", "file-markers"],
    ["docs/setup.md", "ultimate_brain_hook=secret-scan", "hook-marker"],
    ["docs/setup.md", "`~/.config/ultimate-brain/config.json`", "settings-folder"],
    ["src/lib/x.ts", "join(home, \".config\", \"ultimate-brain\", \"config.json\")", "settings-folder"],
    ["spec/cli/init.md", "C:\\Users\\<name>\\.config\\ultimate-brain\\config.json", "settings-folder"],
    ["brain/brain-sync/SKILL.md", "`Read(~/.ultimate-brain/weekly/**)`", "state-folder"],
    ["docs/setup.md", "~/Library/Logs/ultimate-brain/", "logs-folder"],
    ["docs/setup.md", "%LOCALAPPDATA%\\ultimate-brain\\tasks", "logs-folder"],
    ["docs/setup.md", "%LOCALAPPDATA%\\ultimate-brain\\logs\\", "logs-folder"],
    ["src/lib/x.ts", "join(localAppData(env, home), \"ultimate-brain\", \"tasks\")", "logs-folder"],
    ["src/lib/x.ts", "`eu.ultimate-brain.${label}.${job}`", "job-and-token-ids"],
    ["src/lib/x.ts", "\"eu.ultimate-brain.claude-token\"", "job-and-token-ids"],
    ["src/text/access.ts", "\"Ultimate Brain: your Notion token\"", "token-label"],
    ["src/text/access.ts", "\"Ultimate Brain: tu token de Notion\"", "token-label"],
    ["spec/cli/lint.md", "`ultimate-brain-skills 1.2.0`", "snapshot-name"],
    ["src/lib/x.ts", "[\"enabledPlugins\", \"ultimate-brain@ultimate-brain\"]", "retired-plugin"],
    ["docs/setup.md", "git log --oneline --grep \"^upgrade: ultimate brain\"", "commit-subject"],
    ["src/text/upgrade.ts", "npm install -g ultimate-brain@0.16", "old-version"],
    ["spec/schemas/new.schema.json", "https://ultimate-brain.dev/schemas/v1/new.schema.json", "schema-id"],
    ["decisions/0001-x.md", "Ultimate Brain", "record"],
  ]) assert.deepEqual([...new Set(marksOf(path, text))], [`stays ${rule}`], `${path}: ${text}`);
});

test("what people see changes, in both languages", () => {
  for (const [path, text, rule] of [
    ["README.md", "# Ultimate Brain", "product-name"],
    ["src/text/upgrade.ts", "Tu cerebro de Ultimate Brain está creado", "product-name"],
    ["notion/es/brain-assistant.md", "mi ayudante para el espacio de Ultimate Brain.", "product-name"],
    ["brain/brain-sync/SKILL.md", "`npm install -g ultimate-brain`", "install-line"],
    ["src/lib/x.ts", "`npm install -g ultimate-brain@${version}`", "install-line"],
    ["docs/setup.md", "npm install -g ultimate-brain@latest", "install-line"],
    ["docs/setup.md", "Download `ultimate-brain-<version>.mcpb`", "file-name"],
    ["src/lib/skills.ts", "value.name === \"ultimate-brain\"", "package-name"],
    ["docs/setup.md", "$(npm root -g)/ultimate-brain", "package-name"],
    ["docs/setup.md", "`%LOCALAPPDATA%\\ultimate-brain`", "install-folder"],
    ["docs/setup.md", "\"$env:LOCALAPPDATA\\ultimate-brain\\install.ps1\" -Update", "install-folder"],
    ["brain/brain-setup/SKILL.md", "`%LOCALAPPDATA%\\ultimate-brain\\bin\\brain.cmd`", "install-folder"],
    ["docs/setup.md", "`~/Library/Application Support/ultimate-brain/`", "install-folder"],
  ]) assert.deepEqual(marksOf(path, text), [`changes ${rule}`], `${path}: ${text}`);
});

test("the lines that move an installed product may name the old package, and the line that removes the product may not", () => {
  assert.deepEqual(marksOf("docs/setup.md", "npm uninstall -g ultimate-brain\nnpm install -g another-name\n"), ["stays move-lines"]);
  assert.deepEqual(marksOf("docs/setup.md", "| npm's global folder | `npm uninstall -g ultimate-brain` |"), ["changes install-line"]);
  assert.deepEqual(marksOf("scripts/old-package/brain.mjs", "Ultimate Brain has a new name"), ["stays last-old-version"]);
});

test("a test keeps the old name only in the text its rule is about, and the next one to write it there fails", () => {
  for (const [path, rule, near] of [
    ["tests/text-access.test.ts", "hook-of-0-24-0", "npm install -g ultimate-brain, then brain init"],
    ["tests/skills-upgrade.test.ts", "first-skills-in-tests", "manifest.name = \"ultimate-brain\"; manifest.version = \"1.0.0\";"],
    ["tests/skills-pin.test.ts", "pinned-range-in-tests", "need ultimate-brain >=0.25.0 <0.26.0; this CLI is 0.10.0"],
    ["tests/skills-release.test.mjs", "skills-release-of-0-23-0", "packageName: \"ultimate-brain\", run: world(paths)"],
    ["tests/upgrade-0-12-fixture.ts", "published-0-12-0", "ultimate-brain@${LATEST}"],
    ["tests/native-run.test.mjs", "result-of-0-13-0", "ultimate-brain-0.25.0.tgz"],
    ["tests/scripts-touched.test.mjs", "old-second-command", "program(bin, \"ultimate-brain\", \"kept\")"],
    ["tests/product-name.test.ts", "last-old-version-in-its-test", "[\"ultimate-brain\", \"0.26.0\", undefined"],
    ["tests/product-name.test.ts", "move-lines-in-tests", "npm uninstall -g ultimate-brain\\nbrain upgrade"],
    ["tests/notion-token.test.ts", "old-top-page-in-tests", "open \"Ultimate Brain\" in Notion"],
    ["tests/problem-report.test.ts", "old-report-title-in-tests", "\"Ultimate Brain weekly report\""],
    ["tests/text-access.test.ts", "token-label-in-tests", "Brain Data, Ultimate Brain"],
    ["tests/notion-brain-assistant-name.test.ts", "released-migration-in-tests", "my helper for the Ultimate Brain space"],
    ["tests/notion-migration-0035.test.ts", "text-to-replace-in-tests", "after: \"Ultimate Brain\""],
    ["tests/guides-readme.test.ts", "readme-checks-in-tests", "npm install -g ultimate-brain"],
    ["tests/installer.test.mjs", "tasks-folder-in-tests", "join(local, \"ultimate-brain\", \"bin\")"],
    ["tests/mcp-protocol.test.ts", "server-name-in-tests", "serverInfo\"].title, \"ultimate-brain\""],
    ["tests/saved-replies-world.ts", "run-folder-in-tests", "join(base, \"ultimate-brain\", \"files\")"],
    ["tests/schedule.test.ts", "job-record-in-tests", "`ultimate-brain ${JSON.stringify({ brain: 1 })}`"],
    ["tests/upgrade.test.ts", "retired-plugin-in-tests", "\"mcpServers\": {\"ultimate-brain\": true}"],
  ]) {
    assert.ok(marksOf(path, readFileSync(join(source, path), "utf8")).includes(`stays ${rule}`), `${path}: ${rule}`);
    for (const mark of marksOf(path, near)) assert.match(mark, /^changes /, `${path}: ${near}`);
    assert.equal(marksOf("tests/another.test.ts", readFileSync(join(source, path), "utf8")).includes(`stays ${rule}`), false, `${rule} in another file`);
  }
});

test("a repository's address stays while it is today's, and changes once scripts/product-name.json has another", () => {
  const places = [["https://github.com/superuser-pal/ultimate-brain/releases", "repository-link"], ["the public ultimate-brain-skills repository", "skills-repository"]];
  const values = ["repository", "skills_repository"];
  const today = { repository: "someone/ultimate-brain", skills_repository: "someone/ultimate-brain-skills" };
  const both = (names) => places.map(([text]) => placesIn({ path: "docs/setup.md", text }, { ...list, stays: addressesThatStay(names), changes: addressesThatChange(names) }).map(({ mark, rule }) => `${mark} ${rule?.id}`).join());
  assert.deepEqual(both(today), places.map(([, rule]) => `stays ${rule}`));
  assert.deepEqual(both({ repository: "someone/new", skills_repository: "someone/new-skills" }), places.map(([, rule]) => `changes ${rule}`));
  assert.deepEqual(both({ ...today, repository: "someone/new" }), ["changes repository-link", "stays skills-repository"]);
  const renamed = { repository: "someone/new", skills_repository: "someone/new-skills" };
  const file = { path: "src/x.ts", text: "github.com/superuser-pal/ultimate-brain" };
  assert.match(problemsOf([file], { ...finished("program"), stays: [], changes: addressesThatChange(renamed) })[0], /^src\/x\.ts:1: the old name in "program", which is finished \(repository-link\)/);
  assert.deepEqual(addressesThatChange(renamed).map(({ becomes }) => becomes), values);
});

test("one line can hold both", () => {
  assert.deepEqual(marksOf("spec/cli/x.md", "key `Ultimate Brain`, folder `~/.ultimate-brain/`"), ["changes product-name", "stays state-folder"]);
});

test("the check fails on the old name only in the areas that are finished", () => {
  const files = [{ path: "src/x.ts", text: "one\nSay Ultimate Brain here\n" }, { path: "docs/x.md", text: "Ultimate Brain\n" }];
  assert.deepEqual(problemsOf(files, finished()), []);
  assert.deepEqual(problemsOf(files, finished("program")), ["src/x.ts:2: the old name in \"program\", which is finished (product-name): \"one Say Ultimate Brain here\""]);
  assert.equal(problemsOf(files, finished("program", "guides")).length, 2);
  assert.deepEqual(problemsOf([{ path: "src/x.ts", text: "<!-- ultimate-brain:start -->" }], finished(...everyArea)), []);
});

test("a form the list doesn't have fails in every area, finished or not", () => {
  for (const text of ["ultimate_brain_folder", "UltimateBrain", "ultimate\nbrain"]) {
    assert.match(problemsOf([{ path: "src/x.ts", text }], finished())[0], /^src\/x\.ts:1: the old name in a place the list doesn't have/, text);
  }
  assert.match(problemsOf([{ path: "docs/ultimate_brain.md", text: "" }], finished())[0], /^docs\/ultimate_brain\.md \(its name\)/);
  assert.match(problemsOf([{ path: "elsewhere/x.md", text: "Ultimate Brain" }], finished())[0], /in no area/);
});

test("a marker renamed by mistake fails, and says what it breaks", () => {
  const renamed = filesHere().map((file) => (file.path === "src/lib/secret-scan.ts" ? { ...file, text: file.text.replaceAll("ultimate_brain_hook", "new_name_hook") } : file));
  assert.deepEqual(problemsOf(renamed, list), ["src/lib/secret-scan.ts: no longer holds \"hook-marker\", which stays: the line that says the pre-commit hook is the product's: without it an upgrade takes the hook for the user's own and never updates it"]);
});

test("a finished area that doesn't exist fails", () => {
  assert.deepEqual(problemsOf([], finished("progam")), ["scripts/old-name-list.mjs: no area is called \"progam\""]);
});

test("something that stays and is nowhere any more fails, unless it is still to come or its files aren't there", () => {
  const gone = { id: "gone", text: /ultimate-brain-gone/g, files: ["src/x.ts"], reason: "a made-up one" };
  const files = [{ path: "src/x.ts", text: "nothing of it here\n" }];
  const withRule = (rule) => ({ ...finished(), stays: [rule] });
  assert.deepEqual(problemsOf(files, withRule(gone)), ["scripts/old-name-list.mjs: \"gone\" is nowhere: take it out"]);
  assert.deepEqual(problemsOf([{ ...files[0], text: "ultimate-brain-gone\n" }], withRule(gone)), []);
  assert.deepEqual(problemsOf(files, withRule({ ...gone, from: "CC-620" })), []);
  assert.deepEqual(problemsOf([{ path: "src/y.ts", text: "" }], withRule(gone)), []);
});

test("each test that changes names its task, in the list and in the inventory (contract §8)", () => {
  const tests = list.areas.find(({ name }) => name === "tests");
  for (const { task, paths } of tests.tasks) {
    assert.match(task, /^CC-6\d\d$/);
    for (const path of paths) assert.ok(filesHere().some((file) => file.path.startsWith(path)), path);
  }
  assert.equal(taskOf("tests/notion-es-template.test.ts", tests), "CC-622");
  assert.equal(taskOf("tests/anything-new.test.ts", tests), "CC-620");
  const inventory = readFileSync(join(source, "eval/rename-0.25/INVENTORY.md"), "utf8");
  const changing = inventory.slice(inventory.indexOf("\n## tests (")).split("\n### ").filter((part) => part.startsWith("Changes to ")).flatMap((part) => part.split("\n").filter((line) => line.startsWith("- `tests/")));
  assert.ok(changing.length > 50);
  for (const line of changing) assert.match(line, / · CC-6\d\d$/, line);
});

test("a task the tests' list names has a row in the plan, open or done, wherever the plan is there", () => {
  const withTask = { ...finished(), stays: [], areas: [{ name: "tests", paths: ["tests/"], tasks: [{ task: "CC-1", paths: ["tests/"] }] }, { name: "record", paths: ["build/"] }] };
  const plan = (tasks, history = "") => [{ path: "build/TASKS.md", text: tasks }, { path: "build/HISTORY.md", text: history }];
  assert.deepEqual(problemsOf(plan("### CC-1 · One · `ready`\n"), withTask), []);
  assert.deepEqual(problemsOf(plan("", "### CC-1 · One · `done` (#1)\n"), withTask), []);
  assert.deepEqual(problemsOf(plan("### CC-12 · Another · `ready`\n"), withTask), ["scripts/old-name-list.mjs: CC-1 has no row in build/TASKS.md or build/HISTORY.md"]);
  assert.deepEqual(problemsOf([], withTask), [], "CI's suites run without the two files");
});

test("the nearest folder gives a file its area", () => {
  assert.equal(areaOf("docs/notion-space-design.md", list.areas).name, "notion");
  assert.equal(areaOf("docs/setup.md", list.areas).name, "guides");
  assert.equal(areaOf("elsewhere.md", list.areas), undefined);
});

test("the report groups by what it is and by file", () => {
  const places = placesIn({ path: "README.md", text: "# Ultimate Brain\n\nUltimate Brain, Ultimate Brain\n" }, list);
  const text = report(places, list, "readme");
  assert.match(text, /^\| `README\.md` \| 3 \| 0 \|$/m);
  assert.match(text, /^## readme \(CC-615\): 3 change, 0 stay$/m);
  assert.match(text, /^- `README\.md`: 1, 3 \(2\)$/m);
});

test("the command checks the files Git has or would add, and refuses what it doesn't know", (t) => {
  const root = mkdtempSync(join(tmpdir(), "ultimate-brain-old-name-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  execFileSync("git", ["init", "-q"], { cwd: root });
  mkdirSync(join(root, "src"));
  writeFileSync(join(root, "src", "new.ts"), "ultimate_brain_folder\n");
  const run = (...args) => spawnSync(process.execPath, [join(source, "scripts/old-name.mjs"), ...args], { cwd: root, encoding: "utf8", env: { ...process.env, UB_ROOT: root } });
  const checked = run();
  assert.equal(checked.status, 1);
  assert.match(checked.stderr, /^src\/new\.ts:1: the old name in a place the list doesn't have/m);
  assert.match(checked.stderr, /spec\/product-name\.md$/m);
  for (const args of [["rename"], ["list", "nowhere"], ["check", "program"]]) {
    const refused = run(...args);
    assert.equal(refused.status, 1, args.join(" "));
    assert.match(refused.stderr, /^Usage: /);
  }
});

test("the new name is one value, in scripts/product-name.json, and nothing of this check or the trial repeats it", () => {
  const name = JSON.parse(readFileSync(join(source, "scripts/product-name.json"), "utf8"));
  assert.deepEqual(Object.keys(name), ["product", "package", "repository", "skills_repository"]);
  for (const path of ["scripts/old-name.mjs", "scripts/old-name-list.mjs", "spec/product-name.md", "eval/rename-0.25/move.mjs", "eval/rename-0.25/packages.mjs", "eval/rename-0.25/registry.mjs"]) {
    const text = readFileSync(join(source, path), "utf8").replace(/\]\([^)]*\)/g, "]").replace(/sentina(?:\(\?:\\\\\)\?)?\\?\.notion/g, "");
    for (const value of Object.values(name).filter((value) => value !== null)) assert.ok(!text.includes(value), `${path} names ${value}`);
  }
});
