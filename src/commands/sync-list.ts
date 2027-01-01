import type { Brain } from "../lib/brain.ts";
import type { Command } from "../lib/command.ts";
import { requireCurrentSnapshot } from "../lib/current-snapshot.ts";
import { BrainError } from "../lib/errors.ts";
import { askedFirst, firstList, listAgain, listCounts, listItems, listText, parseAnswers, planUndo, takeIn, undoTaken } from "../lib/first-list.ts";
import { atomicWriteFile, ensureDirectory } from "../lib/fs-safe.ts";
import { readJsonInput } from "../lib/input.ts";
import { assertCommitted } from "../lib/journal.ts";
import { appendLog } from "../lib/log.ts";
import { withRecordsLock } from "../lib/records-lock.ts";
import { requireMigration0027 } from "../lib/notion-migrations.ts";
import { readTakenIn, serializeTakenIn, TAKEN_IN_PATH } from "../lib/taken-in.ts";
import { checkUndone, undoEdits } from "../lib/taken-edits.ts";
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
    const text = listText(list, all);
    return { data: { list: list.id, text, ...listCounts(list), items: listItems(list, all) }, human: text === "" ? `${firstListTexts().nothing}\n` : text };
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
  async run({ args, brain, now, finished }) {
    const input = inputOf(args.options.input, "sync take");
    if (typeof args.options.answers !== "string") throw new BrainError("USAGE", "brain sync take needs --answers <file> with what the user said");
    const answers = await readJsonInput(args.options.answers, "sync take");
    if (finished?.command === "take" && finished.list === parseAnswers(answers).list) return { data: finished.data, human: finished.data.text };
    const data = await withRecordsLock(brain!.root, TAKEN_IN_PATH, async () => {
      const { workspace, snapshot } = await current(brain!, input, "sync take");
      return takeIn(workspace, snapshot, answers, now);
    });
    return { data, exitCode: "other_list" in data || data.failed.length > 0 ? 1 : 0, human: data.text };
  },
};

export const syncUndoCommand: Command = {
  name: "sync undo",
  usage: "brain sync undo <n> [--only <letter>[,<letter>…]] [--changed-too <id>[,<id>…] | --check] [--json]",
  summary: "Put the brain back as it was before one entry of what came in from Notion: the rows of a list, or your edits. Notion isn't touched. With --check, only say what Notion shows of an undo of your edits.",
  options: { only: "string", "changed-too": "string", check: "boolean" },
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain, now, finished }) {
    const [given] = args.positionals;
    if (given === undefined || !/^[1-9]\d*$/.test(given)) throw new BrainError("USAGE", "brain sync undo needs the number of the undo, as in: brain sync undo 1");
    const only = args.options.only === undefined ? null : String(args.options.only).split(",").map((letter) => letter.trim().toLowerCase());
    const check = args.options.check === true;
    if (check && args.options["changed-too"] !== undefined) throw new BrainError("USAGE", "--check writes nothing: it doesn't go with --changed-too");
    if (!check && finished?.command === "undo" && finished.n === Number(given) && finished.list === only?.join(",")) return { data: finished.data, human: finished.data.text };
    const agreed = new Set(String(args.options["changed-too"] ?? "").split(",").map((id) => id.trim()));
    const data: Record<string, unknown> = await withRecordsLock(brain!.root, TAKEN_IN_PATH, async () => {
      const workspace = await Workspace.open(brain!);
      const entry = readTakenIn(brain!.root)?.taken.find(({ n }) => n === Number(given));
      const ofEdits = entry?.edits !== undefined || entry?.lifecycle !== undefined;
      if (check && !ofEdits) throw new BrainError("USAGE", "--check takes an entry of your edits");
      if (check) return checkUndone(workspace, entry!, { only, now });
      if (ofEdits) return undoEdits(workspace, entry!, { only, agreed, now });
      if (only !== null) throw new BrainError("USAGE", "--only takes letters of an entry of your edits: a list's entry is undone whole");
      const plan = planUndo(workspace, Number(given));
      const asks = askedFirst(workspace, plan, agreed);
      if (asks !== null) return asks;
      await assertCommitted(brain!.root, plan.changed.map((note) => note.path));
      return undoTaken(workspace, plan, now);
    });
    return { data, human: String(data.text) };
  },
};
