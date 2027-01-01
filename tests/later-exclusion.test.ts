import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { meeting, note, project, projectPage, snapshot, world } from "./assistant-world.ts";
import { excludableDecision, INPUT } from "./exclusion-fixture.ts";
import { brain, fixtureCopy } from "./helpers.ts";
import { Notion, writtenByLine } from "./notion-page.ts";
import { brain as behindAPull } from "./pull-fixture.ts";
import { attentionTexts } from "../src/text/status.ts";
import { PHRASES } from "../src/text/words.ts";
import { configure, plan, readText, runWeek } from "./weekly-world.ts";

const NOTICE = { en: "Not shown: you excluded content from the brain after this review was written", es: "Sin mostrar: excluiste contenido del cerebro después de escribirse esta revisión" };
const REVIEW = "vw-aaaaaaa1";
const PAGE = "6c5d4e3f-2a1b-4c0d-9e8f-7a6b5c4d3e2f";
const INBOX = "a1000000-0000-4000-8000-00000000000c";
const RECORD = `_suppressions/${INPUT}.json`;
const run = async (dir: string, args: string[], now: string) => brain([...args, "--brain", dir, "--now", now, "--json"]);
const change = async (dir: string, path: string, edit: (text: string) => string) => writeFile(join(dir, path), edit(await readFile(join(dir, path), "utf8")));
const captured = (dir: string, version: 1 | 2, at: string) => change(dir, `sources/notion/2026-12-10-extract-v${version}.md`, (text) => text.replace("captured: 2026-12-10", `captured: ${at}`));

async function cleanUp(dir: string, path: string): Promise<void> {
  await change(dir, RECORD, (text) => text.replace('"active"', '"reconciled"'));
  await change(dir, path, (text) => text.split("\n").filter((line) => !line.includes("SECRET")).join("\n"));
}

const BODY = {
  en: (link: string) => `Week of 7 Dec 2026\n\n## Your week\n**In short:** Pricing was 95,000.\n\n**Highlights**\n- **Decided:** 95,000 (${link}3 Dec).\n\n**Focus first**\n1. The 95,000 offer: due.\n\n**Waiting for you:** 2 decisions wait.\n\n## Clean-up\n- Nothing to clean up this week.\n`,
  es: (link: string) => `Semana del 7 dic 2026\n\n## Tu semana\n**En pocas palabras:** El precio era 95,000.\n\n**Lo más importante**\n- **Decidido:** 95,000 (${link}3 dic).\n\n**Empieza por esto**\n1. La oferta de 95,000: vence.\n\n**Te espera a ti:** 2 decisiones te esperan.\n\n## Limpieza\n- No hay nada que limpiar esta semana.\n`,
  headingFirst: () => "## Your week\n**In short:** Pricing was 95,000.\n",
  old: () => "Week of 7 Dec 2026\n\n## What changed\n- Pricing was 95,000.\n\n## What needs your decision\n- Nothing.\n",
};

interface Case { read?: string[]; body?: keyof typeof BODY; linked?: boolean; entered?: string; excluded?: string | null; written?: string; shown: boolean }
const REST = ["src-ex1a3b4c"];
const CASES: Record<string, Case> = {
  "written from it and linking it": { read: REST, linked: true, shown: false },
  "written from it with no link": { read: REST, shown: false },
  "in Spanish": { read: REST, body: "es", shown: false },
  "a body that starts at its first heading": { read: REST, body: "headingFirst", shown: false },
  "a body from before 0.17.0": { body: "old", shown: false },
  "written from other sources": { read: [], shown: true },
  "0.23.0 and earlier, the input in the brain before it": { shown: false },
  "0.23.0 and earlier, an unrelated input that came in after it": { entered: "2026-12-09T10:00:00Z", shown: true },
  "0.23.0 and earlier, written after the exclusion": { written: "2026-12-11T08:00:00Z", shown: true },
  "a recorded source that is gone": { read: ["src-zzzzzzz9"], shown: false },
  "written after the exclusion": { read: REST, written: "2026-12-11T08:00:00Z", shown: true },
  "written in the exclusion's own second": { read: REST, written: "2026-12-10T10:00:00Z", shown: false },
  "an exclusion with a time that can't be read": { read: REST, written: "2026-12-11T08:00:00Z", excluded: "2026-12-10", shown: false },
  "left out at the first intake": { read: REST, excluded: null, shown: true },
};

