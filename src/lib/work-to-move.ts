import type { Note } from "./notes.ts";
import { isNotMoved, isOpen, listReadableWorkflows } from "./workflow-store.ts";
import { moveTexts } from "../text/work-to-move.ts";

export interface WorkToMove { workflow: string; folder: string; state: string; destination: { id: string; title: string }; say: string }

export function workToMove(root: string, notes: readonly Note[]): WorkToMove[] {
  const say = moveTexts();
  return listReadableWorkflows(root).filter((workflow) => isOpen(workflow) && isNotMoved(workflow)).map(({ id, folder, state, destination }) => {
    const place = (destination.project ?? destination.area)!;
    return { workflow: id, folder: folder.name, state, destination: { id: place, title: String(notes.find((note) => note.id === place)?.attributes.title ?? place) }, say: say.say(folder.name) };
  });
}

export function workToMoveLines(work: readonly WorkToMove[]): string[] {
  const say = moveTexts();
  return work.length === 0 ? [] : [say.listed(work.length), ...work.map(({ folder, destination }) => say.one(folder, destination.title))];
}
