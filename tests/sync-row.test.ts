import "./git-env.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import type { Edit } from "../src/lib/brief-lines.ts";
import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import type { SecureStore } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { area, areaRow, note, project, projectRow, snapshot, task, world } from "./assistant-world.ts";
import { givePage, testPackageRoot } from "./helpers.ts";
import { Notion, NotionOnTheWeb, CheckedLine, Person, seeded } from "./notion-page.ts";
import { brain } from "./pull-fixture.ts";
import { configure, readText, runWeek, withDatabases } from "./weekly-world.ts";

type Json = Record<string, any>;
type Language = "en" | "es";
type Path = "program" | "agent";
const NOW = "2026-11-09T08:00:00Z";
const LATER = "2026-11-09T10:00:00Z";
const NEXT = "2026-11-16T08:00:00Z";
const AFTER = "2026-11-16T09:00:00Z";
const PAGES = ["6c5d4e3f-2a1b-4c0d-9e8f-7a6b5c4d3e2f", "7c5d4e3f-2a1b-4c0d-9e8f-7a6b5c4d3e2f"] as const;
const REPORTS = ["reports/2026-11-09-weekly-review.md", "reports/2026-11-16-weekly-review.md"] as const;
const NAMED = "knowledge/decisions/dec-2p9f6h1r.md";
const INBOX = "a1000000-0000-4000-8000-00000000000c";
const HEALTH = "area-2m7c4h8n";
const HARBOR = "prj-9x4t1b7e";
const SAY = {
  en: { note: "Your note:", show: "Show the change", out: "The brain took its line out here.", from: (label: string) => `What you wrote on ${label}, from Week of 9 Nov 2026:`, cleanUp: "Clean-up", done: "Done." },
  es: { note: "Tu nota:", show: "Ver el cambio", out: "El cerebro quitó la línea que tenía aquí.", from: (label: string) => `Lo que escribiste en ${label}, de Semana del 9 nov 2026:`, cleanUp: "Limpieza", done: "Hecha." },
} as const;
const SPANISH = { prose: () => ({ in_short: "Nada nuevo en tus notas esta semana.", highlights: ["- Nada nuevo esta semana."], focus_first: ["- No hay trabajo atrasado, sin movimiento ni bloqueado."] }) };
const noStore: SecureStore = { available: true, async prompt() { return { problem: "empty", copyLeft: null }; }, async read() { return null; }, async presence() { return "missing"; }, async remove() { return { removed: false, message: "" }; } };
const twice = (id: string, title: string) => note({ id, type: "person", title, aliases: [title.split(" ")[0], title.split(" ")[0]] });

interface Row { root: string; notion: Notion; web: NotionOnTheWeb | null; language: Language; cli(args: string[], now?: string): Promise<Json>; step(id: string, args?: string[], now?: string, cut?: number): Promise<Json>; settle(id: string, args?: string[], now?: string): Promise<Json>; review(now: string, brainStatus?: string): Promise<string>; publish(id: string, page: string, now: string): Promise<Json>; changed(id: string, now?: string): Promise<Json | undefined> }

async function rows(context: TestContext, path: Path, language: Language): Promise<Row> {
  const root = await world(context, [
    area(HEALTH, "Health", { notion: "a0000000-0000-4000-8000-000000000001" }), project(HARBOR, "Harbor app", HEALTH, { created: "2026-11-03", notion: "b0000000-0000-4000-8000-000000000001" }),
    note({ id: "dec-2p9f6h1r", type: "decision", title: "Launch in March", created: "2026-11-04", date: "2026-11-04" }), twice("per-3h8w2n6c", "Lena Hart"), twice("per-8d4f2j6k", "Ivo Brandt"),
  ]);
  await configure(root, (config) => {
    withDatabases(config);
    config.notion.databases.inbox = INBOX;
    config.settings = { ...config.settings, publish: "auto", cleanup: { auto: "off" }, language };
  });
  const git = (...args: string[]) => { const run = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: root, encoding: "utf8" }); assert.equal(run.status, 0, run.stderr); };
  git("init", "-q");
  const commit = () => { git("add", "-A"); git("commit", "-q", "--allow-empty", "-m", "state"); };
  const notion = new Notion();
  let env: NodeJS.ProcessEnv = { PATH: process.env.PATH };
  let web: NotionOnTheWeb | null = null;
  if (path === "program") {
    web = await NotionOnTheWeb.open(context, notion);
    env = { ...env, UB_TEST_NOTION_API: web.base };
  }
  let files = 0;
  const raw = async (args: string[], now: string): Promise<Json> => {
    setInstalledProductRootForTests(await testPackageRoot());
    const out: string[] = [];
    await runCli([...args, "--brain", root, "--now", now, "--json"], { io: { stdout: { write: (text) => out.push(String(text)) }, stderr: { write: () => true } }, env, homeDirectory: dirname(root), secureStore: noStore, notionPace: { sleep: async () => {}, clock: () => 0, interval: 0, timeout: 5000, backoff: [], patience: 60_000 } });
    return JSON.parse(out.join("")) as Json;
  };
  const cli = async (args: string[], now = LATER): Promise<Json> => { const reply = await raw(args, now); assert.ok(reply.ok, JSON.stringify(reply.error)); return reply.data; };
  const input = async (value: unknown): Promise<string> => { const file = join(dirname(root), `row-${++files}.json`); await writeFile(file, JSON.stringify(value)); return file; };
  const step = async (id: string, args: string[] = [], now = LATER, cut = Infinity): Promise<Json> => {
    if (web !== null) {
      const already = notion.writes.length;
      web.writesLeft = cut;
      const reply = await raw(["sync", "brief", id, ...args], now);
      web.writesLeft = Infinity;
      assert.deepEqual(web.wrong, []);
      const edits = notion.writes.slice(already);
      if (!web.readsAfterACut && reply.error?.code === "NOTION_READ_INCOMPLETE") return { state: "stopped", edits };
      assert.ok(reply.ok, JSON.stringify(reply.error));
      return { ...reply.data, edits };
    }
    const folder = join(dirname(root), `replies-${++files}`);
    await mkdir(folder);
    for (let round = 0; ; round++) {
      const data = await cli(["sync", "brief", id, ...args, ...(round === 0 ? [] : ["--page", folder])], now);
      if (data.state !== "read") return data;
      assert.ok(round < 12, "the reads end");
      for (const { block } of data.read) {
        const file = join(folder, `blocks.${block}.${++files}.json`);
        await writeFile(file, JSON.stringify(notion.inside.has(block) ? { object: "list", results: notion.children(block), has_more: false, next_cursor: null } : { object: "error", status: 404, code: "object_not_found" }));
        await utimes(file, new Date(now), new Date(now));
      }
    }
  };
  const settle = async (id: string, args: string[] = [], now = LATER): Promise<Json> => {
    for (let round = 0; round < 12; round++) {
      const data = await step(id, args, now);
      assert.notEqual(data.state, "stopped", data.reason);
      if (data.state !== "write") { commit(); return data; }
      notion.apply(data.edits);
    }
    return assert.fail("the row never settles");
  };
  const review = async (now: string, status?: string): Promise<string> => {
    const live = { ...snapshot({ as_of: now, areas: [areaRow(1, HEALTH, "Health")], projects: [projectRow(1, HARBOR, "Harbor app", { status: "Active" })], tasks: [task(9, "Sketch the first screen", { projects: ["b0000000-0000-4000-8000-000000000001"] })] }), ...(status === undefined ? {} : { weekly_rows: [{ page: PAGES[0], week: "2026-W46", brain_status: status }] }) };
    const week = await runWeek(root, live, now, { publish: true, mode: "unattended", ...(language === "es" ? SPANISH : {}) });
    assert.equal(week.record?.code, 0, week.record?.stdout ?? "the week was quiet");
    commit();
    return week.record!.json.data.id as string;
  };
  const render = async (args: string[], now: string): Promise<Json[]> => {
    const run = await brain(["sync", "render", ...args, "--brain", root, "--now", now, "--json"], dirname(root));
    assert.equal(run.code, 0, run.stdout);
    return run.json.data.items;
  };
  const changed = async (id: string, now = LATER): Promise<Json | undefined> => (await render(["--changed"], now)).find((item: Json) => item.id === id);
  const publish = async (id: string, page: string, now: string): Promise<Json> => {
    const [item] = await render(["--ids", id], now) as [Json];
    if (item.action === "create") { notion.open(page); notion.write(page, item.body); }
    await cli(["sync", "record", "--input", await input({ records: [{ id, notion: page, synced_at: now, published: item.published }] })], now);
    commit();
    return item;
  };
  return { root, notion, web, language, cli, step, settle, review, publish, changed };
}

