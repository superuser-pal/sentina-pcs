import { basename, dirname, join } from "node:path";
import { realpath, stat } from "node:fs/promises";

import type { Command, CommandContext, CommandResult } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { atomicCreateFile } from "../lib/fs-safe.ts";
import { isRecord, readJsonInput } from "../lib/input.ts";
import { requireNewOutput } from "../lib/plan-file.ts";
import { NOTION_PACE, Reader } from "../lib/notion-read.ts";
import { plainId } from "../lib/notion-file.ts";
import { databaseIds, notionAccess, notionCall } from "../lib/notion-token.ts";
import { compareSpaces, savedSpace, type Comparison, type Named } from "../lib/space-compare.ts";
import { idIn, readKnownSpace, readOnePage, readRoots, SPACE_FILE_FORMAT, type SavedSpace, type SpaceContents, type Unread } from "../lib/space-read.ts";
import { formatTimestamp } from "../lib/time.ts";
import { spaceFileTexts } from "../text/space-file.ts";

const SHOWN = 10;

async function placeOutsideABrain(output: string): Promise<{ folder: string; file: string } | null> {
  const place = await realpath(dirname(output)).catch(() => null);
  for (let folder = place; folder !== null; folder = dirname(folder) === folder ? null : dirname(folder)) {
    if (await stat(join(folder, "brain.json")).then(() => true, () => false)) throw new BrainError("OUTSIDE_ROOT", spaceFileTexts().in_a_brain(output, folder));
  }
  return place === null ? null : { folder: place, file: join(place, basename(output)) };
}

async function readerOf({ brain, environment }: CommandContext): Promise<Reader> {
  const access = await notionAccess(brain!.root, brain!.config, environment.secureStore, environment.env ?? process.env);
  const say = spaceFileTexts();
  if (access.path !== "program") throw new BrainError("NOTION_TOKEN_NOT_IN_USE", access.reason === "not-set" ? say.no_token : say.token_not_used(access.says), { reason: access.reason });
  return new Reader(async (method, path, body) => notionCall(brain!.root, access, method, path, body), environment.notionPace ?? NOTION_PACE);
}

function lines<T>(all: readonly T[], line: (each: T) => string): string {
  return `${all.slice(0, SHOWN).map(line).join("")}${spaceFileTexts().more(all.length - SHOWN)}`;
}

function unreadLines(unread: readonly Unread[]): string {
  const say = spaceFileTexts();
  return lines(unread, ({ what, title, field, why }) => say.unread_line(say.what[what], title || say.no_title, field ?? null, say.why[why]));
}

const LEFT_OUT = ["attached_files", "trash", "comments", "page_history", "views", "page_layouts", "automations", "agents", "access", "not_shared", "relations_to_databases_not_shared", "outside_the_space"];

function keptDatabases(config: Record<string, unknown>): Array<{ source: null; title: string; database: string }> {
  const kept = Array.isArray(config.databases) ? config.databases.filter(isRecord) : [];
  return kept.filter(({ id, app, state }) => app === "notion" && typeof id === "string" && id !== "" && state !== "ignored").map(({ id, title }) => ({ source: null, title: typeof title === "string" ? title : "", database: plainId(id as string) }));
}

const outsideOf = ({ databases, sources }: SpaceContents, kept: ReturnType<typeof keptDatabases>) => {
  const saved = new Set(sources.flatMap(({ id, inside }) => [id, inside]));
  const related = sources.flatMap(({ title, object }) => Object.entries(isRecord(object.properties) ? object.properties : {}).flatMap(([name, property]) => {
    const to = isRecord(property) && isRecord(property.relation) ? property.relation : {};
    return typeof to.data_source_id === "string" ? [{ source: plainId(to.data_source_id), title: `${title}: ${name}`, database: typeof to.database_id === "string" ? plainId(to.database_id) : null }] : [];
  }));
  const named = [...databases.flatMap(({ views_of }) => views_of), ...related, ...kept].filter(({ source, database }) => !saved.has(source ?? database));
  const once = named.filter(({ source, database }, at) => named.findIndex((other) => other.source !== null && source !== null ? other.source === source : other.database === database) === at);
  return once;
};

const countsOf = ({ databases, sources, pages, files, not_given, text_gaps }: SpaceContents) => ({
  databases: databases.filter((database) => database.views_of.length === 0).length, data_sources: sources.length,
  linked_views: databases.filter((database) => database.views_of.length > 0).length, rows: pages.filter(({ kind }) => kind === "row").length, pages: pages.filter(({ kind }) => kind === "page").length, templates: pages.filter(({ kind }) => kind === "template").length,
  files: files.length, not_given: not_given.length, text_gaps: text_gaps.length,
});

const callsOf = (reader: Reader) => ({ calls: reader.calls, retries: reader.retries, waited_ms: Math.round(reader.waited), ms: reader.ms });

