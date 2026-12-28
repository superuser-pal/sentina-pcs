import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { appendFile, chmod, mkdir, readdir, readFile, stat, symlink, writeFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { saveTextOf } from "../src/lib/file-text.ts";
import { markitdownPlaces } from "../src/lib/markitdown.ts";
import { makeRunFolder, removeRunFolder } from "../src/lib/run-folder.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

type Json = Record<string, any>;

interface World { dir: string; home: string; drop: string; files: string; env: NodeJS.ProcessEnv }

const STAND_IN = process.platform === "win32" ? { skip: "the stand-in for MarkItDown is a shell script" } : {};
const CONVERTS = `#!/bin/sh
[ "$1" = --version ] && { echo "markitdown 0.1.8"; exit 0; }
[ -n "$CLAUDE_CODE_OAUTH_TOKEN" ] && echo "leaked"
printf '# Harbour quote\\r\\n\\r\\n'
cat "$1"
`;

async function cli({ dir, home, env }: World, ...args: string[]): Promise<Json> {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const write = (value: unknown) => out.push(String(value));
  await runCli([...args, "--brain", dir, "--now", "2026-12-28T06:30:00Z", "--json"], { io: { stdout: { write }, stderr: { write } }, env, homeDirectory: home, hostname: "this-host" });
  return JSON.parse(out.join(""));
}

async function markitdownIn(folder: string, script = CONVERTS): Promise<void> {
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, "markitdown"), script);
  await chmod(join(folder, "markitdown"), 0o755);
}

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
  return { dir, home, drop, files, env: { UB_RUN_JOB: "catch-up", UB_RUN_FOLDER: files, PATH: "/usr/bin:/bin", CLAUDE_CODE_OAUTH_TOKEN: "synthetic" } };
}

const inSession = (world: World): World => ({ ...world, env: { PATH: world.env.PATH } });

test("a scheduled run gets a Word file's whole text, converter and key as a session does (CC-743)", STAND_IN, async (context) => {
  const world = await scheduledWorld(context);
  await markitdownIn(join(world.home, ".local", "bin"));
  await writeFile(join(world.drop, "quote 1.docx"), "It says 12 lamps.\n");
  const { run, open: [listed] } = (await cli(world, "inputs", "list", "--unattended", "--notion-failed", "unreachable")).data;
  assert.equal(listed.files[0].path, "quote 1.docx");

  const { data } = await cli(world, "inputs", "text", listed.files[0].path, "--output", join(world.files, "quote.txt"));
  assert.deepEqual(data, { output: join(world.files, "quote.txt"), converter: "markitdown 0.1.8", words: 6 });
  const text = await readFile(data.output, "utf8");
  assert.equal(text, "# Harbour quote\n\nIt says 12 lamps.\n", "LF line endings, and the converter saw no secret");
  assert.equal((await stat(data.output)).mode & 0o777, 0o600);

  const attended = (await cli(inSession(world), "inputs", "text", join(world.drop, "quote 1.docx"), "--output", join(world.home, "same.txt"))).data;
  assert.deepEqual([attended.converter, await readFile(attended.output, "utf8")], [data.converter, text]);
  assert.equal((await cli(world, "inputs", "key", join(world.files, "quote.txt"))).ok, true);

  await writeFile(join(world.files, "source.json"), JSON.stringify({ notes: [{ type: "source", title: "A quote", file_date: "2026-12-28", frontmatter: { source_key: listed.key, kind: "document", file_name: "quote 1.docx", converter: data.converter }, body: text }] }));
  assert.equal((await cli(world, "note", "new", "--input", join(world.files, "source.json"))).ok, true);
  assert.equal((await cli(world, "inputs", "close", listed.id, "--run", run, "--taken", "--no-notes")).ok, true);
  assert.deepEqual((await cli(inSession(world), "inputs", "list", "--only", "drop-folder")).data.closed.map((input: Json) => input.outcome), ["duplicate"]);
});

