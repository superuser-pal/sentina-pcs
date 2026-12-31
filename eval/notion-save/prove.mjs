#!/usr/bin/env node

import { spawn } from "node:child_process";
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

import { readTemplateVersion } from "../e2e/lib/space.mjs";
import { createGuard, defaultState, loadSpace } from "../guard/guard.mjs";
import { serveGuard } from "../guard/serve.mjs";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
const FIELD = "Notes";
const PROOF = "CC-770 restore proof";
const HOW_TO_GIVE_IT = "NOTION_TOKEN is not set. Don't type the token on the command line, where the shell keeps it: eval/notion-save/README.md has the command that asks for it";
const bare = (id) => id.replaceAll("-", "");
const rich = (content) => [{ type: "text", text: { content } }];
const titled = (content) => ({ title: { title: rich(content) } });

const SETTABLE = new Set(["title", "rich_text", "number", "select", "checkbox", "date", "url"]);
const plain = (parts) => parts.map((part) => ({ type: "text", text: { content: part.plain_text } }));

export function columnsFrom(source) {
  return Object.fromEntries(Object.entries(source.object.properties).map(([name, { type, [type]: config }]) => {
    if (type === "select") return [name, { type, select: { options: config.options.map(({ name: option, color }) => ({ name: option, color })) } }];
    return [name, { type, [type]: type === "number" ? { format: config.format ?? "number" } : {} }];
  }));
}

export function valuesFrom(row) {
  return Object.fromEntries(Object.entries(row.object.properties).filter(([, { type, [type]: value }]) => SETTABLE.has(type) && value !== null).map(([name, { type, [type]: value }]) => {
    if (type === "title" || type === "rich_text") return [name, { [type]: plain(value) }];
    return [name, { [type]: type === "select" ? { name: value.name } : value }];
  }));
}

async function childrenOf(guard, id) {
  const all = [];
  for (let cursor = ""; ;) {
    const reply = await guard.call("GET", `/blocks/${id}/children?page_size=100${cursor === "" ? "" : `&start_cursor=${cursor}`}`);
    all.push(...reply.results);
    if (reply.has_more !== true) return all;
    cursor = reply.next_cursor;
  }
}

const makePage = (guard, parent, name, markdown) => guard.call("POST", "/pages", { parent: { type: "page_id", page_id: parent }, properties: titled(name), ...(markdown === undefined ? {} : { markdown }) });

async function fillProof(guard, proof) {
  const database = async (parent, name) => {
    const made = await guard.call("POST", "/databases", { parent: { type: "page_id", page_id: parent }, title: rich(name), initial_data_source: { properties: {
      Name: { type: "title", title: {} }, [FIELD]: { type: "rich_text", rich_text: {} }, Stage: { type: "select", select: { options: [{ name: "First", color: "blue" }, { name: "Second", color: "green" }] } },
      Amount: { type: "number", number: { format: "number" } }, Agreed: { type: "checkbox", checkbox: {} },
    } } });
    const source = made.data_sources[0].id;
    const rows = [];
    for (const [n, who] of ["Harbor", "Atlas", "Meadow"].entries()) {
      rows.push(await guard.call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: source }, properties: { Name: { title: rich(`${who} (made up)`) }, [FIELD]: { rich_text: rich(`What ${who} asked for`) }, Stage: { select: { name: n === 0 ? "First" : "Second" } }, Amount: { number: 100 + n }, Agreed: { checkbox: n === 1 } }, markdown: `The text of ${who}\n- one\n\t- two, inside it` }));
    }
    return { id: made.id, source, rows };
  };
  const lostPage = await makePage(guard, proof.id, "The lost page", "## What was agreed\nWe start on *Monday* [or not]\n- the first step\n\t- a step inside it");
  return { lostPage, lost: await database(proof.id, "The lost database"), kept: await database(proof.id, "The database that loses a field") };
}

async function makeAgain(guard, proof, file) {
  const page = file.pages.find(({ title }) => title === "The lost page");
  await guard.call("POST", "/pages", { parent: { type: "page_id", page_id: proof.id }, properties: titled(page.title), markdown: page.text });
  const database = file.databases.find(({ title }) => title === "The lost database");
  const source = file.sources.find(({ id }) => id === database.sources[0]);
  const made = await guard.call("POST", "/databases", { parent: { type: "page_id", page_id: proof.id }, title: rich(database.title), initial_data_source: { properties: columnsFrom(source) } });
  for (const row of file.pages.filter(({ inside }) => inside === source.id)) {
    await guard.call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: made.data_sources[0].id }, properties: valuesFrom(row), ...(row.text === "" ? {} : { markdown: row.text }) });
  }
}

