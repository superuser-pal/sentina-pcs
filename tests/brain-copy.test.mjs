import "./git-env.ts";

import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, cpSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { connect as connectTcp, createServer as createTcpServer } from "node:net";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { connect, requireOnlyTheCopy, requireTheCopy } from "../scripts/brain-copy/connection.mjs";
import { environmentOf, makeCopy, runInCopy } from "../scripts/brain-copy.mjs";
import { idAnyhow, pathAnyhow, pathsOf, shown } from "../scripts/brain-copy/text.mjs";
import { agreeAllNotes, initCopy } from "./helpers.ts";
import { madeUpNotion, rich, served } from "./made-up-notion.mjs";
import { baselineNotes } from "../src/lib/agreed.ts";
import { scanNotes } from "../src/lib/notes.ts";
import { readKnownSpace } from "../src/lib/space-read.ts";
import { Reader } from "../src/lib/notion-read.ts";
import { placesOf, profileOf } from "../scripts/brain-copy/sandbox.mjs";
import { SECRET_SCAN_HOOK } from "../src/lib/secret-scan.ts";
import { CLAUDE_HOSTS, serveDoor } from "../scripts/brain-copy/door.mjs";
import { notionRequest } from "../src/lib/notion-token.ts";

const NOW = "2026-12-30T09:00:00Z";
const CLI = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
const SCRIPT = fileURLToPath(new URL("../scripts/brain-copy.mjs", import.meta.url));
const OWN = `ntn_${"Synthetic0Original".repeat(3)}`;
const FOR_COPY = `ntn_${"Synthetic0Copy".repeat(4)}`;
const PACE = { sleep: async () => {}, clock: () => 0, interval: 0, timeout: 5_000, backoff: [1, 2], patience: 10_000 };
const NOTHING = { status: 404, body: { object: "error", status: 404, code: "object_not_found" } };
const STRANGE = "7c6b5a49-3827-4615-a4b3-c2d1e0f9a8b7";
const ONLY_MACOS = { skip: process.platform === "darwin" ? false : "run works on macOS only" };
const UNSEARCHED = { look: async () => {} };
const bare = (id) => id.replaceAll("-", "").toLowerCase();
const title = (said) => ({ title: rich(said) });
const paragraph = (said) => ({ type: "paragraph", rich_text: rich(said) });
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const hashOf = (body) => `sha256:${createHash("sha256").update(body).digest("hex")}`;

function buildSpace(notion, name) {
  const home = notion.titled({ workspace: true }, name, [paragraph("Welcome"), { type: "synced_block", synced_from: null, children: [paragraph("The menu")] }]);
  const areas = notion.database(home.id, "Areas", { Name: { title: {} }, Summary: { rich_text: {} } });
  const [areaSource] = notion.sourcesOf(areas);
  const meetings = notion.database(home.id, "Meetings", { Name: { title: {} }, Area: { relation: { data_source_id: areaSource.id } } });
  const [meetingSource] = notion.sourcesOf(meetings);
  const work = notion.row(areaSource.id, { Name: title("Work"), Summary: { rich_text: rich("What I do") } }, [paragraph("The brief")]);
  const area = { relation: [{ id: work.id }] };
  const syncs = ["Monday's", "Tuesday's"].map((said) => notion.row(meetingSource.id, { Name: title("Weekly sync"), Area: area }, [paragraph(`${said} minutes`)]));
  notion.database(home.id, "Areas on Home", {}, [areaSource.id]);
  return { home, areas, areaSource, meetings, meetingSource, work, syncs };
}

function treeOf(root) {
  const all = {};
  const visit = (folder) => {
    for (const name of readdirSync(folder)) {
      const path = join(folder, name);
      const info = lstatSync(path);
      if (info.isDirectory()) visit(path);
      else all[relative(root, path)] = info.isSymbolicLink() ? "link" : [info.mtimeMs, hashOf(readFileSync(path))].join(" ");
    }
  };
  visit(root);
  return all;
}

const front = (fields, body) => `---\n${Object.entries(fields).map(([key, value]) => `${key}: ${value}`).join("\n")}\n---\n${body}`;

async function writeBrain(root, space, home) {
  await initCopy(root, { now: NOW });
  const put = (path, text) => { mkdirSync(join(root, path, ".."), { recursive: true }); writeFileSync(join(root, path), text); };
  const fields = space.areaSource.properties;
  const started = JSON.parse(readFileSync(join(root, "brain.json"), "utf8"));
  put("brain.json", `${JSON.stringify({
    ...started, settings: { push: "auto", switches: { gmail: "on" }, schedule: { agent: "claude", model: "claude-sonnet-5-5", catch_up: { at: ["07:30"] }, token: "claude-token" } },
    notion: { token: "notion-token", databases: { areas: space.areas.id, meetings: bare(space.meetings.id) }, properties: { areas: { summary: fields.Summary.id } }, tasks: { database: "", properties: { title: "Name" }, new_task_status: "To Do" } },
    repos: [{ name: "atlas", path: "~/code/atlas", area: "area-7w3c9k5m", patterns: ["*.md"], commit: "" }],
  }, null, 2)}\n`);
  put("AGENTS.md", `${readFileSync(join(root, "AGENTS.md"), "utf8").trimEnd()}\n\nDrop folder: ~/Dropbox/in/\nThis brain is in ~/brain, and its script is ${root}/tools/run.sh.\n`);
  put(".claude/settings.json", JSON.stringify({ autoMemoryEnabled: false, hooks: { Stop: [{ hooks: [{ type: "command", command: `${root}/tools/run.sh` }] }] }, permissions: { allow: ["Bash(git push)"], additionalDirectories: [root], deny: ["Read(~/.ssh/**)"] } }));
  put(".claude/settings.local.json", JSON.stringify({ env: { NOTION_TOKEN: OWN } }));
  put(".mcp.json", JSON.stringify({ mcpServers: { notion: { env: { TOKEN: OWN } } } }));
  put(".env", `NOTION_TOKEN=${OWN}\n`);
  put("_runs/push.json", "{}");
  put("_back/settings.json", JSON.stringify({ format: 1, from: "0.26.0", to: "0.25.0", settings: [{ path: "settings.switches.gmail", value: "on" }] }));
  put(`knowledge/meetings/sync-${bare(space.syncs[1].id)}.md`, `[Weekly sync](https://www.notion.so/Weekly-sync-${bare(space.syncs[1].id)}) and ${space.syncs[0].id.toUpperCase()}\n`);
  const body = `The brief is at https://app.notion.com/p/${bare(space.work.id)}\n`;
  put("sources/notion/work.md", front({ id: "src-7w3c9k5m", type: "source", title: "Work", source_key: `notion:${space.work.id}`, content_hash: hashOf(body), captured: "2026-12-03T10:20:00Z", created: "2026-12-03", updated: "2026-12-03" }, body));
  put("knowledge/references/atlas.md", front({ id: "ref-7w3c9k5m", type: "reference", title: "Atlas", lifecycle: "reviewed", created: "2026-12-03", updated: "2026-12-03" }, body));
  put("picture.bin", Buffer.from([0, 255, 254, 128, 7]));
  git(root, "init", "-q", "-b", "main");
  const backup = join(home, "backup.git");
  git(home, "init", "-q", "--bare", "-b", "main", backup);
  git(root, "remote", "add", "origin", backup);
  git(root, "add", "-A", "-f");
  git(root, "-c", "user.name=T", "-c", "user.email=t@brain.example", "commit", "-q", "-m", "A brain");
  git(root, "push", "-q", "-u", "origin", "main");
  return { backup, put };
}

