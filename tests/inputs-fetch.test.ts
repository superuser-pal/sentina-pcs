import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { FETCH_LIMITS, fetchAttached, filesIn, isNotionStore, type FetchRequest } from "../src/lib/notion-file.ts";
import { NOTION_PACE } from "../src/lib/notion-read.ts";
import { notionRequest } from "../src/lib/notion-token.ts";
import { makeRunFolder, removeRunFolder } from "../src/lib/run-folder.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

type Json = Record<string, any>;
type Answer = (request: IncomingMessage, response: ServerResponse) => void;

const PAGE = "11111111-2222-4333-8444-555555555555";
const BLOCK = "66666666-7777-4888-9999-000000000000";
const OTHER = "99999999-7777-4888-9999-000000000000";
const BYTES = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0xff, 0x0d, 0x0a]);
const KEY = `file:sha256:${createHash("sha256").update(BYTES).digest("hex")}`;
const SIGNED = "?X-Amz-Expires=3600&X-Amz-Signature=synthetic-signature&x-id=GetObject";
const TOKEN = "synthetic-token";
const STORE = "https://prod-files-secure.s3.us-west-2.amazonaws.com/space/file";
const PACE = { ...NOTION_PACE, interval: 0, backoff: [1], patience: 0 };

const bytes: Answer = (_, response) => { response.end(BYTES); };
const json = (body: unknown): Answer => (_, response) => { response.setHeader("content-type", "application/json"); response.end(JSON.stringify(body)); };
const fileBlock = (id: string, url: string, name?: string) => ({ object: "block", id, parent: { type: "page_id", page_id: PAGE }, type: "file", file: { type: "file", file: { url, expiry_time: "2026-12-28T07:30:00Z" }, ...(name === undefined ? {} : { name }) } });

