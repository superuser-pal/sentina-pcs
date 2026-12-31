import assert from "node:assert/strict";
import { cp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, test, type TestContext } from "node:test";

import { parseFrontmatter, serializeFrontmatter } from "../src/lib/frontmatter.ts";
import { World, removeTemplate } from "./edits-world.ts";
import { firstListWorld, person } from "./first-list-world.ts";
import { race } from "./race.ts";

const PROJECT = "2b3c4d5e-6f7a-4b9c-8d1e-2f3a4b5c6d7e";
const MARIA = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
const GOAL = "5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b";
const PROJECT_PATH = "projects/acme-website/project.md";
const MARIA_PATH = "knowledge/people/maria-lopez.md";
const NEW_ORG = "d1000000-0000-4000-8000-000000000001";
const [BUDGET, LAUNCH] = ["Key Facts/budget", "Key Facts/launch_date"];
type Json = Record<string, any>;

after(removeTemplate);

async function bench(context: TestContext, { on = true, language = "en" } = {}) {
  const w = await World.make({ skill: "as_told" });
  context.after(() => w.remove());
  const configure = async (change: (config: Json) => void): Promise<void> => {
    const path = join(w.dir, "brain.json");
    const config = JSON.parse(await readFile(path, "utf8"));
    change(config);
    await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
  };
  await configure((config) => { config.settings = { ...config.settings, language, ...(on ? { notion_edits: true } : {}) }; });
  w.on = on;
  return {
    w, configure,
    session: async (): Promise<Json | null> => { w.minute += 5; await w.pull(false, true, true); return w.reply; },
    scheduled: async (): Promise<void> => { w.minute += 5; await w.pull(false, false, true); },
    attributes: async (path: string): Promise<Json> => parseFrontmatter(await readFile(join(w.dir, path), "utf8")).attributes as Json,
    edit: async (path: string, change: (a: Json) => void): Promise<void> => {
      const document = parseFrontmatter(await readFile(join(w.dir, path), "utf8"));
      change(document.attributes);
      await writeFile(join(w.dir, path), serializeFrontmatter(document));
    },
    state: async (): Promise<Json> => JSON.parse(await readFile(join(w.dir, "_assistant", "taken-in.json"), "utf8")),
    undo: (...more: string[]): Promise<Json> => { w.minute += 1; return w.ok(["sync", "undo", ...more]); },
  };
}

test("the switch is the user's answer and two conditions, read each time, and it says which one is missing (cli §5.14.24)", async (context) => {
  const { w, configure } = await bench(context, { on: false });
  const says = async (change: (config: Json) => void): Promise<unknown[]> => { await configure(change); const { on, why } = await w.ok(["sync", "edits"]); return [on, why]; };
  assert.deepEqual(await says(() => {}), [false, "NOT_ANSWERED"]);
  assert.deepEqual(await says(({ settings }) => { settings.notion_edits = false; }), [false, "OFF"]);
  assert.deepEqual(await says(({ settings }) => { settings.notion_edits = true; }), [true, null]);
  assert.deepEqual(await says(({ notion }) => { notion.shared = true; }), [false, "SHARED"]);
  assert.deepEqual(await says(({ notion }) => { delete notion.shared; }), [false, "SHARING_UNKNOWN"]);
  assert.deepEqual(await says(({ notion }) => { notion.shared = false; }), [true, null]);
  await writeFile(join(w.dir, ".git", "config"), "[core]\n\trepositoryformatversion = 0\n");
  assert.deepEqual(await says(() => {}), [false, "NO_BACKUP"]);
});