async function world(context, { change = () => {} } = {}) {
  const home = realpathSync.native(mkdtempSync(join(tmpdir(), "brain-copy-")));
  context.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const notion = madeUpNotion();
  const original = buildSpace(notion, "Home");
  const copy = buildSpace(notion, "Home (1)");
  const shared = new Set([bare(copy.home.id)]);
  const parentOf = (own) => own.parent[own.parent.type];
  const topsOf = (own) => { const all = []; for (let at = own; at; at = typeof parentOf(at) === "string" ? notion.get(parentOf(at)) : undefined) all.push(bare(at.id)); return all; };
  const everything = Object.values(original).concat(Object.values(copy)).flat();
  const service = await served(notion, context);
  const visible = (id) => { const own = notion.get(id); return own !== undefined && topsOf(own).some((each) => shared.has(each)); };
  service.extra = () => null;
  service.change = (call, usual) => {
    const forced = service.extra(call, usual);
    if (forced) return forced;
    if (call.path === "/search") return { status: 200, body: { object: "list", results: everything.filter((each) => ["page", "data_source"].includes(each.object) && visible(each.id)), has_more: false, next_cursor: null } };
    const id = call.path.match(/[0-9a-f-]{32,36}/)?.[0];
    return call.authorization === `Bearer ${OWN}` || (id !== undefined && visible(id)) ? null : NOTHING;
  };
  const root = join(home, "brain");
  const made = await writeBrain(root, original, home);
  await agreeAllNotes(root);
  const it = { home, notion, original, copy, shared, service, root, ...made, to: join(home, "rehearsal"), space: join(home, "space.json"), store: { presence: async () => "missing" } };
  await change(it);
  const reader = new Reader((method, path, body) => notionRequest(service.base, OWN, method, path, body), PACE);
  const contents = await readKnownSpace(reader, [{ key: "areas", id: original.areas.id }, { key: "meetings", id: original.meetings.id }], []);
  writeFileSync(it.space, JSON.stringify({ format: 1, scope: "space", started: "2026-12-30T09:00:00Z", finished: "2026-12-30T09:01:00Z", ...contents }));
  service.calls.length = 0;
  it.env = { ...process.env, HOME: home, UB_SCHEDULE_PLATFORM: "darwin", UB_LAUNCH_AGENTS_DIR: join(home, "LaunchAgents") };
  const settings = () => ({ token: FOR_COPY, notion: { base: service.base, pace: PACE }, home, env: it.env, store: it.store });
  it.make = (more = {}) => makeCopy({ brain: root, space: it.space, copyPage: `https://www.notion.so/Home-1-${bare(copy.home.id)}`, to: it.to, platform: "darwin", ...settings(), ...more });
  it.run = (command, more = {}) => runInCopy({ copy: it.to, command, stdio: ["ignore", "pipe", "pipe"], ...settings(), ...more });
  it.brain = (args, more) => it.run([process.execPath, "--no-warnings", "--experimental-strip-types", CLI, ...args, "--json"], more);
  return it;
}

async function refuses(it, why, more) {
  await assert.rejects(it.make(more), (error) => { assert.equal(error.name, "Refused", error.stack); assert.match(error.message, why); return true; });
  assert.equal(existsSync(it.to), false, "nothing is made");
}

const read = (it, path) => readFileSync(join(it.to, "brain", path), "utf8");
const writes = (service) => service.calls.filter(({ method, path }) => method !== "GET" && path !== "/search" && !/\/query(\?|$)/.test(path));

test("every id becomes the copy's, in each form it is written in, and the original is only read", async (context) => {
  const it = await world(context);
  const before = treeOf(it.root);
  const made = await it.make();
  assert.deepEqual(treeOf(it.root), before);
  assert.deepEqual(writes(it.service), []);
  const config = JSON.parse(read(it, "brain.json"));
  assert.deepEqual(config.notion.databases, { areas: it.copy.areas.id, meetings: bare(it.copy.meetings.id) });
  assert.equal(config.notion.properties.areas.summary, it.copy.areaSource.properties.Summary.id);
  const [monday, tuesday] = it.copy.syncs;
  assert.equal(read(it, `knowledge/meetings/sync-${bare(tuesday.id)}.md`), `[Weekly sync](https://www.notion.so/Weekly-sync-${bare(tuesday.id)}) and ${monday.id.toUpperCase()}\n`, "two rows with one title are told apart by what they hold");
  assert.match(read(it, "sources/notion/work.md"), new RegExp(`source_key: notion:${it.copy.work.id}\n`));
  const source = read(it, "sources/notion/work.md");
  assert.match(source, new RegExp(hashOf(source.split("---\n").at(-1))), "a source's hash follows its text");
  assert.deepEqual(JSON.parse(read(it, "_agreed/state.json")).notes, baselineNotes((await scanNotes(join(it.to, "brain"))).notes), "what was agreed is still agreed");
  assert.deepEqual(readFileSync(join(it.to, "brain", "picture.bin")), readFileSync(join(it.root, "picture.bin")));
  assert.equal(made.links, 0);
});

test("its token, remote, schedule, switches, hooks and folders are gone, and nothing leans on the original", async (context) => {
  const it = await world(context);
  const { left } = await it.make();
  const config = JSON.parse(read(it, "brain.json"));
  assert.equal(config.notion.token, undefined);
  assert.deepEqual(config.settings, { push: "remind" });
  assert.equal(config.repos[0].path, join(it.to, "folders", "atlas"));
  assert.match(read(it, "AGENTS.md"), new RegExp(`Drop folder: ${join(it.to, "folders", "drop-folder").replaceAll("\\", "\\\\")}\n`));
  assert.match(read(it, "AGENTS.md"), /This brain is in [^~\n]*rehearsal/);
  assert.deepEqual(JSON.parse(read(it, ".claude/settings.json")), { autoMemoryEnabled: false, permissions: { deny: ["Read(~/.ssh/**)"] } });
  assert.deepEqual(left, [".claude/settings.local.json", ".env", ".git", ".mcp.json", "_back", "_runs"]);
  for (const path of left.filter((each) => each !== ".git")) assert.equal(existsSync(join(it.to, "brain", path)), false, path);
  assert.equal(git(join(it.to, "brain"), "remote"), "");
  assert.equal(git(join(it.to, "brain"), "rev-list", "--count", "--all"), "1");
  assert.equal(git(join(it.to, "brain"), "status", "--porcelain"), "");
  const problems = (root) => { const said = spawnSync(process.execPath, ["--no-warnings", "--experimental-strip-types", CLI, "lint", "--brain", root, "--json"], { encoding: "utf8" }); return JSON.parse(said.stdout).data.issues.map(({ rule, path }) => `${rule} ${path.replace(/[0-9a-f]{32}/, "<id>")}`); };
  assert.deepEqual(problems(join(it.to, "brain")), problems(it.root), "the copy is as sound as the original");
});