for (const [name, given] of Object.entries(CASES)) test(`a weekly review and an exclusion (CC-726): ${name}`, async (context) => {
  const dir = await fixtureCopy(context);
  const { note: decision, exclude } = await excludableDecision(dir, "mtg-8c4n2p7w", "prj-9x4t1b7e");
  await configure(dir, (config) => { config.notion.databases.inbox = INBOX; });
  await mkdir(join(dir, "reports"), { recursive: true });
  const body = BODY[given.body ?? "en"](given.linked === true ? `[Pricing call](../${decision.path}), ` : "");
  await writeFile(join(dir, "reports/2026-12-07-weekly-review.md"), `---\nid: ${REVIEW}\ntype: view\ntitle: Weekly review\nview_kind: weekly_review\nweek: 2026-W50\nwindow: {from: 2026-11-30T08:00:00Z, to: 2026-12-07T08:00:00Z}\ncoverage: complete\nomitted: {clusters: 0, correction_targets: 0}\ncounts: {actions: 0, doubtful: 0, cleaned: 0, targets: 0, queued: 0}\ngenerated_from: [${given.linked === true ? decision.id : ""}]\n${given.read === undefined ? "" : `sources_read: [${given.read.join(", ")}]\n`}generated_at: ${given.written ?? "2026-12-07T08:00:00Z"}\ncreated: 2026-12-07\nupdated: 2026-12-07\n---\n\n${body}`);
  if (given.excluded !== null) await exclude();
  await captured(dir, 1, given.entered ?? "2026-12-05T10:00:00Z");
  if (given.excluded !== null) await captured(dir, 2, given.excluded ?? "2026-12-10T10:00:00Z");
  for (const cleaned of given.excluded === null ? [false] : [false, true]) {
    if (cleaned) await cleanUp(dir, decision.path);
    const row = (await run(dir, ["sync", "render", "--preview", "--ids", REVIEW], "2026-12-12T09:00:00Z")).json.data.items[0].body as string;
    const read = await brain(["query", "--read", REVIEW, "--brain", dir, "--json"]);
    const when = cleaned ? "after the cleanup" : "before the cleanup";
    assert.equal(row.includes("95,000"), given.shown, `${when}, in Notion:\n${row}`);
    assert.equal(read.stdout.includes("95,000"), given.shown, `${when}, in an answer`);
    if (given.shown) continue;
    assert.equal(read.json.data.notes[0].status, "withheld");
    assert.ok(row.includes(NOTICE[given.body === "es" ? "es" : "en"]), row);
    if (given.body === undefined) assert.equal(row.replace(/^Not shown: .*$/m, "<notice>"), "Week of 7 Dec 2026\n\n## Your week\n<notice>\n\n**Waiting for you:** 2 decisions wait.\n\n## Clean-up\n- Nothing to clean up this week.\n");
    if (given.body === "old") assert.ok(row.endsWith("## What needs your decision\n- Nothing.\n"), row);
  }
});

const NOW = "2026-12-10T12:00:00Z";
const AFTER = "2026-12-11T12:00:00Z";
let files = 0;
async function given(dir: string, value: unknown): Promise<string> {
  const path = join(dir, "..", `later-${files += 1}.json`);
  await writeFile(path, JSON.stringify(value));
  return path;
}
async function record(dir: string, id: string, published: unknown, at: string, page = PAGE): Promise<void> {
  const recorded = await run(dir, ["sync", "record", "--input", await given(dir, { records: [{ id, notion: page, synced_at: at, published }] })], at);
  assert.equal(recorded.code, 0, recorded.stdout);
}
const publishable = async (dir: string, at: string, ...args: string[]) => (await behindAPull(["sync", "render", ...args, "--brain", dir, "--now", at, "--json"])).json.data;
const oldText = async (dir: string) => (await run(dir, ["status"], AFTER)).json.data.attention.warnings.filter((warning: { key: string }) => warning.key === "old-text-in-notion").map((warning: { message: string }) => warning.message);

