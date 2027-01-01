import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { WORKFLOW_COMMANDS } from "../src/commands/workflow.ts";
import { asBefore026 } from "./earlier-work.ts";
import { committedFixture } from "./fixture-templates.ts";
import { brain, recordVersion } from "./helpers.ts";
import { STATUS_MAP } from "./task-desk.ts";

const exec = promisify(execFile);
const product = join(import.meta.dirname, "..");
const NOW = "2026-12-28T09:00:00Z";
const [AREA, PROJECT, FACTORY] = ["area-2m7c4h8n", "prj-9x4t1b7e", "fac-3n6q8v2b"];
const ROW = "6f1e2d3c-4b5a-4987-8a6b-5c4d3e2f1aff";
const PAGE = "6f1e2d3c-4b5a-4987-8a6b-5c4d3e2f1a01";
const SHA = `sha256:${"ab".repeat(32)}`;

async function setup(context: TestContext, edit: (config: any) => void = () => {}) {
  const dir = await committedFixture(context, { message: "work not moved", edit: (config, copy) => {
    config.modules = { tasks: true, documents: true, factories: true };
    config.notion.databases.factories = "a1000000-0000-4000-8000-0000000000fa";
    config.notion.tasks.properties.factory = "Factory";
    config.factories = [{ id: FACTORY, name: "Workshop kit", path: join(dirname(copy), "workshop-kit"), area: AREA, projects: [] }];
    edit(config);
  } });
  const folder = join(dirname(dir), "workshop-kit");
  await mkdir(folder);
  const call = (args: string[]) => brain([...args, "--brain", dir, "--now", NOW, "--json"]);
  const ok = async (args: string[]) => { const result = await call(args); assert.equal(result.code, 0, `${args.join(" ")}: ${result.stdout}`); return result.json.data; };
  let count = 0;
  const file = async (value: unknown) => { const path = join(dirname(dir), `input-${count += 1}.json`); await writeFile(path, JSON.stringify(value)); return path; };
  const git = async (...args: string[]) => (await exec("git", ["-C", dir, ...args])).stdout.trim();
  const config = async (change: (config: any) => void) => {
    const path = join(dir, "brain.json");
    const value = JSON.parse(await readFile(path, "utf8"));
    change(value);
    await writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
    await git("commit", "-qam", "A setting");
  };
  const input = async (destination: object) => file({ folder_path: folder, opted_in: { statement: "Connect it" }, destination, settings: { work_type: "software", logging: "full", custom: [] }, status_map: STATUS_MAP });
  return { dir, folder, call, ok, file, git, config, input };
}

async function held(context: TestContext, destination: { project: string } | { area: string } = { project: PROJECT }) {
  const c = await setup(context);
  const wf = (await c.ok(["workflow", "new", "--input", await c.input({ factory: FACTORY })])).id as string;
  const show = () => c.ok(["workflow", "show", wf]);
  const item = async (id: string) => (await show()).items.find((one: any) => one.id === id);
  const put = async (kind: "item" | "artifact", value: Record<string, unknown>, rev?: number) => c.call(["workflow", kind, "put", wf, "--input", await c.file(value), ...(rev === undefined ? [] : ["--rev", String(rev)])]);
  for (const title of ["Price the kits", "Write the guide"]) assert.equal((await put("item", { title, scope: "As agreed", acceptance: [{ text: "It is there", met_at: null, evidence: null }], approve: true })).code, 0);
  const { items } = await show();
  const id = (title: string): string => items.find((one: any) => one.title === title).id;
  const [mine, other] = [id("Price the kits"), id("Write the guide")];
  const reconcile = async (tasks: object[] = []) => c.call(["workflow", "reconcile", wf, "--input", await c.file({ read_at: NOW, destination: { page: ROW, workflow: "Connected" }, tasks })]);
  assert.equal((await reconcile()).code, 0);
  const op = (await show()).ops.find((one: any) => one.target === mine).id;
  await c.ok(["workflow", "op", "state", wf, op, "--state", "in_flight"]);
  await c.ok(["workflow", "op", "state", wf, op, "--state", "done", "--page", PAGE]);
  await c.ok(["workflow", "item", "claim", wf, mine, "--by", "Claude Code 1"]);
  assert.equal((await put("artifact", { item: mine, category: "plan", title: "Plan", format: "text", location: { path: "plan.md" } })).code, 0);
  await asBefore026(c.dir, wf, { destination });
  const head = () => c.git("rev-parse", "HEAD");
  const set = async (value: object) => c.call(["workflow", "set", wf, "--rev", String((await show()).workflow.rev), "--input", await c.file(value)]);
  return { ...c, wf, show, item, put, mine, other, reconcile, head, set };
}