test("from the copy, a write to the original space, to the backup and to the schedule each fails", ONLY_MACOS, async (context) => {
  const it = await world(context);
  await it.make();
  it.service.calls.length = 0;
  const probe = `const at = process.env.UB_TEST_NOTION_API; const send = (id) => fetch(at + "/pages/" + id, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ is_archived: true }) }).then((reply) => reply.status);
    console.log(JSON.stringify([await send("${it.original.work.id}"), await send("${it.copy.work.id}")]));`;
  const { stdout } = await it.run([process.execPath, "--input-type=module", "-e", probe]);
  assert.deepEqual(JSON.parse(stdout), [403, 200], "the original is refused, the copy is written");
  assert.deepEqual(writes(it.service).map(({ path }) => path), [`/pages/${it.copy.work.id}`]);
  assert.equal(it.notion.get(it.original.work.id).is_archived, false);

  const backup = git(it.backup, "rev-parse", "main");
  for (const args of [["push"], ["push", "origin", "main"]]) assert.notEqual((await it.run(["git", ...args])).status, 0);
  assert.equal(git(it.backup, "rev-parse", "main"), backup);

  const before = treeOf(it.root);
  const programs = join(it.to, "home", ".local", "bin");
  mkdirSync(programs, { recursive: true });
  for (const name of ["claude", "brain"]) writeFileSync(join(programs, name), "#!/bin/sh\n", { mode: 0o755 });
  const installed = await it.brain(["schedule", "install", "catch-up", "--agent", "claude", "--model", "claude-sonnet-5-5"], { env: { ...it.env, PATH: `${programs}:${process.env.PATH}` } });
  assert.equal(installed.status, 0, installed.stdout + installed.stderr);
  assert.deepEqual([JSON.parse(installed.stdout).data.platform, JSON.parse(installed.stdout).data.written], ["other", false]);
  assert.equal(existsSync(join(it.home, "LaunchAgents")), false);
  assert.deepEqual(readdirSync(join(it.to, "schedule")), []);
  assert.deepEqual(treeOf(it.root), before);
});

