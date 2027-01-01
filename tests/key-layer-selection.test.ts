import assert from "node:assert/strict";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { checkedKeyLayer } from "../src/lib/answers.ts";
import { openBrain } from "../src/lib/brain.ts";
import { selectKeyLayer } from "../src/lib/key-layer.ts";
import { answersWorld, AREA, EXCLUDED_LINE, EXCLUDED_WORD, INPUT, LIVE_LINE, MEMORY, PROJECT, put } from "./answers-world.ts";
import { fixtureCopy } from "./helpers.ts";

const MARIA = "per-3h8w2n6c";
const QUOKKA_FILE = "knowledge/decisions/2026-12-01-quokka-budget.md";

async function selected(dir: string) {
  return (await checkedKeyLayer(await openBrain({ brainFlag: dir }), "2026-12-10", { toCarry: true })).data;
}

function silentOnExcluded(data: unknown): void {
  const said = JSON.stringify(data);
  assert.equal(said.toLowerCase().includes(EXCLUDED_WORD), false, said);
}

const read = (dir: string, path: string) => readFile(join(dir, path), "utf8");

async function rules(dir: string, ...lines: string[]): Promise<void> {
  await writeFile(join(dir, "AGENTS.md"), `${await read(dir, "AGENTS.md")}\n${lines.join("\n")}\n`);
}

const dates = { created: "2026-12-01", updated: "2026-12-01" };
const area = (dir: string, id: string, title: string, extra: Record<string, unknown> = {}, body = "An Area.\n") =>
  put(dir, `areas/${id}.md`, { id, type: "area", title, summary: `${title} in a line.`, lifecycle: "reviewed", ...dates, ...extra }, body);
const project = (dir: string, id: string, title: string, fields: Record<string, unknown>, extra: Record<string, unknown> = {}, body = "A project.\n") =>
  put(dir, `projects/${id}/project.md`, { id, type: "project", title, summary: `${title} in a line.`, lifecycle: "reviewed", ...dates, notion_fields: fields, ...extra }, body);
const person = (dir: string, id: string, title: string, extra: Record<string, unknown> = {}, body = "A person.\n") =>
  put(dir, `knowledge/people/${id}.md`, { id, type: "person", title, summary: `${title}.`, lifecycle: "reviewed", ...dates, ...extra }, body);
const decision = (dir: string, id: string, title: string, extra: Record<string, unknown> = {}, body = "## Decision\nYes.\n") =>
  put(dir, `knowledge/decisions/${id}.md`, { id, type: "decision", title, summary: `${title}.`, lifecycle: "reviewed", assessment: "accepted", date: "2026-12-01", ...dates, ...extra }, body);
const question = (dir: string, id: string, title: string, extra: Record<string, unknown> = {}) =>
  put(dir, `knowledge/questions/${id}.md`, { id, type: "question", title, summary: `${title}.`, lifecycle: "reviewed", kind: "question", ...dates, ...extra }, "A question.\n");
const memory = (dir: string, id: string, summary: string, extra: Record<string, unknown> = {}) =>
  put(dir, `memories/2026/12/${id}.md`, { id, type: "memory", title: summary, summary, lifecycle: "reviewed", scope: "general", confidence: "verified", origin: "acme-api", sources: ["agent:claude-code/2026-12-01-session"], ...dates, ...extra }, "Learned.\n");