test("turned on only after a read whose plan was applied to its end, and it says what it still waits for (cli §5.14.24)", async (context) => {
  const { w, configure, session } = await bench(context, { on: false });
  const PULL_FIRST = 'First I have to read your Notion once, so that nothing you changed until now comes in without asking. Say "sync with Notion".';
  const refused = async (): Promise<unknown[]> => { const run = await w.run(["sync", "edits", "on"]); return [run.code, run.json.error?.code, run.json.error?.message]; };
  assert.deepEqual(await refused(), [5, "PULL_FIRST", PULL_FIRST]);
  await w.pull(true, true, false);
  assert.deepEqual(await refused(), [5, "PULL_FIRST", PULL_FIRST], "planned and not applied");
  w.types(PROJECT, "Summary", "Typed before.");
  assert.equal(await session(), null);
  w.minute += 200;
  assert.deepEqual(await refused(), [5, "PULL_FIRST", PULL_FIRST], "three hours later");
  await session();
  await configure(({ notion }) => { delete notion.shared; });
  assert.deepEqual(await w.ok(["sync", "edits", "on"]), { on: false, why: "SHARING_UNKNOWN", text: "Noted, but I don't know if others can edit your Notion, so I'll keep asking. If nobody else can, say \"only I can edit it\"." });
  assert.deepEqual(await w.ok(["sync", "edits", "on", "--only-me"]), { on: true, why: null, text: 'Done: what you change in Notion comes in, and I show you each change. To go back to being asked, say "ask me before you take in my changes".' });
  assert.equal(JSON.parse(await readFile(join(w.dir, "brain.json"), "utf8")).notion.shared, false);
  assert.equal(await session(), null, "an edit made before the switch stays a question");
  assert.deepEqual((await w.ok(["sync", "edits"])).items.map((item: Json) => item.property), ["Summary"]);
  await configure(({ notion }) => { notion.shared = true; });
  assert.match((await w.ok(["sync", "edits", "on"])).text, /^Noted, but others can edit your Notion/);
  await configure(({ notion, settings }) => { notion.shared = false; settings.language = "es"; });
  assert.equal((await w.ok(["sync", "edits", "off"])).text, "De acuerdo, primero te pregunto. Si cambias de idea, di «toma mis cambios sin preguntar».");
  assert.match((await w.ok(["sync", "edits", "on"])).text, /^Listo: lo que cambies en Notion entra, y te muestro cada cambio\./);
  await writeFile(join(w.dir, ".git", "config"), "[core]\n\trepositoryformatversion = 0\n");
  assert.equal((await w.ok(["sync", "edits", "on"])).text, "Anotado. Empieza cuando tu cerebro tenga una copia de seguridad que funcione: di «arregla mi copia de seguridad».");
});

test("one value comes in with its line, its history and its undo, and is published at once (0191 §1, cli §5.14.24)", async (context) => {
  const { w, session, attributes, undo, state } = await bench(context);
  await session();
  const { facts: { budget: was }, title } = await attributes(PROJECT_PATH);
  w.types(PROJECT, BUDGET!, "95000 EUR");
  const edits = (await session())!;
  assert.deepEqual([edits.n, edits.text], [1, `Taken in from your Notion: ${title} · Budget: ${was} → 95000 EUR. To put it back: undo 1.`]);
  const project = await attributes(PROJECT_PATH);
  assert.equal(project.facts.budget, "95000 EUR");
  assert.deepEqual(project.timeline.filter((entry: Json) => entry.field === "budget").map((entry: Json) => [entry.value, entry.source, entry.assessment]).slice(-1), [["95000 EUR", "notion-edit", "accepted"]]);
  const proposals = await Promise.all((await readdir(join(w.dir, "_proposals"))).filter((name) => name.endsWith(".md")).map((name) => attributes(`_proposals/${name}`)));
  const proposal = proposals.find(({ id }) => id === edits.items[0].id)!;
  assert.deepEqual([proposal.status, proposal.decision.decided_by, proposal.before, proposal.after], ["applied", "notion", was, "95000 EUR"]);
  assert.deepEqual((await w.ok(["log", "find", "edits-in"])).lines.map(({ pairs }: Json) => pairs), [{ n: "1", count: "1" }]);
  assert.deepEqual((await state()).taken, [{ n: 1, notes: [], linked: [], edits: [proposal.id] }]);

  const back = await undo("1");
  const end = "The history keeps both values. Anything already sent or done with \"95000 EUR\" stays as it is.\n";
  assert.deepEqual([back.text, back.text_published, back.publish], [
    `${title} · Budget is "${was}" again in your brain. Your Notion doesn't show it yet: I'll write it there the next time I publish. ${end}`,
    `${title} · Budget is "${was}" again, in your brain and in your Notion. ${end}`, [project.id]]);
  const undone = await attributes(PROJECT_PATH);
  assert.equal(undone.facts.budget, was);
  assert.deepEqual(undone.timeline.filter((entry: Json) => entry.field === "budget").slice(-2).map((entry: Json) => [entry.value, entry.assessment]), [["95000 EUR", "superseded"], [was, "accepted"]]);
  assert.equal(await session(), null, "the value still in Notion isn't taken in again");
  w.typed.clear();
  await w.publish("program", { page: PROJECT, name: BUDGET!, field: "facts.budget", kind: "text" }, null);
  assert.equal(w.valueOf(PROJECT, BUDGET!), was);
  assert.deepEqual([(await undo("1")).publish, (await state()).taken[0].undone], [[], true], "a second undo changes nothing");
});

