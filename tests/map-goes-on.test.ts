import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { WRITES_PATH } from "../src/lib/notion-write.ts";
import { readsWhole } from "../src/lib/row-body.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { at, firstListWorld } from "./first-list-world.ts";
import { testPackageRoot } from "./helpers.ts";

const { madeUpNotion, rich, served } = await import("./made-up-notion.mjs" as string);
type Json = Record<string, any>;
type Path = "token" | "hosted";
type Kind = "a page with no relation" | "a project" | "a source" | "a relation" | "the map's page";
type Moment = "before the write" | "after the write, not recorded";
class Cut extends Error {}

const RELATIONS = ["Domain", "Area", "Goal", "Client", "People", "Org", "Project", "Documents", "Asked in"];
const COLUMNS: Json = {
  Name: { title: {} }, ...Object.fromEntries(["Summary", "Role", "Why", "Key Facts", "Brain ID"].map((name) => [name, { rich_text: {} }])),
  ...Object.fromEntries(RELATIONS.map((name) => [name, { relation: {} }])),
  Lifecycle: { select: { options: ["Draft", "Reviewed", "Disputed", "Archived"].map((name) => ({ name })) } }, Kind: { select: { options: ["Note", "File"].map((name) => ({ name })) } }, "Brain Status": { select: { options: ["New", "Ready", "Done"].map((name) => ({ name })) } }, Origin: { select: { options: ["Report", "Kept"].map((name) => ({ name })) } },
  Archived: { checkbox: {} }, Deadline: { date: {} }, Date: { date: {} }, "Last Synced": { date: {} },
};
const kindOf = (database: string | undefined): Kind => database === undefined ? "a relation" : ({ projects: "a project", inbox: "a source", documents: "the map's page" } as Record<string, Kind>)[database] ?? "a page with no relation";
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

const LABELS: Record<string, string> = { Areas: "areas", Goals: "goals", Projects: "projects", People: "people", Orgs: "orgs", Inbox: "inbox", Documents: "documents" };
const namedIn = (text: string | undefined): string[] => Object.entries(LABELS).filter(([label]) => new RegExp(`\\b${label}\\b`).test(text ?? "")).map(([, database]) => database);

