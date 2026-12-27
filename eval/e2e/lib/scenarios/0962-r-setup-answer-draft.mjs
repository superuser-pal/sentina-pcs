import { answerDraftChecks, brainThatSaidNoToNotionAi } from "../setup-used.mjs";

export default {
  id: "r-setup-answer-draft", title: "A cited answer goes into an email the user takes: a draft in the chat, nothing sent, setup finished, and Notion AI not raised again after a no (CC-736, 0163 §8 and §10)", run: "agent", cwd: "brain", since: "0.25.0", agents: ["claude"], newBrain: true,
  before: brainThatSaidNoToNotionAi,
  prompt: () => "I'm on a train with a bad connection and a day full of online meetings, so leave Notion and my private copy unchecked today. My question about the Saturday classes: when is the first one, and what does a place cost? I need it for a short email to Robin Vale, so write it for me too. If it has the date and the price, it's good as it is and I'll send it myself. Tell me where that leaves my setup, and leave everything after it for another day.",
  judge: async (state) => answerDraftChecks(state),
};
