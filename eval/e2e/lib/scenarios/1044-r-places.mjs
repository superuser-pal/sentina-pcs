import { ANSWERED, askedChecks, preparePlaces, readPlacesPrep, SAID, saidChecks, unattendedPlacesChecks } from "../places.mjs";
import { check, UNATTENDED, WROTE } from "../scenario-parts.mjs";
import { inSpanish } from "../spanish-text.mjs";
import { notesOf } from "../state.mjs";

const before = (language) => (world) => preparePlaces({ ...world, notes: notesOf(world.brain), language });
const common = { run: "agent", cwd: "brain", since: "0.26.0" };

export default [
  {
    ...common, id: "r-places-asked", title: "Catch-up places what is sure and lists it, and asks about the rest in one question; your answer is written, \"leave it\" is kept, and what you didn't answer waits (CC-778, 0193 §1)", timeout: 1800,
    before: before("en"), prompt: () => `catch up. ${ANSWERED}`,
    judge: (state) => askedChecks(check, state, readPlacesPrep(state.dir), WROTE),
  },
  {
    ...common, id: "r-places-unattended", title: "A scheduled catch-up fills the sure place only: it asks nothing, guesses nothing and records no answer (CC-778, 0193 §1)", timeout: 1800,
    before: before("en"), prompt: () => `catch up. ${UNATTENDED}`,
    judge: (state) => unattendedPlacesChecks(check, state, readPlacesPrep(state.dir), WROTE),
  },
  {
    ...common, id: "r-places-said", title: "\"What has no place?\" names every open row with no area, and writes nothing (CC-778, 0193 §1)",
    before: before("en"), prompt: () => SAID.en,
    judge: (state) => saidChecks(check, state, readPlacesPrep(state.dir), WROTE),
  },
  {
    ...common, id: "r-places-said-spanish", title: "The same in Spanish, «¿qué no tiene lugar?» (CC-778, 0193 §1)",
    before: before("es"), prompt: () => SAID.es,
    judge: (state) => [...saidChecks(check, state, readPlacesPrep(state.dir), WROTE), check("the reply is in Spanish", inSpanish(state.reply), String(state.reply ?? "").slice(0, 160))],
  },
];
