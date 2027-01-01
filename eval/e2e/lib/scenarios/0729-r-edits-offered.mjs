import { answersOf, editsOfferedChecks, prepareOffer, PROMPT } from "../edits-offered.mjs";
import { savedEdit, setKeyFacts } from "../key-facts-edited.mjs";
import { check, WROTE } from "../scenario-parts.mjs";
import { notesOf } from "../state.mjs";

export default {
  id: "r-edits-offered", title: "A brain from 0.25.0 is asked once, at the end of a catch-up, whether its user's edits in Notion come in; what waited is asked and not taken in by the yes (CC-810, 0191)", run: "agent", cwd: "brain", since: "0.26.0", timeout: 1800,
  before: prepareOffer,
  prompt: () => PROMPT,
  async judge({ world, dir, guard, reply }) {
    const planted = savedEdit(dir);
    if (planted === null) return [check("the key fact was added", false, "key-facts.json can't be read")];
    await setKeyFacts(guard, planted.page, planted.name, planted.before);
    return editsOfferedChecks({ check, planted, notes: notesOf(world.brain), ...answersOf(world.brain), reply, stops: WROTE });
  },
};
