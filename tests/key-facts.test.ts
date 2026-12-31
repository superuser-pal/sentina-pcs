import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { factLabel, readKeyFacts } from "../src/lib/key-facts.ts";
import { MARIA, NOW, PROJECT, PROJECT_PAGE, PROJECT_PATH, SUMMARY, at, bench, mariaRow, projectRow, type Bench } from "./pull-bench.ts";

const KEY_FACTS = "Key Facts";
const SENT = "Budget: 80000 EUR · Launch date: 2027-02";

test("every shape a line can have is read as a fact, or kept as text that isn't one", () => {
  const brain = { budget: "80", slogan: "Fast · Calm: always", launch_date: "2027-02" };
  const read = (text: string) => { const { facts, unread, twice } = readKeyFacts(text, [brain]); return [facts, unread, Object.keys(twice)]; };
  assert.deepEqual(read("Budget: 80 · Launch date: 2027-02 · Slogan: Fast · Calm: always"), [{ slogan: "Fast · Calm: always", budget: "80", launch_date: "2027-02" }, [], []]);
  assert.deepEqual(read("Budget: 80\nLaunch date: 2027-02\n- Tasa de IVA: 21%"), [{ budget: "80", launch_date: "2027-02", tasa_de_iva: "21%" }, [], []]);
  assert.deepEqual(read("Budget:95 · Más días: 3 ·Site: https://example.com/a"), [{ budget: "95", mas_dias: "3", site: "https://example.com/a" }, [], []]);
  assert.deepEqual(read("Call them · Nota: · https://example.com · Цена: 5 · 2027: yes · Wide:yes · Budget:"), [{ budget: "" }, ["Call them", "Nota:", "https://example.com", "Цена: 5", "2027: yes", "Wide:yes"], []]);
  assert.deepEqual(read("Budget: 80 · BUDGET: 90 · Launch date: 2027-02 · launch date: 2027-02"), [{ launch_date: "2027-02" }, [], ["budget"]]);
  assert.deepEqual(read("Budget: · Budget: 80"), [{ budget: "80" }, [], []]);
  assert.deepEqual(read("Budget: 80 · Note: Fast · Slow · Launch date: 2027-02"), [{ budget: "80", launch_date: "2027-02" }, ["Note: Fast · Slow"], []]);
  assert.deepEqual(read("Slogan: Fast · Slow: always · Budget: 80"), [{ budget: "80" }, ["Slogan: Fast · Slow: always"], []]);
  assert.deepEqual(read("Slogan: Fast · Calm: always · Slow · Budget: 80"), [{ budget: "80" }, ["Slogan: Fast · Calm: always · Slow"], []]);
  assert.deepEqual(read("Budget: 90 · Budget: 95 · or so · Launch date: 2027-02"), [{ launch_date: "2027-02" }, ["Budget: 95 · or so", "Budget: 90"], []]);
  assert.deepEqual(readKeyFacts("Slogan: Fast · Site: x", [{ slogan: "Quick · Calm" }]).facts, { slogan: "Fast", site: "x" });
  assert.deepEqual(read("Slogan: Quick · Budget: 80"), [{ slogan: "Quick", budget: "80" }, [], []]);
  assert.deepEqual(read("Team: Col·lecció"), [{ team: "Col·lecció" }, [], []]);
  assert.deepEqual(readKeyFacts("Slogan: One · Two · Budget: 80", [{}], true).facts, { slogan: "One · Two", budget: "80" });
});

async function published(context: TestContext, sent: string | null = SENT): Promise<Bench> {
  const b = await bench(context);
  await b.edit(PROJECT_PATH, (a) => { a.notion_published = { Name: "Acme website", Summary: SUMMARY, ...(sent === null ? {} : { [KEY_FACTS]: sent }), "Brain ID": PROJECT }; });
  return b;
}

const pulled = async (b: Bench, text: string | null, minute = 0, apply = true) => {
  const { path, plan } = await b.planned([{ ...projectRow({ [KEY_FACTS]: text }), last_edited: at(minute - 1) }], at(minute));
  if (apply) await b.ok(["sync", "apply", "--input", path], at(minute));
  return { path, plan };
};
const waiting = async (b: Bench): Promise<any[]> => (await b.ok(["proposal", "list", "--waiting"])).waiting.filter((item: any) => item.kind === "notion_correction").sort((left: any, right: any) => String(left.field).localeCompare(String(right.field)));
const decide = async (b: Bench, decisions: object[], minute = 0) => b.ok(["apply", "--input", await b.file({ decisions: decisions.map((each) => ({ decided_by: "chat", decided_at: at(minute), note: "yes", ...each })) })], at(minute));
const sentText = async (b: Bench, path: string, minute = 0): Promise<unknown> => (await b.ok(["sync", "render", "--ids", PROJECT, "--plan", path], at(minute))).items[0]?.properties[KEY_FACTS]?.value;

