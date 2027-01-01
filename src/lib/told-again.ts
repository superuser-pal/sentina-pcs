import type { Brain } from "./brain.ts";
import { takenAgain, titleOrNull, undoneAgain } from "./first-list.ts";
import { citeLabel } from "./suppressions.ts";
import { editsAgain } from "./taken-edits.ts";
import { readTakenIn } from "./taken-in.ts";
import { exclusionsMark, keepForLater, withLeftAlone, type Finished, type Said, type Told } from "./unfinished-take.ts";
import { Workspace } from "./workspace.ts";
import { firstListTexts } from "../text/first-list.ts";

export async function toldAgain(brain: Brain, finished: Finished): Promise<Finished | null> {
  try {
    const mark = exclusionsMark(brain.root);
    if ([finished, ...(finished.earlier ?? [])].every(({ exclusions }) => exclusions === mark)) return finished;
    const workspace = await Workspace.open(brain);
    const again = (said: Said): Said => (said.exclusions === mark ? said : { ...said, exclusions: mark, data: dataAgain(workspace, said) });
    const { earlier, ...last } = finished;
    const made: Finished = { ...again(last), ...(earlier === undefined ? {} : { earlier: earlier.map(again) }) };
    await keepForLater(brain.root, made);
    return made;
  } catch {
    return null;
  }
}

function dataAgain(workspace: Workspace, { command, n, data, left_alone: paths = [] }: Said): Told {
  const title = titleOrNull(workspace);
  const named = (path: string): string => { const note = workspace.notes.find((one) => one.path === path); return note !== undefined && title(note) === null ? citeLabel(note) : path; };
  const made = command === "take" ? takenAgain(workspace, data) : ofEntry(workspace, n, data);
  return { ...made, text: withLeftAlone(made.text, paths.map(named)) };
}

function ofEntry(workspace: Workspace, n: number | null, data: Told): Told {
  const entry = readTakenIn(workspace.root)?.taken.find((one) => one.n === n);
  if (entry === undefined) return { ...data, text: `${firstListTexts().no_entry(Number(n))}\n` };
  return entry.edits === undefined && entry.lifecycle === undefined ? undoneAgain(workspace, entry, data) : editsAgain(workspace, entry, data);
}