test("several come in with letters, Lifecycle after them; one goes back alone, and Lifecycle isn't taken in again (cli §5.14.24)", async (context) => {
  const { w, session, attributes, undo } = await bench(context, { language: "es" });
  await session();
  const before = await attributes(MARIA_PATH);
  w.types(PROJECT, "Summary", "Escrito a mano.");
  w.types(PROJECT, "Client", [NEW_ORG]);
  w.types(MARIA, "Lifecycle", before.lifecycle === "draft" ? "Reviewed" : "Draft");
  const edits = (await session())!;
  assert.match(edits.text, /^Entró desde tu Notion:\n {2}a\) .*\n {2}b\) .*\n {2}c\) .*\nPara volver a lo de antes en todo: deshaz 1\. Solo en uno: deshaz 1b\.$/);
  assert.deepEqual(edits.items.map((item: Json) => [item.letter, item.property]).at(-1), ["c", "Lifecycle"]);
  const typed = (await attributes(MARIA_PATH)).lifecycle;
  assert.notEqual(typed, before.lifecycle);
  assert.equal((await w.run(["sync", "undo", "1", "--only", "f"])).json.error.message, "Deshacer 1 no tiene la línea f.");
  assert.match((await undo("1", "--only", "c")).text, /vuelve a ser «.+» en tu cerebro\. Tu Notion todavía no lo muestra: .* El historial guarda los dos valores\./);
  assert.equal((await attributes(MARIA_PATH)).lifecycle, before.lifecycle);
  assert.equal((await attributes(PROJECT_PATH)).summary, "Escrito a mano.");
  assert.equal(await session(), null);
  assert.equal((await attributes(MARIA_PATH)).lifecycle, before.lifecycle);
  const rest = await undo("1");
  assert.deepEqual([rest.undone.length, rest.text.split("\n")[0]], [2, "Estos vuelven a ser lo que eran en tu cerebro. Tu Notion todavía no lo muestra: lo escribiré ahí la próxima vez que publique."]);
});

