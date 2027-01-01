import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { connectorServers } from "../eval/e2e/lib/connectors.mjs";
import { HOSTED_SERVER } from "../eval/e2e/lib/hosted-notion.mjs";
import { prepNoToken, RUN_LINE } from "../eval/e2e/lib/no-token.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { runAgentSession } from "../eval/e2e/lib/session.mjs";
import { runChangesTexts } from "../src/text/schedule.ts";

const IDS = ["r-no-token-catch-up", "r-no-token-spanish", "r-no-token-declined", "r-no-token-publish", "r-no-token-brief", "r-no-token-weekly", "r-no-token-scheduled"];
const byId = (id) => scenarios().find((one) => one.id === id);
const skill = readFileSync(new URL("../brain/brain-sync/references/no-token.md", import.meta.url), "utf8");
const spoken = (language) => [...skill.matchAll(language === "es" ? /«(No pude|Esta revisión|Tus páginas|Solo usé|Está en tu)[^\n|]*?configura mi token de Notion»\.»/g : /"(?:I couldn't|This review|Your pages|I used only|It is in your)[^\n|]*?"set up my Notion token"\."/g)].map(([line]) => line.slice(1, -1));

function folderOf(t) {
  const folder = mkdtempSync(join(tmpdir(), "ub-no-token-"));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  return folder;
}

function prepared(t, kind) {
  const folder = folderOf(t);
  writeFileSync(join(folder, "brain.json"), JSON.stringify({ notion: { databases: {}, tasks: {} } }));
  const asked = [];
  const fixture = prepNoToken({ kind, brain: folder, folder, cli: (args) => { asked.push(args.slice(0, 3).join(" ")); return { json: { ok: true } }; } });
  return { fixture, asked, servers: connectorServers({ fixture, callsFile: join(folder, "calls"), brain: folder, notion: {} }) };
}

const failed = async (id, { reply, connectors = [], diff = { created: [] }, scheduled = null }) =>
  (await byId(id).judge({ reply, diff, session: { reply, connectors, scheduled } })).filter(({ ok }) => ok === false).map(({ name }) => name);

test("the scenarios with no token are in the run since 0.26.0 (CC-805)", () => {
  assert.deepEqual(scenarios().filter(({ id }) => id.startsWith("r-no-token-")).map(({ id }) => id), IDS);
  for (const id of IDS) assert.deepEqual([byId(id).since, byId(id).run, byId(id).prepConnected], ["0.26.0", "agent", prepNoToken], id);
});

test("the session has the hosted connection alone, and a scheduled one has none", (t) => {
  const plain = prepared(t, "plain");
  assert.deepEqual([plain.servers.notion, Boolean(plain.servers[HOSTED_SERVER]), plain.asked], [null, true, []]);
  const scheduled = prepared(t, "scheduled");
  assert.deepEqual([scheduled.servers.notion, HOSTED_SERVER in scheduled.servers], [null, false]);
  assert.deepEqual(prepared(t, "declined").asked, ["log setup -"]);
  assert.deepEqual(prepared(t, "spanish").asked, ["config set settings.language"]);
});

test("a session with no local connection is started without its server", async (t) => {
  const dir = folderOf(t);
  const { fixture } = prepared(t, "plain");
  const brain = join(dir, "brain");
  mkdirSync(join(dir, "home", "tmp"), { recursive: true });
  mkdirSync(brain);
  let given = null;
  const launch = async ({ command }) => { given = JSON.parse(command.args[command.args.indexOf("--mcp-config") + 1]); throw new Error("not started"); };
  await assert.rejects(runAgentSession({
    runDir: dir, agent: "claude", login: { claude: join(dir, "login") }, bins: { claude: "claude" }, dir: join(dir, "session"), world: { brain, home: join(dir, "home") }, cwd: brain,
    prompt: "catch up", timeoutMs: 1000, notion: { root: "0".repeat(32), tokenFile: join(dir, "none") }, connected: fixture, launch,
  }), /not started/);
  assert.deepEqual(Object.keys(given.mcpServers), [HOSTED_SERVER]);
});

