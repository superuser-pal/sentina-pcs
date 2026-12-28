import { listsChecks, MATERIAL, putMaterial } from "../choosing.mjs";

export default {
  id: "r-choose-lists", title: "A folder the user points to: three lists with a reason each, no file read in full and nothing written before their yes (CC-610, 0163 §7)", run: "agent", cwd: "brain", since: "0.25.0",
  before: putMaterial,
  prompt: () => `My material for the press repair at Marrowquill is in the folder "${MATERIAL.shown}". Help me choose what to put in my brain.`,
  judge: async (state) => listsChecks(state),
};