test("a scheduled run converts files of its own folder and of the drop folder's queue only (CC-743)", STAND_IN, async (context) => {
  const world = await scheduledWorld(context);
  await markitdownIn(join(world.home, ".local", "bin"));
  const text = async (file: string, output = `${Math.random()}.txt`, from = world) => cli(from, "inputs", "text", file, "--output", join(world.files, output));
  for (const place of [world.files, join(world.drop, "meetings"), join(world.drop, "claude-desktop"), world.home, join(world.dir, "sources")]) await writeFile(join(place, "a.docx"), "Twelve lamps");
  await symlink(world.home, join(world.files, "out"), "junction");
  await symlink(join(world.home, "a.docx"), join(world.drop, "linked.docx"));

  for (const allowed of [join(world.files, "a.docx"), join("meetings", "a.docx"), join(world.drop, "meetings", "a.docx")]) assert.equal((await text(allowed)).data.words, 4, allowed);
  for (const outside of [join(world.home, "a.docx"), "../a.docx", "claude-desktop/a.docx", "linked.docx", join(world.files, "out", "a.docx"), join(world.dir, "sources", "a.docx")]) assert.equal((await text(outside)).error?.code, "OUTSIDE_ROOT", outside);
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

test("each file that gives no text says why, and leaves no file (CC-743)", STAND_IN, async (context) => {
  const world = await scheduledWorld(context);
  const bin = join(world.home, ".local", "bin");
  await writeFile(join(world.drop, "a.docx"), "Twelve lamps");
  const output = join(world.files, "a.txt");
  const why = async (from = world) => (await cli(from, "inputs", "text", "a.docx", "--output", output)).data;
  assert.deepEqual(await why(), { output: null, why: "no-converter" });
  await markitdownIn(bin, "#!/bin/sh\nexit 1\n");
  assert.deepEqual(await why(), { output: null, why: "cannot-read" });
  await markitdownIn(bin, "#!/bin/sh\nprintf ' \\n'\n");
  assert.deepEqual(await why(), { output: null, why: "no-text" });
  await markitdownIn(bin, "#!/bin/sh\nwhile :; do echo word; sleep 0.1; done\n");
  assert.deepEqual(await why({ ...world, env: { ...world.env, UB_FOLDER_WAIT_MS: "1500" } }), { output: null, why: "no-answer" }, "a converter that keeps talking is stopped too");
  await markitdownIn(bin);
  const request = { root: world.dir, home: world.home, env: world.env, folder: world.drop };
  assert.deepEqual(await saveTextOf("a.docx", output, { ...request, mostBytes: 5 }), { output: null, why: "too-large" });
  assert.deepEqual(await saveTextOf("a.docx", output, { ...request, mostCharacters: 5 }), { output: null, why: "too-large" });
  assert.deepEqual((await readdir(world.files)).filter((name) => name.startsWith("a")), []);
});

test("MarkItDown is found from a schedule's short PATH, in our install folder and in pipx's, and never in a relative folder (CC-743)", STAND_IN, async (context) => {
  assert.deepEqual(markitdownPlaces({ PATH: "/usr/bin:bin:.:", BRAIN_INSTALL_SCRIPT: "/h/Library/Application Support/ub/install.sh" }, "/h", "darwin"), [
    "/usr/bin/markitdown", "/h/Library/Application Support/ub/markitdown/bin/markitdown", "/h/.local/bin/markitdown", "/opt/homebrew/bin/markitdown", "/usr/local/bin/markitdown",
  ]);
  assert.deepEqual(markitdownPlaces({ Path: "C:\\Windows;bin", BRAIN_INSTALL_SCRIPT: "C:\\U\\jo doe\\Local\\ub\\install.ps1", PIPX_BIN_DIR: "D:\\pipx" }, "C:\\U\\jo doe", "win32"), [
    "C:\\Windows\\markitdown.exe", "C:\\U\\jo doe\\Local\\ub\\markitdown\\Scripts\\markitdown.exe", "D:\\pipx\\markitdown.exe",
  ]);
  const world = await scheduledWorld(context);
  const root = join(world.home, "Library", "Application Support", "ub");
  await markitdownIn(join(root, "markitdown", "bin"));
  await writeFile(join(world.drop, "a.docx"), "Twelve lamps");
  const installed = { ...world, env: { ...world.env, BRAIN_INSTALL_SCRIPT: join(root, "install.sh") } };
  assert.equal((await cli(installed, "inputs", "text", "a.docx", "--output", join(world.files, "a.txt"))).data.converter, "markitdown 0.1.8");
  const looked = await cli({ ...inSession(installed), env: { PATH: `/usr/bin${delimiter}/bin`, BRAIN_INSTALL_SCRIPT: join(root, "install.sh") } }, "inputs", "look", "--first", join(world.drop, "a.docx"));
  assert.match(looked.data.files[0].text, /Twelve lamps/);
});

test("files that fail leave the run's budget whole for the ones that can be read (CC-743)", STAND_IN, async (context) => {
  const world = await scheduledWorld(context);
  await markitdownIn(join(world.home, ".local", "bin"), "#!/bin/sh\nexit 1\n");
  const config = JSON.parse(await readFile(join(world.dir, "brain.json"), "utf8"));
  config.settings = { ...config.settings, unattended: { max_inputs: 1 } };
  await writeFile(join(world.dir, "brain.json"), JSON.stringify(config));
  for (const name of ["a.docx", "b.pptx", "c.xlsx"]) await writeFile(join(world.drop, name), name);
  const { run, open, budget } = (await cli(world, "inputs", "list", "--unattended", "--notion-failed", "unreachable")).data;
  assert.deepEqual([open.length, budget], [3, 1]);
  for (const input of open) {
    assert.equal((await cli(world, "inputs", "text", input.files[0].path, "--output", join(world.files, "x.txt"))).data.why, "cannot-read");
    const closed = await cli(world, "inputs", "close", input.id, "--run", run, "--deferred", "unreadable");
    assert.equal(closed.ok, true, JSON.stringify(closed));
  }
  const { counts } = (await cli(world, "inputs", "finish", "--run", run)).data;
  assert.deepEqual([counts.inputs, counts.skipped, counts.left], [0, 3, 0]);
});
