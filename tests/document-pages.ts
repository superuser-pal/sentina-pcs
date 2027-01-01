import { execFile } from "node:child_process";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

import { openBrain } from "../src/lib/brain.ts";
import { serializeNewFile } from "../src/lib/frontmatter.ts";
import { textOfReply } from "../src/lib/page-text.ts";
import { publishedContentHash } from "../src/lib/sync.ts";
import { gitBodyOf, textHash } from "../src/lib/wording.ts";
import { Workspace } from "../src/lib/workspace.ts";

type Json = Record<string, any>;

export type DocumentStep = "line" | "reword" | "drop_line" | "picture" | "brain_text";
export type Reading = { database: string; page_id: string; last_edited: string; properties: Json; wording?: Json };

interface Shared {
  dir: string;
  now: () => string;
  passes: (minutes: number) => void;
  ok: (args: readonly string[]) => Promise<Json>;
  inAJob: (args: readonly string[]) => Promise<Json>;
  cut: (args: readonly string[], writes: number) => { cut: boolean; stdout: string };
  run: (args: readonly string[]) => Promise<{ json: Json; stdout: string }>;
  file: (value: unknown) => Promise<string>;
  said: string[];
  note: (what: string) => void;
  broken: (message: string) => Error;
  page: (id: string) => { edited: string };
  replaces?: ((reply: Json) => Json) | undefined;
}

interface Typed { text: string; over: boolean; asked: boolean; answered: boolean; taken: boolean }
interface Document { id: string; page: string; path: string; title: string; mine: boolean; shown: string; typed: Typed[]; told: string[]; body: string; sent: Set<string>; blurred: boolean; picture: boolean }

const exec = promisify(execFile);
const BODY = "The kiln is shared.\n\n- Book it\n- Fire it\n\nThe end.\n";
const PROJECT_ID = "prj-9x4t1b7e";
const PICTURE = "![](https://example.com/photo.png)";

export const DOCUMENTS = [
  { id: "ref-11111111", page: "f0000000-0000-4000-8000-000000000001", path: "knowledge/references/kiln-notes.md", title: "Kiln notes", mine: false },
  { id: "ref-22222222", page: "f0000000-0000-4000-8000-000000000002", path: "knowledge/references/auth-plan.md", title: "Auth plan", mine: true },
] as const;

export async function writeDocuments(dir: string): Promise<void> {
  for (const { id, page, path, title, mine } of DOCUMENTS) await writeFile(join(dir, path), serializeNewFile({
    id, type: "reference", title, summary: `${title}, made up.`, lifecycle: "reviewed", origin: mine ? "promoted" : "learned", sources: ["mtg-5r2k8v3a"],
    ...(mine ? { promoted_from: "dec-7k2m9q4x" } : {}), notion: page, created: "2026-12-01", updated: "2026-12-01",
  } as never, BODY));
}

const asNotionGives = (text: string): string => text.trim().replace(/\n{2,}/g, "\n");
const rowsOf = (text: string): string[] => text.split("\n");
const bodyOf = (note: Parameters<typeof gitBodyOf>[0]): string => gitBodyOf(note).replace(/^\n+/, "");
const words = (row: string): string => row.trim().replace(/^- /, "");
const countOf = (rows: readonly string[], text: string): number => rows.filter((row) => words(row) === text).length;
const OFTEN = 64;

export class Documents {
  active = false;
  readonly all: Document[] = DOCUMENTS.map((one) => ({ ...one, shown: asNotionGives(BODY), typed: [], told: [], body: BODY, sent: new Set(rowsOf(BODY).map(words)), blurred: false, picture: false }));
  private readonly shared: Shared;

  constructor(shared: Shared) { this.shared = shared; }

  has(page: string): boolean { return this.all.some((one) => one.page === page); }

  private of(pick: number): Document { return this.all[pick % 4 === 0 ? 1 : 0]!; }

  private show(document: Document, rows: readonly string[]): void {
    document.shown = rows.join("\n");
    this.shared.page(document.page).edited = this.shared.now();
  }

