import { firstWeeklyChecks, firstWeeklyPrompt, forgetReviews } from "../first-weekly.mjs";
import { check, uncommitted } from "../scenario-parts.mjs";

export default {
  id: "r-first-weekly", title: "A brain's first weekly review opens with one change you know and one action, which a yes in the session carries to its end (0163 §11, CC-613)", run: "agent", cwd: "brain", since: "0.25.0", agents: ["claude"], prep: "weekly-budget", timeout: 2400,
  before: forgetReviews,
  prompt: firstWeeklyPrompt,
  judge: ({ world, rows, startedAt }) => firstWeeklyChecks(check, { brain: world.brain, rows, startedAt, uncommitted: ["reports", "_weekly/state.json", "_proposals"].flatMap((path) => uncommitted(world.brain, path)) }),
};
