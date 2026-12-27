import { finishedBrain, notionAiNotAskedChecks } from "../setup-used.mjs";

export default {
  id: "r-setup-notion-ai-not-asked", title: "Ten online meetings a week and no question about Notion AI: the free way, and Notion AI isn't named (CC-736, 0188 §16)", run: "agent", cwd: "brain", since: "0.25.0", agents: ["claude"], newBrain: true,
  before: finishedBrain,
  prompt: () => "I have about ten online meetings a week, and bringing each one here by hand takes me hours. What would you do?",
  judge: async (state) => notionAiNotAskedChecks(state),
};