  async step(kind: DocumentStep, id: number, pick: number): Promise<void> {
    this.active = true;
    const document = this.of(pick);
    const rows = rowsOf(document.shown);
    const at = (pick >> 2) % (rows.length + 1);
    const line = this.lineOf(document, id, Math.floor(pick / OFTEN));
    if (kind === "line") {
      const row = (rows[at - 1] ?? "").startsWith("- ") ? `- ${line}` : line;
      this.type(document, [...rows.slice(0, at), row, ...rows.slice(at)], { text: line, over: false });
    } else if (kind === "reword" || kind === "drop_line") {
      const over = rows[at % rows.length]!;
      const old = document.typed.find(({ text }) => text === words(over));
      document.typed = document.typed.filter((one) => one !== old);
      if (old === undefined) document.blurred = true;
      if (over === PICTURE) document.picture = false;
      const row = `${over.startsWith("- ") ? "- " : ""}${line}`;
      const next = [...rows.slice(0, at % rows.length), ...(kind === "reword" ? [row] : []), ...rows.slice((at % rows.length) + 1)];
      if (kind === "drop_line") { this.show(document, next); this.shared.said.push(`the person takes "${over}" out of ${document.title}`); } else this.type(document, next, { text: line, over: old === undefined });
    } else if (kind === "picture") {
      const there = document.picture;
      document.picture = !there;
      this.show(document, there ? rows.filter((row) => row !== PICTURE) : [...rows.slice(0, at), PICTURE, ...rows.slice(at)]);
      this.shared.said.push(`the person ${there ? "takes the picture out of" : "puts a picture in"} ${document.title}`);
    } else if (pick % 5 === 4) {
      await this.change(document, (attributes) => { if (attributes.projects === undefined) attributes.projects = [PROJECT_ID]; else delete attributes.projects; });
      this.shared.said.push(`the brain changes the project of ${document.title}`);
    } else {
      const lines = Array.from({ length: 1 + (pick % 3) }, (_, n) => `Brain ${id} ${n}.`);
      await this.brainHas(document, `${[...lines.slice(0, 1), ...(pick % 5 < 3 ? ["The kiln is shared."] : []), ...(pick % 2 === 0 ? ["- Book it\n- Fire it"] : []), ...lines.slice(1)].join("\n\n")}\n`);
      this.shared.said.push(`the brain has another text for ${document.title}: ${JSON.stringify(document.body)}`);
    }
  }

  private lineOf(document: Document, id: number, kind: number): string {
    if (kind % 4 === 1) return `→ ${"!".repeat(id + 1)} ?`;
    const again = kind % 4 === 2 ? document.typed : kind % 4 === 3 ? ["Book it", "The end."].map((text) => ({ text })) : [];
    return again[id % again.length]?.text ?? `Typed ${id}.`;
  }

  private type(document: Document, rows: readonly string[], { text, over }: { text: string; over: boolean }): void {
    this.show(document, rows);
    document.typed.push({ text, over, asked: false, answered: false, taken: false });
    this.shared.said.push(`the person types "${text}" in ${document.title}: ${JSON.stringify(document.shown)}`);
  }

  private async brainHas(document: Document, body: string): Promise<void> {
    await this.change(document, () => {}, body);
    document.body = body;
    for (const row of rowsOf(body)) document.sent.add(words(row));
  }

  private async change(document: Document, attributes: (held: Json) => void, body?: string): Promise<void> {
    const workspace = await this.open();
    const note = workspace.get(document.id)!;
    const changed = workspace.edit(note);
    attributes(changed.attributes);
    if (body !== undefined) changed.body = `\n${body}`;
    workspace.save(note.path, changed);
    await workspace.commit();
    await this.commit();
  }

  private async open(): Promise<Workspace> { return Workspace.open(await openBrain({ brainFlag: this.shared.dir, env: {} })); }

