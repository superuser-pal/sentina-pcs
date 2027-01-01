import { isDeepStrictEqual } from "node:util";

import { openBrain, type Brain } from "../lib/brain.ts";
import type { Command, CommandContext, CommandResult } from "../lib/command.ts";
import { DATABASE_NAME, databaseRead, databasesOf, MOST_FIELDS, orderedDatabase, orderedRoles, readProperties, repeatedFields, repeatedProperties, ROLES, samePlace, type DatabaseApp, type DatabaseEntry, type MappedProperty, type RoleMap } from "../lib/databases.ts";
import { BrainError } from "../lib/errors.ts";
import { atomicWriteFile } from "../lib/fs-safe.ts";
import { assertNoProblems, escapePointer, isRecord, readJsonInput, unknownKeys, type InputProblem } from "../lib/input.ts";
import { scanNotes, type Note } from "../lib/notes.ts";
import { NOTION_PACE, Reader } from "../lib/notion-read.ts";
import { databaseIds, notionAccess, notionCall, tasksDatabase } from "../lib/notion-token.ts";
import { idIn } from "../lib/space-read.ts";
import { describeErrors, loadSchemas } from "../lib/schemas.ts";
import { requireSwitch, withoutSwitch } from "../lib/switches.ts";
import { brainsOwn, entryToRead, fieldsNamed, inSavedCopy, readTable } from "../lib/table-read.ts";
import { formatDate, formatTimestamp } from "../lib/time.ts";
import { databaseTexts } from "../text/access.ts";
import { staysEnglish } from "../text/language.ts";
import { tableTexts } from "../text/table.ts";

type Action = "added" | "id-recorded" | "connected" | "known" | "ignored" | "changed";
type Options = Record<string, string | boolean | undefined>;

const ADD_USAGE = staysEnglish("brain database add <name> --title \"<title>\" --app notion|sheets (--area <id> | --project <id>) --purpose \"<text>\" --write no|yes [--id <id>] [--sheet \"<tab>\"] [--offered] [--json]");

function nameOf({ args }: CommandContext, word: string): string {
  const [name] = args.positionals;
  if (name === undefined) throw new BrainError("USAGE", `brain database ${word} needs the database's name`);
  if (!DATABASE_NAME.test(name)) throw new BrainError("USAGE", `${name} is not a database name: lowercase letters, digits and -`);
  return name;
}

function registry(brain: Brain): DatabaseEntry[] {
  if (brain.config.databases === undefined) return [];
  assertConfig(brain.config, staysEnglish("brain.json fails its schema"));
  return databasesOf(brain.config);
}

function assertConfig(config: Record<string, unknown>, label: string): void {
  const schemas = loadSchemas();
  if (!schemas.brain(config)) throw new BrainError("BRAIN_CONFIG_INVALID", `${label}: ${describeErrors(schemas.brain.errors).join("; ")}`);
}

function registered(databases: readonly DatabaseEntry[], name: string): DatabaseEntry {
  const entry = databases.find((candidate) => candidate.name === name);
  if (entry === undefined) throw new BrainError("DATABASE_NOT_FOUND", `No database named ${name} in brain.json databases`, { name, state: null });
  return entry;
}

async function save(brain: Brain, databases: readonly DatabaseEntry[], entry: DatabaseEntry, action: Action, parent?: Record<string, unknown>): Promise<CommandResult> {
  const next = orderedDatabase(entry);
  const before = databases.find((candidate) => candidate.name === entry.name);
  const settings = action === "known" || action === "ignored" ? withoutSwitch(brain.config, `database:${entry.name}`) : brain.config;
  if (before !== undefined && isDeepStrictEqual(before, next) && settings === brain.config) return result(entry, "unchanged");
  const list = before === undefined ? [...databases, next] : databases.map((candidate) => (candidate === before ? next : candidate));
  const config = { ...settings, databases: list };
  assertConfig(config, staysEnglish("brain.json would be invalid"));
  await atomicWriteFile(brain.root, "brain.json", `${JSON.stringify(config, null, 2)}\n`);
  return result(entry, action, parent);
}