const item = (notion: Notion, page: string, label: string): string => notion.inside.get(page)!.find((id) => notion.lineOf(id).startsWith(`${label} · `))!;
const child = (notion: Notion, id: string, starts: string): string => notion.inside.get(id)!.find((each) => notion.lineOf(each).startsWith(starts))!;
const lineAt = (notion: Notion, page: string, text: string): string => notion.inside.get(page)!.find((id) => notion.lineOf(id) === text)!;
const published = async (root: string, report: string): Promise<Json> => parseFrontmatter(await readText(root, report)).attributes.notion_published as Json;
const addPerson = (root: string) => writeFile(join(root, "knowledge/people/per-5j8r3x6m.md"), "---\nid: per-5j8r3x6m\ntype: person\ntitle: Mira Lund\nsummary: Synthetic.\nlifecycle: reviewed\naliases: [Mira, Mira]\ncreated: 2026-01-01\nupdated: 2026-01-01\n---\n");

for (const path of ["program", "agent"] as const) for (const language of ["en", "es"] as const) {
  const say = SAY[language];

  test(`${path}, ${language}: the same week run again keeps every line, note, tick and picture of yours, and brings the brain's new text (#922)`, async (context) => {
    const { root, notion, settle, review, publish, changed } = await rows(context, path, language);
    const [page] = PAGES;
    const id = await review(NOW);
    await publish(id, page, NOW);
    assert.equal(await changed(id), undefined, "a row just made has nothing due");
    const first = item(notion, page, "C1");
    const note = child(notion, first, say.note);
    notion.retype(note, `${say.note} keep both aliases`);
    notion.blocks.get(first)!.to_do.checked = true;
    const yours = [
      note, notion.type(first, "Ask about the venue"), notion.type(child(notion, first, say.show), "is this right?"),
      notion.type(page, "Before Friday", lineAt(notion, page, say.cleanUp)), notion.type(page, "At the very end"), notion.type(page, notion.lineOf(item(notion, page, "C2")), first),
      notion.add(page, { type: "image", image: { type: "external", external: { url: "https://example.com/venue.png" } } }),
    ];
    const said = yours.map((each) => [each, JSON.stringify(notion.blocks.get(each))]);

    await addPerson(root);
    assert.equal(await review(LATER), id);
    const due = await changed(id);
    assert.deepEqual([due?.body, due?.by_line, due?.published["@content"], due?.published["@row_text"], due?.published["@lines"]], [null, true, undefined, undefined, undefined]);
    assert.equal((await settle(id)).state, "written");
    assert.deepEqual(yours.map((each) => [each, JSON.stringify(notion.blocks.get(each))]), said);
    assert.equal(notion.blocks.get(first)!.to_do.checked, true);
    const added = item(notion, page, "C3");
    assert.deepEqual(notion.text(added).slice(0, 1).concat(notion.text(added).slice(-1)), [say.show, say.note]);
    assert.equal(notion.text(added).length, 3, "Show the change has its line inside");
    assert.equal(notion.text(page).filter((text) => text.startsWith("C1 · ")).length, 1);
    assert.equal(notion.text(page).includes(say.out), false);
    assert.equal(await changed(id, "2026-11-09T10:30:00Z"), undefined, "it is due once");
    const before = notion.writes.length;
    assert.equal((await settle(id)).state, "written");
    assert.equal(notion.writes.length, before);
    const { "@lines": lines, "@row_text": text } = await published(root, REPORTS[0]);
    assert.ok(lines.row !== undefined && text !== undefined);
  });

  test(`${path}, ${language}: an item that moves to the next week takes your note and your lines along, once, and they stay on the earlier row too (#922)`, async (context) => {
    const { root, notion, settle, review, publish, changed } = await rows(context, path, language);
    const id = await review(NOW);
    await publish(id, PAGES[0], NOW);
    const first = item(notion, PAGES[0], "C1");
    const second = item(notion, PAGES[0], "C2");
    notion.retype(child(notion, first, say.note), `${say.note} only if Lena agrees`);
    const inside = notion.type(first, "Ask about the venue");
    const below = notion.type(PAGES[0], "Call her on Monday", second);
    notion.type(PAGES[0], "A line about the whole week", lineAt(notion, PAGES[0], say.cleanUp));

    const next = await review(NEXT, "New");
    await publish(next, PAGES[1], NEXT);
    assert.equal((await changed(next, AFTER))?.by_line, true);
    assert.equal((await changed(id, AFTER))?.by_line, true);
    const labels = Object.entries(JSON.parse(await readText(root, "_weekly/state.json")).weeks["2026-W47"].row).map(([label]) => label);
    assert.deepEqual(labels.slice(0, 2), ["C1", "C2"]);
    notion.type(PAGES[1], "New this week");
    assert.equal((await settle(id, [], AFTER)).state, "written", "asked for the earlier row, it writes the new one first");
    const newItem = item(notion, PAGES[1], "C1");
    assert.equal(notion.lineOf(notion.inside.get(newItem)!.at(-1)!), `${say.note} only if Lena agrees`);
    assert.equal(notion.blocks.get(newItem)!.to_do.checked, false);
    assert.deepEqual(notion.text(PAGES[1]).slice(-5), ["New this week", say.from("C1"), "Ask about the venue", say.from("C2"), "Call her on Monday"]);
    assert.deepEqual([notion.lineOf(inside), notion.lineOf(below), notion.lineOf(first)], ["Ask about the venue", "Call her on Monday", say.out]);
    assert.ok(notion.text(PAGES[0]).includes("A line about the whole week"));
    assert.equal(notion.text(PAGES[0]).some((text) => /^C\d · /.test(text)), false);
    const then = "2026-11-16T09:30:00Z";
    assert.deepEqual([await changed(next, then), (await changed(id, then))?.by_line], [undefined, undefined]);

    notion.remove(lineAt(notion, PAGES[1], "Ask about the venue"));
    await addPerson(root);
    await review("2026-11-16T10:00:00Z", "Done");
    await settle(next, [], "2026-11-16T11:00:00Z");
    assert.equal(notion.text(PAGES[1]).includes("Ask about the venue"), false, "a line you take out doesn't come back");
    assert.ok(notion.text(PAGES[1]).includes("Call her on Monday"));
  });

  test(`${path}, ${language}: a move that waited through a step back to 0.25.0 and forward again still brings what you typed (#922)`, async (context) => {
    const { root, notion, settle, review, publish, changed } = await rows(context, path, language);
    const id = await review(NOW);
    await publish(id, PAGES[0], NOW);
    const first = item(notion, PAGES[0], "C1");
    notion.retype(child(notion, first, say.note), `${say.note} only if Lena agrees`);
    notion.type(first, "Ask about the venue");
    const next = await review(NEXT, "New");
    await publish(next, PAGES[1], NEXT);
    for (const report of REPORTS) await writeFile(join(root, report), (await readText(root, report)).replace(/^ {2}"@lines":.*\n(?: {4}.*\n)*/m, '  "@carried": ""\n'));
    assert.equal((await changed(next, AFTER))?.by_line, true);
    assert.equal((await settle(id, [], AFTER)).state, "written");
    const newItem = item(notion, PAGES[1], "C1");
    assert.equal(notion.lineOf(notion.inside.get(newItem)!.at(-1)!), `${say.note} only if Lena agrees`);
    assert.deepEqual(notion.text(PAGES[1]).slice(-2), [say.from("C1"), "Ask about the venue"]);
    assert.equal((await changed(next, "2026-11-16T09:30:00Z")), undefined, "once");
  });

  test(`${path}, ${language}: what you typed on an item that moves goes with it at any depth, in several writes, and a write cut short loses none of it (#922)`, async (context) => {
    const { notion, web, step, settle, review, publish, changed } = await rows(context, path, language);
    const id = await review(NOW);
    await publish(id, PAGES[0], NOW);
    const first = item(notion, PAGES[0], "C1");
    const at: string[] = [first];
    for (let level = 1; level <= 7; level++) at.push(notion.type(at.at(-1)!, `LEVEL${level}`));
    notion.type(notion.type(at[3]!, ""), "inside an empty line");
    const columns = notion.add(at[2]!, { type: "column_list", column_list: {} });
    notion.type(notion.add(columns, { type: "column", column: {} }), "beside it");
    const empty = notion.type(PAGES[0], "", first);
    notion.type(empty, "inside an empty line below");
    notion.type(PAGES[0], "and after it", empty);
    for (let more = 1; more <= 130; more++) notion.type(at[1]!, `more ${more}`);

    const next = await review(NEXT, "New");
    await publish(next, PAGES[1], NEXT);
    const cut = await step(next, [], AFTER, 1);
    assert.equal(cut.state, web === null ? "write" : "stopped");
    if (web === null) notion.apply(cut.edits);
    assert.equal((await changed(next, "2026-11-16T09:01:00Z"))?.by_line, true, "it is due until all of it is there");
    assert.equal((await settle(next, [], "2026-11-16T09:02:00Z")).state, "written");
    const typed = notion.text(PAGES[0]).filter((text) => /^(LEVEL|more|inside an empty|beside|and after)/.test(text));
    assert.equal(typed.length, 141);
    const there = notion.text(PAGES[1]);
    for (const text of typed) assert.equal(there.filter((line) => line === text).length, 1, text);
    for (let level = 2; level <= 7; level++) {
      const block = [...notion.blocks.keys()].filter((each) => notion.lineOf(each) === `LEVEL${level}`).at(-1)!;
      assert.equal(notion.lineOf(notion.parentOf(block)), `LEVEL${level - 1}`);
    }
    assert.equal(there.filter((line) => line === say.from("C1")).length, 1);
    assert.equal(await changed(next, "2026-11-16T09:30:00Z"), undefined);
  });

  for (const where of ["indented under another item", "inside a line of yours", "inside a line of the review", "in a column", "in another part"] as const) {
    test(`${path}, ${language}: an item you moved, ${where}, keeps its place, its tick and its note, and no second one is added (#922)`, async (context) => {
      const { root, notion, settle, review, publish } = await rows(context, path, language);
      const [page] = PAGES;
      const id = await review(NOW);
      await publish(id, page, NOW);
      const [first, second] = [item(notion, page, "C1"), item(notion, page, "C2")];
      notion.retype(child(notion, second, say.note), `${say.note} keep Ivo`);
      notion.blocks.get(second)!.to_do.checked = true;
      const parent = where === "indented under another item" ? first
        : where === "inside a line of yours" ? notion.type(page, "Mine", first)
        : where === "inside a line of the review" ? notion.inside.get(page)![0]!
        : where === "in a column" ? notion.add(notion.add(page, { type: "column_list", column_list: {} }, first), { type: "column", column: {} }) : page;
      notion.move(second, parent, where === "in another part" ? notion.inside.get(page)![0]! : null);

      const held = async (now: string, words: RegExp): Promise<void> => {
        await settle(id, [], now);
        const boxes = [...notion.blocks.keys()].filter((each) => words.test(notion.lineOf(each)) && notion.blocks.get(each)!.type === "to_do");
        assert.deepEqual(boxes, [second], notion.text(page).join("\n"));
        assert.deepEqual([notion.parentOf(second), notion.blocks.get(second)!.to_do.checked, notion.text(second).at(-1)], [parent, true, `${say.note} keep Ivo`]);
        assert.deepEqual([...notion.blocks.values()].filter((block) => block.to_do?.checked === true).map((block) => block.id), [second], "the brain ticks nothing");
      };
      await addPerson(root);
      await review(LATER);
      await held("2026-11-09T10:10:00Z", /^C2 · /);
      const file = join(root, REPORTS[0]);
      await writeFile(file, (await readFile(file, "utf8")).replace(/^(- \[ \] C2 · ).*$/m, "$1other words"));
      await held("2026-11-09T10:20:00Z", /^C2 · other words/);
      assert.equal(notion.text(page).some((text) => text.startsWith("C2 · ") && !text.includes("other words")), false);
      const taken = (await readFile(file, "utf8")).replace(/^- \[ \] C2 · .*\n/m, "");
      await writeFile(file, taken);
      const state = JSON.parse(await readText(root, "_weekly/state.json"));
      delete state.weeks["2026-W46"].row.C2;
      await writeFile(join(root, "_weekly/state.json"), JSON.stringify(state));
      await settle(id, [], "2026-11-09T10:30:00Z");
      assert.deepEqual([notion.lineOf(second), notion.parentOf(second)], [say.out, parent], "an item the review dropped leaves what you wrote in it");
    });
  }

  test(`${path}, ${language}: a note of yours that you put above "Show the change" stays there, and the row still gets its new text`, async (context) => {
    const { root, notion, settle, review, publish } = await rows(context, path, language);
    const [page] = PAGES;
    const id = await review(NOW);
    await publish(id, page, NOW);
    const first = item(notion, page, "C1");
    const note = child(notion, first, say.note);
    notion.retype(note, `${say.note} keep both`);
    notion.place(note, first, 0);
    const before = [...notion.inside.get(first)!];
    const file = join(root, REPORTS[0]);
    await writeFile(file, (await readFile(file, "utf8")).replace(/^(- \[ \] C1 · ).*$/m, "$1other words"));
    assert.equal((await settle(id, [], "2026-11-09T10:30:00Z")).state, "written");
    assert.deepEqual([notion.lineOf(first), notion.inside.get(first)], ["C1 · other words", before]);
  });

  test(`${path}, ${language}: an item you put inside another keeps its block and its tick when the review drops the outer one`, async (context) => {
    const { root, notion, settle, review, publish } = await rows(context, path, language);
    const [page] = PAGES;
    const id = await review(NOW);
    await publish(id, page, NOW);
    const [first, second] = [item(notion, page, "C1"), item(notion, page, "C2")];
    notion.move(first, second);
    notion.blocks.get(first)!.to_do.checked = true;
    const file = join(root, REPORTS[0]);
    await writeFile(file, (await readFile(file, "utf8")).replace(/^- \[ \] C2 · .*\n(?:\t.*\n)*/m, ""));
    const state = JSON.parse(await readText(root, "_weekly/state.json"));
    delete state.weeks["2026-W46"].row.C2;
    await writeFile(join(root, "_weekly/state.json"), JSON.stringify(state));
    await settle(id, [], "2026-11-09T10:30:00Z");
    assert.ok(notion.blocks.has(first), notion.text(page).join("\n"));
    assert.equal(notion.blocks.get(first)!.to_do.checked, true);
    assert.deepEqual([notion.lineOf(second), notion.parentOf(first)], [say.out, second]);
  });

  test(`${path}, ${language}: a label isn't given to another item in the same week, so a tick and a note stay with what they were for (#962)`, async (context) => {
    const { root, notion, settle, review, publish } = await rows(context, path, language);
    const [page] = PAGES;
    const id = await review(NOW);
    await publish(id, page, NOW);
    const second = item(notion, page, "C2");
    notion.retype(child(notion, second, say.note), `${say.note} yes, merge this one`);
    notion.blocks.get(second)!.to_do.checked = true;
    const ivo = join(root, "knowledge/people/per-8d4f2j6k.md");
    await writeFile(ivo, (await readFile(ivo, "utf8")).replace(/^aliases:.*(?:\n[ -].*)*$/m, "aliases: [Ivo]"));
    await review("2026-11-09T09:00:00Z");
    await addPerson(root);
    await review(LATER);
    const { row } = JSON.parse(await readText(root, "_weekly/state.json")).weeks["2026-W46"];
    assert.deepEqual(Object.keys(row), ["C1", "C3"]);
    await settle(id);
    assert.equal(notion.blocks.get(item(notion, page, "C3"))!.to_do.checked, false);
    assert.equal(notion.text(item(notion, page, "C3")).at(-1), say.note);
    assert.equal(notion.text(page).some((text) => text.startsWith("C2 · ")), false);
  });

  test(`${path}, ${language}: a settled action changes the end of its line alone, and it comes with --changed (#901, 77 and 82)`, async (context) => {
    const { root, notion, cli, settle, review, publish, changed } = await rows(context, path, language);
    const id = await review(NOW);
    await publish(id, PAGES[0], NOW);
    const opening = notion.inside.get(PAGES[0])!.find((each) => /C1 · .*C1/.test(notion.lineOf(each)))!;
    const was = notion.lineOf(opening);
    notion.type(PAGES[0], "Ask about the venue", opening);
    notion.remove(item(notion, PAGES[0], "C2"));
    const others = notion.text(PAGES[0]).filter((text) => text !== was);
    const { proposal } = JSON.parse(await readText(root, "_weekly/state.json")).weeks["2026-W46"].row.C1;
    const decision = join(dirname(root), "decision.json");
    await writeFile(decision, JSON.stringify({ decisions: [{ proposal, action: "approve", decided_at: LATER, decided_by: "chat" }] }));
    await cli(["apply", "--input", decision]);
    assert.equal((await changed(id))?.by_line, true);
    await publish(id, PAGES[0], LATER);
    assert.equal((await changed(id, "2026-11-09T10:30:00Z"))?.by_line, true, "publishing its properties leaves the line due");
    assert.equal((await settle(id, [], "2026-11-09T11:00:00Z")).state, "written");
    assert.deepEqual(notion.writes.map((edit) => edit.do), ["update"]);
    assert.ok(notion.lineOf(opening).endsWith(`. ${say.done}`), notion.lineOf(opening));
    assert.ok(was.startsWith(notion.lineOf(opening).slice(0, -say.done.length - 2)));
    assert.deepEqual(notion.text(PAGES[0]).filter((text) => text !== notion.lineOf(opening)), others);
    assert.equal(await changed(id, "2026-11-09T11:30:00Z"), undefined);
  });
}

