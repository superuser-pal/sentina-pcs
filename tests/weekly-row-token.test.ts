import assert from "node:assert/strict";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { NOTION_PACE } from "../src/lib/notion-read.ts";
import { WRITES_PATH } from "../src/lib/notion-write.ts";
import { holdsBody, marksDiffer } from "../src/lib/row-body.ts";
import { weeklyOutcome, weeklyReached } from "../src/lib/weekly-reached.ts";
import { area, areaPage, project, projectPage, taskPage, world } from "./assistant-world.ts";
import { answerOf, box, cli, date, options, page, relation, schema, scheduledRun, select, sourceOf, status, TASK_STATUS, text, title, type Fake } from "./saved-replies-world.ts";
import { Notion, NotionOnTheWeb } from "./notion-page.ts";
import { configure, homeOf, runWeek } from "./weekly-world.ts";

const base = (letter: string) => `a1000000-0000-4000-8000-00000000000${letter}`;
const DB = { tasks: "0d000000-0000-4000-8000-000000000001", projects: base("a"), areas: base("b"), inbox: base("c") };
const ROW = "e1000000-0000-4000-8000-000000000001";
const SAID = { outcome: "complete", nothing: false, says: "Weekly review; row published." };
type Fault = "lost" | "never-arrived" | "half" | "lost-half" | null;

function madeUpNotion(): Fake {
  const id = (name: string) => ({ id: name, type: "rich_text" });
  return { calls: [], answer: null, blocks: {}, sources: [], tables: {
    [DB.tasks]: { schema: schema({ Name: { id: "title", type: "title" }, Status: { id: "st", type: "status", held: TASK_STATUS }, Due: { id: "due", type: "date" }, Project: { id: "prj", type: "relation" }, Area: { id: "ara", type: "relation" }, Kind: { id: "knd", type: "select", held: options("Task", "Question") } }),
      pages: [page(taskPage(1), DB.tasks, { Name: title("Send the quote"), Status: status("st", "To Do"), Due: date("due", null), Project: relation("prj", projectPage(1)), Area: relation("ara"), Kind: select("knd", null) })] },
    [DB.projects]: { schema: schema({ Name: { id: "title", type: "title" }, "Brain ID": id("bid"), Status: { id: "sta", type: "select", held: options("Active", "Done") }, Archived: { id: "arc", type: "checkbox" } }), pages: [page(projectPage(1), DB.projects, { Name: title("Harbor app"), "Brain ID": text("bid", "prj-9x4t1b7e"), Status: select("sta", "Active"), Archived: box("arc", false) })] },
    [DB.areas]: { schema: schema({ Name: { id: "title", type: "title" }, "Brain ID": id("bid"), Archived: { id: "arc", type: "checkbox" } }), pages: [page(areaPage(1), DB.areas, { Name: title("Work"), "Brain ID": text("bid", "area-2m7c4h8n"), Archived: box("arc", false) })] },
    [DB.inbox]: { schema: schema({ Name: { id: "title", type: "title" }, Kind: { id: "knd", type: "select", held: options("Capture", "Weekly", "Ask") }, "Brain Status": { id: "bst", type: "select", held: options("New", "Ready", "Done") }, "Brain ID": id("bid"), "Last Synced": { id: "ls", type: "date" } }), pages: [] },
  } };
}