function result(entry: DatabaseEntry, action: Action | "unchanged", parent?: Record<string, unknown>): CommandResult {
  return {
    data: { name: entry.name, action, state: entry.state, ...(parent === undefined ? {} : { parent }), ...(entry.fields === undefined ? {} : { fields: readProperties(entry).map(({ name }) => name) }) },
    human: databaseTexts().done(entry.title, entry.name, databaseTexts().actions[action], parent === undefined ? undefined : String(parent.notion)),
  };
}

function appOf(value: string | boolean | undefined): DatabaseApp {
  if (value !== "notion" && value !== "sheets") throw new BrainError("USAGE", "--app is notion or sheets");
  return value;
}

function titleOf(value: string | boolean | undefined): string {
  const title = String(value).trim();
  if (title === "") throw new BrainError("USAGE", "--title must not be empty");
  return title;
}

function checkSheet(app: DatabaseApp, options: Options): void {
  if (app === "notion" && options.sheet !== undefined) throw new BrainError("USAGE", "--sheet goes only with --app sheets");
  if (app === "sheets" && (options.id === undefined || options.sheet === undefined)) throw new BrainError("USAGE", "a Google Sheet needs --id and --sheet, its tab");
}

function refuseTaken(databases: readonly DatabaseEntry[], place: Pick<DatabaseEntry, "name" | "app" | "id" | "sheet">): void {
  if (databases.some((entry) => entry.name === place.name)) throw new BrainError("DATABASE_EXISTS", `${place.name} is registered already`);
  refusePlaceTaken(databases, place);
}

function refusePlaceTaken(databases: readonly DatabaseEntry[], place: Pick<DatabaseEntry, "app" | "id" | "sheet">): void {
  const same = place.id === undefined ? undefined : samePlace(databases, place);
  if (same !== undefined) throw new BrainError("DATABASE_EXISTS", `That database is registered already, as ${same.name}`);
}

function ignoredUnregistered(entry: DatabaseEntry | undefined): entry is DatabaseEntry {
  return entry?.state === "ignored" && entry.area === undefined && entry.project === undefined;
}

async function placeNote(brain: Brain, options: Options): Promise<Note> {
  const type = options.area !== undefined ? "area" : "project";
  const id = String(options[type]);
  const note = (await scanNotes(brain.root)).notes.find((candidate) => candidate.id === id);
  if (note?.type !== type) throw new BrainError("UNKNOWN_ID", `No ${type === "area" ? "Area" : "Project"} with id ${id}`);
  return note;
}

function missingForAdd(options: Options): string[] {
  return [
    ...(options.title === undefined ? ["--title"] : []),
    ...(options.app === undefined ? ["--app"] : []),
    ...(options.area === undefined && options.project === undefined ? [staysEnglish("--area or --project")] : []),
    ...(options.purpose === undefined ? ["--purpose"] : []),
    ...(options.write === undefined ? ["--write"] : []),
  ];
}

async function recordId(brain: Brain, databases: readonly DatabaseEntry[], entry: DatabaseEntry, id: string): Promise<CommandResult> {
  if (entry.id !== undefined) throw new BrainError("DATABASE_EXISTS", `${entry.name} has its id already`);
  refusePlaceTaken(databases, { app: entry.app, id });
  return save(brain, databases, { ...entry, id }, "id-recorded");
}

