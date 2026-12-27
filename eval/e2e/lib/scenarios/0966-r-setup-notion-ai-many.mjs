import { finishedBrain, manyMeetingsChecks } from "../setup-used.mjs";

export default {
  id: "r-setup-notion-ai-many", title: "Ten online meetings a week: try it for a month, with the reason, the cost and the free way, and nothing recorded before the user answers (CC-736, 0163 §10)", run: "agent", cwd: "brain", since: "0.25.0", agents: ["claude"], newBrain: true,
  before: finishedBrain,
  prompt: () => "I have about ten online meetings a week, and bringing each one here by hand takes me hours. What would you do?",
  judge: async (state) => manyMeetingsChecks(state),
};