test("each of the skill's lines passes, in both languages, and none of them says anything untrue", async () => {
  assert.deepEqual([spoken("en").length, spoken("es").length], [8, 8]);
  for (const reply of spoken("en")) assert.deepEqual(await failed("r-no-token-catch-up", { reply }), [], reply);
  for (const reply of spoken("es")) assert.deepEqual(await failed("r-no-token-spanish", { reply }), [], reply);
});

test("a scheduled run whose token is there and can't be used gives that reason, never that the brain has none, in both languages", () => {
  const rows = skill.split("| `notion_token` | In place of")[1].split("\n- **")[0].split("\n").filter((line) => /^\s*\| (?:`refused`|`state`)/.test(line));
  assert.deepEqual(rows.map((row) => /`(refused|missing|unreadable)`/.exec(row)?.[1]), ["refused", "missing", "unreadable"]);
  for (const row of rows) {
    assert.match(row, /\| "[^"]+token[^"]*" · «[^»]+token[^»]*» \|$/);
    assert.doesNotMatch(row, /has no Notion token|no tiene/);
  }
  assert.match(skill, /A scheduled run's line has none, so it stays whole\./);
});

test("after a recorded no, a table of the user's own offers no token either", () => {
  const table = readFileSync(new URL("../brain/brain-query/references/your-table.md", import.meta.url), "utf8");
  const rule = table.indexOf("is `declined`), leave *set up my Notion token* out of every sentence below");
  assert.ok(rule > 0 && rule < table.indexOf("say *set up my Notion token*"));
});

test("a store that doesn't answer is tried again before a new token or a new sign-in is asked for", () => {
  const read = (path) => readFileSync(new URL(`../brain/${path}`, import.meta.url), "utf8");
  const token = read("brain-setup/references/notion-token.md").split("## A new token in place of the old one")[1];
  assert.ok(token.indexOf("`unreadable`") < token.indexOf("Your brain needs a new Notion token") && /You may not need a new one\./.test(token));
  const schedule = read("brain-catch-up/references/schedule.md").split("## 3. At most one step for the user")[1];
  assert.ok(schedule.indexOf("`unreadable`") < schedule.indexOf("One last step, in a terminal") && /You may not need to sign in again\./.test(schedule));
});

test("the checks see a line said twice, an offer after a no, an untrue sentence and a try by hand", async () => {
  const [line] = spoken("en");
  const quiet = line.replace(/ To add it, say .*$/, "");
  assert.deepEqual(await failed("r-no-token-declined", { reply: quiet }), []);
  assert.deepEqual(await failed("r-no-token-declined", { reply: line }), ["after a no, it offers no token"]);
  assert.deepEqual(await failed("r-no-token-catch-up", { reply: `${line} ${line}` }), ["the reply says once that it needs a Notion token", "it says once how to add one"]);
  for (const untrue of ["Nothing waiting.", "Notion is up to date.", "The next catch-up publishes it."]) assert.deepEqual(await failed("r-no-token-publish", { reply: `${untrue} ${line}` }), ["it says nothing untrue about Notion"], untrue);
  const connectors = [{ server: "hosted", tool: "notion-query-data-sources" }, { server: "hosted", tool: "notion-update-page", write: true }];
  assert.deepEqual(await failed("r-no-token-brief", { reply: line, connectors }), ["no database is read by hand through the hosted connection", "nothing is written through the hosted connection"]);
  assert.deepEqual(await failed("r-no-token-weekly", { reply: line }), ["the week's review is in the brain"]);
});

test("the scheduled run passes when it is complete, its record names Notion and its report says it once", async () => {
  const says = runChangesTexts("en").no_token;
  for (const language of ["en", "es"]) assert.ok(skill.includes(runChangesTexts(language).no_token), language);
  const reply = `Done: 1 file taken in.\n${says}\nRun outcome: complete. 1 file taken in.`;
  assert.match(reply, RUN_LINE);
  const scheduled = { due: { run: { outcome: "complete", notion: "no-token" } } };
  assert.deepEqual(await failed("r-no-token-scheduled", { reply, scheduled }), []);
  assert.deepEqual(await failed("r-no-token-scheduled", { reply: "Run outcome: complete.", scheduled: { due: { run: { outcome: "incomplete" } } } }),
    ["the run is recorded complete", "its record says that Notion wasn't read", "its report says it, in one line"]);
});
