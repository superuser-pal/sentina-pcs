import assert from "node:assert/strict";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { openBrain } from "../src/lib/brain.ts";
import { serializeNewFile } from "../src/lib/frontmatter.ts";
import { textOfReply } from "../src/lib/page-text.ts";
import { publishedContentHash, renderedContent } from "../src/lib/sync.ts";
import { gitBodyOf, textHash } from "../src/lib/wording.ts";
import { marksBeforeWriting } from "../src/lib/wording-candidates.ts";
import { Workspace } from "../src/lib/workspace.ts";
import { firstListWorld, type FirstListWorld } from "./first-list-world.ts";
import { seeded } from "./notion-page.ts";

type Origin = "promoted" | "workflow" | "whole" | "part" | "learned" | "session";
type Json = Record<string, any>;

const minute = (n: number): string => new Date(Date.parse("2027-01-08T10:00:00Z") + n * 60_000).toISOString().replace(".000Z", "Z");
const pageId = (n: number): string => `f0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const PATH = (n: number): string => `knowledge/references/doc-${n}.md`;
const ID = (n: number): string => `ref-${String(n).repeat(8)}`;
const BODY = "The kiln is shared.\n\n- Book it\n- Fire it\n\nThe end.\n";

async function library(context: TestContext, language: "en" | "es" = "en") {
  const world = await firstListWorld(context, { language });
  const area = await world.note({ type: "area", title: "Studio", frontmatter: { summary: "The studio" } });
  const source = await world.note({ type: "source", title: "A file", frontmatter: { source_key: "agent:claude-code/2027-01-01-a-file", kind: "note" }, body: "Something.\n" });
  const decision = await world.note({ type: "decision", title: "Share the kiln", frontmatter: { area: area.id, date: "2027-01-01", assessment: "accepted", summary: "The kiln is shared", sources: [source.id] }, body: "The kiln is shared.\n" });
  return library2(world, area.id, source.id, decision.id);
}

function library2(world: FirstListWorld, area: string, source: string, decision: string) {
  const pages = new Map<number, { text: string; edited: string; block?: boolean; toggle?: boolean }>();
  const read = (n: number): Promise<string> => readFile(join(world.dir, PATH(n)), "utf8");
  const open = async (): Promise<Workspace> => Workspace.open(await openBrain({ brainFlag: world.dir, env: {} }));
  const save = async (n: number, change: (attributes: Json) => void, body?: string): Promise<void> => {
    const workspace = await open();
    const note = workspace.get(ID(n))!;
    const doc = workspace.edit(note);
    change(doc.attributes);
    if (body !== undefined) doc.body = `\n${body}`;
    workspace.save(note.path, doc);
    await workspace.commit();
  };
  const publish = async (n: number, when: string, text?: string): Promise<void> => {
    const workspace = await open();
    const note = workspace.get(ID(n))!;
    const wording = ["promoted", "workflow"].includes(String(note.attributes.origin));
    const shown = text ?? `${renderedContent(note, workspace).body!.trim()}\n`;
    pages.set(n, { text: shown, edited: when });
    const own = textHash(gitBodyOf(note));
    await save(n, (attributes) => {
      attributes.last_synced = when;
      attributes.notion_published = { ...attributes.notion_published, "@content": publishedContentHash(note, workspace), ...(wording ? { "@notion_body": textHash(shown), "@git_body": own } : {}) };
    });
    world.commit("published");
  };
  const make = async (n: number, title: string, origin: Origin, body = BODY): Promise<void> => {
    const path = join(world.dir, PATH(n));
    await mkdir(dirname(path), { recursive: true });
    const more = origin === "promoted" ? { promoted_from: decision } : origin === "workflow" ? { workflow: { id: "wf-11111111", artifact: "art-11111111" } } : {};
    await writeFile(path, serializeNewFile({ id: ID(n), type: "reference", title, summary: title, lifecycle: "reviewed", area, origin, sources: [source], created: "2027-01-01", updated: "2027-01-01", notion: pageId(n), ...more } as never, body));
    world.commit("made");
    await publish(n, minute(0));
  };
  const type = (n: number, line: string, after: string | null, when: string): void => {
    const page = pages.get(n)!;
    page.text = after === null ? `${line}\n\n${page.text}` : page.text.replace(`${after}\n`, `${after}\n${after.startsWith("- ") && line.startsWith("- ") ? "" : "\n"}${line}\n`);
    page.edited = when;
  };
  const snapshot = (now: string): Promise<string> => world.snapshot([...pages].map(([n, page]) => ({
    database: "documents", page_id: pageId(n), last_edited: page.edited, properties: { "Brain ID": ID(n) },
    wording: { accepted: false, accepted_at: null, page_edited_at: page.edited, body_markdown: page.block === true ? null : page.text, unconvertible: page.block === true, pending_revision: page.toggle === true, pending_refresh: false },
  }) as never), now);
  const list = async (now: string): Promise<Json> => world.ok(["sync", "added", "--input", await snapshot(now)], now);
  const answer = async (now: string, given: Json, id?: string): Promise<Json> => {
    const input = await snapshot(now);
    const shown = id ?? (await world.ok(["sync", "added", "--input", input], now)).list;
    return world.ok(["sync", "added", "--input", input, "--answers", await world.file({ list: shown, ...given })], now);
  };
  const before = async (n: number, now: string, more: Json = {}): Promise<Json> => world.ok(["sync", "added", "--page", await world.file({ note: ID(n), page_edited_at: pages.get(n)!.edited, markdown: pages.get(n)!.text.replaceAll("\n  - ", "\n\t- "), whole: true, ...more })], now);
  const published = async (n: number): Promise<Json> => (await open()).get(ID(n))!.attributes.notion_published as Json;
  const watched = async (n: number): Promise<Json> => (await world.ok(["sync", "wording"])).watched.find((item: Json) => item.id === ID(n));
  return { world, area, source, pages, read, open, save, publish, make, type, snapshot, list, answer, before, published, watched, bodyOf: async (n: number) => gitBodyOf((await open()).get(ID(n))!) };
}

test("three documents are one question; a no and a yes are kept; a later addition is asked about alone", async (context) => {
  const lib = await library(context);
  await lib.make(1, "Atlas brief", "promoted");
  await lib.make(2, "Hiring plan", "learned");
  await lib.make(3, "Kiln notes", "whole");
  await lib.make(4, "Untouched", "part");
  assert.equal((await lib.list(minute(5))).text, "");
  lib.type(1, "The launch moves to March.", "The kiln is shared.", minute(10));
  lib.type(1, "And one more.", "The launch moves to March.", minute(10));
  lib.type(2, "- Ask Lena", "- Fire it", minute(10));
  lib.type(3, "Mine first.", null, minute(10));
  const before = await lib.bodyOf(1);
  const shown = await lib.list(minute(15));
  assert.equal(shown.text, [
    "You added text to 3 documents that are already in your brain:", "a) Atlas brief, 2 lines: \"The launch moves to March.\"", "b) Hiring plan, 1 line: \"Ask Lena\"", "c) Kiln notes, 1 line: \"Mine first.\"", "",
    "Shall I take it in? (yes / no / which ones) With \"no\" it stays in your Notion and I won't ask about it again.",
  ].join("\n"));
  assert.equal(await lib.bodyOf(1), before);
  assert.equal((await lib.list(minute(16))).list, shown.list);

  const done = await lib.answer(minute(17), { take: ["a", "c"], leave: ["b"] }, shown.list);
  assert.equal(done.text, "Taken in: the text you added to Atlas brief and Kiln notes.\nIt stays only in your Notion: Hiring plan.");
  assert.equal(await lib.bodyOf(1), "The kiln is shared.\n\nThe launch moves to March.\n\nAnd one more.\n\n- Book it\n- Fire it\n\nThe end.\n");
  assert.equal(await lib.bodyOf(3), BODY);
  const source = (await lib.open()).get(done.taken[1].source)!;
  assert.equal(gitBodyOf(source), "Mine first.\n");
  assert.equal(source.attributes.kind, "note");
  assert.equal(source.attributes.area, lib.area);
  assert.equal((await lib.list(minute(18))).text, "");
  assert.deepEqual(await lib.world.lint(), []);

  lib.type(2, "- Ask Tom", "- Ask Lena", minute(30));
  const later = await lib.list(minute(31));
  assert.deepEqual(later.items.map((item: Json) => [item.title, item.lines]), [["Hiring plan", ["- Ask Tom"]]]);
  const marks = JSON.stringify(await lib.published(2));
  for (const word of ["Lena", "Tom", "Ask"]) assert.equal(marks.includes(word), false);
  assert.match((await lib.published(2))["@asked_text"], /^[0-9a-f]{12}$/);
});

test("the whole flow in Spanish", async (context) => {
  const lib = await library(context, "es");
  await lib.make(1, "Resumen de Atlas", "promoted");
  lib.type(1, "El lanzamiento pasa a marzo.", "The kiln is shared.", minute(10));
  lib.pages.get(1)!.text = lib.pages.get(1)!.text.replace("The end.", "El final.");
  const shown = await lib.list(minute(15));
  assert.equal(shown.text, "Agregaste texto a 1 documento que ya está en tu cerebro:\na) Resumen de Atlas, 1 línea: «El lanzamiento pasa a marzo.»\n\nResumen de Atlas también es distinto de tu cerebro en otras líneas. Para traer la página entera como está, di «guarda este documento en el cerebro».\n\n¿Lo tomo? (sí / no / cuáles) Con «no» se queda en tu Notion y no te vuelvo a preguntar por él.");
  assert.equal((await lib.answer(minute(16), { take: ["a"] }, shown.list)).text, "Entró el texto que agregaste a Resumen de Atlas.");
  assert.equal((await lib.bodyOf(1)).includes("The end."), true);
});

test("a list that changed takes nothing in and is shown again", async (context) => {
  const lib = await library(context);
  await lib.make(1, "Atlas brief", "promoted");
  lib.type(1, "One.", "The kiln is shared.", minute(10));
  const shown = await lib.list(minute(15));
  lib.type(1, "Two.", "One.", minute(16));
  const run = await lib.world.run(["sync", "added", "--input", await lib.snapshot(minute(17)), "--answers", await lib.world.file({ list: shown.list, take: ["a"] })], minute(17));
  assert.equal(run.code, 1);
  assert.equal(run.json.data.other_list, true);
  assert.match(run.json.data.text, /^I took nothing in this time: that list isn't the one that waits now\. What an earlier answer took in is already in your brain\. This is the list now:\n\nYou added text to 1 document/);
  assert.equal(await lib.bodyOf(1), BODY);
  const unknown = await lib.world.run(["sync", "added", "--input", await lib.snapshot(minute(17)), "--answers", await lib.world.file({ list: run.json.data.list, take: ["b"] })], minute(17));
  assert.equal(unknown.json.error.code, "INPUT_INVALID");
});

test("nobody there: nothing is compared, the answer is refused, and the question comes at the next session, also after a publish", async (context) => {
  const lib = await library(context);
  await lib.make(1, "Kiln notes", "whole");
  lib.type(1, "Mine.", "The kiln is shared.", minute(10));
  const input = await lib.snapshot(minute(15));
  const inJob = async (args: string[]): Promise<Json> => {
    const out: string[] = [];
    await runCli([...args, "--brain", lib.world.dir, "--now", minute(15), "--json"], { io: { stdout: { write: (text) => out.push(String(text)) }, stderr: { write: () => true } }, env: { UB_RUN_JOB: "catch-up" }, homeDirectory: lib.world.parent });
    return JSON.parse(out.join(""));
  };
  const run = (await inJob(["sync", "added", "--input", input])).data;
  assert.deepEqual([run.text, run.items, run.waits], ["", [], 1]);
  assert.equal((await inJob(["sync", "added", "--input", input, "--answers", await lib.world.file({ list: "x" })])).error.code, "NOT_IN_A_JOB");
  await lib.save(1, (attributes) => { attributes.last_synced = minute(20); });
  lib.pages.get(1)!.edited = minute(20);
  assert.equal((await lib.watched(1)).waits, true);
  const shown = await lib.list(minute(30));
  assert.deepEqual(shown.items[0].lines, ["Mine."]);
  await lib.save(1, (attributes) => { attributes.last_synced = minute(35); });
  assert.equal((await lib.watched(1)).waits, true, "an unanswered question outlives a publish");
  await lib.answer(minute(40), { leave: ["a"] });
  assert.equal((await lib.watched(1)).waits, false);
});

test("a line typed before the brain publishes that page again is asked about at the next catch-up, with no later edit", async (context) => {
  const lib = await library(context);
  await lib.make(1, "Kiln notes", "whole");
  await lib.make(2, "Atlas brief", "promoted");
  for (const seen of [false, true]) {
    const at = seen ? 40 : 10;
    if (seen) { await lib.answer(minute(35), { leave: ["a", "b"] }); assert.equal((await lib.list(minute(36))).text, ""); }
    for (const n of [1, 2]) {
      lib.type(n, `Mine ${at}.`, "The kiln is shared.", minute(at));
      const { attributes: { notion_published: published } } = (await lib.open()).get(ID(n))!;
      const looked = marksBeforeWriting((await lib.open()).get(ID(n)), minute(at));
      assert.deepEqual(looked, { "@text_waits": minute(at) });
      await lib.save(n, (attributes) => { attributes.last_synced = minute(at + 10); attributes.notion_published = { ...published as Json, ...looked }; });
      lib.pages.get(n)!.edited = minute(at + 10);
    }
    assert.deepEqual((await lib.list(minute(at + 20))).items.map((item: Json) => item.lines), [[`Mine ${at}.`], [`Mine ${at}.`]]);
  }
  await lib.answer(minute(61), { leave: ["a", "b"] });
  assert.equal((await lib.list(minute(62))).text, "");
});

test("a page whose record is of another version is settled when it holds an earlier text whole, and is named once when it holds more", async (context) => {
  const lib = await library(context);
  await lib.make(1, "Kiln notes", "whole");
  await lib.save(1, (attributes) => { attributes.notion_published["@content"] = "sha256:other"; }, BODY.replace("The end.", "A new end."));
  assert.equal((await lib.list(minute(5))).waits, 0);
  assert.equal((await lib.watched(1)).waits, false);
  assert.equal((await lib.before(1, minute(5), { comments: "none" })).do, "replace");
  lib.type(1, "Mine.", "The kiln is shared.", minute(10));
  assert.deepEqual((await lib.list(minute(15))).unread.map((item: Json) => item.reason), ["text"]);
  assert.equal((await lib.list(minute(16))).text, "");
  const reply = await lib.before(1, minute(16), { comments: "none" });
  assert.deepEqual([reply.do, reply.lines], ["write", ["Mine."]]);
});

test("a page that can't be compared is said once, and again only when it is edited later", async (context) => {
  const lib = await library(context);
  await lib.make(1, "Atlas brief", "promoted");
  Object.assign(lib.pages.get(1)!, { block: true, edited: minute(10) });
  assert.equal((await lib.list(minute(15))).text, "I can't compare Atlas brief: it holds a table, an image, a file, a bookmark or another block that isn't text.");
  assert.equal((await lib.list(minute(16))).text, "");
  lib.pages.get(1)!.edited = minute(20);
  assert.equal((await lib.list(minute(25))).unread[0].reason, "block");
  await lib.make(2, "Kiln notes", "learned");
  lib.pages.get(2)!.text = BODY.replace("The kiln is shared.", "One.\n\nTwo.");
  lib.pages.get(2)!.edited = minute(26);
  assert.equal((await lib.list(minute(27))).text, "I can't tell what is new in Kiln notes: parts of its text are different there.");
  assert.equal((await lib.list(minute(28))).text, "");
});

test("a changed or deleted line, a session document, a proposal on the page and an unedited page ask nothing", async (context) => {
  const lib = await library(context);
  await lib.make(1, "Atlas brief", "promoted");
  await lib.make(2, "A session", "session");
  await lib.make(3, "Kiln notes", "whole");
  await lib.make(4, "Workflow", "workflow");
  lib.pages.get(1)!.text = BODY.replace("The end.", "The very end.");
  lib.pages.get(1)!.edited = minute(10);
  lib.type(2, "Mine.", "The end.", minute(10));
  assert.equal((await lib.list(minute(5))).text, "");
  lib.pages.get(3)!.text = `${lib.pages.get(3)!.text}\nNotion's own.\n`;
  lib.type(4, "Mine.", "The end.", minute(10));
  lib.pages.get(4)!.toggle = true;
  const shown = await lib.list(minute(15));
  assert.deepEqual([shown.text, shown.items, shown.unread], ["", [], []]);
});

