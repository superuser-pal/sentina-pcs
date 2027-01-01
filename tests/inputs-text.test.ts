import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFile, copyFile, mkdir, readdir, readFile, realpath, stat, symlink, writeFile } from "node:fs/promises";
import { basename, delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { runCli } from "../src/cli.ts";
import { saveTextOf } from "../src/lib/file-text.ts";
import { markitdownPlaces } from "../src/lib/markitdown.ts";
import { makeRunFolder, removeRunFolder } from "../src/lib/run-folder.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";
import { git, temp } from "./skills-fixtures.ts";

type Json = Record<string, any>;

interface World { dir: string; home: string; drop: string; files: string; env: NodeJS.ProcessEnv }

const WINDOWS = process.platform === "win32";
const STAND_IN = pathToFileURL(join(import.meta.dirname, "markitdown-stand-in.mjs")).href;
const CONVERTER = `markitdown ${process.versions.node}`;

async function cli({ dir, home, env }: World, ...args: string[]): Promise<Json> {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const write = (value: unknown) => out.push(String(value));
  await runCli([...args, "--brain", dir, "--now", "2026-12-28T06:30:00Z", "--json"], { io: { stdout: { write }, stderr: { write } }, env, homeDirectory: home, hostname: "this-host" });
  return JSON.parse(out.join(""));
}

async function markitdownIn(folder: string): Promise<void> {
  await mkdir(folder, { recursive: true });
  if (WINDOWS) await copyFile(process.execPath, join(folder, "markitdown.exe"));
  else await symlink(process.execPath, join(folder, "markitdown"));
}

const saying = (world: World, mode: string): World => ({ ...world, env: { ...world.env, UB_TEST_MARKITDOWN: mode } });

async function scheduledWorld(context: TestContext): Promise<World> {
  const dir = await fixtureCopy(context);
  const home = join(dir, "..", "home");
  const drop = join(home, "Drop folder é");
  await mkdir(join(drop, "meetings"), { recursive: true });
  await mkdir(join(drop, "claude-desktop"));
  await appendFile(join(dir, "AGENTS.md"), "\nDrop folder: ~/Drop folder é\n");
  const id = `run-${createHash("sha256").update(dir).digest("hex").slice(0, 8)}`;
  const { files } = await makeRunFolder(id);
  context.after(() => removeRunFolder(id));
  return { dir, home, drop, files, env: { UB_RUN_JOB: "catch-up", UB_RUN_FOLDER: files, PATH: "/usr/bin:/bin", NODE_OPTIONS: `--import=${STAND_IN}`, CLAUDE_CODE_OAUTH_TOKEN: "synthetic" } };
}

const inSession = (world: World): World => ({ ...world, env: { PATH: world.env.PATH, NODE_OPTIONS: world.env.NODE_OPTIONS } });

test("the skill's two forms for a Word file: one the user names anywhere, and one in a linked repo, saved by its input id with the bytes of its commit (#901, item 74)", async (context) => {
  const world = inSession(await scheduledWorld(context));
  await markitdownIn(join(world.home, ".local", "bin"));
  const outside = join(world.home, "My documents");
  const repo = join(world.home, "atlas");
  for (const folder of [outside, join(repo, "docs")]) await mkdir(folder, { recursive: true });
  const named = join(outside, "Launch plan.docx");
  await writeFile(named, "It says 12 lamps.\n");
  const names = ["Scope é.docx", "it's ready.docx", "cost $(touch x).docx", "a `touch y`.docx", "-rf.docx", ...(WINDOWS ? [] : ["say \"hi\".docx", "two\nlines.docx"])];
  const bytesOf = (name: string) => name === names[0] ? Buffer.from("It says 12 lamps.\n") : Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0xff, 0xfe, 0x0d, 0x0a, 0x0a]), Buffer.from(`${name} says 12 lamps.`)]);
  for (const name of names) await writeFile(join(repo, "docs", name), bytesOf(name));
  await writeFile(join(repo, "private.docx"), "Not for the brain");
  await git(repo, ["init", "-q"]);
  await git(repo, ["add", "."]);
  await git(repo, ["-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "-qm", "Add the scope"]);
  for (const name of names) await writeFile(join(repo, "docs", name), "A later edit nobody committed.\n");
  const config = JSON.parse(await readFile(join(world.dir, "brain.json"), "utf8"));
  await writeFile(join(world.dir, "brain.json"), JSON.stringify({ ...config, repos: [{ name: "atlas", path: repo, area: "area-2m7c4h8n", patterns: ["docs/**"], commit: "" }] }));

  const idOf = (bytes: Buffer | string) => `inp-${createHash("sha256").update(`file:sha256:${createHash("sha256").update(bytes).digest("hex")}`).digest("hex").slice(0, 12)}`;
  const listed = (await cli(world, "inputs", "list", "--only", "repo:atlas")).data;
  assert.deepEqual(listed.open.map(({ id }: Json) => id).sort(), names.map((name) => idOf(bytesOf(name))).sort());
  for (const [index, name] of names.entries()) {
    const output = join(outside, `saved-${index}.docx`);
    const { data, error } = await cli(world, "inputs", "fetch", idOf(bytesOf(name)), "--output", output);
    assert.equal(error, undefined, JSON.stringify(error));
    assert.deepEqual([data.name, data.bytes, data.output], [name, bytesOf(name).length, output]);
    assert.ok((await readFile(output)).equals(bytesOf(name)), name);
  }
  assert.deepEqual((await readdir(outside)).filter((name) => /^[xy]$/.test(name)), []);
  const refused = async (...args: string[]) => (await cli(world, "inputs", "fetch", ...args, "--output", join(outside, "no.docx"))).error.code;
  assert.equal(await refused(idOf("Not for the brain")), "UNKNOWN_ID", "a file the link's patterns leave out");
  assert.equal(await refused(idOf(bytesOf(names[0]!)), "--file", "x"), "USAGE");
  assert.equal((await cli(world, "inputs", "fetch", idOf(bytesOf(names[0]!)), "--output", join(world.dir, "no.docx"))).error.code, "USAGE");
  const sourceAlias = join(outside, "source-alias");
  await symlink(repo, sourceAlias, "junction");
  for (const folder of [repo, sourceAlias]) {
    const { error } = await cli(world, "inputs", "fetch", idOf(bytesOf(names[0]!)), "--output", join(folder, "no.docx"));
    assert.equal(error?.code, "OUTSIDE_ROOT", folder);
  }
  assert.ok(!(await readdir(repo)).includes("no.docx"));

  for (const path of [named, join(outside, "saved-0.docx")]) {
    const { data, error } = await cli(world, "inputs", "text", path, "--output", join(outside, `${basename(path)}.txt`));
    assert.equal(error, undefined, JSON.stringify(error));
    assert.equal(data.converter, CONVERTER, path);
    assert.match(await readFile(data.output, "utf8"), /says 12 lamps\./);
  }
});