const code = (result: { json: any }) => result.json?.error?.code;

const WRITES_NOTHING_THERE = ["workflow new", "workflow find", "workflow show", "workflow render", "workflow summary", "workflow publish-history"];
const adopted = (kind: "markdown" | "notion") => ({
  sources: [{ kind, ref: "PLAN.md" }], unsupported: [], conventions: [], selected: null, treatments: {}, status_read: {},
  items: [{ origin: { kind, ref: "PLAN.md", key: kind === "notion" ? "6f1e2d3c-4b5a-4987-8a6b-5c4d3e2f1a77" : "line:5e1a0c9b2d47" }, title: "Print the labels", body: "", raw_status: "To Do", meaning: "todo", depends_on: [], url: null, brain_id: null }],
});

test("work not moved refuses every other write, says why and the words that move it, and changes no file", async (context) => {
  const c = await held(context);
  const before = await c.head();
  const { workflow, artifacts, ops } = await c.show();
  const { rev, acceptance } = await c.item(c.mine);
  const attempts: Record<string, () => Promise<{ code: number; json: any; stdout: string }>> = {
    "item put: a new item": () => c.put("item", { title: "New", scope: "", acceptance: [], approve: true }),
    "item put: a title": () => c.put("item", { id: c.mine, title: "Another" }, rev),
    "item put: a scope beside its progress": () => c.put("item", { id: c.mine, scope: "More", progress_add: ["Done"] }, rev),
    "item put: a changed criterion": () => c.put("item", { id: c.mine, acceptance: [{ ...acceptance[0], text: "Something else" }] }, rev),
    "item put: a status that starts work": () => c.put("item", { id: c.mine, status: "in_progress" }, rev),
    "item claim: a claim": () => c.call(["workflow", "item", "claim", c.wf, c.other, "--by", "Codex 1"]),
    "artifact put: a document of no item": () => c.put("artifact", { item: null, category: "final", title: "New", format: "text", location: { path: "new.md" } }),
    "artifact put: what is published": () => c.put("artifact", { id: artifacts[0].id, override: "exclude" }, artifacts[0].rev),
    "set: a setting": () => c.set({ settings: { logging: "tasks_only" } }),
    "set: a pause": () => c.set({ state: "paused" }),
    "adopt preview: a plan's line": async () => c.call(["workflow", "adopt", "preview", c.wf, "--input", await c.file(adopted("markdown"))]),
    "adopt preview: a task in Notion": async () => c.call(["workflow", "adopt", "preview", c.wf, "--input", await c.file(adopted("notion"))]),
    "adopt apply: a plan's line": async () => c.call(["workflow", "adopt", "apply", c.wf, "--rev", "0", "--input", await c.file(adopted("markdown"))]),
    "adopt apply: a task in Notion": async () => c.call(["workflow", "adopt", "apply", c.wf, "--rev", "0", "--input", await c.file(adopted("notion"))]),
    "set: a move that ends it": () => c.set({ destination: { factory: FACTORY }, state: "ended" }),
    "set: a move with another Project": () => c.set({ destination: { factory: FACTORY }, relations: {} }),
    "op state: an operation": () => c.call(["workflow", "op", "state", c.wf, ops[0].id, "--state", "in_flight"]),
    "resolve: an answer": async () => c.call(["workflow", "resolve", c.wf, "--rev", String(workflow.rev), "--input", await c.file({ answers: [] })]),
    "reconcile: a reconcile": () => c.reconcile(),
  };
  const covered = new Set(Object.keys(attempts).map((what) => `workflow ${what.split(":")[0]}`));
  assert.deepEqual(WORKFLOW_COMMANDS.map(({ name }) => name).filter((name) => !covered.has(name) && !WRITES_NOTHING_THERE.includes(name)), [], "each workflow command says here what it does on work not moved");
  for (const [what, attempt] of Object.entries(attempts)) {
    const result = await attempt();
    assert.deepEqual([result.code, code(result)], [4, "WORK_NOT_MOVED"], `${what}: ${result.stdout}`);
    assert.match(result.json.error.message, /say "move workshop-kit's work to its Factory"/, what);
  }
  assert.equal(await c.head(), before);
  assert.equal(await c.git("status", "--porcelain"), "");
});

test("the refusal and the words that move the work are in the brain's language", async (context) => {
  const c = await held(context);
  await c.config((config) => { config.settings = { ...config.settings, language: "es" }; });
  const refused = await c.reconcile();
  assert.match(refused.json.error.message, /di «mueve el trabajo de workshop-kit a su fábrica»/);
});

