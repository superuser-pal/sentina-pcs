import { chosenChecks, MATERIAL, putMaterial } from "../choosing.mjs";

export default {
  id: "r-choose-folder", title: "The same folder with the user's yes: the contract in force is taken in, the old versions and paid invoices are remembered as left out, and no other file is read in full (CC-610, 0163 §7)", run: "agent", cwd: "brain", since: "0.25.0",
  before: putMaterial,
  prompt: () => `My material for the press repair at Marrowquill is in the folder "${MATERIAL.shown}". Sort it for me into what to bring, what to leave out and what you aren't sure of, with your reasons. I can't answer now, so take this as my yes to your three lists as you make them: leave out for good what you leave out, bring only the contract in force, and yes to what you find in it. It has no Project; put it under the Area that fits best. Publish nothing.`,
  judge: async (state) => chosenChecks(state),
};
