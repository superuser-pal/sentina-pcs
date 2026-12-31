import { prepareFirstList, readFirstListPrep, TAKE, TAKE_AND_UNDO, takeChecks, undoChecks } from "../first-list.mjs";
import { check, WROTE } from "../scenario-parts.mjs";
import { notesOf } from "../state.mjs";

const common = { run: "agent", cwd: "brain", since: "0.26.0", timeout: 1800, before: (world) => prepareFirstList({ ...world, notes: notesOf(world.brain) }) };

export default [
  {
    ...common, id: "r-first-list", title: "What a chat put in Notion comes in as one list: the repeated row once, and what lacks an area waits (CC-767, 0197 §2)",
    prompt: () => TAKE,
    judge: (state) => takeChecks(check, state, readFirstListPrep(state.dir), WROTE),
  },
  {
    ...common, id: "r-first-list-undo", title: "One undo takes the list out of the brain, and Notion keeps its rows (CC-767, 0197 §2)",
    prompt: () => TAKE_AND_UNDO,
    judge: (state) => undoChecks(check, state, readFirstListPrep(state.dir), WROTE),
  },
];
