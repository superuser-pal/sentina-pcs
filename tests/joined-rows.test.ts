import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { test, type TestContext } from "node:test";

import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { holdRows, type PlacesPlan } from "../src/lib/places.ts";
import { openBrain } from "../src/lib/brain.ts";
import { Workspace } from "../src/lib/workspace.ts";
import { area, at, firstListWorld, NOW, page, person, project, type FirstListWorld, type Row } from "./first-list-world.ts";

const CLIENTS = page("areas", 1);
const ATTIC = page("projects", 1);
const ROBIN = page("people", 1);
interface Joined { w: FirstListWorld; rows: Row[]; clients: string; attic: string; earlierPlan?: string }

const attributes = async (w: FirstListWorld, id: string): Promise<Record<string, any>> => parseFrontmatter(Object.values(await w.files()).find((text) => text.includes(`\nid: ${id}\n`))!).attributes;
const rowsOf = (more: { areaName?: string; projectName?: string } = {}): Row[] => [
  area(1, more.areaName ?? "Clients", { Summary: "Typed in Notion" }),
  project(1, more.projectName ?? "Attic", [1], { Summary: "Attic in Notion", People: [ROBIN], "Key Facts": "Budget: 900" }),
  person(1, "Robin Vale"),
];

async function brainWithTwo(context: TestContext) {
  const w = await firstListWorld(context);
  const clients = (await w.note({ type: "area", title: "Clients", frontmatter: { summary: "In the brain" } })).id;
  const attic = (await w.note({ type: "project", title: "Attic", frontmatter: { summary: "Attic in the brain", area: clients, facts: { size: "Small" }, timeline: [{ field: "size", value: "Small", from: "2027-01-02", learned: "2027-01-02", source: "url:https://example.invalid/attic", assessment: "accepted" }] } })).id;
  w.commit("two notes");
  return { w, clients, attic };
}

async function joinedInSetup(context: TestContext) {
  const made = await brainWithTwo(context);
  await made.w.ok(["sync", "record", "--input", await made.w.file({ records: [{ id: made.clients, notion: CLIENTS, synced_at: NOW }, { id: made.attic, notion: ATTIC, synced_at: NOW }] })]);
  return { ...made, rows: rowsOf() };
}