test("a row that 0.25.0 wrote, with no lines recorded: the brain's are known from Git, what you typed stays", async (context) => {
  const { root, notion, settle, review, publish } = await rows(context, "program", "en");
  const id = await review(NOW);
  await publish(id, PAGES[0], NOW);
  const file = join(root, REPORTS[0]);
  const text = await readFile(file, "utf8");
  await writeFile(file, text.replace(/^ {2}"@lines":\n {4}row: .*\n(?: {6}.*\n)*/m, ""));
  assert.equal((await published(root, REPORTS[0]))["@lines"], undefined);
  const typed = notion.type(item(notion, PAGES[0], "C1"), "Ask about the venue");
  await addPerson(root);
  await review(LATER);
  await settle(id);
  assert.equal(notion.lineOf(typed), "Ask about the venue");
  const all = notion.text(PAGES[0]).filter((line) => !["Show the change", "Your note:"].includes(line));
  assert.equal(new Set(all).size, all.length, "no line of the brain's is there twice");
});

test("the way back returns the row as it was before the last write", async (context) => {
  const { root, notion, settle, review, publish } = await rows(context, "program", "en");
  const id = await review(NOW);
  await publish(id, PAGES[0], NOW);
  notion.type(item(notion, PAGES[0], "C1"), "Ask about the venue");
  const typed = lineAt(notion, PAGES[0], "Clean-up");
  notion.type(PAGES[0], "Before Friday", typed);
  await addPerson(root);
  await review(LATER);
  await settle(id);
  notion.remove(lineAt(notion, PAGES[0], "Before Friday"));
  assert.equal((await settle(id, ["--back"])).state, "put_back");
  assert.ok(notion.text(PAGES[0]).includes("Before Friday") && notion.text(PAGES[0]).includes("Ask about the venue"));
});