const waiting = async (dir: string) => (await run(dir, ["status"], AFTER)).json.data.old_text_in_notion;

async function week(context: TestContext, language: "en" | "es" = "en") {
  const dir = await world(context, [
    meeting("mtg-4k8m2q7t", "Harbor sync", "2026-12-08"),
    project("prj-aaaaaaa1", "Acme website", "", { area: undefined, notion: projectPage(1), notion_fields: { status: "Active" } }),
    note({ id: "per-3h8w2n6c", type: "person", title: "Lena Hart", aliases: ["Lena", "Lena"] }),
    note({ id: "per-8d4f2j6k", type: "person", title: "Ivo Brand", aliases: ["Ivo", "Ivo"] }),
  ]);
  await configure(dir, (config) => {
    config.notion.databases = { ...config.notion.databases, inbox: INBOX };
    config.notion.language = language;
    config.settings = { ...config.settings, publish: "auto", language, cleanup: { auto: "off" } };
  });
  await mkdir(join(dir, "sources/notion"), { recursive: true });
  const { note: decision, exclude } = await excludableDecision(dir, "mtg-4k8m2q7t", "prj-aaaaaaa1");
  await captured(dir, 1, "2026-12-09T10:00:00Z");
  const written = await runWeek(dir, snapshot({ as_of: NOW }), NOW, { prose: () => ({ in_short: "Pricing was 95,000.", highlights: ["- Nothing new this week."], focus_first: ["- No overdue, stalled or blocked work."] }) });
  assert.equal(written.record?.code, 0, written.record?.stdout);
  const id = written.record!.json.data.id as string;
  const first = (await publishable(dir, NOW, "--ids", id)).items[0];
  assert.match(first.body, /95,000/);
  assert.match(first.published["@content"], /^sha256:/);
  await record(dir, id, first.published, NOW);
  return { dir, id, decision, path: written.record!.json.data.path as string, exclude: async () => { await exclude(); await captured(dir, 2, "2026-12-11T10:00:00Z"); } };
}

test("a published review and an exclusion after it (CC-726): the ids are recorded, the ticks stay, the status says it until the notice is out, and the week can be written again", async (context) => {
  const { dir, id, decision, path, exclude } = await week(context);
  const { sources_read } = parseFrontmatter(await readText(dir, path)).attributes as { sources_read: string[] };
  assert.ok(sources_read.includes("src-ex1a3b4c"), "the source of a note the plan handed over, though the text links none");
  assert.ok(sources_read.every((source) => /^(?:src|mtg)-[0-9a-z]{8}$/.test(source)), "ids, never text");
  assert.deepEqual(await oldText(dir), []);

  await exclude();
  await cleanUp(dir, decision.path);
  assert.deepEqual(await oldText(dir), ['1 page in Notion may still show text you excluded: say "publish the brain" to put a notice in its place, or clear that text in Notion yourself if your agent says it can\'t. Your ticks and notes stay.']);
  const blind = (await run(dir, ["sync", "render", "--preview", "--changed"], AFTER)).json.data;
  assert.deepEqual(blind.skipped.filter((item: { id: string }) => item.id === id), [{ id, reason: "ROW_STATE_REQUIRED", withheld: true }]);
  const rows = await given(dir, { page: PAGE, items: [{ label: "C1", ticked: true, note: "" }, { label: "C2", ticked: false, note: "keep both" }] });
  const render = async (at = AFTER) => (await publishable(dir, at, "--ids", id, "--row-state", rows)).items[0];
  const keeps = (body: string) => {
    assert.ok(body.includes(NOTICE.en) && !body.includes("95,000"), body);
    assert.match(body, /^- \[x\] C1 · /m);
    assert.match(body, /^- \[ \] C2 · [^\n]+\n(?:\t[^\n]*\n)*\tYour note: keep both$/m);
    assert.match(body, /^\*\*For you to tick\*\*$/m);
  };
  const item = await render();
  keeps(item.body);
  assert.equal(item.action, "update");

  const state = await readText(dir, "_weekly/state.json");
  await change(dir, "_weekly/state.json", (text) => JSON.stringify({ ...JSON.parse(text), weeks: {} }));
  assert.equal((await run(dir, ["sync", "render", "--preview", "--changed"], AFTER)).json.data.skipped.find((entry: { id: string }) => entry.id === id)?.reason, "ROW_STATE_REQUIRED", "a week the state no longer keeps");
  keeps((await render()).body);
  await writeFile(join(dir, "_weekly/state.json"), state);

  await record(dir, id, item.published, AFTER);
  assert.deepEqual(await oldText(dir), [], "nothing once the notice is out");
  assert.match(await readText(dir, path), /95,000/, "the file in Git isn't changed");

  assert.equal((await plan(dir, snapshot({ as_of: AFTER }), AFTER)).json.data.quiet, false);
  const again = await runWeek(dir, snapshot({ as_of: AFTER }), AFTER);
  assert.equal(again.record?.json.data.id, id);
  const rewritten = (await render("2026-12-11T13:00:00Z")).body as string;
  assert.ok(!rewritten.includes(NOTICE.en) && !rewritten.includes("95,000"), rewritten);
});

