import assert from "node:assert/strict";
import { mkdtemp, utimes, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import type { TestContext } from "node:test";

import { linesOf, type Edit } from "../src/lib/brief-lines.ts";
import { brain } from "./helpers.ts";

type Json = Record<string, any>;

const asNotionKeeps = (rich: readonly Json[]): Json[] => rich.map((part) => {
  const url = part.text?.link?.url;
  const href = url === undefined ? null : URL.parse(url)?.href ?? url;
  const text = part.text === undefined ? {} : { text: { content: part.text.content.replaceAll("\u200b", ""), link: href === null ? null : { url: href } } };
  return { ...part, ...text, plain_text: part.plain_text ?? text.text?.content ?? "", annotations: { bold: false, italic: false, strikethrough: false, underline: false, code: false, color: "default", ...part.annotations }, href };
}).filter((part) => part.text === undefined || part.text.content !== "");

export class Notion {
  made = 0;
  writes: Edit[] = [];
  readonly blocks = new Map<string, Json>();
  readonly inside = new Map<string, string[]>();
  readonly trash = new Map<string, Json>();

  readonly pages = new Set<string>();

  constructor(...pages: string[]) { for (const page of pages) this.open(page); }

  open(page: string): void { this.pages.add(page); this.inside.set(page, []); }

  write(page: string, markdown: string): void {
    const open: Array<{ depth: number; id: string }> = [{ depth: -1, id: page }];
    let toggled = 0;
    for (const row of markdown.split("\n")) {
      const text = row.trim();
      if (text === "" || text === "<details>") continue;
      if (text === "</details>") { toggled--; continue; }
      const depth = /^\t*/.exec(row)![0].length;
      while (open.at(-1)!.depth >= depth) open.pop();
      const summary = /^<summary>(.*)<\/summary>$/.exec(text)?.[1];
      const [line] = linesOf(summary ?? text);
      const type = summary === undefined ? line!.type : "toggle";
      const id = this.add(open.at(-1)!.id, { type, [type]: { rich_text: line!.rich, ...line!.more } });
      if (summary !== undefined) toggled++;
      if (type === "to_do" || type === "toggle") open.push({ depth, id });
    }
    if (toggled !== 0) throw new Error("a toggle isn't closed");
  }

  add(parent: string, given: Json, after: string | null = null): string {
    const id = `b0000000-0000-4000-8000-${String(++this.made).padStart(12, "0")}`;
    const { children = [], ...own } = structuredClone(given[given.type]);
    for (const child of children) for (const inner of child[child.type].children ?? []) assert.ok((inner[inner.type].children ?? []).length === 0, "Notion takes two levels inside a block at a time");
    if (own.rich_text !== undefined) own.rich_text = asNotionKeeps(own.rich_text);
    this.blocks.set(id, { object: "block", id, type: given.type, parent: this.pages.has(parent) ? { type: "page_id", page_id: parent } : { type: "block_id", block_id: parent }, in_trash: false, [given.type]: own });
    const list = this.inside.get(parent) ?? [];
    list.splice(after === null ? list.length : list.indexOf(after) + 1, 0, id);
    this.inside.set(parent, list);
    this.inside.set(id, []);
    for (const child of children) this.add(id, child);
    return id;
  }

  toggle(page: string, name: string, lines: readonly string[] = []): string {
    const id = this.add(page, { type: "heading_2", heading_2: { rich_text: [{ type: "text", text: { content: name } }], is_toggleable: true } });
    for (const line of lines) this.type(id, line);
    return id;
  }

  type(parent: string, text: string, after: string | null = null): string {
    return this.add(parent, { type: "paragraph", paragraph: { rich_text: [{ type: "text", text: { content: text } }] } }, after);
  }

  retype(id: string, text: string): void {
    const block = this.blocks.get(id)!;
    block[block.type].rich_text = [{ type: "text", text: { content: text }, plain_text: text }];
  }

  remove(id: string): void {
    for (const child of this.inside.get(id)!.slice()) this.remove(child);
    for (const list of this.inside.values()) if (list.includes(id)) list.splice(list.indexOf(id), 1);
    this.trash.set(id, { ...this.blocks.get(id)!, in_trash: true });
    this.blocks.delete(id);
  }

  move(id: string, parent: string, after: string | null = null): void {
    const list = this.inside.get(parent)!.filter((each) => each !== id);
    this.place(id, parent, after === null ? list.length : list.indexOf(after) + 1);
  }

  place(id: string, parent: string, at: number): void {
    for (const list of this.inside.values()) if (list.includes(id)) list.splice(list.indexOf(id), 1);
    this.inside.get(parent)!.splice(at, 0, id);
    this.blocks.get(id)!.parent = this.pages.has(parent) ? { type: "page_id", page_id: parent } : { type: "block_id", block_id: parent };
  }

  parentOf(id: string): string { return [...this.inside].find(([, list]) => list.includes(id))![0]; }

  under(id: string): string[] { return this.inside.get(id)!.flatMap((child) => [child, ...this.under(child)]); }

  children(id: string): Json[] {
    return (this.inside.get(id) ?? []).map((child) => ({ ...this.blocks.get(child)!, has_children: (this.inside.get(child) ?? []).length > 0 }));
  }

  apply(edits: readonly Edit[]): void {
    for (const edit of edits) {
      this.writes.push(edit);
      if (edit.do === "delete") { assert.ok(this.blocks.has(edit.block)); this.remove(edit.block); }
      else if (edit.do === "update") {
        const block = this.blocks.get(edit.block)!;
        assert.equal(block.type, edit.type, "Notion doesn't change a block's type");
        block[edit.type].rich_text = asNotionKeeps(edit.rich_text);
      } else {
        assert.ok(edit.children.length > 0 && edit.children.length <= 100, "Notion takes at most 100 children");
        let after = edit.after;
        for (const child of edit.children) after = this.add(edit.block, child as Json, after);
        if (edit.first === true) for (const [at, id] of this.inside.get(edit.block)!.slice(-edit.children.length).entries()) this.place(id, edit.block, at);
      }
    }
  }

  text(id: string): string[] {
    return this.children(id).flatMap((block) => [(block[block.type].rich_text ?? []).map((part: Json) => part.plain_text).join(""), ...this.text(block.id)]);
  }

  ids(id: string): Map<string, string> {
    return new Map(this.children(id).map((block) => [this.lineOf(block.id), block.id]));
  }

  lineOf(id: string): string {
    const block = this.blocks.get(id)!;
    return (block[block.type].rich_text ?? []).map((part: Json) => part.plain_text).join("");
  }
}

export type Random = (below: number) => number;

export function seeded(seed: number): Random {
  let state = seed;
  return (below) => { state = (state * 1103515245 + 12345) % 2147483648; return Math.floor(state / 65536) % below; };
}

export type Act = "type after" | "type inside" | "type 4 deep" | "type an empty line" | "type its words" | "type your words again"
  | "retype" | "fill in" | "copy" | "add an image" | "tick" | "delete" | "drag" | "put inside" | "put in columns";
export type Acts = Partial<Record<Act, number>>;
export interface PersonEdit { act: Act; block: string | null; text: string; made: string[]; gone: Map<string, string>; said: string }

interface Habits { acts: Acts; keeps: RegExp; prompt?: string; neverTypes?: readonly string[]; may?: (act: Act, block: string) => boolean }

export class Person {
  readonly typed: string[] = [];
  #made = 0;
  readonly #notion: Notion;
  readonly #random: Random;
  readonly #habits: Habits;

  constructor(notion: Notion, random: Random, habits: Habits) { this.#notion = notion; this.#random = random; this.#habits = habits; }

  edit(root: string, reach: readonly string[] = this.#notion.under(root), acts = this.#habits.acts): PersonEdit | null {
    const act = this.#pick(Object.entries(acts).flatMap(([name, weight]) => Array<Act>(weight).fill(name as Act)));
    if (reach.length === 0) return this.#told("type after", null, "", { made: [this.#type(root, this.#words())] });
    const block = this.#blockFor(act, reach);
    if (block === undefined || !(this.#habits.may?.(act, block) ?? true) || act !== "delete" && !this.#hasWords(block)) return null;
    const text = this.#notion.lineOf(block);
    const done = this.#do(act, block, text, root, reach);
    return done === null ? null : this.#told(act, block, text, done);
  }

  #do(act: Act, block: string, text: string, root: string, reach: readonly string[]): { made?: string[]; gone?: Map<string, string> } | null {
    const notion = this.#notion;
    const top = notion.inside.get(root)!;
    const near = top.includes(block) ? block : null;
    const { type, [type]: own } = notion.blocks.get(block)!;
    switch (act) {
      case "type after": return { made: [this.#type(root, this.#words(), near)] };
      case "type inside": return { made: [this.#type(block, this.#words())] };
      case "type an empty line": return { made: [this.#type(root, "", near)] };
      case "type its words": return { made: [this.#type(root, this.#habits.neverTypes?.includes(text) ? this.#words() : text, near)] };
      case "type your words again": return { made: [this.#type(root, this.typed.length > 0 ? this.#pick(this.typed) : this.#words(), near)] };
      case "type 4 deep": {
        const words = this.#words();
        const made: string[] = [];
        for (let depth = 1; depth <= 4; depth++) made.push(this.#type(made.at(-1) ?? block, `${words} depth ${depth}`));
        return { made };
      }
      case "retype": return this.#retype(block, `${this.#habits.keeps.exec(text)?.[0] ?? ""}${this.#words()}`);
      case "fill in": return this.#retype(block, `${text} ${this.#words()}`);
      case "copy": return this.#habits.neverTypes?.includes(text) ? null : { made: [notion.add(root, { type, [type]: own }, near)] };
      case "add an image": return { made: [notion.add(root, { type: "image", image: { type: "external", external: { url: `https://example.com/${++this.#made}.png` } } }, near)] };
      case "tick": own.checked = true; return {};
      case "delete": {
        const gone = new Map([block, ...notion.under(block)].map((id) => [id, notion.lineOf(id)]));
        notion.remove(block);
        return { gone };
      }
      case "drag": {
        if (near === null) return null;
        notion.place(block, root, this.#random(top.length));
        return {};
      }
      case "put inside": {
        const moving = [block, ...notion.under(block)];
        const holders = reach.filter((id) => !moving.includes(id) && this.#hasWords(id) && !notion.blocks.get(id)!.type.startsWith("heading"));
        if (holders.length === 0) return null;
        const into = this.#pick(holders);
        notion.place(block, into, this.#random(notion.inside.get(into)!.filter((id) => id !== block).length + 1));
        return {};
      }
      case "put in columns": {
        const columns = notion.add(root, { type: "column_list", column_list: {} });
        const column = notion.add(columns, { type: "column", column: {} });
        notion.move(block, column);
        return { made: [columns, column] };
      }
    }
  }

  #blockFor(act: Act, reach: readonly string[]): string | undefined {
    if (act === "fill in") return this.#pick(reach.filter((id) => this.#notion.lineOf(id) === this.#habits.prompt));
    const boxes = reach.filter((id) => this.#notion.blocks.get(id)!.type === "to_do");
    if (act === "tick") return this.#pick(boxes);
    return act.startsWith("put") && boxes.length > 0 && this.#random(2) === 0 ? this.#pick(boxes) : this.#pick(reach);
  }

  #told(act: Act, block: string | null, text: string, { made = [], gone = new Map<string, string>() }: { made?: string[]; gone?: Map<string, string> }): PersonEdit {
    const shown = (id: string): string => `${id.slice(-3)} "${this.#notion.lineOf(id)}"`;
    const now = block === null || gone.has(block) ? "" : `, now ${shown(block)} in ${this.#notion.parentOf(block).slice(-3)}`;
    return { act, block, text, made, gone, said: `you ${act}: ${block?.slice(-3) ?? "nothing there"} "${text}"${now}${made.length === 0 ? "" : `, made ${made.map(shown).join(", ")}`}` };
  }

  #type(parent: string, line: string, after: string | null = null): string {
    if (line !== "") this.typed.push(line);
    const type = this.#pick(["paragraph", "bulleted_list_item"]);
    return this.#notion.add(parent, { type, [type]: { rich_text: [{ type: "text", text: { content: line } }] } }, after);
  }

  #retype(block: string, line: string): object {
    this.typed.push(line);
    this.#notion.retype(block, line);
    return {};
  }

  #hasWords(block: string): boolean { const raw = this.#notion.blocks.get(block)!; return raw[raw.type].rich_text !== undefined; }
  #words(): string { return `yours ${++this.#made}`; }
  #pick<T>(list: readonly T[]): T { return list[this.#random(list.length)]!; }
}

export interface Asking { method: string; block: string; edit: Edit | null; children: boolean }

export class CheckedLine {
  #read = new Set<string>();
  #line: string | null = null;
  asked({ block, edit, children }: Asking, page: boolean): string | null {
    const before = this.#line;
    if (edit !== null || page) { this.#line = null; this.#read = page && children ? new Set() : this.#read; return before; }
    if (this.#line === null && (!children || this.#read.has(block))) this.#line = block;
    if (children) this.#read.add(block);
    return before;
  }
}

export type Fault = "busy" | "asks to wait" | "arrives, unanswered" | "never arrives" | { status: number; code: string } | undefined;

export class NotionOnTheWeb {
  readonly notion: Notion;
  readonly wrong: string[] = [];
  base = "";
  writesLeft = Infinity;
  readsAfterACut = true;
  readonly rows = new Map<string, Json>();
  before: (asking: Asking) => Fault = () => undefined;
  written: (edit: Edit) => void = () => {};

  constructor(notion: Notion) { this.notion = notion; }

  static async open(context: TestContext, notion: Notion, perReply = 5): Promise<NotionOnTheWeb> {
    const web = new NotionOnTheWeb(notion);
    const server = createServer((request, response) => {
      const parts: Buffer[] = [];
      request.on("data", (part: Buffer) => parts.push(part));
      request.on("end", () => {
        const answer = web.answer(request.method!, new URL(request.url!, "http://stand.in"), parts.length === 0 ? null : JSON.parse(Buffer.concat(parts).toString("utf8")), perReply);
        if (answer === null) { request.socket.destroy(); return; }
        response.writeHead(answer.status, { "content-type": "application/json", ...answer.headers });
        response.end(JSON.stringify(answer.body));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    context.after(() => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }));
    web.base = `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`;
    return web;
  }

  answer(method: string, url: URL, body: Json | null, perReply = 5): { status: number; body: Json; headers?: Record<string, string> } | null {
    const error = (status: number, code: string, headers = {}) => ({ status, headers, body: { object: "error", status, code, message: code } });
    const row = /^\/v1\/pages\/([^/]+)$/.exec(url.pathname)?.[1];
    if (row !== undefined && method === "PATCH" && Object.keys(body ?? {}).join() === "properties") {
      if (this.writesLeft === 0) return error(429, "rate_limited", { "retry-after": "3600" });
      this.rows.set(row, { ...this.rows.get(row), ...body!.properties });
      return { status: 200, body: { object: "page", id: row } };
    }
    const [, block, inside] = /^\/v1\/blocks\/([^/]+)(\/children)?$/.exec(url.pathname) ?? [];
    if (block === undefined) return error(400, "invalid_request_url");
    const edit = method === "PATCH" ? this.#editOf(block, inside !== undefined, body!) : null;
    if (this.writesLeft === 0 && (edit !== null || !this.readsAfterACut)) return error(429, "rate_limited", { "retry-after": "3600" });
    const fault = this.before({ method, block, edit, children: inside !== undefined });
    if (fault === "busy") return error(429, "rate_limited", { "retry-after": "3600" });
    if (fault === "asks to wait") return error(429, "rate_limited", { "retry-after": "1" });
    if (fault === "never arrives") return null;
    if (typeof fault === "object") return error(fault.status, fault.code);
    const trashed = this.notion.trash.get(block);
    if (trashed !== undefined && edit !== null) return error(400, "validation_error");
    if (trashed !== undefined && inside === undefined) return { status: 200, body: trashed };
    if (!this.notion.inside.has(block) || !this.notion.pages.has(block) && !this.notion.blocks.has(block)) return error(404, "object_not_found");
    if (method === "GET" && inside === undefined) return { status: 200, body: { ...this.notion.blocks.get(block), has_children: this.notion.inside.get(block)!.length > 0 } };
    if (method === "GET") {
      const all = this.notion.children(block);
      const cursor = url.searchParams.get("start_cursor");
      const from = cursor === null ? 0 : all.findIndex((child) => child.id === cursor);
      if (from < 0) return error(400, "validation_error");
      const more = all.length > from + perReply;
      return { status: 200, body: { object: "list", results: all.slice(from, from + perReply), has_more: more, next_cursor: more ? all[from + perReply]!.id : null } };
    }
    if (edit === null) return error(400, "validation_error");
    if (edit.do === "append" && edit.after !== null && this.notion.trash.has(edit.after)) edit.after = null;
    if (edit.do === "append" && edit.after !== null && !this.notion.inside.get(block)!.includes(edit.after)) return error(400, "validation_error");
    const already = new Set(this.notion.blocks.keys());
    try { this.notion.apply([edit]); } catch (cause) { this.wrong.push(String(cause)); return error(400, "validation_error"); }
    this.writesLeft -= 1;
    this.written(edit);
    return fault === "arrives, unanswered" ? null : { status: 200, body: inside === undefined ? { ...this.notion.blocks.get(block) } : { object: "list", ...this.#answerToAppend(block, already) } };
  }

  #answerToAppend(block: string, already: ReadonlySet<string>): Json {
    const all = this.notion.children(block);
    const from = all.slice(all.findIndex((child) => !already.has(child.id)));
    return { results: from.slice(0, 100), has_more: from.length > 100, next_cursor: from[100]?.id ?? null };
  }

  #editOf(block: string, inside: boolean, body: Json): Edit | null {
    const names = Object.keys(body);
    const only = (...allowed: string[]): boolean => names.every((name) => allowed.includes(name));
    if (inside && only("children", "position")) {
      if (JSON.stringify(body.position) === '{"type":"start"}') return { do: "append", block, after: null, first: true, children: body.children };
      const { type, after_block, ...more } = body.position ?? { type: "after_block", after_block: { id: null } };
      if (type === "after_block" && Object.keys(more).length === 0) return { do: "append", block, after: after_block.id, children: body.children };
    } else if (!inside && only("in_trash") && body.in_trash === true) return { do: "delete", block };
    else if (!inside && names.length === 1 && Object.keys(body[names[0]!]).join() === "rich_text") return { do: "update", block, type: names[0]!, rich_text: body[names[0]!].rich_text } as Edit;
    this.wrong.push(`${block} ${JSON.stringify(body)}`);
    return null;
  }
}

export async function writtenByLine(root: string, id: string, notion: Notion, now: string): Promise<Edit[]> {
  const made: Edit[] = [];
  let folder = await mkdtemp(join(dirname(root), "replies-"));
  for (let round = 0, files = 0; round < 40; round++) {
    const run = await brain(["sync", "brief", id, "--page", folder, "--brain", root, "--now", now, "--json"], dirname(root));
    assert.equal(run.code, 0, run.stdout);
    const { data } = run.json;
    if (data.state === "written") return made;
    if (data.state === "write") { notion.apply(data.edits); made.push(...data.edits); folder = await mkdtemp(join(dirname(root), "replies-")); now = new Date(Date.parse(now) + 1000).toISOString().replace(".000Z", "Z"); continue; }
    for (const { block } of data.read) {
      const file = join(folder, `blocks.${block}.${++files}.json`);
      await writeFile(file, JSON.stringify({ object: "list", results: notion.children(block), has_more: false, next_cursor: null }));
      await utimes(file, new Date(now), new Date(now));
    }
  }
  return assert.fail("the row never settles");
}