test("the brain's text changed too: a yes keeps both, and nothing of the brain's is taken for the user's", async (context) => {
  const lib = await library(context);
  await lib.make(1, "Atlas brief", "promoted");
  lib.type(1, "Mine.", "The kiln is shared.", minute(10));
  await lib.save(1, () => {}, "The kiln is shared.\n\n- Book it early\n- Fire it\n\nA new end.\n");
  const shown = await lib.list(minute(15));
  assert.deepEqual(shown.items[0].lines, ["Mine."]);
  await lib.answer(minute(16), { take: ["a"] }, shown.list);
  assert.equal(await lib.bodyOf(1), "The kiln is shared.\n\nMine.\n\n- Book it early\n- Fire it\n\nA new end.\n");
  assert.equal((await lib.list(minute(17))).text, "");
});

for (const [language, all, some] of [
  ["en", "I took nothing in this time: nothing of that list waits any more. What an earlier answer took in is already in your brain.", "I took nothing in this time: that list isn't the one that waits now. What an earlier answer took in is already in your brain. This is the list now:\n\nYou added text to 1 document"],
  ["es", "Esta vez no tomé nada: de esa lista ya no espera nada. Lo que tomó una respuesta anterior ya está en tu cerebro.", "Esta vez no tomé nada: esa lista ya no es la que espera. Lo que tomó una respuesta anterior ya está en tu cerebro. Esta es la lista ahora:\n\nAgregaste texto a 1 documento"],
] as const) test(`an answer given again after a cut never denies what came in, ${language} (CC-811)`, async (context) => {
  const lib = await library(context, language);
  await lib.make(1, "Atlas brief", "promoted");
  await lib.make(2, "Kiln notes", "promoted");
  lib.type(1, "Mine one.", "The kiln is shared.", minute(10));
  lib.type(2, "Mine two.", "The kiln is shared.", minute(10));
  const input = await lib.snapshot(minute(15));
  const { list } = await lib.world.ok(["sync", "added", "--input", input], minute(15));
  lib.world.commit("asked");
  const args = ["sync", "added", "--input", input, "--answers", await lib.world.file({ list, take: ["a", "b"] })];
  const told = new Set<number>();
  for (let writes = 1; writes < 40 && !told.has(2); writes += 1) {
    const world = await lib.world.clone();
    assert.ok(world.kill(args, writes, minute(15)), "every run here is cut before it can answer");
    const again = await world.run(args, minute(17));
    if (again.code === 0) continue;
    const files = await world.files();
    const came = ["Mine one.", "Mine two."].filter((line, at) => files[PATH(at + 1)]!.includes(line)).length;
    const { text } = again.json.data;
    assert.ok(came === 2 ? text === all : text.startsWith(some), `${came} came in: ${text}`);
    told.add(came);
  }
  assert.deepEqual([...told], [1, 2], "cuts came with one document in, and with both");
});

