import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { appendFile, mkdir, readdir, readFile, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { makeRunFolder, removeRunFolder } from "../src/lib/run-folder.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

type Json = Record<string, any>;

interface World { dir: string; home: string; env: NodeJS.ProcessEnv }

const BYTES = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x00, 0xff, 0x0d, 0x0a, 0xc3, 0x28]);
const KEY = `file:sha256:${createHash("sha256").update(BYTES).digest("hex")}`;

async function cli({ dir, home, env }: World, ...args: string[]): Promise<Json> {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const write = (value: unknown) => out.push(String(value));
  await runCli([...args, "--brain", dir, "--now", "2026-12-28T06:30:00Z", "--json"], { io: { stdout: { write }, stderr: { write } }, env, homeDirectory: home, hostname: "this-host" });
  return JSON.parse(out.join(""));
}

async function newWorld(context: TestContext): Promise<World & { downloads: string }> {
  const dir = await fixtureCopy(context);
  const home = join(dir, "..", "home");
  const downloads = join(home, "a download é");
  await mkdir(downloads, { recursive: true });
  await writeFile(join(downloads, "quote 1.pdf"), BYTES);
  return { dir, home, downloads, env: {} };
}

async function inAJob(context: TestContext, world: World): Promise<{ scheduled: World; files: string }> {
  const id = `run-${createHash("sha256").update(world.dir).digest("hex").slice(0, 8)}`;
  const { files } = await makeRunFolder(id);
  context.after(() => removeRunFolder(id));
  return { scheduled: { ...world, env: { UB_RUN_JOB: "catch-up", UB_RUN_FOLDER: files } }, files };
}

const codeOf = async (world: World, file: string) => (await cli(world, "inputs", "key", file)).error?.code;

test("an attachment gets the key a listing gives the same bytes, so what the brain has isn't taken in twice (CC-741)", async (context) => {
  const world = await newWorld(context);
  const file = join(world.downloads, "quote 1.pdf");
  const before = await readdir(world.dir, { recursive: true });
  const { data } = await cli(world, "inputs", "key", file);
  assert.deepEqual(data, { key: KEY });
  assert.deepEqual(await readdir(world.dir, { recursive: true }), before, "it opens no ledger and writes nothing");

  const input = join(world.home, "source.json");
  await writeFile(input, JSON.stringify({ notes: [{ type: "source", title: "A quote", file_date: "2026-12-28", frontmatter: { source_key: data.key, kind: "document", file_name: "quote 1.pdf", converter: "none" }, body: "It says 12 lamps.\n" }] }));
  const written = await cli(world, "note", "new", "--input", input);
  assert.equal(written.ok, true, JSON.stringify(written));
  await mkdir(join(world.home, "drop"));
  await writeFile(join(world.home, "drop", "same quote.pdf"), BYTES);
  await appendFile(join(world.dir, "AGENTS.md"), "\nDrop folder: ~/drop\n");
  const listed = (await cli(world, "inputs", "list", "--only", "drop-folder")).data;
  assert.deepEqual([listed.open, listed.closed.map((entry: Json) => [entry.key, entry.outcome])], [[], [[KEY, "duplicate"]]]);
});

test("a scheduled run gets the key of a file in its own folder, and of no other file (CC-741)", async (context) => {
  const world = await newWorld(context);
  const { scheduled, files } = await inAJob(context, world);
  await writeFile(join(files, "quote.pdf"), BYTES);
  assert.deepEqual((await cli(scheduled, "inputs", "key", join(files, "quote.pdf"))).data, { key: KEY });

  await symlink(world.downloads, join(files, "linked"), "junction");
  for (const outside of [join(world.downloads, "quote 1.pdf"), join(files, "linked", "quote 1.pdf"), join(files, "..", "limits.json"), join(world.dir, "brain.json")]) assert.equal(await codeOf(scheduled, outside), "OUTSIDE_ROOT", outside);
  assert.equal(await codeOf({ ...world, env: { UB_RUN_JOB: "catch-up" } }, join(files, "quote.pdf")), "OUTSIDE_ROOT", "a job whose folder isn't known reads nothing");
});

test("a file of the brain, a folder, a missing file and no file are refused (CC-741)", async (context) => {
  const world = await newWorld(context);
  assert.equal(await codeOf(world, join(world.dir, "brain.json")), "OUTSIDE_ROOT");
  await symlink(world.dir, join(world.downloads, "linked"), "junction");
  assert.equal(await codeOf(world, join(world.downloads, "linked", "brain.json")), "OUTSIDE_ROOT");
  for (const path of [world.downloads, join(world.downloads, "gone.pdf")]) assert.equal(await codeOf(world, path), "INPUT_UNREADABLE", path);
  assert.equal((await cli(world, "inputs", "key")).error.code, "USAGE");
});

test("nothing an ingest or a scheduled catch-up reads hashes a file with a shell command (CC-741)", async () => {
  const skills = join(import.meta.dirname, "..", ".agents", "skills");
  const texts = (await readdir(join(skills, "brain-ingest"), { recursive: true })).filter((name) => name.endsWith(".md")).map((name) => join(skills, "brain-ingest", name));
  assert.ok(texts.length > 10);
  for (const path of [...texts, join(skills, "brain-catch-up", "references", "unattended.md"), join(skills, "brain-sync", "references", "accepted-wording.md")]) assert.doesNotMatch(await readFile(path, "utf8"), /shasum|sha256sum|certutil|Get-FileHash|openssl dgst/i, path);
  assert.match(await readFile(join(skills, "brain-ingest", "references", "sources.md"), "utf8"), /`brain inputs key "<file>" --json` gives its `key`/);
});

test("a row whose attachment a scheduled run can't get stays Ready, and the report names the file (CC-741)", async () => {
  const root = join(import.meta.dirname, "..");
  for (const path of ["spec/cli.md", ".agents/skills/brain-catch-up/references/unattended.md"]) {
    const row = (await readFile(join(root, path), "utf8")).split("\n").find((line) => line.includes("| An attachment the run can't get: its download failed or was refused, or its conversion was refused")) ?? "";
    for (const said of [/\*\*skip\*\*/i, /before anything of it is written/, /stays Ready, never Done/, /`?question`? .*OTHER/, /Needs you/]) assert.match(row, said, path);
  }
});