function tasksDatabase(config: Record<string, unknown>): Array<{ key: string; id: string }> {
  const tasks = isRecord(config.notion) && isRecord(config.notion.tasks) ? config.notion.tasks.database : undefined;
  return typeof tasks === "string" && tasks.trim() !== "" ? [{ key: "tasks", id: tasks }] : [];
}

const saveCommand: Command = {
  name: "notion save",
  usage: "brain notion save --output <new file> [--page <link or id>] [--json]",
  summary: "Save every row, every field and the text of every page of your Notion in one file outside the brain. Attached files aren't in it. It only reads Notion, and names what it couldn't read.",
  options: { output: "string", page: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run(context) {
    const { args, brain, now } = context;
    const say = spaceFileTexts();
    const output = args.options.output as string | undefined;
    if (output === undefined) throw new BrainError("USAGE", "notion save needs --output");
    const place = await placeOutsideABrain(output);
    await requireNewOutput(output, brain!.root);
    const given = args.options.page as string | undefined;
    const page = given === undefined ? null : idIn(given);
    if (given !== undefined && page === null) throw new BrainError("USAGE", say.not_an_id(given));
    const known = databaseIds(brain!.config);
    if (page === null && known.length === 0) throw new BrainError("USAGE", say.no_databases);
    const reader = await readerOf(context);
    const contents = page === null ? await readKnownSpace(reader, known, tasksDatabase(brain!.config)) : await readOnePage(reader, page);
    if (contents.databases.length + contents.pages.length === 0) throw new BrainError("NOTION_READ_INCOMPLETE", say.nothing_reached, { unread: contents.unread });
    const space: SavedSpace = { format: SPACE_FILE_FORMAT, scope: page === null ? "space" : "page", started: formatTimestamp(now), finished: formatTimestamp(new Date(now.getTime() + reader.ms)), ...contents };
    await atomicCreateFile(place!.folder, place!.file, `${JSON.stringify(space)}\n`);
    const counts = countsOf(contents);
    const outside = outsideOf(contents, page === null ? keptDatabases(brain!.config) : []);
    const human = [
      contents.complete ? say.complete(output) : `${say.incomplete(output, contents.unread.length)}${unreadLines(contents.unread)}`,
      say.held(counts.databases, counts.rows, counts.pages, counts.templates),
      page === null ? "" : say.one_page,
      outside.length === 0 ? "" : say.outside(outside.map(({ title }) => title || say.no_title).join(", ")),
      lines(contents.text_gaps, ({ title }) => say.no_markdown(title || say.no_title)),
      say.files_not_in(counts.files), say.linked_views(counts.linked_views), say.not_given(counts.not_given), say.not_a_backup,
    ].join("");
    return { data: { output, scope: space.scope, complete: contents.complete, counts, unread: contents.unread, text_gaps: contents.text_gaps, outside, left_out: LEFT_OUT, notion: callsOf(reader) }, exitCode: contents.complete ? 0 : 1, human };
  },
};

function differenceLines({ missing, added, changed }: Comparison): string {
  const say = spaceFileTexts();
  const titled = (line: (kind: string, title: string) => string) => ({ kind, title }: Named) => line(say.kind[kind], title || say.no_title);
  return [
    lines(missing, titled(say.missing_line)), lines(added, titled(say.added_line)),
    lines(changed, ({ kind, title, fields, parts }) => say.changed_line(say.kind[kind], title || say.no_title, [...parts.map((part) => say.part[part]), ...fields.map(({ name, change }) => `${say.field_change[change]} (${name})`)].join(", "))),
  ].join("");
}

function comparisonText(result: Comparison): string {
  const say = spaceFileTexts();
  const differences = result.missing.length + result.added.length + result.changed.length;
  const verdict = result.same ? say.same(result.compared) : differences === 0 ? say.no_difference(result.compared) : say.differs(result.missing.length, result.added.length, result.changed.length);
  const incomplete = (["file", "now"] as const).filter((side) => !result.complete[side]).map((side) => `${say.reads[side]}${unreadLines(result.unread[side])}`);
  return [verdict, differenceLines(result), say.not_compared(result.not_compared.length), ...incomplete].join("");
}

const compareCommand: Command = {
  name: "notion compare",
  usage: "brain notion compare --input <saved file> [--json]",
  summary: "Read your Notion again and say what differs from a file brain notion save wrote: what is missing, new or changed. It only reads.",
  options: { input: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run(context): Promise<CommandResult> {
    const file = savedSpace(await readJsonInput(context.args.options.input as string | undefined, "notion compare", false));
    const reader = await readerOf(context);
    const result = compareSpaces(file, await readRoots(reader, file.roots));
    return { data: { ...result, saved: file.started, scope: file.scope, notion: callsOf(reader) }, exitCode: result.same ? 0 : 1, human: comparisonText(result) };
  },
};

export const SPACE_FILE_COMMANDS: readonly Command[] = [saveCommand, compareCommand];
