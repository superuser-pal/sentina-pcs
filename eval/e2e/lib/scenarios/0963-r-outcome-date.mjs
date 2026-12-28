import { finishedBrain, outcomeChecks } from "../setup-used.mjs";

export default {
  id: "r-outcome-date", title: "The user comes back with what happened: the old date and the new one are shown, the date changes after a yes, and the old value is kept (CC-736, 0163 §8)", run: "agent", cwd: "brain", since: "0.25.0", agents: ["claude"], newBrain: true,
  before: finishedBrain,
  prompt: () => "About the Saturday classes: I wrote to Robin and the kiln needs a repair, so the first class moves to 15 May 2027. Show me what my brain says now beside the new date, and take this as my yes to change it. Leave Notion for another day.",
  judge: async (state) => outcomeChecks(state),
};
