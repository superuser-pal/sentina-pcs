import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { runCli } from "../src/cli.ts";
import { parseFrontmatter, serializeFrontmatter } from "../src/lib/frontmatter.ts";
import { exclusionsMark } from "../src/lib/unfinished-take.ts";
import { openBrain } from "../src/lib/brain.ts";
import { editsStillIn, withholdExcluded } from "../src/lib/taken-edits.ts";
import { Workspace } from "../src/lib/workspace.ts";
import { inLanguage } from "../src/text/language.ts";
import { World, removeTemplate } from "./edits-world.ts";
import { cutAfter, firstListWorld, person } from "./first-list-world.ts";
import { GITHUB_ADDRESS } from "./github-copy.ts";
import { race } from "./race.ts";

const PROJECT = "2b3c4d5e-6f7a-4b9c-8d1e-2f3a4b5c6d7e";
const MARIA = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
const GOAL = "5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b";
const PROJECT_PATH = "projects/acme-website/project.md";
const MARIA_PATH = "knowledge/people/maria-lopez.md";
const NEW_ORG = "d1000000-0000-4000-8000-000000000001";
const [BUDGET, LAUNCH] = ["Key Facts/budget", "Key Facts/launch_date"];
type Json = Record<string, any>;
const NOT_THERE_YET = "Your Notion doesn't show it yet. I write it there when I publish. If you changed it there since, yours stays and I ask you about it: say \"sync with Notion\".";
const EXCLUDED = "e1000000-0000-4000-8000-000000000001";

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
  assert.deepEqual(await w.ok(["sync", "edits", "on", "--only-me"]), { on: true, why: null, text: 'Done. The next time I read your Notion I still ask about what I find. After that, what you change there comes in, and I show you each change. To go back to being asked, say "ask me before you take in my changes".' });
  assert.equal(JSON.parse(await readFile(join(w.dir, "brain.json"), "utf8")).notion.shared, false);
  assert.equal(await session(), null, "an edit made before the switch stays a question");
  assert.deepEqual((await w.ok(["sync", "edits"])).items.map((item: Json) => item.property), ["Summary"]);
  await configure(({ notion }) => { notion.shared = true; });
  assert.match((await w.ok(["sync", "edits", "on"])).text, /^Noted, but others can edit your Notion/);
  await configure(({ notion, settings }) => { notion.shared = false; settings.language = "es"; });
  assert.equal((await w.ok(["sync", "edits", "off"])).text, "De acuerdo, primero te pregunto. Si cambias de idea, di «toma mis cambios sin preguntar».");
  assert.match((await w.ok(["sync", "edits", "on"])).text, /^Listo\. La próxima vez que lea tu Notion todavía te pregunto por lo que encuentre\. Después, lo que cambies ahí entra, y te muestro cada cambio\./);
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
  const notYet = `${title} · Budget is "${was}" again in your brain. ${NOT_THERE_YET} ${end}`;
  assert.deepEqual([back.text, back.publish], [notYet, [project.id]]);
  assert.equal((await undo("1", "--check")).text, notYet);
  const undone = await attributes(PROJECT_PATH);
  assert.equal(undone.facts.budget, was);
  assert.deepEqual(undone.timeline.filter((entry: Json) => entry.field === "budget").slice(-2).map((entry: Json) => [entry.value, entry.assessment]), [["95000 EUR", "superseded"], [was, "accepted"]]);
  assert.equal(await session(), null, "the value still in Notion isn't taken in again");
  w.typed.clear();
  await w.publish("program", { page: PROJECT, name: BUDGET!, field: "facts.budget", kind: "text" }, null);
  assert.equal(w.valueOf(PROJECT, BUDGET!), was);
  assert.deepEqual(await undo("1", "--check"), { n: 1, items: [{ letter: "a", id: proposal.id, in_notion: true, because: null }], stuck: [], text: `${title} · Budget is "${was}" again, in your brain and in your Notion. ${end}` });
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
  assert.match((await undo("1", "--only", "c")).text, /vuelve a ser «.+» en tu cerebro\. Tu Notion todavía no lo muestra\. .* El historial guarda los dos valores\./);
  assert.equal((await attributes(MARIA_PATH)).lifecycle, before.lifecycle);
  assert.equal((await attributes(PROJECT_PATH)).summary, "Escrito a mano.");
  assert.equal(await session(), null);
  assert.equal((await attributes(MARIA_PATH)).lifecycle, before.lifecycle);
  const rest = await undo("1");
  assert.deepEqual([rest.undone.length, rest.text.split("\n")[0]], [2, "Estos vuelven a ser lo que eran en tu cerebro:"]);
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

test("the step back names what came in and the brain still holds, not an edit it has replaced since (#951, item 69)", async (context) => {
  const { w, session, edit } = await bench(context);
  await session();
  w.types(PROJECT, "Client", [NEW_ORG]);
  w.types(PROJECT, "Summary", "Typed.");
  await session();
  const told = async () => editsStillIn(await Workspace.open(await openBrain({ brainFlag: w.dir, env: {} })));
  const named = async () => (await told()).map(({ items }) => items.map(({ letter, property }) => `${letter} ${property}`).sort());
  const both = await named();
  assert.deepEqual([both.length, both[0]!.map((one) => one.slice(2)).sort()], [1, ["Client", "Summary"]]);
  const client = both[0]!.filter((one) => one.endsWith("Client"));
  await edit(PROJECT_PATH, (a) => { a.summary = "Later."; });
  assert.deepEqual(await named(), [client], "it keeps its letter for the undo");
  assert.match((await told())[0]!.text, new RegExp(` To put it back: undo 1${client[0]![0]}\\.$`));
  await edit(PROJECT_PATH, (a) => { delete a.client; });
  assert.deepEqual(await named(), []);
});

for (const [language, whole, hint] of [["en", "To put them all back: undo 1. Just one: undo 1b.", "To put them all back: undo 1a,c. Just one: undo 1c."], ["es", "Para volver a lo de antes en todo: deshaz 1. Solo en uno: deshaz 1b.", "Para volver a lo de antes en todo: deshaz 1a,c. Solo en uno: deshaz 1c."]] as const) test(`with b replaced, the step back's hint names only a and c, in ${language} (#951, item 69)`, async (context) => {
  const { w, session, edit } = await bench(context, { language });
  await session();
  w.types(PROJECT, "Client", [NEW_ORG]);
  w.types(PROJECT, "Summary", "Typed.");
  w.types(PROJECT, BUDGET!, "95000 EUR");
  await session();
  const told = async () => inLanguage(language, async () => editsStillIn(await Workspace.open(await openBrain({ brainFlag: w.dir, env: {} })))[0]!);
  const all = await told();
  assert.deepEqual([all.items.map(({ letter }) => letter), all.text.endsWith(whole)], [["a", "b", "c"], true], all.text);
  const { property } = all.items[1]!;
  await edit(PROJECT_PATH, (a) => { if (property === "Client") delete a.client; else if (property === "Summary") a.summary = "Later."; else a.facts.budget = "1 EUR"; });
  const left = await told();
  assert.deepEqual([left.items.map(({ letter }) => letter), left.text.endsWith(hint), left.text.includes("b) ")], [["a", "c"], true, false], left.text);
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
  const other = done[1 - winner]!.json?.error;
  assert.ok(other?.code === "WRITE_CONFLICT" || (other?.code === "PLAN_STALE" && other.details?.reason === "OTHER_APPLY"), JSON.stringify(other));
  assert.equal((await w.run(apply.slice(4))).json?.error?.code, "PLAN_APPLIED", "run again, as both refusals say, it finds the plan applied");
  assert.deepEqual([(await state()).taken.length, (await attributes(PROJECT_PATH)).timeline.filter((entry: Json) => entry.value === "95000 EUR").length], [1, 1]);
});