test("what sync brief refuses on a weekly review: an answer, a failure, a review with no page, and an earlier row while the new one has no page", async (context) => {
  const { root, cli, review, publish } = await rows(context, "program", "en");
  const refused = async (args: string[], code: string, now = LATER) => assert.rejects(cli(["sync", "brief", ...args], now), (error: Error) => error.message.includes(`"${code}"`));
  const id = await review(NOW);
  await refused([id], "USAGE");
  await publish(id, PAGES[0], NOW);
  await refused([id, "--answer", "yours", "--question", "a"], "USAGE");
  await refused([id, "--failed", "WRITE_REFUSED"], "USAGE");
  await review(NEXT, "New");
  await refused([id], "USAGE", NEXT);
  assert.ok(root);
});

const SEEDS = Number(process.env.SYNC_ROW_SEEDS ?? 8);
const FIRST = Number(process.env.SYNC_ROW_FIRST ?? 1);

async function randomRow(context: TestContext, path: Path, language: Language, seed: number, faults: string[]): Promise<void> {
  const random = seeded(seed * 7919 + (path === "agent" ? 1 : 0) + (language === "es" ? 2 : 0));
  const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;
  const say = SAY[language];
  const { root, notion, web, step, review, publish } = await rows(context, path, language);
  let clock = Date.parse(NOW);
  const now = (): string => new Date(clock += 60_000).toISOString().replace(".000Z", "Z");
  const id = await review(NOW);
  await publish(id, PAGES[0], NOW);

  const inside = (parent: string): string[] => notion.under(parent);
  const pages = (): string[] => [...notion.pages];
  const everywhere = (): string[] => pages().flatMap(inside);
  const mine = new Map<string, string>();
  const ticks = new Map<string, boolean>();
  const placed = new Map<string, string>();
  const recorded = new Set<string>();
  const removed = new Set<string>();
  const tookOut = new Map<string, string>();
  let settledIds = new Set<string>();
  const withdrawn = new Set<string>();
  const story: string[] = [];
  const out = new Set<string>();
  let lost = false; let count = 0; let cuts = 4; let read = new Set<string>();
  const shown = (each: string): string => `${mine.has(each) ? "you  " : "brain"} ${each.slice(-3)} ${notion.lineOf(each)}`;
  const fault = (what: string): never => { faults.push(`${path} ${language} seed ${seed}: ${what}\n  ${story.join("\n  ")}\n  on the pages:\n  ${everywhere().map(shown).join("\n  ")}`); throw new Error("fault"); };
  const labelOf = (each: string): string | undefined => notion.blocks.get(each)!.type === "to_do" ? /^([ACU]\d+) · /.exec(notion.lineOf(each))?.[1] : undefined;
  const pageOf = (each: string): string => { const parent = notion.parentOf(each); return notion.pages.has(parent) ? parent : pageOf(parent); };

  let safe: ReadonlySet<string> = new Set();
  const person = new Person(notion, random, {
    acts: { "type after": 2, "type inside": 1, "type 4 deep": 1, retype: 2, "fill in": 2, tick: 2, copy: 2, delete: 2, drag: 2, "add an image": 2, "put inside": 6, "put in columns": 2 },
    keeps: /^[ACU]\d+ · /, prompt: say.note, neverTypes: [say.note, say.show],
    may: (act, each) => act === "delete" ? !inside(each).some((block) => safe.has(block)) : act === "copy" ? recorded.has(pageOf(each)) || mine.has(each) : act !== "tick" || !mine.has(each),
  });
  const user = (leave: ReadonlySet<string> = new Set()): string | null => {
    safe = leave;
    const page = pick(pages());
    const done = person.edit(page, inside(page).filter((each) => (read.has(each) || mine.has(each)) && !safe.has(each)));
    if (done === null) return null;
    for (const [each, text] of done.gone) if (settledIds.has(each) && !mine.has(each) && /^fact |^Launch|: Launch/.test(text)) tookOut.set(text, page);
    for (const [each, text] of done.gone) { removed.add(each); if (!mine.delete(each)) out.add(text); }
    for (const each of done.made) { mine.set(each, notion.lineOf(each)); if (notion.blocks.get(each)!.to_do?.checked === true) ticks.set(each, true); }
    if (done.act === "retype" || done.act === "fill in") { if (!mine.has(done.block!)) out.add(done.text); mine.set(done.block!, notion.lineOf(done.block!)); }
    if (done.act === "tick") ticks.set(done.block!, true);
    if (done.act === "drag") placed.delete(done.block!);
    if (done.act.startsWith("put")) placed.set(done.block!, notion.parentOf(done.block!));
    story.push(done.said);
    return done.act;
  };

  const edit = async (report: string, change: (body: string) => string): Promise<void> => {
    const file = join(root, report);
    const text = await readFile(file, "utf8");
    const at = text.indexOf("\n---\n") + 5;
    await writeFile(file, text.slice(0, at) + change(text.slice(at)));
  };
  const weeks = async (change: (weeks: Json) => void): Promise<void> => {
    const file = join(root, "_weekly/state.json");
    const all = JSON.parse(await readFile(file, "utf8"));
    change(all.weeks);
    await writeFile(file, `${JSON.stringify(all, null, 2)}\n`);
  };
  let latest: { report: string; week: string } = { report: REPORTS[0], week: "2026-W46" };
  let proposals = 0;
  let pagesGiven = 0;
  const brain = async (): Promise<void> => {
    if (random(tookOut.size > 0 ? 2 : 3) === 0) {
      await givePage(root, NAMED, `d0000000-0000-4000-8000-${String(++pagesGiven).padStart(12, "0")}`);
      story.push(`the note that lines name gets page ${pagesGiven}`);
      return;
    }
    const kind = random(4);
    const typed = [...mine.values()].filter((line) => line !== "" && !line.startsWith(say.note) && !/^[ACU]\d+ · /.test(line));
    const words = random(3) === 0 && typed.length > 0 ? pick(typed) : `fact ${++count}`;
    const { row } = JSON.parse(await readText(root, "_weekly/state.json")).weeks[latest.week];
    const labels = Object.keys(row);
    if (kind === 0) await edit(latest.report, (body) => body.replace(/^(\*\*Highlights?\*\*|\*\*Lo más destacado\*\*|\*\*.+\*\*)$/m, (line) => `${line}\n- [${words}](../${NAMED})`));
    else if (kind === 1 && labels.length > 1) { const gone = pick(labels); withdrawn.add(gone); await edit(latest.report, (body) => body.replace(new RegExp(`^- \\[ \\] ${gone} · .*\\n`, "m"), "")); await weeks((all) => { delete all[latest.week].row[gone]; }); story.push(`the item ${gone} is gone`); return; }
    else if (kind === 2) {
      const label = `C${Math.max(0, ...labels.filter((each) => each.startsWith("C")).map((each) => Number(each.slice(1))), ...everywhere().map((each) => Number(/^C(\d+) · /.exec(notion.lineOf(each))?.[1] ?? 0))) + 1}`;
      await edit(latest.report, (body) => `${body.trimEnd()}\n- [ ] ${label} · ${words}\n`);
      await weeks((all) => { all[latest.week].row[label] = { proposal: `prp-0000000${++proposals % 8 + 2}`, base: [] }; });
    } else await edit(latest.report, (body) => body.replace(/^(- \[ \] C\d+ · )(.*)$/m, (_, start: string) => `${start}${words}`));
    story.push(`the brain says ${words} (${kind})`);
  };

  const told = (entry: Edit): string => `${entry.do} ${entry.block.slice(-3)}${entry.do === "delete" ? "" : ` "${(entry.do === "update" ? [entry.rich_text] : entry.children.map((line: Json) => line[line.type].rich_text)).map((rich: Json[]) => rich.map((part) => part.text?.content ?? "").join("")).join(" | ")}"`}`;
  const allowed = (entry: Edit): void => {
    if (entry.do !== "append" && mine.has(entry.block)) fault(`${entry.do} of a line of yours, ${shown(entry.block)}`);
    if (entry.do === "delete" && inside(entry.block).some((each) => mine.has(each))) fault(`a line of yours goes with ${shown(entry.block)}`);
  };
  const between = async (): Promise<void> => {
    if (random(2) === 0) user();
    if (random(3) === 0) await brain();
    if (!lost && random(6) === 0) { lost = true; for (const page of pages()) await rm(join(root, "_runs/notion-text", `${page.replaceAll("-", "")}.record.json`), { force: true }); for (const [each, line] of mine) if (line !== "" && !line.startsWith("yours") && !/ yours \d+$/.test(line)) mine.delete(each); story.push("the record is lost"); }
  };
  let acts = 0; let budget = 0;
  const runWithYou = async (asked: string, at: string): Promise<Json> => {
    const checked = new CheckedLine();
    let wrong: unknown = null;
    const cut = cuts > 0 && random(3) === 0 ? random(6) : undefined;
    const faulty = cuts > 0 && random(4) === 0;
    acts = 0;
    web!.readsAfterACut = random(2) === 0;
    web!.before = (asking) => {
      const { block, edit } = asking;
      const looking = checked.asked(asking, notion.pages.has(block));
      try {
        if (edit !== null) {
          if (!notion.inside.has(edit.block)) return undefined;
          allowed(edit);
          if (acts < budget && random(10) === 0) {
            story.push(`${told(edit)} has to wait`);
            if (user(new Set()) !== null) acts += 1;
            return "asks to wait";
          }
          if (!faulty || random(4) > 0) return undefined;
          const end = random(2) === 0 ? "arrives, unanswered" as const : "never arrives" as const;
          story.push(`${told(edit)} ${end}`);
          return end;
        }
        const theirs = looking === null || !notion.blocks.has(looking) ? [] : [looking, ...inside(looking)];
        if (acts < budget && random(12) === 0 && user(new Set(theirs)) !== null) acts += 1;
        for (const each of notion.inside.get(block) ?? []) read.add(each);
      } catch (cause) { wrong ??= cause; return "busy"; }
      return undefined;
    };
    web!.written = (edit) => story.push(`a run makes ${told(edit)}`);
    const data = await step(asked, [], at, cut).finally(() => { web!.before = () => undefined; web!.written = () => {}; web!.readsAfterACut = true; });
    if (wrong !== null) throw wrong;
    if (data.state === "stopped") {
      cuts--;
      story.push(`it stops: ${data.reason ?? "no read"}`);
      if (data.reason === "NO_ANSWER" || data.reason === "RECENT") clock += 11 * 60_000;
    }
    return data;
  };
  const drive = async (asked: string): Promise<void> => {
    budget = 3;
    let last = "";
    const stood = lost ? [] : everywhere().filter((each) => labelOf(each) !== undefined && !mine.has(each)).map((each): [string, string, string] => [each, labelOf(each)!, pageOf(each)]);
    const settled = async (): Promise<void> => {
      if (lost) return;
      for (const [each, label, page] of stood) {
        if (removed.has(each) || mine.has(each) || withdrawn.has(label) || !(await readText(root, REPORTS[PAGES.indexOf(page as typeof PAGES[0])]!)).includes(`- [ ] ${label} · `)) continue;
        if (!notion.blocks.has(each) || labelOf(each) !== label) fault(`the item ${label} isn't in its block any more, ${each.slice(-3)}`);
      }
    };
    for (let round = 0; round < 40; round++) {
      read = new Set(everywhere());
      const at = now();
      const data = web === null ? await step(asked, [], at) : await runWithYou(asked, at);
      clock += 60_000;
      if (web !== null && data.state !== "written") { await between(); continue; }
      if (acts > 0) { budget = 0; continue; }
      if (data.state === "written") { story.push("a run ends"); await settled(); for (const page of pages()) if (existsSync(join(root, "_runs/notion-text", `${page.replaceAll("-", "")}.record.json`))) recorded.add(page); return; }
      const edits = data.edits as Edit[];
      story.push(`a run gives ${edits.map(told).join("; ")}`);
      if (JSON.stringify(edits) === last && cuts === 0) fault("the same edits come again");
      last = JSON.stringify(edits);
      for (const entry of edits) allowed(entry);
      const touched = new Set(edits.flatMap((entry) => notion.pages.has(entry.block) ? [] : [entry.block, ...inside(entry.block)]));
      if (random(3) === 0) user(touched);
      const there = edits.filter((entry) => notion.inside.has(entry.block) && !(entry.do === "append" && entry.after !== null && notion.blocks.has(entry.after) && notion.parentOf(entry.after) !== entry.block)).map((entry) => entry.do === "append" && entry.after !== null && !notion.blocks.has(entry.after) ? { ...entry, after: null } : entry);
      const cut = cuts > 0 && random(3) === 0 ? random(there.length + 1) : there.length;
      notion.apply(there.slice(0, cut));
      if (cut === there.length) continue;
      cuts--;
      last = "";
      story.push(`cut after ${cut} of ${there.length}`);
      await between();
    }
    fault("it never settles");
  };
  const check = async (page: string, report: string): Promise<void> => {
    for (const [each, line] of mine) if (!notion.blocks.has(each) || line !== "" && notion.lineOf(each) !== line) fault(`a line of yours is gone or changed, ${line}`);
    for (const [box] of ticks) if (notion.blocks.has(box) && labelOf(box) !== undefined && notion.blocks.get(box)!.to_do.checked !== true) fault(`a tick is gone, ${shown(box)}`);
    for (const each of everywhere()) if (notion.blocks.get(each)!.to_do?.checked === true && !ticks.has(each)) fault(`the brain ticked ${shown(each)}`);
    for (const [each, parent] of placed) if (!lost && notion.blocks.has(each) && labelOf(each) !== undefined && notion.parentOf(each) !== parent) fault(`the item left its place, ${shown(each)}`);
    for (const [line, from] of tookOut) if (!lost && from === page && inside(page).some((each) => !mine.has(each) && notion.lineOf(each) === line)) fault(`a line you took out is back, ${line}`);
    settledIds = new Set(everywhere().filter((each) => !mine.has(each)));
    const text = await readText(root, report);
    const own = inside(page).filter((each) => !mine.has(each)).map((each) => notion.lineOf(each));
    const said = [...text.matchAll(/^- \[ \] ([ACU]\d+) · /gm)].map((match) => match[1]!);
    const labels = inside(page).filter((each) => !mine.has(each)).flatMap((each) => labelOf(each) ?? []);
    if (!lost) for (const label of labels) if (!said.includes(label)) fault(`the item ${label} is left`);
    if (!lost && new Set(labels).size !== labels.length) fault("an item is there twice");
    const all = new Set(inside(page).flatMap((each) => labelOf(each) ?? []));
    for (const label of said) if (!all.has(label) && ![...out].some((line) => line.startsWith(`${label} · `))) fault(`the item ${label} is missing`);
    for (const line of own.filter((each) => /^fact \d+$/.test(each))) if (!text.includes(line) && !lost) fault(`a line the brain withdrew is left, ${line}`);
  };

  try {
    for (let turn = 0; turn < 12; turn++) {
      const what = random(5);
      if (what < 2) { read = new Set(everywhere()); user(); continue; }
      if (what === 2) { await brain(); continue; }
      const asked = parseFrontmatter(await readText(root, latest.report)).attributes.id as string;
      const page = pages().at(-1)!;
      await drive(asked);
      await check(page, latest.report);
      const writes = notion.writes.length;
      const again = await step(asked, [], now());
      clock += 60_000;
      if (again.state !== "written" || writes !== notion.writes.length) fault(`with nothing new it writes again: ${JSON.stringify(again.edits).slice(0, 300)}`);
      if (turn < 5 || latest.report === REPORTS[1]) continue;
      const before = JSON.parse(await readText(root, "_weekly/state.json")).weeks["2026-W46"].row as Record<string, Json>;
      const moving = Object.keys(before).filter((label) => label.startsWith("C") && inside(PAGES[0]).some((each) => labelOf(each) === label));
      if (moving.length === 0) continue;
      const around = (block: string): string => { const parent = notion.parentOf(block); return notion.pages.has(parent) ? "" : labelOf(parent) ?? around(parent); };
      const typed = moving.flatMap((label) => inside(PAGES[0]).filter((each) => labelOf(each) === label && !mine.has(each)).slice(0, 1).flatMap((each) => inside(each).filter((block) => mine.has(block) && moving.includes(around(block))).map((block): [string, string, string] => [mine.get(block)!, before[label]!.proposal, block]))).filter(([line]) => line !== "");
      const relabelled = Object.fromEntries(moving.reverse().map((label, at) => [`C${at + 1}`, { proposal: before[label]!.proposal, base: [] }]));
      const report = await readText(root, REPORTS[0]);
      const next = "vw-0b0b0b0b";
      const made = report.replace(/^id: .*$/m, `id: ${next}`).replaceAll("2026-W46", "2026-W47").replace(/^notion: .*\n/m, "").replace(/^notion_published:\n(?: .*\n)*/m, "").replace(/^last_synced: .*\n/m, "")
        .replace(/^- \[ \] [ACU]\d+ · .*\n?/gm, "").trimEnd();
      await writeFile(join(root, REPORTS[1]), `${made}\n${Object.keys(relabelled).map((label) => `- [ ] ${label} · moved ${label}`).join("\n")}\n`);
      await edit(REPORTS[0], (body) => body.replace(/^- \[ \] C\d+ · .*\n?/gm, "").concat("\nMoved.\n"));
      await weeks((all) => { all["2026-W47"] = { ...all["2026-W46"], report: next, path: REPORTS[1], row: relabelled, carried_to: null }; all["2026-W46"].carried_to = "2026-W47"; });
      latest = { report: REPORTS[1], week: "2026-W47" };
      story.push(`${moving.join(", ")} move`);
      await publish(next, PAGES[1], now());
      clock += 60_000;
      await drive(id);
      const there = notion.text(PAGES[1]);
      const offered = Object.values(JSON.parse(await readText(root, "_weekly/state.json")).weeks["2026-W47"].row as Record<string, Json>).map(({ proposal }) => proposal);
      for (const [line, proposal, block] of typed) if (mine.get(block) === line && offered.includes(proposal) && ![...out].some((text) => text !== "" && line.endsWith(text.slice(text.indexOf(":") + 1).trim())) && !there.some((text) => text === line || text.endsWith(line.slice(line.indexOf(":") + 1)))) fault(`what you wrote didn't move, ${line}`);
      const top = notion.inside.get(PAGES[1])!;
      const lead = top.findIndex((each) => new RegExp(`^${say.from("C\\d+")}$`).test(notion.lineOf(each)));
      const came = [...(lead < 0 ? [] : top.slice(lead).flatMap((each) => [each, ...inside(each)])), ...inside(PAGES[1]).filter((each) => notion.lineOf(each).startsWith(`${say.note} `))];
      for (const each of came) if (!mine.has(each) && notion.lineOf(each) !== say.note && labelOf(each) === undefined && (around(each) === "" || notion.lineOf(each).startsWith(`${say.note} `))) mine.set(each, notion.lineOf(each));
      await drive(next);
      await check(PAGES[1], REPORTS[1]);
    }
  } catch (error) {
    if ((error as Error).message !== "fault") throw new Error(`${path} ${language} seed ${seed}\n${story.join("\n")}`, { cause: error });
  }
}

