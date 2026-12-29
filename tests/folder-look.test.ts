import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chmod, cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, symlink, truncate, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, relative } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { runCli } from "../src/cli.ts";
import { GOVERNING_COMMANDS, READING_COMMANDS, WRITING_COMMANDS } from "../src/lib/command-lists.ts";
import { versionsOf } from "../src/lib/file-versions.ts";
import { inputId } from "../src/lib/inputs-ledger.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

type Json = Record<string, any>;
interface World { dir: string; home: string; folder: string; env: NodeJS.ProcessEnv }

const WINDOWS = process.platform === "win32";
const STUCK = pathToFileURL(fileURLToPath(new URL("./stuck-reads.mjs", import.meta.url))).href;
const NOW = "2027-01-05T09:00:00Z";
const FAKE_KEY = ["ghp", "a1B2".repeat(9)].join("_");

async function newWorld(context: TestContext): Promise<World> {
  const dir = await realpath(await fixtureCopy(context));
  const home = await realpath(await mkdtemp(join(tmpdir(), "look-home-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const folder = join(home, "Acme");
  await mkdir(folder);
  return { dir, home, folder, env: {} };
}

async function put(world: World, name: string, text: string, day = "2026-12-01"): Promise<string> {
  const path = join(world.folder, ...name.split("/"));
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
  await utimes(path, new Date(`${day}T10:00:00Z`), new Date(`${day}T10:00:00Z`));
  return path;
}

async function run(world: World, args: string[], json = true): Promise<{ reply: Json; printed: string }> {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const write = (value: unknown) => out.push(String(value));
  await runCli([...args, "--brain", world.dir, "--now", NOW, ...(json ? ["--json"] : [])], { io: { stdout: { write }, stderr: { write } }, env: world.env, homeDirectory: world.home, hostname: "this-host" });
  return { reply: json ? JSON.parse(out.join("")) : {}, printed: out.join("") };
}

async function ok(world: World, ...args: string[]): Promise<Json> {
  const { reply } = await run(world, args);
  assert.equal(reply.ok, true, JSON.stringify(reply));
  return reply.data;
}

async function refused(world: World, code: string, ...args: string[]): Promise<Json> {
  const { reply } = await run(world, args);
  assert.equal(reply.error?.code, code, JSON.stringify(reply));
  return reply.error;
}

const look = (world: World, ...options: string[]) => ok(world, "inputs", "look", world.folder, ...options);
const first = async (world: World, path: string): Promise<Json> => (await ok(world, "inputs", "look", "--first", path)).files[0];
const named = (data: Json, path: string): Json => data.files.find((file: Json) => file.path === path);

async function stateOf(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  return Promise.all(entries.filter((entry) => entry.isFile()).map(async (entry) => {
    const path = join(entry.parentPath, entry.name);
    return `${path} ${(await stat(path)).mtimeMs} ${createHash("sha256").update(await readFile(path)).digest("hex")}`;
  })).then((lines) => lines.sort());
}

test("a folder is listed by name, date and size, with copies and older versions found, and no text of a file", async (context) => {
  const world = await newWorld(context);
  await put(world, "Contract Acme v1.txt", "PRICE-ONE", "2026-01-10");
  await put(world, "Contract Acme v2.txt", "PRICE-TWO", "2026-03-10");
  await put(world, "Contract Acme v3 final.txt", "PRICE-THREE", "2026-09-10");
  await put(world, "Contract Acme v3 final copy.txt", "PRICE-THREE", "2026-09-11");
  await put(world, "Invoices/Invoice 2026-03.pdf", "PAID-A", "2026-03-31");
  await put(world, "Invoices/Invoice 2026-04.pdf", "PAID-B", "2026-04-30");
  await put(world, "photos.zip", "ZIPPED", "2026-02-01");
  await put(world, ".hidden.txt", "HIDDEN");
  const before = await stateOf(world.folder);
  const data = await look(world);
  assert.equal(data.from, world.folder);
  assert.deepEqual(data.files.map((file: Json) => file.path), [
    "Contract Acme v3 final copy.txt", "Contract Acme v3 final.txt", "Invoices/Invoice 2026-04.pdf", "Invoices/Invoice 2026-03.pdf", "Contract Acme v2.txt", "photos.zip", "Contract Acme v1.txt",
  ]);
  assert.deepEqual(named(data, "Contract Acme v3 final copy.txt"), { path: "Contract Acme v3 final copy.txt", size: 11, modified: "2026-09-11T10:00:00Z", same_as: "Contract Acme v3 final.txt" });
  for (const old of ["Contract Acme v1.txt", "Contract Acme v2.txt"]) assert.deepEqual([named(data, old).older_than, named(data, old).sure], ["Contract Acme v3 final.txt", true]);
  assert.equal(named(data, "Contract Acme v3 final.txt").older_than, undefined);
  assert.equal(named(data, "Invoices/Invoice 2026-03.pdf").older_than, undefined, "a date is not a version");
  assert.equal(named(data, "photos.zip").cannot_read, true);
  assert.doesNotMatch(JSON.stringify(data), /PRICE|PAID|ZIPPED|HIDDEN|hidden/);
  assert.deepEqual([data.in_brain, data.left_before, data.more, data.links, data.not_here, data.not_opened], [0, 0, 0, 0, [], []]);
  assert.deepEqual(await stateOf(world.folder), before, "every file stays as it was");
});

test("a file left out isn't listed again, until it changes or the user asks, and the log names no file", async (context) => {
  const world = await newWorld(context);
  await put(world, "Party menu.txt", "soup");
  await put(world, "Contract.txt", "price");
  const id = named(await look(world), "Party menu.txt").id;
  assert.match(id, /^inp-[0-9a-f]{12}$/);
  assert.deepEqual(await ok(world, "inputs", "leave", id), { left: 1, already: 0 });
  assert.deepEqual(await ok(world, "inputs", "leave", id), { left: 0, already: 1 });
  const lines = (await readFile(join(world.dir, "log", "2027-01.md"), "utf8")).split("\n").filter((line) => line.includes("left-out"));
  assert.deepEqual(lines, [`- ${NOW} left-out - "" ids=${id}`]);

  await rm(join(world.folder, "Party menu.txt"));
  await put(world, "renamed/Menu.txt", "soup");
  const again = await look(world);
  assert.deepEqual([again.files.map((file: Json) => file.path), again.left_before], [["Contract.txt"], 1]);
  const asked = await look(world, "--again");
  assert.equal(named(asked, "renamed/Menu.txt").left_before, true);
  const taken = await ok(world, "inputs", "list", "--file", join(world.folder, "renamed", "Menu.txt"));
  assert.deepEqual(taken.open.map((input: Json) => input.id), [id], "a file the user names goes in like any other");

  await put(world, "renamed/Menu.txt", "soup and bread");
  assert.ok(named(await look(world), "renamed/Menu.txt"), "a changed file is another file");
});

test("a file the brain already has isn't proposed", async (context) => {
  const world = await newWorld(context);
  await put(world, "Known.txt", "known");
  const input = join(world.home, "input.json");
  const source_key = `file:sha256:${createHash("sha256").update("known").digest("hex")}`;
  await writeFile(input, JSON.stringify({ notes: [{ type: "source", title: "Known (document)", file_date: "2026-12-10", frontmatter: { source_key, kind: "document", file_name: "Known.txt", converter: "verbatim" }, body: "known\n" }] }));
  await ok(world, "note", "new", "--input", input);
  const data = await look(world);
  assert.deepEqual([data.files, data.in_brain], [[], 1]);
});

test("the first part is 2,000 characters at most, with no way to ask for more", async (context) => {
  const world = await newWorld(context);
  const long = await put(world, "long.md", `\n\n${"ñ".repeat(2_000)}SECOND PAGE${"x".repeat(50_000)}`);
  const part = await first(world, long);
  assert.equal([...part.text].length, 2_000);
  assert.deepEqual([part.text, part.cut, part.why], ["ñ".repeat(2_000), true, undefined]);
  const short = await put(world, "short.txt", "Offer from Marta Vidal");
  assert.deepEqual(await first(world, short), { path: short, text: "Offer from Marta Vidal", cut: false });
  const utf16 = join(world.folder, "notepad.txt");
  await writeFile(utf16, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("Presupuesto año 2026", "utf16le")]));
  assert.equal((await first(world, utf16)).text, "Presupuesto año 2026");
  await refused(world, "USAGE", "inputs", "look", "--first", ...Array.from({ length: 11 }, () => short));
  await refused(world, "INPUT_UNREADABLE", "inputs", "look", "--first", join(world.folder, "gone.txt"));
});

test("a file with a key in its first part isn't shown, even when the key is cut in two at the end", async (context) => {
  const world = await newWorld(context);
  for (const [name, text] of [["start.txt", `Access\n${FAKE_KEY}\n`], ["edge.txt", `${"x".repeat(1_980)}\n${FAKE_KEY}`]] as const) {
    const { reply, printed } = await run(world, ["inputs", "look", "--first", await put(world, name, text)]);
    assert.deepEqual([reply.data.files[0].text, reply.data.files[0].why], [null, "secret"], name);
    assert.doesNotMatch(printed, /ghp_/);
  }
  assert.equal((await first(world, await put(world, "far.txt", `${"x ".repeat(4_000)}\n${FAKE_KEY}`))).why, undefined, "what lies past the first part was not read");
});

test("a document is converted by the program, which hands on its first part only", { skip: WINDOWS && "the stand-in for MarkItDown is a shell script" }, async (context) => {
  const world = await newWorld(context);
  const bin = join(world.home, "bin");
  await mkdir(bin);
  await writeFile(join(bin, "markitdown"), "#!/bin/sh\ncat \"$1\"\n");
  await chmod(join(bin, "markitdown"), 0o755);
  world.env = { PATH: `${bin}${delimiter}${process.env.PATH}` };
  const part = await first(world, await put(world, "offer.pdf", `Offer to Acme ${"y".repeat(5_000)}LAST LINE`));
  assert.deepEqual([[...part.text].length, part.cut, part.text.startsWith("Offer to Acme")], [2_000, true, true]);
  assert.equal((await first(world, await put(world, "keys.docx", FAKE_KEY.replace("_", "\\_")))).why, "secret", "a conversion writes ghp\\_");
  assert.equal((await first(world, await put(world, "scan.pdf", "\n \n"))).why, "no-text");
  await writeFile(join(bin, "markitdown"), "#!/bin/sh\nexit 1\n");
  assert.equal((await first(world, await put(world, "broken.pdf", "x"))).why, "cannot-read");
  world.env = { PATH: join(world.home, "nothing") };
  assert.equal((await first(world, await put(world, "offer.pdf", "x"))).why, "no-converter");
  assert.equal((await first(world, await put(world, "film.mov", "x"))).why, "cannot-read");
  assert.equal((await first(world, await put(world, "photo.jpg", "x"))).why, "no-text");
});

test("a file that isn't on this computer is listed by its name and never opened", { skip: process.platform !== "darwin" && "an empty stretch on disk stands in for a cloud file on macOS only" }, async (context) => {
  const world = await newWorld(context);
  const cloud = await put(world, "In the cloud.txt", "");
  await truncate(cloud, 4_000_000);
  await put(world, ".Plan.pdf.icloud", "stand-in");
  const data = await look(world);
  assert.deepEqual([data.files, data.not_here], [[], ["In the cloud.txt", "Plan.pdf"]]);
  assert.equal((await first(world, cloud)).why, "not-here");
});

test("a file that never answers doesn't hold the list, and a folder that never answers is named", { skip: WINDOWS && "a held read is a named pipe" }, async (context) => {
  const world = await newWorld(context);
  await put(world, "newer.txt", "fine", "2026-12-02");
  const held = await put(world, "held.txt", "never", "2026-12-01");
  const stuck = (path: string) => ({ UB_TEST_STUCK: path, UB_TEST_STUCK_PIDS: join(world.home, "pids"), NODE_OPTIONS: `--import=${STUCK}`, UB_FOLDER_WAIT_MS: "1500" });
  world.env = stuck(held);
  const data = await look(world);
  assert.deepEqual([data.files.map((file: Json) => file.path), data.not_here], [["newer.txt"], ["held.txt"]]);
  assert.equal((await first(world, held)).why, "no-answer");
  world.env = stuck(world.folder);
  assert.equal((await refused(world, "FOLDER_NO_ANSWER", "inputs", "look", world.folder)).details.path, world.folder);
});

test("links aren't followed, a repo inside isn't opened, and the brain's own folder is refused", async (context) => {
  const world = await newWorld(context);
  await put(world, "code/.git/HEAD", "ref");
  await put(world, "code/main.md", "code");
  await put(world, "plan.md", "plan");
  if (!WINDOWS) await symlink(join(world.dir, "AGENTS.md"), join(world.folder, "link.md"));
  const data = await look(world);
  assert.deepEqual([data.files.map((file: Json) => file.path), data.not_opened, data.links], [["plan.md"], [{ path: "code", why: "repo" }], WINDOWS ? 0 : 1]);
  await refused(world, "INPUT_INVALID", "inputs", "look", join(world.dir, "sources"));
  await refused(world, "INPUT_UNREADABLE", "inputs", "look", join(world.home, "gone"));
  await refused(world, "USAGE", "inputs", "look");
  const two = await ok(world, "inputs", "look", join(world.folder, "plan.md"), "~/Acme/code/main.md");
  assert.deepEqual([two.from, two.files.map((file: Json) => file.path).sort()], [null, [join(world.folder, "code", "main.md"), join(world.folder, "plan.md")].sort()]);
});

test("what the user chooses is never chosen by a scheduled run", async (context) => {
  const world = await newWorld(context);
  world.env = { UB_RUN_JOB: "catch-up" };
  await refused(world, "NOT_IN_A_JOB", "inputs", "look", world.folder);
  await refused(world, "NOT_IN_A_JOB", "inputs", "leave", "inp-3f9a1c7e5b20");
  world.env = {};
  await refused(world, "USAGE", "inputs", "leave", "Party menu.txt");
  assert.ok(READING_COMMANDS.includes("inputs look") && WRITING_COMMANDS.includes("inputs leave") && GOVERNING_COMMANDS.includes("inputs leave"));
});

test("a printed list says why in the brain's language", async (context) => {
  const world = await newWorld(context);
  await put(world, "Plan v1.txt", "one", "2026-01-01");
  await put(world, "Plan v2.txt", "two", "2026-02-01");
  assert.equal((await run(world, ["inputs", "look", world.folder], false)).printed, "2026-02-01 Plan v2.txt\n2026-01-01 Plan v1.txt: older version of Plan v2.txt\n2 files\n");
  await ok(world, "config", "set", "settings.language", '"es"');
  assert.equal((await run(world, ["inputs", "look", world.folder], false)).printed, "2026-02-01 Plan v2.txt\n2026-01-01 Plan v1.txt: versión anterior de Plan v2.txt\n2 archivos\n");
});

test("versions are read from names, and a doubt is said as one", () => {
  const day = (n: number) => Date.UTC(2026, 0, n);
  const read = (...files: Array<[path: string, day: number]>) => Object.fromEntries([...versionsOf(files.map(([path, n]) => ({ path, modified: day(n) })))].map(([path, { older_than, sure }]) => [path, `${older_than}${sure ? "" : "?"}`]));
  assert.deepEqual(read(["Contrato_Acme_borrador.docx", 1], ["Contrato Acme.docx", 2], ["contrato-acme-versión 2.docx", 3], ["Contrato Acme FINAL.docx", 4]), {
    "Contrato_Acme_borrador.docx": "Contrato Acme FINAL.docx?", "Contrato Acme.docx": "Contrato Acme FINAL.docx?", "contrato-acme-versión 2.docx": "Contrato Acme FINAL.docx?",
  }, "only a word tells them apart");
  assert.deepEqual(read(["Plan v9.md", 1], ["Plan v10.md", 2]), { "Plan v9.md": "Plan v10.md" });
  assert.deepEqual(read(["Plan v1.md", 9], ["Plan v2.md", 2]), { "Plan v1.md": "Plan v2.md?" }, "the older number was changed last");
  assert.deepEqual(read(["Plan v1.docx", 1], ["Plan v2.pdf", 2]), { "Plan v1.docx": "Plan v2.pdf?" }, "two kinds of file");
  assert.deepEqual(read(["Invoice.pdf", 1], ["Invoice (1).pdf", 2]), { "Invoice.pdf": "Invoice (1).pdf?" }, "a download counter is no version");
  assert.deepEqual(read(["Copia de Plan.md", 2], ["Plan.md", 1]), { "Plan.md": "Copia de Plan.md?" }, "a copy that was changed since");
  assert.deepEqual(read(["2025/Budget.xlsx", 1], ["2026/Budget.xlsx", 2], ["Minutes 2026-03.md", 3], ["Minutes 2026-04.md", 4], ["v1.txt", 1], ["final.txt", 2]), {});
});

test("a word that can be part of a title never makes an older version sure", () => {
  const read = (older: string, newer: string) => [...versionsOf([{ path: older, modified: 1 }, { path: newer, modified: 2 }]).values()].map(({ sure }) => sure);
  for (const [older, newer] of [
    ["Old Town plan.md", "Town plan.md"], ["Previous Employer letter.md", "Employer letter.md"], ["Casa Vieja reforma.md", "Casa reforma.md"], ["Pueblo Viejo.md", "Pueblo.md"], ["Plan anterior.md", "Plan.md"],
    ["Old Town plan v1.md", "Town plan v2.md"], ["Town plan v1.md", "Old Town plan v2.md"], ["Fantasy plan.md", "Final Fantasy plan.md"], ["NBA Draft plan.md", "NBA plan.md"], ["Copy Shop plan v1.md", "Shop plan v2.md"], ["Records contract.md", "V2 Records contract.md"],
  ] as const) assert.deepEqual(read(older, newer), [false], `${older} beside ${newer}`);
  for (const [older, newer] of [
    ["Plan.md", "Plan v2.md"], ["Plan v1 draft.md", "Plan v1.1.md"], ["Plan v2.md", "Plan v3 final (1).md"], ["Plan (old).md", "Plan.md"], ["Plan [borrador].md", "Plan.md"], ["Old Town plan v1.md", "Old Town plan v2.md"], ["v1 Contract Acme.pdf", "v2 Contract Acme.pdf"], ["Contract v1 Acme.pdf", "Contract v2 Acme.pdf"],
  ] as const) assert.deepEqual(read(older, newer), [true], `${older} beside ${newer}`);
});

test("in a folder of more than 1,000 files, settling the newest brings up the oldest", async (context) => {
  const world = await newWorld(context);
  const names = Array.from({ length: 1_010 }, (_, at) => `note ${String(at).padStart(4, "0")}.txt`);
  for (const [at, name] of names.entries()) await writeFile(await put(world, name, name), name).then(() => utimes(join(world.folder, name), 2_000_000_000 - at, 2_000_000_000 - at));
  const idOf = (text: string) => inputId(`file:sha256:${createHash("sha256").update(text).digest("hex")}`);
  const start = await look(world);
  assert.deepEqual([start.files.length, start.files[0].path, start.more], [200, names[0], 810]);
  await ok(world, "inputs", "leave", ...names.slice(0, 900).map(idOf));
  const middle = await look(world);
  assert.deepEqual([middle.files.map((file: Json) => file.path), middle.left_before, middle.more], [names.slice(900), 900, 0], "the first 1,000 gave fewer than 200 to sort");
  await ok(world, "inputs", "leave", ...names.slice(900, 1_000).map(idOf));
  const end = await look(world);
  assert.deepEqual([end.files.map((file: Json) => file.path), end.left_before, end.more], [names.slice(1_000), 1_000, 0]);
});

test("nothing of the brain is shown, by the list or by a first part, whatever way the path takes", async (context) => {
  const world = await newWorld(context);
  await writeFile(join(world.dir, "sources", "kept-out.md"), "PRIVATE-LINE");
  const ways = [join(world.dir, "sources", "kept-out.md"), join(world.folder, "..", relative(world.home, world.dir), "sources", "kept-out.md")];
  if (!WINDOWS) {
    await symlink(join(world.dir, "sources", "kept-out.md"), join(world.folder, "link.md"));
    await symlink(join(world.dir, "sources"), join(world.folder, "linked"));
    ways.push(join(world.folder, "link.md"), join(world.folder, "linked", "kept-out.md"));
  }
  if (process.platform !== "linux") ways.push(join(world.dir, "SOURCES", "Kept-Out.md"));
  await put(world, "plan.md", "plan");
  for (const way of ways) for (const args of [["--first", way], ["--first", join(world.folder, "plan.md"), way], [way]]) {
    const { reply, printed } = await run(world, ["inputs", "look", ...args]);
    assert.equal(reply.error?.code, "INPUT_INVALID", `${args.join(" ")}: ${printed}`);
    assert.doesNotMatch(printed, /PRIVATE-LINE/);
  }

  await rm(join(world.dir, ".git"), { recursive: true, force: true });
  const inside = join(world.folder, "all", "brain");
  await cp(world.dir, inside, { recursive: true });
  await put(world, "all/mine.md", "mine");
  const around = await ok({ ...world, dir: inside }, "inputs", "look", world.folder);
  assert.deepEqual(around.files.map((file: Json) => file.path).sort(), ["all/mine.md", "plan.md"]);
  assert.deepEqual(around.not_opened, [{ path: "all/brain", why: "brain" }]);
});