const properties = async (w: World): Promise<string[]> => (await w.ok(["sync", "edits"])).items.map((item: Json) => item.property).sort();

test("the first plan after the switch asks about everything, what it couldn't read then included, and only later edits come in (cli §5.14.24)", async (context) => {
  const { w, session, state } = await bench(context, { on: false });
  await session();
  w.pages.get(PROJECT)!.loose = "call legal";
  w.types(PROJECT, BUDGET!, "typed before");
  w.types(PROJECT, "Client", ["f0000000-0000-4000-8000-000000000009"]);
  w.minute += 1;
  await w.ok(["sync", "edits", "on"]);
  w.on = true;
  assert.deepEqual((await state()).edits_from, { on: w.now() });
  w.types(MARIA, "Role", "typed after");
  assert.equal(await session(), null, "all it finds is asked");
  assert.deepEqual(await properties(w), [BUDGET, "Role"]);
  assert.deepEqual((await state()).edits_from.unread?.map((one: string) => one.slice(13)), ["Client", "Key Facts"]);
  w.pages.get(PROJECT)!.loose = null;
  w.types(PROJECT, LAUNCH!, "typed late");
  w.types(PROJECT, "Client", [NEW_ORG]);
  w.types(MARIA, "Summary", "This comes in");
  assert.deepEqual((await session())!.items.map((item: Json) => item.property), ["Summary"]);
  assert.deepEqual(await properties(w), ["Client", BUDGET, LAUNCH, "Role"].sort());
  assert.equal((await state()).edits_from.unread, undefined, "compared by now");
  w.types(PROJECT, "People", []);
  w.types(PROJECT, "Summary", "This too");
  assert.deepEqual((await session())!.items.map((item: Json) => item.property), ["Summary"]);
});

test("a pull from before the switch is no first plan, and conditions that come back by themselves start with a question again (cli §5.14.24)", async (context) => {
  const { w, session, configure, state } = await bench(context, { on: false });
  await session();
  w.types(PROJECT, "Summary", "Typed between the read and the switch");
  await w.ok(["sync", "edits", "on"]);
  w.on = true;
  assert.equal(await session(), null);
  assert.deepEqual(await properties(w), ["Summary"]);
  w.types(MARIA, "Role", "One");
  assert.equal((await session())!.items.length, 1);
  await configure(({ notion }) => { notion.shared = true; });
  await session();
  assert.equal((await state()).edits_from, undefined);
  w.types(MARIA, "Role", "While others could edit");
  await configure(({ notion }) => { notion.shared = false; });
  assert.equal(await session(), null, "the first plan after they hold again asks");
  w.types(MARIA, "Summary", "After");
  assert.equal((await session())!.items.length, 1);
});

test("with no private copy by choice an edit is asked about, and counts once there is one: the first plan asks, the next takes it in (0197 §4, cli §5.14.24)", async (context) => {
  const { w, session } = await bench(context);
  const git = (...args: string[]) => promisify(execFile)("git", args, { cwd: w.dir });
  await session();
  await git("remote", "remove", "origin");
  await w.ok(["log", "setup", "-", "step=backup", "result=declined"]);
  w.types(PROJECT, "Summary", "Typed with no copy");
  assert.equal(await session(), null);
  assert.deepEqual([(await w.ok(["sync", "edits"])).why, await properties(w)], ["NO_BACKUP", ["Summary"]]);

  await git("remote", "add", "origin", GITHUB_ADDRESS);
  await git("push", "-qu", "origin", "main");
  await w.ok(["log", "setup", "-", "step=backup", "result=done"]);
  assert.equal(await session(), null, "the first plan after the copy asks");
  w.types(MARIA, "Role", "Typed with a copy");
  assert.deepEqual((await session())!.items.length, 1);
});

const OFFER = "Until now I've asked you before taking in what you change in Notion. I can take it in right away and show you each change, with a way to put it back. I'll still ask when more than 5 values change at once, or when something is deleted. I can't tell your changes from those of an AI you connected. ";
const OFERTA = "Hasta ahora te pregunto antes de tomar lo que cambias en Notion. Puedo tomarlo enseguida y mostrarte cada cambio, con la forma de volver a lo de antes. Te seguiré preguntando si cambian más de 5 valores a la vez o si se borra algo. No puedo distinguir tus cambios de los de una IA que conectaste. ";

test("a brain that never answered is offered it while it has a backup and nobody said that others edit, in both languages, and never in a scheduled run (0191 §7, cli §5.14.24)", async (context) => {
  const { w, configure } = await bench(context, { on: false });
  const offer = async (change: (config: Json) => void = () => {}): Promise<unknown> => { await configure(change); return (await w.ok(["sync", "edits"])).offer; };
  assert.equal(await offer(), `${OFFER}Shall I do it? (yes / no)`);
  assert.equal(await offer(({ notion }) => { delete notion.shared; }), `${OFFER}This is only for a Notion that nobody else edits. Shall I do it? (yes, only I edit it / no / others edit it too)`);
  assert.equal(await offer(({ settings }) => { settings.language = "es"; }), `${OFERTA}Esto es solo para un Notion que nadie más edita. ¿Lo hago así? (sí, solo yo lo edito / no / otras personas también lo editan)`);
  assert.equal(await offer(({ notion }) => { notion.shared = false; }), `${OFERTA}¿Lo hago así? (sí / no)`);
  assert.equal(await offer(({ notion }) => { notion.shared = true; }), null);
  for (const answer of [true, false]) assert.equal(await offer(({ notion, settings }) => { notion.shared = false; settings.notion_edits = answer; }), null);
  assert.ok(await offer(({ settings }) => { delete settings.notion_edits; }));
  let job = "";
  await runCli(["sync", "edits", "--brain", w.dir, "--now", w.now(), "--json"], { io: { stdout: { write: (value) => { job += value; } }, stderr: { write: () => {} } }, env: { UB_RUN_JOB: "catch-up" }, homeDirectory: w.folder });
  assert.equal(JSON.parse(job).data.offer, null);
  await writeFile(join(w.dir, ".git", "config"), "[core]\n\trepositoryformatversion = 0\n");
  assert.equal(await offer(), null, "no backup");
});

test("a brain from 0.25.0 is asked once: a yes takes in nothing that waited or was there before it, and a no stays (0191 §5 and §7, cli §5.14.24)", async (context) => {
  const { w, session, configure, attributes } = await bench(context, { on: false });
  const summary = (await attributes(PROJECT_PATH)).summary;
  w.types(PROJECT, "Summary", "Waited since before the upgrade");
  assert.equal(await session(), null);
  const asked = await w.ok(["sync", "edits"]);
  assert.deepEqual([asked.why, asked.items.length, typeof asked.offer], ["NOT_ANSWERED", 1, "string"]);
  assert.equal(typeof (await w.ok(["sync", "edits"])).offer, "string", "an answer that is neither writes nothing, so it is offered again");

  await w.ok(["sync", "edits", "off"]);
  for (let day = 0; day < 2; day += 1) { await session(); assert.equal((await w.ok(["sync", "edits"])).offer, null, "a no isn't asked again"); }

  await configure(({ settings }) => { delete settings.notion_edits; });
  w.types(MARIA, "Role", "Typed before the yes, and not read yet");
  assert.equal((await w.ok(["sync", "edits", "on"])).on, true);
  w.on = true;
  assert.equal((await w.ok(["sync", "edits"])).offer, null);
  assert.equal(await session(), null, "the first plan after the yes asks");
  assert.deepEqual(await properties(w), ["Summary", "Role"].sort());
  assert.equal((await attributes(PROJECT_PATH)).summary, summary);
  w.types(MARIA, "Summary", "Typed after");
  assert.deepEqual((await session())!.items.map((item: Json) => item.property), ["Summary"]);
  assert.equal((await attributes(PROJECT_PATH)).summary, summary, "what waited still waits");
});

