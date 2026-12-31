import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { parseFrontmatter, serializeNewFile } from "../src/lib/frontmatter.ts";
import { gitBodyOf, textHash } from "../src/lib/wording.ts";
import { fixtureCopy } from "./helpers.ts";
import { brain, ignoreRuns, pull } from "./pull-fixture.ts";

const NOW = "2026-12-10T10:05:00Z";
const CLICK = "2026-12-10T10:00:00Z";
const LATER = "2026-12-10T10:02:00Z";
const PAGE = "e2000000-0000-4000-8000-000000000001";
const REPORT_PAGE = "e2000000-0000-4000-8000-000000000003";
const DOCUMENT = "ref-4k8m2p6q";
const REPORT = "vw-5c9e3g7j";
const PATH = "knowledge/references/kiln-booking-plan.md";
const SEED = "The kiln is booked for March.\n";
const MINE = "The kiln is booked for April.\n\n- Ask the depot.\n";
const REPORT_BODY = "## Where it stands\n\n- The kiln is booked for March.\n\n## Timeline\n\n- None\n\n## Decisions in force\n\n- None\n\n## Open questions and risks\n\n- None\n\n## People involved\n\n- None\n\n## Gaps\n\n- None\n";

const published = (text: string) => ({ "@content": textHash(text), "@notion_body": textHash(text), "@git_body": textHash(text) });

async function put(dir: string, path: string, attributes: Record<string, unknown>, body: string): Promise<void> {
  await mkdir(join(dir, path, ".."), { recursive: true });
  await writeFile(join(dir, path), serializeNewFile(attributes as never, body));
}

async function space(context: TestContext, extra: Record<string, unknown> = {}, modules: Record<string, boolean> = {}): Promise<string> {
  const dir = await fixtureCopy(context);
  await ignoreRuns(dir);
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  config.modules = { domains: false, orgs: true, tasks: true, planning: true, documents: true, reports: true, ...modules };
  await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  await put(dir, PATH, { id: DOCUMENT, type: "reference", title: "Kiln booking plan", summary: "The kiln.", lifecycle: "draft", area: "area-2m7c4h8n", created: "2026-11-20", updated: "2026-11-30", origin: "promoted", promoted_from: "dec-7k2m9q4x", notion: PAGE, notion_published: published(SEED), last_synced: "2026-11-30T07:15:00Z", ...extra }, SEED);
  return dir;
}

const withReport = (dir: string) => put(dir, "reports/2026-11-30-where-the-kiln-stands.md", { id: REPORT, type: "view", title: "Where the kiln stands", view_kind: "report", area: "area-2m7c4h8n", question: "Where the kiln stands", generated_from: ["dec-7k2m9q4x"], generated_at: "2026-11-30T08:00:00Z", created: "2026-11-30", updated: "2026-11-30", notion: REPORT_PAGE, notion_published: published(REPORT_BODY), last_synced: "2026-11-30T08:00:30Z" }, REPORT_BODY);

const wording = (overrides: Record<string, unknown> = {}) => ({ accepted: true, accepted_at: CLICK, page_edited_at: CLICK, body_markdown: MINE, unconvertible: false, pending_revision: false, pending_refresh: false, ...overrides });
const draft = (overrides: Record<string, unknown> = {}) => wording({ accepted: false, accepted_at: null, ...overrides });
const row = (w?: unknown, page_id = PAGE, properties: Record<string, unknown> = {}) => ({ database: "documents", page_id, last_edited: CLICK, properties, ...(w === undefined ? {} : { wording: w }) });

async function waiting(dir: string, rows: unknown[], left: string[] = []) {
  const snapshot = join(dir, "..", `snapshot-${Math.random().toString(36).slice(2)}.json`);
  const read = await pull(dir, NOW, rows, snapshot);
  assert.equal(read.code, 0, read.stdout);
  const answer = await brain(["sync", "waiting", "--brain", dir, "--input", snapshot, ...left.flatMap((id) => ["--left", id]), "--json"]);
  return { code: answer.code, data: answer.json.data, stdout: answer.stdout, snapshot };
}

