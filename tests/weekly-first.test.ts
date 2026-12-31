import assert from "node:assert/strict";
import { cp, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test, type TestContext } from "node:test";

import { area, areaRow, note, project, projectRow, snapshot, task, world, type NoteSpec } from "./assistant-world.ts";
import { agreeAllNotes } from "./helpers.ts";
import { Notion, writtenByLine } from "./notion-page.ts";
import { brain } from "./pull-fixture.ts";
import { configure, decide, homeOf, plan, proposalFiles, readText, record, runWeek, select, tree, weeklyLines, withDatabases } from "./weekly-world.ts";
import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { buildRow, movedBody, oneAction, type Finish, type Row, type RowLine } from "../src/lib/weekly-record.ts";
import { inLanguage } from "../src/text/language.ts";

const NOW = "2026-11-09T08:00:00Z";
const LATER = "2026-11-09T10:00:00Z";
const NEXT = "2026-11-16T08:00:00Z";
const HEALTH = "area-2m7c4h8n";
const HARBOR = "prj-9x4t1b7e";
const LAUNCH = "dec-2p9f6h1r";
const PRICE = "dec-6r2w8k4m";
const REPORT = "reports/2026-11-09-weekly-review.md";
const PAGE = "6c5d4e3f-2a1b-4c0d-9e8f-7a6b5c4d3e2f";
const INBOX = "a1000000-0000-4000-8000-00000000000c";

const launch = note({ id: LAUNCH, type: "decision", title: "Launch in March", created: "2026-11-04", date: "2026-11-04" });
const price = note({ id: PRICE, type: "decision", title: "Price at 18k", lifecycle: "draft", created: "2026-11-05", date: "2026-11-05" });
const lena = note({ id: "per-3h8w2n6c", type: "person", title: "Lena Hart", aliases: ["Lena", "Lena"] });

async function weekOld(context: TestContext, notes: NoteSpec[] = [], language: "en" | "es" = "en"): Promise<string> {
  const root = await world(context, [area(HEALTH, "Health", { notion: "a0000000-0000-4000-8000-000000000001" }), project(HARBOR, "Harbor app", HEALTH, { created: "2026-11-03", notion: "b0000000-0000-4000-8000-000000000001" }), ...notes]);
  await configure(root, (config) => {
    withDatabases(config);
    config.notion.databases.inbox = INBOX;
    config.settings = { ...config.settings, publish: "auto", cleanup: { auto: "off" }, language };
  });
  return root;
}

