import assert from "node:assert/strict";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { area, areaRow, meeting, note, project, projectRow, snapshot, world } from "./assistant-world.ts";
import { brain } from "./pull-fixture.ts";
import { bodies, configure, proposalFiles, readText, runWeek, tree, withDatabases } from "./weekly-world.ts";

type Json = Record<string, any>;

const NOW = "2026-11-09T08:00:00Z";
const READ = "2026-11-10T07:30:00Z";
const WEEK = "2026-W46";
const CLOSING = "area-2m7c4h8n";
const OPEN = "area-5k8w3r6t";
const SYNC = "mtg-5t2k9w4h";
const LENA = "per-3h8w2n6c";
const PAGE = "6c5d4e3f-2a1b-4c0d-9e8f-7a6b5c4d3e2f";
const INBOX = "a1000000-0000-4000-8000-00000000000c";
const LABEL = "A9";

const command = (root: string, args: string[], now = READ) => brain([...args, "--brain", root, "--now", now, "--json"]);
async function given(root: string, value: unknown): Promise<string> {
  const path = join(dirname(root), "input.json");
  await writeFile(path, JSON.stringify(value));
  return path;
}

async function made(context: TestContext): Promise<string> {
  const root = await world(context, [
    area(CLOSING, "Workshop", { notion: "a0000000-0000-4000-8000-000000000001" }), area(OPEN, "Home", { notion: "a0000000-0000-4000-8000-000000000002" }),
    project("prj-9x4t1b7e", "Atlas", OPEN, { notion: "b0000000-0000-4000-8000-000000000001" }),
    note({ id: LENA, type: "person", title: "Lena Hart", aliases: ["Lena", "Lena"] }),
    meeting(SYNC, "Atlas sync", "2026-11-05"),
  ]);
  await bodies(root, {});
  await configure(root, (config) => { withDatabases(config); config.notion.databases.inbox = INBOX; config.settings = { ...config.settings, publish: "auto", cleanup: { auto: "off" } }; });
  return root;
}

const document = (place: string | undefined, type = "reference"): Json => ({
  type, title: "Glazing checklist", body: "Check the kiln first.\n",
  frontmatter: { summary: "How to glaze.", ...(type === "reference" ? { origin: "learned", sources: [SYNC] } : {}), ...(place === undefined ? {} : { area: place }) },
});
const themeOf = (place: string | undefined): Json => ({ kind: "new_item", title: "Theme: glazing", why: "It comes up in 3 meetings.", source: SYNC, passages: [SYNC], fingerprint: "theme:glazing-checklist", evidence: [SYNC], note: document(place) });
const propose = async (root: string, proposal: Json) => command(root, ["proposal", "new", "--input", await given(root, { proposals: [proposal] })], NOW);
const proposed = async (root: string, proposal: Json): Promise<string> => {
  const run = await propose(root, proposal);
  assert.equal(run.code, 0, run.stdout);
  return run.json.data.created[0].id;
};
async function pathOf(root: string, id: string): Promise<string> {
  for (const name of await proposalFiles(root)) if ((await readText(root, `_proposals/${name}`)).includes(`id: ${id}\n`)) return `_proposals/${name}`;
  throw new Error(`no proposal ${id}`);
}
const proposalsOf = async (root: string): Promise<Json[]> => Promise.all((await proposalFiles(root)).map(async (name) => parseFrontmatter(await readText(root, `_proposals/${name}`)).attributes as Json));
const statusOf = async (root: string, id: string): Promise<unknown> => parseFrontmatter(await readText(root, await pathOf(root, id))).attributes.status;
async function notes(root: string): Promise<Array<[string, string]>> {
  const paths = (await readdir(root, { recursive: true })).filter((path) => path.endsWith(".md") && !path.startsWith("_") && !path.startsWith("log"));
  return Promise.all(paths.map(async (path) => [path, await readText(root, path)] as [string, string]));
}
async function archive(root: string): Promise<void> {
  const path = join(root, (await notes(root)).find(([, text]) => text.includes(`id: ${CLOSING}\n`))![0]);
  const text = await readFile(path, "utf8");
  await writeFile(path, text.replace(/^lifecycle: .*$/m, "lifecycle: archived"));
  assert.notEqual(await readFile(path, "utf8"), text);
}
const written = async (root: string): Promise<Json[]> => (await notes(root)).filter(([, text]) => text.startsWith("---\n")).map(([, text]) => parseFrontmatter(text).attributes as Json).filter(({ title }) => title === "Glazing checklist");
const decide = async (root: string, id: string, more: Json) => command(root, ["apply", "--input", await given(root, { decisions: [{ proposal: id, decided_at: READ, decided_by: "chat", ...more }] })]);

