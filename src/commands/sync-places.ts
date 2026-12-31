import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";

import { DISMISSALS_PATH, readDismissals } from "../lib/assistant-dismissals.ts";
import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { atomicWriteFile, ensureDirectory } from "../lib/fs-safe.ts";
import { readJsonInput } from "../lib/input.ts";
import { appendLog } from "../lib/log.ts";
import { fillPlaces, holdRows, parsePlacesPlan, PLACES_PATH, placePages, placeQueries, placesQuestion, planPlaces, pulledPlan, readLeft, recordPlaces, serializeLeft, type PlaceContext, type PlacesInput } from "../lib/places.ts";
import { withRecordsLock } from "../lib/records-lock.ts";
import { formatTimestamp } from "../lib/time.ts";
import { Workspace } from "../lib/workspace.ts";
import { placesTexts } from "../text/places.ts";

async function replyFiles(paths: readonly string[], command: string): Promise<PlacesInput[]> {
  const files: string[] = [];
  for (const path of paths) {
    const info = await stat(path).catch((error: unknown) => { throw new BrainError("INPUT_UNREADABLE", `Cannot read input ${path}: ${error instanceof Error ? error.message : String(error)}`); });
    if (!info.isDirectory()) { files.push(path); continue; }
    const names = (await readdir(path, { withFileTypes: true })).filter((entry) => entry.isFile() && /^places\..*\.json$/.test(entry.name)).map((entry) => entry.name).sort();
    files.push(...names.map((name) => join(path, name)));
  }
  const inputs: PlacesInput[] = [];
  for (const file of files) inputs.push({ path: file, value: await readJsonInput(file, command) });
  return inputs;
}

function contextOf(workspace: Workspace, now: Date, ids: string | undefined, pulled: PlaceContext["pulled"] = null): PlaceContext {
  const store = readDismissals(workspace.root);
  if (store.problems.length > 0) throw new BrainError("DISMISSALS_UNREADABLE", `${DISMISSALS_PATH}: ${store.problems[0]!}`);
  const only = ids === undefined ? null : new Set(ids.split(",").map((id) => id.trim()).filter((id) => id !== ""));
  for (const id of only ?? []) if (workspace.get(id) === undefined) throw new BrainError("UNKNOWN_ID", `--ids: no note with id ${id}`);
  return { dismissals: store.entries, left: readLeft(workspace.root), now, pulled, only };
}

function given(options: Readonly<Record<string, unknown>>): { paths: string[] | undefined; ids: string | undefined } {
  const paths = options.input as string[] | undefined;
  const ids = options.ids as string | undefined;
  if (paths !== undefined && ids !== undefined) throw new BrainError("USAGE", "--ids is of what a run just wrote, and --input of what was read in Notion: give one of them");
  return { paths, ids };
}

function planOption(value: unknown, command: string): string {
  if (typeof value !== "string") throw new BrainError("USAGE", `brain ${command} needs --plan <file>`);
  return value;
}

export const syncPlacesCommand: Command = {
  name: "sync places",
  usage: "brain sync places [--input <file|dir> …] [--plan <plan.json>] [--ids <id,…>] [--json]",
  summary: "Give the queries for the open rows with no Area, then, with their replies, which have a sure place and which to ask about. Writes nothing.",
  options: { input: "list", plan: "string", ids: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    const { paths, ids } = given(args.options);
    const workspace = await Workspace.open(brain!);
    if (paths === undefined && ids === undefined) {
      readLeft(workspace.root);
      const queries = placeQueries(workspace);
      const pages = placePages(workspace, now);
      return { data: { as_of: formatTimestamp(now), queries, pages }, human: placesTexts().queries(queries.length, pages.length) };
    }
    const planPath = args.options.plan as string | undefined;
    const pulled = planPath === undefined ? null : pulledPlan(await readJsonInput(planPath, "sync places"));
    const plan = planPlaces(workspace, paths === undefined ? [] : await replyFiles(paths, "sync places"), contextOf(workspace, now, ids, pulled));
    return { data: plan, human: placesTexts().planned(plan.sure.notes.length + plan.sure.tasks.length, plan.ask.length) };
  },
};

