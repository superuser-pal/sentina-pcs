import assert from "node:assert/strict";
import { mkdir, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { ANSWERS, answersWorld, EXCLUDED_LINE, INPUT, LIVE_LINE, PARTLY_WITHHELD, put, recordedAnswer } from "./answers-world.ts";
import { passageHash } from "../src/lib/selection.ts";
import { brain, type CliRun } from "./helpers.ts";
import { at, bench, NOW } from "./pull-bench.ts";
import { emptyReplies } from "./pull-fixture.ts";

const STUDIO = "dom-aaaa0001";
const CLIENT_WORK = "area-aaaa0001";
const HOME_AREA = "area-aaaa0002";
const HOME_PROJECT = "prj-aaaa0001";
const HARBOR = "prj-aaaa0002";
const CASTELLAN = "prj-aaaa0003";
const QUILL = "prj-aaaa0004";
const AREA = "area-2m7c4h8n";
const WEBSITE = "prj-9x4t1b7e";

const place = (dir: string, type: string, id: string, title: string, extra: Record<string, unknown> = {}, body = "Text.\n") => {
  const slug = title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-");
  const path = type === "project" ? `projects/${slug}/project.md` : `${type === "area" ? "areas" : "domains"}/${slug}.md`;
  return put(dir, path, { id, type, title, summary: "A place.", lifecycle: "reviewed", created: "2026-12-01", updated: "2026-12-01", ...extra }, body);
};
const status = (value: string) => ({ notion_fields: { as_of: "2026-12-05T08:31:00Z", status: value, archived: false } });

async function setting(dir: string, change: (config: Record<string, any>) => void): Promise<void> {
  const path = join(dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  change(config);
  await writeFile(path, JSON.stringify(config));
}
const domains = (on: boolean) => (config: Record<string, any>) => { config.modules = { domains: on, orgs: true, documents: false, reports: false, tasks: false, planning: true }; };

async function world(context: TestContext) {
  const { dir, repo } = await answersWorld(context);
  await setting(dir, domains(true));
  await place(dir, "domain", STUDIO, "Studio");
  await place(dir, "area", CLIENT_WORK, "Client work", { domain: STUDIO, aliases: ["Clientela"] });
  await place(dir, "area", "area-aaaa0003", "Studio operations", { domain: STUDIO });
  await place(dir, "area", HOME_AREA, "Home");
  await place(dir, "project", HOME_PROJECT, "Home", { area: HOME_AREA, ...status("Active") });
  await place(dir, "project", HARBOR, "Harbor booking platform", { area: CLIENT_WORK, aliases: ["Muelle Sur"], ...status("Active") });
  await place(dir, "project", CASTELLAN, "Castellan archive handover", { area: CLIENT_WORK, ...status("Done") });
  await place(dir, "project", QUILL, "Análisis Quill", { area: CLIENT_WORK, ...status("On Hold") });
  const find = async (words: string, now = NOW): Promise<any> => {
    const run = await brain(["query", "--place", words, "--brain", dir, "--now", now, "--json"]);
    assert.equal(run.code, 0, run.stdout);
    return run.json.data;
  };
  return { dir, repo, find };
}

const ids = (data: any): string[] => data.place === null ? data.matches.map((match: any) => match.id) : [data.place.id];

async function files(dir: string): Promise<Record<string, string>> {
  const entries = (await readdir(dir, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile() && !entry.parentPath.includes(".git"));
  return Object.fromEntries(await Promise.all(entries.map(async (entry) => [join(entry.parentPath, entry.name), await readFile(join(entry.parentPath, entry.name), "utf8")])));
}

test("an exact name wins over a part of one, two exact names are both returned, and accents, case and aliases match", async (context) => {
  const { find } = await world(context);
  assert.deepEqual(ids(await find("studio")), [STUDIO], "not Studio operations");
  assert.deepEqual(ids(await find("Harbor")), [HARBOR]);
  assert.deepEqual(ids(await find("the Harbor project")), [HARBOR]);
  assert.deepEqual(ids(await find("ANALISIS")), [QUILL]);
  assert.deepEqual(ids(await find("muelle sur")), [HARBOR]);
  const both = await find("Home");
  assert.equal(both.place, null);
  assert.deepEqual(both.matches.map(({ id, type, title, in: parent }: any) => [id, type, title, parent]), [[HOME_AREA, "area", "Home", null], [HOME_PROJECT, "project", "Home", "Home"]]);
  assert.deepEqual(ids(await find("the Home project")), [HOME_PROJECT]);
  assert.deepEqual(ids(await find(HOME_AREA)), [HOME_AREA], "the answer to the question, by its id");
  for (const nothing of ["Bramble", "Harb", "?"]) {
    const none = await find(nothing);
    assert.deepEqual([none.place, none.matches, none.more], [null, [], 0], nothing);
  }
});

test("a list of matches is cut at five and says how many more there are", async (context) => {
  const { dir, find } = await world(context);
  for (let n = 1; n <= 7; n += 1) await place(dir, "project", `prj-bbbb000${n}`, `Lantern ${n}`);
  const data = await find("lantern");
  assert.deepEqual([data.place, data.matches.length, data.more], [null, 5, 2]);
});

test("a finished project is returned only when no live place matches, and the line says so", async (context) => {
  const { dir, find } = await world(context);
  const finished = await find("the Castellan archive handover");
  assert.deepEqual([finished.place.id, finished.place.state, finished.place.line], [CASTELLAN, "done", "Working in Castellan archive handover (Client work), a finished project."]);
  await place(dir, "project", "prj-aaaa0009", "Castellan archive handover 2", status("Planned"));
  assert.deepEqual(ids(await find("Castellan archive handover")), ["prj-aaaa0009"], "a live part wins over a finished exact name");
  await place(dir, "area", "area-aaaa0009", "Old garden", { lifecycle: "archived" });
  assert.deepEqual(ids(await find("Old garden")), [], "an archived Area is no place");
});

test("the line counts, names the place above and speaks the user's language", async (context) => {
  const { dir, find } = await world(context);
  assert.equal((await find("Studio")).place.line, "Working in Studio: 2 areas, 1 active project.");
  assert.equal((await find("Client work")).place.line, "Working in Client work (Studio): 1 active project.");
  assert.equal((await find("Quill")).place.line, "Working in Análisis Quill (Client work), on hold.");
  assert.deepEqual((await find("Studio")).place.briefs.map((brief: any) => brief.title), ["Client work", "Studio operations"]);
  await setting(dir, (config) => { config.settings = { ...config.settings, language: "es" }; });
  assert.equal((await find("Client work")).place.line, "Trabajando en Client work (Studio): 1 proyecto activo.");
});

test("with Domains off no Domain matches, and none is named in the line", async (context) => {
  const { dir, find } = await world(context);
  await setting(dir, domains(false));
  assert.deepEqual(ids(await find("Studio")), ["area-aaaa0003"]);
  assert.equal((await find("Client work")).place.line, "Working in Client work: 1 active project.");
});

test("a brief whose notes changed comes back up to date, with the user's own text, and no file is written", async (context) => {
  const { dir, find } = await world(context);
  const path = join(dir, "projects/acme-website/brief.md");
  const stored = await readFile(path, "utf8");
  await writeFile(path, stored.replace(/<!-- @user:start -->[\s\S]*<!-- @user:end -->/, "<!-- @user:start -->\nAsk Sam first.\n<!-- @user:end -->"));
  await put(dir, "knowledge/decisions/2026-12-09-new-host.md", { id: "dec-cccc0001", type: "decision", title: "Move to the new host", lifecycle: "reviewed", assessment: "accepted", date: "2026-12-09", projects: [WEBSITE], created: "2026-12-09", updated: "2026-12-09" }, "## Decision\nMove.\n");
  const before = await files(dir);
  const [brief] = (await find("Acme website")).place.briefs;
  assert.deepEqual(await files(dir), before);
  assert.match(brief.body, /Move to the new host/);
  assert.doesNotMatch(stored, /Move to the new host/);
  assert.ok(brief.generated_from.includes("dec-cccc0001"));
  assert.deepEqual([brief.path, brief.user_text], ["projects/acme-website/brief.md", "Ask Sam first."]);
  await brain(["views", "--brain", dir, "--json"]);
  assert.ok((await readFile(path, "utf8")).includes(brief.body), "the text brain views writes");
});

test("nothing the user excluded is returned, and a withheld title is neither matched nor shown", async (context) => {
  const { dir, find } = await world(context);
  const partly = { sources: ["src-ex1a3b4c"], lineage_cleared: [INPUT] };
  await place(dir, "project", "prj-dddd0001", "Quokka plan", { area: CLIENT_WORK, aliases: ["Marsupial"], ...partly, ...status("Active") }, `${LIVE_LINE}${EXCLUDED_LINE}`);
  await place(dir, "area", "area-dddd0001", "Quokka care", { domain: STUDIO, ...partly }, `${LIVE_LINE}${EXCLUDED_LINE}`);
  const decision = join(dir, "knowledge/decisions/2026-12-01-quokka-budget.md");
  await writeFile(decision, (await readFile(decision, "utf8")).replace("type: decision", `type: decision\nprojects: [${HARBOR}]`));
  for (const words of ["Quokka", "Quokka plan", "Marsupial", "Quokka care"]) assert.deepEqual(ids(await find(words)), [], words);
  assert.deepEqual(ids(await find("prj-dddd0001")), []);
  for (const words of ["Harbor", "Client work", "Studio"]) {
    const { query: _asked, ...answer } = await find(words);
    assert.doesNotMatch(JSON.stringify(answer), /quokka|marsupial|40k/i, words);
  }
  assert.match((await find("Harbor")).place.briefs[0].body, new RegExp(`${PARTLY_WITHHELD}, title withheld`));
  const brief = join(dir, "projects/harbor-booking-platform/brief.md");
  await put(dir, "projects/harbor-booking-platform/brief.md", { id: "vw-dddd0001", type: "view", title: "Harbor", view_kind: "brief", project: HARBOR, generated_from: [HARBOR, PARTLY_WITHHELD], generated_at: "2026-12-01T09:00:00Z", created: "2026-12-01", updated: "2026-12-01" }, "<!-- @generated:start -->\n<!-- @generated:end -->\n\n<!-- @user:start -->\nThe quokka budget is 40k.\n<!-- @user:end -->\n");
  assert.match(await readFile(brief, "utf8"), /quokka/);
  const [withheld] = (await find("Harbor")).place.briefs;
  assert.deepEqual([withheld.user_text, withheld.user_text_withheld], [undefined, true]);
});

test("the date is the day of the last complete reading of Notion, one that found nothing included, on a place and on a search", async (context) => {
  const b = await bench(context);
  const find = (now = NOW) => b.ok(["query", "--place", "Acme website"], now);
  const search = (now = NOW) => b.ok(["query", "--candidates", "auth"], now);
  const never = await find();
  assert.equal(never.place.line, "Working in Acme website (Clients).");
  assert.equal("notion_last_read" in never, false);
  const before = await search();
  assert.equal("notion_last_read" in before, false);

  await b.snapshot([]);
  assert.equal((await find()).place.line, "Working in Acme website (Clients). Notion last read on 10 December.");
  assert.deepEqual(await search(), { ...before, notion_last_read: "2026-12-10" });

  const replies = await emptyReplies(b.dir, join(b.dir, "..", "cut"), at(2880), ["projects"]);
  await writeFile(join(replies, "projects.1.json"), JSON.stringify({ object: "list", results: [], has_more: true, next_cursor: "c" }));
  const cut = await b.run(["sync", "snapshot", "--input", replies, "--output", join(b.dir, "..", "cut.json")], at(2880));
  assert.equal(cut.json.ok, false);
  assert.equal((await find(at(2880))).notion_last_read, "2026-12-10", "a reading cut short isn't one");

  await b.snapshot([], at(2880));
  assert.equal((await find(at(2880))).notion_last_read, "2026-12-12");
  assert.match((await find("2027-01-03T09:00:00Z")).place.line, /12 December 2026\.$/);
  await b.configure((config) => { config.settings = { ...config.settings, language: "es" }; });
  assert.match((await find()).place.line, /Notion se leyó por última vez el 12 de diciembre\.$/);
  await rm(join(b.dir, "_runs/sync.json"));
  assert.equal("notion_last_read" in (await find()), false);
});

test("a note that is read says how many changes wait for a yes, and one with none has no such key", async (context) => {
  const { dir } = await world(context);
  const proposal = (id: string, extra: Record<string, unknown>) => put(dir, `_proposals/2026-12-09-${id}.md`, { id, type: "proposal", title: id, created: "2026-12-09", updated: "2026-12-09", why: "Said so.", source: "mtg-8c4n2p7w", status: "pending", ...extra }, "");
  await proposal("prp-aaaa0001", { kind: "update_fact", target: WEBSITE, field: "budget", before: "80000 EUR", after: "90000 EUR", from: "2026-12-09" });
  await proposal("prp-aaaa0002", { kind: "review_notes", notes: ["dec-7k2m9q4x"], links: [{ target: WEBSITE, field: "tags", value: "web" }], changes: [{ kind: "add_to_note", target: WEBSITE, content: "More." }] });
  await proposal("prp-aaaa0003", { kind: "supersede", target: "dec-7k2m9q4x", supersedes: "dec-2p9f6h1r" });
  await proposal("prp-aaaa0004", { kind: "new_task", target: AREA, task_title: "Call Sam" });
  const run = await brain(["query", "--read", `${WEBSITE},dec-7k2m9q4x,dec-2p9f6h1r,${AREA}`, "--brain", dir, "--json"]);
  assert.deepEqual(run.json.data.notes.map((note: any) => note.waiting), [3, 1, 1, undefined]);
  assert.equal("waiting" in run.json.data.notes[3], false);
});

test("a change, a link or a whole proposal that rests on something excluded is not counted as waiting", async (context) => {
  const { dir } = await world(context);
  const live = [`src-ex1a3b4c#¶1:${passageHash("The vendor stays Acme.")}`];
  const excluded = [`src-ex1a3b4c#¶2:${passageHash("The quokka budget is 40k.")}`];
  const proposal = (id: string, extra: Record<string, unknown>) => put(dir, `_proposals/2026-12-09-${id}.md`, { id, type: "proposal", title: id, created: "2026-12-09", updated: "2026-12-09", why: "Said so.", source: "src-ex1a3b4c", status: "pending", ...extra }, "");
  const waiting = async (id: string): Promise<number | undefined> => (await brain(["query", "--read", id, "--brain", dir, "--json"])).json.data.notes[0].waiting;
  const listed = async (): Promise<any> => (await brain(["proposal", "list", "--waiting", "--brain", dir, "--json"])).json.data;

  await proposal("prp-bbbb0001", {
    kind: "review_notes", notes: [],
    changes: [{ kind: "add_to_note", target: WEBSITE, content: "Excluded." }, { kind: "add_to_note", target: WEBSITE, content: "Live." }],
    links: [{ target: AREA, field: "tags", value: "excluded" }, { target: AREA, field: "tags", value: "live" }],
    items: [["it-aaaa0001", "change", 0, excluded], ["it-aaaa0002", "change", 1, live], ["it-aaaa0003", "link", 0, excluded], ["it-aaaa0004", "link", 1, live]].map(([item_id, kind, ref, passages]) => ({ item_id, kind, ref, passages })),
  });
  assert.deepEqual((await listed()).waiting.find((item: any) => item.id === "prp-bbbb0001").held, [{ change: 0 }, { link: 0 }], "partly held");
  assert.equal(await waiting(WEBSITE), 1, "the held change is left out");
  assert.equal(await waiting(AREA), 1, "the held link is left out");

  await proposal("prp-bbbb0002", { kind: "add_to_note", target: HARBOR, content: "Excluded.", passages: excluded });
  assert.ok((await listed()).held.some((item: any) => item.id === "prp-bbbb0002"), "wholly held");
  assert.equal(await waiting(HARBOR), undefined);
  await proposal("prp-bbbb0003", { kind: "add_to_note", target: HARBOR, content: "Live.", passages: live });
  assert.equal(await waiting(HARBOR), 1);
});

test("in a subfolder of a linked folder the recall pack and the search are the root's, and nothing outside the repository is searched", async (context) => {
  const { dir, repo } = await answersWorld(context);
  const inner = join(repo, "src", "deep");
  await mkdir(inner, { recursive: true });
  await mkdir(join(repo, ".git"));
  for (const args of ANSWERS) assert.deepEqual(await recordedAnswer(args, dir, inner), await recordedAnswer(args, dir, repo), args.join(" "));
  assert.equal((await recordedAnswer(["recall", "--pack"], dir, inner)).data.caller.repo, "acme-api");
  const pack = async (folder: string): Promise<CliRun> => brain(["recall", "--pack", "--repo", folder, "--brain", dir, "--json"]);

  await writeFile(join(repo, ".brain"), "{");
  const broken = await pack(inner);
  assert.equal(broken.json.error.code, "USAGE");
  assert.ok(broken.json.error.message.includes(await realpath(repo)));

  await writeFile(join(repo, ".brain"), JSON.stringify({ project: WEBSITE }));
  await mkdir(join(repo, "src", ".git"));
  assert.equal((await pack(inner)).json.data.caller.project, null, "the inner repository ends at its own root");
  await rm(join(repo, "src", ".git"), { recursive: true });
  await rm(join(repo, ".git"), { recursive: true });
  assert.equal((await pack(inner)).json.data.caller.project, null, "a folder in no repository is searched alone");
  assert.equal((await pack(repo)).json.data.caller.project, WEBSITE);
});

test("a place's lessons are found in the brain's folder once it is given, another project's aren't, and a linked folder's reach stays", async (context) => {
  const { dir, repo } = await answersWorld(context);
  const recall = async (folder: string, ...args: string[]): Promise<any> => {
    const run = await brain(["recall", ...args, "--repo", folder, "--brain", dir, "--json"]);
    assert.equal(run.code, 0, run.stdout);
    return run.json.data;
  };
  const found = (data: any): string[] => (data.results ?? data.memories).map((memory: any) => memory.id).sort();
  const forms = [["--search", "database"], ["--pack"], ["--list"]];
  for (const form of forms) {
    assert.deepEqual(found(await recall(dir, ...form)), ["mem-aaaaaaa1"], form[0]);
    const placed = found(await recall(dir, ...form, "--place", WEBSITE));
    assert.ok(placed.includes("mem-aaaaaaa2") && !placed.includes("mem-aaaaaaa3") && !placed.includes("mem-aaaaaaa4"), form[0]);
    assert.deepEqual(await recall(repo, ...form, "--place", AREA), await recall(repo, ...form), "a linked folder keeps its own place");
  }
  const read = async (...args: string[]) => (await brain(["query", "--read", "mem-aaaaaaa2,mem-aaaaaaa3", "--repo", dir, ...args, "--brain", dir, "--json"])).json.data.notes.map((note: any) => note.status);
  assert.deepEqual(await read(), ["withheld", "withheld"]);
  assert.deepEqual(await read("--place", WEBSITE), ["ok", "withheld"]);
  const unknown = await brain(["recall", "--pack", "--place", "Harbor", "--repo", dir, "--brain", dir, "--json"]);
  assert.equal(unknown.json.error.code, "UNKNOWN_ID");
});

test("--place takes no option of the other forms", async (context) => {
  const { dir } = await answersWorld(context);
  for (const args of [["--place", "Harbor", "--limit", "3"], ["--place", "Harbor", "--repo", dir], ["--place", "Harbor", "--historical"], ["--place", "Harbor", "--candidates", "x"], ["--place", " "], ["--place", "Harbor", "extra"]]) {
    const run = await brain(["query", ...args, "--brain", dir, "--json"]);
    assert.equal(run.json.error.code, "USAGE", args.join(" "));
  }
  const human = await brain(["query", "--place", "Bramble", "--brain", dir]);
  assert.equal(human.stdout, "No Domain, Area or project has that name.\n");
});