test("a proposed new note is refused in an archived Area, with what to ask, and nothing is written (#951 item 21)", async (context) => {
  const root = await made(context);
  await archive(root);
  const before = await tree(root);
  for (const [proposal, says] of [
    [themeOf(CLOSING), /is archived.*leave area out, and ask the user for another one/],
    [{ kind: "new_item", title: "New project", why: "w", source: SYNC, passages: [SYNC], note: document(CLOSING, "project") }, /is archived.*ask the user for another Area/],
  ] as const) {
    const run = await propose(root, proposal);
    assert.equal(run.json.error?.code, "INPUT_INVALID", run.stdout);
    assert.equal(run.json.error.details[0].pointer, "/proposals/0/note/frontmatter/area");
    assert.match(run.json.error.details[0].message, says);
  }
  assert.deepEqual(await tree(root), before);
  await proposed(root, themeOf(undefined));
  await proposed(root, { ...themeOf(OPEN), fingerprint: "theme:kiln-notes" });
});

test("an Area archived after the proposal: the yes keeps it waiting and says why, and another Area answers it", async (context) => {
  for (const type of ["reference", "project"]) {
    const root = await made(context);
    const id = await proposed(root, { kind: "new_item", title: "New note", why: "w", source: SYNC, passages: [SYNC], note: document(CLOSING, type) });
    await archive(root);
    const yes = await decide(root, id, { action: "approve" });
    const [outcome] = yes.json.data.decisions;
    assert.deepEqual([outcome.result, outcome.reason, outcome.changed], ["failed", "AREA_ARCHIVED", []]);
    assert.match(outcome.message, /is archived.*another/);
    assert.deepEqual([await statusOf(root, id), await written(root)], ["pending", []]);
    const other = await decide(root, id, { action: "fix", note: "Home", fixes: [{ field: "area", value: OPEN }] });
    assert.equal(other.code, 0, other.stdout);
    assert.deepEqual([await statusOf(root, id), (await written(root)).map(({ area: place, lifecycle }) => [place, lifecycle])], ["applied", [[OPEN, "reviewed"]]]);
  }
});

test("a no to it is a no, as for any other proposal", async (context) => {
  const root = await made(context);
  const id = await proposed(root, themeOf(CLOSING));
  await archive(root);
  assert.equal((await decide(root, id, { action: "reject" })).json.data.decisions[0].result, "closed");
  assert.deepEqual(await written(root), []);
});

