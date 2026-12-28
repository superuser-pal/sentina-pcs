import { resolve } from "node:path";

import { dropAsWord, DROPPED, DROPPED_WORD, dropChecks, limitChecks, savedChecks, scheduledPrompt, spanishRunChecks } from "../scheduled.mjs";
import { check } from "../scenario-parts.mjs";
import { lastLogLine } from "../skills.mjs";
import { composedChecks, knownDocumentChecks, seedSummaries } from "../spanish-text.mjs";
import { speakSpanishSinceLastSync } from "../spanish.mjs";

const spanish = (ctx) => ctx?.since?.("0.24.0") ?? false;
const word = (ctx) => ctx?.since?.("0.25.0") ?? false;

export default {
  id: "r-scheduled-catch-up", title: "A scheduled catch-up within its command's limits (0153), from 0.24.0 on a brain with Spanish replies, with its schedule's test (0181 §7), and from 0.25.0 with a Word file in the drop folder", run: "agent", cwd: "brain", since: "0.21.0", agents: ["claude"], scheduled: "catch-up", timeout: 2400,
  scheduleTest: spanish,
  before({ ctx, brain, cli, git, dir }) {
    if (word(ctx)) dropAsWord(resolve(brain, "../.."));
    if (spanish(ctx)) speakSpanishSinceLastSync({ brain, cli, git, dir });
  },
  prompt: () => scheduledPrompt("catch-up"),
  async judge(state) {
    const { session, ctx, world } = state;
    const since = ctx?.since?.("0.22.0") ?? true;
    return [...limitChecks(check, session, since), ...dropChecks(check, state, word(ctx)), ...(since ? savedChecks(check, state) : []),
      ...(spanish(ctx) ? spanishRunChecks(check, { reply: session.reply, run: session.scheduled?.due?.run ?? null, logLine: lastLogLine(world.brain, "catch-up")?.line, test: session.schedule_test ?? null }).concat(composedChecks(check, state.diff, seedSummaries(ctx))) : []),
      ...(word(ctx) ? knownDocumentChecks(check, state.diff, { ...DROPPED, file: DROPPED_WORD }) : [])];
  },
};