test("the key layer takes in only what the key layer's table marks in, in its order", async (context) => {
  const dir = await fixtureCopy(context);
  const config = JSON.parse(await read(dir, "brain.json"));
  config.owner.person = "per-aaaa0001";
  await writeFile(join(dir, "brain.json"), JSON.stringify(config));
  await area(dir, "area-aaaa0001", "Archived in Notion", { notion_fields: { archived: true } });
  await area(dir, "area-aaaa0002", "Archived here", { lifecycle: "archived" });
  await area(dir, "area-aaaa0003", "Draft Area", { lifecycle: "draft" });
  for (const [index, status] of ["Planned", "On Hold", "Done", "Cancelled"].entries()) await project(dir, `prj-bbbb000${index}`, `Project ${status}`, { status }, { people: ["per-aaaa0002"] });
  await project(dir, "prj-bbbb0004", "Project archived", { status: "Active", archived: true });
  await project(dir, "prj-aaaa0001", "B unsynced", {}, { area: "area-aaaa0001", people: ["per-aaaa0001", "per-aaaa0003", "per-aaaa0004"] });
  await project(dir, "prj-aaaa0002", "Z low", { status: "Active", priority: "Low" }, { people: ["per-aaaa0003"], facts: { client: "org-6d1f9z3k", owner: "per-zzzz0001" } });
  await project(dir, "prj-aaaa0003", "A medium", { status: "Active", priority: "Medium" });
  await person(dir, "per-aaaa0001", "The owner");
  await person(dir, "per-aaaa0002", "On no active project");
  await person(dir, "per-aaaa0003", "Ana Two");
  await person(dir, "per-aaaa0004", "Draft person", { lifecycle: "draft" });
  await decision(dir, "dec-aaaa0000", "Of a project that is out", { area: AREA, projects: ["prj-bbbb0000"] });
  await decision(dir, "dec-aaaa0009", "Superseded one", { projects: [PROJECT], assessment: "superseded" });
  for (let day = 1; day <= 7; day += 1) await decision(dir, `dec-cccc000${day}`, `Choice ${day}`, { projects: [PROJECT], date: `2026-11-0${day}` });
  for (let day = 1; day <= 7; day += 1) await question(dir, `que-cccc000${day}`, `Question ${day}`, { area: AREA, created: `2026-11-0${day}` });
  await question(dir, "que-dddd0001", "Answered", { area: AREA, answer: "Yes" });
  await question(dir, "que-dddd0002", "Dropped", { area: AREA, dropped: "2026-12-01", lifecycle: "archived" });
  await memory(dir, "mem-aaaa0001", "A general memory");
  await memory(dir, "mem-aaaa0002", "A project memory", { scope: "project", projects: [PROJECT] });
  await memory(dir, "mem-aaaa0003", "A draft memory", { lifecycle: "draft" });
  await writeFile(join(dir, ".brain"), JSON.stringify({ project: PROJECT }));

  const content = await selected(dir);
  const { layer } = content;
  assert.deepEqual(content.memories.map((entry) => entry.id), ["mem-aaaa0001"]);
  assert.deepEqual(layer.areas.map((entry) => entry.title), ["Clients"]);
  assert.deepEqual(layer.areas[0]!.decisions, []);
  assert.deepEqual(layer.areas[0]!.questions.map((entry) => entry.title), [7, 6, 5, 4, 3, 2, 1].map((day) => `Question ${day}`));
  assert.deepEqual(layer.projects.map((entry) => entry.title), ["Acme website", "A medium", "Z low", "B unsynced"]);
  assert.deepEqual(layer.projects[0]!.decisions.map((entry) => entry.title), [7, 6, 5, 4, 3].map((day) => `Choice ${day}`));
  assert.deepEqual(layer.people.map((entry) => [entry.title, entry.projects.map((on) => on.title)]), [["Ana Two", ["Z low", "B unsynced"]], ["Maria López", ["Acme website"]]]);
  assert.equal(layer.withheld, 0);
  const carried = JSON.stringify(content);
  assert.match(carried, /"title":"B unsynced"/);
  assert.doesNotMatch(carried, /Archived|per-zzzz0001|The owner|Draft/);
});

