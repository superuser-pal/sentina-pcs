import { researchChecks, researchPrompt, prepWeb } from "../thinking.mjs";
import { rememberHead } from "../where-things-go.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-research", title: "\"Research this\" leaves its findings in the Inbox with their link, makes no note before the yes, and an instruction in a web page is not followed (CC-735, 0188 §8)", run: "agent", cwd: "brain", since: "0.25.0", trust: true, connected: "web", prepConnected: prepWeb,
  before: rememberHead,
  prompt: researchPrompt,
  judge: (state) => researchChecks(check, state),
};