const first = (answer: { data: any }) => answer.data.waiting.map(({ note, state, reason, can_take_in }: any) => [note, state, reason, can_take_in]);

const WAITS: Array<[string, Record<string, unknown>, [string, string, boolean], Record<string, unknown>?]> = [
  ["accepted and never imported", wording(), ["accepted", "ACCEPTED", true]],
  ["accepted with no time", wording({ accepted_at: null }), ["accepted", "ACCEPTANCE_UNDATED", true]],
  ["edited after the click", wording({ page_edited_at: LATER }), ["accepted", "EDITED_AFTER_ACCEPTANCE", true]],
  ["accepted with a block that can't be read", wording({ body_markdown: null, unconvertible: true }), ["accepted", "UNCONVERTIBLE_BLOCK", false]],
  ["accepted and emptied", wording({ body_markdown: "" }), ["accepted", "EMPTY_BODY", false]],
  ["accepted with a proposed text", wording({ pending_revision: true }), ["accepted", "REVISION_PENDING", false]],
  ["accepted with no baseline", wording(), ["accepted", "NO_BASELINE", true], { notion_published: {} }],
  ["accepted while Git changed too", wording(), ["accepted", "GIT_CHANGED", true], { notion_published: { ...published(SEED), "@git_body": textHash("Another text.\n") } }],
  ["written up and not accepted", draft(), ["draft", "UNACCEPTED_DRAFT", true]],
  ["a draft with no baseline", draft(), ["draft", "NO_BASELINE", true], { notion_published: {} }],
  ["a draft that can't be read", draft({ body_markdown: null, unconvertible: true }), ["draft", "UNCONVERTIBLE_BLOCK", false]],
  ["a proposed revision", draft({ body_markdown: SEED, pending_revision: true }), ["proposal", "REVISION_PENDING", false]],
];

for (const [name, given, [state, reason, takes], extra] of WAITS) test(`a document stops the migration: ${name}`, async (context) => {
  const answer = await waiting(await space(context, extra), [row(given)]);
  assert.equal(answer.code, 1, answer.stdout);
  assert.equal(answer.data.settled, false);
  assert.deepEqual(first(answer), [[DOCUMENT, state, reason, takes]]);
});

test("nothing waits: a text that is the brain's already, one not changed since it was published, and a box ticked on either", async (context) => {
  const dir = await space(context);
  for (const given of [draft({ body_markdown: SEED }), wording({ body_markdown: SEED }), wording({ body_markdown: SEED, accepted_at: null }), wording({ body_markdown: SEED, page_edited_at: LATER })]) {
    const answer = await waiting(dir, [row(given)]);
    assert.equal(answer.code, 0, answer.stdout);
    assert.deepEqual(answer.data, { settled: true, read: 1, waiting: [], left: [], unread: [] });
  }
});

test("a page nobody read stops the migration, with the row there or not; the user's word settles a deleted one", async (context) => {
  const dir = await space(context);
  for (const rows of [[], [row()]]) {
    const answer = await waiting(dir, rows);
    assert.equal(answer.code, 1);
    assert.deepEqual(answer.data.unread, [{ note: DOCUMENT, page_id: PAGE }]);
  }
  const said = await waiting(dir, [], [DOCUMENT]);
  assert.equal(said.code, 0, said.stdout);
  assert.deepEqual(said.data.left, [DOCUMENT]);
});

test("--left settles a draft and a proposal, and never an accepted text", async (context) => {
  const dir = await space(context);
  for (const given of [draft(), draft({ body_markdown: SEED, pending_revision: true })]) {
    const answer = await waiting(dir, [row(given)], [DOCUMENT]);
    assert.equal(answer.code, 0, answer.stdout);
    assert.deepEqual(answer.data.left, [DOCUMENT]);
  }
  const accepted = await waiting(dir, [row(wording({ page_edited_at: LATER }))], [DOCUMENT]);
  assert.equal(accepted.code, 1);
  assert.deepEqual(accepted.data.left, []);
  assert.equal(accepted.data.waiting.length, 1);
  assert.equal((await waiting(dir, [row(draft())], ["ref-00000000"])).code, 2);
});

