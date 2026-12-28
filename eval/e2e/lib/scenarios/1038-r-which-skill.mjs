import { whichSkillChecks, whichSkillPrompt } from "../thinking.mjs";
import { rememberHead } from "../where-things-go.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-which-skill", title: "The four skills' phrases start them in English and Spanish, and a plain question still starts brain-query (CC-735, 0181 §6)", run: "agent", cwd: "brain", since: "0.25.0",
  before: rememberHead,
  prompt: whichSkillPrompt,
  judge: (state) => whichSkillChecks(check, state),
};