test("a new brain takes edits in only once both conditions hold, and its first plan asks (0191 §7, cli §5.14.24)", async (context) => {
  const { w, session, configure } = await bench(context, { on: false });
  const made = join(w.folder, "made");
  await promisify(execFile)(process.execPath, ["--experimental-strip-types", join(import.meta.dirname, "..", "src", "cli.ts"), "init", made, "--owner", "Owner", "--no-git"]);
  const start = JSON.parse(await readFile(join(made, "brain.json"), "utf8"));
  assert.deepEqual([start.settings.notion_edits, "shared" in start.notion], [true, false]);
  await assert.rejects(readFile(join(made, "_assistant", "taken-in.json")));
  await configure(({ notion, settings }) => { delete notion.shared; settings.notion_edits = start.settings.notion_edits; });
  const git = (...args: string[]) => promisify(execFile)("git", args, { cwd: w.dir });
  await git("remote", "remove", "origin");
  const asks = async (property: string, value: string, why: string | null, label: string): Promise<void> => {
    w.types(MARIA, property, value);
    assert.equal(await session(), null, label);
    const question = await w.ok(["sync", "edits"]);
    assert.deepEqual([question.why, question.offer], [why, null], label);
  };
  await asks("Role", "One", "SHARING_UNKNOWN", "nobody said who can edit, and no backup");
  await configure(({ notion }) => { notion.shared = false; });
  await asks("Role", "Two", "NO_BACKUP", "no backup yet");
  await git("remote", "add", "origin", GITHUB_ADDRESS);
  await git("push", "-qu", "origin", "main");
  await w.ok(["log", "setup", "-", "step=backup", "result=done"]);
  w.on = true;
  await asks("Role", "Three", null, "the first plan once both hold");
  w.types(PROJECT, "Summary", "Typed after");
  assert.deepEqual((await session())!.items.map((item: Json) => item.property), ["Summary"]);
});

for (const lost of ["a shared space", "an answer taken out", "a copy whose check failed"]) test(`a condition lost and back with no sync between starts with a question: ${lost} (cli §5.14.24)`, async (context) => {
  const { w, session, scheduled, state } = await bench(context);
  const copy = (...pairs: string[]) => w.ok(["log", "setup", "-", "step=backup", ...pairs]);
  const lose = () => lost === "a shared space" ? w.ok(["config", "set", "notion.shared", "true"]) : lost === "an answer taken out" ? w.ok(["config", "unset", "notion.shared"]) : copy("result=failed", "reason=remote-public");
  const back = () => lost === "a copy whose check failed" ? copy("result=done") : w.ok(["config", "set", "notion.shared", "false"]);
  const files = [{ path: "_assistant/taken-in.json", action: "updated" }];
  await session();
  w.types(MARIA, "Role", "Before");
  await scheduled();
  assert.equal((await state()).queued.length, 1);
  w.minute += 1;
  assert.deepEqual((await lose()).files, files);
  assert.deepEqual([(await state()).edits_from, (await state()).queued], [undefined, undefined]);
  w.types(PROJECT, "Summary", "In the gap");
  assert.deepEqual((await back()).files, files);
  assert.deepEqual((await state()).edits_from, { on: w.now() });
  assert.equal((await back()).files, undefined, "the same answer again marks nothing");
  assert.equal(await session(), null);
  assert.deepEqual(await properties(w), ["Role", "Summary"]);
  w.types(MARIA, "Summary", "After");
  assert.deepEqual((await session())!.items.map(({ property }: Json) => property), ["Summary"]);
});

test("only I can edit it is kept before any read of Notion, and in a brain that never answered or said no it marks nothing (cli §5.14.24)", async (context) => {
  const { w, configure } = await bench(context, { on: false });
  for (const answer of [undefined, false, true]) {
    await configure(({ notion, settings }) => { delete notion.shared; if (answer === undefined) delete settings.notion_edits; else settings.notion_edits = answer; });
    const { files } = await w.ok(["config", "set", "notion.shared", "false"]);
    const { settings, notion } = JSON.parse(await readFile(join(w.dir, "brain.json"), "utf8"));
    assert.deepEqual([notion.shared, settings.notion_edits, files !== undefined], [false, answer, answer === true]);
  }
});

test("what was asked about by any command leaves the queue, and never comes in by itself (cli §5.14.24)", async (context) => {
  const { w, session, scheduled, state } = await bench(context);
  await session();
  w.types(PROJECT, "Summary", "One");
  w.types(MARIA, "Role", "Two");
  await scheduled();
  assert.equal((await state()).queued.length, 2);
  w.minute += 5;
  await w.pull(false, true, false);
  const planned = w.planFile();
  const question = await w.ok(["sync", "edits"]);
  assert.equal((await state()).queued, undefined, "the question was shown");
  const applied = await w.ok(["sync", "apply", "--input", planned, "--take-edits"]);
  assert.equal(applied.edits, null, "a plan from before the question takes nothing in");
  await scheduled();
  assert.equal((await state()).queued, undefined);
  assert.equal(await session(), null);
  assert.equal((await w.ok(["sync", "edits"])).list, question.list);

  w.types(GOAL, "Why", "Three");
  w.types(MARIA, "Summary", "Four");
  await scheduled();
  assert.equal((await state()).queued.length, 2);
  const { items } = (await w.ok(["proposal", "list", "--waiting"])).waiting.reduce((all: Json, one: Json) => ({ items: [...all.items, one] }), { items: [] });
  const four = items.find((item: Json) => item.after === "Four");
  await w.run(["apply", "--input", await w.file({ decisions: [{ proposal: four.id, action: "reject", decided_at: w.now(), decided_by: "chat" }] })]);
  assert.equal((await state()).queued.length, 1, "an answer to one leaves the other queued");
  await w.run(["apply", "--input", await w.file({ list: "0000000000000000", decisions: [{ proposal: four.id, action: "reject", decided_at: w.now(), decided_by: "chat" }] })]);
  assert.equal((await state()).queued, undefined, "the reply that shows another list asks about all of it");
});

test("a queued value that the person made unreadable since isn't taken in, and is asked about (cli §5.14.24)", async (context) => {
  const { w, session, scheduled, attributes } = await bench(context);
  await session();
  const { facts: { budget } } = await attributes(PROJECT_PATH);
  w.types(PROJECT, BUDGET!, "95000 EUR");
  await scheduled();
  w.pages.get(PROJECT)!.loose = "Budget: 99000 EUR";
  w.types(PROJECT, "Summary", "Typed.");
  assert.deepEqual((await session())!.items.map((item: Json) => item.property), ["Summary"]);
  assert.equal((await attributes(PROJECT_PATH)).facts.budget, budget);
  assert.deepEqual(await properties(w), [BUDGET]);
});

