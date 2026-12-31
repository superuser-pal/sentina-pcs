import "./git-env.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import type { Edit } from "../src/lib/brief-lines.ts";
import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import type { SecureStore } from "../src/lib/secure-store.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { area, areaRow, note, project, projectRow, snapshot, task, world } from "./assistant-world.ts";
import { testPackageRoot } from "./helpers.ts";
import { Notion } from "./notion-page.ts";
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

interface Row { root: string; notion: Notion; language: Language; cli(args: string[], now?: string): Promise<Json>; step(id: string, args?: string[], now?: string): Promise<Json>; settle(id: string, args?: string[], now?: string): Promise<Json>; review(now: string, brainStatus?: string): Promise<string>; publish(id: string, page: string, now: string): Promise<Json>; changed(id: string, now?: string): Promise<Json | undefined> }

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
  if (path === "program") {
    const server = createServer((request, response) => {
      const block = /\/blocks\/([^/]+)\/children/.exec(request.url ?? "")![1]!;
      assert.equal(request.method, "GET");
      const known = notion.inside.has(block);
      response.writeHead(known ? 200 : 404, { "content-type": "application/json" });
      response.end(JSON.stringify(known ? { object: "list", results: notion.children(block), has_more: false, next_cursor: null } : { object: "error", status: 404, code: "object_not_found" }));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    context.after(() => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }));
    env = { ...env, UB_TEST_NOTION_API: `http://127.0.0.1:${(server.address() as { port: number }).port}/v1` };
  }
  let files = 0;
  const raw = async (args: string[], now: string): Promise<Json> => {
    setInstalledProductRootForTests(await testPackageRoot());
    const out: string[] = [];
    await runCli([...args, "--brain", root, "--now", now, "--json"], { io: { stdout: { write: (text) => out.push(String(text)) }, stderr: { write: () => true } }, env, homeDirectory: dirname(root), secureStore: noStore, notionPace: { sleep: async () => {}, clock: () => 0, interval: 0, timeout: 5000, backoff: [], patience: 0 } });
    return JSON.parse(out.join("")) as Json;
  };
  const cli = async (args: string[], now = LATER): Promise<Json> => { const reply = await raw(args, now); assert.ok(reply.ok, JSON.stringify(reply.error)); return reply.data; };
  const input = async (value: unknown): Promise<string> => { const file = join(dirname(root), `row-${++files}.json`); await writeFile(file, JSON.stringify(value)); return file; };
  const step = async (id: string, args: string[] = [], now = LATER): Promise<Json> => {
    if (path === "program") return cli(["sync", "brief", id, ...args], now);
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
  return { root, notion, language, cli, step, settle, review, publish, changed };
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

async function randomRow(context: TestContext, path: Path, language: Language, seed: number, faults: string[]): Promise<void> {
  let state = seed * 7919 + (path === "agent" ? 1 : 0) + (language === "es" ? 2 : 0);
  const random = (below: number): number => { state = (state * 1103515245 + 12345) % 2147483648; return Math.floor(state / 65536) % below; };
  const pick = <T>(list: readonly T[]): T => list[random(list.length)]!;
  const say = SAY[language];
  const { root, notion, step, review, publish } = await rows(context, path, language);
  let clock = Date.parse(NOW);
  const now = (): string => new Date(clock += 60_000).toISOString().replace(".000Z", "Z");
  const id = await review(NOW);
  await publish(id, PAGES[0], NOW);

  const inside = (parent: string): string[] => notion.inside.get(parent)!.flatMap((each) => [each, ...inside(each)]);
  const pages = (): string[] => [...notion.pages];
  const everywhere = (): string[] => pages().flatMap(inside);
  const mine = new Map<string, string>();
  const ticks = new Map<string, boolean>();
  const story: string[] = [];
  const out = new Set<string>();
  let lost = false; let count = 0; let cuts = 4; let read = new Set<string>();
  const shown = (each: string): string => `${mine.has(each) ? "you  " : "brain"} ${each.slice(-3)} ${notion.lineOf(each)}`;
  const fault = (what: string): never => { faults.push(`${path} ${language} seed ${seed}: ${what}\n  ${story.join("\n  ")}\n  on the pages:\n  ${everywhere().map(shown).join("\n  ")}`); throw new Error("fault"); };
  const labelOf = (each: string): string | undefined => notion.blocks.get(each)!.type === "to_do" ? /^([ACU]\d+) · /.exec(notion.lineOf(each))?.[1] : undefined;
  const isBlank = (text: string): boolean => text === say.note || text === say.show;

  const user = (safe: ReadonlySet<string> = new Set()): void => {
    const page = pick(pages());
    const ids = inside(page).filter((each) => read.has(each) || mine.has(each)).filter((each) => !safe.has(each));
    if (ids.length === 0) return;
    const each = pick(ids);
    const text = notion.lineOf(each);
    const line = `yours ${++count}`;
    const kind = random(9);
    const own = (block: string): void => { mine.set(block, notion.lineOf(block)); };
    if (notion.blocks.get(each)!.type === "image" && kind !== 4) return;
    if (kind === 0) { notion.retype(each, labelOf(each) === undefined ? line : `${labelOf(each)} · ${line}`); if (!mine.has(each)) out.add(text); own(each); story.push(`you retype ${each.slice(-3)} ${text}`); }
    else if (kind === 1) { const note = ids.find((block) => notion.lineOf(block) === say.note); if (note === undefined) return; notion.retype(note, `${say.note} ${line}`); own(note); story.push(`you fill the note ${note.slice(-3)} with ${line}`); }
    else if (kind === 2) { const box = ids.find((block) => labelOf(block) !== undefined && !mine.has(block)); if (box === undefined) return; notion.blocks.get(box)!.to_do.checked = true; ticks.set(box, true); story.push(`you tick ${box.slice(-3)}`); }
    else if (kind === 3) { const copy = notion.add(page, { type: notion.blocks.get(each)!.type, [notion.blocks.get(each)!.type]: structuredClone(notion.blocks.get(each)![notion.blocks.get(each)!.type]) }, notion.inside.get(page)!.includes(each) ? each : null); if (!isBlank(text)) own(copy); story.push(`you copy ${each.slice(-3)} ${text} as ${copy.slice(-3)}`); if (isBlank(text)) { notion.remove(copy); } }
    else if (kind === 4) { if (inside(each).some((block) => safe.has(block))) return; for (const block of [each, ...inside(each)]) { if (!mine.has(block)) out.add(notion.lineOf(block)); mine.delete(block); } notion.remove(each); story.push(`you delete ${each.slice(-3)} ${text}`); }
    else if (kind === 5) { const list = notion.inside.get(page)!; if (!list.includes(each)) return; list.splice(list.indexOf(each), 1); list.splice(random(list.length + 1), 0, each); story.push(`you drag ${each.slice(-3)} ${text}`); }
    else if (kind === 6) { const image = notion.add(page, { type: "image", image: { type: "external", external: { url: `https://example.com/${count}.png` } } }, notion.inside.get(page)!.includes(each) ? each : null); mine.set(image, ""); story.push(`you add the image ${image.slice(-3)}`); }
    else { const block = kind === 7 ? notion.type(each, line) : notion.type(page, line, notion.inside.get(page)!.includes(each) ? each : null); own(block); story.push(`you type ${line} ${kind === 7 ? "inside" : "near"} ${each.slice(-3)} ${text}`); }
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
  const brain = async (): Promise<void> => {
    const kind = random(4);
    const typed = [...mine.values()].filter((line) => line !== "" && !line.startsWith(say.note) && !/^[ACU]\d+ · /.test(line));
    const words = random(3) === 0 && typed.length > 0 ? pick(typed) : `fact ${++count}`;
    const { row } = JSON.parse(await readText(root, "_weekly/state.json")).weeks[latest.week];
    const labels = Object.keys(row);
    if (kind === 0) await edit(latest.report, (body) => body.replace(/^(\*\*Highlights?\*\*|\*\*Lo más destacado\*\*|\*\*.+\*\*)$/m, (line) => `${line}\n- ${words}`));
    else if (kind === 1 && labels.length > 1) { const gone = pick(labels); await edit(latest.report, (body) => body.replace(new RegExp(`^- \\[ \\] ${gone} · .*\\n`, "m"), "")); await weeks((all) => { delete all[latest.week].row[gone]; }); story.push(`the item ${gone} is gone`); return; }
    else if (kind === 2) {
      const label = `C${Math.max(0, ...labels.filter((each) => each.startsWith("C")).map((each) => Number(each.slice(1))), ...everywhere().map((each) => Number(/^C(\d+) · /.exec(notion.lineOf(each))?.[1] ?? 0))) + 1}`;
      await edit(latest.report, (body) => `${body.trimEnd()}\n- [ ] ${label} · ${words}\n`);
      await weeks((all) => { all[latest.week].row[label] = { proposal: `prp-0000000${++proposals % 8 + 2}`, base: [] }; });
    } else await edit(latest.report, (body) => body.replace(/^(- \[ \] C\d+ · )(.*)$/m, (_, start: string) => `${start}${words}`));
    story.push(`the brain says ${words} (${kind})`);
  };

  const drive = async (asked: string): Promise<void> => {
    let last = "";
    for (let round = 0; round < 40; round++) {
      read = new Set(everywhere());
      const at = now();
      const data = await step(asked, [], at);
      clock += 60_000;
      if (data.state === "written") { story.push("a run ends"); return; }
      const edits = data.edits as Edit[];
      story.push(`a run gives ${edits.map((entry) => `${entry.do} ${entry.block.slice(-3)}${entry.do === "delete" ? "" : ` "${(entry.do === "update" ? [entry.rich_text] : entry.children.map((line: Json) => line[line.type].rich_text)).map((rich: Json[]) => rich.map((part) => part.text?.content ?? "").join("")).join(" | ")}"`}`).join("; ")}`);
      if (JSON.stringify(edits) === last && cuts === 0) fault("the same edits come again");
      last = JSON.stringify(edits);
      for (const entry of edits) if (entry.do !== "append" && mine.has(entry.block)) fault(`${entry.do} of a line of yours, ${shown(entry.block)}`);
      for (const entry of edits) if (entry.do === "delete" && inside(entry.block).some((each) => mine.has(each))) fault(`a line of yours goes with ${shown(entry.block)}`);
      const touched = new Set(edits.flatMap((entry) => notion.pages.has(entry.block) ? [] : [entry.block, ...inside(entry.block)]));
      if (random(3) === 0) user(touched);
      const there = edits.filter((entry) => notion.inside.has(entry.block)).map((entry) => entry.do === "append" && entry.after !== null && !notion.blocks.has(entry.after) ? { ...entry, after: null } : entry);
      const cut = cuts > 0 && random(3) === 0 ? random(there.length + 1) : there.length;
      notion.apply(there.slice(0, cut));
      if (cut === there.length) continue;
      cuts--;
      last = "";
      story.push(`cut after ${cut} of ${there.length}`);
      if (random(2) === 0) user();
      if (random(3) === 0) await brain();
      if (!lost && random(6) === 0) { lost = true; for (const page of pages()) await rm(join(root, "_runs/notion-text", `${page.replaceAll("-", "")}.record.json`), { force: true }); for (const [each, line] of mine) if (line !== "" && !line.startsWith("yours") && !/ yours \d+$/.test(line)) mine.delete(each); story.push("the record is lost"); }
    }
    fault("it never settles");
  };
  const check = async (page: string, report: string): Promise<void> => {
    for (const [each, line] of mine) if (!notion.blocks.has(each) || line !== "" && notion.lineOf(each) !== line) fault(`a line of yours is gone or changed, ${line}`);
    for (const [box] of ticks) if (notion.blocks.has(box) && labelOf(box) !== undefined && notion.blocks.get(box)!.to_do.checked !== true) fault(`a tick is gone, ${shown(box)}`);
    const text = await readText(root, report);
    const own = notion.inside.get(page)!.filter((each) => !mine.has(each)).map((each) => notion.lineOf(each));
    const said = [...text.matchAll(/^- \[ \] ([ACU]\d+) · /gm)].map((match) => match[1]!);
    const labels = notion.inside.get(page)!.filter((each) => !mine.has(each)).flatMap((each) => labelOf(each) ?? []);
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
      const typed = moving.flatMap((label) => inside(PAGES[0]).filter((each) => labelOf(each) === label && !mine.has(each)).slice(0, 1).flatMap((each) => inside(each).filter((block) => mine.has(block)).map((block) => mine.get(block)!))).filter((line) => line !== "");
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
      for (const line of typed) if (!there.some((text) => text === line || text.endsWith(line.slice(line.indexOf(":") + 1)))) fault(`what you wrote didn't move, ${line}`);
      const top = notion.inside.get(PAGES[1])!;
      const lead = top.findIndex((each) => new RegExp(`^${say.from("C\\d+")}$`).test(notion.lineOf(each)));
      const came = [...(lead < 0 ? [] : top.slice(lead).flatMap((each) => [each, ...inside(each)])), ...inside(PAGES[1]).filter((each) => notion.lineOf(each).startsWith(`${say.note} `))];
      for (const each of came) if (!mine.has(each)) mine.set(each, notion.lineOf(each));
      await drive(next);
      await check(PAGES[1], REPORTS[1]);
    }
  } catch (error) {
    if ((error as Error).message !== "fault") throw new Error(`${path} ${language} seed ${seed}\n${story.join("\n")}`, { cause: error });
  }
}

for (const path of ["program", "agent"] as const) for (const language of ["en", "es"] as const) {
  test(`${path}, ${language}: random edits of yours, reruns, moved items, cut writes and a lost record: nothing of yours goes, by its block, and every run ends`, async (context) => {
    const faults: string[] = [];
    for (let seed = 1; seed <= SEEDS; seed++) await randomRow(context, path, language, seed, faults);
    assert.equal(faults.length, 0, `${faults.length} of ${SEEDS} runs\n${faults.join("\n\n")}`);
  });
}
