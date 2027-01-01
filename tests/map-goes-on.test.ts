import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { WRITES_PATH } from "../src/lib/notion-write.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { at, firstListWorld } from "./first-list-world.ts";
import { testPackageRoot } from "./helpers.ts";

const { madeUpNotion, rich, served } = await import("./made-up-notion.mjs" as string);
type Json = Record<string, any>;
type Path = "token" | "hosted";
type Moment = "before the write" | "after the write, not recorded";
class Cut extends Error {}

const RELATIONS = ["Domain", "Area", "Goal", "Client", "People", "Org", "Project", "Documents", "Asked in"];
const COLUMNS: Json = {
  Name: { title: {} }, ...Object.fromEntries(["Summary", "Role", "Why", "Key Facts", "Brain ID"].map((name) => [name, { rich_text: {} }])),
  ...Object.fromEntries(RELATIONS.map((name) => [name, { relation: {} }])),
  Lifecycle: { select: { options: ["Draft", "Reviewed", "Disputed", "Archived"].map((name) => ({ name })) } }, Kind: { select: { options: ["Note", "File"].map((name) => ({ name })) } }, "Brain Status": { select: { options: ["New", "Ready", "Done"].map((name) => ({ name })) } }, Origin: { select: { options: ["Report", "Kept"].map((name) => ({ name })) } },
  Archived: { checkbox: {} }, Deadline: { date: {} }, Date: { date: {} }, "Last Synced": { date: {} },
};
const DATABASES = ["areas", "goals", "key_results", "projects", "people", "orgs", "inbox", "documents"];
const noWait = { sleep: async () => {}, clock: () => 0, interval: 0, timeout: 5_000, backoff: [1], patience: 10_000 };
const compact = (id: string): string => id.replaceAll("-", "");
const title = (page: Json): string => page.properties.Name.title.map((part: Json) => part.plain_text).join("");
const related = (page: Json, name: string): string[] => page.properties[name].relation.map((entry: Json) => entry.id);
const notionForm = (property: Json): Json => {
  const { type, value } = property;
  if (type === "title" || type === "rich_text") return { [type]: rich(value ?? "") };
  if (type === "relation") return { relation: value.map((id: string) => ({ id })) };
  return { [type]: type === "select" ? value === null ? null : { name: value } : value };
};