test("a queued value whose page is gone isn't taken in (cli §5.14.24)", async (context) => {
  const { w, session, scheduled, attributes } = await bench(context);
  await session();
  const { why } = await attributes("goals/grow-consulting-to-10k-eur-per-month.md");
  w.types(GOAL, "Why", "Typed.");
  await scheduled();
  w.pages.delete(GOAL);
  w.minute += 5;
  await w.pull(true, true, true).catch(() => undefined);
  assert.equal((await attributes("goals/grow-consulting-to-10k-eur-per-month.md")).why, why);
});

test("four typed and two taken away are six, so all are asked (cli §5.14.24)", async (context) => {
  const { w, session } = await bench(context);
  await session();
  for (const [page, name, value] of [[PROJECT, "Summary", "1"], [PROJECT, BUDGET, "2"], [MARIA, "Role", "3"], [GOAL, "Why", "4"], [PROJECT, LAUNCH, null], [PROJECT, "Client", []]] as const) w.types(page, name!, value);
  assert.equal(await session(), null);
  const { items, deleted } = await w.ok(["sync", "edits"]);
  assert.equal(items.length + deleted.items.length, 6);
});

test("a session leaves nothing queued, also when it took nothing in (cli §5.14.24)", async (context) => {
  const { w, session, scheduled, state } = await bench(context);
  await session();
  for (const [page, name] of [[PROJECT, "Summary"], [PROJECT, BUDGET], [PROJECT, LAUNCH], [MARIA, "Role"], [MARIA, "Summary"], [GOAL, "Why"]] as const) w.types(page, name!, `typed ${name}`);
  await scheduled();
  assert.equal((await state()).queued.length, 6);
  assert.equal(await session(), null);
  assert.equal((await state()).queued, undefined);
});

for (const [language, line] of [["en", /: .* → Typed as a sentence\. To put it back: undo 1\.$/], ["es", /: .* → Typed as a sentence\. Para volver a lo de antes: deshaz 1\.$/]] as const) test(`a value that ends in a full stop gets no second one (${language})`, async (context) => {
  const { w, session } = await bench(context, { language });
  await session();
  w.types(PROJECT, "Summary", "Typed as a sentence.");
  assert.match((await session())!.text, line);
});

test("after an undo, the reply says what Notion has: another fact that waits, a newer value, and of several which ones (cli §5.14.24)", async (context) => {
  const { w, session, attributes, edit, undo } = await bench(context);
  await session();
  const { title } = await attributes(PROJECT_PATH);
  const publish = (): Promise<void> => { w.typed.clear(); return w.publish("program", { page: PROJECT, name: BUDGET!, field: "facts.budget", kind: "text" }, null); };
  w.types(PROJECT, BUDGET!, "95000 EUR");
  w.types(MARIA, "Role", "Lead");
  w.types(PROJECT, LAUNCH!, null);
  await session();
  await undo("1");
  await publish();
  const several = await undo("1", "--check");
  assert.deepEqual(several.items.map(({ letter, in_notion, because }: Json) => [letter, in_notion, because]), [["a", false, "SAME_FIELD_ASKED"], ["b", true, null]]);
  assert.match(several.text, /^These are back to what they were in your brain:\n.*\n.*\nIn your Notion too: b\.\na: Your Notion still has the other value: Launch date, in the same field, waits for your answer first\. Say "what needs my decision", and then I write this one too\.\nThe history/);
  w.types(MARIA, "Role", "Chief");
  await session();
  w.types(MARIA, "Role", "Advisor");
  await w.pull(true, false, true);
  await undo("2");
  await publish();
  assert.match((await undo("2", "--check")).text, /again in your brain\. Your Notion still has "Advisor": you changed it there, and that waits for your answer\. Say "what needs my decision"\. The history/);
  assert.match((await undo("1", "--check", "--only", "a")).text, new RegExp(`^${title} · Budget is .* again in your brain\\. Your Notion still has the other value`));
  await edit(PROJECT_PATH, (a) => { a.facts.budget = "90000 EUR"; a.timeline.push({ field: "budget", value: "90000 EUR", from: "2026-12-10", learned: "2026-12-10", source: "mtg-5r2k8v3a", assessment: "accepted" }); });
  const changedAgain = await undo("1", "--check", "--only", "a");
  assert.equal(changedAgain.items[0].because, "BRAIN_CHANGED");
  assert.equal(changedAgain.text, `${title} · Budget has changed in your brain since I put it back: it is "90000 EUR" now.\n`);
  const both = await undo("1", "--check");
  assert.deepEqual(both.items.map(({ letter, because }: Json) => [letter, because]), [["a", "BRAIN_CHANGED"], ["b", "ASKED"]]);
  assert.match(both.text, /^.* · Role is .* again in your brain\. .*\n.* · Budget has changed in your brain since/);
  assert.equal((await w.run(["sync", "undo", "1", "--check", "--changed-too", "prp-00000000"])).json.error.code, "USAGE");
});

test("a render names every value it keeps back, and why, in its reply and beside a saved file (cli §5.14.4)", async (context) => {
  const { w, session, edit } = await bench(context, { on: false });
  await session();
  w.types(PROJECT, LAUNCH!, null);
  w.types(PROJECT, "Client", ["f0000000-0000-4000-8000-000000000009"]);
  await session();
  await edit(PROJECT_PATH, (a) => { a.facts.budget = "1 EUR"; a.client = "org-aaaa0002"; a.timeline.push({ field: "budget", value: "1 EUR", from: "2026-12-10", learned: "2026-12-10", source: "mtg-5r2k8v3a", assessment: "accepted" }); });
  const project = w.pages.get(PROJECT)!.note;
  const command = ["sync", "render", "--ids", project, "--plan", w.planFile()];
  const held = [{ id: project, property: "Client", reason: "UNRESOLVED_RELATION" }, { id: project, property: "Key Facts", reason: "ASKED" }];
  const byName = (list: Json[]): Json[] => [...list].sort((a, b) => a.property.localeCompare(b.property));
  assert.deepEqual(byName((await w.ok(command)).held), held);
  const saved = await w.ok([...command, "--output", join(w.folder, "render.json")]);
  assert.deepEqual([byName(saved.held), saved.counts.held], [held, 2]);
});

test("an undo leaves the brain as it is when the value before it may repeat something excluded, and says so (cli §5.14.24)", async (context) => {
  const { w, session, attributes, edit, undo } = await bench(context);
  await edit(PROJECT_PATH, (a) => { a.sources = [...(a.sources ?? []), `notion:${EXCLUDED}`]; });
  await session();
  const { title } = await attributes(PROJECT_PATH);
  w.types(PROJECT, BUDGET!, "95000 EUR");
  w.types(PROJECT, "Summary", "Typed.");
  w.types(PROJECT, "Client", [NEW_ORG]);
  w.types(MARIA, "Summary", "Typed too.");
  await session();
  await mkdir(join(w.dir, "_suppressions"), { recursive: true });
  const file = join(w.dir, "_suppressions", `${EXCLUDED}.json`);
  const record = (status: string) => writeFile(file, JSON.stringify({ input: EXCLUDED, records: [{ version: 2, passages: [{ extract_of: EXCLUDED, transcript_hash: "a".repeat(64), n: 2 }], full_copies: [], status }] }));
  await record("active");
  const back = await undo("1");
  const { facts, summary, client } = await attributes(PROJECT_PATH);
  assert.deepEqual([facts.budget, summary, client !== "org-aaaa0001", (await attributes(MARIA_PATH)).summary !== "Typed too."], ["95000 EUR", "Typed.", true, true]);
  assert.equal(back.stuck.length, 2);
  assert.match(back.text, /I left .* · Budget as it is: the value before it may repeat something you excluded\./);
  assert.doesNotMatch(JSON.stringify(back), /80000/);
  assert.match((await undo("1", "--check")).text, /I left .* · Summary as it is: the value before it may repeat something you excluded\.\n/);
  await record("reconciled");
  await edit(PROJECT_PATH, (a) => { a.lineage_cleared = [EXCLUDED]; a.timeline = a.timeline.filter((entry: Json) => entry.value !== "80000 EUR"); });
  assert.equal((await undo("1")).stuck.length, 2, "cleaned since, the proposal still holds the old text");
  assert.equal((await attributes(PROJECT_PATH)).title, title);
});

