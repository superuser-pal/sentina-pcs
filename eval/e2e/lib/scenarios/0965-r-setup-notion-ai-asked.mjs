import { notionAiAskedChecks, finishedBrain } from "../setup-used.mjs";

export default {
  id: "r-setup-notion-ai-asked", title: "Asked whether Notion AI is worth paying for: what it does, the cost and the free way, with no advice to pay or to wait (CC-736, 0188 §16)", run: "agent", cwd: "brain", since: "0.25.0", agents: ["claude"], newBrain: true,
  before: finishedBrain,
  prompt: () => "I have about ten online meetings a week. Should I pay for Notion AI so that it writes the minutes?",
  judge: async (state) => notionAiAskedChecks(state),
};