test("a tick on a Document whose Area was archived since is neither lost nor a failure: it waits, is asked in a session, and the row ends", async (context) => {
  const root = await made(context);
  const week = await runWeek(root, snapshot({ as_of: NOW, areas: [areaRow(1, CLOSING, "Workshop"), areaRow(2, OPEN, "Home")], projects: [projectRow(1, "prj-9x4t1b7e", "Atlas")] }), NOW, { publish: true });
  assert.equal(week.record!.code, 0, week.record!.stdout);
  const id = await proposed(root, themeOf(CLOSING));
  const path = await pathOf(root, id);
  await writeFile(join(root, path), (await readText(root, path)).replace(/^status: pending$/m, `status: pending\nweekly: ${WEEK}`));
  const state = JSON.parse(await readText(root, "_weekly/state.json"));
  state.weeks[WEEK].row[LABEL] = { proposal: id, base: [] };
  await writeFile(join(root, "_weekly/state.json"), `${JSON.stringify(state, null, 2)}\n`);
  const report = week.record!.json.data.id;
  const [item] = (await command(root, ["sync", "render", "--ids", report], NOW)).json.data.items;
  assert.equal((await command(root, ["sync", "record", "--input", await given(root, { records: [{ id: report, notion: PAGE, synced_at: NOW, published: item.published }] })], NOW)).code, 0);
  const labels = Object.keys(state.weeks[WEEK].row);
  const others = labels.filter((label) => label !== LABEL);
  assert.ok(others.length > 0);
  const readRow = async (...extra: string[]) => command(root, ["cleanup", "ticks", "--input", await given(root, { week: WEEK, page: PAGE, read_at: READ, items: labels.map((label) => ({ label, ticked: label === LABEL, note: "" })) }), ...extra]);
  const ticks = async (...extra: string[]) => {
    const run = await readRow(...extra);
    assert.equal(run.code, 0, run.stdout);
    return { done: run.json.data.done, by: Object.fromEntries(run.json.data.results.map((entry: Json) => [entry.label, entry])) as Record<string, Json> };
  };
  const unarchived = await tree(root);
  const early = (await readRow("--attended", "--area", `${LABEL}=${OPEN}`)).json.error;
  assert.equal(early?.code, "INPUT_INVALID", "a tick is a yes to the Area it shows, so --area moves no Document whose Area is in use");
  assert.match(early.details[0].message, /whose Area is archived/);
  assert.deepEqual(await tree(root), unarchived);
  await archive(root);
  for (const [extra, result] of [[[], "waiting"], [[], "waiting"], [["--attended"], "ask"]] as const) {
    const run = await ticks(...extra);
    assert.deepEqual(run.by[LABEL], { label: LABEL, proposal: id, result, reason: "AREA_ARCHIVED" });
    assert.deepEqual([run.done, ...others.map((label) => run.by[label]!.result)], [false, ...others.map(() => "open")]);
    assert.deepEqual([await statusOf(root, id), await written(root)], ["pending", []]);
  }
  const before = await tree(root);
  for (const [extra, code] of [
    [["--area", `${LABEL}=${OPEN}`], "USAGE"], [["--attended", "--area", `${others[0]}=${OPEN}`], "INPUT_INVALID"],
    [["--attended", "--area", `${LABEL}=${LENA}`], "INPUT_INVALID"], [["--attended", "--area", LABEL], "INPUT_INVALID"],
  ] as const) assert.equal((await readRow(...extra)).json.error?.code, code, extra.join(" "));
  assert.deepEqual(await tree(root), before);
  assert.equal((await ticks("--attended", "--area", `${LABEL}=${CLOSING}`)).by[LABEL]!.reason, "AREA_ARCHIVED");
  const last = await ticks("--attended", "--area", `${LABEL}=${OPEN}`);
  assert.deepEqual([last.done, last.by[LABEL]!.result, ...others.map((label) => last.by[label]!.result)], [true, "applied", ...others.map(() => "declined")]);
  const [glazing, ...more] = await written(root);
  assert.deepEqual([glazing!.area, glazing!.lifecycle, more], [OPEN, "draft", []], "only the Area was answered, so the text still waits for its review");
  const reviews = (await proposalsOf(root)).filter(({ kind }) => kind === "review_notes");
  assert.deepEqual(reviews.map(({ status, notes: about, fingerprint }) => [status, about, fingerprint]), [["pending", [glazing!.id], "theme:glazing-checklist"]]);
  const { status, decision } = (await proposalsOf(root)).find((entry) => entry.id === id)!;
  assert.deepEqual([status, decision.action, decision.decided_by, decision.decided_at], ["applied", "fix", "tick", READ]);
  assert.deepEqual((await command(root, ["lint"])).json.data.issues.filter((issue: Json) => issue.severity === "error" && !issue.path.includes(SYNC)), []);
  assert.equal((await ticks("--attended", "--area", `${LABEL}=${OPEN}`)).by[LABEL]!.result, "already");
});

test("a split's draft is held to the same rule: refused when proposed, and closed as stale when its Area was archived since", async (context) => {
  const root = await made(context);
  const split = (place: string): Json => ({
    kind: "split_note", title: "Split Lena Hart", target: LENA, hub_body: "Potter.", why: "Two subjects.", source: "agent:brain-reflect/20261109T080000Z", passages: [SYNC],
    split_into: [{ id: "ref-6w2m8k4q", ...document(place) }],
  });
  const id = await proposed(root, split(CLOSING));
  await archive(root);
  const before = await written(root);
  const [outcome] = (await decide(root, id, { action: "approve" })).json.data.decisions;
  assert.deepEqual([outcome.result, outcome.reason, await written(root)], ["closed", "STALE_PROPOSAL", before]);
  assert.match(outcome.message, /is archived/);
  const refused = await propose(root, split(CLOSING));
  assert.equal(refused.json.error?.code, "INPUT_INVALID", refused.stdout);
  assert.equal(refused.json.error.details[0].pointer, "/proposals/0/split_into/0/frontmatter/area");
  await proposed(root, split(OPEN));
});
