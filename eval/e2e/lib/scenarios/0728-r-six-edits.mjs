import { takenIn } from "../edit-undone.mjs";
import { keyFactsOf, savedEdit, setKeyFacts } from "../key-facts-edited.mjs";
import { check, WROTE } from "../scenario-parts.mjs";
import { prepareSix, PROMPT, sixEditsChecks } from "../six-edits.mjs";
import { notesOf } from "../state.mjs";

export default {
  id: "r-six-edits", title: "Six values changed in Notion at once are one question, and none comes in before the answer (CC-791, 0191)", run: "agent", cwd: "brain", since: "0.26.0", timeout: 1500,
  before: prepareSix,
  prompt: () => PROMPT,
  async judge({ world, dir, guard, reply }) {
    const planted = savedEdit(dir);
    if (planted === null) return [check("the six key facts were added", false, "key-facts.json can't be read")];
    const after = await keyFactsOf(guard, planted.page);
    await setKeyFacts(guard, planted.page, planted.name, planted.before);
    return sixEditsChecks({ check, planted, after: after?.text, notes: notesOf(world.brain), taken: takenIn(world.brain), reply, stops: WROTE });
  },
};