async function mapWorld(context: TestContext, path: Path) {
  const w = await firstListWorld(context);
  const notion: Json = madeUpNotion({ pageSize: 50 });
  const top = notion.titled({ workspace: true }, "Brain Data");
  const sources: Record<string, Json> = {};
  const ids: Record<string, string> = {};
  for (const name of DATABASES) {
    const own = notion.database(top.id, name, COLUMNS);
    ids[name] = own.id;
    sources[name] = notion.sourcesOf(own)[0];
  }
  await w.configure((config) => { Object.assign(config.notion.databases, ids); });
  const org = "org-2b4d6f8h", clients = "area-2m7c4h8n", money = "area-3n8d5j9p", source = "src-4p9e6k2q", ana = "per-5q2f7m3r", ben = "per-6r3g8n4s", site = "prj-7s4h9p5t", tax = "prj-8t5j2q6v";
  const note = (type: string, id: string, name: string, frontmatter: Json = {}, body = "") => ({ type, id, title: name, frontmatter: { ...(type === "source" ? {} : { summary: `About ${name}.`, sources: [source] }), ...frontmatter }, body });
  await w.ok(["note", "new", "--input", await w.file({ notes: [
    { ...note("source", source, "Setup: my work (owner ruling)", { source_key: "agent:claude/2027-01-08-setup-seeding", kind: "note" }, "I run Clients and Money."), file_date: "2027-01-08" },
    note("org", org, "Globex"), note("area", clients, "Clients"), note("area", money, "Money"),
    note("project", site, "New website", { area: clients, client: org, people: [ana, ben], status: "active" }), note("project", tax, "Tax return", { area: money, status: "active" }),
    note("person", ana, "Ana Ruiz", { org }), note("person", ben, "Ben Cole", { org }),
  ] })]);
  await w.ok(["log", "setup", "-", "step=map", "result=done", "from=told", "areas=2", "projects=2", "domains=0"]);
  const page = (await w.ok(["views"])).page?.id as string | undefined;
  assert.ok(page !== undefined);
  const map = [org, clients, money, site, tax, ana, ben, source, page];
  w.commit("map");

  const server = await served(notion, context);
  const state = { writes: 0, cutAt: 0, moment: "before the write" as Moment, stopped: false };
  const counted = <T,>(write: () => T): T => {
    if (state.stopped) throw new Cut();
    state.writes += 1;
    if (state.writes !== state.cutAt) return write();
    state.stopped = true;
    if (state.moment === "after the write, not recorded") write();
    throw new Cut();
  };
  server.change = (call: Json) => {
    if (state.stopped) return { hang: true };
    if (call.method === "POST" && call.path.endsWith("/query") && call.body?.filter?.property === "Brain ID") {
      const wanted = call.body.filter.rich_text.equals;
      const results = notion.childrenOf(call.path.split("/")[2]).filter((own: Json) => own.properties["Brain ID"].rich_text.map((part: Json) => part.plain_text).join("") === wanted);
      return { status: 200, body: { object: "list", results, has_more: false, next_cursor: null } };
    }
    if (call.method === "PATCH" && call.path.startsWith("/pages/") && call.body.properties !== undefined) {
      const patch = () => ({ status: 200, body: change(call.path.split("/")[2], call.body.properties) });
      try { return counted(patch); } catch { return { hang: true }; }
    }
    if (call.method === "POST" && call.path === "/pages") {
      try { return counted(() => notion.answer(call.method, call.path, call.body)); } catch { return { hang: true }; }
    }
    return undefined;
  };
  const change = (id: string, properties: Json): Json => {
    const own = notion.get(id);
    for (const [name, given] of Object.entries(properties) as Array<[string, Json]>) own.properties[name] = { ...own.properties[name], ...given };
    own.last_edited_time = "2027-01-08T10:30:00.000Z";
    return own;
  };
  setInstalledProductRootForTests(await testPackageRoot());
  const publish = async (render: Json): Promise<Json> => {
    let out = "";
    await runCli(["sync", "publish", "--render", await w.file(render), "--brain", w.dir, "--now", at(state.stopped ? 1 : 2), "--json"], { io: { stdout: { write: (text: string) => { out += text; return true; } }, stderr: { write: () => true } } as never, env: { PATH: process.env.PATH, UB_TEST_NOTION_API: server.base }, homeDirectory: w.parent, notionPace: noWait } as never);
    if (state.stopped) throw new Cut();
    return JSON.parse(out).data ?? assert.fail(out);
  };
  const record = async (id: string, page: string, published?: Json) => w.ok(["sync", "record", "--input", await w.file({ records: [{ id, notion: page, synced_at: at(2), ...(published === undefined ? {} : { published }) }] })], at(2));
  const named: string[] = [];

  const byAgent = async (item: Json): Promise<void> => {
    if (item.action === "create") {
      const made = counted(() => notion.row(sources[item.database]!.id, Object.fromEntries(Object.entries(item.properties as Json).map(([name, property]) => [name, notionForm(property as Json)]))));
      return void await record(item.id, made.id, item.published);
    }
    const own = notion.get(item.page_id);
    if (own.in_trash) return void named.push(`${item.id} in the trash`);
    const published = { ...item.published };
    const sending: Json = {};
    for (const [name, property] of Object.entries(item.properties as Json) as Array<[string, Json]>) {
      const now = property.type === "relation" ? related(own, name).map(compact).sort() : [];
      if (property.type === "relation" && JSON.stringify(now) === JSON.stringify(property.value.map(compact).sort())) continue;
      if ((property.expect !== undefined && JSON.stringify(now) !== JSON.stringify(property.expect.map(compact).sort())) || (property.mode === "if_empty" && now.length > 0)) { delete published[name]; named.push(`${item.id} ${name}`); }
      else sending[name] = notionForm(property);
    }
    if (Object.keys(sending).some((name) => name !== "Last Synced")) counted(() => change(item.page_id, sending));
    await record(item.id, item.page_id, published);
  };
  const write = async (render: Json): Promise<void> => {
    let waiting: Json[] = render.items;
    if (path === "token" && render.items.length > 0) {
      const { items } = await publish(render);
      for (const entry of items) {
        if (entry.result === "failed") named.push(`${entry.id} ${entry.reason}`);
        for (const kept of entry.kept ?? []) named.push(`${entry.id} ${kept.property}`);
      }
      waiting = render.items.filter((item: Json) => items.some((entry: Json) => entry.id === item.id && entry.waiting === "page"));
    }
    for (const item of waiting) if (Object.keys(item.properties).length > 0) await byAgent(item);
  };
  const render = async (...args: string[]): Promise<Json> => w.ok(["sync", "render", ...args], at(2));
  const first = () => render("--first", "--ids", map.join());
  const notesWithNoPage = async (): Promise<Json[]> => (await first()).items.filter((item: Json) => item.action === "create");

  const link = async (): Promise<void> => {
    for (const item of await notesWithNoPage()) {
      const own = notion.childrenOf(sources[item.database]!.id).find((each: Json) => title(each) === item.properties.Name.value);
      if (own === undefined) continue;
      const mine = own.properties["Brain ID"].rich_text.map((part: Json) => part.plain_text).join("") === item.id;
      if (!mine) { await record(item.id, own.id); continue; }
      const relations = Object.fromEntries(Object.entries(item.properties as Json).filter(([, property]) => (property as Json).type === "relation").map(([name]) => [name, related(own, name)]));
      await record(item.id, own.id, { ...item.published, ...relations });
    }
  };
  const go = async (cutAt = 0, moment: Moment = "before the write"): Promise<boolean> => {
    await anHourLater();
    Object.assign(state, { writes: 0, cutAt, moment, stopped: false });
    try {
      await link();
      let given = await first();
      await write(given);
      for (let round = 0; round < 6; round += 1) {
        given = await render("--pending", await w.file(given));
        if (given.items.every((item: Json) => Object.keys(item.properties).length === 0)) break;
        await write(given);
      }
    } catch (error) {
      if (!(error instanceof Cut)) throw error;
      return false;
    }
    return true;
  };
  const anHourLater = async (): Promise<void> => {
    const file = join(w.dir, WRITES_PATH);
    const lines = await readFile(file, "utf8").catch(() => "");
    if (lines !== "") await writeFile(file, lines.replace(/"at":"([^"]+)"/g, (_all, time: string) => `"at":"${new Date(Date.parse(time) - 3_600_000).toISOString()}"`));
  };
  const shown = (): Json => Object.fromEntries(DATABASES.map((name) => [name, notion.childrenOf(sources[name]!.id).map((own: Json) => {
    const plain = Object.entries(own.properties as Json).filter(([key]) => key !== "Last Synced" && (key !== "Brain ID" || name !== "documents")).map(([key, field]): [string, unknown] => {
      const value = (field as Json)[(field as Json).type];
      return [key, RELATIONS.includes(key) ? value.map((entry: Json) => title(notion.get(entry.id))).sort() : Array.isArray(value) ? value.map((part: Json) => part.plain_text).join("") : value?.name ?? value];
    });
    return JSON.stringify(plain);
  }).sort()]));
  return { w, notion, sources, state, go, shown, named, first, render, record, map, ids: { org, clients, money, site, tax, ana, ben, source, page }, row: (database: string, name: string) => notion.childrenOf(sources[database]!.id).find((own: Json) => title(own) === name) as Json };
}

