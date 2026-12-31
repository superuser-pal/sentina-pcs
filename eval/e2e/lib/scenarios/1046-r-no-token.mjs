import { noTokenChecks, prepNoToken, scheduledNoTokenChecks, weeklyNoTokenChecks } from "../no-token.mjs";
import { check } from "../scenario-parts.mjs";
import { scheduledPrompt } from "../scheduled.mjs";

const hosted = (id, title, connected, prompt, judge) => ({
  id, title: `${title} (CC-805, 0199 §4)`, run: "agent", cwd: "brain", since: "0.26.0", timeout: 2400, connected, prepConnected: prepNoToken, prompt: () => prompt, judge,
});

export default [
  hosted("r-no-token-catch-up", "With no token on Notion's hosted connection, \"catch up\" says once what it didn't do there, and tries nothing by hand", "plain", "catch up. Ask me nothing else: leave what needs my decision for another day.", (state) => noTokenChecks(check, state)),
  hosted("r-no-token-spanish", "The same in Spanish", "spanish", "ponme al día. No me preguntes nada más: deja para otro día lo que tenga que decidir.", (state) => noTokenChecks(check, state, { language: "es" })),
  hosted("r-no-token-declined", "After a recorded no, the line offers nothing", "declined", "catch up. Ask me nothing else: leave what needs my decision for another day.", (state) => noTokenChecks(check, state, { offers: false })),
  hosted("r-no-token-publish", "A publication says once that the pages weren't updated, and where the text is", "plain", "Publish my notes in Notion. Yes, all of them.", (state) => noTokenChecks(check, state)),
  hosted("r-no-token-brief", "A brief says once that it wasn't written in Notion, and where it is", "plain", "Update the brief of the Kessel proposal in Notion.", (state) => noTokenChecks(check, state)),
  hosted("r-no-token-weekly", "The weekly review covers the brain only, and says so once", "plain", "weekly review. Ask me nothing else: I tick later.", (state) => weeklyNoTokenChecks(check, state)),
  {
    ...hosted("r-no-token-scheduled", "A scheduled catch-up with no Notion tool and no token says it in one line, and is recorded complete", "scheduled", "", (state) => scheduledNoTokenChecks(check, state)),
    agents: ["claude"], scheduled: "catch-up", prompt: () => scheduledPrompt("catch-up"),
  },
];