test("a week run again after an exclusion, before the notice went out, is written whole once: a typed line may repeat what was excluded (CC-769)", async (context) => {
  const { dir, id, path, exclude } = await week(context);
  await exclude();
  await runWeek(dir, snapshot({ as_of: AFTER }), AFTER);
  const held = async () => (parseFrontmatter(await readText(dir, path)).attributes as { notion_published: Record<string, unknown> }).notion_published["@row_text"];
  assert.equal(await held(), "excluded");
  const refused = await run(dir, ["sync", "brief", id], AFTER);
  assert.deepEqual([refused.json.ok, refused.json.error.code], [false, "USAGE"]);
  const rows = await given(dir, { page: PAGE, items: [{ label: "C1", ticked: true, note: "" }] });
  const [item] = (await publishable(dir, AFTER, "--ids", id, "--row-state", rows)).items;
  assert.ok(typeof item.body === "string" && !item.body.includes("95,000"));
  await record(dir, id, item.published, AFTER);
  assert.match(String(await held()), /^sha256:/);
});

test("a tick's line that names a note excluded after the row was published leaves the row, while the rest of the review is still shown (CC-747)", async (context) => {
  const { dir, id, decision, path, exclude } = await week(context);
  await change(dir, path, (text) => text.replace(/^sources_read: .*(?:\n +.*)*$/m, "sources_read: []").replace(/^generated_from: .*$/m, "generated_from: []").replace(/^\*\*One change you know:\*\* .*\n\n/m, "").replace("Pricing was 95,000.", "A quiet week.").replace(/^(- \[ \] C1 · ).*?( · \[)/m, "$1Fix the price of 95,000$2"));
  const link = /^- \[ \] C1 · Fix the price of 95,000.*\]\(\.\.\/(_proposals\/[^)]+)\)/m.exec(await readText(dir, path))![1]!;
  await change(dir, link, (text) => text.replace(/^target: .*$/m, `target: ${decision.id}`));
  const rows = await given(dir, { page: PAGE, items: [{ label: "C1", ticked: true, note: "" }, { label: "C2", ticked: false, note: "keep both" }] });
  const render = async (at: string) => (await publishable(dir, at, "--ids", id, "--row-state", rows)).items[0];
  assert.equal((await render(AFTER)).by_line, true);
  const notion = new Notion(PAGE);
  await writtenByLine(dir, id, notion, AFTER);
  assert.match(notion.text(PAGE).join("\n"), /C1 · Fix the price of 95,000/);
  assert.equal(await render("2026-12-11T13:00:00Z"), undefined, "nothing to write while nothing changed");

  await exclude();
  const item = await render("2026-12-11T14:00:00Z");
  assert.equal(typeof item?.body, "string", "the whole row is written again: no line of it can be left as it was");
  assert.ok(!item.body.includes("95,000") && !item.body.includes(NOTICE.en) && item.body.includes("A quiet week."), item.body);
  assert.match(item.body, /^- \[x\] C1 · /m);
  assert.match(item.body, /\tYour note: keep both$/m);
  assert.equal(item.published["@row_text"], null, "and the next publish doesn't take it for the report as sent");
});