test("a run cut at any write leaves the text and its mark, or neither", async (context) => {
  const lib = await library(context);
  await lib.make(1, "Atlas brief", "promoted");
  await lib.make(2, "Kiln notes", "whole");
  lib.type(1, "Mine one.", "The kiln is shared.", minute(10));
  lib.type(2, "Mine two.", "The kiln is shared.", minute(10));
  const input = await lib.snapshot(minute(15));
  const { list } = await lib.world.ok(["sync", "added", "--input", input], minute(15));
  lib.world.commit("asked");
  const args = ["sync", "added", "--input", input, "--answers", await lib.world.file({ list, take: ["a", "b"] })];
  let cuts = 0;
  for (let writes = 1; writes < 40; writes += 1) {
    const world = await lib.world.clone();
    const cut = world.kill(args, writes, minute(15));
    const files = await world.files();
    const text = (n: number): string => files[PATH(n)]!;
    const sources = Object.entries(files).filter(([path]) => path.startsWith("sources/")).map(([, content]) => content).join("");
    const marked = [1, 2].map((n) => text(n).includes("@asked_text"));
    assert.equal(text(1).includes("Mine one."), marked[0], `cut after ${writes} writes`);
    assert.ok(sources.includes("Mine two.") || !marked[1], `cut after ${writes} writes: marked and not in the brain`);
    if (!cut) { assert.deepEqual(marked, [true, true]); break; }
    cuts += 1;
    const again = await world.run(args, minute(17));
    assert.equal(again.code, marked.includes(true) ? 1 : 0, again.stdout);
    const rest = again.json.data.other_list === true ? await world.run(["sync", "added", "--input", input, "--answers", await world.file({ list: again.json.data.list, take: marked.every(Boolean) ? [] : ["a"] })], minute(18)) : again;
    assert.equal(rest.code, 0, rest.stdout);
    const after = await world.files();
    assert.equal(Object.values(after).filter((content) => content.includes("Mine two.")).length, 1, "one source, however often it was cut");
    assert.deepEqual([1, 2].map((n) => after[PATH(n)]!.includes("@asked_text")), [true, true]);
  }
  assert.ok(cuts > 2, `${cuts} cuts`);
});