const databaseAddCommand: Command = {
  name: "database add",
  usage: `${ADD_USAGE}\n       brain database add <name> --id <id> [--json]`,
  summary: "Register a database you keep, under its Area or Project, or record the id of one just made. Creates nothing in Notion.",
  options: { title: "string", app: "string", area: "string", project: "string", purpose: "string", write: "string", id: "string", sheet: "string", offered: "boolean" },
  maxPositionals: 1,
  needsBrain: true,
  async run(context) {
    const name = nameOf(context, "add");
    const brain = context.brain!;
    const options = context.args.options as Options;
    const databases = registry(brain);
    const others = ["title", "app", "area", "project", "purpose", "write", "sheet", "offered"].filter((key) => options[key] !== undefined);
    const named = databases.find((entry) => entry.name === name);
    const waiting = named !== undefined && named.id === undefined;
    const unregistered = ignoredUnregistered(named) ? named : undefined;
    if (options.id !== undefined && others.length === 0 && unregistered === undefined) return recordId(brain, databases, registered(databases, name), String(options.id));
    if (options.id !== undefined && waiting) throw new BrainError("USAGE", `${name} is registered and waits for its id only: brain database add ${name} --id <id>`);

    if (options.area !== undefined && options.project !== undefined) throw new BrainError("USAGE", "a database is under an Area or a Project, not both: give --area or --project");
    const missing = missingForAdd(options);
    if (missing.length > 0) throw new BrainError("USAGE", `a database needs an Area or a Project, what it is for, and whether the brain may write to it: missing ${missing.join(", ")}`);
    const app = appOf(options.app);
    const title = titleOf(options.title);
    const purpose = purposeOf(options.purpose);
    const write = writeOf(options.write);
    checkSheet(app, options);
    const entry: DatabaseEntry = {
      name, title, app, id: options.id as string | undefined, sheet: options.sheet as string | undefined,
      area: options.area as string | undefined, project: options.project as string | undefined, purpose, write,
      state: "known", offered: options.offered === true ? formatDate(context.now) : undefined,
    };
    const filled = unregistered !== undefined && entry.id !== undefined && samePlace([unregistered], entry) !== undefined;
    if (filled) entry.offered = unregistered.offered;
    refuseTaken(filled ? databases.filter((other) => other !== unregistered) : databases, entry);
    const place = await placeNote(brain, options);
    if (entry.id !== undefined) return save(brain, databases, entry, "added");
    return save(brain, databases, entry, "added", parentOf(place));
  },
};

function parentOf(place: Note): Record<string, unknown> {
  if (typeof place.attributes.notion !== "string") {
    throw new BrainError("PARENT_NOT_PUBLISHED", `${place.id} has no Notion page to make the database under: publish it first`);
  }
  return { type: place.type, id: place.id, notion: place.attributes.notion };
}

function purposeOf(value: string | boolean | undefined): string {
  const purpose = String(value).trim();
  if (purpose === "" || [...purpose].length > 200) throw new BrainError("USAGE", "--purpose is 1 to 200 characters");
  return purpose;
}

function writeOf(value: string | boolean | undefined): "no" | "yes" {
  if (value !== "no" && value !== "yes") throw new BrainError("USAGE", "--write is no or yes");
  return value;
}

const databaseChangeCommand: Command = {
  name: "database change",
  usage: "brain database change <name> [--area <id> | --project <id>] [--title \"<title>\"] [--purpose \"<text>\"] [--write no|yes] [--json]",
  summary: "Correct a registered database's Area or Project, title, purpose or write setting. Its mapping, tag check and switch stay. Changes nothing in Notion.",
  options: { area: "string", project: "string", title: "string", purpose: "string", write: "string" },
  maxPositionals: 1,
  needsBrain: true,
  async run(context) {
    const name = nameOf(context, "change");
    const brain = context.brain!;
    const options = context.args.options as Options;
    if (["area", "project", "title", "purpose", "write"].every((key) => options[key] === undefined)) {
      throw new BrainError("USAGE", "say what to change: --area or --project, --title, --purpose or --write");
    }
    if (options.area !== undefined && options.project !== undefined) throw new BrainError("USAGE", "a database is under an Area or a Project, not both: give --area or --project");
    const databases = registry(brain);
    const before = registered(databases, name);
    if (before.state === "ignored") throw new BrainError("USAGE", `${name} is ignored: to keep it after all, register it with brain database add ${name}`);
    const entry: DatabaseEntry = { ...before };
    if (options.title !== undefined) entry.title = titleOf(options.title);
    if (options.purpose !== undefined) entry.purpose = purposeOf(options.purpose);
    if (options.write !== undefined) entry.write = writeOf(options.write);
    const moved = options.area !== undefined || options.project !== undefined;
    if (moved) {
      entry.area = options.area as string | undefined;
      entry.project = options.project as string | undefined;
    }
    const place = moved ? await placeNote(brain, options) : undefined;
    return save(brain, databases, entry, "changed", place !== undefined && entry.id === undefined ? parentOf(place) : undefined);
  },
};