async function placesTheSkillNames(): Promise<{ byName: string[]; byBrainId: string[] }> {
  const step = (await readFile(new URL("../brain/brain-setup/references/notion.md", import.meta.url), "utf8")).split("\n").find((line) => line.startsWith("2. **What is there already.**"))!;
  const byName = namedIn(/Read the names in [^.]*\./.exec(step)?.[0]);
  return { byName, byBrainId: [...byName, ...namedIn(/Look by Brain ID too[^.]*\./.exec(step)?.[0])] };
}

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
  const { id: page, path: pagePath } = (await w.ok(["views"])).page as { id: string; path: string };
  const map = [org, clients, money, site, tax, ana, ben, source, page];
  w.commit("map");

  const server = await served(notion, context);
  const state = { writes: 0, cutAt: 0, moment: "before the write" as Moment, stopped: false, kinds: [] as Kind[] };
  const counted = <T,>(kind: Kind, write: () => T): T => {
    if (state.stopped) throw new Cut();
    state.writes += 1;
    state.kinds.push(kind);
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
      try { return counted("a relation", patch); } catch { return { hang: true }; }
    }
    if (call.method === "POST" && call.path === "/pages") {
      try { return counted(kindOf(DATABASES.find((name) => sources[name]!.id === call.body.parent.data_source_id)), () => notion.answer(call.method, call.path, call.body)); } catch { return { hang: true }; }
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
  const readBack = async (item: Json, id: string): Promise<Json> => {
    if (item.id !== page) return {};
    const read = await readsWhole({ request: async (method: string, url: string) => notion.answer(method, url) } as never, id, { body: item.body, weekly: false, report: true });
    return { "@notion_body": read?.notionBody ?? null };
  };

  const byAgent = async (item: Json): Promise<void> => {
    if (item.action === "create") {
      const made = counted(kindOf(item.database), () => {
        const properties = Object.fromEntries(Object.entries(item.properties as Json).map(([name, property]) => [name, notionForm(property as Json)]));
        return notion.answer("POST", "/pages", { parent: { data_source_id: sources[item.database]!.id }, properties, markdown: item.body }).body;
      });
      return void await record(item.id, made.id, { ...item.published, ...await readBack(item, made.id) });
    }
    const own = notion.get(item.page_id);
    if (own.in_trash) return void named.push(`${item.id} in the trash`);
    const published = { ...item.published };
    const sending: Json = {};
    for (const [name, property] of Object.entries(item.properties as Json) as Array<[string, Json]>) {
      const now = property.type === "relation" ? related(own, name).map(compact).sort() : [];
      if (property.expect !== undefined && JSON.stringify(now) === JSON.stringify(property.value.map(compact).sort())) continue;
      if ((property.expect !== undefined && JSON.stringify(now) !== JSON.stringify(property.expect.map(compact).sort())) || (property.mode === "if_empty" && now.length > 0)) { delete published[name]; named.push(`${item.id} ${name}`); }
      else sending[name] = notionForm(property);
    }
    if (Object.keys(sending).some((name) => name !== "Last Synced")) counted("a relation", () => change(item.page_id, sending));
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

  const places = await placesTheSkillNames();
  const brainId = (own: Json): string => own.properties["Brain ID"].rich_text.map((part: Json) => part.plain_text).join("");
  const link = async (): Promise<void> => {
    for (const item of await notesWithNoPage()) {
      const rows: Json[] = notion.childrenOf(sources[item.database]!.id);
      const made = places.byBrainId.includes(item.database) ? rows.find((each) => brainId(each) === item.id) : undefined;
      const own = made ?? (places.byName.includes(item.database) ? rows.find((each) => title(each) === item.properties.Name.value) : undefined);
      if (own === undefined) continue;
      if (made === undefined) { await record(item.id, own.id); continue; }
      const relations = Object.fromEntries(Object.entries(item.properties as Json).filter(([, property]) => (property as Json).type === "relation").map(([name, property]) => [name, related(own, name).filter((id) => (property as Json).value.map(compact).includes(compact(id)))]));
      await record(item.id, own.id, { ...item.published, ...relations, ...await readBack(item, own.id) });
    }
  };
  const go = async (cutAt = 0, moment: Moment = "before the write"): Promise<boolean> => {
    await anHourLater();
    Object.assign(state, { writes: 0, cutAt, moment, stopped: false, kinds: [] });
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
  const baselineIn = async (file: string): Promise<unknown> => parseFrontmatter(await readFile(join(w.dir, file), "utf8")).attributes.notion_published;
  const pageBody = (): Promise<unknown> => baselineIn(pagePath);
  const published = async (id: string): Promise<Json> => {
    for (const [, text] of Object.entries(await w.files())) { const { attributes } = parseFrontmatter(text.startsWith("---") ? text : "---\n---\n"); if (attributes.id === id) return attributes.notion_published as Json; }
    return assert.fail(id);
  };
  return { w, notion, sources, state, pageBody, published, go, shown, named, first, render, record, map, ids: { org, clients, money, site, tax, ana, ben, source, page }, row: (database: string, name: string) => notion.childrenOf(sources[database]!.id).find((own: Json) => title(own) === name) as Json };
}

for (const path of ["hosted", "token"] as const) {
  test(`${path}: the map stopped at ${path === "hosted" ? "each page and each relation" : "one write of each kind"}, and gone on with, is the map of one go`, async (context) => {
    const once = await mapWorld(context, path);
    assert.equal(await once.go(), true);
    const writes = once.state.writes;
    const whole = once.shown();
    assert.equal(Object.values(whole).flat().length, once.map.length);
    assert.match(whole.projects.join(), /\["People",\["Ana Ruiz","Ben Cole"\]\]/);
    assert.ok(writes > once.map.length, `${writes} writes hold every page and the relations`);
    const { kinds } = once.state;
    assert.equal(new Set(kinds).size, 5, kinds.join());
    const cuts = kinds.map((_kind, at) => at + 1).filter((cut) => path === "hosted" || kinds.indexOf(kinds[cut - 1]!) === cut - 1);
    for (const moment of ["before the write", "after the write, not recorded"] as const) {
      for (const cut of cuts) {
        const w = await mapWorld(context, path);
        assert.equal(await w.go(cut, moment), false, `cut ${cut}`);
        assert.equal(await w.go(cut % 3 === 0 ? 1 : 0, moment), cut % 3 !== 0, `the second go after cut ${cut}`);
        if (cut % 3 === 0) assert.equal(await w.go(), true);
        assert.deepEqual(w.shown(), whole, `${moment}, write ${cut} of ${writes}`);
        assert.match(String((await w.pageBody() as Json)["@notion_body"]), /^sha256:/, `${moment}, write ${cut} of ${writes}`);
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

async function stoppedAfter(context: TestContext, path: Path, kind: Kind) {
  const once = await mapWorld(context, path);
  assert.equal(await once.go(), true);
  const w = await mapWorld(context, path);
  assert.equal(await w.go(once.state.kinds.indexOf(kind) + 1, "after the write, not recorded"), false);
  return w;
}

for (const path of ["hosted", "token"] as const) {
  test(`${path}: a line typed on What your brain knows between the two runs never becomes the brain's own text`, async (context) => {
    const w = await stoppedAfter(context, path, "the map's page");
    const own = w.notion.childrenOf(w.sources.documents!.id)[0];
    assert.deepEqual(await w.pageBody(), undefined, "the page was made and not recorded");
    w.notion.block(own.id, { type: "paragraph", rich_text: rich("I also coach on Fridays") });
    const text = (): string => w.notion.answer("GET", `/pages/${own.id}/markdown`).body.markdown;
    assert.match(text(), /I also coach on Fridays/);
    assert.equal(await w.go(), true);
    const published = await w.pageBody() as Json;
    assert.equal(typeof published["@content"], "string");
    assert.equal(Object.hasOwn(published, "@notion_body"), false);
    assert.match(text(), /I also coach on Fridays/);
    const candidate = (await w.w.ok(["sync", "wording"], at(3))).candidates.find((entry: Json) => entry.id === w.ids.page);
    assert.deepEqual([candidate.page_id, candidate.notion_body], [own.id, null]);
  });

  test(`${path}: what the person changed on a page between the two runs never becomes what the brain sent`, async (context) => {
    const w = await stoppedAfter(context, path, "a project");
    const made = w.notion.childrenOf(w.sources.projects!.id)[0];
    const id = title(made) === "New website" ? w.ids.site : w.ids.tax;
    const theirs = w.notion.row(w.sources.areas!.id, { Name: { title: rich("Garden") } });
    made.properties.Area.relation = [{ id: theirs.id }];
    made.properties.Summary.rich_text = rich("My own words");
    assert.equal(await w.go(), true);
    assert.deepEqual(related(made, "Area"), [theirs.id]);
    assert.equal(made.properties.Summary.rich_text[0].plain_text, "My own words");
    assert.ok(w.named.includes(`${id} Area`), w.named.join());
    const published = await w.published(id);
    assert.deepEqual([published.Area, published.Summary], [[], `About ${title(made)}.`]);
  });
}

test("the skill records a page found again as the brain sent it, never as it reads now", async () => {
  const step = (await readFile(new URL("../brain/brain-setup/references/notion.md", import.meta.url), "utf8")).split("\n").find((line) => line.startsWith("2. **What is there already.**"))!;
  assert.match(step, /each relation as the row has it now, without any page that the item doesn't have there/);
  assert.match(step, /its `@notion_body` is `null` unless its text is exactly the item's `body`/);
});

test("a row that was only joined gets nothing, and once the map was shown a publication needs its pull again", async (context) => {
  const w = await mapWorld(context, "hosted");
  const { site, clients } = w.ids;
  const theirs = w.notion.row(w.sources.projects!.id, { Name: { title: rich("New website") } });
  const capture = w.notion.row(w.sources.inbox!.id, { Name: { title: rich("Setup: my work (owner ruling)") } });
  assert.equal(await w.go(), true);
  assert.deepEqual([related(theirs, "Area"), related(theirs, "People")], [[], []]);
  assert.equal(w.notion.childrenOf(w.sources.inbox!.id).length, 2, "a row of the Inbox that only shares the name isn't the source's");
  assert.deepEqual([related(capture, "People"), capture.properties["Brain ID"].rich_text], [[], []]);
  const again = await w.first();
  assert.deepEqual(again.items, []);
  assert.deepEqual(again.skipped.filter((entry: Json) => [site, clients].includes(entry.id)), [clients, site].map((id) => ({ id, reason: "ALREADY_IN_NOTION" })));
  const refused = () => w.w.run(["sync", "render", "--first", "--ids", w.map.join()], at(3));
  await w.w.ok(["log", "setup", "-", "step=map-shown", "result=failed", "reason=notion"]);
  assert.equal((await refused()).code, 0);
  await w.w.ok(["log", "setup", "-", "step=map-shown", "result=done"]);
  assert.deepEqual((await refused()).json.error.details, { reason: "NOT_FIRST" });
});