test("a fact added on a page is named with its page, name and value, and a yes puts it in the brain with its history", async (context) => {
  const b = await published(context);
  const { path, plan } = await pulled(b, `VAT rate: 21% · ${SENT}`);
  assert.deepEqual(plan.corrections, [{ target: PROJECT, field: "facts.vat_rate", value: "21%", observed_at: at(-1), database: "projects", page_id: PROJECT_PAGE, property: "Key Facts/vat_rate", notion_value: "21%" }]);
  assert.deepEqual([plan.ignored, plan.conflicts, plan.updates], [[], [], []]);
  const [asked] = await waiting(b);
  assert.equal(asked.title, "Acme website: Key Facts/vat_rate → 21%");
  assert.equal(await sentText(b, path), undefined, "the page stays as the user left it");
  await decide(b, [{ proposal: asked.id, action: "approve" }]);
  const note = await b.attributes(PROJECT_PATH);
  assert.equal(note.facts.vat_rate, "21%");
  assert.deepEqual(note.timeline.at(-1), { field: "vat_rate", value: "21%", from: "2026-12-10", learned: "2026-12-10", source: "notion-edit", assessment: "accepted" });
  assert.equal(await sentText(b, path), undefined);
});

test("an added fact turned down leaves the page at the next publish, and isn't asked again", async (context) => {
  const b = await published(context);
  const text = `${SENT} · VAT rate: 21%`;
  const { path } = await pulled(b, text);
  const [asked] = await waiting(b);
  await decide(b, [{ proposal: asked.id, action: "reject" }]);
  assert.equal(await sentText(b, path), SENT);
  assert.deepEqual((await pulled(b, text, 5)).plan.corrections, []);
});

test("a fact added on a page whose Key Facts was never recorded is asked about too, and so is one that differs there, with both values", async (context) => {
  const b = await published(context, null);
  const { path, plan } = await pulled(b, "Budget: 90 · Launch date: 2027-02 · VAT rate: 21%");
  assert.deepEqual([plan.corrections.map((item: any) => [item.field, item.before, item.value, item.both]), plan.conflicts], [[["facts.budget", "80000 EUR", "90", true], ["facts.vat_rate", undefined, "21%", undefined]], []]);
  assert.equal(await sentText(b, path), undefined);
});

test("a deleted fact is asked once and stays off the page until the answer; a yes keeps the old value in the history", async (context) => {
  const b = await published(context);
  const text = "Launch date: 2027-02";
  const { path, plan } = await pulled(b, text);
  assert.deepEqual(plan.corrections, [{ target: PROJECT, field: "facts.budget", value: null, before: "80000 EUR", observed_at: at(-1), database: "projects", page_id: PROJECT_PAGE, property: "Key Facts/budget", notion_value: null }]);
  assert.deepEqual(plan.ignored, []);
  assert.equal(await sentText(b, path), undefined);
  assert.deepEqual((await pulled(b, text, 5)).plan.corrections, [], "it already waits");
  const all = await waiting(b);
  assert.deepEqual(all.map((item) => [item.field, item.before, item.after]), [["facts.budget", "80000 EUR", null]]);
  await decide(b, [{ proposal: all[0].id, action: "approve" }], 5);
  const note = await b.attributes(PROJECT_PATH);
  assert.deepEqual(note.facts, { launch_date: "2027-02" });
  assert.deepEqual(note.timeline.filter((entry: any) => entry.field === "budget"), [{ field: "budget", value: "80000 EUR", from: "2026-10-01", until: "2026-12-10", learned: "2026-10-01", source: "mtg-5r2k8v3a", assessment: "superseded" }]);
  const after = await pulled(b, text, 10);
  assert.deepEqual([after.plan.corrections, after.plan.conflicts, await sentText(b, after.path, 10)], [[], [], undefined]);
  assert.equal((await b.run(["lint"])).json.data.errors?.length ?? 0, 0);
});