const NOTE_LINE = { en: "Your note", es: "Tu nota" };
for (const language of ["en", "es"] as const) test(`a catch-up with no Ready row reads in the status which row to replace, and the row it writes keeps ticks and notes (CC-726): ${language}`, async (context) => {
  const { dir, id, exclude } = await week(context, language);
  assert.deepEqual(await waiting(dir), [], "nothing withheld: no page to read, and nothing waits");

  await exclude();
  const [found, ...others] = await waiting(dir);
  assert.deepEqual([found, others], [{ id, kind: "weekly", page: PAGE }, []]);
  const inputs = (await run(dir, ["inputs", "list", "--unattended"], AFTER)).json.data;
  assert.deepEqual(inputs.open, [], "no input waits: the row is the run's only work");

  const read = await given(dir, { page: found.page, items: [{ label: "C1", ticked: true, note: "" }, { label: "C2", ticked: false, note: "keep both" }] });
  const { items: [row] } = await publishable(dir, AFTER, "--ids", found.id, "--row-state", read);
  assert.equal(row.action, "update");
  assert.equal(row.page_id, found.page);
  assert.ok(row.body.includes(NOTICE[language]) && !row.body.includes("95,000"), row.body);
  assert.match(row.body, /^- \[x\] C1 · /m);
  assert.match(row.body, new RegExp(`^- \\[ \\] C2 · [^\\n]+\\n(?:\\t[^\\n]*\\n)*\\t${NOTE_LINE[language]}: keep both$`, "m"));
  assert.deepEqual(await waiting(dir), [found], "it waits until the write is recorded");

  await record(dir, found.id, row.published, AFTER);
  assert.deepEqual(await waiting(dir), [], "the next catch-up has nothing to do");
});