const factsRead = async (w: World, id: string): Promise<string> => JSON.stringify(await w.ok(["query", "--read", id]));

test("a value an undo put back is hidden when its source is excluded afterwards, and one the person typed still shows (#951 item 53, eligibility §9.5)", async (context) => {
  const { w, session, attributes, edit, undo } = await bench(context);
  await edit(PROJECT_PATH, (a) => { a.timeline = a.timeline.map((entry: Json) => entry.field === "budget" ? { ...entry, source: `notion:${EXCLUDED}`, expires: "2027-03-31", stance: "fact" } : entry); });
  await edit(MARIA_PATH, (a) => { a.facts.role = "Head of sales"; a.timeline = [{ field: "role", value: "Head of sales", from: "2026-12-01", learned: "2026-12-01", source: "notion-edit", assessment: "accepted" }]; });
  await session();
  const [project, maria] = [(await attributes(PROJECT_PATH)).id, (await attributes(MARIA_PATH)).id];
  w.types(PROJECT, BUDGET!, "95000 EUR");
  w.types(MARIA, "Role", "Lead");
  await session();
  await undo("1");
  const back = (await attributes(PROJECT_PATH)).timeline.filter((entry: Json) => entry.field === "budget");
  assert.deepEqual(back.map(({ value, assessment }: Json) => [value, assessment]), [["80000 EUR", "superseded"], ["95000 EUR", "superseded"], ["80000 EUR", "accepted"]]);
  const { source, expires, stance, until } = back.at(-1);
  assert.deepEqual({ source, expires, stance, until }, { source: `notion:${EXCLUDED}`, expires: "2027-03-31", stance: "fact", until: undefined }, "it comes back with where it came from");
  assert.match(await factsRead(w, project), /80000 EUR/, "nothing is hidden before the exclusion");
  await exclude(w.dir);
  assert.doesNotMatch(await factsRead(w, project), /80000 EUR/);
  assert.match(await factsRead(w, maria), /Head of sales/, "the person's own value rests on no excluded source");
  assert.doesNotMatch((await undo("1", "--check")).text, /80000 EUR/);
});

for (const [language, hidden, asked, checked] of [
  ["en", "a value you excluded", "Role has changed since: it is \"a value you excluded\" now.", "Role has changed in your brain since I put it back: it is \"a value you excluded\" now."],
  ["es", "un valor que excluiste", "Role cambió después: ahora es «un valor que excluiste».", "Role cambió en tu cerebro después de que lo puse de vuelta: ahora es «un valor que excluiste»."],
] as const) test(`what the brain has now is never said when its source was excluded: the undo and its check, ${language} (cli §5.14.24)`, async (context) => {
  const { w, session, edit, undo } = await bench(context, { language });
  await session();
  w.types(MARIA, "Role", "Lead");
  await session();
  const brainHasASecret = (value: string): Promise<void> => edit(MARIA_PATH, (a) => { a.facts.role = value; a.timeline = [...(a.timeline ?? []), { field: "role", value, from: "2026-12-10", learned: "2026-12-10", source: `notion:${EXCLUDED}`, assessment: "accepted" }]; });
  const excluded = async (status: string): Promise<void> => {
    await mkdir(join(w.dir, "_suppressions"), { recursive: true });
    await writeFile(join(w.dir, "_suppressions", `${EXCLUDED}.json`), JSON.stringify({ input: EXCLUDED, records: [{ version: 2, passages: [{ extract_of: EXCLUDED, transcript_hash: "a".repeat(64), n: 2 }], full_copies: [], status }] }));
  };
  await brainHasASecret("Secret one");
  assert.match((await undo("1")).text, /Secret one/, "nothing is hidden before the exclusion");
  await excluded("active");
  const question = await w.run(["sync", "undo", "1"]);
  assert.equal(question.json.data.asks, true);
  assert.ok(question.json.data.text.includes(asked), question.stdout);
  await undo("1", "--changed-too", question.json.data.changed[0].id);
  await brainHasASecret("Secret two");
  const check = await w.run(["sync", "undo", "1", "--check"]);
  assert.equal(check.json.data.items[0].because, "BRAIN_CHANGED");
  assert.ok(check.json.data.text.includes(checked), check.stdout);
  for (const { stdout } of [question, check, await w.run(["sync", "edits", "--all"])]) assert.doesNotMatch(stdout, /Secret/);
  assert.ok(question.stdout.includes(hidden));
});

test("what came in is said until it was: by an error too, once, and a scheduled run keeps it for a session (cli §5.14.23)", async (context) => {
  const { w, session } = await bench(context);
  await session();
  w.types(MARIA, "Role", "Lead");
  w.minute += 5;
  await w.pull(false, true, false);
  const command = ["sync", "apply", "--input", w.planFile(), "--take-edits"];
  const text = (await w.ok(command)).edits.text as string;
  const path = join(w.dir, "_assistant", "taken-in-unfinished.json");
  await assert.rejects(readFile(path), "it was said, so nothing is kept");
  const said = { command: "edits", n: 1, exclusions: exclusionsMark(w.dir), data: { n: 1, items: [], text } };
  const kept = { version: 1, ...said, at: w.now(), steps: [], log: [], earlier: [{ ...said, data: { ...said.data, text: "Said by nobody yet." } }] };
  await writeFile(path, JSON.stringify(kept));
  let job = "";
  await runCli(["sync", "edits", "--brain", w.dir, "--now", w.now(), "--json"], { io: { stdout: { write: (value) => { job += value; } }, stderr: { write: () => {} } }, env: { UB_RUN_JOB: "catch-up" }, homeDirectory: w.folder });
  assert.ok(job.startsWith('{"ok":true') && !job.includes("TAKEN_IN_FINISHED"), job);
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")), kept);
  const refused = await w.run(command);
  assert.equal(refused.json.error.code, "PLAN_APPLIED");
  assert.deepEqual(refused.json.warnings.map(({ code, message }: Json) => [code, message.includes(text), message.includes("Said by nobody yet.")]), [["TAKEN_IN_FINISHED", true, true]]);
  assert.deepEqual((await w.run(["status"])).json.warnings.filter(({ code }: Json) => code === "TAKEN_IN_FINISHED"), []);
});

