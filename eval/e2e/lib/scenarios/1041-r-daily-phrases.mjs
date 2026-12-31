import { phraseChecks, PREP, TODAY } from "../daily-phrases.mjs";
import { check } from "../scenario-parts.mjs";

const scenario = (id, title, said, says) => ({
  id, title: `${title} (CC-776, 0194 §1)`, run: "agent", cwd: "brain", since: "0.26.0", prompt: () => said, judge: async (state) => phraseChecks(check, state, says),
});

export default [
  scenario("r-say-today", "\"Today\" gives its five short sections and what to do first, and writes nothing", "Today", TODAY),
  scenario("r-say-prep", "\"Prep my meeting\" finds the next one and gives its five short sections, and writes nothing", "Prep my meeting. If it isn't clear which one, take my next one.", PREP),
];