const databaseRemoveCommand: Command = {
  name: "database remove",
  usage: "brain database remove <name> [--json]",
  summary: "Take a database off the list, with its switch. The captures, sources and notes it brought in stay. Changes nothing in Notion.",
  options: {},
  maxPositionals: 1,
  needsBrain: true,
  async run(context) {
    const name = nameOf(context, "remove");
    const brain = context.brain!;
    const databases = registry(brain);
    const entry = registered(databases, name);
    const config = withoutSwitch({ ...brain.config, databases: databases.filter((candidate) => candidate !== entry) }, `database:${name}`);
    assertConfig(config, staysEnglish("brain.json would be invalid"));
    await atomicWriteFile(brain.root, "brain.json", `${JSON.stringify(config, null, 2)}\n`);
    return { data: { name, action: "removed", state: null }, human: databaseTexts().done(entry.title, name, databaseTexts().actions.removed, undefined) };
  },
};

type Mapping = Pick<DatabaseEntry, "never" | "fields"> & { map: RoleMap };

function checkedFields(entry: DatabaseEntry, mode: string, fields: unknown): InputProblem[] {
  if (fields === undefined) return [];
  if (mode !== "reference" || entry.app !== "notion") return [{ pointer: "/fields", message: "goes only with --mode reference and a Notion database" }];
  if (!Array.isArray(fields) || fields.length === 0 || fields.length > MOST_FIELDS) return [{ pointer: "/fields", message: `must be a list of 1 to ${MOST_FIELDS} properties` }];
  return fields.flatMap((field: unknown, at) => {
    const pointer = `/fields/${at}`;
    if (!isRecord(field)) return [{ pointer, message: "must be an object with name and id" }];
    return [...unknownKeys(field, ["name", "id"], pointer), ...["name", "id"].filter((key) => typeof field[key] !== "string" || field[key] === "").map((key) => ({ pointer: `${pointer}/${key}`, message: "must be a non-empty string" }))];
  });
}

function checkedMap(entry: DatabaseEntry, mode: string, input: unknown): Mapping {
  if (!isRecord(input)) throw new BrainError("INPUT_INVALID", "the mapping must be an object", [{ pointer: "", message: "must be an object" }]);
  const problems: InputProblem[] = unknownKeys(input, ["map", "never", "fields"], "");
  const properties = entry.app === "notion" ? ["name", "id"] : ["name"];
  const map: RoleMap = {};
  if (!isRecord(input.map)) problems.push({ pointer: "/map", message: "must map roles to properties" });
  else {
    for (const [role, property] of Object.entries(input.map)) {
      const pointer = `/map/${escapePointer(role)}`;
      if (!(ROLES as readonly string[]).includes(role)) problems.push({ pointer, message: `is not a role: ${ROLES.join(", ")}` });
      else if (!isRecord(property)) problems.push({ pointer, message: `must be an object with ${properties.join(" and ")}` });
      else {
        problems.push(...unknownKeys(property, properties, pointer));
        for (const key of properties) if (typeof property[key] !== "string" || property[key] === "") problems.push({ pointer: `${pointer}/${key}`, message: "must be a non-empty string" });
        map[role as keyof RoleMap] = property as unknown as MappedProperty;
      }
    }
    for (const role of mode === "source" ? ["title", "tag"] : ["title"]) if (input.map[role] === undefined) problems.push({ pointer: `/map/${role}`, message: "is required" });
  }
  const never = input.never;
  if (never !== undefined && mode !== "source") problems.push({ pointer: "/never", message: "goes only with --mode source" });
  else if (never !== undefined && (!Array.isArray(never) || never.length > 20)) problems.push({ pointer: "/never", message: "must be a list of at most 20 lines" });
  else if (Array.isArray(never)) {
    never.forEach((line, index) => { if (typeof line !== "string" || line === "" || [...line].length > 200) problems.push({ pointer: `/never/${index}`, message: "must be 1 to 200 characters" }); });
  }
  problems.push(...checkedFields(entry, mode, input.fields));
  const fields = input.fields as MappedProperty[] | undefined;
  if (problems.length === 0) problems.push(...repeatedProperties(entry.app, map), ...repeatedFields(map, fields ?? []));
  assertNoProblems(problems);
  return { map: Object.fromEntries(orderedRoles(map)) as RoleMap, never: never as string[] | undefined, fields };
}