test("after a no, the next publish shows the brain's value again and nothing is asked twice", async (context) => {
  const b = await published(context);
  const { path } = await pulled(b, null);
  const all = await waiting(b);
  assert.deepEqual(all.map((item) => item.field), ["facts.budget", "facts.launch_date"]);
  await decide(b, all.map((item) => ({ proposal: item.id, action: "reject" })));
  assert.deepEqual((await b.attributes(PROJECT_PATH)).facts, { launch_date: "2027-02", budget: "80000 EUR" });
  assert.equal(await sentText(b, path), SENT);
  const again = await pulled(b, null, 5);
  assert.deepEqual([again.plan.corrections, again.plan.ignored], [[], []]);
  assert.equal(await sentText(b, again.path, 5), SENT, "a publish cut short before is done now");
});

test("a deleted fact whose value the brain changed meanwhile stays one question, with the new value", async (context) => {
  const b = await published(context);
  await pulled(b, "Launch date: 2027-02");
  const [asked] = await waiting(b);
  await brainSets(b, "budget", "95000 EUR");
  const { plan } = await pulled(b, "Launch date: 2027-02", 5);
  assert.deepEqual(plan.corrections.map((item: any) => [item.proposal, item.value, item.before]), [[asked.id, null, "95000 EUR"]]);
  assert.deepEqual([plan.conflicts, plan.withdrawn], [[], []]);
  await decide(b, [{ proposal: asked.id, action: "fix", fixes: [{ value: "99000 EUR" }] }], 5);
  assert.equal((await b.attributes(PROJECT_PATH)).facts.budget, "99000 EUR");
});

test("a yes to a deletion whose value the brain changed since changes nothing: the question stays, with the new value", async (context) => {
  const b = await published(context);
  await pulled(b, "Launch date: 2027-02");
  const [asked] = await waiting(b);
  await brainSets(b, "budget", "95000 EUR");
  const yes = await b.file({ decisions: [{ proposal: asked.id, action: "approve", decided_by: "chat", decided_at: NOW, note: "yes" }] });
  assert.match((await b.run(["apply", "--input", yes])).stdout, /VALUE_CHANGED/);
  assert.deepEqual((await waiting(b)).map((item) => [item.id, item.before]), [[asked.id, "95000 EUR"]]);
  const { path, plan } = await b.planned([], at(5));
  assert.deepEqual(plan.corrections, [], "the question already has it");
  await b.ok(["sync", "apply", "--input", path], at(5));
  assert.equal(await sentText(b, path, 5), undefined, "it hasn't come back");
  await decide(b, [{ proposal: asked.id, action: "approve" }], 5);
  assert.deepEqual((await b.attributes(PROJECT_PATH)).facts, { launch_date: "2027-02" });
  await pulled(b, "Launch date: 2027-02", 10);
  assert.deepEqual(await waiting(b), []);
});

test("text that isn't a fact and a name typed twice are told, held on the page, and stop no other question but a deletion", async (context) => {
  const b = await published(context);
  const text = "Budget is 90 · VAT rate: 21% · Launch date: 2027-02 · Launch date: 2027-04";
  const { path, plan } = await pulled(b, text);
  assert.deepEqual(plan.ignored, [
    { database: "projects", page_id: PROJECT_PAGE, brain_id: PROJECT, property: "Key Facts", reason: "FACT_NOT_READ", notion_value: "Budget is 90" },
    { database: "projects", page_id: PROJECT_PAGE, brain_id: PROJECT, property: "Key Facts/launch_date", reason: "FACT_TWICE", notion_value: "2027-02 · 2027-04" },
  ]);
  assert.deepEqual(plan.corrections.map((item: any) => item.field), ["facts.vat_rate"]);
  await decide(b, (await waiting(b)).map((item) => ({ proposal: item.id, action: "approve" })));
  assert.equal(await sentText(b, path), undefined);
  assert.ok((await b.record()).cut_off !== undefined);
});

test("a fact typed twice is told and nothing else: no question to delete it, none to change it", async (context) => {
  const b = await published(context);
  const { path, plan } = await pulled(b, "Budget: 80000 EUR · Budget: 90 · Launch date: 2027-02");
  assert.deepEqual(plan.ignored.map((item: any) => [item.reason, item.property, item.notion_value]), [["FACT_TWICE", "Key Facts/budget", "80000 EUR · 90"]]);
  assert.deepEqual([plan.corrections, plan.conflicts, plan.updates], [[], [], []]);
  assert.equal(await sentText(b, path), undefined);
});