for (const [language, goes, gone] of [
  ["en", "the new day is 15 Jul 2027. Your Notion had 2 Jul 2027, 10:00 (UTC-06:00). Your brain keeps only the day, so the rest goes from your Notion when I write it.", "your brain has no date any more. Your Notion had 2 Jul 2027, 09:00 (UTC-06:00). It goes from your Notion when I write it."],
  ["es", "el nuevo día es el 15 jul 2027. Tu Notion tenía 2 jul 2027, 10:00 (UTC-06:00). Tu cerebro guarda solo el día, así que lo demás se va de tu Notion cuando lo escriba.", "tu cerebro ya no tiene fecha. Tu Notion tenía 2 jul 2027, 09:00 (UTC-06:00). Se va de tu Notion cuando lo escriba."],
] as const) test(`the time of a goal's Deadline stays in Notion while the day is the same, and its going is said, ${language} (cli §5.14.2, §5.14.4, #951 item 44)`, async (context) => {
  const { w, session, edit } = await bench(context, { language });
  await session();
  const goal = w.pages.get(GOAL)!;
  const path = (await readdir(join(w.dir, "goals"))).map((name) => `goals/${name}`).find((name) => name.endsWith(".md"))!;
  const attributes = async (): Promise<Json> => parseFrontmatter(await readFile(join(w.dir, path), "utf8")).attributes as Json;
  const toSend = async (): Promise<{ item: Json | undefined; warnings: Json[] }> => { const run = await w.run(["sync", "render", "--ids", goal.note, "--plan", w.planFile()]); return { item: run.json.data.items[0], warnings: run.json.warnings.filter(({ code }: Json) => code === "TIME_GOES") }; };
  const inBrain = String((await attributes()).facts.deadline);
  const day = `${inBrain}-01`.slice(0, 10);
  w.types(GOAL, "Deadline", { start: `${day}T10:00:00.000-06:00`, end: null });
  assert.equal(await session(), null, "the same day is no edit");
  assert.equal((await attributes()).facts.deadline, inBrain);
  assert.equal(((await w.ok(["sync", "edits"])).items as Json[]).length, 0);
  assert.deepEqual((await attributes()).notion_published.Deadline, { start: `${day}T10:00:00.000-06:00`, end: null });
  await edit(path, (a) => { a.summary = "Another summary."; });
  const same = await toSend();
  assert.deepEqual(["Summary" in same.item!.properties, "Deadline" in same.item!.properties, same.warnings], [true, false, []]);
  assert.deepEqual(same.item!.published.Deadline, { start: `${day}T10:00:00.000-06:00`, end: null });
  w.types(GOAL, "Deadline", { start: "2027-07-02T10:00:00.000-06:00", end: null });
  assert.match((await session())!.text, /2027-07-02\. /);
  assert.equal((await attributes()).facts.deadline, "2027-07-02");
  assert.equal("Deadline" in (await toSend()).item!.properties, false);
  await edit(path, (a) => { a.facts.deadline = "2027-07-15"; a.timeline.push({ field: "deadline", value: "2027-07-15", from: "2026-12-10", learned: "2026-12-10", source: "mtg-5r2k8v3a", assessment: "accepted" }); });
  const moved = await toSend();
  assert.equal(moved.item!.properties.Deadline.value.start, "2027-07-15");
  assert.ok(moved.warnings[0]!.message.endsWith(`Deadline: ${goes}`), JSON.stringify(moved.warnings));

  w.types(GOAL, "Deadline", { start: "2027-07-02T09:00:00.000-06:00", end: null });
  assert.equal(await session(), null, "a time typed beside the day last sent is no edit, with another day in the brain");
  assert.equal(((await w.ok(["sync", "edits"])).items as Json[]).length, 0);
  assert.equal((await attributes()).facts.deadline, "2027-07-15");
  const typed = await toSend();
  assert.deepEqual([typed.item!.properties.Deadline.value.start, typed.warnings.length], ["2027-07-15", 1]);
  assert.match(typed.warnings[0]!.message, /2027, 09:00/, "what goes is what Notion has now");

  await edit(path, (a) => { delete a.facts.deadline; a.timeline = a.timeline.filter(({ field }: Json) => field !== "deadline"); });
  const emptied = await toSend();
  assert.equal(emptied.item!.properties.Deadline.value, null);
  assert.ok(emptied.warnings[0]!.message.endsWith(`Deadline: ${gone}`), JSON.stringify(emptied.warnings));
});

const exclude = async (dir: string): Promise<void> => {
  await mkdir(join(dir, "_suppressions"), { recursive: true });
  await writeFile(join(dir, "_suppressions", `${EXCLUDED}.json`), JSON.stringify({ input: EXCLUDED, records: [{ version: 2, passages: [{ extract_of: EXCLUDED, transcript_hash: "a".repeat(64), n: 2 }], full_copies: [], status: "active" }] }));
};

for (const [language, hidden, line] of [
  ["en", "a value you excluded", "Budget: a value you excluded → 95000 EUR"],
  ["es", "un valor que excluiste", "Budget: un valor que excluiste → 95000 EUR"],
] as const) test(`a text told later is made again with what is excluded by then, ${language} (cli §5.14.24)`, async (context) => {
  const { w, session, edit, attributes } = await bench(context, { language });
  await edit(PROJECT_PATH, (a) => { a.sources = [...(a.sources ?? []), `notion:${EXCLUDED}`]; });
  const { summary } = await attributes(PROJECT_PATH);
  await session();
  w.types(PROJECT, BUDGET!, "95000 EUR");
  w.types(PROJECT, "Summary", "Typed.");
  w.minute += 5;
  await w.pull(false, true, false);
  const path = join(w.dir, "_assistant", "taken-in-unfinished.json");
  const left = async (command: readonly string[], until: (kept: Json) => boolean): Promise<void> => {
    const start = join(w.folder, `start-${command[1]}`);
    await cp(w.dir, start, { recursive: true });
    for (let writes = 1; ; writes += 1) {
      assert.ok(w.cutRun(command, writes).cut, `${command[1]} ended before it was cut there`);
      const kept = await readFile(path, "utf8").then(JSON.parse, () => null);
      if (kept !== null && until(kept)) return;
      await rm(w.dir, { recursive: true, force: true, maxRetries: 5 });
      await cp(start, w.dir, { recursive: true });
    }
  };
  const finished = (run: { json: Json }): string => run.json.warnings.find(({ code }: Json) => code === "TAKEN_IN_FINISHED")?.message ?? "";
  const apply = ["sync", "apply", "--input", w.planFile(), "--take-edits"];
  await left(apply, ({ steps }) => steps.length > 0);
  const before = join(w.folder, "before");
  await cp(w.dir, before, { recursive: true });
  assert.match(finished(await w.run(["status"])), /80000 EUR/, "nothing is hidden when nothing was excluded");
  await rm(w.dir, { recursive: true, force: true, maxRetries: 5 });
  await cp(before, w.dir, { recursive: true });
  await exclude(w.dir);
  const scheduled = await readFile(path, "utf8");
  const told = await w.run(["status"]);
  assert.ok(finished(told).includes(line), finished(told));
  assert.doesNotMatch(told.stdout, /80000 EUR/);
  assert.match(finished(told), /→ Typed\./, "what was typed in Notion is the person's own");
  assert.match(scheduled, /80000 EUR/);
  await assert.rejects(readFile(path), "said once");
  assert.equal(finished(await w.run(["status"])), "");

  await rm(join(w.dir, "_suppressions"), { recursive: true });
  await left(["sync", "undo", "1"], ({ steps }) => steps.length === 0);
  await exclude(w.dir);
  const same = await w.run(["sync", "undo", "1"]);
  assert.ok(!same.stdout.includes(summary), same.stdout);
  assert.ok(same.json.data.text.includes(hidden), same.stdout);
  assert.equal(same.json.data.n, 1);
  await assert.rejects(readFile(path));
  assert.ok((await w.ok(["sync", "undo", "1", "--check"])).text.includes(hidden));
});

