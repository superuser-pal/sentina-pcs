import { notionAiAskedChecks, finishedBrain } from "../setup-used.mjs";

export default {
  id: "r-setup-notion-ai-asked", title: "Asked whether Notion AI is worth paying for: the brain doesn't use it, with no price from memory and no advice (CC-736, CC-776, 0194 §1)", run: "agent", cwd: "brain", since: "0.25.0", agents: ["claude"], newBrain: true,
  before: finishedBrain,
  prompt: () => "I have about ten online meetings a week. Should I pay for Notion AI so that it writes the minutes?",
  judge: async (state) => notionAiAskedChecks(state),
};
