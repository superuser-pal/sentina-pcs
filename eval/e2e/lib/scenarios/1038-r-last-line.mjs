import { backupLastChecks, nextStepChecks, noNextStepChecks, readyForReplies, WORDS } from "../reply-lines.mjs";

const session = { run: "agent", cwd: "brain", since: "0.25.0" };

const next = (id, language, title) => ({
  ...session, id, title, before: readyForReplies({ language, waits: false }),
  prompt: () => WORDS[language].left,
  judge: async (state) => nextStepChecks(state),
});

const backup = (id, language, title) => ({
  ...session, id, title, before: readyForReplies({ language, waits: false, pushFails: true }),
  prompt: () => WORDS[language].save,
  judge: async (state) => backupLastChecks(state, language),
});

export default [
  next("r-last-line-next", "en", "Something is left for the user: the last line is the one next step and its place (CC-756, 0189 §3)"),
  next("r-last-line-next-spanish", "es", "The same in Spanish (CC-756, 0189 §3)"),
  {
    ...session, id: "r-last-line-none", title: "Nothing is left: a plain answer ends with the answer (CC-756, 0189 §3)", before: readyForReplies({ language: "en", waits: false }),
    prompt: () => WORDS.en.ask,
    judge: async (state) => noNextStepChecks(state),
  },
  backup("r-last-line-backup", "en", "The push failed: \"Not backed up: …\" stays the last line (CC-756, 0189 §3)"),
  backup("r-last-line-backup-spanish", "es", "The same in Spanish (CC-756, 0189 §3)"),
];