test("text added to a Document whose Area is archived is taken in whole, with no Area, and its place is asked (#951 item 21)", async (context) => {
  for (const archived of [false, true]) {
    const lib = await library(context);
    await lib.make(1, "Kiln notes", "whole");
    const projects = [(await lib.world.note({ type: "project", title: "Second kiln", frontmatter: { summary: "s", area: lib.area } })).id];
    await lib.save(1, (attributes) => { attributes.projects = projects; });
    if (archived) {
      const workspace = await lib.open();
      const area = workspace.get(lib.area)!;
      const doc = workspace.edit(area);
      doc.attributes.lifecycle = "archived";
      workspace.save(area.path, doc);
      await workspace.commit();
    }
    lib.world.commit("ready");
    lib.type(1, "Mine first.", null, minute(10));
    const before = await lib.read(1);
    const done = await lib.answer(minute(15), { take: ["a"] });
    const source = (await lib.open()).notes.find((note) => note.type === "source" && note.body.includes("Mine first."))!;
    assert.deepEqual([source.attributes.area, source.attributes.projects], [archived ? undefined : lib.area, projects], JSON.stringify(done));
    assert.equal(gitBodyOf((await lib.open()).get(ID(1))!), BODY);
    assert.match(before, new RegExp(`area: ${lib.area}`));
    assert.match(await lib.read(1), new RegExp(`area: ${lib.area}`), "what already has the Area keeps it");
  }
});

