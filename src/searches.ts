import { queryCommand } from "./commands/query.ts";
import { recallCommand } from "./commands/recall.ts";
import { runCommand } from "./lib/command.ts";

export const SEARCHES = [queryCommand, recallCommand] as const;

export async function runSearch([name, ...rest]: readonly string[]): Promise<number> {
  return runCommand(SEARCHES.find((command) => command.name === name)!, rest, process);
}