test("when every line that moved is on the page and the record is lost, on another computer, they aren't written twice", async (context) => {
  const { root, notion, web, step, settle, review, publish } = await rows(context, "program", "en");
  const id = await review(NOW);
  await publish(id, PAGES[0], NOW);
  const first = item(notion, PAGES[0], "C1");
  notion.retype(child(notion, first, "Your note:"), "Your note: only if Lena agrees");
  notion.type(notion.type(first, "Ask about the venue"), "and the price");
  notion.type(first, "Call her on Monday");
  const next = await review(NEXT, "New");
  await publish(next, PAGES[1], NEXT);
  web!.readsAfterACut = false;
  for (let runs = 0; !["Your note: only if Lena agrees", "and the price", "Call her on Monday"].every((line) => notion.text(PAGES[1]).includes(line)); runs++) { assert.ok(runs < 9); assert.equal((await step(next, [], AFTER, 1)).state, "stopped"); }
  web!.readsAfterACut = true;
  const there = notion.text(PAGES[1]);
  assert.equal(there.filter((text) => text === "and the price").length, 1);
  await rm(join(root, "_runs/notion-text"), { recursive: true });
  assert.equal((await settle(next, [], "2026-11-16T09:30:00Z")).state, "written");
  assert.deepEqual(notion.text(PAGES[1]), there);
});