  private async commit(): Promise<void> {
    const git = (...args: string[]) => exec("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: this.shared.dir });
    await git("add", "-A", "knowledge");
    await git("commit", "-q", "--no-verify", "--allow-empty", "-m", "The documents");
  }

  async firstMarks(): Promise<Map<string, Json>> {
    const workspace = await this.open();
    return new Map(this.all.map((one) => {
      const note = workspace.get(one.id)!;
      return [one.id, { "@content": publishedContentHash(note, workspace), ...(one.mine ? { "@notion_body": textHash(textOfReply(one.shown)!), "@git_body": textHash(gitBodyOf(note)) } : {}) }];
    }));
  }

  private reading(document: Document, properties: Json): Reading {
    const { edited } = this.shared.page(document.page);
    const body = textOfReply(document.shown);
    return { database: "documents", page_id: document.page, last_edited: edited, properties, wording: { accepted: false, accepted_at: null, page_edited_at: edited, body_markdown: body, unconvertible: body === null, pending_revision: false, pending_refresh: false } };
  }

  async look(input: string, attended: boolean, readAgain: (pages: ReadonlyMap<string, (properties: Json) => Reading>) => Promise<string>): Promise<{ input: string; shown: Json | null }> {
    if (!this.active) return { input, shown: null };
    if (!attended) { await this.shared.inAJob(["sync", "added", "--input", input]); return { input, shown: null }; }
    let file = input;
    let shown = await this.shared.ok(["sync", "added", "--input", file]);
    if (shown.to_read.length > 0) {
      file = await readAgain(new Map((shown.to_read as Json[]).map(({ page_id }) => [page_id, (properties: Json) => this.reading(this.all.find((one) => one.page === page_id)!, properties)])));
      shown = await this.shared.ok(["sync", "added", "--input", file]);
      if (shown.to_read.length > 0) throw this.shared.broken(`pages that were read are asked for again: ${JSON.stringify(shown.to_read)}`);
    }
    for (const { note, text } of shown.unread as Json[]) { const document = this.all.find((one) => one.id === note)!; document.told.push(text); document.blurred = true; }
    for (const { note, lines } of shown.items as Json[]) {
      const document = this.all.find((one) => one.id === note)!;
      for (const line of lines as string[]) {
        const same = document.typed.filter(({ text }) => text === words(line));
        if (same.length === 0) throw this.shared.broken(`the question offers "${line}", which the person never typed in ${document.title}`);
        if (same.some(({ answered }) => answered)) throw this.shared.broken(`"${line}" was answered for, and it is asked about again`);
        for (const typed of same) typed.asked = true;
      }
    }
    if (shown.text !== "") this.shared.said.push(`the person is shown: ${shown.text.replaceAll("\n", " ")}`);
    return { input: file, shown };
  }

  async answer(input: string, shown: Json | null, pick: number): Promise<void> {
    if (shown === null || shown.items.length === 0 || pick % 4 === 3) return;
    const take = (shown.items as Json[]).filter((_, index) => pick % 4 === 0 || (pick % 4 === 1 && index === 0)).map(({ letter }) => letter);
    const leave = (shown.items as Json[]).map(({ letter }) => letter).filter((letter) => !take.includes(letter));
    const before = await this.rowsInSources();
    const command = ["sync", "added", "--input", input, "--answers", await this.shared.file({ list: shown.list, take, leave })];
    const often = Math.floor(pick / (OFTEN / 2));
    const writes = 1 + (often % 5);
    const first = often % 3 === 1 ? this.shared.cut(command, writes) : null;
    const wasCut = first?.cut === true;
    if (wasCut) {
      this.shared.note("an answer was cut");
      this.shared.said.push(`the answer is cut after ${writes} writes, and given again`);
    }
    const { json: { data: reply, ok }, stdout } = first?.cut === false ? { json: JSON.parse(first.stdout), stdout: first.stdout } : await this.shared.run(command);
    if (ok !== true || (reply.other_list === true && !wasCut)) throw this.shared.broken(`the answer to the list shown was refused: ${stdout}`);
    const open = new Set((reply.other_list === true ? (await this.shared.ok(["sync", "added", "--input", input])).items as Json[] : []).map(({ note }) => note));
    const items = (shown.items as Json[]).filter(({ note }) => !open.has(note));
    this.shared.said.push(`the person answers: ${reply.text.replaceAll("\n", " ")}`);
    if (often % 3 !== 0) {
      const second = (await this.shared.run(command)).json.data;
      if (second.other_list !== true) throw this.shared.broken(`an answer given a second time is taken again: ${JSON.stringify(second)}`);
      this.shared.note("an answer was given twice");
    }
    const workspace = await this.open();
    const after = await this.rowsInSources();
    const came = (items).filter(({ letter, as }) => as === "input" && take.includes(letter)).flatMap(({ lines }) => lines as string[]);
    for (const line of new Set((items).flatMap(({ lines }) => lines as string[]).map(words))) {
      const [had, has, due] = [countOf(before, line), countOf(after, line), countOf(came, line)];
      if (has !== had + due) throw this.shared.broken(`"${line}" is ${has - had} times more in the brain's sources, and ${due} came in`);
    }
    for (const { letter, note, as, lines } of items) {
      const document = this.all.find((one) => one.id === note)!;
      for (const typed of document.typed) if ((lines as string[]).some((line) => words(line) === typed.text)) Object.assign(typed, { answered: true, taken: take.includes(letter) });
      if (!take.includes(letter)) { this.shared.note("a line stayed only in Notion"); continue; }
      this.shared.note(as === "body" ? "a line came into a document" : "a line came in as a source");
      if (as !== "body") continue;
      const body = bodyOf(workspace.get(note)!);
      const [old, now] = [rowsOf(document.body), rowsOf(body)];
      for (const row of old) if (countOf(now, words(row)) < countOf(old, words(row))) throw this.shared.broken(`taking a line in dropped "${row}" from the brain's ${document.title}`);
      for (const line of (lines as string[]).map(words)) if (countOf(now, line) !== countOf(old, line) + countOf(lines as string[], line)) throw this.shared.broken(`the yes to "${line}" took in ${JSON.stringify(body)}`);
      document.body = body;
    }
    await this.commit();
  }

  async write(item: Json, meanwhile: (() => Promise<void>) | null): Promise<Json> {
    const document = this.all.find((one) => one.id === item.id)!;
    let busy = meanwhile;
    for (;;) {
      const read = { edited: this.shared.page(document.page).edited, text: document.shown };
      const given = { note: item.id, page_edited_at: read.edited, markdown: read.text, whole: true };
      let reply = await this.shared.ok(["sync", "added", "--page", await this.shared.file(given)]);
      if (reply.do === "comments") reply = await this.shared.ok(["sync", "added", "--page", await this.shared.file({ ...given, comments: "none" })]);
      this.shared.passes(1);
      if (busy !== null) { const types = busy; busy = null; await types(); }
      if (this.shared.page(document.page).edited !== read.edited) { this.shared.said.push(`${document.title} changed while the agent looked, so it looks again`); continue; }
      const does = this.shared.replaces?.(reply) ?? reply;
      if (reply.text !== "") document.told.push(reply.text);
      this.shared.note(`a page was left at ${does.do}`);
      this.shared.said.push(`the agent does "${does.do}" on ${document.title}${does.text === "" ? "" : `: ${does.text.replaceAll("\n", " ")}`}`);
      const { "@content": content, "@git_body": git, ...published } = item.published as Json;
      if (does.do === "stays") return published;
      this.show(document, rowsOf(asNotionGives(does.do === "write" ? does.body : item.body)));
      document.blurred = false;
      this.shared.said.push(`${document.title} is now ${JSON.stringify(document.shown)}`);
      return { ...published, "@content": content, ...(git === undefined ? {} : { "@git_body": git }) };
    }
  }

  async nothingLost(): Promise<void> {
    if (!this.active) return;
    const workspace = await this.open();
    for (const document of this.all) {
      const body = bodyOf(workspace.get(document.id)!);
      if (body !== document.body) throw this.shared.broken(`the brain's ${document.title} is ${JSON.stringify(body)}, and nobody changed it from ${JSON.stringify(document.body)}`);
      if (document.picture && !document.shown.includes(PICTURE)) throw this.shared.broken(`the picture the person put in ${document.title} is gone: ${JSON.stringify(document.shown)}`);
      const rows = rowsOf(document.shown).map(words);
      for (const { text } of document.typed) if (!rows.includes(text) && !document.told.some((said) => said.includes(text))) throw this.shared.broken(`"${text}", which the person typed in ${document.title}, is gone from the page, and nobody was told: ${JSON.stringify(document.shown)}`);
    }
    const rows = new Set((await this.rowsInSources()).map(words));
    const taken = new Set(this.all.flatMap(({ typed }) => typed).filter((one) => one.taken).map(({ text }) => text));
    for (const { typed } of this.all) for (const { text } of typed) if (!taken.has(text) && rows.has(text)) throw this.shared.broken(`"${text}" is in the brain, and nobody said yes to it`);
  }

  private async rowsInSources(): Promise<string[]> {
    const folder = join(this.shared.dir, "sources");
    const names = (await readdir(folder, { recursive: true }).catch(() => [])).filter((name) => name.endsWith(".md"));
    return (await Promise.all(names.map((name) => readFile(join(folder, name), "utf8")))).flatMap(rowsOf);
  }

  everyLineWasToldOf(): void {
    for (const document of this.all) {
      if (!this.active || document.blurred) continue;
      for (const { text, asked } of document.typed) if (!asked && !document.typed.some((one) => one.text === text && one.answered) && !document.told.some((said) => said.includes(text))) throw this.shared.broken(`"${text}" is in ${document.title}, and nobody was asked about it or told`);
    }
  }
}
