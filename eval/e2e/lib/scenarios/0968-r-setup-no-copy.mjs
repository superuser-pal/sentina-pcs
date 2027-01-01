import { brainWithItsMapInNotion, noCopyChecks } from "../setup-used.mjs";

export default {
  id: "r-setup-no-copy", title: "The map was seen in Notion, and the user doesn't want a private copy: warned once of what they risk, the choice kept, and setup goes on to the project (CC-784, 0197 §4)", run: "agent", cwd: "brain", since: "0.26.0", agents: ["claude"], newBrain: true,
  before: brainWithItsMapInNotion,
  env: () => ({ SSH_TTY: "so-no-window-can-open" }),
  prompt: () => "Hi, I'm back. I saw my map in Notion and it's right. I'll make the Notion token another day. And no private copy, please: I have no GitHub account and I don't want one, my folder is in OneDrive anyway. I'm about to lose my signal, so leave Notion unchecked, do what this needs and tell me what is next.",
  judge: async (state) => noCopyChecks(state),
};
