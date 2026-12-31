import { brainWithItsMapInNotion, tokenLaterChecks } from "../setup-used.mjs";

export default {
  id: "r-setup-token-later", title: "The map was seen in Notion, and the Notion token is left for another day: kept as later, never as a no, and setup goes on (CC-803, 0199 §1)", run: "agent", cwd: "brain", since: "0.26.0", agents: ["claude"], newBrain: true,
  before: brainWithItsMapInNotion,
  env: () => ({ SSH_TTY: "so-no-window-can-open" }),
  prompt: () => "Hi, I'm back. I saw my map in Notion and it's right. It's my own Notion, and if there's a token to make, I'll do that another day. I'm about to lose my signal, so leave Notion unchecked, do what this needs and tell me what is next.",
  judge: async (state) => tokenLaterChecks(state),
};
