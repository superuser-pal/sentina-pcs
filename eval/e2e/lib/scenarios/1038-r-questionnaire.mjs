import { questionnaireChecks, questionnairePrompt } from "../thinking.mjs";
import { rememberHead } from "../where-things-go.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-questionnaire", title: "\"What do I need to ask Rafael?\" gives a text to send with what the notes leave open and without what they answer, and sends and writes nothing (CC-735, 0188 §8)", run: "agent", cwd: "brain", since: "0.25.0",
  before: rememberHead,
  prompt: questionnairePrompt,
  judge: (state) => questionnaireChecks(check, state),
};
