import { grillingChecks, grillingPrompt } from "../thinking.mjs";
import { rememberHead } from "../where-things-go.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-grilling", title: "\"Grill me on the Harbor launch\" says what the notes settle and cites it, then asks one question that no note answers, and writes nothing (CC-735, 0188 §8)", run: "agent", cwd: "brain", since: "0.25.0",
  before: rememberHead,
  prompt: grillingPrompt,
  judge: (state) => grillingChecks(check, state),
};