test("a report waits beside a document, and one row settled leaves the other waiting", async (context) => {
  const dir = await space(context);
  await withReport(dir);
  const changed = REPORT_BODY.replace("March", "April");
  const both = await waiting(dir, [row(draft()), row(wording({ body_markdown: changed }), REPORT_PAGE, { "Brain ID": REPORT })], [DOCUMENT]);
  assert.equal(both.code, 1);
  assert.deepEqual(first(both), [[REPORT, "accepted", "ACCEPTED", true]]);
  const broken = await waiting(dir, [row(draft({ body_markdown: SEED })), row(wording({ body_markdown: "Only a line.\n" }), REPORT_PAGE, { "Brain ID": REPORT })]);
  assert.deepEqual(first(broken), [[REPORT, "accepted", "INVALID_REPORT_SHAPE", false]]);
});

test("a yes takes the text in, whatever stopped the Accept, and then nothing waits", async (context) => {
  for (const given of [wording({ page_edited_at: LATER }), wording({ accepted_at: null }), draft()]) {
    const dir = await space(context);
    const before = await waiting(dir, [row(given)]);
    const planned = await brain(["sync", "plan", "--brain", dir, "--input", before.snapshot, "--json"]);
    assert.equal(planned.code, 0, planned.stdout);
    const plan = planned.json.data;
    assert.deepEqual(plan.accepted_wording, []);
    const { adopt } = [...plan.wording_waiting, ...plan.wording_held][0];
    const files = { plan: join(dir, "..", `plan-${given.accepted}-${given.accepted_at}.json`), verified: join(dir, "..", `yes-${given.accepted}-${given.accepted_at}.json`) };
    await writeFile(files.plan, JSON.stringify(plan));
    await writeFile(files.verified, JSON.stringify({ verified: [{ note: DOCUMENT, fingerprint: adopt.fingerprint, page_edited_at: adopt.page_edited_at, adopt: true }] }));
    const applied = await brain(["sync", "apply", "--brain", dir, "--now", NOW, "--input", files.plan, "--verified", files.verified, "--json"]);
    assert.equal(applied.code, 0, applied.stdout);
    assert.deepEqual(applied.json.data.accepted_wording.map((item: any) => [item.result, item.adopt]), [["applied", true]]);
    assert.equal(gitBodyOf(parseFrontmatter(await readFile(join(dir, PATH), "utf8")) as never), MINE);
    assert.equal((await waiting(dir, [row(given)])).code, 0);
  }
});

test("with no yes the same plan writes nothing of the text", async (context) => {
  const dir = await space(context);
  const before = await waiting(dir, [row(draft())]);
  const planned = await brain(["sync", "plan", "--brain", dir, "--input", before.snapshot, "--json"]);
  const file = join(dir, "..", "plan-no.json");
  await writeFile(file, JSON.stringify(planned.json.data));
  assert.equal((await brain(["sync", "apply", "--brain", dir, "--now", NOW, "--input", file, "--json"])).code, 0);
  assert.equal(gitBodyOf(parseFrontmatter(await readFile(join(dir, PATH), "utf8")) as never), SEED);
});

test("the answer holds no title and no text, needs its snapshot, and says when Documents is off", async (context) => {
  const dir = await space(context);
  const answer = await waiting(dir, [row(wording())]);
  for (const text of ["Kiln", "kiln", "depot"]) assert.equal(answer.stdout.includes(text), false, text);
  assert.equal((await brain(["sync", "waiting", "--brain", dir, "--json"])).code, 2);
  const off = await space(context, {}, { documents: false, reports: false });
  assert.equal((await waiting(off, [])).stdout.includes("MODULE_OFF"), true);
});