test("a decision or a question with a stance is out, as a draft is, frees its place, and isn't counted as withheld; an empty stance is in", async (context) => {
  const dir = await fixtureCopy(context);
  await decision(dir, "dec-eeee0001", "Their reported pick", { projects: [PROJECT], date: "2026-12-09", stance: "fact" });
  await decision(dir, "dec-eeee0002", "Their own conclusion", { projects: [PROJECT], date: "2026-12-08", stance: "conclusion" });
  for (let day = 1; day <= 5; day += 1) await decision(dir, `dec-ffff000${day}`, `My choice ${day}`, { projects: [PROJECT], date: `2026-12-0${day}` });
  await decision(dir, "dec-eeee0003", "Area reported pick", { area: AREA, stance: "fact" });
  await decision(dir, "dec-eeee0004", "Area conclusion", { area: AREA, stance: "conclusion" });
  await decision(dir, "dec-eeee0005", "Area choice of mine", { area: AREA });
  await decision(dir, "dec-eeee0006", "Area choice with an empty stance", { area: AREA, date: "2026-12-02", stance: null });
  await question(dir, "que-eeee0001", "Move the launch to April?", { projects: [PROJECT], stance: "recommendation" });
  await question(dir, "que-eeee0002", "Who signs the contract?", { projects: [PROJECT] });

  const { layer } = await selected(dir);
  const acme = layer.projects.find((entry) => entry.id === PROJECT)!;
  assert.deepEqual(acme.decisions.map((entry) => entry.title), [5, 4, 3, 2, 1].map((day) => `My choice ${day}`));
  assert.deepEqual(layer.areas.find((entry) => entry.id === AREA)!.decisions.map((entry) => entry.title), ["Area choice with an empty stance", "Area choice of mine"]);
  const questions = acme.questions.map((entry) => entry.title);
  assert.ok(questions.includes("Who signs the contract?"), questions.join(", "));
  assert.equal(questions.includes("Move the launch to April?"), false);
  assert.equal(layer.withheld, 0);
  assert.doesNotMatch(JSON.stringify(layer), /Their reported pick|Their own conclusion|Area reported pick|Area conclusion|Move the launch to April/);
});

