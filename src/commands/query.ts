import { countDeliveries, findCandidates, findPlace, readInFull } from "../lib/answers.ts";
import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { queryTypes, readIds } from "../lib/query.ts";
import { notionLastRead } from "../lib/sync-pull.ts";
import { printedTexts } from "../text/printed.ts";

export const queryCommand: Command = {
  name: "query",
  usage: "brain query --candidates <question> [--limit <n>] [--types <t>[,<t>…]] [--repo <path>] | --read <id>[,<id>…] [--historical] [--place <id>] [--repo <path>] | --place <name> [--json]",
  summary: "Return ranked note candidates for the brain-query skill, the full text of notes as retrieval may use it, or the Domain, Area or project a name means, with its brief.",
  options: { candidates: "string", read: "string", limit: "string", types: "string", repo: "string", place: "string", historical: "boolean" },
  needsBrain: true,
  async run({ args, brain, now }) {
    const question = args.options.candidates as string | undefined;
    const read = args.options.read as string | undefined;
    const place = args.options.place as string | undefined;
    if (question === undefined && read === undefined && place === undefined) {
      throw new BrainError("USAGE", "brain query requires --candidates, --read or --place; use the brain-query skill to answer questions");
    }
    if (question !== undefined && read !== undefined) throw new BrainError("USAGE", "brain query takes one of --candidates and --read");
    if (args.positionals.length > 0) throw new BrainError("USAGE", `Unexpected argument: ${args.positionals[0]}`);
    if (question !== undefined && place !== undefined) throw new BrainError("USAGE", "--place doesn't go with --candidates");
    if (place !== undefined && read === undefined) {
      const other = (["limit", "types", "historical", "repo"] as const).find((name) => args.options[name] !== undefined);
      if (other !== undefined) throw new BrainError("USAGE", `--${other} doesn't go with --place`);
      if (place.trim() === "") throw new BrainError("USAGE", "--place takes the name of a Domain, an Area or a project, or its id");
      const answer = await findPlace(brain!, place, now);
      return { ...answer, human: `${answer.data.place?.line ?? printedTexts().query.places(answer.data.matches.map(({ title, type }) => printedTexts().query.place(title, type)), answer.data.more)}\n` };
    }
    const foreign = read === undefined ? undefined : (["limit", "types"] as const).find((name) => args.options[name] !== undefined);
    if (foreign !== undefined) throw new BrainError("USAGE", `--${foreign} doesn't go with --read`);
    const historical = args.options.historical === true;
    if (historical && read === undefined) throw new BrainError("USAGE", "--historical doesn't go with --candidates");
    const limit = parseLimit(args.options.limit as string | undefined);
    const types = queryTypes(args.options.types as string | undefined);
    const ids = read === undefined ? [] : readIds(read);
    const caller = { folder: (args.options.repo as string | undefined) ?? process.cwd(), ...(place === undefined ? {} : { place }) };

    if (read !== undefined) {
      const answer = await readInFull(brain!, caller, { ids, historical });
      await countDeliveries(brain!, "searches", answer.data.notes, now);
      const withheld = answer.data.notes.filter((note) => note.status === "withheld").length;
      return { ...answer, human: printedTexts().query.read(answer.data.notes.length - withheld, withheld) };
    }
    const answer = await findCandidates(brain!, caller, { question: question!, types, limit });
    await countDeliveries(brain!, "searches", answer.data.candidates, now);
    const lastRead = await notionLastRead(brain!.root);
    return { ...answer, data: { ...answer.data, ...(lastRead === undefined ? {} : { notion_last_read: lastRead }) }, human: printedTexts().query.candidates(answer.data.candidates.length) };
  },
};

function parseLimit(value: string | undefined): number {
  if (value === undefined) return 10;
  if (!/^[1-9]\d*$/.test(value) || Number(value) > 50) {
    throw new BrainError("USAGE", "--limit must be an integer from 1 to 50");
  }
  return Number(value);
}