function pathInACommand(path: string, windows: boolean): string | null {
  if (/[\r\n]/.test(path) || (windows && /[&^%]/.test(path))) return null;
  const given = path.startsWith("-") ? `./${path}` : path;
  if (!/['‘’‚‛]/.test(given)) return `'${given}'`;
  return /[$`\\!"“”„]/.test(given) ? null : `"${given}"`;
}

test("a name quoted by ledger.md's rule reaches the program as it is, in sh and in both PowerShells, and one that can't goes in no command", async (context) => {
  const folder = await realpath(await temp(context));
  const names = ["Launch plan.docx", "it's ready.docx", "it’s ready.docx", "cost $(touch x).docx", "a `touch y`.docx", "say \"hi\".docx", "-rf.docx", "R&D ^ 100%.docx", "hey!.docx", "a; touch x.docx"];
  const never = ["two\nlines.docx", "it's $(touch x).docx", "it's `touch y`.docx", "it's a \"b\".docx", "it's on!.docx"];
  for (const windows of [true, false]) for (const name of never) assert.equal(pathInACommand(name, windows), null, name);
  const passed = names.filter((name) => pathInACommand(name, WINDOWS) !== null && !(WINDOWS && name.includes("\"")));
  const script = join(folder, "say.mjs");
  await writeFile(script, "import { writeFileSync } from \"node:fs\";\nwriteFileSync(process.argv[2], JSON.stringify(process.argv.slice(3)));\n");
  const quoted = passed.map((name) => pathInACommand(name, WINDOWS)).join(" ");
  const expected = passed.map((name) => (name.startsWith("-") ? `./${name}` : name));
  for (const shell of WINDOWS ? ["powershell.exe", "pwsh.exe"] : ["/bin/sh"]) {
    const output = join(folder, "said.json");
    const file = join(folder, WINDOWS ? "run.ps1" : "run.sh");
    await writeFile(file, `${WINDOWS ? "\uFEFF& " : ""}'${process.execPath}' '${script}' '${output}' ${quoted}\n`);
    await promisify(execFile)(shell, WINDOWS ? ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", file] : [file], { cwd: folder });
    assert.deepEqual(JSON.parse(await readFile(output, "utf8")), expected, shell);
  }
  assert.deepEqual((await readdir(folder)).filter((name) => /^[xy]$/.test(name)), []);
  const ledger = await readFile(join(import.meta.dirname, "..", "brain", "brain-ingest", "references", "ledger.md"), "utf8");
  for (const line of ["on Windows, with `&`, `^` or `%` in it: in no command", "in single quotes, when it holds no apostrophe (`'` `‘` `’` `‚` `‛`)", "when it holds no `$`, backtick, backslash, `!` or double quote (`\"` `“` `”` `„`)", "with a `-` first: with `./` before it", "with a line break in it, in no command"]) assert.ok(ledger.includes(line), line);
});

test("a scheduled run gets a Word file's whole text, converter and key as a session does (CC-743)", async (context) => {
  const world = await scheduledWorld(context);
  await markitdownIn(join(world.home, ".local", "bin"));
  await writeFile(join(world.drop, "quote 1.docx"), "It says 12 lamps.\n");
  const { run, open: [listed] } = (await cli(world, "inputs", "list", "--unattended", "--notion-failed", "unreachable")).data;
  assert.equal(listed.files[0].path, "quote 1.docx");

  const { data } = await cli(world, "inputs", "text", listed.id, "--output", join(world.files, "quote.txt"));
  assert.deepEqual(data, { output: join(world.files, "quote.txt"), converter: CONVERTER, words: 6 });
  const text = await readFile(data.output, "utf8");
  assert.equal(text, "# Harbour quote\n\nIt says 12 lamps.\n", "LF line endings, and the converter saw no secret");
  if (!WINDOWS) assert.equal((await stat(data.output)).mode & 0o777, 0o600);

  const attended = (await cli(inSession(world), "inputs", "text", join(world.drop, "quote 1.docx"), "--output", join(world.home, "same.txt"))).data;
  assert.deepEqual([attended.converter, await readFile(attended.output, "utf8")], [data.converter, text]);
  assert.equal((await cli(world, "inputs", "key", join(world.files, "quote.txt"))).ok, true);

  await writeFile(join(world.files, "source.json"), JSON.stringify({ notes: [{ type: "source", title: "A quote", file_date: "2026-12-28", frontmatter: { source_key: listed.key, kind: "document", file_name: "quote 1.docx", converter: data.converter }, body: text }] }));
  assert.equal((await cli(world, "note", "new", "--input", join(world.files, "source.json"))).ok, true);
  assert.equal((await cli(world, "inputs", "close", listed.id, "--run", run, "--taken", "--no-notes")).ok, true);
  assert.deepEqual((await cli(inSession(world), "inputs", "list", "--only", "drop-folder")).data.closed.map((input: Json) => input.outcome), ["duplicate"]);
});

test("a scheduled run converts files of its own folder and of the drop folder's queue only (CC-743)", async (context) => {
  const world = await scheduledWorld(context);
  await markitdownIn(join(world.home, ".local", "bin"));
  const text = async (file: string, output = `${Math.random()}.txt`, from = world) => cli(from, "inputs", "text", file, "--output", join(world.files, output));
  for (const place of [world.files, join(world.drop, "meetings"), join(world.drop, "claude-desktop"), world.home, join(world.dir, "sources")]) await writeFile(join(place, "a.docx"), "Twelve lamps");
  await symlink(world.home, join(world.files, "out"), "junction");
  const links = await symlink(join(world.home, "a.docx"), join(world.drop, "linked.docx")).then(() => ["linked.docx"], () => []);
  assert.ok(WINDOWS || links.length === 1);

  for (const allowed of [join(world.files, "a.docx"), join("meetings", "a.docx"), join(world.drop, "meetings", "a.docx")]) assert.equal((await text(allowed)).data.words, 4, allowed);
  for (const outside of [join(world.home, "a.docx"), "../a.docx", "claude-desktop/a.docx", ...links, join(world.files, "out", "a.docx"), join(world.dir, "sources", "a.docx")]) assert.equal((await text(outside)).error?.code, "OUTSIDE_ROOT", outside);
  assert.equal((await text(join(world.dir, "sources", "a.docx"), "b.txt", inSession(world))).error.code, "OUTSIDE_ROOT", "a session converts no file of the brain");

  const code = async (...args: string[]) => (await cli(world, "inputs", "text", ...args)).error.code;
  const file = join(world.files, "a.docx");
  assert.equal(await code(file, "--output", join(world.home, "b.txt")), "OUTSIDE_ROOT");
  assert.equal(await code(file, "--output", join(world.files, "out", "b.txt")), "OUTSIDE_ROOT");
  assert.equal(await code(file, "--output", join(world.dir, "b.txt")), "USAGE");
  assert.equal(await code(file, "--output", file), "USAGE");
  assert.equal(await code(file), "USAGE");
  assert.equal(await code("notes.md", "--output", join(world.files, "c.txt")), "INPUT_INVALID");
  assert.equal(await code("gone.docx", "--output", join(world.files, "c.txt")), "INPUT_UNREADABLE");
});

test("each file that gives no text says why, and leaves no file (CC-743)", async (context) => {
  const world = await scheduledWorld(context);
  const bin = join(world.home, ".local", "bin");
  await writeFile(join(world.drop, "a.docx"), "Twelve lamps");
  const output = join(world.files, "a.txt");
  const why = async (from = world) => (await cli(from, "inputs", "text", "a.docx", "--output", output)).data;
  assert.deepEqual(await why(), { output: null, why: "no-converter" });
  await markitdownIn(bin);
  assert.deepEqual(await why(saying(world, "fails")), { output: null, why: "cannot-read" });
  assert.deepEqual(await why(saying(world, "blank")), { output: null, why: "no-text" });
  const talking = saying(world, "talks");
  assert.deepEqual(await why({ ...talking, env: { ...talking.env, UB_FOLDER_WAIT_MS: "1500" } }), { output: null, why: "no-answer" }, "a converter that keeps talking is stopped too");
  const request = { root: world.dir, home: world.home, env: world.env, folder: world.drop };
  assert.deepEqual(await saveTextOf("a.docx", output, { ...request, mostBytes: 5 }), { output: null, why: "too-large" });
  assert.deepEqual(await saveTextOf("a.docx", output, { ...request, mostCharacters: 5 }), { output: null, why: "too-large" });
  assert.deepEqual((await readdir(world.files)).filter((name) => name.startsWith("a")), []);
});

test("MarkItDown is found from a schedule's short PATH, in our install folder and in pipx's, and never in a relative folder (CC-743)", async (context) => {
  assert.deepEqual(markitdownPlaces({ PATH: "/usr/bin:bin:.:", BRAIN_INSTALL_SCRIPT: "/h/Library/Application Support/ub/install.sh" }, "/h", "darwin"), [
    "/usr/bin/markitdown", "/h/Library/Application Support/ub/markitdown/bin/markitdown", "/h/.local/bin/markitdown", "/opt/homebrew/bin/markitdown", "/usr/local/bin/markitdown",
  ]);
  assert.deepEqual(markitdownPlaces({ Path: "C:\\Windows;bin", BRAIN_INSTALL_SCRIPT: "C:\\U\\jo doe\\Local\\ub\\install.ps1", PIPX_BIN_DIR: "D:\\pipx" }, "C:\\U\\jo doe", "win32"), [
    "C:\\Windows\\markitdown.exe", "C:\\U\\jo doe\\Local\\ub\\markitdown\\Scripts\\markitdown.exe", "D:\\pipx\\markitdown.exe",
  ]);
  const world = await scheduledWorld(context);
  const root = join(world.home, "Library", "Application Support", "ub");
  await markitdownIn(join(root, "markitdown", WINDOWS ? "Scripts" : "bin"));
  await writeFile(join(world.drop, "a.docx"), "Twelve lamps");
  const installed = { ...world, env: { ...world.env, BRAIN_INSTALL_SCRIPT: join(root, "install.sh") } };
  assert.equal((await cli(installed, "inputs", "text", "a.docx", "--output", join(world.files, "a.txt"))).data.converter, CONVERTER);
  const looked = await cli({ ...inSession(installed), env: { PATH: `/usr/bin${delimiter}/bin`, NODE_OPTIONS: world.env.NODE_OPTIONS, BRAIN_INSTALL_SCRIPT: join(root, "install.sh") } }, "inputs", "look", "--first", join(world.drop, "a.docx"));
  assert.match(looked.data.files[0].text, /Twelve lamps/);
});

test("files that fail leave the run's budget whole for the ones that can be read (CC-743)", async (context) => {
  const world = saying(await scheduledWorld(context), "fails");
  await markitdownIn(join(world.home, ".local", "bin"));
  const config = JSON.parse(await readFile(join(world.dir, "brain.json"), "utf8"));
  config.settings = { ...config.settings, unattended: { max_inputs: 1 } };
  await writeFile(join(world.dir, "brain.json"), JSON.stringify(config));
  for (const name of ["a.docx", "b.pptx", "c.xlsx"]) await writeFile(join(world.drop, name), name);
  const { run, open, budget } = (await cli(world, "inputs", "list", "--unattended", "--notion-failed", "unreachable")).data;
  assert.deepEqual([open.length, budget], [3, 1]);
  for (const input of open) {
    assert.equal((await cli(world, "inputs", "text", input.id, "--output", join(world.files, "x.txt"))).data.why, "cannot-read");
    const closed = await cli(world, "inputs", "close", input.id, "--run", run, "--deferred", "unreadable");
    assert.equal(closed.ok, true, JSON.stringify(closed));
  }
  const { counts } = (await cli(world, "inputs", "finish", "--run", run)).data;
  assert.deepEqual([counts.inputs, counts.skipped, counts.left], [0, 3, 0]);
});

test("a file of the drop folder is converted by its input id, so its name is never typed in a command (CC-743)", async (context) => {
  const world = await scheduledWorld(context);
  await markitdownIn(join(world.home, ".local", "bin"));
  await writeFile(join(world.drop, "it's $(touch x) `y`.docx"), "Twelve lamps");
  await writeFile(join(world.drop, "meetings", "call.docx"), "Another call");
  const { open } = (await cli(world, "inputs", "list", "--unattended", "--notion-failed", "unreachable")).data;
  assert.equal((await cli(world, "inputs", "text", open[0].id, "--output", join(world.files, "a.txt"))).data.words, 4);
  const call = `inp-${createHash("sha256").update(`file:sha256:${createHash("sha256").update("Another call").digest("hex")}`).digest("hex").slice(0, 12)}`;
  assert.equal((await cli(world, "inputs", "text", call, "--output", join(world.files, "b.txt"))).data.words, 4);
  assert.equal((await cli(world, "inputs", "text", "inp-000000000000", "--output", join(world.files, "c.txt"))).error.code, "UNKNOWN_ID");
});

test("no command the skills give for a converted or an attached file holds a name from the file or from Notion (CC-743)", async () => {
  const skills = join(import.meta.dirname, "..", "brain");
  for (const name of ["brain-ingest/references/sources.md", "brain-catch-up/references/unattended.md"]) {
    const text = await readFile(join(skills, name), "utf8");
    for (const [command] of text.matchAll(/`brain inputs (?:text|fetch) [^`]+`/g)) assert.doesNotMatch(command, /<file>|<file name>|--name/, command);
  }
  const line = (await readFile(join(skills, "brain-ingest/references/sources.md"), "utf8")).split("\n").find((each) => each.includes("with your own tools"))!;
  assert.match(line, /`other-host`[^.]*never/);
});
