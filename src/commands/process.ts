import type { Command, CommandContext } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { isRecord, readJsonInput } from "../lib/input.ts";
import { plainId } from "../lib/notion-file.ts";
import { NOTION_PACE, Reader } from "../lib/notion-read.ts";
import { notionAccess, notionCall } from "../lib/notion-token.ts";
import { approve, EXCLUDED, excludedPage, readByProgram, readingOf, stateOf, withdraw, type Reading } from "../lib/processes.ts";
import { idIn } from "../lib/space-read.ts";
import { processTexts } from "../text/processes.ts";

function pageNamed({ args }: CommandContext): string {
  const given = args.positionals[0];
  const page = given === undefined ? null : idIn(given);
  if (page === null) throw new BrainError("USAGE", "Name the process's Notion page, by its id or its link");
  return page;
}

async function given(input: string, page: string): Promise<Reading> {
  const value = await readJsonInput(input, "process");
  const wrong = (pointer: string, message: string): never => { throw new BrainError("INPUT_INVALID", `1 problem in input: ${pointer} ${message}`, [{ pointer, message }]); };
  if (!isRecord(value) || !isRecord(value.page) || !isRecord(value.markdown)) return wrong("/", "must be { page, markdown }: Notion's two replies, as they came");
  for (const [name, reply] of [["page", value.page], ["markdown", value.markdown]] as const) if (typeof reply.id !== "string" || plainId(reply.id) !== page) wrong(`/${name}/id`, "isn't the page asked about");
  return readingOf(value.page, value.markdown);
}

async function readNow(context: CommandContext, page: string): Promise<Reading> {
  const { args, brain, environment } = context;
  if (excludedPage(brain!.root, page)) return EXCLUDED;
  const input = args.options.input as string | undefined;
  const access = await notionAccess(brain!.root, brain!.config, environment.secureStore, environment.env ?? process.env);
  if (access.path === "program") {
    if (input !== undefined) throw new BrainError("USAGE", "This brain's program reads the page itself: leave --input out");
    return readByProgram(new Reader(async (method, path, body) => notionCall(brain!.root, access, method, path, body), environment.notionPace ?? NOTION_PACE), page);
  }
  return input === undefined ? { title: "", why: "no_reading" } : given(input, page);
}

const processReadCommand: Command = {
  name: "process read",
  usage: "brain process read <page> [--input <file|->] [--json]",
  summary: "Say whether a process page is as the user approved it, and give the approved text to follow, or what to show and ask. Writes nothing.",
  options: { input: "string" },
  maxPositionals: 1,
  needsBrain: true,
  async run(context) {
    const page = pageNamed(context);
    const data = stateOf(context.brain!.root, page, await readNow(context, page));
    return { data, human: `${data.says}\n` };
  },
};

const processApproveCommand: Command = {
  name: "process approve",
  usage: "brain process approve <page> --seen <print> --statement \"<words>\" [--input <file|->] [--json]",
  summary: "Keep the text of a process the user approved in the session, as it was shown to them. Refuses when the page changed since.",
  options: { seen: "string", statement: "string", input: "string" },
  maxPositionals: 1,
  needsBrain: true,
  async run(context) {
    const page = pageNamed(context);
    const { seen, statement } = context.args.options as { seen?: string; statement?: string };
    if (seen === undefined || statement === undefined) throw new BrainError("USAGE", "brain process approve needs --seen, the print of the text that was shown, and --statement, the user's words");
    const { title, approved } = await approve(context.brain!.root, page, await readNow(context, page), seen, statement, context.now);
    return { data: { page, title, approved_at: approved.at }, human: processTexts().approved(title) };
  },
};

const processWithdrawCommand: Command = {
  name: "process withdraw",
  usage: "brain process withdraw <page> [--json]",
  summary: "Take away the approval of a process, when the user says so. Changes nothing in Notion.",
  options: {},
  maxPositionals: 1,
  needsBrain: true,
  async run(context) {
    const page = pageNamed(context);
    const copy = await withdraw(context.brain!.root, page, context.now);
    return { data: { page, withdrawn: copy !== null }, human: copy === null ? processTexts().none : processTexts().withdrawn(copy.title) };
  },
};

export const processCommands = [processReadCommand, processApproveCommand, processWithdrawCommand];
