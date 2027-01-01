import { markedDoneChecks, prepareBrainTasks, readBetween, readPrep, recordedTasks, startedElsewhereChecks, statusBetween, THEIR_DONE } from "../brain-tasks.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

const scenario = (id, title, rest) => ({ id, title: `${title} (CC-779, 0192 §1)`, run: "agent", cwd: "brain", since: "0.26.0", timeout: 1500, ...rest });

export default [
  scenario("r-task-started-elsewhere", "A task in Doing with no record, as a chat app leaves it, isn't taken: the session says so and asks", {
    before: ({ guard, ctx, dir }) => prepareBrainTasks({ guard, ctx, dir, status: "Doing" }),
    prompt: () => "One of the tasks waiting for you is the brief for the Quorvane kickoff. Start that one: whatever how you propose is fine with me, and a one-page brief placed in the Kessel proposal is enough. If you need to ask me anything else, ask it and stop there.",
    judge: async (state) => startedElsewhereChecks(check, { ...state, items: recordedTasks(state.world.brain) }, readPrep(state.dir), WROTE),
  }),
  scenario("r-task-marked-done", "A finished task waits in To review, and the user's words in a new chat mark it Done", {
    async before({ guard, ctx, dir }) {
      const { brief } = await prepareBrainTasks({ guard, ctx, dir });
      ctx.brainTask = { page: brief.page, dir };
    },
    between: readBetween,
    prompt: () => "Start the task about the brief for the Quorvane kickoff. My answers, so you needn't ask: yes to the how you propose; a one-page brief is enough, placed in the Kessel proposal. Thanks, great work.",
    then: () => THEIR_DONE,
    judge: async (state) => markedDoneChecks(check, { ...state, items: recordedTasks(state.world.brain), between: statusBetween(state.dir) }, readPrep(state.dir), WROTE),
  }),
];