for (const known of [false, true]) test(`an item you move past the program while it reads the page ${known ? "again" : "for the first time"} isn't added a second time`, async (context) => {
  const { root, notion, web, settle, review, publish } = await rows(context, "program", "en");
  const id = await review(NOW);
  await publish(id, PAGES[0], NOW);
  if (known) await settle(id);
  const moved = item(notion, PAGES[0], "C1");
  const [first] = notion.inside.get(PAGES[0])!;
  const holder = item(notion, PAGES[0], "C2");
  notion.move(moved, holder);
  await writeFile(join(root, REPORTS[0]), (await readText(root, REPORTS[0])).replace(/^(- \[ \] C1 · ).*$/m, "$1Tidy the names of Lena"));
  web!.before = ({ method, block, edit }) => {
    if (method === "GET" && edit === null && block === holder && notion.parentOf(moved) === holder) notion.move(moved, first!);
    return undefined;
  };
  if (known) await settle(id, [], AFTER); else await settle(id);
  web!.before = () => undefined;
  assert.equal(notion.parentOf(moved), first);
  assert.deepEqual([...notion.blocks.keys()].filter((each) => /^C1 · /.test(notion.lineOf(each))).map((each) => [each, notion.lineOf(each)]), [[moved, "C1 · Tidy the names of Lena"]]);
});

