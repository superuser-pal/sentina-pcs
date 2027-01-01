import { join } from "node:path";

import { WORLD_DIR } from "../../../memory-0.12/native/lib/world.mjs";
import { check, WROTE } from "../scenario-parts.mjs";
import { LINK, repoState } from "../skills.mjs";
import { connectAskedChecks, MOVE, movedChecks, prepareWorkNotMoved, readWorkPrep, toldChecks, workState } from "../work-moved.mjs";

const seen = (state) => ({ ...state, ...workState(state.world.brain), notionWrites: state.session.notion.guard.writes });
const scenario = (id, title, rest) => ({ id, title: `${title} (CC-781, 0192 §3)`, run: "agent", since: "0.26.0", timeout: 1500, ...rest });

export default [
  scenario("r-connect-asked", "Asked to connect a folder, the agent asks one question, for a Factory, and writes nothing before the yes", {
    cwd: "brain",
    prompt: () => `Connect the folder ~/${WORLD_DIR}/repos/${LINK.repo} to Notion, so I can give it tasks there.`,
    judge: async (state) => connectAskedChecks(check, { ...state, folder: repoState(join(state.world.repos, LINK.repo)).status, notionWrites: state.session.notion.guard.writes }, WROTE),
  }),
  scenario("r-work-moved", "Work connected to a Project moves to its folder's Factory on a yes, with its task and its progress", {
    cwd: `repo:${MOVE.repo}`, before: prepareWorkNotMoved,
    prompt: () => `${MOVE.words[0].toUpperCase()}${MOVE.words.slice(1)}. My answer to your question is yes, so you needn't ask.`,
    judge: async (state) => movedChecks(check, seen(state), readWorkPrep(state.dir), WROTE),
  }),
  scenario("r-work-not-moved", "Work still tied to a Project is read, the person is told once how to move it, and nothing is written", {
    cwd: `repo:${MOVE.repo}`, before: prepareWorkNotMoved,
    prompt: () => "Where were we with this folder's connected work? Only tell me.",
    judge: async (state) => toldChecks(check, seen(state), readWorkPrep(state.dir), WROTE),
  }),
];