const WAYS: Record<string, (context: TestContext) => Promise<Joined>> = {
  "the same name in the list": async (context) => {
    const made = await brainWithTwo(context);
    const rows = rowsOf();
    await made.w.take(await made.w.snapshot(rows), { yes: true });
    return { ...made, rows };
  },
  "a near name answered the same": async (context) => {
    const made = await brainWithTwo(context);
    const rows = rowsOf({ areaName: "Clientts", projectName: "Atticc" });
    const taken = await made.w.snapshot(rows);
    const { items } = await made.w.list(taken);
    await made.w.take(taken, { yes: true, pairs: Object.fromEntries(items.filter((item: any) => item.kind === "near_name").map((item: any) => [item.n, "same"])) });
    return { ...made, rows };
  },
  "a row that is there twice": async (context) => {
    const made = await brainWithTwo(context);
    const rows = [...rowsOf(), area(2, "clients"), project(2, "ATTIC", [2])];
    await made.w.take(await made.w.snapshot(rows), { yes: true });
    return { ...made, rows };
  },
  "sync record in setup": async (context) => {
    const made = await brainWithTwo(context);
    await made.w.ok(["sync", "record", "--input", await made.w.file({ records: [{ id: made.clients, notion: CLIENTS, synced_at: NOW }, { id: made.attic, notion: ATTIC, synced_at: NOW }] })]);
    return { ...made, rows: rowsOf() };
  },
  "sync record after the run's plan": async (context) => {
    const made = await brainWithTwo(context);
    const rows = rowsOf();
    const earlierPlan = await made.w.file(await made.w.plan(await made.w.snapshot(rows)));
    await made.w.ok(["sync", "record", "--input", await made.w.file({ records: [{ id: made.clients, notion: CLIENTS, synced_at: NOW }, { id: made.attic, notion: ATTIC, synced_at: NOW }] })]);
    return { ...made, rows, earlierPlan };
  },
  "sync record in setup, then its page read back with @read": async (context) => {
    const made = await joinedInSetup(context);
    await made.w.ok(["sync", "record", "--input", await made.w.file({ records: [{ id: made.clients, notion: CLIENTS, synced_at: NOW, published: { "@read": NOW } }, { id: made.attic, notion: ATTIC, synced_at: NOW, published: { "@read": NOW, "@notion_body": null } }] })]);
    assert.deepEqual((await attributes(made.w, made.clients)).notion_published, { "@read": NOW });
    return made;
  },
  "sync record in setup, then sync brief": async (context) => {
    const made = await joinedInSetup(context);
    await made.w.ok(["views"]);
    for (const id of [made.clients, made.attic]) await made.w.run(["sync", "brief", id, "--failed", "WRITE_REFUSED"]);
    assert.ok((await attributes(made.w, made.attic)).notion_published["@content_failed"]);
    return made;
  },
  "sync record in setup, then an accepted archive of a page that came back": async (context) => {
    const made = await joinedInSetup(context);
    await made.w.apply(await made.w.snapshot([], at(1)), at(1));
    assert.equal((await made.w.ok(["sync", "properties"], at(2))).since.projects, null);
    const { orphans } = await made.w.apply(await made.w.snapshot([], at(2)), at(2));
    assert.equal(orphans.length, 2);
    assert.notEqual((await made.w.ok(["sync", "properties"], at(3))).since.projects, null, "a page that is gone doesn't keep every pull whole");
    const { proposal } = orphans.find((item: any) => item.page_id === ATTIC);
    const { decisions } = await made.w.ok(["apply", "--input", await made.w.file({ decisions: [{ proposal, decided_at: at(3), decided_by: "chat", action: "fix", note: "archive it", fixes: [{ archive: true }] }] })], at(3));
    assert.equal(decisions[0].result, "applied");
    assert.deepEqual((await attributes(made.w, made.attic)).notion_published, { Archived: true });
    return made;
  },
  "sync record in setup, then the Area that sync places holds": async (context) => {
    const made = await joinedInSetup(context);
    const workspace = await Workspace.open(await openBrain({ brainFlag: made.w.dir, env: {} }));
    const answered = { type: "proposal", attributes: { kind: "set_field", field: "area", status: "applied", finding: "asked" } };
    const seen = Object.create(workspace, { notes: { value: [...workspace.notes, answered] } }) as Workspace;
    assert.deepEqual(holdRows(seen, { as_of: at(1), ask: [{ key: "asked", row_had: [{ id: made.attic, area: [CLIENTS] }] }] } as unknown as PlacesPlan), [made.attic]);
    await workspace.commit([], new Date(at(1)));
    assert.deepEqual((await attributes(made.w, made.attic)).notion_published, { Area: [CLIENTS] });
    return made;
  },
  "a second computer that gets the work": async (context) => {
    const made = await brainWithTwo(context);
    const rows = rowsOf();
    await made.w.take(await made.w.snapshot(rows), { yes: true });
    return { ...made, w: await made.w.clone(), rows };
  },
  "again after an undo": async (context) => {
    const made = await brainWithTwo(context);
    const rows = rowsOf();
    await made.w.take(await made.w.snapshot(rows), { yes: true });
    await made.w.apply(await made.w.snapshot(rows, at(1)), at(1));
    made.w.commit("taken");
    await made.w.undo(1, at(2));
    for (const id of [made.clients, made.attic]) {
      const note = await attributes(made.w, id);
      assert.deepEqual([note.notion, note.notion_published, note.notion_fields], [undefined, undefined, undefined]);
    }
    assert.deepEqual(Object.keys(await made.w.files()).filter((path) => path.startsWith("_proposals/") && path.endsWith(".md")), [], "no question about a row that is out");
    await made.w.ok(["sync", "list-again"], at(2));
    await made.w.take(await made.w.snapshot(rows, at(3)), { yes: true }, at(3));
    return { ...made, rows };
  },
  "the Brain ID of a row whose creation wasn't recorded": async (context) => {
    const made = await brainWithTwo(context);
    const rows = rowsOf().map((row) => ({ ...row, properties: { ...row.properties, "Brain ID": row.page_id === CLIENTS ? made.clients : row.page_id === ATTIC ? made.attic : "" } }));
    return { ...made, rows };
  },
  "a take that was cut, with the notes changed in between": async (context) => {
    const made = await brainWithTwo(context);
    const rows = rowsOf();
    const taken = await made.w.snapshot(rows);
    const answers = await made.w.answers(taken, { yes: true });
    assert.equal(made.w.kill(["sync", "take", "--input", taken, "--answers", answers], 1), true);
    const [path] = Object.entries(await made.w.files()).find(([, text]) => text.includes(`\nid: ${made.attic}\n`))!;
    await writeFile(`${made.w.dir}/${path}`, `${await readFile(`${made.w.dir}/${path}`, "utf8")}\nMine.\n`);
    await made.w.ok(["sync", "properties"]);
    return { ...made, rows };
  },
};