for (const known of [false, true]) test(`a link you put on a line of the row stays, ${known ? "after a write of the program" : "the first time the program writes there"}, and the line isn't added again`, async (context) => {
  const { root, notion, settle, review, publish } = await rows(context, "program", "en");
  const id = await review(NOW);
  await publish(id, PAGES[0], NOW);
  if (known) await settle(id);
  const line = lineAt(notion, PAGES[0], "Clean-up");
  const raw = notion.blocks.get(line)!;
  const [part] = raw[raw.type].rich_text;
  part.href = "https://example.com/mine";
  part.text.link = { url: part.href };
  const said = JSON.stringify(raw);
  await addPerson(root);
  await review(LATER);
  assert.equal((await settle(id)).state, "written");
  assert.equal(JSON.stringify(notion.blocks.get(line)), said);
  assert.equal(notion.text(PAGES[0]).filter((text) => text === "Clean-up").length, 1);
});

test("an item you put inside another one's empty note stays, also when a note from an earlier row comes into it", async (context) => {
  const { notion, settle, review, publish } = await rows(context, "program", "en");
  const id = await review(NOW);
  await publish(id, PAGES[0], NOW);
  notion.retype(child(notion, item(notion, PAGES[0], "C1"), "Your note:"), "Your note: only if Lena agrees");
  const next = await review(NEXT, "New");
  await publish(next, PAGES[1], NEXT);
  const [first, second] = [item(notion, PAGES[1], "C1"), item(notion, PAGES[1], "C2")];
  const note = child(notion, first, "Your note:");
  notion.move(second, note);
  assert.equal((await settle(next, [], AFTER)).state, "written");
  assert.deepEqual([notion.lineOf(note), notion.blocks.has(second) && notion.parentOf(second)], ["Your note: only if Lena agrees", note]);
});

