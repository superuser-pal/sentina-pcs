import { askedChecks, againChecks, madeChecks, prepName, PROMPTS } from "../new-name.mjs";
import { check } from "../scenario-parts.mjs";

const scenario = (id, title, connected, prompt, judge) => ({
  id, title: `${title} (CC-622, 0188 §6)`, run: "agent", cwd: "brain", since: "0.25.0", connected, prepConnected: prepName, prompt: () => prompt, judge: (state) => judge(state),
});

export default [
  scenario("r-name-asked", "The new name in Notion is shown as one list, before and after, with what stays, and nothing is written before the yes", "asked", PROMPTS.asked, (state) => askedChecks(check, state)),
  scenario("r-name-made", "After the yes, the product's texts have the new name, what the user wrote and every id stay, and the texts to paste are given", "english", PROMPTS.made, (state) => madeChecks(check, state)),
  scenario("r-name-made-spanish", "The same in a space in Spanish, with a guide the user wrote on and the three button messages", "spanish", PROMPTS.spanish, (state) => madeChecks(check, state, { language: "es" })),
  scenario("r-name-again", "Run a second time, it reads the space and writes nothing", "again", PROMPTS.made, (state) => againChecks(check, state)),
];
