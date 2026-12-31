import { addedList, answerAdded, askableNotes, beforeReplacing, requireDocuments } from "../lib/added-text.ts";
import { withTextsRead } from "../lib/added-read.ts";
import type { Command } from "../lib/command.ts";
import { requireCurrentSnapshot } from "../lib/current-snapshot.ts";
import { BrainError } from "../lib/errors.ts";
import { readJsonInput } from "../lib/input.ts";
import { NOTION_PACE, Reader } from "../lib/notion-read.ts";
import { notionAccess, notionCall } from "../lib/notion-token.ts";
import { sendInEnglish } from "../lib/space-names.ts";
import { Workspace } from "../lib/workspace.ts";
import { staysEnglish } from "../text/language.ts";
import { spaceTexts } from "../text/space.ts";

export const syncAddedCommand: Command = {
  name: "sync added",
  usage: "brain sync added --input <snapshot> [--answers <file|-> | --gone <page id>…] | --page <file|-> [--json]",
  summary: "Show the text the user added to documents the brain already took in, take their one answer, or say how to replace a page without losing their lines.",
  options: { input: "string", answers: "string", page: "string", gone: "list" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now, environment }) {
    const { input, answers, page, gone = [] } = args.options as { input?: string; answers?: string; page?: string; gone?: string[] };
    if ((input === undefined) === (page === undefined) || (answers !== undefined && input === undefined) || (gone.length > 0 && (input === undefined || answers !== undefined))) throw new BrainError("USAGE", "brain sync added needs --input <snapshot>, alone, with --gone or with --answers, or --page <file>");
    const job = (environment.env ?? process.env).UB_RUN_JOB ?? "";
    if (answers !== undefined && job !== "") throw new BrainError("NOT_IN_A_JOB", staysEnglish(`Nothing was taken in: brain sync added --answers needs the user's answer, and the scheduled job ${job} is running. Leave it for a session with the user.`), { command: "sync added", job });
    requireDocuments(brain!.config, spaceTexts().documents_off);
    const workspace = await Workspace.open(brain!);
    if (page !== undefined) {
      const data = await beforeReplacing(workspace, await readJsonInput(page, "sync added"), now);
      return { data, human: `${data.do}\n${data.text === "" ? "" : `${data.text}\n`}` };
    }
    const { snapshot: pulled, bound } = await requireCurrentSnapshot(workspace, await readJsonInput(input!, "sync added"));
    const access = job === "" ? await notionAccess(brain!.root, brain!.config, environment.secureStore, environment.env ?? process.env) : null;
    const reader = access?.path === "program" ? new Reader(sendInEnglish(async (method, path, body) => notionCall(brain!.root, access, method, path, body), brain!.config), environment.notionPace ?? NOTION_PACE) : null;
    const { snapshot, gone: found } = reader === null ? { snapshot: pulled, gone: [] } : await withTextsRead(reader, brain!.config, askableNotes(workspace), pulled, bound.reads.find((read) => read.database === "documents")?.since ?? null);
    if (answers === undefined) {
      const data = await addedList(workspace, snapshot, job !== "", now, [...gone, ...found]);
      return { data, human: data.text === "" ? "" : `${data.text}\n` };
    }
    const data = await answerAdded(workspace, snapshot, await readJsonInput(answers, "sync added"), now);
    return { data, exitCode: "other_list" in data ? 1 : 0, human: `${data.text}\n` };
  },
};