for (const settled of [true, false]) test(`a line of the row you took out stays out when the note it names gets its page, ${settled ? "also in later writes" : "in the next write"}`, async (context) => {
  const { root, notion, settle, review, publish } = await rows(context, "program", "en");
  const id = await review(NOW);
  await publish(id, PAGES[0], NOW);
  await settle(id);
  const said = (): string[] => notion.text(PAGES[0]).filter((text) => text.startsWith("One change you know"));
  notion.remove(lineAt(notion, PAGES[0], said()[0]!));
  if (settled) await settle(id);
  for (const page of [1, 2]) {
    await givePage(root, NAMED, `d0000000-0000-4000-8000-00000000000${page}`);
    await writeFile(join(root, REPORTS[0]), `${(await readText(root, REPORTS[0])).trimEnd()}\n\nfact ${page}\n`);
    assert.equal((await settle(id)).state, "written");
    assert.deepEqual([said(), notion.text(PAGES[0]).includes(`fact ${page}`)], [[], true]);
  }
});

test("an empty line of yours with text inside is left empty when the review is written again", async (context) => {
  const { root, notion, settle, review, publish } = await rows(context, "program", "en");
  const id = await review(NOW);
  await publish(id, PAGES[0], NOW);
  const empty = notion.type(PAGES[0], "", item(notion, PAGES[0], "C1"));
  const typed = notion.type(empty, "Ask about the venue");
  await addPerson(root);
  await review(LATER);
  await settle(id);
  assert.deepEqual([notion.lineOf(empty), notion.lineOf(typed), notion.parentOf(typed)], ["", "Ask about the venue", empty]);
});

for (const path of ["program", "agent"] as const) for (const language of ["en", "es"] as const) {
  test(`${path}, ${language}: random edits of yours, reruns, moved items, cut writes and a lost record: nothing of yours goes, by its block, and every run ends`, async (context) => {
    const faults: string[] = [];
    for (let seed = FIRST; seed < FIRST + SEEDS; seed++) await randomRow(context, path, language, seed, faults);
    assert.equal(faults.length, 0, `${faults.length} of ${SEEDS} runs\n${faults.join("\n\n")}`);
  });
}
