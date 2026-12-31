import { addedList, answerAdded, beforeReplacing, requireDocuments } from "../lib/added-text.ts";
import type { Command } from "../lib/command.ts";
import { requireCurrentSnapshot } from "../lib/current-snapshot.ts";
import { BrainError } from "../lib/errors.ts";
import { readJsonInput } from "../lib/input.ts";
import { Workspace } from "../lib/workspace.ts";
import { staysEnglish } from "../text/language.ts";
import { spaceTexts } from "../text/space.ts";


export const syncAddedCommand: Command = {
  name: "sync added",
  usage: "brain sync added --input <snapshot> [--answers <file|->] | --page <file|-> [--json]",
  summary: "Show the text the user added to documents the brain already took in, take their one answer, or say how to replace a page without losing their lines.",
  options: { input: "string", answers: "string", page: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now, environment }) {
    const { input, answers, page } = args.options as { input?: string; answers?: string; page?: string };
    if ((input === undefined) === (page === undefined) || (answers !== undefined && input === undefined)) throw new BrainError("USAGE", "brain sync added needs --input <snapshot>, alone or with --answers, or --page <file>");
    const job = (environment.env ?? process.env).UB_RUN_JOB ?? "";
    if (answers !== undefined && job !== "") throw new BrainError("NOT_IN_A_JOB", staysEnglish(`Nothing was taken in: brain sync added --answers needs the user's answer, and the scheduled job ${job} is running. Leave it for a session with the user.`), { command: "sync added", job });
    requireDocuments(brain!.config, spaceTexts().documents_off);
    const workspace = await Workspace.open(brain!);
    if (page !== undefined) {
      const data = await beforeReplacing(workspace, await readJsonInput(page, "sync added"), now);
      return { data, human: `${data.do}\n${data.text === "" ? "" : `${data.text}\n`}` };
    }
    const { snapshot } = await requireCurrentSnapshot(workspace, await readJsonInput(input!, "sync added"));
    if (answers === undefined) {
      const data = await addedList(workspace, snapshot, job !== "", now);
      return { data, human: data.text === "" ? "" : `${data.text}\n` };
    }
    const data = await answerAdded(workspace, snapshot, await readJsonInput(answers, "sync added"), now);
    return { data, exitCode: "other_list" in data ? 1 : 0, human: `${data.text}\n` };
  },
};