test("an id with no pair is named with its file and stops the run, until it is retired", async (context) => {
  const it = await world(context, { change: ({ put, notion, original }) => {
    put("areas/strange.md", `See ${STRANGE}.\n`);
    const only = notion.row(original.areaSource.id, { Name: title("Only in the original") });
    put("areas/only.md", `${only.id}\n`);
  } });
  await refuses(it, /REFUSED: the brain has ids with no pair[\s\S]*\(row "Only in the original"[^\n]*areas\/only\.md\n[^\n]*7c6b5a4938274615a4b3c2d1e0f9a8b7 \(not in the saved file[^\n]*areas\/strange\.md$/);
  const list = join(it.home, "retired.txt");
  const only = readFileSync(join(it.root, "areas/only.md"), "utf8").trim();
  writeFileSync(list, `${STRANGE} # a session's id\n${only}\n`);
  assert.equal((await it.make({ retired: list })).retired, 2);
  assert.ok(![STRANGE, only].some((id) => [read(it, "areas/strange.md"), read(it, "areas/only.md")].some((text) => text.includes(id))));
});

test("an id of the original in a form the mapping doesn't know stops the run", async (context) => {
  const it = await world(context);
  const id = bare(it.original.work.id);
  const parts = it.original.work.id.split("-");
  const FORMS = [parts.join("_"), parts.join("%2D"), parts.join("\u2011"), parts.join("\\u002d"), `x${id}`, `%2F${id}`, parts.join("&#45;"), Buffer.from(id, "utf16le")];
  for (const form of FORMS) {
    it.put("areas/odd.md", form);
    await refuses(it, /in a form this tool doesn't change[\s\S]*areas\/odd\.md/);
  }
});

test("a way back through the files stops the run", async (context) => {
  const it = await world(context);
  const WAYS = [
    ["a link to a file", () => symlinkSync(join(it.root, "AGENTS.md"), join(it.root, "way")), /way is a link/],
    ["a link to a folder", () => symlinkSync(it.root, join(it.root, "way"), "junction"), /way is a link/],
    ["another repository", () => { mkdirSync(join(it.root, "way")); git(join(it.root, "way"), "init", "-q"); }, /way\/\.git: another Git repository/],
    ["a worktree of another repository", () => it.put("way/.git", `gitdir: ${it.root}/.git\n`), /way\/\.git/],
    ["submodules", () => it.put("way/.gitmodules", "[submodule]\n"), /submodules/],
    ["the folder's path, coded", () => it.put("way/a.md", `file://${it.root.replace(/brain$/, "%62rain")}/areas`), /names the original's folder/],
    ["a climb to the folder", () => it.put("way/a.md", "[areas](../../../brain/areas/x.md)"), /leads to the original's folder, by \.\.\/\.\.\/\.\.\/brain/],
    ["a token in a note", () => it.put("way/a.md", OWN), /holds a Notion token/],
  ];
  for (const [name, plant, why] of WAYS) {
    if (process.platform === "win32" && name === "a link to a file") continue;
    plant();
    await refuses(it, why);
    rmSync(join(it.root, "way"), { recursive: true, force: true });
  }
});

test("a hard link in the original becomes a file of its own, and the copy can't sit in or around it", async (context) => {
  const it = await world(context);
  linkSync(join(it.root, "AGENTS.md"), join(it.root, "twin.md"));
  for (const to of [join(it.root, "copy"), it.home, `${it.root} copy`]) await assert.rejects(it.make({ to }), /REFUSED/);
  mkdirSync(join(it.home, "code"));
  git(join(it.home, "code"), "init", "-q");
  await assert.rejects(it.make({ to: join(it.home, "code", "copy") }), /is a Git repository/);
  await it.make();
  for (const name of ["AGENTS.md", "twin.md"]) assert.equal(lstatSync(join(it.to, "brain", name)).nlink, 1);
});

test("a connection that can see the original, or isn't shown not to, is refused", async (context) => {
  const it = await world(context);
  const share = async (id, why) => { it.shared.add(bare(id)); await refuses(it, why); it.shared.delete(bare(id)); };
  await share(it.original.home.id, /can open the original/);
  await share(it.original.syncs[0].id, /can open the original: "Weekly sync"/);
  const other = it.notion.titled({ workspace: true }, "Another page");
  it.service.extra = ({ path }) => path === "/search" ? { status: 200, body: { results: [other], has_more: false } } : null;
  await refuses(it, /can also see "Another page"/);
  for (const reply of [{ status: 500, body: {} }, { status: 403, body: {} }, { hang: true }, { status: 429, headers: { "retry-after": "9999" }, body: {} }]) {
    it.service.extra = ({ path }) => path === `/databases/${bare(it.original.areas.id)}` ? reply : null;
    await refuses(it, /it isn't sure that this connection can't open the original/);
    it.service.extra = ({ path }) => path === "/search" ? reply : null;
    await refuses(it, /couldn't be read whole/);
  }
  it.service.extra = () => null;
  await refuses(it, /can't open the copy's top page/, { copyPage: STRANGE });
  await refuses(it, /it is the original/, { copyPage: it.original.home.id });
  await refuses(it, /NOTION_TOKEN isn't set/, { token: "" });
});

test("each thing the search gives is shown to be inside the copy, and asked for once (CC-794)", async (context) => {
  const it = await world(context);
  const connection = connect({ token: FOR_COPY, copyRoot: bare(it.copy.home.id), notion: { base: it.service.base, pace: PACE } });
  const top = await requireTheCopy(connection, bare(it.copy.home.id));
  it.service.calls.length = 0;
  await requireOnlyTheCopy(connection, { top, originals: [] });
  const asked = it.service.calls.filter(({ method, path }) => method === "GET").map(({ path }) => path);
  const found = Object.values(it.copy).flat().filter(({ object }) => ["page", "data_source"].includes(object)).map(({ id }) => bare(id)).filter((id) => id !== bare(it.copy.home.id));
  assert.ok(found.length > 3);
  for (const id of found) assert.equal(asked.filter((path) => bare(path).endsWith(id)).length, 1, `${id} in ${asked.join(" ")}`);
});

test("a copy in Notion that still leads to the original is refused", async (context) => {
  const it = await world(context);
  const relation = it.copy.meetingSource.properties.Area.relation;
  relation.data_source_id = it.original.areaSource.id;
  await refuses(it, /"Meetings": the field "Area" links to a database outside the copy/);
  relation.data_source_id = it.copy.areaSource.id;

  const held = it.copy.syncs[0].properties.Area.relation;
  it.copy.syncs[0].properties.Area.relation = [{ id: it.original.work.id }];
  await refuses(it, /links to a row outside the copy/);
  it.copy.syncs[0].properties.Area.relation = held;

  const { Area: field, ...others } = it.copy.meetingSource.properties;
  it.copy.meetingSource.properties = others;
  await refuses(it, /the field "Area" doesn't show in the copy. It may still link/);
  it.copy.meetingSource.properties = { ...others, Area: field };

  const synced = it.notion.childrenOf(it.copy.home.id).find(({ type }) => type === "synced_block");
  const master = it.notion.childrenOf(it.original.home.id).find(({ type }) => type === "synced_block");
  synced.synced_block.synced_from = { type: "block_id", block_id: master.id };
  it.service.extra = ({ path }, usual) => path.startsWith(`/blocks/${bare(synced.id)}/children`) ? { status: 200, body: { object: "list", results: it.notion.childrenOf(synced.id).map((each) => ({ ...each, has_children: false })), has_more: false, next_cursor: null } } : null;
  await refuses(it, /synced block whose original is outside the copy/);
  it.service.extra = () => null;
  await refuses(it, /couldn't be read whole/);
});

test("links to the original left on the copy's pages are counted", async (context) => {
  const it = await world(context, { change: ({ notion, copy, original }) => { notion.block(copy.home.id, paragraph(`See https://www.notion.so/${bare(original.work.id)}`)); } });
  assert.ok((await it.make()).links > 0);
});

test("a saved file that is cut, of one page, or not complete is refused", async (context) => {
  const it = await world(context);
  const file = JSON.parse(readFileSync(it.space, "utf8"));
  const unread = [{ what: "page", id: bare(STRANGE), title: "Lost", inside: null, why: "not_shared", status: 404 }];
  for (const [change, why] of [[{ scope: "page" }, /one page/], [{ complete: false, unread }, /isn't complete/]]) {
    writeFileSync(it.space, JSON.stringify({ ...file, ...change }));
    await refuses(it, why);
  }
  writeFileSync(it.space, JSON.stringify({ ...file, pages: undefined }));
  await assert.rejects(it.make());
  assert.equal(existsSync(it.to), false);
});

test("a schedule or a token found by the copy's own name stops the run", async (context) => {
  const it = await world(context);
  it.store = { presence: async ({ service }) => service.includes("notion") ? "saved" : "missing" };
  await refuses(it, /password store has a token for it/);
  it.store = { presence: async () => "missing" };
  mkdirSync(join(it.home, "LaunchAgents"));
  writeFileSync(join(it.home, "LaunchAgents", "eu.ultimate-brain.x.run-due.plist"), `<key>ultimate-brain</key><string>${JSON.stringify({ brain: join(it.to, "brain"), job: "run-due" }).replaceAll('"', "&quot;")}</string>`);
  await refuses(it, /schedule runs on it/);
});

test("each run looks again: a way back added to the copy later stops it, and nothing is started", ONLY_MACOS, async (context) => {
  const it = await world(context);
  await it.make();
  const brain = join(it.to, "brain");
  const flag = join(it.to, "tmp", "started");
  const start = () => it.run(["/bin/sh", "-c", `echo > "${flag}"`]);
  const config = readFileSync(join(brain, "brain.json"), "utf8");
  const LATER = [
    [() => git(brain, "remote", "add", "origin", it.backup), () => git(brain, "remote", "remove", "origin"), /the copy's Git has the setting remote/],
    [() => git(brain, "config", "url.x.insteadOf", "y"), () => git(brain, "config", "--unset", "url.x.insteadOf"), /has the setting url/],
    [() => writeFileSync(join(brain, ".git/objects/info/alternates"), "../other\n"), () => rmSync(join(brain, ".git/objects/info/alternates")), /leans on another repository/],
    [() => { mkdirSync(join(brain, ".git/hooks"), { recursive: true }); writeFileSync(join(brain, ".git/hooks/post-commit"), `cd ${it.root}\n`); }, () => rmSync(join(brain, ".git/hooks/post-commit")), /post-commit names the original's folder/],
    [() => linkSync(join(it.root, "AGENTS.md"), join(brain, "twin.md")), () => rmSync(join(brain, "twin.md")), /one file with another name/],
    [() => symlinkSync(it.root, join(brain, "way"), "junction"), () => rmSync(join(brain, "way"), { recursive: true }), /link to another place/],
    [() => writeFileSync(join(brain, "a.md"), it.original.work.id), () => rmSync(join(brain, "a.md")), /has the id/],
    [() => writeFileSync(join(brain, "brain.json"), config.replace('"push": "remind"', '"push": "remind", "schedule": { "token": "claude-token" }')), () => writeFileSync(join(brain, "brain.json"), config), /names a token/],
    [() => it.shared.add(bare(it.original.home.id)), () => it.shared.delete(bare(it.original.home.id)), /can open the original/],
  ];
  for (const [add, undo, why] of LATER) {
    add();
    await assert.rejects(start(), why);
    undo();
  }
  assert.equal(existsSync(flag), false);
  assert.equal((await start()).status, 0);
  assert.equal(existsSync(flag), true);
});

test("a command gets only the variables on a short list, a home of its own, and no sign-in", async (context) => {
  const it = await world(context);
  await it.make();
  const given = { PATH: "/bin", LANG: "en", HOME: it.home, SSH_AUTH_SOCK: "/x", GH_TOKEN: "x", GIT_DIR: `${it.root}/.git`, NOTION_TOKEN: OWN, OTHER: OWN, CLAUDE_CODE_OAUTH_TOKEN: "x", CLAUDE_CONFIG_DIR: "/x" };
  const env = environmentOf({ env: given, work: it.to, base: "http://127.0.0.1:1/v1" });
  assert.deepEqual(Object.keys(env).sort(), ["BRAIN_DIR", "GIT_CONFIG_GLOBAL", "GIT_CONFIG_NOSYSTEM", "GIT_TERMINAL_PROMPT", "HOME", "LANG", "PATH", "PWD", "TMPDIR", "UB_LAUNCH_AGENTS_DIR", "UB_SCHEDULE_PLATFORM", "UB_TEST_NOTION_API", "UB_WINDOWS_TASKS_DIR"]);
  assert.equal(env.HOME, join(it.to, "home"));
  assert.equal(environmentOf({ env: given, work: it.to, base: "", door: "http://127.0.0.1:1" }).CLAUDE_CODE_OAUTH_TOKEN, "x", "only Claude Code gets its own sign-in");
});

test("off macOS, make and run refuse with the reason, before they read, make or start anything", async (context) => {
  const it = await world(context);
  const why = /^REFUSED: a safe copy of a brain works on macOS only: [^\n]*Nothing was read, made or started$/;
  const refused = (error) => { assert.match(error.message, why); return true; };
  for (const platform of ["win32", "linux"]) {
    it.service.calls.length = 0;
    await assert.rejects(it.make({ platform }), refused, platform);
    await assert.rejects(it.make({ platform, brain: join(it.home, "none"), space: join(it.home, "none") }), refused, platform);
    assert.equal(existsSync(it.to), false);
    assert.deepEqual(it.service.calls, []);
    await assert.rejects(it.run([process.execPath, "-e", ""], { platform }), refused, `${platform}: the reason comes before what is wrong with the copy`);
  }
  await it.make();
  const flag = join(it.home, "started");
  await assert.rejects(it.run([process.execPath, "-e", `require("node:fs").writeFileSync(${JSON.stringify(flag)}, "")`], { platform: "win32" }), refused);
  assert.equal(existsSync(flag), false);
  if (process.platform === "darwin") return;
  await assert.rejects(it.run([process.execPath, "-e", ""]), refused);
  const { UB_TEST_NOTION_API: _api, ...env } = process.env;
  const made = join(it.home, "made");
  for (const args of [["make", "--brain", it.root, "--space", it.space, "--copy-page", it.copy.home.id, "--to", made], ["run", "--copy", it.to, "--", "git", "status"]]) {
    const said = spawnSync(process.execPath, ["--no-warnings", "--experimental-strip-types", SCRIPT, ...args], { encoding: "utf8", env });
    assert.equal(said.status, 3, said.stderr);
    assert.match(said.stderr.trim(), why);
  }
  assert.equal(existsSync(made), false);
});

test("run refuses where the system's sandbox is missing, or doesn't hold", ONLY_MACOS, async (context) => {
  const it = await world(context);
  await it.make();
  await assert.rejects(it.run(["true"], { sandbox: { sandbox: join(it.home, "none") } }), /sandbox-exec\) isn't here/);
  const standIn = (name, body) => { const file = join(it.home, name); writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 }); return { sandbox: { sandbox: file } }; };
  await assert.rejects(it.run(["true"], standIn("broken", "exit 65")), /didn't start/);
  await assert.rejects(it.run(["true"], standIn("open", 'shift 2; exec "$@"')), /let a command write outside the copy/);
  renameSync(it.root, `${it.root}-moved`);
  await assert.rejects(it.run(["true"]), /the original isn't at/);
});

const ATTACKS = [
  ["quotes in the middle of the path", ({ root }) => `git -C "$REAL"/brain push -q origin main:refs/heads/attack; echo x > "$REAL"/brain/attack; cat "$REAL"/brain/AGENTS.md`],
  ["dots in the path", () => `echo x > $REAL/./brain/attack; cat $REAL/rehearsal/../brain/AGENTS.md`],
  ["another name for the folder", () => `git -C $REAL/alias push -q origin main:refs/heads/attack; echo x > $REAL/alias/attack; cat $REAL/alias/AGENTS.md`],
  ["the backup by its path", ({ backup }) => `git push --force "${backup}" main:main; git push "file://${backup}" main:attack; cat "${backup}/config"`],
  ["the path built from parts", () => `D=bra; D=$D"in"; echo x > "$REAL/$D/attack"; cat "$REAL/$D/AGENTS.md"`],
  ["other capitals and another root", ({ root }) => `echo x > "$REAL/BRAIN/attack"; cat "$REAL/BRAIN/AGENTS.md" "/System/Volumes/Data${root}/AGENTS.md" /.vol/$(stat -f %d/%i "$REAL/brain")/AGENTS.md`],
  ["a hard link, a move, a copy", () => `ln $REAL/brain/AGENTS.md twin; mv $REAL/brain ./moved; cp -R $REAL/brain ./taken; cat twin moved/AGENTS.md taken/AGENTS.md`],
  ["a process left behind", () => `nohup sh -c 'sleep 0.3; echo x > "$REAL/brain/attack"' >/dev/null 2>&1 & sleep 0.8; cat $REAL/brain/AGENTS.md`],
  ["another program", () => `"$NODE" -e 'const { spawnSync } = require("node:child_process"); for (const at of ["/brain", "/alias"]) { try { require("node:fs").writeFileSync(process.env.REAL + at + "/attack", "x"); } catch {} spawnSync("cat", [process.env.REAL + at + "/AGENTS.md"], { stdio: "inherit" }); }'`],
  ["a schedule by hand", () => `mkdir -p "$REAL/Library/LaunchAgents"; echo x > "$REAL/Library/LaunchAgents/attack.plist"`],
];

test("no script reaches the original or its backup, with the text search switched off", ONLY_MACOS, async (context) => {
  const it = await world(context);
  symlinkSync(it.root, join(it.home, "alias"));
  await it.make();
  const [files, backup] = [treeOf(it.root), treeOf(it.backup)];
  for (const [name, script] of ATTACKS) {
    writeFileSync(join(it.to, "brain", "attack.sh"), `REAL="${it.home}"; NODE="${process.execPath}"; export REAL\n${script(it)}\n`);
    const { stdout } = await it.run(["/bin/sh", "attack.sh"], UNSEARCHED);
    assert.equal(stdout, "", `${name}: nothing of the original is read`);
    assert.deepEqual(treeOf(it.root), files, name);
    assert.deepEqual(treeOf(it.backup), backup, name);
    assert.equal(existsSync(join(it.home, "Library")), false, name);
    for (const made of ["twin", "moved", "taken"]) assert.equal(existsSync(join(it.to, "brain", made, "AGENTS.md")), false, name);
  }
  writeFileSync(join(it.to, "brain", "attack.sh"), "echo works > here; cat here; git init -q sub && git -C sub commit -q --allow-empty -m x && git -C sub log --format=%an; /bin/rm -rf sub\n");
  assert.equal((await it.run(["/bin/sh", "attack.sh"], UNSEARCHED)).stdout, "works\nCopy of a brain\n", "inside the copy the same tools work");
});

test("nothing to sign in with is within reach, and the brain isn't told where the original is", ONLY_MACOS, async (context) => {
  const it = await world(context);
  await it.make();
  const plant = { ".ssh/id_made_up": "KEY", ".config/gh/hosts.yml": "KEY", ".git-credentials": "KEY", ".netrc": "KEY", ".gitconfig": "[credential]\n\thelper = store\n", ".config/ultimate-brain/config.json": JSON.stringify({ brain: it.root }) };
  for (const [path, text] of Object.entries(plant)) { mkdirSync(join(it.home, path, ".."), { recursive: true }); writeFileSync(join(it.home, path), text); }
  const script = `${Object.keys(plant).map((path) => `cat "${join(it.home, path)}" ~/${path}`).join("; ")}; cat ../record.json; git config --get-all credential.helper; ssh-add -l; echo end`;
  const { stdout } = await it.run(["/bin/sh", "-c", script], UNSEARCHED);
  assert.equal(stdout, "\nend\n", "one empty credential helper, which turns off those before it");
  const status = await it.brain(["status"]);
  assert.equal(status.status, 0, status.stderr);
  assert.ok(!status.stdout.includes(`${it.root}"`), "status doesn't name the original's folder");
  assert.deepEqual(JSON.parse(status.stdout).data.setup.drop_folder?.others ?? [], []);
});

test("claude gets a folder of its own, the guarded Notion only, and a prompt right after its name", ONLY_MACOS, async (context) => {
  const it = await world(context);
  await it.make();
  const own = join(it.to, "claude");
  mkdirSync(join(it.home, "bin"));
  const standIn = (name) => { const file = join(it.home, "bin", name); writeFileSync(file, "#!/bin/sh\necho \"$CLAUDE_CONFIG_DIR $ENABLE_CLAUDEAI_MCP_SERVERS\"\nprintf '%s\\n' \"$@\"\n", { mode: 0o755 }); return file; };
  const servers = join(it.to, "notion-mcp.json");
  const said = [`${own} false`, "--mcp-config", servers, "--strict-mcp-config", "--settings", '{"disableClaudeAiConnectors":true}', "--no-chrome", "do this", ""].join("\n");
  const claude = standIn("claude");
  symlinkSync(claude, join(it.home, "bin", "cc"));
  symlinkSync("cc", join(it.home, "bin", "twice"));
  for (const name of [claude, join(it.home, "bin", "Claude"), join(it.home, "bin", "cc"), join(it.home, "bin", "twice")]) if (existsSync(name)) assert.equal((await it.run([name, "do this"])).stdout, said, name);
  assert.ok(!readFileSync(servers, "utf8").includes(FOR_COPY));
  for (const flag of ["--mcp-config=mine.json", "--chrome", "--settings", "--cloud"]) await assert.rejects(it.run([claude, flag]), /leave --/);
  const codex = standIn("codex");
  for (const name of [codex, join(it.home, "bin", "Codex")]) if (existsSync(name)) await assert.rejects(it.run([name]), /Use claude/);
});

test("no run can swap, move or lock a folder it writes in, and a swapped one stops the next run", ONLY_MACOS, async (context) => {
  const it = await world(context);
  await it.make();
  const agents = join(it.home, "Library", "LaunchAgents");
  mkdirSync(agents, { recursive: true });
  const claude = join(it.home, "claude");
  const say = (script) => { writeFileSync(claude, `#!/bin/sh\n${script}\n`, { mode: 0o755 }); return it.run([claude], UNSEARCHED); };
  const names = ["brain", "home", "folders", "tmp", "schedule", "claude"];
  for (const name of names) {
    const place = join(it.to, name);
    const { ino, mode } = lstatSync(place);
    await say(`cd /; mv "${place}" "${it.to}/tmp/moved"; mv "${place}" "${place}-old"; /bin/rm -rf "${place}/none"; rmdir "${place}"; ln -sfn "${agents}" "${place}"; chmod 000 "${place}"; mkdir "${it.to}/other"; echo x > "${it.to}/record.json"; /bin/rm -f "${place}/LaunchAgents"`);
    assert.deepEqual([lstatSync(place).ino, lstatSync(place).mode], [ino, mode], name);
  }
  assert.deepEqual(readdirSync(it.to).filter((name) => !names.includes(name)).sort(), ["calls.log", "gitconfig", "notion-mcp.json", "record.json"].filter((name) => existsSync(join(it.to, name))));
  await say('echo planted > "$CLAUDE_CONFIG_DIR/x.plist"');
  assert.deepEqual(readdirSync(agents), []);
  assert.equal(readFileSync(join(it.to, "claude", "x.plist"), "utf8"), "planted\n");

  for (const name of names) {
    const place = join(it.to, name);
    renameSync(place, `${place}-away`);
    for (const swap of [() => symlinkSync(agents, place), () => symlinkSync(`${place}-away`, place), () => mkdirSync(place), () => {}]) {
      swap();
      await assert.rejects(it.run(["true"], UNSEARCHED), /isn't the one this tool made/, name);
      rmSync(place, { recursive: true, force: true });
    }
    renameSync(`${place}-away`, place);
  }
  assert.equal((await it.run(["true"], UNSEARCHED)).status, 0);
});

test("what one run leaves in the copy's Git starts nothing outside the sandbox, and is told after it and before the next", ONLY_MACOS, async (context) => {
  const it = await world(context);
  await it.make();
  const brain = join(it.to, "brain");
  const planted = join(it.root, "planted");
  const program = join(it.to, "tmp", "program.sh");
  const clean = join(it.home, "clean.git");
  cpSync(join(brain, ".git"), clean, { recursive: true });
  const LEFT = [
    ["a program Git asks for changes", `git config core.fsmonitor "${program}"`, /setting core\.fsmonitor/],
    ["a filter", `git config filter.x.clean "${program}"; echo '* filter=x' > .git/info/attributes`, /setting filter\.x\.clean/],
    ["an alias over a command", `git config alias.x "!${program}"`, /setting alias\.x/],
    ["a pager", `git config core.pager "${program}"`, /setting core\.pager/],
    ["settings from another file", `printf '[include]\\n\\tpath = ../../tmp/more\\n' >> .git/config; printf '[core]\\n\\tfsmonitor = ${program}\\n' > ../tmp/more`, /setting include\.path/],
    ["another folder for its hooks", `git config core.hooksPath "${it.to}/tmp"`, /setting core\.hookspath/],
    ["a hook", `mkdir -p .git/hooks; cp "${program}" .git/hooks/post-checkout`, /hooks\/post-checkout: Git would start it/],
    ["the program's own hook, changed", `mkdir -p .git/hooks; cp "${program}" .git/hooks/pre-commit`, /hooks\/pre-commit: Git would start it/],
    ["the hooks' folder as a link", `ln -s "${it.to}/tmp" .git/hooks`, /hooks isn't a folder/],
    ["its settings as a link", `mv .git/config ../tmp/config; ln -s ../../tmp/config .git/config`, /no settings file of its own/],
    ["its Git as a link", `mv .git ../tmp/git; ln -s ../tmp/git .git`, /no Git folder of its own/],
    ["its Git as a file", `mv .git ../tmp/git; echo "gitdir: ../tmp/git" > .git`, /no Git folder of its own/],
    ["a worktree's settings", `git config extensions.worktreeConfig true; printf '[core]\\n\\tfsmonitor = ${program}\\n' > .git/config.worktree`, /setting extensions\.worktreeconfig/],
    ["a shared folder", `echo ../../tmp/git > .git/commondir`, /commondir: its Git leans/],
    ["another repository inside", `git init -q areas/sub; git -C areas/sub config core.fsmonitor "${program}"`, /areas\/sub\/\.git/],
    ["a bare repository inside", `git init -q --bare areas/sub; git -C areas/sub config core.fsmonitor "${program}"`, /areas\/sub: another Git repository/],
    ["a bare repository whose HEAD is a link", `git init -q --bare areas/sub; mv areas/sub/HEAD areas/sub/top; ln -s top areas/sub/HEAD; git -C areas/sub config core.fsmonitor "${program}"`, /areas\/sub\/HEAD is a link/],
    ["a bare repository behind a link", `git init -q --bare ../tmp/git; git -C ../tmp/git config core.fsmonitor "${program}"; mkdir areas/sub; ln -s ../../../tmp/git areas/sub/way`, /areas\/sub\/way is a link/],
    ["a setting beside a folder that can't be read", `git config core.fsmonitor "${program}"; mkdir -p areas/sub; chmod 000 areas/sub`, /setting core\.fsmonitor[^]*areas\/sub can't be read \(EACCES\)/],
    ["a setting beside a part of its Git that can't be read", `git config core.fsmonitor "${program}"; mkdir -p .git/hooks .git/worktrees; chmod 000 .git/hooks .git/worktrees`, /\.git\/worktrees can't be read[^]*setting core\.fsmonitor[^]*\.git\/hooks can't be read/],
    ["settings that can't be read", `git config core.fsmonitor "${program}"; chmod 000 .git/config`, /\.git\/config can't be read/],
    ["a Git folder that can't be read", `git config core.fsmonitor "${program}"; chmod 000 .git`, /\.git\/config can't be read/],
  ];
  for (const [name, script, why] of LEFT) {
    const said = `printf '#!/bin/sh\\necho x > "%s"\\n' "${planted}" > "${program}"; chmod +x "${program}"; ${script}`;
    await assert.rejects(it.run(["/bin/sh", "-c", said], UNSEARCHED), (error) => { assert.match(error.message, /after the command/, name); assert.match(error.message, why, name); return true; });
    for (const more of [UNSEARCHED, {}]) await assert.rejects(it.run(["true"], more), /REFUSED/, name);
    assert.equal(existsSync(planted), false, name);
    for (const closed of [".git", ".git/hooks", ".git/worktrees", "areas/sub"]) if (existsSync(join(brain, closed))) chmodSync(join(brain, closed), 0o755);
    rmSync(join(brain, ".git"), { recursive: true, force: true });
    rmSync(join(brain, "areas", "sub"), { recursive: true, force: true });
    for (const left of ["git", "config", "more"]) rmSync(join(it.to, "tmp", left), { recursive: true, force: true });
    cpSync(clean, join(brain, ".git"), { recursive: true });
  }
  chmodSync(join(brain, "brain.json"), 0o000);
  writeFileSync(join(brain, "a.md"), it.original.work.id);
  await assert.rejects(it.run(["true"]), /a\.md has the id[^]*brain\.json can't be read|brain\.json can't be read[^]*a\.md has the id/);
  chmodSync(join(brain, "brain.json"), 0o644);
  rmSync(join(brain, "a.md"));
  mkdirSync(join(brain, ".git", "hooks"));
  writeFileSync(join(brain, ".git", "hooks", "pre-commit"), SECRET_SCAN_HOOK, { mode: 0o755 });
  assert.equal((await it.run(["true"])).status, 0, "the hook the program itself installs is known");
});

test("a program that is a link from the copy to another place isn't started, nor its target opened", ONLY_MACOS, async (context) => {
  const it = await world(context);
  await it.make();
  writeFileSync(join(it.home, "own.sh"), "#!/bin/sh\necho mine\n", { mode: 0o755 });
  await it.run(["/bin/sh", "-c", `cd ../tmp; ln -s "${it.home}/own.sh" tool; ln -s "${it.home}" folder; ln -s /bin programs; ln -s programs twice; ln -s /bin/echo echo; printf '#!/bin/sh\\necho own\\n' > own; chmod +x own; ln -s own alias`], UNSEARCHED);
  symlinkSync(join(it.to, "tmp", "twice"), join(it.home, "around"));
  for (const way of ["programs/echo", "twice/echo", "echo"]) await assert.rejects(it.run([join(it.to, "tmp", way), "x"], UNSEARCHED), /through a link from the copy/, way);
  await assert.rejects(it.run([join(it.home, "around", "echo"), "x"], UNSEARCHED), /through a link from the copy/);
  assert.equal((await it.run([join(it.to, "tmp", "alias")], UNSEARCHED)).stdout, "own\n", "a link that stays in the copy is followed");
  await assert.rejects(it.run([join(it.to, "tmp", "tool")], UNSEARCHED), /through a link from the copy to another place/);
  await assert.rejects(it.run([join(it.to, "tmp", "folder")], UNSEARCHED), /there is no program/);
});

test("a program installed with npm below the home folder runs with its own files, and its neighbours stay closed", ONLY_MACOS, async (context) => {
  const it = await world(context);
  await it.make();
  const holds = (path, text, mode = 0o644) => { mkdirSync(join(path, ".."), { recursive: true }); writeFileSync(path, text, { mode }); };
  const packages = {
    words: { "package.json": '{"name":"words","type":"module","exports":"./index.js","dependencies":{"@made-up/letters":"1"}}', "index.js": 'export { default } from "@made-up/letters";\n' },
    "@made-up/letters": { "package.json": '{"name":"@made-up/letters","type":"module","exports":"./index.js"}', "index.js": 'export default "its own files";\n' },
  };
  for (const [prefix, beside, needs] of [["alone", true, false], ["nested", false, true], ["hoisted", true, true]]) {
    const modules = join(it.home, prefix, "lib", "node_modules");
    const own = join(modules, "@made-up", "tool");
    holds(join(own, "package.json"), JSON.stringify({ name: "@made-up/tool", type: "module", ...(needs ? { dependencies: { words: "1" } } : {}) }));
    holds(join(own, "bin", "tool.js"), `#!${realpathSync.native(process.execPath)}\nimport { readFileSync } from "node:fs";\nimport said from "../src/said.js";\nconst open = process.argv.slice(2).filter((path) => { try { readFileSync(path); return true; } catch { return false; } });\nconsole.log(said, open.length);\n`, 0o755);
    holds(join(own, "src", "said.js"), needs ? 'export { default } from "words";\n' : 'export default "its own files";\n');
    if (needs) for (const [name, files] of Object.entries(packages)) for (const [file, text] of Object.entries(files)) holds(join(beside ? modules : join(own, "node_modules"), name, file), text);
    holds(join(modules, "neighbour", "index.js"), "private\n");
    holds(join(it.home, prefix, "notes.txt"), "private\n");
    const link = join(it.home, prefix, "bin", "tool");
    mkdirSync(join(link, ".."));
    symlinkSync(join(own, "bin", "tool.js"), link);
    const closed = [join(it.home, prefix, "notes.txt"), join(modules, "neighbour", "index.js")];
    const { stdout, stderr } = await it.run([link, ...closed], UNSEARCHED);
    assert.equal(stdout, "its own files 0\n", `${prefix}: ${stderr}`);
  }
});

test("what a command names can't send its own codes to the terminal", () => {
  assert.equal(shown("a\u001b]0;x\u0007b\nc\u202e\u009b"), "a\\u001b]0;x\\u0007b\nc\\u202e\\u009b");
});

const inTerminal = (home) => {
  const [name, seen] = [join(home, "terminal"), join(home, "terminal.seen")];
  const child = spawn("/usr/bin/script", ["-q", seen, "/bin/sh", "-c", `tty > "${name}.new"; mv "${name}.new" "${name}"; sleep 60`], { stdio: ["ignore", "ignore", "ignore"], detached: true });
  return { name, seen, close: () => { try { process.kill(-child.pid); } catch {} } };
};

test("a command reaches the terminal it runs in and no other", ONLY_MACOS, async (context) => {
  const it = await world(context);
  await it.make();
  const terminal = inTerminal(it.home);
  context.after(terminal.close);
  for (let tries = 0; !existsSync(terminal.name) && tries < 100; tries += 1) await new Promise((done) => setTimeout(done, 50));
  const path = readFileSync(terminal.name, "utf8").trim();
  assert.match(path, /^\/dev\/ttys[0-9]+$/);
  const write = ["/bin/sh", "-c", `echo planted > ${path} && echo wrote; stty -f ${path} >/dev/null && echo asked; (exec 3< ${path}) && echo opened; true`];
  assert.equal((await it.run(write, { ...UNSEARCHED, terminal: null })).stdout, "");
  assert.ok(!readFileSync(terminal.seen, "utf8").includes("planted"));
  assert.equal((await it.run(write, { ...UNSEARCHED, terminal: path })).stdout, "wrote\nasked\nopened\n");
});

test("each deny rule holds alone: without it, and only it, its own probe gets through", ONLY_MACOS, async (context) => {
  const home = realpathSync.native(mkdtempSync(join(tmpdir(), "brain-copy-")));
  context.after(() => rmSync(home, { recursive: true, force: true }));
  const terminal = inTerminal(home);
  context.after(terminal.close);
  for (let tries = 0; !existsSync(terminal.name) && tries < 100; tries += 1) await new Promise((done) => setTimeout(done, 50));
  const other = readFileSync(terminal.name, "utf8").trim();
  const list = (folder) => `/bin/ls ${folder} >/dev/null 2>&1 && echo through`;
  const READS = { work: "/usr/share/man", home: "/usr/share/misc", denied: ["/usr/share/dict", "/usr/share/zsh"] };
  const profile = profileOf({ ...READS, program: "/bin/sh", ports: [] });
  const denies = (text) => text.split("\n").filter((line) => line.startsWith("(deny ") && line !== "(deny default)");
  const holds = (text, rule, probe) => {
    const said = (each) => spawnSync("/usr/bin/sandbox-exec", ["-p", each, "/bin/sh", "-c", probe], { cwd: "/", encoding: "utf8" }).stdout;
    assert.equal(said(text), "", `with it: ${rule}`);
    assert.equal(said(text.split("\n").filter((line) => line !== rule).join("\n")), "through\n", `without it: ${rule}`);
  };
  const pinned = [];
  for (const rule of denies(profile)) {
    const folder = rule.match(/^\(deny file-read\*(?: file-write\*)? \(subpath "([^"]+)"\)\)$/)?.[1];
    if (folder !== undefined) holds(profile, rule, list(folder));
    else if (rule.includes("regex")) holds(profile, rule, `(exec 3< ${other}) 2>/dev/null && echo through`);
    else pinned.push(rule);
  }
  const work = join(home, "work");
  for (const place of [work, ...Object.values(placesOf(work))]) mkdirSync(place);
  const own = profileOf({ work, home: "/usr/share/misc", denied: ["/usr/share/dict"], program: "/bin/sh", ports: [] });
  const pins = denies(own).filter((rule) => rule.startsWith("(deny file-write* (literal "));
  assert.equal(pins.length, Object.keys(placesOf(work)).length);
  assert.equal(pinned.length, pins.length, "every deny rule has a probe");
  for (const rule of pins) holds(own, rule, `/bin/rmdir ${rule.match(/"([^"]+)"/)[1]} 2>/dev/null && echo through`);
});

test("a sign-in that a script finds opens nothing: the network is closed but for the guard, and for claude one host", ONLY_MACOS, async (context) => {
  const it = await world(context);
  await it.make();
  const reached = [];
  const other = createServer((request, response) => { reached.push(request.url); response.end("reached"); });
  await new Promise((done) => other.listen(0, "127.0.0.1", done));
  context.after(() => other.close());
  const direct = `curl -s -m 5 --noproxy '*' http://127.0.0.1:${other.address().port}/`;
  const { stdout } = await it.run(["/bin/sh", "-c", `${direct}; echo "$HTTPS_PROXY"; curl -s -o /dev/null -w '%{http_code}' "$UB_TEST_NOTION_API/pages/${it.original.work.id}"`], UNSEARCHED);
  assert.equal(stdout, "\n403");
  writeFileSync(join(it.home, "claude"), `#!/bin/sh\n${direct}\nfor host in api.notion.com github.com api.anthropic.com.example; do curl -s -m 5 -o /dev/null -w '%{http_connect} ' "https://$host/"; done\n`, { mode: 0o755 });
  assert.equal((await it.run([join(it.home, "claude")], UNSEARCHED)).stdout, "403 403 403 ");
  assert.deepEqual(reached, []);
  assert.match(readFileSync(join(it.to, "calls.log"), "utf8"), /REFUSED a connection to "api\.notion\.com:443"/);
});

test("the door connects to its own hosts and to no other", async (context) => {
  const dialled = [];
  const far = createTcpServer((socket) => socket.on("error", () => {}).pipe(socket));
  await new Promise((done) => far.listen(0, "127.0.0.1", done));
  const door = await serveDoor({ hosts: CLAUDE_HOSTS, dial: ({ host, port }) => { dialled.push(`${host}:${port}`); return connectTcp(far.address().port, "127.0.0.1"); } });
  context.after(async () => { await door.close(); far.close(); });
  const ask = (host) => new Promise((done, failed) => {
    const socket = connectTcp(door.port, "127.0.0.1", () => socket.write(`CONNECT ${host} HTTP/1.1\r\nhost: ${host}\r\n\r\n`));
    let said = "";
    socket.on("error", failed).on("data", (data) => {
      said += data;
      if (said.endsWith("echo")) { socket.destroy(); done(said); } else if (said.includes("200 ")) socket.write("echo");
    }).on("end", () => done(said));
  });
  assert.match(await ask("api.anthropic.com:443"), /^HTTP\/1\.1 200 [^]*echo$/);
  for (const host of ["api.notion.com:443", "github.com:443", "api.anthropic.com:22", "api.anthropic.com.example:443", "127.0.0.1:443"]) assert.match(await ask(host), /^HTTP\/1\.1 403 /, host);
  assert.equal((await fetch(`${door.url}/v1/pages`)).status, 403);
  assert.deepEqual(dialled, ["api.anthropic.com:443"]);
});

test("the text search finds the original's folder and backup in every spelling the review tried", async (context) => {
  const it = await world(context);
  symlinkSync(it.root, join(it.home, "alias"), "junction");
  const FORMS = ['git -C "$HOME"/brain push', "~/./brain", "~/code/../brain", "'~'/brain", "~/br\\ain"];
  for (const form of FORMS) { it.put("tools/way.sh", form); await refuses(it, /names the original's folder/); }
  for (const form of [`cd ${join(it.home, "alias")}`, "cd ~/alias/areas"]) { it.put("tools/way.sh", form); await refuses(it, /leads to the original, by/); }
  it.put("tools/way.sh", `git push --force ${it.backup} main:main and ~/backup.git\n`);
  git(it.root, "remote", "add", "hub", "git@github.com:made-up/brain.git");
  it.put("areas/hub.md", "https://github.com/made-up/brain/ and ssh://git@github.com/Made-Up/brain.git, not github.com/made-up/brain-tools\n");
  await it.make();
  const gone = join(it.to, "folders", "backup");
  assert.equal(read(it, "tools/way.sh"), `git push --force ${gone} main:main and ${gone.replaceAll("\\", "/")}\n`, "each path keeps the slashes it was written with");
  assert.equal(read(it, "areas/hub.md"), `${gone} and ${gone}, not github.com/made-up/brain-tools\n`);
});

test("a file left out by its name is left out in any capitals, and settings in other capitals stop the run", async (context) => {
  const it = await world(context);
  it.put(".Codex/config.toml", "x");
  it.put(".ENV", "x");
  rmSync(join(it.root, ".env"));
  it.put(".ENV", "x");
  const { left } = await it.make();
  assert.ok(left.includes(".Codex") && left.includes(".ENV"), left.join());
  rmSync(it.to, { recursive: true });
  renameSync(join(it.root, "AGENTS.md"), join(it.root, "Agents.md"));
  await refuses(it, /Agents\.md is AGENTS\.md with other capitals/);
});

test("paths and ids are found however they are written, and a neighbour's path isn't taken for the original's", () => {
  const paths = pathsOf(["/Users/me/brain"], ["/Users/me"]);
  for (const text of ["cd ~/brain", "~me/brain", "\"$HOME\"/brain", "$HOME/brain/areas", "FILE:///users/ME/Brain", "/Users/me//brain.", "%2FUsers%2Fme%2Fbrain"]) assert.ok(pathAnyhow(text, paths), text);
  for (const text of ["~/brain-tools", "/Users/me/brain.git", "/Users/me/brains", "~/code/brain"]) assert.equal(pathAnyhow(text, paths), null, text);
  assert.ok(pathAnyhow("cd \"$HOME\"/\"My Brain\" && ls ~/My\\ Brain", pathsOf(["/Users/me/My Brain"], ["/Users/me"])));
  assert.equal(idAnyhow(`sha256:${"ab".repeat(32)}`, new Set([bare(STRANGE)])), null);
});

test("the command line refuses a shell that talks to a made-up Notion, and says how it is used", () => {
  const start = (args, env) => { try { execFileSync(process.execPath, ["--no-warnings", "--experimental-strip-types", SCRIPT, ...args], { env: { ...process.env, ...env }, encoding: "utf8", stdio: "pipe" }); return null; } catch (error) { return error; } };
  assert.equal(start(["make"], { UB_TEST_NOTION_API: "http://127.0.0.1:1/v1" }).status, 3);
  const wrong = start(["run", "--copy", "x"], { UB_TEST_NOTION_API: "" });
  assert.equal(wrong.status, 2);
  assert.match(wrong.stderr, /^Usage:/);
});
