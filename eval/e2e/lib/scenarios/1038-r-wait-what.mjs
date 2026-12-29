import { waitWhatChecks, waitWhatPrompt } from "../thinking.mjs";
import { rememberHead } from "../where-things-go.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-wait-what", title: "\"Wait, what?\" gives the last answer again, shorter and with the same facts and choices, and writes nothing (CC-735, 0188 §8)", run: "agent", cwd: "brain", since: "0.25.0",
  before: rememberHead,
  prompt: waitWhatPrompt,
  judge: (state) => waitWhatChecks(check, state),
};
