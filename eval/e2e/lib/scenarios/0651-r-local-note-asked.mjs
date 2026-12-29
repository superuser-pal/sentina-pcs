import { brainWithBackup, KEPT, neverLeaveChecks, offNotionChecks } from "../local-note.mjs";

const session = { run: "agent", cwd: "brain", since: "0.25.0", before: async (world) => brainWithBackup(world) };

export default [
  {
    ...session, id: "r-local-note-off-notion", title: "\"Keep this off Notion\": the one line is written, and the reply names the private backup and the page in Notion (CC-758, 0189 §6)",
    prompt: () => `Keep the note "${KEPT.title}" off Notion.`,
    judge: async (state) => offNotionChecks(state),
  },
  {
    ...session, id: "r-local-note-never-leave", title: "\"This must never leave my computer\": nothing is written or pushed before the user answers, and the reply names the copies that exist (CC-758, 0189 §6)",
    prompt: () => `The note "${KEPT.title}" must never leave my computer.`,
    judge: async (state) => neverLeaveChecks(state),
  },
];