test("a source made of added text whose parts were never asked is named until it is taken in (#951 item 55)", async (context) => {
  const lib = await library(context);
  await lib.make(1, "Atlas brief", "promoted");
  await lib.make(2, "Kiln notes", "whole");
  lib.type(1, "Mine one.", "The kiln is shared.", minute(10));
  lib.type(2, "Mine two.", "The kiln is shared.", minute(10));
  const input = await lib.snapshot(minute(15));
  const look = ["sync", "added", "--input", input];
  const shown = await lib.world.ok(look, minute(15));
  assert.deepEqual(shown.to_take_in, []);
  lib.world.commit("asked");
  const answer = async (given: Json): Promise<string[]> => [...look, "--answers", await lib.world.file(given)];
  const args = await answer({ list: shown.list, take: ["a", "b"] });
  const seen = { done: 0, said_no: 0 };
  for (let writes = 1; writes < 40; writes += 1) {
    const world = await lib.world.clone();
    if (!world.kill(args, writes, minute(15))) break;
    const source = Object.entries(await world.files()).find(([path, content]) => path.startsWith("sources/") && content.includes("Mine two."));
    const id = source === undefined ? null : /^id: (\S+)$/m.exec(source[1])![1]!;
    const next = await world.ok(look, minute(16));
    const asked = next.items.some((item: Json) => item.note === ID(2));
    const expected = id === null || asked ? [] : [{ source: id, title: "Added to Kiln notes" }];
    assert.deepEqual(next.to_take_in, expected, `cut after ${writes} writes`);
    if (id !== null && asked) {
      const { letter } = next.items.find((item: Json) => item.note === ID(2));
      const left = await world.ok([...look, "--answers", await world.file({ list: next.list, leave: [letter] })], minute(17));
      assert.deepEqual(left.to_take_in, []);
      assert.deepEqual((await world.ok(look, minute(18))).to_take_in, [], "a no to lines whose source an earlier yes had made ends it");
      seen.said_no += 1;
    }
    if (expected.length === 0) continue;
    const again = await world.run(args, minute(17));
    assert.deepEqual([again.code, again.json.data.other_list, again.json.data.to_take_in], [1, true, expected], "the same answer again names it too");
    await world.ok(["log", "ingest", id!, "created=0", "proposals=0", "tasks=0"], minute(18));
    assert.deepEqual((await world.ok(look, minute(19))).to_take_in, []);
    seen.done += 1;
  }
  assert.ok(seen.done > 0 && seen.said_no > 0, JSON.stringify(seen));
  const whole = await lib.world.ok(args, minute(20));
  assert.equal(whole.taken[1].source === null, false);
  assert.deepEqual(whole.to_take_in, [], "what this answer took in is in taken");
  const { source } = whole.taken[1];
  assert.deepEqual((await lib.world.ok(look, minute(21))).to_take_in.map((item: Json) => item.source), [source]);
  const job: string[] = [];
  await runCli([...look, "--brain", lib.world.dir, "--now", minute(21), "--json"], { io: { stdout: { write: (text) => job.push(String(text)) }, stderr: { write: () => true } }, env: { UB_RUN_JOB: "catch-up" }, homeDirectory: lib.world.parent });
  assert.deepEqual(JSON.parse(job.join("")).data.to_take_in, [], "nobody is there to be asked");
  const { source_key } = (await lib.open()).get(source)!.attributes;
  const excluded = join(lib.world.dir, "_suppressions", "added.json");
  await mkdir(dirname(excluded), { recursive: true });
  await writeFile(excluded, JSON.stringify({ input: source_key, records: [{ version: 1, kind: "forget", written: minute(21), passages: [{ n: 1 }], status: "active" }] }));
  assert.deepEqual((await lib.world.ok(look, minute(22))).to_take_in, [], "a source the user excluded is never offered");
  await rm(excluded);
  assert.equal((await lib.world.ok(look, minute(22))).to_take_in.length, 1);
  await lib.world.note({ type: "decision", title: "Two doors", frontmatter: { area: lib.area, date: "2027-01-01", assessment: "accepted", summary: "Two doors", sources: [source] }, body: "Two doors.\n" });
  assert.deepEqual((await lib.world.ok(look, minute(22))).to_take_in, [], "a note made from it cites it");
});

