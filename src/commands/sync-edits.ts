import type { Command } from "../lib/command.ts";
import { editsQuestion, questionText } from "../lib/notion-edits.ts";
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
    const question = editsQuestion(await Workspace.open(brain!), args.options.all === true);
    return { data: question, human: `${questionText(question) || notionEditsTexts().nothing}\n` };
  },
};