test("the catch-up's own pages count the status's list as waiting work, attended and unattended (CC-726)", async () => {
  const page = (path: string) => readFile(new URL(`../brain/brain-catch-up/${path}`, import.meta.url), "utf8");
  const line = (text: string, start: RegExp) => text.split("\n").find((one) => start.test(one)) ?? "";
  const skill = await page("SKILL.md");
  for (const start of [/^\| \[references\/weekly-ticks\.md\]/, /^1\. \*\*Status\.\*\*/, /^When nothing blocks/, /^ +1c\. \*\*Weekly rows:\*\*/]) assert.match(line(skill, start), /`old_text_in_notion`/, String(start));
  const stop = line(await page("references/unattended.md"), /^1\. \*\*Nothing waiting and nothing failed: stop\.\*\*/);
  assert.match(stop, /So is a page in `brain status`'s `old_text_in_notion`, with `publish: auto` and `notion_token\.path` `agent`/);
  assert.match(stop, /With `notion_token\.path` `program`, only one of `kind` `area` is, which the program writes in step 6: a `weekly` and a `report` there are written whole, so they wait for a session/);
  assert.match(await page("references/weekly-ticks.md"), /each `weekly` in `brain status`'s `old_text_in_notion`, Ready or not/);
});

test("an item whose proposal can't be found isn't shown in a review older than an exclusion, and its tick stays (CC-726)", async (context) => {
  const { dir, id, path, exclude } = await week(context);
  await change(dir, path, (text) => text.replace("**Waiting for you:**", "**Actions**\n- [ ] A7 · Send the 95,000 offer (agreed)\n\n**Waiting for you:**"));
  await exclude();
  const rows = await given(dir, { page: PAGE, items: [{ label: "A7", ticked: true, note: "done" }] });
  const { body } = (await run(dir, ["sync", "render", "--preview", "--ids", id, "--row-state", rows], AFTER)).json.data.items[0];
  assert.match(body, /^\*\*Actions\*\*\n- \[x\] A7 · not shown: this item's text may repeat something you excluded\n\tYour note: done$/m);
  assert.ok(!body.includes("95,000"), body);
});

test("a rerun of an unchanged week is quiet, and isn't once something it was written from is excluded (CC-726)", async (context) => {
  const { dir, exclude } = await week(context);
  const quiet = async () => (await plan(dir, snapshot({ as_of: AFTER }), AFTER)).json.data;
  const hash = (await quiet()).input_hash as string;
  await change(dir, "_weekly/state.json", (text) => { const state = JSON.parse(text); state.weeks["2026-W50"].input_hash = hash; return JSON.stringify(state); });
  assert.equal((await quiet()).quiet, true);
  await exclude();
  const after = (await quiet()).input_hash as string;
  await change(dir, "_weekly/state.json", (text) => { const state = JSON.parse(text); state.weeks["2026-W50"].input_hash = after; return JSON.stringify(state); });
  assert.equal((await quiet()).quiet, false, "the same inputs, and a report to write again");
});

test("an Area's read written before an exclusion is left out of the Area's page and of answers, and is written again (CC-726)", async (context) => {
  const dir = await fixtureCopy(context);
  const { note: decision, exclude } = await excludableDecision(dir, "mtg-8c4n2p7w", "prj-9x4t1b7e");
  await captured(dir, 1, "2026-12-09T10:00:00Z");
  const AREA = "area-2m7c4h8n";
  const PATH = "areas/briefs/clients.read.md";
  const brief = async (highlight: string, now: string) => {
    const made = await run(dir, ["area", "brief", AREA, "--input", await given(dir, { highlights: [highlight], recommendation: null }), "--by", "session"], now);
    assert.equal(made.code, 0, made.stdout);
    return made.json.data;
  };
  await brief("Pricing was 95,000.", NOW);
  assert.ok((parseFrontmatter(await readText(dir, PATH)).attributes.sources_read as string[]).includes("src-ex1a3b4c"));
  const page = async () => JSON.stringify((await run(dir, ["sync", "render", "--preview", "--ids", AREA], AFTER)).json.data.items);
  const read = parseFrontmatter(await readText(dir, PATH)).attributes.id as string;
  const answer = async () => (await brain(["query", "--read", read, "--brain", dir, "--json"])).stdout;
  assert.match(await page(), /95,000/);
  assert.match(await answer(), /95,000/);
  const areaPage = (await publishable(dir, NOW, "--ids", AREA)).items[0];
  const notion = parseFrontmatter(await readText(dir, "areas/clients.md")).attributes.notion as string;
  await record(dir, AREA, areaPage.published, NOW, notion);
  assert.deepEqual(await waiting(dir), []);
  await exclude();
  await captured(dir, 2, "2026-12-11T10:00:00Z");
  for (const cleaned of [false, true]) {
    if (cleaned) await cleanUp(dir, decision.path);
    assert.doesNotMatch(await page(), /95,000/);
    assert.match(await page(), /Area brain brief/, "the Area's own lines stay");
    assert.doesNotMatch(await answer(), /95,000/);
    assert.deepEqual(await waiting(dir), [{ id: AREA, kind: "area", page: notion }]);
  }
  assert.equal((await run(dir, ["area", "read", AREA], AFTER)).json.data.changed, true);
  assert.equal((await brief("Launch moved.", AFTER)).unchanged, false);
  assert.match(await page(), /Launch moved\./);
});

test("the status line of the old text names a phrase that brings brain-sync up, in both languages (CC-726)", async () => {
  const { en, es } = PHRASES.publish_the_brain;
  assert.equal(attentionTexts.all.es.old_text(1), `1 página de Notion aún puede mostrar texto que excluiste: di «${es}» para poner un aviso en su lugar, o borra tú ese texto en Notion si tu agente te dice que no puede. Tus marcas y tus notas se quedan.`);
  assert.match(attentionTexts.all.es.old_text(3), /^3 páginas de Notion aún pueden mostrar /);
  assert.match(attentionTexts.all.en.old_text(3), /^3 pages in Notion may still show /);
  const skill = await readFile(new URL("../brain/brain-sync/SKILL.md", import.meta.url), "utf8");
  assert.ok(/^description: (.*)$/m.exec(skill)![1]!.includes(`"${en}" («${es}»)`));
});