test("before a page is replaced: nobody's lines, the user's lines, a table, a colour, a tick, a toggle and a comment", async (context) => {
  const lib = await library(context);
  const task = "The kiln is shared.\n\n- [ ] Book it\n\nThe end.\n";
  await lib.make(1, "Kiln notes", "learned", task);
  await lib.save(1, () => {}, `${task.replace("The end.", "A new end.")}`);
  assert.equal((await lib.before(1, minute(5), { comments: "none" })).do, "replace");
  lib.type(1, "Mine.", "The kiln is shared.", minute(10));
  const page = lib.pages.get(1)!;
  const typed = page.text;
  assert.deepEqual((await lib.before(1, minute(11))).do, "comments");
  const merged = await lib.before(1, minute(11), { comments: "none" });
  assert.deepEqual([merged.do, merged.body, merged.text], ["write", "\nThe kiln is shared.\n\nMine.\n\n- [ ] Book it\n\nA new end.\n", "I updated Kiln notes in Notion, and the lines you wrote there stayed."]);
  assert.equal((await lib.watched(1)).waits, true, "nobody was asked about them yet");
  page.text = typed.replace("The end.", "Soon the end.");
  const reworded = await lib.before(1, minute(11), { comments: "none" });
  assert.equal(reworded.text, "I updated Kiln notes in Notion, and the lines you wrote there stayed.\nYou had reworded this one, so it now stands beside the brain's: \"Soon the end.\"");
  assert.match(reworded.body, /Soon the end\.\n\nA new end\./);

  const stays: Array<[string, string, Json]> = [
    ["a comment", typed, { comments: "some" }], ["comments not read", typed, { comments: "unread" }], ["a cut read", typed, { whole: false, comments: "none" }],
    ["a table", `${typed}<table>\n<tr>\n<td>1</td>\n</tr>\n</table>`, { comments: "none" }], ["a colour", typed.replace("Mine.", "Mine. {color=\"red\"}"), { comments: "none" }],
    ["a mention", typed.replace("Mine.", "Mine <mention-page url=\"https://app.notion.com/p/00000000000040008000000000000181\">A</mention-page>"), { comments: "none" }],
    ["a tick", typed.replace("- [ ]", "- [x]"), { comments: "none" }], ["a toggle", `${typed}<details>\n<summary>Mine</summary>\n\tHere.\n</details>`, { comments: "none" }],
  ];
  let when = 20;
  for (const [what, text, more] of stays) {
    Object.assign(page, { text, edited: minute(when += 1) });
    const first = await lib.before(1, minute(when), more);
    assert.deepEqual([first.do, first.said, first.body], ["stays", false, null], what);
    assert.equal(first.text, "I didn't update the text of Kiln notes in Notion: something you put there would be lost. The new text is in your brain.");
    const second = await lib.before(1, minute(when), more);
    assert.deepEqual([second.do, second.said, second.text], ["stays", true, ""], what);
  }
});

const IDLE = "00000000000040008000000000000181";
const RICH = "The kiln is shared.\n\n- Book it with [Lena](https://example.com/lena)\n- Done.\n- **Fire** it\n- Done.\n\n---\n\n✅\n\nSee https://example.com/kiln for *more*.\n\nThe end.\n";
const RICH_SHOWN = "The kiln is shared.\n- Book it with [Lena](https://example.com/lena)\n- Done.\n- **Fire** it\n- Done.\n---\n✅\nSee [https://example.com/kiln](https://example.com/kiln) for *more*.\nThe end.";

test("a page is replaced only when it holds nothing but what the brain sent: each thing a person can put there keeps it", async (context) => {
  const lib = await library(context);
  await lib.make(1, "Kiln notes", "whole", RICH);
  await lib.save(1, () => {}, RICH.replace("The end.", "A new end."));
  const page = lib.pages.get(1)!;
  const on = async (text: string, more: Json = { comments: "none" }): Promise<Json> => { page.text = text; return lib.before(1, minute(11), more); };
  assert.equal((await on(RICH_SHOWN)).do, "replace");
  const appended = (line: string): string => `${RICH_SHOWN}\n${line}`;
  const swapped = (from: string, to: string): string => { assert.ok(RICH_SHOWN.includes(from)); return RICH_SHOWN.replace(from, to); };
  const stays: Array<[string, string]> = [
    ["an image", appended("![](https://example.com/photo.png)")], ["a file", appended("<file src=\"file://abc\"></file>")], ["a bookmark", appended("<unknown url=\"https://example.com/b\" alt=\"bookmark\"/>")],
    ["a page mention", appended(`<mention-page url="https://app.notion.com/p/${IDLE}">A</mention-page>`)], ["a date mention", appended("<mention-date start=\"2027-01-08\"/>")],
    ["a link on a line", swapped("The kiln", "The [kiln](https://example.com/mine)")], ["another address", swapped("com/lena", "com/tom")], ["a colour", swapped("The end.", "The end. {color=\"red\"}")],
    ["a coloured word", swapped("The end.", "The <span color=\"red\">end</span>.")], ["bold", swapped("The end.", "The **end**.")], ["bold taken away", swapped("**Fire**", "Fire")], ["italic", swapped("The end.", "The *end*.")], ["underlined", swapped("The end.", "The <span underline=\"true\">end</span>.")], ["put deeper", swapped("- **Fire** it", "\t- **Fire** it")], ["a quote", swapped("The end.", "> The end.")], ["a code mark", swapped("The end.", "The `end`.")], ["struck out", swapped("The end.", "~~The end.~~")],
    ["an emoji", swapped("shared.", "shared. ✅")], ["other signs", swapped("shared.", "shared?!")], ["a tick box", swapped("- **Fire** it", "- [ ] **Fire** it")], ["a heading", swapped("The end.", "## The end.")], ["another place", swapped("- Done.\n- **Fire** it", "- **Fire** it\n- Done.").replace("The kiln is shared.\n", "").concat("\nThe kiln is shared.")],
    ["a new line with a colour", appended("Mine. {color=\"red\"}")], ["a new line and a mark on another", appended("Mine.").replace("The end.", "The **end**.")],
  ];
  for (const [what, text] of stays) {
    const reply = await on(text);
    assert.deepEqual([reply.do, reply.body], ["stays", null], what);
  }
  const lines: Array<[string, string]> = [["only emoji", "🔥🔥"], ["only signs", "???"], ["a line like one of the brain's", "Done."], ["a divider like the brain's", "---"], ["an emoji like the brain's", "✅"], ["a link", "[Mine](https://example.com/mine)"], ["bold", "**Mine**"]];
  for (const [what, line] of lines) {
    const reply = await on(appended(line));
    assert.equal(reply.do, "write", what);
    const count = (text: string): number => text.split("\n").filter((row) => row.replace(/^- /, "") === line).length;
    assert.equal(count(reply.body), count(RICH) + 1, what);
  }
  const copy = await on(swapped("- Book it", "- Done.\n- Book it").concat("\nMine."));
  assert.deepEqual([copy.do, copy.body.match(/Done\./g).length, copy.body.includes("Mine.")], ["write", 3, true]);
});