const SKETCH = task(9, "Sketch the first screen", { projects: ["b0000000-0000-4000-8000-000000000001"] });
const live = (as_of = NOW, extra: Record<string, unknown> = {}) => ({ ...snapshot({ as_of, areas: [areaRow(1, HEALTH, "Health")], projects: [projectRow(1, HARBOR, "Harbor app", { status: "Active" })], tasks: [SKETCH] }), ...extra });
const yourWeek = (text: string): string[] => text.split(/^## (?:Your week|Tu semana)\n/m)[1]!.split(/\n## /)[0]!.trimEnd().split("\n");
const recorded = async (root: string, snap: unknown, now = NOW, options: Parameters<typeof runWeek>[3] = {}) => {
  const week = await runWeek(root, snap, now, { publish: true, ...options });
  assert.equal(week.record?.code, 0, week.record?.stdout ?? "the week was quiet");
  return week;
};
const command = async (root: string, args: string[], input: unknown, now: string) => {
  const path = join(dirname(root), "first-input.json");
  await writeFile(path, JSON.stringify(input));
  const run = await brain([...args, path, "--brain", root, "--now", now, "--json"], homeOf(root));
  assert.equal(run.code, 0, run.stdout);
  return run.json.data;
};

test("a first review opens with one change you know and one action, each shown once, before the rest", async (context) => {
  const root = await weekOld(context, [launch, price, lena]);
  await recorded(root, live());
  const text = await readText(root, REPORT);
  const lines = yourWeek(text);
  const item = /^- \[ \] C1 · (.+) · recommended: yes/m.exec(text)![1]!;
  assert.deepEqual(lines.slice(0, 4), [
    `**One change you know:** Launch in March ([Launch in March](../knowledge/decisions/${LAUNCH}.md), 4 Nov).`, "",
    `**One action for you:** C1 · ${item}. In Notion, tick it below and set this row's Brain Status to Ready: your next catch-up does it. Or do it now: say *do C1 of my weekly review* in Claude Code or Codex.`, "",
  ]);
  assert.match(lines[4]!, /^\*\*In short:\*\* /);
  assert.equal(lines.filter((line) => line.includes(LAUNCH)).length, 1, "the change isn't in Highlights too");
  assert.ok(lines.includes(`- **Decided:** Price at 18k ([Price at 18k](../knowledge/decisions/${PRICE}.md), 5 Nov) *(not reviewed)*.`), lines.join("\n"));
});

test("the same opening in Spanish, with the row's own field names", async (context) => {
  const root = await weekOld(context, [launch, lena], "es");
  await recorded(root, live(), NOW, { prose: () => ({ in_short: "Una decisión esta semana.", highlights: [`- **Decidido:** Lanzar en marzo ([Launch in March](../knowledge/decisions/${LAUNCH}.md), 4 nov).`], focus_first: ["- No hay trabajo atrasado, sin movimiento ni bloqueado."] }) });
  const lines = yourWeek(await readText(root, REPORT));
  assert.equal(lines[0], `**Un cambio que ya conoces:** Lanzar en marzo ([Launch in March](../knowledge/decisions/${LAUNCH}.md), 4 nov).`);
  assert.match(lines[2]!, /^\*\*Una acción para ti:\*\* C1 · .+\. En Notion, márcala abajo y cambia «Brain Status» de esta fila a Ready: se hace la próxima vez que te pongas al día\. O hazla ahora: di \*haz C1 de mi revisión semanal\* en Claude Code o Codex\.$/);
  assert.equal(lines.some((line) => /Lo más importante|Empieza por esto/.test(line)), false, "a part with nothing left is left out");
});

test("a draft is the known change only when nothing reviewed or done is there, and it says so", async (context) => {
  const done = await weekOld(context, [price]);
  await recorded(done, live(NOW, { tasks: [SKETCH, task(1, "Send the estimate", { status: "Done", last_edited: "2026-11-07T09:00:00Z" })] }));
  const withDone = yourWeek(await readText(done, REPORT));
  assert.equal(withDone[0], "**One change you know:** [Send the estimate](https://www.notion.so/c0000000000040008000000000000001), done 7 Nov.");
  assert.equal(withDone.includes("**Done this week**"), false, "the one line of it is used");
  assert.ok(withDone.includes("**Highlights**"));

  const draft = await weekOld(context, [price]);
  await recorded(draft, live());
  assert.match(yourWeek(await readText(draft, REPORT))[0]!, /^\*\*One change you know:\*\* Price at 18k .+ \*\(not reviewed\)\*\.$/);

  const unsaid = await weekOld(context, [price]);
  await recorded(unsaid, live(), NOW, { prose: () => ({ in_short: "Nothing new in your notes this week.", highlights: ["- Nothing new this week."], focus_first: ["- No overdue, stalled or blocked work."] }) });
  assert.equal(yourWeek(await readText(unsaid, REPORT))[0], `**One change you know:** [Price at 18k](../knowledge/decisions/${PRICE}.md), 5 Nov *(not reviewed)*.`);
});

test("a quiet first week writes one row that says so and proposes nothing; its rerun and a later quiet week write none", async (context) => {
  const root = await world(context, []);
  await configure(root, (config) => { withDatabases(config); config.notion.databases.inbox = INBOX; config.settings = { ...config.settings, publish: "auto" }; });
  const week = await recorded(root, snapshot({ as_of: NOW }));
  assert.equal(week.plan.json.data.quiet, false);
  const text = await readText(root, REPORT);
  assert.deepEqual(yourWeek(text), ["**A quiet first week:** nothing to show yet from your notes or tasks.", "", "**One action for you:** nothing this week.", "", "**Waiting for you:** nothing waits in the session."]);
  assert.match(text, /\n## Clean-up\n- Nothing to clean up this week\.\n$/);
  assert.deepEqual(await proposalFiles(root), []);
  const { items } = (await brain(["sync", "render", "--ids", week.record!.json.data.id, "--brain", root, "--now", NOW, "--json"], homeOf(root))).json.data;
  assert.deepEqual(items[0].properties["Brain Status"], { type: "select", value: "Done" }, "nothing in it waits");

  const before = await tree(root);
  for (const at of [LATER, NEXT]) assert.equal((await plan(root, snapshot({ as_of: at }), at)).json.data.quiet, true, at);
  assert.deepEqual(await tree(root), before);
  assert.equal((await weeklyLines(root)).length, 1);
});

test("a quiet first week says when the tasks weren't read, and in Spanish", async (context) => {
  const root = await world(context, [lena]);
  await configure(root, (config) => { config.settings = { ...config.settings, language: "es", cleanup: { auto: "off" } }; });
  const prose = () => ({ in_short: "Nada nuevo en tus notas esta semana.", highlights: ["- Nada nuevo esta semana."], focus_first: ["- No hay trabajo atrasado, sin movimiento ni bloqueado."] });
  await recorded(root, { as_of: NOW, notion: "unreachable", repos: [] }, NOW, { publish: false, prose });
  const lines = yourWeek(await readText(root, REPORT));
  assert.equal(lines[0], "**Una primera semana tranquila:** todavía no hay nada que mostrar de tus notas. No se leyeron tus tareas.");
  assert.match(lines[2]!, /^\*\*Una acción para ti:\*\* C1 · .+\. Hazla ahora: di \*haz C1 de mi revisión semanal\* en Claude Code o Codex\.$/, "no row to tick: the action is done in the session");
});

test("a quiet week with Notion unread writes no report and no state, so the next run is still the first review and has its row", async (context) => {
  const root = await world(context, []);
  await configure(root, (config) => { withDatabases(config); config.notion.databases.inbox = INBOX; config.settings = { ...config.settings, publish: "auto" }; });
  const before = await tree(root);
  const away = await plan(root, { as_of: NOW, notion: "unreachable", repos: [] }, NOW);
  assert.deepEqual([away.summary.quiet, away.summary.failure_alone, away.json.data.failure_alone], [false, true, true]);
  const { input_hash } = away.json.data;
  const selected = await select(root, { input_hash, judged: { clusters: [], findings: [], corrections: [] } }, NOW);
  assert.match(selected.json.error.details[0].pointer, /failure_alone/);
  const selection = { week: "2026-W46", input_hash, items: [], queued: [], counts: { actions: 0, doubtful: 0, cleaned: 0, targets: 0, queued: 0 }, earlier_open: 0, omitted: { clusters: [], correction_targets: 0, why: { cap: 0, time: 0, money: 0 } }, coverage: "complete", corrections: [] };
  const { input_hash: _hash, ...rest } = { input_hash, proposals: [], in_short: "Nothing new.", highlights: ["- Nothing new this week."], focus_first: ["- No overdue, stalled or blocked work."], cleaned: [], mode: "unattended", publish: false, failures: ["Notion unreachable"], notes_read: 0, seconds: 1 };
  const refused = await record(root, { ...rest, plan: away.json.data, selection }, NOW);
  assert.ok(refused.json.error.details.some((detail: { pointer: string }) => detail.pointer === "/plan/failure_alone"), refused.stdout);
  assert.deepEqual(await tree(root), before, "nothing written");

  const back = await recorded(root, snapshot({ as_of: LATER }), LATER);
  assert.equal(back.plan.json.data.window.first, true);
  assert.equal("failure_alone" in back.plan.json.data, false);
  const { items } = (await brain(["sync", "render", "--ids", back.record!.json.data.id, "--brain", root, "--now", LATER, "--json"], homeOf(root))).json.data;
  assert.equal(items[0].action, "create");
  const kept = await tree(root);
  assert.equal((await plan(root, { as_of: NEXT, notion: "unreachable", repos: [] }, NEXT)).json.data.failure_alone, true, "in a later week too");
  assert.deepEqual(await tree(root), kept);
});

test("an action is done in the session, and no tick is asked for, when the row isn't published", async (context) => {
  const root = await weekOld(context, [launch, lena]);
  await recorded(root, live(), NOW, { publish: false });
  const line = yourWeek(await readText(root, REPORT))[2]!;
  assert.match(line, /^\*\*One action for you:\*\* C1 · .+\. Do it now: say \*do C1 of my weekly review\* in Claude Code or Codex\.$/);
});

test("a yes in the session applies the one action, and the row is Done when it is published again; the next review has no opening", async (context) => {
  const root = await weekOld(context, [launch, lena]);
  const week = await recorded(root, live());
  const id = week.record!.json.data.id;
  const [file, ...others] = await proposalFiles(root);
  assert.deepEqual(others, []);
  const first = (await brain(["sync", "render", "--ids", id, "--brain", root, "--now", NOW, "--json"], homeOf(root))).json.data.items[0];
  assert.deepEqual(first.properties["Brain Status"], { type: "select", value: "New" });
  await command(root, ["sync", "record", "--input"], { records: [{ id, notion: PAGE, synced_at: NOW, published: first.published }] }, NOW);

  const proposal = parseFrontmatter(await readText(root, `_proposals/${file}`)).attributes.id as string;
  const applied = await decide(root, proposal, "approve", LATER);
  assert.equal(applied.code, 0, applied.stdout);
  const read = parseFrontmatter(await readText(root, "knowledge/people/per-3h8w2n6c.md")).attributes;
  assert.deepEqual(read.aliases, ["Lena"], "the note reads back changed");
  const decided = parseFrontmatter(await readText(root, `_proposals/${file}`)).attributes as { status: string; decision: { decided_by: string } };
  assert.deepEqual([decided.status, decided.decision.decided_by], ["applied", "chat"]);
  const again = await command(root, ["sync", "render", "--ids", id, "--row-state"], { page: PAGE, items: [{ label: "C1", ticked: false, note: "" }] }, LATER);
  assert.deepEqual(again.items[0].properties["Brain Status"], { type: "select", value: "Done" });
  assert.match(actionLine(first.body), / · .+\. In Notion, tick it below/);
  assert.equal(again.items[0].by_line, true);
  const notion = new Notion(PAGE);
  notion.write(PAGE, first.body);
  await writtenByLine(root, id, notion, LATER);
  const shown = notion.text(PAGE).join("\n");
  assert.match(actionLine(shown), /^One action for you: C1 · .+\. Done\.$/);
  assert.doesNotMatch(shown, /tick it below|do C1 of my weekly review/);

  await writeFile(join(root, "knowledge/decisions/dec-7t3x9m5n.md"), "---\nid: dec-7t3x9m5n\ntype: decision\ntitle: Hire a tester\nsummary: Synthetic.\nlifecycle: reviewed\ndate: 2026-11-12\ncreated: 2026-11-12\nupdated: 2026-11-12\n---\n");
  await recorded(root, live(NEXT), NEXT);
  const second = yourWeek(await readText(root, "reports/2026-11-16-weekly-review.md"));
  assert.match(second[0]!, /^\*\*In short:\*\* /);
  assert.ok(second.some((line) => line.startsWith("- **Decided:** Hire a tester")), second.join("\n"));
});

const TYPED = "Ask Lena about the venue before Friday";
const actionLine = (body: string) => body.split("\n").find((text) => /^(?:\*\*)?(?:One action for you|Una acción para ti):/.test(text))!;

async function published(root: string, options: Parameters<typeof runWeek>[3] = {}, snap: unknown = live()) {
  const week = await recorded(root, snap, NOW, options);
  const id = week.record!.json.data.id as string;
  const { items } = (await brain(["sync", "render", "--ids", id, "--brain", root, "--now", NOW, "--json"], homeOf(root))).json.data;
  await command(root, ["sync", "record", "--input"], { records: [{ id, notion: PAGE, synced_at: NOW, published: items[0].published }] }, NOW);
  const notion = new Notion(PAGE);
  notion.write(PAGE, items[0].body);
  const lineOf = (pattern: RegExp) => notion.inside.get(PAGE)!.find((block) => pattern.test(notion.lineOf(block)))!;
  notion.type(PAGE, TYPED, lineOf(/^(?:One action for you|Una acción para ti):/));
  notion.type(PAGE, TYPED, lineOf(/^(?:Clean-up|Limpieza)$/));
  const page = () => notion.text(PAGE).join("\n");
  const again = async (at = LATER) => (await brain(["sync", "render", "--ids", id, "--brain", root, "--now", at, "--json"], homeOf(root))).json.data.items;
  const write = (at = LATER) => writtenByLine(root, id, notion, at);
  const record = (item: { published: unknown }) => command(root, ["sync", "record", "--input"], { records: [{ id, notion: PAGE, synced_at: LATER, published: item.published }] }, LATER);
  return { id, page, again, record, write };
}

for (const [language, action, ending] of [["en", "approve", "Done."], ["en", "reject", "Settled, with nothing changed."], ["es", "approve", "Hecha."], ["es", "reject", "Decidida, sin cambios."]] as const) {
  test(`what a person typed on the week's row stays when its action is settled, and only the opening line changes (CC-746): ${language}, ${action}`, async (context) => {
    const root = await weekOld(context, [launch, lena], language);
    const prose = language === "es" ? () => ({ in_short: "Nada nuevo en tus notas esta semana.", highlights: ["- Nada nuevo esta semana."], focus_first: ["- No hay trabajo atrasado, sin movimiento ni bloqueado."] }) : undefined;
    const { page, again, record, write } = await published(root, prose === undefined ? {} : { prose });
    const proposal = parseFrontmatter(await readText(root, `_proposals/${(await proposalFiles(root))[0]}`)).attributes.id as string;
    assert.equal((await decide(root, proposal, action, LATER)).code, 0);
    const linked = join(root, `knowledge/decisions/${LAUNCH}.md`);
    await writeFile(linked, (await readText(root, `knowledge/decisions/${LAUNCH}.md`)).replace("type: decision\n", "type: decision\nnotion: d0000000-0000-4000-8000-000000000001\n"));

    const [item] = await again();
    assert.deepEqual([item.body, item.by_line, item.properties["Brain Status"].value], [null, true, "Done"]);
    const before = page();
    await record(item);
    assert.deepEqual((await write()).map((edit) => edit.do), ["update"]);
    const after = page();
    assert.ok(actionLine(after).endsWith(`. ${ending}`), actionLine(after));
    const others = (text: string) => text.split("\n").filter((line) => line !== actionLine(text));
    assert.deepEqual(others(after), others(before));
    assert.deepEqual(await again("2026-11-09T11:00:00Z"), [], "the line is sent once");
  });
}

test("a settled opening line that sync publish left waiting comes back with --changed until it is written, and the skills say how (CC-747, CC-769)", async (context) => {
  const root = await weekOld(context, [launch, lena]);
  const { id, page, again, record, write } = await published(root);
  const proposal = parseFrontmatter(await readText(root, `_proposals/${(await proposalFiles(root))[0]}`)).attributes.id as string;
  assert.equal((await decide(root, proposal, "approve", LATER)).code, 0);
  const [first] = await again();
  for (const key of ["@content", "@row_text", "@lines"]) assert.equal(key in first.published, false, key);
  await record(first);

  const changed = (await brain(["sync", "render", "--changed", "--brain", root, "--now", "2026-11-09T10:30:00Z", "--json"], homeOf(root))).json.data;
  assert.deepEqual(changed.items.filter((item: { id: string }) => item.id === id).map((item: { by_line?: unknown }) => item.by_line), [true]);
  assert.deepEqual(changed.skipped.filter((item: { id: string }) => item.id === id), []);
  await write("2026-11-09T11:00:00Z");
  assert.match(actionLine(page()), / Done\.$/);
  assert.deepEqual(await again("2026-11-09T11:30:00Z"), []);

  const skill = (path: string) => readFile(join(import.meta.dirname, "..", "brain", path), "utf8");
  assert.match(await skill("brain-weekly-review/SKILL.md"), /\*\*An item with `by_line`, or a row or an Area it leaves `waiting` `body`:\*\* `brain sync brief <id>`/);
  assert.match(await skill("brain-weekly-review/references/row.md"), /It is published when `sync brief` answers `written`/);
  assert.match(await skill("brain-sync/SKILL.md"), /`waiting` `body` on an Area, a project or a Weekly row with `by_line`: `brain sync brief <id>`/);
});

for (const language of ["en", "es"] as const) for (const decision of ["approve", "reject"] as const) test(`a row and a ledger that 0.24.0 wrote keep what was typed on the row, before and after an item is settled (CC-746): ${language}, ${decision}`, async (context) => {
  const root = await weekOld(context, [launch, lena], language);
  const fixture = join(dirname(fileURLToPath(import.meta.url)), "fixtures/weekly-row-0.24.0", language);
  for (const part of ["reports", "_weekly", "_proposals"]) await cp(join(fixture, part), join(root, part), { recursive: true });
  await agreeAllNotes(root);
  const report = await readText(root, REPORT);
  const id = /^id: (vw-\S+)/m.exec(report)![1]!;
  assert.doesNotMatch(report, /@row_text/, "0.24.0 kept no record of the report's text");
  const publish = async () => (await command(root, ["sync", "render", "--ids", id, "--row-state"], { page: PAGE, items: [{ label: "C1", ticked: true, note: "" }] }, LATER)).items;

  assert.equal((await plan(root, live(LATER), LATER)).json.data.quiet, true, "the same week with nothing new writes nothing after the upgrade");
  assert.deepEqual(await publish(), [], "nothing to send right after the upgrade");

  const proposal = parseFrontmatter(await readText(root, `_proposals/${(await proposalFiles(root))[0]}`)).attributes.id as string;
  const settled = await decide(root, proposal, decision, LATER);
  assert.equal(settled.code, 0, settled.stdout);
  const [item] = await publish();
  assert.deepEqual([item.body, item.by_line, item.properties["Brain Status"].value], [null, undefined, "Done"]);

  await command(root, ["sync", "record", "--input"], { records: [{ id, notion: PAGE, synced_at: LATER, published: item.published }] }, LATER);
  assert.deepEqual(await publish(), [], "and nothing at the publish after that");
});

test("an answered question settles the opening line too, and nothing else of the row (CC-746)", async (context) => {
  const question = note({ id: "que-8d2k4m6p", type: "question", title: "Will Acme sign by 12 Nov?", path: "knowledge/questions/que-8d2k4m6p.md", kind: "question", task: "c0000000-0000-4000-8000-000000000051" });
  const root = await weekOld(context, [launch, question]);
  const { page, again, write } = await published(root, {}, live(NOW, { tasks: [SKETCH, task(51, "Will Acme sign by 12 Nov?", { due: "2026-11-12", kind: "Question", check: "ask Sam for the signed copy" } as never)] }));
  assert.match(actionLine(page()), / A1 · Did this happen by 12 Nov\? .+ Answer it now: say do A1 of my weekly review/);
  assert.deepEqual(await again(), [], "nothing to say before the answer");
  await writeFile(join(root, "knowledge/questions/que-8d2k4m6p.md"), (await readText(root, "knowledge/questions/que-8d2k4m6p.md")).replace("kind: question\n", "kind: question\nanswer: Yes, on 10 Nov.\n"));
  const [item] = await again();
  assert.deepEqual([item.body, item.by_line], [null, true]);
  const before = page();
  await write();
  assert.equal(page(), before.replace(/ Answer it now: say .+$/m, " Answered."));
});

test("a review an unattended run wrote while publishing asks first offers the tick on the row a later run publishes (CC-746)", async (context) => {
  for (const language of ["en", "es"] as const) {
    const root = await weekOld(context, [launch, lena], language);
    await configure(root, (config) => { config.settings = { ...config.settings, publish: "ask" }; });
    const prose = language === "es" ? { prose: () => ({ in_short: "Nada nuevo en tus notas esta semana.", highlights: ["- Nada nuevo esta semana."], focus_first: ["- No hay trabajo atrasado, sin movimiento ni bloqueado."] }) } : {};
    const { page, write } = await published(root, { mode: "unattended", publish: false, ...prose });
    assert.doesNotMatch(actionLine(await readText(root, REPORT)), /In Notion|En Notion/, "no row to tick while it is only in the brain");
    assert.match(actionLine(page()), language === "en" ? /\. In Notion, tick it below and set this row's Brain Status to Ready: .+ Or do it now: say do C1 of my weekly review in Claude Code or Codex\.$/ : /\. En Notion, márcala abajo y cambia «.+» de esta fila a .+ O hazla ahora: di haz C1 de mi revisión semanal en Claude Code o Codex\.$/);
    const proposal = parseFrontmatter(await readText(root, `_proposals/${(await proposalFiles(root))[0]}`)).attributes.id as string;
    assert.equal((await decide(root, proposal, "approve", LATER)).code, 0);
    await write();
    assert.match(actionLine(page()), language === "en" ? /\. Done\.$/ : /\. Hecha\.$/);
  }
});

test("a part Notion didn't give is named in the header, and the rest of the review is there; the next whole read writes the week again", async (context) => {
  const root = await weekOld(context, [launch]);
  await recorded(root, live(NOW, { not_read: ["goals", "databases"] }));
  const text = await readText(root, REPORT);
  assert.match(text, /\nCovered: 1 change from 0 meetings and 0 sources\. Not read: your goals and the databases in your space\. The rest of this review stands\.\n/);
  assert.match(text, /\*\*One change you know:\*\* Launch in March/);
  assert.equal((await plan(root, live(LATER, { not_read: ["goals", "databases"] }), LATER)).json.data.quiet, true);
  await recorded(root, live(LATER, { not_read: ["some_databases"] }));
  assert.match(await readText(root, REPORT), / Not read: where some databases in your Notion are\. The rest of this review stands\.\n/);
  const whole = await plan(root, live(LATER), LATER);
  assert.equal(whole.json.data.quiet, false);
  assert.equal("not_read" in whole.json.data, false);
});

const line = (label: string, change: string | null, fact = false): RowLine => ({ label, proposal: `prp-${label}`, text: `${label} · x`, ...(change === null ? {} : { change: `${label} · ${change}`, fact }) });
const rowOf = (A: RowLine[], C: RowLine[] = []): Row => ({ A, C, U: [], highest: { A: 0, C: 0, U: 0 }, slots: {}, expectations: {}, moved: new Map(), queuedCarried: [], dropped: [] });
const FINISH: Finish = { field: "Brain Status", ready: "Ready", factsWait: true, row: true };
const LATE = { key: "task_overdue:notion:x", title: "Send the logo", url: "https://www.notion.so/c0000000000040008000000000000001", evidence: "due 30 Oct, 10 days late" };
const NO_PROJECT = { ...LATE, key: "task_no_project:notion:y", evidence: "no project" };

test("the one action is the first that can be finished here: never a fact in a shared space, never an item whose text is held back", () => {
  const asked: RowLine = { label: "A1", proposal: "", text: "A1 · Did this happen by 12 Nov? [Acme signs](https://www.notion.so/x) · check: ask Sam (yes / no / not yet)" };
  const fact = line("C1", "Set Lena's role to \"PM\"", true);
  const chosen = (row: Row, waiting = 0, order: Array<typeof LATE> = [], finish = FINISH) => inLanguage("en", () => oneAction(row, waiting, order, finish));
  assert.match(chosen(rowOf([asked, line("A2", "Set Harbor On Hold")], [line("C1", "Move X to Y")]), 3, [LATE]), /^A2 · Set Harbor On Hold\. In Notion, tick it below and set this row's Brain Status to Ready: .+ \*do A2 of my weekly review\*/);
  assert.match(chosen(rowOf([line("A1", null)], [fact, line("C2", "Move X to Y")])), /^C2 · Move X to Y\. /);
  assert.match(chosen(rowOf([], [fact]), 0, [], { ...FINISH, factsWait: false }), /^C1 · Set Lena's role to "PM"\. /);
  assert.match(chosen(rowOf([asked], [fact]), 3, [LATE]), /^A1 · Did this happen by 12 Nov\? .+\. Answer it now: say \*do A1 of my weekly review\*/);
  assert.equal(chosen(rowOf([], [fact]), 1, [LATE]), "the first decision that waits for you. Say *what needs my decision* in Claude Code or Codex.");
  assert.equal(chosen(rowOf([]), 0, [NO_PROJECT, LATE]), "[Send the logo](https://www.notion.so/c0000000000040008000000000000001): due 30 Oct, 10 days late. Set its new date or its status on the task in Notion.");
  assert.equal(chosen(rowOf([], [fact])), "none you have to take now; the items below can wait for your next session.");
  assert.equal(chosen(rowOf([]), 0, [NO_PROJECT]), "nothing this week.");
});

test("an item whose text is held back is in the row and is never the one action, in Actions and in Clean-up", () => {
  const attributes = { kind: "set_field", target: HARBOR, field: "status", after: "On Hold", why: "No task moved." };
  const item = (part: "A" | "C", id: string) => ({ part, key: id, because: "x", proposal: id });
  const built = (heldBack: string[]) => {
    const input = { selection: { items: [item("A", "prp-a"), item("A", "prp-b"), item("C", "prp-c")], queued: [] }, plan: { carry: [] }, cleaned: [] } as unknown as Parameters<typeof buildRow>[0];
    return inLanguage("en", () => buildRow(input, {}, ({ key }) => key, () => undefined, [], { names: () => false } as unknown as Parameters<typeof buildRow>[5], (id) => ({ held: heldBack.includes(id), rewritten: false, attributes }) as unknown as ReturnType<Parameters<typeof buildRow>[6]>));
  };
  const chosen = (heldBack: string[]) => inLanguage("en", () => oneAction(built(heldBack), 0, [], FINISH)).split(" · ")[0];
  assert.deepEqual([chosen([]), chosen(["prp-a"]), chosen(["prp-a", "prp-b"])], ["A1", "A2", "C1"]);
  assert.equal(chosen(["prp-a", "prp-b", "prp-c"]), "none you have to take now; the items below can wait for your next session.");
  const all = built(["prp-a", "prp-b", "prp-c"]);
  assert.deepEqual([...all.A, ...all.C].map(({ label, change }) => [label, change]), [["A1", undefined], ["A2", undefined], ["C1", undefined]]);
});

test("an action that moves to the next week leaves its line in the opening too, in either language", () => {
  for (const [heading, yours, clean] of [["One action for you", "Your week", "Clean-up"], ["Una acción para ti", "Tu semana", "Limpieza"]]) {
    const body = `## ${yours}\n**X:** a change.\n\n**${heading}:** A1 · Do it.\n\n**Y:** the week.\n\n**${heading === "One action for you" ? "Actions" : "Acciones"}**\n- [ ] A1 · Do it (why)\n\n## ${clean}\n- none\n`;
    const moved = movedBody(body, new Set(["A1"]), "2026-W47", 1, 0);
    assert.equal(moved.includes(`**${heading}:**`), false, moved);
    assert.ok(moved.includes("a change.\n\n**Y:** the week."), moved);
    assert.ok(movedBody(body, new Set(["A2"]), "2026-W47", 1, 0).includes(`**${heading}:** A1`));
  }
});
