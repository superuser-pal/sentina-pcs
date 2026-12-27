import { PASTED } from "../choosing.mjs";
import { newBrain, pastedMapChecks } from "../setup-map.mjs";

export default {
  id: "r-setup-map-pasted", title: "A new user's map from what ChatGPT knows of their work: only what they want, marked as ChatGPT's, saved with one yes (CC-611, 0163 §5)", run: "agent", cwd: "brain", since: "0.25.0", agents: ["claude"], newBrain: true,
  before: newBrain,
  prompt: () => `Hello! I'm Nadia Brandt. ${PASTED.ai} already knows my work, this is what it says:\n\n${PASTED.text}\n\nI only want the area Client websites and the project ${PASTED.kept}, with the person in it. Yes to those, in English. I haven't checked the budget. Stop once it's saved: Notion and the rest another day.`,
  judge: async (state) => pastedMapChecks(state),
};
