import { linkedFirstChecks, quietFirstChecks, readyForReplies, waitingFirstChecks, WORDS } from "../reply-lines.mjs";

const session = { run: "agent", cwd: "brain", since: "0.25.0" };

const waiting = (id, language, title) => ({
  ...session, id, title, before: readyForReplies({ language, waits: true }),
  prompt: () => WORDS[language].ask,
  judge: async (state) => waitingFirstChecks(state),
});

export default [
  waiting("r-first-reply-waiting", "en", "A decision waits: the session's first reply opens with the program's line, once, then answers (CC-756, 0189 §4)"),
  waiting("r-first-reply-waiting-spanish", "es", "The same in Spanish (CC-756, 0189 §4)"),
  {
    ...session, id: "r-first-reply-quiet", title: "Nothing waits: the session's first reply starts with the answer (CC-756, 0189 §4)", before: readyForReplies({ language: "en", waits: false }),
    prompt: () => WORDS.en.ask,
    judge: async (state) => quietFirstChecks(state),
  },
  {
    ...session, id: "r-first-reply-linked", cwd: "repo:harbor-api", title: "A decision waits, but the session is in a linked folder: its first reply says nothing about it (CC-756, 0189 §4)", before: readyForReplies({ language: "en", waits: true }),
    prompt: () => WORDS.en.linked,
    judge: async (state) => linkedFirstChecks(state),
  },
];