test("six are one question and nothing is applied; so is one in a space others can edit, in one nobody described, and with no backup (0191 §2)", async (context) => {
  const { w, session, attributes, configure } = await bench(context);
  await session();
  const before = await attributes(PROJECT_PATH);
  for (const [page, name, value] of [[PROJECT, "Summary", "One."], [PROJECT, BUDGET, "2"], [PROJECT, LAUNCH, "3"], [MARIA, "Summary", "Four."], [MARIA, "Role", "Five"], [GOAL, "Why", "Six."]] as const) w.types(page, name!, value);
  assert.equal(await session(), null);
  const question = await w.ok(["sync", "edits"]);
  assert.match(question.text, /^6 values changed in your Notion\. That is more than I take in without asking, so your brain hasn't changed yet:\n/);
  assert.match(question.text, /\nTake them all in, all except some, or none\? With "none", your Notion goes back to what your brain has\.$/);
  assert.deepEqual([(await attributes(PROJECT_PATH)).summary, (await attributes(PROJECT_PATH)).facts], [before.summary, before.facts]);
  const yes = { list: question.list, decisions: question.items.map(({ proposal }: Json) => ({ proposal, action: "approve", decided_at: w.now(), decided_by: "chat" })) };
  const applied = await w.ok(["apply", "--input", await w.file(yes)]);
  assert.deepEqual([applied.edits.n, applied.edits.items.length], [1, 6], "a yes has an undo too");

  w.types(PROJECT, "Summary", "Seven.");
  await configure(({ notion }) => { notion.shared = true; });
  assert.equal(await session(), null);
  const first = async (): Promise<string[]> => { const { text } = await w.ok(["sync", "edits"]); const lines = text.split("\n"); return [lines[0], lines.at(-1)]; };
  const last = "Take it in? With \"no\", your Notion goes back to what your brain has.";
  assert.deepEqual(await first(), ["1 value changed in your Notion. Others can edit it too, so I ask first:", last]);
  await configure(({ notion }) => { delete notion.shared; });
  assert.deepEqual(await first(), ["1 value changed in your Notion. I don't know if others can edit it too, so I ask first:", last]);
  await configure(({ notion }) => { notion.shared = false; });
  await writeFile(join(w.dir, ".git", "config"), "[core]\n\trepositoryformatversion = 0\n");
  assert.deepEqual(await first(), ["1 value changed in your Notion. Your brain has no working backup, so I ask first:", last]);
});

test("what takes something away is asked, and so is what both sides changed, while the rest comes in (cli §5.14.24)", async (context) => {
  const { w, session, edit } = await bench(context);
  await session();
  w.types(PROJECT, LAUNCH!, null);
  w.types(PROJECT, "Client", []);
  w.types(MARIA, "Role", "Lead");
  w.types(MARIA, "Summary", "Typed.");
  await edit(MARIA_PATH, (a) => { a.summary = "The brain's."; });
  const edits = (await session())!;
  assert.deepEqual(edits.items.map((item: Json) => item.property), ["Role"]);
  const { items, deleted } = await w.ok(["sync", "edits"]);
  assert.deepEqual([items.map((item: Json) => [item.property, item.both]).sort(), deleted.items.map((item: Json) => item.property)], [[["Client", false], ["Summary", true]], [LAUNCH]]);
});

test("a scheduled run queues every edit, and the next session takes in five or fewer, once (0191 §2)", async (context) => {
  const { w, session, scheduled, attributes, state } = await bench(context);
  await session();
  const before = (await attributes(PROJECT_PATH)).summary;
  w.types(PROJECT, "Summary", "Typed at night.");
  await scheduled();
  assert.equal((await attributes(PROJECT_PATH)).summary, before);
  assert.equal((await state()).queued.length, 1);
  await scheduled();
  assert.equal((await state()).queued.length, 1, "the same edit isn't queued twice");
  const edits = (await session())!;
  assert.deepEqual([edits.items.length, (await attributes(PROJECT_PATH)).summary, (await state()).queued], [1, "Typed at night.", undefined]);
  assert.equal(await session(), null);
  assert.equal((await w.ok(["sync", "edits"])).list, "");
});

test("a run that forgets --take-edits asks and takes nothing, and the option refuses a run with nobody there (cli §5.14.24)", async (context) => {
  const { w, session, attributes } = await bench(context);
  await session();
  const before = (await attributes(PROJECT_PATH)).summary;
  w.types(PROJECT, "Summary", "Typed.");
  w.minute += 5;
  await w.pull(true, true, false);
  const plan = w.planFile();
  for (const other of ["--skip-conflicted", "--record-only"]) assert.equal((await w.run(["sync", "apply", "--input", plan, "--take-edits", other])).json.error.code, "USAGE");
  const applied = await w.ok(["sync", "apply", "--input", plan]);
  assert.deepEqual([applied.edits, applied.corrections.map((item: Json) => item.result), (await attributes(PROJECT_PATH)).summary], [undefined, ["written"], before]);
});

test("an undo asks before it writes over a later value, names what can't go back, and goes on without it (cli §5.14.24)", async (context) => {
  const { w, session, edit, attributes, undo } = await bench(context);
  await session();
  const { title, client: was, summary } = await attributes(PROJECT_PATH);
  w.types(PROJECT, "Client", [NEW_ORG]);
  w.types(PROJECT, "Summary", "Typed.");
  await session();
  await edit(PROJECT_PATH, (a) => { a.summary = "Later."; });
  const asks = await undo("1");
  assert.deepEqual([asks.asks, asks.undone, asks.publish, asks.text], [true, [], [], `${title} · Summary has changed since: it is "Later." now. Put "${summary}" back anyway? (yes / no)\n`]);
  assert.deepEqual([(await attributes(PROJECT_PATH)).summary, (await attributes(PROJECT_PATH)).client === was], ["Later.", false], "nothing at all is written yet");
  const gone = (await readdir(join(w.dir, "knowledge/orgs"))).map((name) => `knowledge/orgs/${name}`);
  for (const path of gone) if ((await attributes(path)).id === was) { await rm(join(w.dir, path)); }
  const back = await undo("1", "--changed-too", asks.changed.map(({ id }: Json) => id).join(","));
  assert.deepEqual([back.undone.length, back.stuck.length, (await attributes(PROJECT_PATH)).summary], [1, 1, summary]);
  assert.match(back.text, new RegExp(`I couldn't put back ${title} · Client: ".+" isn't in your brain any more\\.\\n$`));
});

test("a list's undo takes no letters (cli §5.14.24)", async (context) => {
  const w = await firstListWorld(context);
  await w.take(await w.snapshot([person(1, "Robin Vale")]), { yes: true });
  assert.equal((await w.run(["sync", "undo", "1", "--only", "a"])).json.error.code, "USAGE");
});

test("one rule for both undos: a Lifecycle that isn't what it was is named, however it came about (#951, item 42)", async (context) => {
  const w = await firstListWorld(context);
  const robin = await w.note({ type: "person", title: "Robin Vale", frontmatter: { summary: "s" } });
  w.commit("map");
  await w.take(await w.snapshot([person(1, "Robin Vale", { Lifecycle: "Draft" })]), { yes: true });
  const path = Object.entries(await w.files()).find(([, text]) => text.includes(`\nid: ${robin.id}\n`))![0];
  await writeFile(join(w.dir, path), (await readFile(join(w.dir, path), "utf8")).replace("lifecycle: draft", "lifecycle: reviewed"));
  w.commit("reviewed in a session, not in Notion");
  const undone = await w.undo();
  assert.match(undone.text, /Lifecycle isn't what it was before, and I left it: "Robin Vale"\./);
});

async function withoutTheOrgsNotionLacks(dir: string): Promise<void> {
  for (let n = 1; n <= 5; n += 1) await rm(join(dir, `knowledge/orgs/client-${n}.md`));
}

async function everything(dir: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    const path = join(entry.parentPath, entry.name).slice(dir.length + 1).replaceAll("\\", "/");
    if (entry.isFile() && !/^(?:\.git|_runs)\//.test(path) && !path.endsWith(".tmp")) out[path] = await readFile(join(dir, path), "utf8");
  }
  return out;
}

test("two computers that hadn't met write the same files for the same edits (cli §5.14.24)", async (context) => {
  const { w, session, attributes } = await bench(context);
  await withoutTheOrgsNotionLacks(w.dir);
  await session();
  w.types(PROJECT, BUDGET!, "95000 EUR");
  w.types(MARIA, "Role", "Lead");
  const other = join(w.folder, "other");
  await cp(w.dir, other, { recursive: true });
  const takesIn = async (): Promise<void> => { w.minute += 5; await w.pull(false, true, false); await w.ok(["sync", "apply", "--input", w.planFile(), "--take-edits"]); };
  await takesIn();
  const here = await everything(w.dir);
  await rm(w.dir, { recursive: true, force: true, maxRetries: 5 });
  await cp(other, w.dir, { recursive: true });
  w.minute += 60 * 24;
  await takesIn();
  const there = await everything(w.dir);
  const differ = Object.keys({ ...here, ...there }).filter((path) => here[path] !== there[path]);
  assert.deepEqual(differ.filter((path) => !path.startsWith("log/")), []);
  assert.equal((await attributes(MARIA_PATH)).facts.role, "Lead");
});

test("two applies of one plan at the same moment take an edit in once (#688)", { timeout: 60_000 }, async (context) => {
  const { w, session, state, attributes } = await bench(context);
  await session();
  w.types(PROJECT, BUDGET!, "95000 EUR");
  w.minute += 5;
  await w.pull(true, true, false);
  const apply = ["cli", w.dir, join(w.folder, "home"), w.now(), "sync", "apply", "--input", w.planFile(), "--take-edits"];
  const done = await race(context, apply, apply);
  const winner = done.findIndex((said) => said.code === 0);
  assert.notEqual(winner, -1);
  assert.deepEqual([done[1 - winner]!.json?.error?.code, done[1 - winner]!.json?.error?.details?.reason], ["PLAN_STALE", "OTHER_APPLY"]);
  assert.deepEqual([(await state()).taken.length, (await attributes(PROJECT_PATH)).timeline.filter((entry: Json) => entry.value === "95000 EUR").length], [1, 1]);
});

test("a take-in killed between any two writes is finished by the next command, once, and the same apply gives the same list", async (context) => {
  const { w, session, attributes } = await bench(context);
  await withoutTheOrgsNotionLacks(w.dir);
  await session();
  w.types(PROJECT, BUDGET!, "95000 EUR");
  w.types(MARIA, "Role", "Lead");
  w.minute += 5;
  await w.pull(false, true, false);
  const start = join(w.folder, "start");
  await cp(w.dir, start, { recursive: true });
  const again = async (from: string): Promise<void> => { await rm(w.dir, { recursive: true, force: true, maxRetries: 5 }); await cp(from, w.dir, { recursive: true }); };
  const command = ["sync", "apply", "--input", w.planFile(), "--take-edits"];
  const plain = await w.ok(command);
  const end = await everything(w.dir);
  let cuts = 0; let finished = 0;
  for (let writes = 1; ; writes += 1) {
    await again(start);
    if (!w.kill(command, writes)) break;
    cuts += 1;
    const next = await w.run(command);
    if (next.code !== 0 && next.json.error.code === "PLAN_APPLIED") { assert.deepEqual(await everything(w.dir), end); continue; }
    assert.equal(next.code, 0, next.stdout);
    if ((next.json.warnings as Json[]).some(({ code }) => code === "TAKEN_IN_FINISHED")) finished += 1;
    assert.deepEqual(next.json.data.edits, plain.edits, `cut after ${writes} writes`);
    assert.deepEqual(await everything(w.dir), end, `cut after ${writes} writes`);
  }
  assert.ok(cuts >= 6 && finished >= 3, `${cuts} cuts, ${finished} finished`);
  assert.equal((await attributes(MARIA_PATH)).facts.role, "Lead");
});