export const syncPlacesFillCommand: Command = {
  name: "sync places-fill",
  usage: "brain sync places-fill [--input <file|dir> …] [--ids <id,…>] [--json]",
  summary: "Write the Area of each meeting, Document and source whose project or source gives it one sure place, and list them. Asks and guesses nothing.",
  options: { input: "list", ids: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    const { paths, ids } = given(args.options);
    const workspace = await Workspace.open(brain!);
    const plan = planPlaces(workspace, await replyFiles(paths ?? [], "sync places-fill"), contextOf(workspace, now, ids));
    const { placed, log } = fillPlaces(workspace, plan, now);
    const { changed } = placed.length === 0 ? { changed: [] } : await workspace.commit(log, now);
    const say = placesTexts();
    return { data: { placed, changed }, human: say.placed(placed.map((item) => say.placed_in(item.title, item.area_title))) };
  },
};

export const syncPlacesQuestionCommand: Command = {
  name: "sync places-question",
  usage: "brain sync places-question --plan <file> [--input <file|->] [--from <n>] [--all] [--json]",
  summary: "Write the one question about what has no place, at most 10 of them, with a suggestion for each. Writes nothing.",
  options: { plan: "string", input: "string", from: "string", all: "boolean" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args }) {
    const plan = parsePlacesPlan(await readJsonInput(planOption(args.options.plan, "sync places-question"), "sync places-question"));
    const input = args.options.input as string | undefined;
    const from = args.options.from as string | undefined;
    if (from !== undefined && (!/^\d+$/.test(from) || Number(from) < 1)) throw new BrainError("USAGE", "--from must be an integer of at least 1");
    const data = placesQuestion(plan, input === undefined ? undefined : await readJsonInput(input, "sync places-question"), { from: Number(from ?? 1), all: args.options.all === true });
    return { data, human: data.text === "" ? `${placesTexts().nothing}\n` : data.text };
  },
};

export const syncPlacesRecordCommand: Command = {
  name: "sync places-record",
  usage: "brain sync places-record --plan <file> (--input <file|-> | --applied) [--json]",
  summary: "Keep what the user said to leave without a place, and give what to write for each Area they chose. Creates no Area. With --applied, let the publish replace only what the rows had when it was asked.",
  options: { plan: "string", input: "string", applied: "boolean" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    const plan = parsePlacesPlan(await readJsonInput(planOption(args.options.plan, "sync places-record"), "sync places-record"));
    if ((args.options.applied === true) === (args.options.input !== undefined)) throw new BrainError("USAGE", "brain sync places-record needs --input <file> with the answers, or --applied once they are applied");
    if (args.options.applied === true) {
      const applied = await Workspace.open(brain!);
      const held = holdRows(applied, plan);
      const { changed } = held.length === 0 ? { changed: [] } : await applied.commit([], now);
      return { data: { held, changed }, human: placesTexts().held(held.length) };
    }
    const input = await readJsonInput(args.options.input as string | undefined, "sync places-record");
    const workspace = await Workspace.open(brain!);
    const { root } = workspace;
    const { store: _store, ...data } = await withRecordsLock(root, PLACES_PATH, async () => {
      const result = recordPlaces(workspace, readLeft(root), plan, input, now);
      if (result.left + result.removed > 0) {
        await ensureDirectory(root, "_assistant");
        await atomicWriteFile(root, PLACES_PATH, serializeLeft(result.store));
        await appendLog(root, now, [{ op: "places", id: "-", title: "", pairs: [["left", String(result.left)], ["removed", String(result.removed)]] }]);
      }
      return result;
    });
    return { data, human: `${placesTexts().recorded(data.left, data.proposals.length + data.rows.length)}${data.not_recorded.map((item) => placesTexts().not_recorded(item.title, item.why)).join("")}` };
  },
};