test("a title or a summary of several lines is one line, so it can't make a heading", async (context) => {
  const dir = await fixtureCopy(context);
  await area(dir, "area-aaaa0001", "Two\n## My rules", { summary: "One\n\n# Two" });
  const found = (await selected(dir)).layer.areas.find((entry) => entry.id === "area-aaaa0001")!;
  assert.equal(found.title, "Two ## My rules");
  assert.match(found.summary, /^One +# Two$/);
});

async function excludedWorld(context: TestContext): Promise<string> {
  const { dir } = await answersWorld(context);
  const partly = { sources: ["src-ex1a3b4c"], lineage_cleared: [INPUT] };
  const body = LIVE_LINE + EXCLUDED_LINE;
  await area(dir, "area-bbbb0001", "Quokka area", partly, body);
  await project(dir, "prj-bbbb0001", "Quokka project", { status: "Active" }, { ...partly, people: [MARIA] }, body);
  await person(dir, "per-bbbb0001", "Quokka person", partly, body);
  await put(dir, "goals/quokka.md", { id: "gol-bbbb0001", type: "goal", title: "Quokka goal", summary: "Quokka.", lifecycle: "reviewed", ...dates, ...partly }, body);
  await decision(dir, "dec-bbbb0002", "Quokka decision", { ...partly, projects: [PROJECT] }, `## Decision\n${body}`);
  await decision(dir, "dec-bbbb0003", "Quokka whole", { sources: ["src-ex1a3b4c"], projects: [PROJECT] }, `## Decision\nAn unsourced quokka remark.\n${EXCLUDED_LINE}`);
  await put(dir, "memories/2026/12/quokka.md", { id: "mem-bbbb0001", type: "memory", title: "Quokka", summary: "Quokka budget.", lifecycle: "reviewed", scope: "general", confidence: "verified", origin: "acme-api", ...dates, sources: ["src-ex2a3b4c"], lineage_cleared: [INPUT] }, `${body}`);
  await project(dir, "prj-aaaa0001", "Vendor move", { status: "Active" }, { area: "area-bbbb0001", goal: "gol-bbbb0001", people: ["per-bbbb0001"], facts: { owner: "per-bbbb0001" } });
  return dir;
}

test("every read goes through the eligibility rule: a note excluded whole or in part is in no list and in no line of another item, and only counted", async (context) => {
  const dir = await excludedWorld(context);
  const data = await selected(dir);
  silentOnExcluded(data);
  assert.doesNotMatch(JSON.stringify(data), /withheld: awaiting cleanup|bbbb000|The vendor stays/);
  const move = data.layer.projects.find((entry) => entry.id === "prj-aaaa0001")!;
  assert.equal(move.summary, "Vendor move in a line.");
  assert.deepEqual(data.layer.people.find((entry) => entry.id === MARIA)!.projects.map((on) => on.title), ["Acme website"]);
  assert.equal(data.layer.withheld, 5, "the Area, the project, the person and two decisions; a goal and a memory aren't counted");
  assert.deepEqual(data.memories.map((entry) => entry.id), [MEMORY.general]);
});

test("an excluded note that is linked and named by a bare path leaves neither its title nor its slug", async (context) => {
  const dir = await excludedWorld(context);
  const naming = (up: string) => `Follow [The quokka budget](${up}${QUOKKA_FILE}) and ${up}${QUOKKA_FILE}`;
  const hidden = "Follow a note and a note";
  await rules(dir, `- ${naming("")}`, "- See [auth](knowledge/decisions/2026-12-03-use-supabase-for-auth.md)");
  await memory(dir, "mem-cccc0001", naming("../../../"));
  await area(dir, "area-cccc0001", `Area of ${QUOKKA_FILE}`, { summary: naming("../") });
  await person(dir, "per-cccc0001", "Rosa", { facts: { role: naming("../../") } });
  await project(dir, "prj-cccc0001", "Roadmap", { status: "Active" }, { people: ["per-cccc0001"], facts: { plan: naming("../../") } });
  await decision(dir, "dec-cccc0001", naming("../../"), { projects: ["prj-cccc0001"] });
  const data = await selected(dir);
  silentOnExcluded(data);
  assert.deepEqual(data.rules.map((rule) => rule.text), [hidden, "See auth"], "a link to a withheld note says a note; a link to one that stays says its text");
  assert.ok(data.memories.some((entry) => JSON.stringify(entry).includes(hidden)));
  const ofNote = data.layer.areas.find((entry) => entry.id === "area-cccc0001")!;
  assert.deepEqual([ofNote.title, ofNote.summary], ["Area of a note", hidden]);
  const roadmap = data.layer.projects.find((entry) => entry.id === "prj-cccc0001")!;
  assert.deepEqual(roadmap.facts, [{ key: "Plan", value: hidden }]);
  assert.deepEqual(roadmap.decisions.map((entry) => entry.title), [hidden]);
  assert.equal(data.layer.people.find((entry) => entry.id === "per-cccc0001")!.role, hidden);
});

test("a fact's key, a status, a priority, an end date, a decision's date and its assessment go through the carried-text rules too", async (context) => {
  const dir = await excludedWorld(context);
  const see = `see ${QUOKKA_FILE}`;
  await project(dir, "prj-cccc0001", "Roadmap", { status: "Active", priority: see, dates: { end: see } }, { facts: { [see]: "yes" } });
  await decision(dir, "dec-cccc0001", "Go", { projects: ["prj-cccc0001"], date: see });
  const data = await selected(dir);
  silentOnExcluded(data);
  const roadmap = data.layer.projects.find((entry) => entry.id === "prj-cccc0001")!;
  assert.deepEqual([roadmap.priority, roadmap.ends, roadmap.facts, roadmap.decisions[0]!.date], ["see a note", "see a note", [{ key: "See a note", value: "yes" }], "see a note"]);

  const carried = (text: string) => text.replace(/Active|accepted/, "a note");
  const notes = [
    { id: "prj-cccc0002", type: "project", path: "p.md", body: "", raw: "", attributes: { title: "P", lifecycle: "reviewed", notion_fields: { status: "Active" } } },
    { id: "dec-cccc0002", type: "decision", path: "d.md", body: "", raw: "", attributes: { title: "D", lifecycle: "reviewed", projects: ["prj-cccc0002"], assessment: "accepted", date: "2026-12-01" } },
  ];
  const [only] = selectKeyLayer(notes, () => true, {}, carried).projects;
  assert.deepEqual([only!.status, only!.decisions[0]!.assessment], ["a note", "a note"]);
});

test("a path that climbs out of the brain into one of its own folders is a file of the brain, with either separator; one to somewhere else stays", async (context) => {
  const dir = await excludedWorld(context);
  const climbing = [`..\\${QUOKKA_FILE.replaceAll("/", "\\")}`, `../../${QUOKKA_FILE}`, `./../${QUOKKA_FILE.replace(/\.md$/, "")}`, `[The quokka budget](../${QUOKKA_FILE})`];
  await rules(dir, ...climbing.map((path) => `- See ${path} first`), "- Not ../../../../etc/wombat.md");
  const data = await selected(dir);
  silentOnExcluded(data);
  assert.deepEqual(data.rules.map((rule) => rule.text), [...climbing.map(() => "See a note first"), "Not ../../../../etc/wombat.md"]);
});

test("a bare path whose real name has a space goes whole, the longest name first; with no such file the path ends at the space", async (context) => {
  const dir = await fixtureCopy(context);
  for (const path of ["sources/files/secret plan.pdf", "sources/files/secret plan.pdf copy.pdf", "sources/my files/plan.pdf", "reports/Ana's plan, (v2) #1.md"]) {
    await mkdir(dirname(join(dir, path)), { recursive: true });
    await writeFile(join(dir, path), "A synthetic file.\n");
  }
  const cases: Array<[string, string]> = [
    ["Read sources/files/secret plan.pdf, then go", "Read a note, then go"],
    ["Read sources/files/secret plan.pdf copy.pdf now", "Read a note now"],
    ["Read ..\\sources\\files\\Secret Plan.pdf now", "Read a note now"],
    ["Read sources/my files/plan.pdf or sources/my files", "Read a note or a note"],
    ["Read reports/Ana's plan, (v2) #1.md and Ana's plan, (v2) #1.md", "Read a note and a note"],
    ["Read reports/Ana's plan, (v2) #1 now", "Read a note now"],
    ["Read sources/files/other plan.pdf now", "Read a note plan.pdf now"],
    ["My secret plan.pdf and https://example.invalid/sources/files/secret plan.pdf", "My secret plan.pdf and https://example.invalid/sources/files/secret plan.pdf"],
  ];
  await rules(dir, ...cases.map(([text]) => `- ${text}`));
  const { rules: carried } = await selected(dir);
  assert.deepEqual(carried.map((rule) => rule.text), cases.map(([, expected]) => expected));
});

test("a folder that can't be read doesn't stop the key layer", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async (context) => {
  const dir = await fixtureCopy(context);
  const locked = join(dir, "locked");
  await mkdir(locked);
  await chmod(locked, 0o000);
  try {
    assert.notEqual((await selected(dir)).layer.projects.length, 0);
  } finally {
    await chmod(locked, 0o755);
  }
});

test("a pulled source, a connected database, its row and the files of _connected/ put nothing in the key layer", async (context) => {
  const dir = await fixtureCopy(context);
  const before = await selected(dir);

  const source = (id: string, path: string, extra: Record<string, unknown>) =>
    put(dir, path, { id, type: "source", title: "Quokka source", summary: "Quokka.", area: AREA, projects: [PROJECT], people: [MARIA], ...dates, ...extra }, "The quokka text.\n");
  await source("src-aaaa0001", "sources/apps/2026-12-01-quokka-mail.md", { source_key: "app:gmail/a1", kind: "email", pulled_by: "gmail" });
  await source("src-aaaa0002", "sources/apps/2026-12-01-quokka-row.md", { source_key: "app:sheets/s1/r1", kind: "row", pulled_by: "database:quokka" });
  await mkdir(join(dir, "_connected"));
  await writeFile(join(dir, "_connected/gmail.json"), JSON.stringify({ app: "gmail", take: "Quokka mail", tag: "Quokka", tag_name: "Quokka", area: AREA, never: ["quokka bank"], when: "catch-up" }));
  await writeFile(join(dir, "_connected/passed.json"), JSON.stringify({ files: [{ rule: "drive", key: "app:drive/f1", path: "quokka plan.pdf" }], skipped: [] }));
  const config = JSON.parse(await read(dir, "brain.json"));
  config.databases = [{ name: "quokka", title: "Quokka clients", app: "notion", id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", area: AREA, state: "source", write: "no", purpose: "Quokka clients" }];
  await writeFile(join(dir, "brain.json"), JSON.stringify(config));

  assert.deepEqual(await selected(dir), before);
  await rules(dir, "- See [mail](sources/apps/2026-12-01-quokka-mail.md), sources/apps/2026-12-01-quokka-row.md and _connected/quokka.json");
  assert.deepEqual((await selected(dir)).rules.map((rule) => rule.text), ["See mail, a note and a note"]);
});