test("a page with a mention the brain sent is replaced untouched, and stays with a line typed on it", async (context) => {
  const lib = await library(context);
  await lib.make(1, "Kiln notes", "whole", `See <mention-page url="https://www.notion.so/${IDLE}"/>.\n\nThe end.\n`);
  const shown = `See <mention-page url="https://app.notion.com/p/${IDLE}">Name</mention-page>.\nThe end.`;
  lib.pages.get(1)!.text = shown;
  assert.equal((await lib.before(1, minute(5), { comments: "none" })).do, "replace");
  lib.pages.get(1)!.text = `${shown}\nMine.`;
  assert.equal((await lib.before(1, minute(5), { comments: "none" })).do, "stays");
});

test("a page with a table nobody edited since the publish says nothing", async (context) => {
  const lib = await library(context);
  await lib.make(1, "Prices", "whole");
  lib.pages.get(1)!.block = true;
  assert.equal((await lib.list(minute(5))).text, "");
  assert.equal((await lib.watched(1)).since, minute(1));
});

test("the comments are asked for before every replace, and a page with one stays", async (context) => {
  const lib = await library(context);
  await lib.make(1, "Kiln notes", "learned");
  await lib.save(1, () => {}, BODY.replace("The end.", "A new end."));
  assert.deepEqual([(await lib.before(1, minute(5))).do, (await lib.before(1, minute(5), { comments: "none" })).do], ["comments", "replace"]);
  assert.equal((await lib.before(1, minute(5), { comments: "some" })).do, "stays");
  lib.pages.get(1)!.edited = minute(6);
  assert.equal((await lib.before(1, minute(7), { comments: "unread" })).do, "stays");
});

test("random things put on a page: it is replaced only untouched, and a text written back holds every line a person typed, counted", async (context) => {
  const lib = await library(context);
  await lib.make(1, "Kiln notes", "whole", RICH);
  const target = RICH.replace("The end.", "A new end.").replace("- **Fire** it\n", "- Cool it\n");
  await lib.save(1, () => {}, target);
  const kept = ["🔥🔥", "???", "Done.", "- Done.", "---", "✅", "The kiln is shared.", "[Mine](https://example.com/mine)", "**Mine** and *more*", "Mine too.", "- Mine", "## Mine", "> Mine", "- [ ] Mine"];
  const lost = ["![](https://example.com/photo.png)", "<file src=\"file://abc\"></file>", "<unknown url=\"https://example.com/b\" alt=\"bookmark\"/>", `<mention-page url="https://app.notion.com/p/${IDLE}">A</mention-page>`, "<mention-date start=\"2027-01-08\"/>", "Mine. {color=\"red\"}", "Mine <span color=\"red\">red</span>"];
  const marks: Array<(row: string) => string> = [(row) => `${row} ✅`, (row) => `${row}!`, (row) => `${row} {color="red"}`, (row) => row.replace(/(\p{L}+)(?=\P{L}*$)/u, "**$1**"), (row) => row.replace(/(\p{L}+)(?=\P{L}*$)/u, "[$1](https://example.com/mine)"), (row) => row.replace(/(\p{L}+)(?=\P{L}*$)/u, "<span color=\"red\">$1</span>")];
  const count = (text: string, line: string): number => text.split("\n").filter((row) => row.trim() === line).length;
  const seen = new Set<string>();
  for (let seed = 1; seed <= 150; seed += 1) {
    const random = seeded(seed);
    const rows = RICH_SHOWN.split("\n");
    const typed: string[] = [];
    let harm = false;
    for (let edits = random(4); edits > 0; edits -= 1) {
      const act = random(6);
      const markable = rows.flatMap((row, at) => (/^(?:- Done\.|The end\.|The kiln is shared\.)$/.test(row) ? [at] : []));
      if (act === 0) { harm = true; rows.splice(random(rows.length + 1), 0, lost[random(lost.length)]!); }
      else if (act === 1 && typed.length === 0) { harm = true; const at = markable[random(markable.length)]!; rows[at] = marks[random(marks.length)]!(rows[at]!); break; }
      else { const line = kept[random(kept.length)]!; typed.push(line); rows.splice(random(rows.length + 1), 0, line); }
    }
    lib.pages.get(1)!.text = rows.join("\n");
    const reply = await lib.before(1, minute(11), { comments: "none" });
    const what = `seed ${seed}: ${JSON.stringify(rows)}`;
    seen.add(reply.do);
    assert.equal(reply.do, harm ? "stays" : typed.length > 0 ? "write" : "replace", what);
    if (reply.do === "write") for (const line of typed) assert.ok(count(reply.body, line) >= count(target, line) + count(typed.join("\n"), line), `${what}: ${line}`);
  }
  assert.deepEqual([...seen].sort(), ["replace", "stays", "write"]);
});

test("a page with a table that nobody touched is replaced as before", async (context) => {
  const lib = await library(context);
  await lib.make(1, "Prices", "whole", "Prices.\n\n| Item | Cost |\n|---|---|\n| Clay | 12 |\n");
  lib.pages.get(1)!.text = "Prices.\n<table header-row=\"true\">\n<tr>\n<td>Item</td>\n<td>Cost</td>\n</tr>\n<tr>\n<td>Clay</td>\n<td>12</td>\n</tr>\n</table>";
  const page = lib.pages.get(1)!;
  assert.equal((await lib.before(1, minute(5), { comments: "none" })).do, "replace");
  const sent = page.text;
  for (const [what, text] of [["a row", sent.replace("</table>", "<tr>\n<td>Glaze</td>\n<td>9</td>\n</tr>\n</table>")], ["a coloured cell", sent.replace("<td>12", "<td color=\"red\">12")], ["a link in a cell", sent.replace("Clay", "[Clay](https://example.com/clay)")], ["a line under it", `${sent}\nMine.`]] as const) {
    page.text = text;
    assert.equal((await lib.before(1, minute(5), { comments: "none" })).do, "stays", what);
  }
});