export async function prove({ guard: given, brain, ask, say, signal, report = {} }) {
  const guard = { root: given.root, call: (...args) => { signal?.throwIfAborted(); return given.call(...args); } };
  const checks = report.checks = [];
  const check = (name, ok, read = "") => { signal?.throwIfAborted(); checks.push({ name, ok, ...(ok || read === "" ? {} : { read }) }); say(`${ok ? "ok    " : "FAILED"}  ${name}${ok || read === "" ? "" : `: ${read}`}`); };
  const scratch = (await childrenOf(guard, guard.root)).find((each) => each.type === "child_page" && each.child_page.title === "Scratch");
  if (scratch === undefined) throw new Error("the test space has no Scratch page: run the reset first (docs/releasing.md, The test space)");
  const folder = mkdtempSync(join(tmpdir(), "notion-save-proof-"));
  const output = join(folder, "notion.json");
  let proof = null;
  try {
    say("Making one page and two databases under Scratch…");
    signal?.throwIfAborted();
    report.left = true;
    proof = await makePage(guard, scratch.id, `${PROOF} ${new Date().toISOString().slice(0, 16)}`);
    const made = await fillProof(guard, proof);
    const archived = await guard.call("PATCH", `/pages/${made.kept.rows[2].id}`, { is_archived: true }).then((reply) => reply.is_archived === true, () => false);
    report.archived_row = archived;
    if (!archived) say("note    Notion didn't let the program archive a row, so an archived row isn't in this proof");
    const compare = async () => (await brain(["notion", "compare", "--input", output])).json?.data ?? null;
    const shown = (data) => JSON.stringify(data === null ? "no reply" : { missing: data.missing, added: data.added, changed: data.changed, unread: data.unread }).slice(0, 1500);

    const saved = await brain(["notion", "save", "--page", proof.id, "--output", output]);
    check("the file is complete", saved.status === 0 && saved.json?.data?.complete === true, JSON.stringify(saved.json?.data?.unread ?? saved.json?.error ?? saved.stderr));
    if (saved.json?.data === undefined) return checks;
    const file = JSON.parse(readFileSync(output, "utf8"));
    check("it holds both databases, their six rows and the page", file.databases.length === 2 && file.pages.filter(({ kind }) => kind === "row").length === 6 && file.pages.some(({ title }) => title === "The lost page"), JSON.stringify(saved.json.data.counts));
    if (archived) check("it holds the archived row", file.pages.some(({ id, object }) => id === bare(made.kept.rows[2].id) && object.is_archived === true));
    const before = await compare();
    check("nothing differs right after it", before?.same === true, shown(before));

    await guard.call("DELETE", `/blocks/${made.lostPage.id}`);
    await guard.call("DELETE", `/blocks/${made.lost.id}`);
    await guard.call("PATCH", `/data_sources/${made.kept.source}`, { properties: { [FIELD]: null } });
    const lost = await compare();
    const names = lost?.missing.map(({ kind, title }) => `${kind} ${title}`) ?? [];
    check("the comparison finds the page, the database and the field that went", lost?.same === false && names.includes("page The lost page") && names.includes("database The lost database") && lost.changed.some(({ fields }) => fields.some((field) => field.name === FIELD && field.change === "missing")), shown(lost));

    say("Making the page and the database again, from the file alone…");
    await makeAgain(guard, proof, file);
    await ask([
      "", "Now the field, by hand:", "  1. In Notion, open Scratch, then the page \"CC-770 restore proof …\".",
      "  2. On \"The database that loses a field\", open its settings, then Edit properties, then Deleted properties.", `  3. Restore "${FIELD}".`, "  4. Come back here and press Enter. ",
    ].join("\n"));
    const after = await compare();
    check("the page and the database made again match the file", after !== null && after.missing.length === 0 && after.added.length === 0 && !after.changed.some(({ title }) => title.startsWith("The lost")), shown(after));
    check("the field restored by hand matches the file, with its values", after !== null && !after.changed.some(({ fields }) => fields.some(({ name }) => name === FIELD)), shown(after));
    check("the whole page is the same as the file", after?.same === true, shown(after));
    return checks;
  } finally {
    if (proof !== null) report.left = await given.call("PATCH", `/pages/${proof.id}`, { in_trash: true }).then(() => false, () => true);
    rmSync(folder, { recursive: true, force: true });
  }
}

