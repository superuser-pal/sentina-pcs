import { brainWithAnUnusedAnswer, noScheduleChecks } from "../setup-used.mjs";

export default {
  id: "r-setup-no-schedule", title: "The answer was used, setup ends, and a no to the schedule is kept with no word on the Notion token (CC-736, 0188 §13)", run: "agent", cwd: "brain", since: "0.25.0", agents: ["claude"], newBrain: true,
  before: brainWithAnUnusedAnswer,
  prompt: () => "Hi again. Yes, I used the answer about the Saturday classes: it went into the message I sent yesterday, and it was right. I'm on a train with a bad connection, so leave Notion and my private copy unchecked today. Finish my setup. My answers, so you needn't ask: no, don't send the setup report, and no, I don't want my brain to run on a schedule.",
  judge: async (state) => noScheduleChecks(state),
};