test("a value that may have been cut is told whole and never asked about in part, and the question that waited on it is withdrawn", async (context) => {
  const b = await published(context, "Budget: 80000 EUR · Launch date: 2027-02 · Slogan: Fast · Calm");
  await brainSets(b, "slogan", "Fast · Calm");
  await pulled(b, "Budget: 80000 EUR · Launch date: 2027-02 · Slogan: Quick");
  const [asked] = await waiting(b);
  assert.deepEqual([asked.field, asked.after], ["facts.slogan", "Quick"]);
  const text = "Budget: 80000 EUR · Launch date: 2027-02 · Slogan: Fast · Slow";
  const { path, plan } = await pulled(b, text, 5);
  assert.deepEqual([plan.corrections, plan.conflicts, plan.withdrawn], [[], [], [{ proposal: asked.id, reason: "SET_BACK" }]]);
  assert.deepEqual(plan.ignored.map((item: any) => [item.reason, item.notion_value]), [["FACT_NOT_READ", "Slogan: Fast · Slow"]]);
  assert.deepEqual(await waiting(b), []);
  assert.equal(await sentText(b, path, 5), undefined);
});

test("a Role emptied in Notion is a deleted fact; an emptied Why still isn't", async (context) => {
  const b = await bench(context);
  const role = (await b.attributes("knowledge/people/maria-lopez.md")).facts.role;
  await b.edit("knowledge/people/maria-lopez.md", (a) => { a.notion_published = { Name: "Maria López", Role: role }; });
  const { path, plan } = await b.planned([mariaRow({ Role: null })]);
  assert.deepEqual(plan.corrections.map((item: any) => [item.target, item.field, item.value, item.before, item.property, item.notion_value]), [[MARIA, "facts.role", null, role, "Role", null]]);
  await b.ok(["sync", "apply", "--input", path]);
  await decide(b, [{ proposal: (await waiting(b))[0].id, action: "approve" }]);
  assert.equal((await b.attributes("knowledge/people/maria-lopez.md")).facts?.role, undefined);
});

test("a row made in Notion keeps the text that isn't a fact: it is told at each pull and never written over", async (context) => {
  const b = await bench(context);
  const page = "a7650000-0000-4000-8000-000000000001";
  const row = (id: string | null) => ({ database: "projects", page_id: page, last_edited: at(-1), properties: { "Brain ID": id, Name: "New site", Summary: null, [KEY_FACTS]: "Budget: 5 · call Ana", Area: [AREA_PAGE] } });
  const first = await b.planned([row(null)]);
  assert.deepEqual(first.plan.conflicts, []);
  const id = first.plan.create[0].id;
  const told = [{ database: "projects", page_id: page, brain_id: id, property: "Key Facts", reason: "FACT_NOT_READ", notion_value: "Budget: 5 · call Ana" }];
  assert.deepEqual([first.plan.create[0].frontmatter.facts, first.plan.ignored], [undefined, told]);
  await b.ok(["sync", "apply", "--input", first.path]);
  const shown = async (path: string, minute: number) => (await b.ok(["sync", "render", "--ids", id, "--plan", path], at(minute))).items[0]?.properties[KEY_FACTS];
  assert.equal(await shown(first.path, 0), undefined);
  const next = await b.planned([row(id)], at(5));
  assert.deepEqual([next.plan.ignored, next.plan.corrections, next.plan.conflicts], [told, [], []]);
  assert.equal(await shown(next.path, 5), undefined);
});

test("a new Inbox row gets the source's own day, once, and only when it isn't the day it came in", async (context) => {
  const b = await bench(context);
  await b.configure((config) => { config.notion.databases.inbox = "a7650000-0000-4000-8000-000000000009"; });
  const add = async (n: number, fields: object): Promise<string> => {
    const id = `src-7d6500${n}a`;
    await b.ok(["note", "new", "--input", await b.file({ notes: [{ type: "source", id, title: `Letter ${n}`, frontmatter: { source_key: `agent:test/letter-${n}`, kind: "note", summary: "One line." }, body: `Hello ${n}.`, ...fields }] })]);
    return id;
  };
  const [older, today, undated] = [await add(1, { file_date: "2026-11-02" }), await add(2, { file_date: "2026-12-10" }), await add(3, {})];
  const { path } = await b.planned([]);
  const items = (await b.ok(["sync", "render", "--ids", [older, today, undated].join(","), "--plan", path])).items;
  const dateOf = (id: string) => items.find((item: any) => item.id === id);
  assert.deepEqual([older, today, undated].map((id) => dateOf(id).properties.Date), [{ type: "date", value: { start: "2026-11-02", end: null } }, undefined, undefined]);
  assert.equal("Date" in dateOf(older).published, false, "never compared");
  await b.ok(["sync", "record", "--input", await b.file({ records: [{ id: older, notion: "a7650000-0000-4000-8000-000000000002", synced_at: NOW, published: dateOf(older).published }] })]);
  const later = await b.ok(["sync", "render", "--ids", older, "--plan", path]);
  assert.deepEqual(later.items.map((item: any) => item.properties.Date), later.items.map(() => undefined), "never sent again");
});

