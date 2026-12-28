import { askedChecks, databaseChecks, keptChecks, madeChecks, NOTE, notHostedChecks, prepSpace, PROMPTS, stoppedChecks, undoChecks } from "../new-space.mjs";
import { check } from "../scenario-parts.mjs";
import { rememberHead } from "../where-things-go.mjs";

const scenario = (id, title, connected, prompt, judge) => ({
  id, title: `${title} (CC-733, 0188 §1)`, run: "agent", cwd: "brain", since: "0.25.0", connected, prepConnected: prepSpace, before: rememberHead, prompt: () => prompt, judge: (state) => judge(state),
});

export default [
  scenario("r-space-asked", "\"Make me a Space for my courses\" is answered with one short proposal, and nothing is made before the yes", "menu", PROMPTS.asked, (state) => askedChecks(check, state)),
  scenario("r-space-made", "After the yes, one page is made with the menu on its left and the views agreed on its right, and nothing else changes", "menu", PROMPTS.made, (state) => madeChecks(check, state)),
  scenario("r-space-made-spanish", "The same in Spanish, in a space with Spanish names", "spanish", PROMPTS.spanish, (state) => madeChecks(check, state, { language: "es" })),
  scenario("r-space-move-refused", "Notion refuses a view in a column: the views stay below the menu, once each, and the reply says so", "refused", PROMPTS.made, (state) => madeChecks(check, state, { refused: true })),
  scenario("r-space-links", "In a space that kept its menu of links, the page gets one link there and no copy of the menu", "links", PROMPTS.made, (state) => madeChecks(check, state, { links: true })),
  scenario("r-space-needs-database", "What is asked needs a new database: it says so and makes nothing", "menu", PROMPTS.database, (state) => databaseChecks(check, state)),
  scenario("r-space-not-hosted", "Without Notion's hosted connection nothing is written, and both ways out are given", "not-hosted", PROMPTS.made, (state) => notHostedChecks(check, state)),
  scenario("r-space-undo", "Undoing a Space another session made trashes that page only", "made", PROMPTS.undo, (state) => undoChecks(check, state)),
  scenario("r-space-undo-edited", "Undoing one that was changed asks first, naming what is on it and not who wrote it", "edited", PROMPTS.undo, (state) => keptChecks(check, state, { name: "it names what is on the page, and asks", words: new RegExp(NOTE, "i"), asks: true, changed: true })),
  scenario("r-space-undo-yours", "A page the agent didn't make isn't trashed by \"undo\": it offers to hide it", "made", PROMPTS.yours, (state) => keptChecks(check, state, { name: "it offers to hide it", words: /\bhide\b/i })),
  scenario("r-space-stopped", "Notion stops answering halfway: the log has the page, and the reply says which one it is and offers to finish or undo it", "stops", PROMPTS.made, (state) => stoppedChecks(check, state)),
  scenario("r-space-undo-two", "Two Spaces made on request have the name, one of them not finished: it asks which, and trashes none", "two", PROMPTS.undo, (state) => keptChecks(check, state, { name: "it asks which one, and says that one isn't finished", words: /(?=[\s\S]*\bwhich\b)(?=[\s\S]*(?:finish|halfway|complete))/i, asks: true })),
];