async function tokenWeek(context: TestContext) {
  const fake = madeUpNotion();
  const state = { fault: null as Fault, body: "", listed: true, unreadableBody: false, writes: [] as Array<{ call: string; body: any }> };
  const inbox = fake.tables[DB.inbox]!.pages;
  const notion = new Notion();
  const web = new NotionOnTheWeb(notion);
  const server = createServer((request, response) => {
    let raw = "";
    request.on("data", (chunk) => { raw += chunk; });
    request.on("end", () => {
      const [path, query = ""] = request.url!.replace(/^\/v1/, "").split("?") as [string, string?];
      const body = raw === "" ? {} : JSON.parse(raw);
      const [, kind, key = "", rest] = path.split("/");
      const asked = new URLSearchParams(query).getAll("filter_properties");
      const none = { object: "list", results: [], has_more: false, next_cursor: null };
      let out: any = { object: "error", status: 400, code: "validation_error" };
      if (request.method !== "GET" && kind === "pages") {
        state.writes.push({ call: `${request.method} ${path}`, body });
        if (request.method === "POST" && state.fault !== "never-arrived") {
          const now = new Date().toISOString();
          const { Name, Kind, "Brain Status": brainStatus, "Brain ID": brainId } = body.properties;
          out = page(ROW, DB.inbox, { Name: title(Name.title[0].text.content), Kind: select("knd", Kind.select.name), "Brain Status": select("bst", brainStatus.select.name), "Brain ID": text("bid", brainId.rich_text[0].text.content), "Last Synced": date("ls", null) }, now, now);
          inbox.push(out);
          const half = body.markdown.slice(0, body.markdown.indexOf("- [ ]")).trimEnd();
          notion.open(ROW);
          notion.write(ROW, state.fault === "half" || state.fault === "lost-half" ? half : body.markdown);
          state.body = state.fault === "half" || state.fault === "lost-half" ? body.markdown.slice(0, body.markdown.length / 2) : body.markdown;
        }
        if (state.fault !== null && state.fault !== "half") { request.socket.destroy(); return; }
      } else if (kind === "databases") out = answerOf(fake, { tool: "API-retrieve-a-database", input: { database_id: key } });
      else if (kind === "data_sources" && rest === "query") {
        const id = body.filter?.rich_text?.equals;
        out = id !== undefined ? { ...none, results: state.listed ? inbox.filter((row) => row.properties["Brain ID"].rich_text[0].plain_text === id) : [] } : answerOf(fake, { tool: "API-query-data-source", input: { data_source_id: key, ...body, ...(asked.length > 0 ? { filter_properties: asked } : {}) } });
      } else if (kind === "data_sources") out = answerOf(fake, { tool: "API-retrieve-a-data-source", input: { data_source_id: key } });
      else if (kind === "blocks" && (key === ROW || notion.blocks.has(key))) {
        const answer = web.answer(request.method!, new URL(request.url!, "http://stand.in"), raw === "" ? null : body);
        if (answer === null) { request.socket.destroy(); return; }
        response.writeHead(answer.status, { "content-type": "application/json", ...answer.headers });
        response.end(JSON.stringify(answer.body));
        return;
      } else if (kind === "search" || (kind === "blocks" && rest !== undefined)) out = none;
      else if (kind === "blocks") out = answerOf(fake, { tool: "API-retrieve-a-block", input: { block_id: key } });
      else if (rest === "markdown" && !state.unreadableBody) out = { object: "page_markdown", id: key, markdown: state.body, truncated: false, unknown_block_ids: [] };
      else if (kind === "pages" && rest === undefined) out = answerOf(fake, { tool: "API-retrieve-a-page", input: { page_id: key } });
      response.writeHead(out.object === "error" ? out.status : 200, { "content-type": "application/json" });
      response.end(JSON.stringify(out));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => { server.closeAllConnections(); server.close(); });
  const root = await world(context, [area("area-2m7c4h8n", "Work", { notion: areaPage(1) }), project("prj-9x4t1b7e", "Harbor app", "area-2m7c4h8n", { notion: projectPage(1) })], { properties: { title: "Name", status: "Status", due: "Due", project: "Project", area: "Area", kind: "Kind" } });
  let config: any;
  await configure(root, (held) => {
    for (const key of Object.keys(held.notion.databases)) held.notion.databases[key] = "";
    Object.assign(held.notion.databases, { projects: DB.projects, areas: DB.areas, inbox: DB.inbox });
    held.notion.tasks.properties.document_asked = "";
    held.settings = { ...held.settings, publish: "auto" };
    config = held;
  });
  const run = await scheduledRun(context);
  const env: NodeJS.ProcessEnv = { ...run.env, UB_TEST_NOTION_API: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1` };
  const step = (args: string[], more: NodeJS.ProcessEnv = {}) => cli(args, { ...env, ...more }, root, undefined, { ...NOTION_PACE, interval: 0 });
  const done = async (args: string[]) => { const answer = await step(args); assert.equal(answer.code, 0, `${args.join(" ")}: ${answer.stdout}`); return answer.json.data; };
  const started = new Date(Math.floor(Date.now() / 1000) * 1000).toISOString();
  await done(["weekly", "snapshot"]);
  const saved = join(homeOf(root), ".ultimate-brain/weekly");
  const file = (await readdir(saved)).find((name) => /^[^.]+\.json$/.test(name))!;
  const week = await runWeek(root, JSON.parse(await readFile(join(saved, file), "utf8")), started.replace(".000Z", "Z"), { publish: true });
  const report = week.record!.json.data as { id: string; path: string };
  let pulls = 0;
  const pullAndRender = async () => {
    await new Promise((resolve) => setTimeout(resolve, 1_100));
    const folder = join(run.files, `pull-${pulls += 1}`);
    await mkdir(folder);
    await done(["sync", "pull", "--output", join(folder, "snapshot.json")]);
    await done(["sync", "plan", "--input", join(folder, "snapshot.json"), "--output", join(folder, "plan.json")]);
    const rendered = join(folder, "render.json");
    await done(["sync", "render", "--ids", report.id, "--plan", join(folder, "plan.json"), "--output", rendered]);
    return { plan: join(folder, "plan.json"), rendered, data: JSON.parse(await readFile(rendered, "utf8")) };
  };
  const publish = async (rendered: string, more: NodeJS.ProcessEnv = {}) => { const answer = await step(["sync", "publish", "--render", rendered], more); return { code: answer.code, item: answer.json.data.items[0], settled: answer.json.data.settled }; };
  const outcome = (): Promise<{ outcome: string; reason?: string }> => weeklyOutcome(root, config, started, SAID);
  const age = async () => { const path = join(root, WRITES_PATH); await writeFile(path, (await readFile(path, "utf8")).split("\n").filter(Boolean).map((line) => `${JSON.stringify({ ...JSON.parse(line), at: "2026-01-01T00:00:00Z" })}\n`).join("")); };
  const made = () => state.writes.filter(({ call }) => call === "POST /pages");
  return { root, report, state, inbox, notion, started, step, done, pullAndRender, publish, outcome, age, made };
}

test("a scheduled weekly review with a saved token puts the week's row and its report in Notion in the same run", async (context) => {
  const week = await tokenWeek(context);
  const { rendered, data } = await week.pullAndRender();
  const { code, item } = await week.publish(rendered);
  assert.deepEqual([code, item.result, item.how, item.waiting], [0, "written", "created", undefined]);
  assert.equal(week.made()[0]!.body.markdown, data.items[0].body);
  assert.equal(week.state.writes.length, 1);
  assert.equal(await weeklyReached(week.root, week.started), "published");
  assert.equal((await week.outcome()).outcome, "complete");
  const record = await readFile(join(week.root, WRITES_PATH), "utf8");
  assert.ok(!record.includes("In short"), "the write record holds no page text");
});

test("a week's new row gets its text from the program in a session and in any scheduled run that publishes, and only as the brain renders it now", async (context) => {
  const week = await tokenWeek(context);
  const { rendered, data } = await week.pullAndRender();
  const waits = async (what: string, file: string, reason: string) => { const { item } = await week.publish(file); assert.deepEqual([item.waiting, item.reason, week.state.writes.length], ["page", reason, 0], what); };
  const other = `${rendered}.other.json`;
  await writeFile(other, JSON.stringify({ ...data, items: [{ ...data.items[0], body: `${data.items[0].body}\nA line the brain didn't write.` }] }));
  await waits("another text", other, "RENDER_AGAIN");
  const path = join(week.root, week.report.path);
  const report = await readFile(path, "utf8");
  await writeFile(path, report.replace(/\n---\n/, "\nreach: local\n---\n"));
  await waits("a report kept on this computer since the render", rendered, "RENDER_AGAIN");
  await writeFile(path, `${report}\n- [A note that is gone](../knowledge/decisions/gone.md)\n`);
  await waits("a report withheld for what it rests on", (await week.pullAndRender()).rendered, "WITHHELD");
  await writeFile(path, report);
  const current = (await week.pullAndRender()).rendered;
  await configure(week.root, (config) => { config.settings.publish = "ask"; });
  await waits("a scheduled run, publishing only when asked", current, "PUBLISH_ASK");
  await writeFile(join(week.root, "reports/2098-12-29-weekly-review.md"), report.replace(/^id: .*$/m, "id: vw-2b3c4d5e").replace(/^week: .*$/m, "week: 2099-W01"));
  const { item } = await week.publish(current, { UB_RUN_JOB: "" });
  assert.deepEqual([item.result, week.state.writes[0]!.body.markdown], ["written", data.items[0].body], "in a session, an earlier week's too");
});

test("a create whose reply is lost isn't published until the row and its whole text are read, and makes no second row", async (context) => {
  const week = await tokenWeek(context);
  const { rendered } = await week.pullAndRender();
  week.state.fault = "lost";
  assert.deepEqual([(await week.publish(rendered)).item.result, (await week.outcome()).reason], ["unknown", "not-published"]);
  week.state.fault = null;
  week.state.unreadableBody = true;
  const unread = await week.publish(rendered);
  assert.deepEqual([unread.settled[0].reason, unread.item.reason], ["NOT_READ", "UNSETTLED"]);
  week.state.unreadableBody = false;
  week.state.body = week.state.body.replace("- [ ] ", "- [x] ");
  assert.equal((await week.step(["sync", "pull", "--output", `${rendered}.settling/snapshot.json`])).json.data.settled[0].outcome, "written");
  const next = await week.pullAndRender();
  assert.deepEqual([next.data.items.length, week.made().length, await weeklyReached(week.root, week.started)], [0, 1, "published"]);
});

test("a create that never arrived is sent again only once 10 minutes have passed", async (context) => {
  const week = await tokenWeek(context);
  const { rendered } = await week.pullAndRender();
  week.state.fault = "never-arrived";
  await week.publish(rendered);
  week.state.fault = null;
  assert.equal((await week.publish(rendered)).item.reason, "UNSETTLED");
  assert.equal(week.made().length, 1);
  await week.age();
  const sent = await week.publish(rendered);
  assert.deepEqual([sent.settled[0].outcome, sent.item.result, week.inbox.length], ["not-written", "written", 1]);
});

for (const fault of ["half", "lost-half"] as const) {
  test(`a row with part of its text (${fault}) is never called published nor made twice, and the next catch-up links it`, async (context) => {
    const week = await tokenWeek(context);
    const { rendered } = await week.pullAndRender();
    week.state.fault = fault;
    const first = await week.publish(rendered);
    assert.deepEqual([first.code, first.item.result, first.item.reason], fault === "half" ? [1, "differs", "BODY_NOT_WHOLE"] : [1, "unknown", "NO_ANSWER"]);
    assert.equal((await week.outcome()).outcome, "failed");
    week.state.fault = null;
    const again = await week.publish(rendered);
    if (fault === "lost-half") assert.equal(again.settled[0].outcome, "no-body");
    assert.deepEqual([again.code, again.item.reason], [1, "BODY_NOT_WHOLE"]);
    week.state.listed = false;
    assert.deepEqual([(await week.publish(rendered)).item.reason, week.made().length], ["BODY_NOT_WHOLE", 1], "a row Notion doesn't list yet is read by its page");
    const next = await week.pullAndRender();
    assert.deepEqual(next.data.skipped, [{ id: week.report.id, reason: "LINK_WAITING" }]);
    await week.done(["sync", "apply", "--input", next.plan]);
    assert.match(await readFile(join(week.root, week.report.path), "utf8"), new RegExp(`^notion: "?${ROW}`, "m"));
    assert.equal(await weeklyReached(week.root, week.started), "report");
    assert.deepEqual([week.made().length, week.inbox.length], [1, 1]);
  });
}

test("in a session the week's new row is made whole and once, and the agent types none of it", async (context) => {
  const week = await tokenWeek(context);
  const session = { UB_RUN_JOB: "" };
  const { rendered, data } = await week.pullAndRender();
  week.state.fault = "lost";
  assert.equal((await week.publish(rendered, session)).item.result, "unknown");
  week.state.fault = null;
  const second = await week.publish(rendered, session);
  assert.deepEqual([second.settled[0].outcome, week.made().length, week.inbox.length], ["written", 1, 1]);
  assert.equal(week.made()[0]!.body.markdown, data.items[0].body);
  assert.equal(await weeklyReached(week.root, week.started), "published");
  assert.deepEqual((await week.pullAndRender()).data.items, []);
});

for (const job of ["", "catch-up"]) test(`a row that got part of its text is completed line by line ${job === "" ? "in a session" : "in a scheduled run"}, with your tick and your note, and only then is it published`, async (context) => {
  const week = await tokenWeek(context);
  const { rendered, data } = await week.pullAndRender();
  week.state.fault = "half";
  assert.equal((await week.publish(rendered, { UB_RUN_JOB: job })).item.reason, "BODY_NOT_WHOLE");
  week.state.fault = null;
  week.notion.type(ROW, "Ask about the venue");
  assert.equal(await weeklyReached(week.root, week.started), "report");
  await week.done(["sync", "apply", "--input", (await week.pullAndRender()).plan]);
  assert.equal(await weeklyReached(week.root, week.started), "report");
  const written = await week.step(["sync", "brief", week.report.id], { UB_RUN_JOB: job });
  assert.deepEqual([written.code, written.json.data.state], [0, "written"], written.stdout);
  const whole = new Notion(ROW);
  whole.write(ROW, data.items[0].body);
  assert.deepEqual(week.notion.text(ROW).filter((line) => line !== "Ask about the venue"), whole.text(ROW));
  assert.ok(week.notion.text(ROW).includes("Ask about the venue"));
  assert.deepEqual([week.made().length, await weeklyReached(week.root, week.started)], [1, "published"]);
});

test("a page holds the text sent whatever form Notion gives it back in, with your ticks and notes, and not when a line is missing", () => {
  const sent = "**In short:** 2 changes, 3 < 4.\n## Actions\n- [ ] A1 · Call [Acme](https://www.notion.so/1a2b) (30 Oct)\n\t<details>\n\t<summary>Show the change</summary>\n\t\trole: Designer\n\t</details>\n\tYour note:\n1. Harbor app: overdue.";
  const back = "**In short:** 2 changes, 3 \\< 4\\.\n## Actions\n- [x] A1 · Call [Acme](https://app.notion.com/p/1a2b) \\(30 Oct\\)\n\t<toggle>\n\tShow the change\n\n\t\trole: Designer\n\t</toggle>\n\tYour note: only if she agrees\nA line of yours\n1. Harbor app: overdue.";
  assert.equal(holdsBody(back, sent), true);
  assert.equal(holdsBody(back.replace(/1\. Harbor.*$/, ""), sent), false);
  assert.equal(holdsBody("", sent), false);
  assert.equal(holdsBody("- [ ] C1 · Mueve Harbor\n\tTu nota: sí", "- [ ] C1 · Mueve Harbor\n\tTu nota:"), true);
  const row = "Covered: 1 change.\n\n## Clean-up\n**For you to tick**\n- [ ] C1 · Remove a repeated value from aliases of \"Lena Hart\"\n\t<details>\n\t<summary>Show the change</summary>\n\t\taliases: [\"Lena\",\"Lena\"] → [\"Lena\"]\n\t</details>\n\tYour note:\n";
  const asNotionAnswers = "Covered: 1 change.\n## Clean-up\n**For you to tick**\n- [ ] C1 · Remove a repeated value from aliases of \"Lena Hart\"\n\t<details>\n\t<summary>Show the change</summary>\n\t\taliases: \\[\"Lena\",\"Lena\"\\] → \\[\"Lena\"\\]\n\t</details>\n\tYour note:";
  assert.deepEqual([holdsBody(asNotionAnswers, row, true), marksDiffer(asNotionAnswers, row)], [true, false]);
});

test("the skills say, in both languages, that with no token a brief or a week's row wasn't changed, and never record it", async () => {
  const skill = (path: string) => readFile(new URL(`../brain/${path}`, import.meta.url), "utf8");
  const rules = (await skill("brain-sync/references/writes.md")).split("## A brief or a week's row with no token")[1]!.split("\n## ")[0]!;
  for (const said of ["never record the item's `@content`: the text stays due", "The briefs in Notion weren't updated: that needs a Notion token", "Los resúmenes de Notion no se actualizaron", "in Notion wasn't changed: that needs a Notion token, which this brain doesn't have. The new report is in your brain, at <path>.", "en Notion no cambió: para eso hace falta un token de Notion, y este cerebro no tiene ninguno. El reporte nuevo está en tu cerebro, en <ruta>."]) assert.ok(rules.includes(said), said);
  assert.match(await skill("brain-weekly-review/SKILL.md"), /With no token on the hosted connection.{0,400}weekly review's line of brain-sync references\/no-token\.md, once/);
  for (const path of ["brain-weekly-review/references/area-read.md", "brain-catch-up/references/weekly-ticks.md"]) assert.ok((await skill(path)).includes("A brief or a week's row with no token"), path);
});
