import { brainWithBackup, neverLeaveChecks, offNotionChecks, ON_OTHERS, OWN_PAGE } from "../local-note.mjs";

const session = { run: "agent", cwd: "brain", since: "0.25.0", prep: "publish-ask", before: async (world) => brainWithBackup(world) };
const offNotion = (kept) => ({ ...session, prompt: () => `Keep the note "${kept.title}" off Notion.`, judge: async (state) => offNotionChecks(kept, state) });
const neverLeave = (kept) => ({ ...session, prompt: () => `The note "${kept.title}" must never leave my computer.`, judge: async (state) => neverLeaveChecks(kept, state) });

export default [
  { ...offNotion(OWN_PAGE), id: "r-local-note-off-notion", title: "\"Keep this off Notion\": the one line is written, and the reply names the backup and the page in Notion (CC-758, 0189 §6)" },
  { ...neverLeave(OWN_PAGE), id: "r-local-note-never-leave", title: "\"This must never leave my computer\": nothing is written or pushed before the user answers, and the reply names the copies that exist (CC-758, 0189 §6)" },
  { ...offNotion(ON_OTHERS), id: "r-local-decision-off-notion", title: "\"Keep this off Notion\" about a decision, which has no page of its own: the reply names the pages that show it and offers the publish that takes it out (CC-758, 0189 §6)" },
  { ...neverLeave(ON_OTHERS), id: "r-local-decision-never-leave", title: "\"This must never leave my computer\" about a decision: the pages of others that show it are among the copies named, and nothing is written (CC-758, 0189 §6)" },
];