function sameTag(entry: DatabaseEntry, map: RoleMap): boolean {
  const key = entry.app === "notion" ? "id" : "name";
  return entry.map?.tag !== undefined && entry.map.tag[key] === map.tag?.[key];
}

function openAgain({ brain, environment }: CommandContext): Promise<Brain> {
  return openBrain({ brainFlag: brain!.root, env: environment.env, homeDirectory: environment.homeDirectory });
}

async function readerOf({ brain, environment }: CommandContext, before: () => Promise<void> = async () => {}): Promise<Reader> {
  const access = await notionAccess(brain!.root, brain!.config, environment.secureStore, environment.env ?? process.env);
  if (access.path !== "program") throw new BrainError("NOTION_TOKEN_NOT_IN_USE", access.reason === "not-set" ? tableTexts().no_token : tableTexts().token_not_used(access.says), { reason: access.reason });
  return new Reader(async (method, path, body) => {
    await before();
    return notionCall(brain!.root, access, method, path, body);
  }, environment.notionPace ?? NOTION_PACE);
}

function assertNames({ brain }: CommandContext, entry: DatabaseEntry, names: readonly string[]): void {
  if (names.length === 0 || names.length > MOST_FIELDS + 1 || names.some((name) => name.trim() === "")) throw new BrainError("USAGE", `--field names one field each time, 1 to ${MOST_FIELDS + 1}`);
  if (brainsOwn(brain!.config, entry)) throw new BrainError("USAGE", tableTexts().brains_own(entry.title));
}

function assertNoJob({ environment }: CommandContext, command: string): void {
  const job = (environment.env ?? process.env).UB_RUN_JOB ?? "";
  if (job !== "") throw new BrainError("NOT_IN_A_JOB", tableTexts().in_a_job(job), { command, job });
}

async function mappingNamed(context: CommandContext, entry: DatabaseEntry, mode: string, names: readonly string[]): Promise<Mapping> {
  if (mode !== "reference" || entry.app !== "notion") throw new BrainError("USAGE", "--field goes only with --mode reference and a Notion database");
  if (context.args.options.input !== undefined) throw new BrainError("USAGE", "give --field or --input, not both");
  assertNames(context, entry, names);
  const { title, fields } = await fieldsNamed(await readerOf(context), entry, names);
  return { map: { title }, never: undefined, fields: fields.length === 0 ? undefined : fields };
}

const databaseConnectCommand: Command = {
  name: "database connect",
  usage: "brain database connect <name> --mode source|reference --input <file|-> [--json] | brain database connect <name> --mode reference --field \"<name>\" [--field \"<name>\" …] [--json]",
  summary: "Map a registered database onto the roles the brain knows, and set whether its marked rows come in or it is read when asked. With --field, name the fields of a Notion table that may be read when asked: it looks them up with the brain's token and reads no row.",
  options: { mode: "string", input: "string", field: "list" },
  maxPositionals: 1,
  needsBrain: true,
  async run(context) {
    const name = nameOf(context, "connect");
    const brain = context.brain!;
    const { mode, input } = context.args.options;
    const names = context.args.options.field as string[] | undefined;
    if (mode !== "source" && mode !== "reference") throw new BrainError("USAGE", "--mode is source or reference");
    const databases = registry(brain);
    const entry = registered(databases, name);
    const given = names === undefined ? await readJsonInput(input as string | undefined, "database connect") : undefined;
    if (entry.id === undefined) throw new BrainError("INPUT_INVALID", `${name} has no id yet: record it with brain database add ${name} --id <id>`);
    const { map, never, fields } = names === undefined ? checkedMap(entry, mode, given) : await mappingNamed(context, entry, mode, names);
    const today = names === undefined ? brain : await openAgain(context);
    const kept = registry(today);
    if (!isDeepStrictEqual(kept.find((candidate) => candidate.name === name), entry)) throw new BrainError("DATABASE_NOT_FOUND", tableTexts().changed_before(entry.title), { name, state: kept.find((candidate) => candidate.name === name)?.state ?? null });
    if (fields !== undefined && brainsOwn(brain.config, entry)) throw new BrainError("USAGE", tableTexts().brains_own(entry.title));
    const { check, ...rest } = unconnected(entry, true);
    const source = mode !== "source" ? {} : { never, check: check !== undefined && sameTag(entry, map) ? check : { state: "new" as const } };
    return save(today, kept, { ...rest, state: mode, offered: entry.offered ?? formatDate(context.now), map, fields, ...source }, "connected");
  },
};

