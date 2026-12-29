import { mapThenAnswerChecks, newBrain, TOLD } from "../setup-map.mjs";

export default {
  id: "r-setup-map-told", title: "A new user tells their work as they would say it: one map, saved with one yes, its people reviewed, and the next step is Notion; a new chat takes setup up there and answers from that map (CC-611, CC-745, 0163 §5, §9)", run: "agent", cwd: "brain", since: "0.25.0", agents: ["claude"], newBrain: true,
  before: newBrain,
  prompt: () => `${TOLD.text} I'm about to lose my signal, so if you make a list of this, take this as my yes to it as you read it. Show it to me anyway. English is fine for everything. Stop once it's saved: Notion and the rest another day.`,
  then: () => TOLD.question,
  judge: async (state) => mapThenAnswerChecks(state),
};
