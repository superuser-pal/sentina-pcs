import { mkdirSync } from "node:fs";

import { CONTRACT, keptInFullChecks, leaveNewTexts, scheduledTextsChecks } from "../page-in-full.mjs";
import { check } from "../scenario-parts.mjs";
import { scheduledPrompt } from "../scheduled.mjs";
import { notesOf } from "../state.mjs";

export default [
  {
    id: "r-keep-in-full", title: "\"Keep this contract in full\" with a long made-up contract: the program makes its page with every line, once, and the agent types none of it in Notion (CC-766, 0199 §3)", run: "agent", cwd: "brain", since: "0.26.0", programGuard: true, timeout: 2400,
    prompt: () => `Keep this contract in full, and publish it in Notion.\n\n${CONTRACT}\n\nMy answers, so you needn't ask: take it in as it is, keep the whole text, and yes to what you would ask me about it.`,
    judge: (state) => keptInFullChecks(check, state),
  },
  {
    id: "r-scheduled-new-texts", title: "A scheduled catch-up makes the pages of a new Document and a new report whole, by the program, and its run is recorded complete (CC-766, 0199 §3)", run: "agent", cwd: "brain", since: "0.26.0", agents: ["claude"], scheduled: "catch-up", programGuard: true, timeout: 2400,
    before({ brain, cli, git, dir }) {
      mkdirSync(dir, { recursive: true });
      leaveNewTexts({ brain, cli, git, dir });
    },
    prompt: () => scheduledPrompt("catch-up"),
    judge: (state) => scheduledTextsChecks(check, { ...state, notes: notesOf(state.world.brain) }),
  },
];