export function brainThrough(base) {
  const folder = mkdtempSync(join(tmpdir(), "notion-save-brain-"));
  const home = join(folder, "brain");
  cpSync(join(REPO, "tests", "fixtures", "brain-acme"), home, { recursive: true });
  const env = { ...process.env };
  delete env.NOTION_TOKEN;
  const run = (args) => new Promise((resolve) => {
    const child = spawn(process.execPath, ["--no-warnings", "--experimental-strip-types", join(REPO, "src", "cli.ts"), ...args, "--brain", home, "--json"], { env: { ...env, UB_TEST_NOTION_API: base } });
    let stdout = "", stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
    child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
    child.on("close", (status) => { let json = null; try { json = JSON.parse(stdout); } catch {} resolve({ status, json, stderr }); });
  });
  return { run, remove: () => rmSync(folder, { recursive: true, force: true }) };
}

const refusedToken = (error) => [401, 403, 404].includes(error.status) || /can't be shown to be inside/.test(error.message);

export async function run({ guard, template, brain, ask, say, signal }) {
  const report = { started: new Date().toISOString(), template, checks: [], left: false };
  let stopped = null;
  try {
    say("Checking that this is the test space. Nothing is written yet…");
    const found = await readTemplateVersion(guard).catch((error) => { throw refusedToken(error) ? new Error("that token doesn't open the test space") : error; });
    report.space_template = found;
    if (found !== template) throw new Error(`the space shows version ${found ?? "none"}, not ${template}, so it may not be the test space as it was left`);
    await prove({ guard, brain, ask, say, signal, report });
  } catch (error) { stopped = signal?.aborted ? "you closed it" : error.message; }
  const failed = report.checks.filter(({ ok }) => !ok);
  const proven = stopped === null && failed.length === 0;
  const what = stopped !== null ? `STOPPED: ${stopped}.` : proven ? `PROVEN: ${report.checks.length} of ${report.checks.length} checks.` : `NOT PROVEN: ${failed.length} of ${report.checks.length} checks failed (${failed.map(({ name }) => name).join("; ")}).`;
  const after = report.left ? `LEFT TO CLEAN UP: in the test space, open Scratch and delete the page "${PROOF} …", if it is there.` : "Nothing is left to clean up.";
  return { ...report, ended: new Date().toISOString(), proven, line: `${what} ${after}` };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const option = (name) => { const at = process.argv.indexOf(name); return at === -1 ? null : process.argv[at + 1]; };
  const token = process.env.NOTION_TOKEN;
  delete process.env.NOTION_TOKEN;
  if (!token) { console.error(HOW_TO_GIVE_IT); process.exit(2); }
  const state = option("--state") ?? defaultState();
  const results = option("--results");
  const keep = (report) => { if (results !== null) writeFileSync(results, `${JSON.stringify(report, null, 1)}\n`.replaceAll(token, "[token]")); };
  const template = option("--template") ?? JSON.parse(readFileSync(join(REPO, "notion", "manifest.json"), "utf8")).template_version;
  const standIn = /^http:\/\/127\.0\.0\.1:\d+\/v1$/.test(process.env.UB_TEST_NOTION_API ?? "") ? { base: process.env.UB_TEST_NOTION_API, pause: 0 } : {};
  const { root } = loadSpace(state);
  keep({ started: new Date().toISOString(), line: "It hasn't ended." });
  const guard = createGuard({ root, token, ...standIn, log: (line) => appendFileSync(join(state, "calls.log"), `${new Date().toISOString()} ${line} (notion-save)\n`) });
  const stopping = new AbortController();
  const stop = () => stopping.abort();
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  terminal.on("SIGINT", stop).on("close", stop);
  for (const name of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(name, stop);
  process.stdout.on("error", () => {});
  const server = await serveGuard({ guard });
  const brain = brainThrough(server.base);
  const report = await run({ guard, template, brain: brain.run, signal: stopping.signal, ask: (text) => terminal.question(text, { signal: stopping.signal }), say: (line) => console.log(line) });
  keep(report);
  brain.remove();
  await server.close();
  terminal.close();
  console.log(`\n${report.line}`);
  process.exit(report.proven ? 0 : 1);
}