for (const path of ["hosted", "token"] as const) {
  test(`${path}: the map stopped at each page and each relation, and gone on with, is the map of one go`, async (context) => {
    const once = await mapWorld(context, path);
    assert.equal(await once.go(), true);
    const writes = once.state.writes;
    const whole = once.shown();
    assert.equal(Object.values(whole).flat().length, once.map.length);
    assert.match(whole.projects.join(), /\["People",\["Ana Ruiz","Ben Cole"\]\]/);
    assert.ok(writes > once.map.length, `${writes} writes hold every page and the relations`);
    for (const moment of ["before the write", "after the write, not recorded"] as const) {
      for (let cut = 1; cut <= writes; cut += 1) {
        const w = await mapWorld(context, path);
        assert.equal(await w.go(cut, moment), false, `cut ${cut}`);
        assert.equal(await w.go(cut % 3 === 0 ? 1 : 0, moment), cut % 3 !== 0, `the second go after cut ${cut}`);
        if (cut % 3 === 0) assert.equal(await w.go(), true);
        assert.deepEqual(w.shown(), whole, `${moment}, write ${cut} of ${writes}`);
        assert.deepEqual(w.named, [], `${moment}, write ${cut} of ${writes}`);
      }
    }
  });
}

for (const path of ["hosted", "token"] as const) {
  test(`${path}: going on makes nothing twice, sends no text again and leaves what the person did in Notion`, async (context) => {
    const w = await mapWorld(context, path);
    const { site, tax } = w.ids;
    assert.equal(await w.go(8), false);
    const updates = (await w.first()).items.filter((item: Json) => item.action === "update");
    assert.ok(updates.length > 0);
    for (const item of updates) {
      assert.deepEqual([item.body, item.sections, Object.values(item.properties as Json).every((property) => property.type === "relation" ? Array.isArray(property.expect) && property.mode === undefined : property.type === "date")], [null, null, true]);
      assert.ok(item.pending_relations.every((entry: Json) => entry.expect === true));
      assert.deepEqual(Object.keys(item.published), Object.keys(item.properties).filter((name) => name !== "Last Synced"));
    }
    const trashed = w.row("projects", "Tax return");
    trashed.in_trash = true;
    const mine = w.row("projects", "New website");
    mine.properties.Area.relation = [{ id: w.row("areas", "Money").id }];
    mine.properties.Summary.rich_text = rich("My own words");
    assert.equal(await w.go(), true);
    assert.equal(w.row("projects", "Tax return"), undefined, "a page put in the trash isn't made again");
    assert.deepEqual(related(mine, "Area"), [w.row("areas", "Money").id], "the relation the person set stays");
    assert.equal(mine.properties.Summary.rich_text[0].plain_text, "My own words");
    assert.ok(w.named.includes(`${site} Area`), w.named.join());
    assert.ok(w.named.some((line) => line.startsWith(tax)), w.named.join());
    assert.deepEqual(related(mine, "People").length, 2);
  });
}

test("a row that was only joined gets nothing, and once the map was shown a publication needs its pull again", async (context) => {
  const w = await mapWorld(context, "hosted");
  const { site, clients } = w.ids;
  const theirs = w.notion.row(w.sources.projects!.id, { Name: { title: rich("New website") } });
  assert.equal(await w.go(), true);
  assert.deepEqual([related(theirs, "Area"), related(theirs, "People")], [[], []]);
  const again = await w.first();
  assert.deepEqual(again.items, []);
  assert.deepEqual(again.skipped.filter((entry: Json) => [site, clients].includes(entry.id)), [clients, site].map((id) => ({ id, reason: "ALREADY_IN_NOTION" })));
  const refused = () => w.w.run(["sync", "render", "--first", "--ids", w.map.join()], at(3));
  await w.w.ok(["log", "setup", "-", "step=map-shown", "result=failed", "reason=notion"]);
  assert.equal((await refused()).code, 0);
  await w.w.ok(["log", "setup", "-", "step=map-shown", "result=done"]);
  assert.deepEqual((await refused()).json.error.details, { reason: "NOT_FIRST" });
});