test("what an AI finished on work not moved is brought back: progress, criteria, links, the user's yes, a document and its approval", async (context) => {
  const c = await held(context);
  const { rev, acceptance } = await c.item(c.mine);
  const back = await c.put("item", { id: c.mine, progress_add: ["All five priced."], acceptance: [{ ...acceptance[0], met_at: NOW, evidence: "prices.md" }], links: { branch: "prices" }, status: "review" }, rev);
  assert.equal(back.code, 0, back.stdout);
  const made = await c.put("artifact", { item: c.mine, category: "final", title: "Prices", format: "text", location: { path: "prices.md" } });
  assert.equal(made.code, 0, made.stdout);
  const prices = (await c.show()).artifacts.find((one: any) => one.title === "Prices");
  assert.equal((await c.put("artifact", { id: prices.id, approve: true, sha256: SHA }, prices.rev)).code, 0);
  assert.equal((await c.put("item", { id: c.mine, status: "done", accepted: { statement: "Those prices" } }, (await c.item(c.mine)).rev)).code, 0);
  await c.ok(["workflow", "item", "claim", c.wf, c.mine, "--by", "Claude Code 1", "--release"]);
  const after = await c.item(c.mine);
  assert.deepEqual([after.status, after.accepted.statement, after.progress.at(-1).text, after.acceptance[0].evidence, after.links.branch], ["done", "Those prices", "All five priced.", "prices.md", "prices"]);
  assert.notEqual(after.approved_at, null);

  const { workflow } = await c.show();
  assert.equal((await c.set({ destination: { factory: FACTORY } })).code, 0, `from rev ${workflow.rev}`);
  const sent = await c.reconcile([{ page: PAGE, title: "Price the kits", status: "To Do", brain_id: c.mine, edited: "2026-12-28T08:00:00Z", archived: false, in_trash: false, factory: true }]);
  assert.equal(sent.code, 0, sent.stdout);
  const kinds = (await c.show()).ops.map((op: any) => [op.kind, op.target === c.mine, op.payload.status ?? null]);
  assert.ok(kinds.some(([kind, mine, status]: any[]) => kind === "update_task" && mine && status === "Done"), `after the move, what was finished is sent: ${JSON.stringify(kinds)}`);
});

test("work not moved is read, ended and found again by its pointer", async (context) => {
  const c = await held(context, { area: AREA });
  const before = await c.head();
  for (const args of [["show", c.wf], ["find", "--destination", AREA], ["render", c.wf, "--item", c.mine], ["summary", c.wf], ["publish-history", c.wf]]) await c.ok(["workflow", ...args]);
  assert.equal(await c.head(), before, "reading writes nothing");
  await rm(join(c.folder, ".brain-workflow.json"));
  await c.ok(["workflow", "set", c.wf, "--pointer", c.folder]);
  assert.deepEqual(JSON.parse(await readFile(join(c.folder, ".brain-workflow.json"), "utf8")), { workflow: c.wf });
  assert.equal((await c.set({ state: "ended" })).code, 0);
  assert.equal((await c.show()).workflow.state, "ended");
});

test("a move keeps every record: items, progress, approvals, the claim, documents, operations and what was adopted; paused work stays paused", async (context) => {
  for (const state of ["connected", "paused"]) {
    const c = await held(context);
    await asBefore026(c.dir, c.wf, { destination: { project: PROJECT }, state });
    const folder = join(c.dir, "_workflows", c.wf);
    await writeFile(join(folder, "adoption.json"), `${JSON.stringify({ rev: 1, sources: [{ kind: "markdown", ref: "PLAN.md" }], map: [], runs: [], conventions: [] }, null, 2)}\n`);
    await c.git("add", "-A");
    await c.git("commit", "-qm", "Adopted before");
    const records = async () => Object.fromEntries(await Promise.all((await readdir(folder, { recursive: true })).filter((name) => name.endsWith(".json") && name !== "workflow.json").sort().map(async (name) => [name, await readFile(join(folder, name), "utf8")] as const)));
    const before = await records();
    assert.ok(Object.keys(before).length >= 5, "two items, a document, an operation and the adoption");
    assert.equal((await c.set({ destination: { factory: FACTORY } })).code, 0);
    assert.deepEqual(await records(), before);
    const { workflow } = await c.show();
    assert.deepEqual([workflow.destination, workflow.state], [{ factory: FACTORY }, state]);
  }
});

