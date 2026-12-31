import type { Brain } from "../lib/brain.ts";
import type { Command } from "../lib/command.ts";
import { requireCurrentSnapshot } from "../lib/current-snapshot.ts";
import { BrainError } from "../lib/errors.ts";
import { firstList, listAgain, listItems, listText, planUndo, takeIn, undoTaken } from "../lib/first-list.ts";
import { atomicWriteFile, ensureDirectory } from "../lib/fs-safe.ts";
import { readJsonInput } from "../lib/input.ts";
import { assertCommitted } from "../lib/journal.ts";
import { appendLog } from "../lib/log.ts";
import { withRecordsLock } from "../lib/records-lock.ts";
import { requireMigration0027 } from "../lib/notion-migrations.ts";
import { readTakenIn, serializeTakenIn, TAKEN_IN_PATH } from "../lib/taken-in.ts";
import { Workspace } from "../lib/workspace.ts";
import { firstListTexts } from "../text/first-list.ts";

function inputOf(value: unknown, command: string): string {
  if (typeof value !== "string") throw new BrainError("USAGE", `brain ${command} needs --input <snapshot>`);
  return value;
}

async function current(brain: Brain, path: string, command: string) {
  requireMigration0027(brain.config);
  const workspace = await Workspace.open(brain);
  const { snapshot } = await requireCurrentSnapshot(workspace, await readJsonInput(path, command));
  return { workspace, snapshot };
}

export const syncListCommand: Command = {
  name: "sync list",
  usage: "brain sync list --input <snapshot|-> [--all] [--json]",
  summary: "Show what a Notion filled before the brain holds, as one list: new, maybe repeated, and what lacks something. Writes nothing.",
  options: { input: "string", all: "boolean" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain }) {
    const { workspace, snapshot } = await current(brain!, inputOf(args.options.input, "sync list"), "sync list");
    const list = firstList(workspace, snapshot);
    const all = args.options.all === true;
    const of = (group: string): number => list.rows.filter((item) => item.group === group).length;
    const text = listText(list, all);
    return { data: { text, waiting: list.rows.length, new: of("new"), repeated: of("repeated"), lacking: of("lacking"), items: listItems(list, all) }, human: text === "" ? `${firstListTexts().nothing}\n` : text };
  },
};

export const syncListAgainCommand: Command = {
  name: "sync list-again",
  usage: "brain sync list-again [--json]",
  summary: "Put the rows that stayed only in Notion back in the list of the next pull.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run({ brain, now }) {
    const { root } = brain!;
    const back = await withRecordsLock(root, TAKEN_IN_PATH, async () => {
      const takenIn = readTakenIn(root);
      if (takenIn === null || takenIn.left.length === 0) return 0;
      await ensureDirectory(root, "_assistant");
      await atomicWriteFile(root, TAKEN_IN_PATH, serializeTakenIn(listAgain(takenIn)));
      await appendLog(root, now, [{ op: "taken-in-again", id: "-", title: "", pairs: [["rows", String(takenIn.left.length)]] }]);
      return takenIn.left.length;
    });
    return { data: { waiting: back }, human: firstListTexts().again(back) };
  },
};

export const syncTakeCommand: Command = {
  name: "sync take",
  usage: "brain sync take --input <snapshot> --answers <file|-> [--json]",
  summary: "Take the list in with the user's one answer, in one write that sync undo takes out.",
  options: { input: "string", answers: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    const input = inputOf(args.options.input, "sync take");
    if (typeof args.options.answers !== "string") throw new BrainError("USAGE", "brain sync take needs --answers <file> with what the user said");
    const answers = await readJsonInput(args.options.answers, "sync take");
    const { text, ...data } = await withRecordsLock(brain!.root, TAKEN_IN_PATH, async () => {
      const { workspace, snapshot } = await current(brain!, input, "sync take");
      return takeIn(workspace, snapshot, answers, now);
    });
    return { data: { ...data, text }, exitCode: data.failed.length > 0 ? 1 : 0, human: text };
  },
};

export const syncUndoCommand: Command = {
  name: "sync undo",
  usage: "brain sync undo <n> [--json]",
  summary: "Take out of the brain what one yes took in from Notion. Notion isn't touched.",
  options: {},
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain, now }) {
    const [given] = args.positionals;
    if (given === undefined || !/^[1-9]\d*$/.test(given)) throw new BrainError("USAGE", "brain sync undo needs the number of the undo, as in: brain sync undo 1");
    const data = await withRecordsLock(brain!.root, TAKEN_IN_PATH, async () => {
      const workspace = await Workspace.open(brain!);
      const plan = planUndo(workspace, Number(given), now);
      await assertCommitted(brain!.root, plan.changed.map((note) => note.path));
      return undoTaken(workspace, plan, now);
    });
    return { data, human: String(data.text) };
  },
};