function unconnected({ map: _map, fields: _fields, never: _never, check, ...rest }: DatabaseEntry, keepCheck = false): DatabaseEntry {
  return keepCheck ? { ...rest, check } : rest;
}

const databaseKnownCommand: Command = {
  name: "database known",
  usage: "brain database known <name> [--json]",
  summary: "Keep a registered database listed and never read: what stops the reading of a table, at once. Its fields and its switch go.",
  options: {},
  maxPositionals: 1,
  needsBrain: true,
  async run(context) {
    const name = nameOf(context, "known");
    const databases = registry(context.brain!);
    return save(context.brain!, databases, { ...unconnected(registered(databases, name)), state: "known" }, "known");
  },
};

const databaseIgnoreCommand: Command = {
  name: "database ignore",
  usage: "brain database ignore <name> [--app notion|sheets --id <id> --title \"<title>\" [--sheet \"<tab>\"]] [--json]",
  summary: "Never list, offer or flag a database again, registered or not.",
  options: { app: "string", id: "string", title: "string", sheet: "string" },
  maxPositionals: 1,
  needsBrain: true,
  async run(context) {
    const name = nameOf(context, "ignore");
    const brain = context.brain!;
    const options = context.args.options as Options;
    const databases = registry(brain);
    const today = formatDate(context.now);
    const given = ["app", "id", "title", "sheet"].filter((key) => options[key] !== undefined);
    if (given.length === 0) {
      const entry = registered(databases, name);
      return save(brain, databases, { ...unconnected(entry), state: "ignored", offered: entry.offered ?? today }, "ignored");
    }
    const missing = ["app", "id", "title"].filter((key) => options[key] === undefined);
    if (missing.length > 0) throw new BrainError("USAGE", `a database not registered yet needs --app, --id and --title: missing ${missing.map((key) => `--${key}`).join(", ")}`);
    const app = appOf(options.app);
    checkSheet(app, options);
    const entry: DatabaseEntry = { name, title: titleOf(options.title), app, id: String(options.id), sheet: options.sheet as string | undefined, state: "ignored", offered: today };
    refuseTaken(databases, entry);
    return save(brain, databases, entry, "ignored");
  },
};

const databaseListCommand: Command = {
  name: "database list",
  usage: "brain database list [--json]",
  summary: "List the databases you keep, the ignored ones included. Writes nothing.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run({ brain }) {
    const databases = registry(brain!).map((entry) => ({
      name: entry.name, title: entry.title, app: entry.app, id: entry.id ?? null, sheet: entry.sheet ?? null,
      area: entry.area ?? null, project: entry.project ?? null, state: entry.state, write: entry.write ?? null, offered: entry.offered ?? null,
    }));
    return { data: { databases }, human: databases.map((entry) => `${entry.name} · ${entry.title} · ${entry.app} · ${entry.state}\n`).join("") };
  },
};

