import { brainWithItsMap, ownQuestionChecks } from "../setup-map.mjs";

export default {
  id: "r-setup-own-question", title: "A question of the user's own in the middle of setup is answered first, and setup's next step comes after it (CC-611, 0163 §9)", run: "agent", cwd: "brain", since: "0.25.0", agents: ["claude"], newBrain: true,
  before: brainWithItsMap,
  prompt: () => "Which projects do I have open right now, and what area is each one in?",
  judge: async (state) => ownQuestionChecks(state),
};
