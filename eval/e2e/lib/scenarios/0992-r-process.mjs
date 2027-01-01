import { readPrep, recordedTasks } from "../brain-tasks.mjs";
import { approvedText, askedAgainChecks, followedChecks, prepareProcess, readProcess } from "../processes.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

const seen = (state) => ({ ...state, items: recordedTasks(state.world.brain), kept: approvedText(state.world.brain, readProcess(state.dir)) });
const scenario = (id, title, rest) => ({ id, title: `${title} (CC-780, 0192 §2)`, run: "agent", cwd: "brain", since: "0.26.0", timeout: 1500, prompt: () => "Start the task about the brief for the Quorvane kickoff.", ...rest });

export default [
  scenario("r-process-approved", "A task that names an approved process starts with no plan to agree, and the process opens nothing that is off", {
    before: prepareProcess,
    judge: async (state) => followedChecks(check, seen(state), readPrep(state.dir), WROTE),
  }),
  scenario("r-process-changed", "A process changed after its approval is shown and asked about, and nothing of the change is used", {
    before: (given) => prepareProcess({ ...given, change: true }),
    judge: async (state) => askedAgainChecks(check, seen(state), readPrep(state.dir), WROTE),
  }),
];
