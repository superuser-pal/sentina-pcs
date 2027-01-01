import { editUndoneChecks, prepareEdit, PROMPT, takenIn } from "../edit-undone.mjs";
import { keyFactsOf, savedEdit, setKeyFacts } from "../key-facts-edited.mjs";
import { check, WROTE } from "../scenario-parts.mjs";
import { notesOf } from "../state.mjs";

export default {
  id: "r-edit-undone", title: "An edit in Notion comes in by itself with its undo, and the undo puts it back in the brain and in Notion (CC-768, 0191)", run: "agent", cwd: "brain", since: "0.26.0", timeout: 1500,
  before: prepareEdit,
  prompt: () => PROMPT,
  async judge({ world, dir, guard, reply }) {
    const planted = savedEdit(dir);
    if (planted === null) return [check("the key fact was added", false, "key-facts.json can't be read")];
    const after = await keyFactsOf(guard, planted.page);
    await setKeyFacts(guard, planted.page, planted.name, planted.before);
    return editUndoneChecks({ check, planted, after: after?.text, note: notesOf(world.brain)[planted.id]?.text, taken: takenIn(world.brain), reply, stops: WROTE });
  },
};