test("a move takes what the old page says now, and the map's review once the space has To review", async (context) => {
  const c = await held(context);
  const old = { ...STATUS_MAP, review: "Doing" };
  await asBefore026(c.dir, c.wf, { destination: { project: PROJECT }, status_map: old });
  const destination = { factory: FACTORY };
  const refused = await c.set({ destination, status_map: { ...old, review: "To review", todo: "Someday" } });
  assert.deepEqual([code(refused), refused.json.error.details[0].pointer], ["INPUT_INVALID", "/status_map"]);
  assert.equal((await c.set({ destination, state: "paused", settings: { logging: "tasks_only" }, status_map: { ...old, review: "To review" } })).code, 0);
  const { workflow } = await c.show();
  assert.deepEqual([workflow.destination, workflow.state, workflow.settings.logging, workflow.settings.work_type, workflow.status_map], [destination, "paused", "tasks_only", "software", { ...old, review: "To review" }]);
  const again = await held(context);
  await asBefore026(again.dir, again.wf, { destination: { project: PROJECT }, status_map: old });
  assert.equal((await again.set({ destination })).code, 0);
  assert.equal((await again.show()).workflow.status_map.review, "Doing", "a space with no To review keeps the map");
});

test("no folder is connected to a Project or an Area, with Factories on, off or never asked about, and the refusal writes nothing", async (context) => {
  for (const factories of [true, false, undefined]) {
    const c = await setup(context, (config) => { if (factories === undefined) delete config.modules.factories; else config.modules.factories = factories; });
    const before = await c.git("rev-parse", "HEAD");
    for (const destination of [{ project: PROJECT }, { area: AREA }]) {
      const refused = await c.call(["workflow", "new", "--input", await c.input(destination)]);
      assert.deepEqual([code(refused), refused.json.error.details[0].pointer], ["INPUT_INVALID", "/destination"]);
    }
    assert.deepEqual([await c.git("rev-parse", "HEAD"), await c.git("status", "--porcelain"), await readdir(c.folder)], [before, "", []]);
  }
});

test("brain upgrade names each piece of work that isn't moved, what it is tied to and its words, in the brain's language, and ends nothing", async (context) => {
  const c = await held(context);
  await recordVersion(c.dir);
  await c.git("add", "skills.lock.json");
  await c.git("commit", "-qm", "The version");
  const dry = await c.ok(["upgrade", "--dry-run"]);
  assert.deepEqual(dry.work_to_move, [{ workflow: c.wf, folder: "workshop-kit", state: "connected", destination: { id: PROJECT, title: "Acme website" }, say: "move workshop-kit's work to its Factory" }]);
  assert.ok(dry.next.some((line: string) => line.includes("workshop-kit (Acme website): say \"move workshop-kit's work to its Factory\"")), "an agent that gives `next` says it too");
  const human = async () => (await brain(["upgrade", "--dry-run", "--brain", c.dir, "--now", NOW])).stdout;
  assert.match(await human(), /1 piece of work is still tied to a project or an area\..*\n {2}workshop-kit \(Acme website\): say "move workshop-kit's work to its Factory"/);
  await c.config((config) => { config.settings = { ...config.settings, language: "es" }; });
  assert.match(await human(), /1 trabajo sigue unido a un proyecto o a un área\..*\n {2}workshop-kit \(Acme website\): di «mueve el trabajo de workshop-kit a su fábrica»/);
  assert.equal((await c.set({ destination: { factory: FACTORY } })).code, 0);
  assert.deepEqual((await c.ok(["upgrade", "--dry-run"])).work_to_move, []);
  assert.doesNotMatch(await human(), /workshop-kit/);
});

test("the skills ask the spec's one question, and offer no Project or Area in its place", async () => {
  const read = (path: string) => readFile(join(product, path), "utf8");
  const fence = (text: string, first: string) => { const from = text.indexOf(first); assert.ok(from > 0, first); return text.slice(from, text.indexOf("```", from)).split("\n").map((line) => line.trim()).join("\n").trim(); };
  const factory = await read("brain/brain-tasks/references/factory.md");
  assert.equal(fence(factory, "Connect workshop-kit?"), fence(await read("spec/connected-workflows.md"), "Connect workshop-kit?"));
  const repos = await read("brain/brain-repos/SKILL.md");
  assert.equal(fence(repos, "1. Link acme-api:"), fence(await read("spec/linked-repos.md"), "1. Link acme-api:"));
  const connect = [await read("brain/brain-tasks/references/folder-work.md"), await read("brain/brain-tasks/references/setup.md"), factory, repos, await read("brain/brain-repos/references/linking.md")].join("\n");
  assert.doesNotMatch(connect, /modules off factories|existing Project \*\*or\*\* Area|"destination": \{ "(project|area)"/);
  assert.match(factory, /\*\*A no writes nothing:\*\*/);
  assert.match(factory, /\*\*Say why, once in this session and not again,\*\*/);
});