const AREA_PAGE = "1a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d";

async function brainSets(b: Bench, key: string, value: unknown): Promise<void> {
  await b.edit(PROJECT_PATH, (a) => {
    a.timeline = a.timeline.map((entry: any) => entry.field === key && entry.assessment === "accepted" ? { ...entry, until: "2026-12-10", assessment: "superseded" } : entry);
    const { [key]: _old, ...facts } = a.facts ?? {};
    if (value === undefined) { a.facts = facts; return; }
    a.timeline.push({ field: key, value, from: "2026-12-10", learned: "2026-12-10", source: "mtg-8c4n2p7w", assessment: "accepted" });
    a.facts = { ...facts, [key]: value };
  });
}

function random(seed: number): { below: (count: number) => number; pick: <T>(list: readonly T[]) => T } {
  let state = seed * 2654435761 >>> 0;
  const below = (count: number): number => { state = (Math.imul(state ^ state >>> 15, 2246822507) + 0x9e3779b9) >>> 0; return ((state ^ state >>> 13) >>> 0) % count; };
  return { below, pick: (list) => list[below(list.length)]! };
}

interface Typed { onPage: string; said: string }

async function anyOrder(context: TestContext, seed: number): Promise<void> {
  const { below, pick } = random(seed);
  const b = await published(context);
  let minute = 0;
  let counter = 100;
  let unread = true;
  const page = { lines: SENT.split(" · "), glue: " · " };
  const yours = new Map<string, Typed>();
  const gone = new Set<string>();
  const trail: string[] = [];
  const next = () => counter += 1;
  const text = () => page.lines.length === 0 ? null : page.lines.join(page.glue);
  const label = (line: string) => line.split(":")[0]!;
  const keyed = (line: string) => Object.keys(readKeyFacts(line, []).facts)[0];
  const note = () => b.attributes(PROJECT_PATH);
  const why = (message: string) => `seed ${seed}: ${message}\n${trail.join("\n")}\npage: ${text()}`;
  const touch = () => { unread = true; };
  const forget = () => { for (const [name, typed] of yours) if (!page.lines.some((line) => line.includes(typed.onPage))) yours.delete(name); };
  const type = (line: string, typed: Typed, position = below(page.lines.length + 1)) => { page.lines.splice(position, 0, line); yours.set(typed.said, typed); touch(); };
  const sentKeys = async () => new Set(Object.keys(readKeyFacts((await note()).notion_published?.[KEY_FACTS] ?? "", [], true).facts));
  const drop = async (at: number) => {
    const [line] = page.lines.splice(at, 1);
    const key = keyed(line!);
    if (key !== undefined && !page.lines.some((other) => keyed(other) === key) && (await sentKeys()).has(key)) gone.add(key);
    forget(); touch();
  };
  const back = () => { for (const line of page.lines) { const key = keyed(line); if (key !== undefined) gone.delete(key); } };

  const user: Record<string, () => Promise<void>> = {
    add: async () => { const n = next(); type(`${pick(["Extra", "Más datos", "Note"])} ${n}: y${n}`, { onPage: `y${n}`, said: `y${n}` }); },
    delete: async () => { if (page.lines.length > 0) await drop(below(page.lines.length)); },
    move: async () => { if (page.lines.length > 1) { const [line] = page.lines.splice(below(page.lines.length), 1); page.lines.splice(below(page.lines.length + 1), 0, line!); touch(); } },
    rename: async () => {
      if (page.lines.length === 0) return;
      const at = below(page.lines.length); const line = page.lines[at]!;
      if (!line.includes(": ")) return;
      const n = next();
      await drop(at);
      type(`Renamed ${n}: ${line.slice(line.indexOf(": ") + 2)}`, { onPage: `Renamed ${n}`, said: `renamed_${n}` }, at);
    },
    empty: async () => {
      const at = page.lines.findIndex((line) => /^(Budget|Launch date|Fact \d+): ./.test(line));
      if (at === -1) return;
      const line = page.lines[at]!;
      await drop(at);
      page.lines.splice(at, 0, `${label(line)}:`);
    },
    twice: async () => { const line = page.lines.find((each) => each.includes(": ")); if (line !== undefined) { const n = next(); type(`${label(line)}: y${n}`, { onPage: `y${n}`, said: `y${n}` }); } },
    text: async () => { const n = next(); type(`call them y${n}`, { onPage: `y${n}`, said: `y${n}` }); },
    change: async () => {
      if (page.lines.length === 0) return;
      const at = below(page.lines.length); const line = page.lines[at]!;
      if (!line.includes(":")) return;
      const n = next();
      page.lines[at] = `${label(line)}: y${n}`;
      forget(); yours.set(`y${n}`, { onPage: `y${n}`, said: `y${n}` }); touch();
    },
    breaks: async () => { page.glue = page.glue === "\n" ? " · " : "\n"; touch(); },
  };
  const brain: Record<string, () => Promise<void>> = {
    brainChanges: async () => { const keys = Object.keys((await note()).facts ?? {}); if (keys.length > 0) await brainSets(b, pick(keys), pick([`b${next()}`, 100 + next(), `b${next()} · part: c${counter}`])); },
    brainAdds: async () => brainSets(b, `fact_${next()}`, pick([`b${counter}`, MARIA, 100 + counter])),
    brainDrops: async () => { const keys = Object.keys((await note()).facts ?? {}); if (keys.length > 0) await brainSets(b, pick(keys), undefined); },
    baselineLost: async () => { await b.edit(PROJECT_PATH, (a) => { delete a.notion_published[KEY_FACTS]; }); gone.clear(); },
  };

  const pull = async (apply = true): Promise<{ path: string; plan: any }> => {
    minute += 1;
    const result = await b.planned(unread ? [{ ...projectRow({ [KEY_FACTS]: text() }), last_edited: at(minute - 1) }] : [], at(minute));
    if (!apply) return result;
    await b.ok(["sync", "apply", "--input", result.path], at(minute));
    unread = result.plan.conflicts.length > 0 || result.plan.ignored.length > 0;
    const asked = JSON.stringify([result.plan.conflicts, result.plan.ignored, await waiting(b)]);
    for (const typed of yours.values()) assert.ok(asked.includes(typed.said) || asked.includes(typed.onPage), why(`"${typed.said}" was typed and nobody was told; asked: ${asked}`));
    const facts = (await note()).facts ?? {};
    for (const key of gone) if (!Object.hasOwn(facts, key)) gone.delete(key);
    for (const key of gone) if (!result.plan.ignored.some((item: any) => item.reason === "FACT_NOT_READ")) assert.ok(asked.includes(`"facts.${key}"`), why(`${key} was deleted and nobody was asked; asked: ${asked}`));
    return result;
  };
  const publish = async (cut: "whole" | "before" | "unrecorded"): Promise<any> => {
    const { path } = await pull();
    const item = (await b.ok(["sync", "render", "--ids", PROJECT, "--plan", path], at(minute))).items[0];
    const value = item?.properties[KEY_FACTS]?.value;
    if (item === undefined || cut === "before") return item;
    if (value !== undefined) {
      for (const typed of yours.values()) assert.ok(value.includes(typed.onPage), why(`"${typed.onPage}" would be written over by "${value}"`));
      const facts = (await note()).facts ?? {};
      for (const key of gone) if (Object.hasOwn(facts, key)) assert.ok(!value.includes(`${factLabel(key)}: `), why(`${key} would come back unasked in "${value}"`));
      page.lines = value === "" ? [] : [value];
      page.glue = " · ";
      const known = Object.entries(facts).map(([key, held]) => `${factLabel(key)}: ${held === MARIA ? "Maria López" : String(held)}`);
      if (value !== "") page.lines = known.filter((line) => value.includes(line)).sort((left, right) => value.indexOf(left) - value.indexOf(right));
      touch();
    }
    if (cut === "whole") { minute += 1; await b.ok(["sync", "record", "--input", await b.file({ records: [{ id: PROJECT, notion: PROJECT_PAGE, synced_at: at(minute - 1), published: item.published }] })], at(minute)); }
    return item;
  };
  const answer = async (all = false): Promise<void> => {
    for (const item of await waiting(b)) {
      if (!all && below(3) === 0) continue;
      const key = String(item.field).slice(6);
      const before = (await note()).facts?.[key];
      const action = pick(["approve", "reject", "fix"]);
      trail.push(`  ${action} ${key} → ${item.after}`);
      const result = (await b.run(["apply", "--input", await b.file({ decisions: [{ proposal: item.id, action, ...(action === "fix" ? { fixes: [{ value: `f${next()}` }] } : {}), decided_by: "chat", decided_at: at(minute), note: "yes" }] })], at(minute))).json;
      const said = JSON.stringify(result);
      if (said.includes("VALUE_CHANGED")) { assert.ok((await waiting(b)).some(({ id }) => id === item.id), why(`${key}'s question closed`)); continue; }
      if (said.includes("STALE_PROPOSAL")) { if (item.after === null) gone.delete(key); continue; }
      assert.equal(result.ok, true, why(said));
      gone.delete(key);
      for (const [name, typed] of yours) if (typed.said === item.notion_value || typed.said === key || typed.said === item.after) yours.delete(name);
      const after = await note();
      if (action === "reject") assert.deepEqual(after.facts?.[key], before, why(`a no changed ${key}`));
      if (action === "approve" && item.after === null) {
        assert.equal(Object.hasOwn(after.facts ?? {}, key), false, why(`${key} is still in the brain`));
        assert.ok(after.timeline.some((entry: any) => entry.field === key && entry.value === before && entry.assessment === "superseded" && entry.until !== undefined), why(`${key}'s old value isn't in the history`));
      }
    }
  };

  const steps: Record<string, () => Promise<unknown>> = { ...user, ...brain, pull, cutPull: () => pull(false), answer: () => answer(), publish: () => publish("whole"), publishNothing: () => publish("before"), publishUnrecorded: () => publish("unrecorded") };
  const names = [...Object.keys(steps), "publish", "pull", "delete", "delete", "add", "answer", "answer"];
  for (let step = 0; step < 18; step += 1) {
    const name = pick(names);
    trail.push(`${name} | ${text()}`);
    await steps[name]!();
    back();
  }

  for (let round = 0; ; round += 1) {
    assert.ok(round < 8, why("it never ends"));
    trail.push(`end ${round} | ${text()}`);
    const { plan } = await pull();
    const shown = (await note()).facts ?? {};
    for (const item of [...plan.conflicts, ...plan.ignored]) {
      const key = String(item.property).slice(KEY_FACTS.length + 1);
      page.lines = page.lines.filter((line) => key === "" ? Object.keys(readKeyFacts(line, []).facts).length > 0 && !item.notion_value.includes(line) : keyed(`${line}${line.endsWith(":") ? " ." : ""}`) !== key);
      if (key !== "" && Object.hasOwn(shown, key)) page.lines.push(`${factLabel(key)}: ${shown[key] === MARIA ? "Maria López" : shown[key]}`);
      forget(); back(); touch();
    }
    if (plan.conflicts.length + plan.ignored.length > 0) continue;
    await answer(true);
    if (await publish("whole") === undefined) break;
  }
  assert.deepEqual(await waiting(b), [], why("something still waits"));
  assert.deepEqual([[...yours.keys()], [...gone]], [[], []], why("something was never answered"));
  const facts = (await note()).facts ?? {};
  assert.deepEqual(readKeyFacts(text(), [Object.fromEntries(Object.entries(facts).map(([key, value]) => [key, value === MARIA ? "Maria López" : String(value)]))]).facts, Object.fromEntries(Object.entries(facts).map(([key, value]) => [key, value === MARIA ? "Maria López" : String(value)])), why("the page and the brain differ"));
}

test("facts added, deleted, moved, renamed, emptied, typed twice or changed on both sides, with writes cut short and records lost, in any order: nothing you did goes unsaid, and it always ends", async (context) => {
  const only = process.env.KEY_FACTS_SEED;
  const seeds = only === undefined ? Array.from({ length: Number(process.env.KEY_FACTS_SEEDS ?? 10) }, (_, index) => index + 1) : [Number(only)];
  for (const seed of seeds) await anyOrder(context, seed);
});