async function serve(context: TestContext, routes: (origin: string) => Record<string, Answer>) {
  const asked: Array<{ path: string; authorization: string | undefined }> = [];
  let answers: Record<string, Answer> = {};
  const server = createServer((request, response) => {
    const path = request.url!.split("?")[0]!;
    asked.push({ path, authorization: request.headers.authorization });
    const answer = answers[path];
    if (answer === undefined) { response.statusCode = 404; response.end("{}"); } else answer(request, response);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => { server.closeAllConnections(); server.close(); });
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  answers = routes(origin);
  return { origin, asked };
}

async function world(context: TestContext) {
  const dir = await fixtureCopy(context);
  const id = `run-${createHash("sha256").update(dir).digest("hex").slice(0, 8)}`;
  const { files } = await makeRunFolder(id);
  context.after(() => removeRunFolder(id));
  await mkdir(join(files, "notion", "replies"), { recursive: true });
  const env: NodeJS.ProcessEnv = { UB_RUN_JOB: "catch-up", UB_RUN_FOLDER: files };
  const fetchWith = (origin: string | null, request: Partial<FetchRequest> = {}) => fetchAttached({
    root: dir, env, id: BLOCK, output: join(files, "quote.docx"), notion: origin === null ? null : { send: (method, path, body) => notionRequest(`${origin}/v1`, TOKEN, method, path, body), timing: PACE, origin }, ...request,
  });
  return { dir, files, env, fetchWith };
}

async function cli(dir: string, env: NodeJS.ProcessEnv, ...args: string[]): Promise<{ reply: Json; printed: string }> {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const write = (value: unknown) => out.push(String(value));
  await runCli([...args, "--brain", dir, "--json"], { io: { stdout: { write }, stderr: { write } }, env, homeDirectory: join(dir, "..", "home"), hostname: "this-host", notionPace: PACE });
  return { reply: JSON.parse(out.join("")), printed: out.join("") };
}

test("with the token the program asks Notion for the address and saves the file, and shows no address (CC-743)", async (context) => {
  const { dir, files, env, fetchWith } = await world(context);
  const { origin, asked } = await serve(context, (base) => ({ [`/v1/blocks/${BLOCK.replaceAll("-", "")}`]: json(fileBlock(BLOCK, `${base}/store/quote.docx${SIGNED}`, "quote.docx")), "/store/quote.docx": bytes }));
  const { reply, printed } = await cli(dir, { ...env, UB_TEST_NOTION_API: `${origin}/v1` }, "inputs", "fetch", BLOCK, "--output", join(files, "quote.docx"));
  assert.deepEqual(reply.data, { output: join(files, "quote.docx"), name: "quote.docx", bytes: BYTES.length, key: KEY });
  assert.deepEqual(await readFile(join(files, "quote.docx")), BYTES);
  if (process.platform !== "win32") assert.equal((await stat(join(files, "quote.docx"))).mode & 0o777, 0o600);
  assert.equal((await cli(dir, env, "inputs", "key", join(files, "quote.docx"))).reply.data.key, KEY);
  assert.doesNotMatch(printed, /Amz|127\.0\.0\.1/);

  asked.length = 0;
  assert.equal((await fetchWith(origin, { output: join(files, "again.docx") })).output, join(files, "again.docx"));
  assert.deepEqual(asked.map(({ authorization }) => authorization), [`Bearer ${TOKEN}`, undefined], "the token goes to Notion's API only");
  for (const name of await readdir(files, { recursive: true })) if ((await stat(join(files, name))).isFile()) assert.doesNotMatch(await readFile(join(files, name), "utf8"), /Amz|synthetic/, name);
});

test("a page's files are found in its properties and anywhere in its body, and chosen by an id the program gives (CC-743)", async (context) => {
  const { files, fetchWith } = await world(context);
  const page = PAGE.replaceAll("-", "");
  const nested = "77777777777748889999000000000000";
  const { origin, asked } = await serve(context, (base) => {
    const held = (name: string) => ({ name, type: "file", file: { url: `${base}/store/${encodeURIComponent(name)}${SIGNED}` } });
    return {
      [`/v1/blocks/${page}`]: json({ object: "block", id: PAGE, type: "child_page", has_children: true }),
      [`/v1/pages/${page}`]: json({ object: "page", id: PAGE, icon: held("icon.png"), properties: { Files: { id: "abc", type: "files", files: [held("it's $(x) é.docx")] } } }),
      [`/v1/blocks/${page}/children`]: (request, response) => json(request.url!.includes("start_cursor")
        ? { results: [{ id: nested, type: "toggle", has_children: true, toggle: {} }, { id: OTHER, type: "child_page", has_children: true }], has_more: false }
        : { results: [{ id: BLOCK, type: "paragraph", paragraph: { rich_text: [{ plain_text: `typed ${STORE}/typed.docx${SIGNED}` }] } }], has_more: true, next_cursor: "next" })(request, response),
      [`/v1/blocks/${nested}/children`]: json({ results: [fileBlock(OTHER, `${base}/store/deck.pptx${SIGNED}`)], has_more: false }),
      "/store/it's%20%24(x)%20%C3%A9.docx": bytes, "/store/deck.pptx": bytes,
    };
  });
  const get = (file?: string) => fetchWith(origin, { id: PAGE, ...(file === undefined ? {} : { file }), output: join(files, `${Math.random()}`) }) as Promise<Json>;
  const several = await get();
  assert.deepEqual([several.why, several.files.map(({ name }: Json) => name)], ["several", ["it's $(x) é.docx", "deck.pptx"]], "the file in a toggle is found; the typed address and the page inside aren't files of this page");
  assert.doesNotMatch(JSON.stringify(several), /Amz|https?:/);
  for (const { file, name } of several.files) {
    const got = await get(file);
    assert.deepEqual([got.name, got.key], [name, KEY]);
  }
  assert.deepEqual(await get("000000000000"), { output: null, why: "no-address" });
  assert.ok(!asked.some(({ path }) => path === `/v1/blocks/${OTHER.replaceAll("-", "")}/children`));
});

test("a file named by its own link is given the last part of its path as its name, never the address (CC-746)", async (context) => {
  const { files, fetchWith } = await world(context);
  const page = PAGE.replaceAll("-", "");
  const link = `https://files.example.invalid/shared/plan%20B.docx${SIGNED}`;
  const wrapped = `https://files.example.invalid/${encodeURIComponent(`https://other.example.invalid/x${SIGNED}`)}`;
  const linked = (name: string, url: string) => ({ name, type: "external", external: { url } });
  const { origin } = await serve(context, (base) => ({
    [`/v1/blocks/${page}`]: json({ object: "block", id: PAGE, type: "child_page" }), [`/v1/blocks/${page}/children`]: json({ results: [], has_more: false }),
    [`/v1/pages/${page}`]: json({ object: "page", id: PAGE, properties: { Files: { type: "files", files: [linked(link, link), linked(link.replace("shared", "bare").slice("https://".length), link.replace("shared", "bare")), linked(`see ${link}`, link.replace("shared", "typed")), linked(wrapped, wrapped), linked("Plan: B.docx", `${link}&n=1`.replace("shared", "named"))] } } }),
    [`/v1/blocks/${BLOCK.replaceAll("-", "")}`]: json(fileBlock(BLOCK, `${base}/store/quote.docx${SIGNED}`, `${base}/store/quote.docx${SIGNED}`)), "/store/quote.docx": bytes,
  }));
  const several = await fetchWith(origin, { id: PAGE }) as Json;
  assert.deepEqual([several.why, several.files.map(({ name }: Json) => name)], ["several", ["plan B.docx", "plan B.docx", "plan B.docx", "", "Plan: B.docx"]]);
  assert.doesNotMatch(JSON.stringify(several), /Amz|:\/\/|example\.invalid/);
  assert.equal((await fetchWith(origin, { output: join(files, "own.docx") }) as Json).name, "quote.docx");
});

test("a page with too many lists of blocks to read says so (CC-743)", async (context) => {
  const { fetchWith } = await world(context);
  const page = PAGE.replaceAll("-", "");
  const { origin, asked } = await serve(context, () => ({
    [`/v1/blocks/${page}`]: json({ object: "block", id: PAGE, type: "child_page" }), [`/v1/pages/${page}`]: json({ object: "page", id: PAGE, properties: {} }),
    [`/v1/blocks/${page}/children`]: json({ results: [], has_more: true, next_cursor: "again" }),
  }));
  assert.deepEqual(await fetchWith(origin, { id: PAGE }), { output: null, why: "too-many-blocks" });
  assert.ok(asked.length < 40);
});

test("a saved page-Markdown reply gives the files attached to that page, never an address typed in its text (CC-743)", async (context) => {
  const { files, fetchWith } = await world(context);
  const from = join(files, "notion", "replies", "0001.API-retrieve-page-markdown.json");
  const markdown = [
    `See ${STORE}/typed.docx${SIGNED} and [this](${STORE}/linked.docx${SIGNED})`, `\\<file src="${STORE}/escaped.docx${SIGNED}">x\\</file>`, `\`<file src="${STORE}/inline.docx${SIGNED}">x</file>\``,
    "```", `<file src="${STORE}/fenced.docx${SIGNED}">x</file>`, "```", "<details>", `\t<file src="${STORE.replace("space", "other")}/quote.docx${SIGNED.replaceAll("&", "&amp;")}">my quote</file>`, "</details>", `![scan (1)](https://example.invalid/scan_(1).png?a=1)`,
  ].join("\n");
  await writeFile(from, JSON.stringify({ object: "page_markdown", id: PAGE, markdown, truncated: false, unknown_block_ids: [] }));
  const listed = await fetchWith(null, { id: PAGE, from }) as Json;
  assert.deepEqual([listed.why, listed.files.map(({ name }: Json) => name)], ["several", ["quote.docx", "scan_(1).png"]]);
  assert.deepEqual(await fetchWith(null, { id: PAGE, from, file: listed.files[1].file }), { output: null, why: "other-host", host: "example.invalid" });
  assert.deepEqual(await fetchWith(null, { id: OTHER, from }), { output: null, why: "no-address" }, "another page's reply");
  const hosted = filesIn({ title: "A row", url: `https://www.notion.so/${PAGE.replaceAll("-", "")}`, text: `<content>\n${markdown}\n</content>` });
  assert.deepEqual(hosted.map(({ owners, name }) => [owners, name]), [[[PAGE.replaceAll("-", "")], "quote.docx"], [[PAGE.replaceAll("-", "")], "scan_(1).png"]]);
});

test("without a token the address comes from the reply the run saved, for the file asked for only (CC-743)", async (context) => {
  const { dir, files, env, fetchWith } = await world(context);
  const saved = async (name: string, reply: unknown) => { const path = join(files, "notion", "replies", name); await writeFile(path, JSON.stringify(reply)); return path; };
  const blocks = await saved("0001.json", { results: [fileBlock(BLOCK, `https://example.invalid/quote.docx${SIGNED}`, "quote.docx"), fileBlock(OTHER, `${STORE}/other.docx${SIGNED}`, "other.docx")] });
  assert.deepEqual(await fetchWith(null, { from: blocks }), { output: null, why: "other-host", host: "example.invalid" });
  assert.deepEqual(await fetchWith(null, { from: blocks, id: "a".repeat(32) }), { output: null, why: "no-address" }, "another page's file of the same name isn't taken");
  assert.deepEqual(await fetchWith(null), { output: null, why: "no-address" });

  const { reply, printed } = await cli(dir, env, "inputs", "fetch", BLOCK, "--from", blocks, "--output", join(files, "a.docx"));
  assert.deepEqual(reply.data, { output: null, why: "other-host", host: "example.invalid" });
  assert.doesNotMatch(printed, /Amz|https?:/);
  assert.equal((await cli(dir, env, "inputs", "fetch", BLOCK, "--from", join(dir, "brain.json"), "--output", join(files, "a.docx"))).reply.error.code, "OUTSIDE_ROOT");
  assert.equal((await cli(dir, env, "inputs", "fetch", BLOCK, "--from", join(files, "gone.json"), "--output", join(files, "a.docx"))).reply.error.code, "INPUT_UNREADABLE");
  assert.equal((await cli(dir, env, "inputs", "fetch", "https://example.invalid/x", "--output", join(files, "a.docx"))).reply.error.code, "USAGE");
  assert.equal((await cli(dir, env, "inputs", "fetch", BLOCK, "--output", join(dir, "a.docx"))).reply.error.code, "USAGE");
  assert.equal((await cli(dir, env, "inputs", "fetch", BLOCK, "--output", join(dir, "..", "a.docx"))).reply.error.code, "OUTSIDE_ROOT");
});

test("a token Notion refuses falls back on the saved reply (CC-743)", async (context) => {
  const { dir, files, env } = await world(context);
  const { origin } = await serve(context, () => ({ [`/v1/blocks/${BLOCK.replaceAll("-", "")}`]: (_, response) => { response.statusCode = 401; response.end("{}"); } }));
  const from = join(files, "notion", "replies", "0001.json");
  await writeFile(from, JSON.stringify(fileBlock(BLOCK, `${origin}/store/quote.docx${SIGNED}`)));
  const { reply } = await cli(dir, { ...env, UB_TEST_NOTION_API: `${origin}/v1` }, "inputs", "fetch", BLOCK, "--from", from, "--output", join(files, "quote.docx"));
  assert.deepEqual(reply.data, { output: null, why: "refused" }, "the reply's address was tried, and this server has no such file");
});

test("only the hosts where Notion keeps files are opened, over https (CC-743)", () => {
  const opens = (address: string) => isNotionStore(new URL(address));
  for (const address of [`${STORE}/a.docx${SIGNED}`, "https://s3.us-west-2.amazonaws.com/secure.notion-static.com/a/b.docx"]) assert.ok(opens(address), address);
  for (const address of [
    "http://prod-files-secure.s3.us-west-2.amazonaws.com/a", "https://prod-files-secure.s3.us-west-2.amazonaws.com:8443/a", "https://me@prod-files-secure.s3.us-west-2.amazonaws.com/a",
    "https://prod-files-secure.s3.us-west-2.amazonaws.com.example.invalid/a", "https://other.s3.us-west-2.amazonaws.com/a", "https://my-prod-files-secure.s3.us-west-2.amazonaws.com/a", "https://prod-files-secure.s3.eu-west-1.amazonaws.com/a", "https://prod-files-secure.s3.amazonaws.com/a",
    "https://s3.eu-west-1.amazonaws.com/secure.notion-static.com/a", "https://s3.us-west-2.amazonaws.com/secure.notion-static.com.other/a", "https://s3.us-west-2.amazonaws.com/prod-files-secure/a", "https://s3.us-west-2.amazonaws.com/other/secure.notion-static.com/a",
    "https://s3.us-west-2.amazonaws.com/secure.notion-static.com/../other/a", "https://www.notion.so/a", "http://127.0.0.1:80/a", "https://169.254.169.254/a", "file:///etc/hosts",
  ]) assert.ok(!opens(address), address);
});

test("redirects are checked, and a file cut short by a limit or a failure is deleted (CC-743)", async (context) => {
  const { files, fetchWith } = await world(context);
  const other = await serve(context, () => ({ "/a": bytes }));
  const moved = (to: string): Answer => (_, response) => { response.statusCode = 302; response.setHeader("location", to); response.end(); };
  let store: Answer = bytes;
  const { origin } = await serve(context, (base) => ({
    [`/v1/blocks/${BLOCK.replaceAll("-", "")}`]: json(fileBlock(BLOCK, `${base}/store${SIGNED}`)), "/store": (request, response) => store(request, response),
    "/kept": bytes, "/round": moved("/round"),
  }));
  const with_ = (answer: Answer, limits = FETCH_LIMITS) => { store = answer; return fetchWith(origin, { limits }); };
  assert.deepEqual(await with_(moved(`${other.origin}/a`)), { output: null, why: "other-host", host: "127.0.0.1" });
  assert.equal(other.asked.length, 0);
  assert.deepEqual(await with_(moved("/round")), { output: null, why: "refused" });
  assert.deepEqual(await with_((_, response) => { response.statusCode = 403; response.end("expired"); }), { output: null, why: "refused" });
  assert.deepEqual(await with_(bytes, { ...FETCH_LIMITS, bytes: 4 }), { output: null, why: "too-large" });
  assert.deepEqual(await with_((_, response) => { response.write(BYTES); response.end(BYTES); }, { ...FETCH_LIMITS, bytes: 10 }), { output: null, why: "too-large" }, "no length was announced");
  assert.deepEqual(await with_((_, response) => { response.write(BYTES); }, { ...FETCH_LIMITS, silentMs: 200 }), { output: null, why: "no-answer" });
  assert.deepEqual(await with_((_, response) => { const drip = setInterval(() => response.write("x"), 20); response.on("close", () => clearInterval(drip)); }, { ...FETCH_LIMITS, silentMs: 5_000, totalMs: 400 }), { output: null, why: "no-answer" });
  assert.deepEqual(await with_((_, response) => { response.writeHead(200, { "content-length": "100" }); response.write(BYTES); setTimeout(() => response.destroy(), 50); }), { output: null, why: "no-answer" });
  assert.deepEqual((await readdir(files)).filter((name) => name.startsWith("quote")), []);
  assert.notEqual((await with_(moved("/kept"))).output, null);
});