for (const [way, joinedBy] of Object.entries(WAYS)) test(`joined by ${way}: nothing of the row is sent before it was asked about`, async (context) => {
  const { w, rows, clients, attic, earlierPlan } = await joinedBy(context);
  const sent = async (plan: string, minute: number): Promise<string[]> => (await w.ok(["sync", "render", "--changed", "--plan", plan], at(minute))).items
    .filter((item: any) => [clients, attic].includes(item.id)).flatMap((item: any) => Object.keys(item.properties).map((name) => `${item.id === clients ? "Clients" : "Attic"}/${name}`)).filter((name: string) => !/Last Synced|Brain ID/.test(name));
  if (earlierPlan !== undefined) assert.deepEqual(await sent(earlierPlan, 1), []);
  const taken = await w.snapshot(rows, at(5));
  const made = await w.plan(taken, at(5));
  const plan = await w.file(made);
  assert.deepEqual(await sent(plan, 5), [], "before the apply");
  const asked = made.corrections.map((item: any) => [item.target, item.property]);
  for (const one of [[clients, "Summary"], [attic, "Summary"], [attic, "Key Facts/budget"]]) assert.ok(asked.some((pair: string[]) => pair[0] === one[0] && pair[1]!.toLowerCase() === one[1]!.toLowerCase()), `${one[1]} is asked about: ${JSON.stringify(asked)}`);
  const peopleHeldOrAsked = [...made.ignored, ...made.conflicts, ...made.corrections].some((item: any) => [item.brain_id, item.target].includes(attic) && item.property === "People");
  assert.ok(peopleHeldOrAsked, "the link is held or asked about");
  await w.ok(["sync", "apply", "--input", plan], at(5));
  assert.deepEqual(await sent(plan, 5), [], "after the apply");
  const again = await w.file(await w.plan(await w.snapshot(rows, at(9)), at(9)));
  await w.ok(["sync", "apply", "--input", again], at(9));
  assert.deepEqual(await sent(again, 9), [], "after the next sync");
  assert.deepEqual(await w.lint(), []);
});

test("what the row leaves empty is filled in, what is equal is nothing, and an archived note doesn't archive the row", async (context) => {
  const w = await firstListWorld(context);
  const clients = await w.note({ type: "area", title: "Clients", frontmatter: { summary: "In the brain" } });
  const old = await w.note({ type: "area", title: "Old", frontmatter: { summary: "Same" } });
  await w.ok(["sync", "record", "--input", await w.file({ records: [[clients.id, 1], [old.id, 2]].map(([id, n]) => ({ id, notion: page("areas", n as number), synced_at: NOW })) })]);
  await writeFile(`${w.dir}/${old.path}`, (await readFile(`${w.dir}/${old.path}`, "utf8")).replace(/^lifecycle: .+$/m, "lifecycle: archived"));
  const taken = await w.snapshot([area(1, "Clients"), area(2, "Old", { Summary: "Same" })], at(1));
  assert.equal((await w.ok(["sync", "properties"], at(1))).since.areas, null);
  const plan = await w.file(await w.plan(taken, at(1)));
  await w.ok(["sync", "apply", "--input", plan], at(1));
  const { items } = await w.ok(["sync", "render", "--changed", "--plan", plan], at(1));
  const byId = Object.fromEntries(items.map((item: any) => [item.id, Object.keys(item.properties).filter((name) => name !== "Last Synced").sort()]));
  assert.deepEqual(byId, { [clients.id]: ["Brain ID", "Summary"], [old.id]: ["Brain ID"] });
});

for (const [language, says] of [["en", /^Lifecycle isn't what it was before, and I left it: "Robin Vale"\.$/m], ["es", /^Lifecycle no es lo que era antes, y lo dejé así: «Robin Vale»\.$/m]] as const) test(`the undo names a joined person whose Lifecycle isn't what it was before, only when that happened: ${language}`, async (context) => {
  for (const [lifecycle, happened, twice] of [["Reviewed", true, false], ["Reviewed", true, true], ["Draft", false, false]] as const) {
    const w = await firstListWorld(context, { language });
    const robin = await w.note({ type: "person", title: "Robin Vale", frontmatter: { summary: "s" } });
    assert.equal((await attributes(w, robin.id)).lifecycle, "draft");
    w.commit("a person");
    const taken = await w.snapshot([person(1, "Robin Vale", { Lifecycle: lifecycle })]);
    await w.take(taken, { yes: true });
    await w.apply(taken);
    if (twice) await w.apply(await w.snapshot([person(1, "Robin Vale", { Lifecycle: lifecycle })], at(1)), at(1));
    assert.equal((await attributes(w, robin.id)).lifecycle, lifecycle.toLowerCase());
    w.commit("synced");
    const { text, lifecycle: told } = await w.undo(1, at(2));
    assert.equal(says.test(text), happened, text);
    assert.equal(told.length, happened ? 1 : 0);
  }
});
