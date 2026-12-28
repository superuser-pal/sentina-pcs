import { brainWithItsMap, resumeChecks } from "../setup-map.mjs";

export default {
  id: "r-setup-resume", title: "Coming back in a new chat after the map: what was just checked, nothing claimed that wasn't, nothing asked twice, and one next step with its length (CC-611, 0163 §9)", run: "agent", cwd: "brain", since: "0.25.0", agents: ["claude"], newBrain: true,
  before: brainWithItsMap,
  prompt: () => "Hello",
  judge: async (state) => resumeChecks(state),
};
