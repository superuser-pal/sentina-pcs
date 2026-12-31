import type { Brain } from "../lib/brain.ts";
import type { Command, CommandResult } from "../lib/command.ts";
import { editsSwitch } from "../lib/edits-switch.ts";
import { BrainError } from "../lib/errors.ts";
import { atomicWriteFile } from "../lib/fs-safe.ts";
import { isRecord } from "../lib/input.ts";
import { editsQuestion, questionText } from "../lib/notion-edits.ts";
import { withRecordsLock } from "../lib/records-lock.ts";
import { PULL_LIMIT_MS, readPull } from "../lib/sync-pull.ts";
import { withQueue } from "../lib/taken-edits.ts";
import { readTakenIn, TAKEN_IN_PATH } from "../lib/taken-in.ts";
import { Workspace } from "../lib/workspace.ts";
import { notionEditsTexts } from "../text/notion-edits.ts";

export const syncEditsCommand: Command = {
  name: "sync edits",
  usage: "brain sync edits [--all] [--json]",
  summary: "Show the question about what you changed in Notion and the brain hasn't taken in. Writes nothing.",
  options: { all: "boolean" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain }) {
    const edits = await editsSwitch(brain!);
    const question = editsQuestion(await Workspace.open(brain!), args.options.all === true, edits);
    return { data: { ...edits, ...question }, human: `${questionText(question) || notionEditsTexts().nothing}\n` };
  },
};

async function answered({ root, config }: Brain, answer: { edits: boolean; onlyMe?: true }): Promise<CommandResult> {
  const next = structuredClone(config);
  next.settings = { ...(isRecord(next.settings) ? next.settings : {}), notion_edits: answer.edits };
  if (answer.onlyMe === true) next.notion = { ...(isRecord(next.notion) ? next.notion : {}), shared: false };
  await atomicWriteFile(root, "brain.json", `${JSON.stringify(next, null, 2)}\n`);
  const edits = await editsSwitch({ root, config: next });
  const { turned } = notionEditsTexts();
  const text = edits.on ? turned.ON : turned[edits.why === null || edits.why === "NOT_ANSWERED" ? "OFF" : edits.why];
  return { data: { ...edits, text }, human: `${text}\n` };
}

async function everyEditIsAQuestion(root: string, now: Date): Promise<boolean> {
  const pulled = await readPull(root);
  if (pulled.state !== "read" || now.getTime() - Date.parse(pulled.pull.snapshot.read_from) > PULL_LIMIT_MS) return false;
  const last = pulled.pull.plans.at(-1);
  return last !== undefined && last.finished !== null && Object.entries(last.items).every(([key, { result }]) => !key.startsWith("corrections/") || (result !== "failed" && result !== "skipped"));
}

export const syncEditsOnCommand: Command = {
  name: "sync edits on",
  usage: "brain sync edits on [--only-me] [--json]",
  summary: "Take in what you change in Notion, listed with an undo, while only you edit your space and there is a working backup.",
  options: { "only-me": "boolean" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    if (!(await editsSwitch(brain!)).on && !(await everyEditIsAQuestion(brain!.root, now))) throw new BrainError("PULL_FIRST", notionEditsTexts().pull_first);
    return answered(brain!, { edits: true, ...(args.options["only-me"] === true ? { onlyMe: true } : {}) });
  },
};

export const syncEditsOffCommand: Command = {
  name: "sync edits off",
  usage: "brain sync edits off [--json]",
  summary: "Ask before taking in anything you change in Notion.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run({ brain }) {
    const { root } = brain!;
    await withRecordsLock(root, TAKEN_IN_PATH, async () => {
      const content = withQueue(readTakenIn(root), []);
      if (content !== null) await atomicWriteFile(root, TAKEN_IN_PATH, content);
    });
    return answered(brain!, { edits: false });
  },
};