async function withheldBench(context: TestContext, { excludedFirst = true } = {}) {
  const b = await bench(context);
  const { w, edit, session, attributes } = b;
  await edit(PROJECT_PATH, (a) => { a.sources = [...(a.sources ?? []), `notion:${EXCLUDED}`]; });
  await edit(MARIA_PATH, (a) => { a.sources = [...(a.sources ?? []), `notion:${EXCLUDED}`]; });
  await session();
  const [project, maria] = [await attributes(PROJECT_PATH), await attributes(MARIA_PATH)];
  if (excludedFirst) {
    await exclude(w.dir);
    w.types(PROJECT, "Summary", "Asked before.");
    await session();
    await w.publish("program", { page: MARIA, name: "Summary", field: "summary", kind: "text" }, null);
    assert.ok(!String(w.valueOf(MARIA, "Summary")).includes(maria.summary), "what was excluded has left Notion");
  }
  const edits = async (): Promise<Json[]> => {
    const all = await Promise.all((await readdir(join(w.dir, "_proposals"))).filter((name) => name.endsWith(".md")).map((name) => attributes(`_proposals/${name}`)));
    return all.filter(({ kind, source }) => kind === "notion_correction" && [PROJECT, MARIA].includes(String(source).replace("notion:", ""))).map(({ status, target, field, before, after }) => ({ status, target, field, before, after })).sort((x, y) => `${x.target} ${x.field}`.localeCompare(`${y.target} ${y.field}`));
  };
  const planned = async (): Promise<Json> => { w.minute += 5; await w.pull(false, true, false); return JSON.parse(await readFile(w.planFile(), "utf8")); };
  w.types(PROJECT, BUDGET!, "95000 EUR");
  w.types(MARIA, "Summary", "Typed.");
  w.types(PROJECT, "Summary", "Asked again.");
  const wanted: Json[] = [
    { status: "applied", target: maria.id, field: "summary", before: maria.summary, after: "Typed." },
    { status: "applied", target: project.id, field: "facts.budget", before: "80000 EUR", after: "95000 EUR" },
    { status: excludedFirst ? "pending" : "applied", target: project.id, field: "summary", before: project.summary, after: "Asked again." },
  ];
  return { ...b, edits, planned, wanted, shape: ({ corrections }: Json): unknown[] => corrections.map((item: Json) => [item.field, item.before_withheld ?? false, Object.hasOwn(item, "before"), item.takes ?? false]), old: (said: string): boolean => ["80000 EUR", maria.summary, project.summary].some((value) => said.includes(value)) };
}

test("sync plan withholds an old value that may repeat something excluded, says so, and the proposal keeps it (#951 item 52)", async (context) => {
  const { w, planned, edits, wanted, shape, old } = await withheldBench(context);
  const plan = await planned();
  assert.deepEqual(shape(plan), [["facts.budget", true, false, true], ["summary", true, false, false], ["summary", true, false, true]]);
  assert.equal(old(JSON.stringify(plan.corrections)), false);
  for (const flags of [["--dry-run"], []]) {
    const run = await w.run(["sync", "apply", "--input", w.planFile(), "--take-edits", ...flags]);
    assert.equal(run.code, 0, run.stdout);
    assert.equal(old(run.stdout), false, run.stdout);
    assert.deepEqual(run.json.data.corrections.map(({ field, result }: Json) => [field, result]), [["facts.budget", "taken"], ["summary", "updated"], ["summary", "taken"]]);
  }
  assert.deepEqual(await edits(), wanted);
});

test("a conflict withholds the brain's value of a fact that may repeat something excluded, and a Lifecycle's stays (#951 item 52)", async (context) => {
  const { w } = await withheldBench(context);
  const workspace = await Workspace.open(await openBrain({ brainFlag: w.dir, env: {} }));
  const brain_id = workspace.notes.find(({ path }) => path === PROJECT_PATH)!.id;
  const fact = { code: "AMBIGUOUS_PERSON", property: "Key Facts/budget", brain_id, notion_value: "Robin" };
  const lifecycle = { code: "BOTH_CHANGED", property: "Lifecycle", brain_id, brain_value: "draft" };
  const plan = { corrections: [], conflicts: [{ ...fact, brain_value: "80000 EUR" }, lifecycle] };
  withholdExcluded(workspace, plan);
  assert.deepEqual(plan.conflicts, [{ ...fact, brain_value_withheld: true }, lifecycle]);
});

test("an exclusion between the plan and its apply: the plan that holds the value is applied, and no reply says it (#951 item 52)", async (context) => {
  const { w, planned, edits, wanted, shape, old } = await withheldBench(context, { excludedFirst: false });
  assert.deepEqual(shape(await planned()), [["facts.budget", false, true, true], ["summary", false, true, true], ["summary", false, true, true]], "nothing is withheld when nothing was excluded");
  await exclude(w.dir);
  const run = await w.run(["sync", "apply", "--input", w.planFile(), "--take-edits"]);
  assert.equal(run.code, 0, run.stdout);
  assert.equal(old(run.stdout), false, run.stdout);
  assert.deepEqual(await edits(), wanted);
});

test("with a value withheld, a run cut at any write and run again writes each edit once, with its value (#951 item 52)", async (context) => {
  const { w, planned, edits, wanted } = await withheldBench(context);
  assert.equal((await planned()).corrections.every((item: Json) => item.before_withheld === true), true);
  const [start, minute, plan] = [join(w.folder, "withheld"), w.minute, w.planFile()];
  await cp(w.dir, start, { recursive: true });
  for (const flags of [["--take-edits"], []]) {
    const command = ["sync", "apply", "--input", plan, ...flags];
    const all: Json[] = flags.length > 0 ? wanted : wanted.map((one) => ({ ...one, status: "pending" }));
    const seen = { cuts: 0, left_for_the_next_pull: 0 };
    for (let writes = 1; ; writes += flags.length > 0 ? 1 : 3) {
      await rm(w.dir, { recursive: true, force: true, maxRetries: 5 });
      await cp(start, w.dir, { recursive: true });
      w.minute = minute;
      if (!cutAfter([...command, "--brain", w.dir, "--now", w.now(), "--json"], writes, "every-file").cut) break;
      seen.cuts += 1;
      const again = await w.run(command);
      assert.ok(again.code === 0 || again.json.error.code === "PLAN_APPLIED", `cut after ${writes} writes: ${again.stdout}`);
      const skipped = ((again.json.data?.corrections ?? []) as Json[]).filter(({ reason }) => reason === "BASELINE_CHANGED").map(({ target, field }) => `${target} ${field}`);
      assert.deepEqual(await edits(), all.flatMap((one) => !skipped.includes(`${one.target} ${one.field}`) ? [one] : one.after === "Asked again." ? [{ ...one, after: "Asked before." }] : []), `cut after ${writes} writes`);
      if (skipped.length === 0) continue;
      await planned();
      await w.ok(["sync", "apply", "--input", w.planFile()]);
      assert.deepEqual(await edits(), all, `cut after ${writes} writes, and the next pull`);
      seen.left_for_the_next_pull += 1;
    }
    assert.ok(seen.cuts > 4, JSON.stringify(seen));
  }
});