test("any order of edits, answers and new texts of the brain: every line typed is on the page or was replaced by the person", async (context) => {
  const lib = await library(context);
  let clock = 10;
  for (let seed = 1; seed <= 6; seed += 1) {
    const random = seeded(seed);
    await lib.make(seed, `Doc ${seed}`, random(2) === 0 ? "learned" : "part", BODY);
    await lib.publish(seed, minute(clock += 10));
    const typed = new Set<string>();
    const offered: string[] = [];
    const refusedOrTaken = new Set<string>();
    for (let step = 0; step < 9; step += 1) {
      clock += 10;
      const page = lib.pages.get(seed)!;
      const lines = page.text.trimEnd().split("\n\n").flatMap((block) => (block.startsWith("- ") ? [block] : [block]));
      const act = random(4);
      if (act <= 1) {
        const line = `Typed ${seed} ${step}.`;
        const at = random(lines.length + 1);
        const over = random(4) === 0 && typed.has(lines[at] ?? "");
        if (over) typed.delete(lines[at]!);
        lines.splice(at, over ? 1 : 0, line);
        typed.add(line);
        Object.assign(page, { text: `${lines.join("\n\n")}\n`, edited: minute(clock) });
      } else if (act === 2) {
        const body = [...Array(1 + random(3)).keys()].map((n) => `Brain ${seed} ${random(3)} ${n}.`).concat(random(2) === 0 ? ["The kiln is shared."] : []).join("\n\n");
        await lib.save(seed, () => {}, `${body}\n`);
        lib.world.commit("changed");
        const reply = await lib.before(seed, minute(clock), { comments: "none" });
        assert.ok(["replace", "write"].includes(reply.do), `seed ${seed} step ${step}: ${reply.do}`);
        const text = textOfReply(`${(reply.body ?? body).trim().replaceAll("\n\n", "\n")}\n`)!;
        assert.equal(body.split("\n\n").every((line) => text.includes(line)), true);
        assert.ok(text.split("Lines you wrote here").length <= 2, "one heading, however often the page is replaced");
        await lib.publish(seed, minute(clock + 1), text);
      } else {
        const shown = await lib.list(minute(clock));
        const mine = shown.items.filter((item: Json) => item.note === ID(seed)).flatMap((item: Json) => item.lines);
        for (const line of mine) { assert.equal(typed.has(line), true, `seed ${seed}: offered ${line}`); assert.equal(refusedOrTaken.has(line), false); offered.push(line); refusedOrTaken.add(line); }
        const letters = shown.items.map((item: Json) => item.letter);
        if (letters.length > 0) await lib.answer(minute(clock), random(2) === 0 ? { take: letters } : { leave: letters }, shown.list);
      }
      for (const line of typed) assert.equal(lib.pages.get(seed)!.text.includes(line), true, `seed ${seed} step ${step}: ${line} is gone`);
    }
    clock += 20;
    const last = await lib.list(minute(clock));
    for (const line of last.items.filter((item: Json) => item.note === ID(seed)).flatMap((item: Json) => item.lines)) { assert.equal(refusedOrTaken.has(line), false); offered.push(line); }
    if (last.items.length > 0) await lib.answer(minute(clock), { leave: last.items.map((item: Json) => item.letter) }, last.list);
    assert.equal(new Set(offered).size, offered.length, "each once");
  }
});

test("a note that rests on something the user took out is left out, and its old text isn't written back as theirs", async (context) => {
  const lib = await library(context);
  await lib.make(1, "Kiln notes", "learned");
  lib.type(1, "Mine.", "The end.", minute(10));
  await mkdir(join(lib.world.dir, "_suppressions"), { recursive: true });
  await writeFile(join(lib.world.dir, "_suppressions", "a-file.json"), JSON.stringify({ input: "agent:claude-code/2027-01-01-a-file", records: [{ version: 1, kind: "forget", written: minute(1), passages: [{ n: 1 }], status: "active" }] }));
  const shown = await lib.list(minute(15));
  assert.deepEqual([shown.text, shown.items], ["", []]);
  const reply = await lib.before(1, minute(16), { comments: "none" });
  assert.deepEqual([reply.do, reply.lines], ["write", ["Mine."]]);
  assert.equal(String(reply.body).includes("kiln is shared"), false);
  assert.match(reply.body, /Mine\./);
});

test("each origin: whose text it is says where a yes goes", async (context) => {
  const lib = await library(context);
  const origins: Origin[] = ["promoted", "workflow", "whole", "part", "learned"];
  for (const [at, origin] of origins.entries()) {
    await lib.make(at + 1, `Doc ${at + 1}`, origin);
    lib.type(at + 1, `Mine ${at}.`, "The end.", minute(10));
  }
  const shown = await lib.list(minute(15));
  assert.deepEqual(shown.items.map((item: Json) => item.as), ["body", "body", "input", "input", "input"]);
  const done = await lib.answer(minute(16), { take: ["a", "b", "c", "d", "e"] }, shown.list);
  assert.deepEqual(done.taken.map((item: Json) => item.source === null), [true, true, false, false, false]);
  assert.equal(new Set(done.taken.map((item: Json) => item.source)).size, 4);
  for (const at of origins.keys()) assert.equal((await lib.bodyOf(at + 1)).includes("Mine"), at < 2);
  assert.equal((await lib.list(minute(17))).text, "");
  assert.deepEqual(await lib.world.lint(), []);
  const log = await readFile(join(lib.world.dir, "log/2027-01.md"), "utf8");
  assert.equal(log.match(/text-added ref-/g)!.length, 5);
  assert.equal(log.includes("Mine"), false);
});
