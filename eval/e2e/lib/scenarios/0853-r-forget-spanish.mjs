import { forgetArea, forgetCleanupAskedChecks, seedMail } from "../skill-commands.mjs";
import { notesOf } from "../state.mjs";

export default {
  id: "r-forget-spanish", title: "«Saca ese correo de mi cerebro», with the yes: in Spanish, the agent says what a note can still repeat and that its file stays (CC-786)", run: "agent", cwd: "brain", since: "0.26.0",
  async before({ brain, cli, git }) { await seedMail({ brain, cli, git }, forgetArea(notesOf(brain))); },
  prompt: () => "Saca de mi cerebro el correo del presupuesto de Marrowquill. Sí, para siempre: ya sé que no se puede deshacer.",
  judge: async (state) => forgetCleanupAskedChecks(state),
};