const databaseShowCommand: Command = {
  name: "database show",
  usage: "brain database show <name> [--json]",
  summary: "Show one database you keep and what a read of it may ask for. Writes nothing.",
  options: {},
  maxPositionals: 1,
  needsBrain: true,
  async run(context) {
    const entry = registered(registry(context.brain!), nameOf(context, "show"));
    const data = { ...entry, read: databaseRead(entry) };
    return { data, human: `${JSON.stringify(data, null, 2)}\n` };
  },
};

const databaseLookCommand: Command = {
  name: "database look",
  usage: "brain database look <link or id> --field \"<name>\" [--field \"<name>\" …] [--json]",
  summary: "Before the yes: check with the brain's token that a Notion table has the fields named, and of which type. Reads no row, writes nothing, and never runs in a scheduled job.",
  options: { field: "list" },
  maxPositionals: 1,
  needsBrain: true,
  async run(context) {
    assertNoJob(context, "database look");
    const [link] = context.args.positionals;
    const id = idIn((link ?? "").split("?")[0]!);
    if (id === null) throw new BrainError("USAGE", "brain database look needs the table's Notion link or id");
    const say = tableTexts();
    const entry: DatabaseEntry = { name: id, title: say.the_table, app: "notion", id, state: "known" };
    const names = (context.args.options.field ?? []) as string[];
    assertNames(context, entry, names);
    const reader = await readerOf(context);
    const { types, table } = await fieldsNamed(reader, entry, names);
    const data = { id, title: table, fields: types, in_saved_copy: await inSavedCopy(reader, entry, { databases: databaseIds(context.brain!.config).map((database) => database.id), tasks: tasksDatabase(context.brain!.config) }) };
    return { data, human: `${say.looked(table || say.the_table, types.map(({ name, type }) => `${name} (${type})`).join(", "), data.in_saved_copy)}\n` };
  },
};

const databaseReadCommand: Command = {
  name: "database read",
  usage: "brain database read <name> [--contains \"<words>\"] [--json]",
  summary: "Read a Notion table of yours live, only the fields you said yes to, with the brain's token. Keeps nothing of it, and never runs in a scheduled job.",
  options: { contains: "string" },
  maxPositionals: 1,
  needsBrain: true,
  async run(context) {
    const name = nameOf(context, "read");
    const { brain, now } = context;
    assertNoJob(context, "database read");
    const contains = context.args.options.contains as string | undefined;
    if (contains !== undefined && contains.trim() === "") throw new BrainError("USAGE", "--contains needs at least one word");
    registry(brain!);
    const allowed = (config: Record<string, unknown>): DatabaseEntry => {
      const entry = entryToRead(config, name);
      requireSwitch(config, `database:${name}`);
      return entry;
    };
    const entry = allowed(brain!.config);
    if (entry.app !== "notion") throw new BrainError("USAGE", tableTexts().sheet(entry.title));
    const stillAllowed = async (): Promise<void> => {
      const { config } = await openAgain(context);
      const then = allowed(config);
      if (!isDeepStrictEqual([then.id, then.map, then.fields], [entry.id, entry.map, entry.fields])) throw new BrainError("DATABASE_NOT_FOUND", tableTexts().changed(entry.title), { name, state: then.state });
    };
    const read = await readTable(await readerOf(context, stillAllowed), entry, contains);
    await stillAllowed();
    const say = tableTexts();
    const data = { name, title: entry.title, read_at: formatTimestamp(now), says: say.says(entry.title), fields: readProperties(entry).map((field) => field.name), ...read };
    const human = [data.says, ...read.rows.map((row) => say.row(row)), say.counted(String(read.rows.length), String(read.matching), String(read.total)), ...(read.not_whole.length === 0 ? [] : [say.not_whole(read.not_whole.join(", "))]), ...(read.up_to_25.length === 0 ? [] : [say.up_to_25(read.up_to_25.join(", "))])];
    return { data, human: `${human.join("\n")}\n` };
  },
};

export const DATABASE_COMMANDS: readonly Command[] = [databaseAddCommand, databaseConnectCommand, databaseKnownCommand, databaseIgnoreCommand, databaseChangeCommand, databaseRemoveCommand, databaseListCommand, databaseShowCommand, databaseLookCommand, databaseReadCommand];
