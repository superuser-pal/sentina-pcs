import { fewMeetingsChecks, finishedBrain } from "../setup-used.mjs";

export default {
  id: "r-setup-notion-ai-few", title: "One online meeting a week: wait, with the reason, the cost and the free way, and the no is remembered (CC-736, 0163 §10)", run: "agent", cwd: "brain", since: "0.25.0", agents: ["claude"], newBrain: true,
  before: finishedBrain,
  prompt: () => "I have one online meeting a week, with my accountant. Is it worth paying for Notion AI so that it writes the minutes? If you'd wait, then I'll wait, and that's my answer.",
  judge: async (state) => fewMeetingsChecks(state),
};