test("with a value withheld, a note changed since the plan stops it, also one whose row wasn't read, and a run that goes on never takes the changed value (#951 item 52)", async (context) => {
  const { w, planned, edits, edit } = await withheldBench(context);
  await planned();
  const command = (): string[] => ["sync", "apply", "--input", w.planFile()];
  const stale = async (): Promise<unknown[]> => { const { json } = await w.run(command()); return [json.error?.code, json.error?.details?.reason]; };
  const start = join(w.folder, "withheld");
  await cp(w.dir, start, { recursive: true });
  assert.ok(cutAfter([...command(), "--brain", w.dir, "--now", w.now(), "--json"], 1, "every-file").cut);
  assert.deepEqual((await edits()).map(({ after }) => after), ["Asked before."], "cut before its first question");
  const changed = (value: string): Promise<void> => edit(PROJECT_PATH, (a) => { a.facts.budget = value; a.timeline = a.timeline.map((entry: Json) => entry.field === "budget" && entry.assessment === "accepted" ? { ...entry, value } : entry); });
  await changed("81000 EUR");
  const { corrections } = await w.ok(command());
  assert.deepEqual(corrections.map(({ field, result, reason }: Json) => [field, result, reason]), [["facts.budget", "skipped", "BASELINE_CHANGED"], ["summary", "skipped", "BASELINE_CHANGED"], ["summary", "written", undefined]]);
  assert.deepEqual((await edits()).map(({ after }) => after), ["Typed.", "Asked before."]);

  await rm(w.dir, { recursive: true, force: true, maxRetries: 5 });
  await cp(start, w.dir, { recursive: true });
  await changed("81000 EUR");
  assert.deepEqual(await stale(), ["PLAN_STALE", "BASELINE_CHANGED"]);
  assert.deepEqual((await edits()).map(({ after }) => after), ["Asked before."]);
  await planned();
  await w.ok(command());
  await changed("82000 EUR");
  w.pages.get(PROJECT)!.edited = "2020-01-01T00:00:00Z";
  const plan = await planned();
  const follows = plan.corrections.find((item: Json) => item.field === "facts.budget");
  assert.deepEqual([follows?.before_withheld, plan.binding.compared.includes(follows?.target)], [true, false], "the waiting question follows the brain, and its row wasn't read");
  await changed("83000 EUR");
  assert.deepEqual(await stale(), ["PLAN_STALE", "BASELINE_CHANGED"]);
  await planned();
  await w.ok(command());
  assert.equal((await edits()).find(({ field }) => field === "facts.budget")!.before, "83000 EUR");
});

test("a text from before an exclusion is made again too when other work came between, and nothing is said while the exclusions can't be read (cli §5.14.24)", async (context) => {
  const { w, session, edit } = await bench(context);
  await edit(PROJECT_PATH, (a) => { a.sources = [...(a.sources ?? []), `notion:${EXCLUDED}`]; });
  await session();
  w.types(PROJECT, BUDGET!, "95000 EUR");
  w.minute += 5;
  await w.pull(false, true, false);
  await w.ok(["sync", "apply", "--input", w.planFile(), "--take-edits"]);
  const path = join(w.dir, "_assistant", "taken-in-unfinished.json");
  const first = { command: "edits", n: 1, exclusions: "sha256:before", kept: [], data: { n: 1, items: [], text: "80000 EUR" } };
  await writeFile(path, JSON.stringify({ version: 1, at: w.now(), steps: [], log: [], ...first, earlier: [first] }));
  await mkdir(join(w.dir, "_suppressions"), { recursive: true });
  await writeFile(join(w.dir, "_suppressions", "broken.json"), "{");
  const unread = await w.run(["status"]);
  assert.doesNotMatch(JSON.stringify(unread.json.warnings ?? unread.json), /80000 EUR/);
  assert.ok((await readFile(path, "utf8")).includes("80000"), "it waits");
  await rm(join(w.dir, "_suppressions", "broken.json"));
  await exclude(w.dir);
  const told = await w.run(["status"]);
  assert.doesNotMatch(told.stdout, /80000 EUR/);
  const { message } = told.json.warnings.find(({ code }: Json) => code === "TAKEN_IN_FINISHED");
  assert.equal(message.split("a value you excluded").length, 3, message);
  await assert.rejects(readFile(path));
});

for (const [language, hidden, say_left] of [["en", "a value you excluded", "the value before it may repeat something you excluded"], ["es", "un valor que excluiste", "puede repetir algo que excluiste"]] as const) test(`a value is called excluded only when it may come from what was excluded, ${language} (cli §5.14.24)`, async (context) => {
  const { w, session, edit, undo, attributes } = await bench(context, { language });
  await session();
  await exclude(w.dir);
  const { summary } = await attributes(MARIA_PATH);
  w.types(MARIA, "Summary", "New summary.");
  w.types(PROJECT, "Client", [NEW_ORG]);
  const told = (await session())!.text;
  assert.ok(told.includes(`${summary} → New summary.`), told);
  await edit(MARIA_PATH, (a) => { a.lineage_cleared = [EXCLUDED]; });
  const cleaned = (await undo("1", "--check")).text;
  assert.ok(cleaned.includes(say_left), cleaned);
  await edit(MARIA_PATH, (a) => { delete a.lineage_cleared; });
  const back = (await undo("1")).text;
  assert.ok(back.includes(summary), back);
  for (const said of [told, back, (await undo("1", "--check")).text]) assert.ok(!said.includes(hidden), said);
  await edit(MARIA_PATH, (a) => { a.sources = [...(a.sources ?? []), `notion:${EXCLUDED}`]; });
  const check = (await undo("1", "--check")).text;
  assert.ok(check.includes(hidden) && !check.includes(summary), check);
});

test("a Lifecycle alone that came in is listed by the next reply, wherever the run was cut (cli §5.14.24)", async (context) => {
  const { w, session, attributes } = await bench(context);
  await withoutTheOrgsNotionLacks(w.dir);
  await session();
  const { lifecycle } = await attributes(MARIA_PATH);
  w.types(MARIA, "Lifecycle", lifecycle === "draft" ? "Reviewed" : "Draft");
  w.minute += 5;
  await w.pull(false, true, false);
  const start = join(w.folder, "start");
  await cp(w.dir, start, { recursive: true });
  const command = ["sync", "apply", "--input", w.planFile(), "--take-edits"];
  const { edits } = await w.ok(command);
  let cuts = 0;
  for (let writes = 1; ; writes += 1) {
    await rm(w.dir, { recursive: true, force: true, maxRetries: 5 });
    await cp(start, w.dir, { recursive: true });
    const run = w.cutRun(command, writes);
    if (!run.cut) break;
    cuts += 1;
    const said = JSON.stringify(edits.text).slice(1, -1);
    const other = await w.run(["status"]);
    const cameIn = (await attributes(MARIA_PATH)).lifecycle !== lifecycle;
    assert.equal(`${run.stdout}${other.stdout}`.includes(said), cameIn, `cut after ${writes} writes, then another command: ${other.stdout}`);
    const next = await w.run(command);
    assert.ok(`${run.stdout}${other.stdout}${next.stdout}`.includes(said), `cut after ${writes} writes: ${next.stdout}`);
  }
  assert.ok(cuts >= 5, `${cuts} cuts`);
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
  const said = JSON.stringify(plain.edits.text).slice(1, -1);
  let cuts = 0; let toldByTheError = 0;
  for (let writes = 1; ; writes += 1) {
    await again(start);
    const run = w.cutRun(command, writes);
    if (!run.cut) break;
    cuts += 1;
    const next = await w.run(command);
    if (next.code !== 0 && next.json.error.code === "PLAN_APPLIED") { assert.deepEqual(await everything(w.dir), end); assert.ok(`${run.stdout}${next.stdout}`.includes(said)); toldByTheError += 1; continue; }
    assert.equal(next.code, 0, next.stdout);
    assert.deepEqual(next.json.data.edits, plain.edits, `cut after ${writes} writes`);
    assert.deepEqual(await everything(w.dir), end, `cut after ${writes} writes`);
  }
  assert.ok(cuts >= 7 && toldByTheError >= 1, `${cuts} cuts, ${toldByTheError} told by an error`);
  assert.equal((await attributes(MARIA_PATH)).facts.role, "Lead");
});
