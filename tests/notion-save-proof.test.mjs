import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { createGuard } from "../eval/guard/guard.mjs";
import { serveGuard } from "../eval/guard/serve.mjs";
import { brainThrough, prove } from "../eval/notion-save/prove.mjs";
import { runCli } from "../src/cli.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";
import { madeUpNotion, served } from "./made-up-notion.mjs";

async function trial(context, ask) {
  const notion = madeUpNotion({ pageSize: 100 });
  const root = notion.titled({ workspace: true }, "The test space");
  const scratch = notion.titled({ page_id: root.id }, "Scratch");
  const kept = notion.titled({ page_id: root.id }, "Not to be touched");
  const space = await served(notion, context);
  const guard = createGuard({ root: root.id, token: "made-up", base: space.base, pause: 0 });
  const server = await serveGuard({ guard });
  context.after(() => server.close());
  setInstalledProductRootForTests(await testPackageRoot());
  const home = await fixtureCopy(context);
  const brain = async (args) => {
    const printed = [];
    const status = await runCli([...args, "--brain", home, "--json"], { io: { stdout: { write: (value) => printed.push(value) }, stderr: { write: () => {} } }, env: { PATH: process.env.PATH, UB_TEST_NOTION_API: server.base }, notionPace: { sleep: async () => {}, clock: () => 0, interval: 0, timeout: 5_000, backoff: [1], patience: 1_000 } });
    return { status, json: JSON.parse(printed.join("")), stderr: "" };
  };
  const said = [];
  const field = () => space.calls.find(({ method, path }) => method === "PATCH" && path.startsWith("/data_sources/")).path.split("/")[2];
  const checks = await prove({ guard, brain, say: (line) => said.push(line), ask: async (text) => { said.push(text); await ask({ notion, field: field() }); } });
  return { notion, scratch, kept, space, checks, said: said.join("\n") };
}

test("the proof passes on a made-up Notion, writes only under Scratch and leaves nothing there", async (context) => {
  const { notion, scratch, kept, space, checks, said } = await trial(context, ({ notion: made, field }) => made.restoreField(field, "Notes"));
  assert.deepEqual(checks.filter(({ ok }) => !ok), [], said);
  assert.equal(checks.length, 8);
  assert.match(said, /Restore "Notes"/);
  assert.deepEqual(notion.childrenOf(scratch.id), []);
  const writes = space.calls.filter(({ method, path }) => method !== "GET" && !/\/query(\?|$)/.test(path));
  assert.ok(writes.length > 0 && writes.every(({ path, body }) => !JSON.stringify([path, body ?? ""]).includes(kept.id)));
});

test("the proof fails when the field wasn't restored", async (context) => {
  const { checks } = await trial(context, () => {});
  assert.deepEqual(checks.filter(({ ok }) => !ok).map(({ name }) => name), ["the field restored by hand matches the file, with its values", "the whole page is the same as the file"]);
});

test("the proof's own brain is a copy with no token in its environment, and the program runs on it", async (context) => {
  const before = process.env.NOTION_TOKEN;
  process.env.NOTION_TOKEN = "made-up";
  const brain = brainThrough("http://127.0.0.1:1/v1");
  context.after(() => { brain.remove(); if (before === undefined) delete process.env.NOTION_TOKEN; else process.env.NOTION_TOKEN = before; });
  const { status, json, stderr } = await brain.run(["notion", "save", "--output", join(tmpdir(), `none-${process.pid}.json`), "--page", "none"]);
  assert.deepEqual([status, json?.error?.code], [2, "USAGE"], stderr);
});
