import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { briefKeptChecks, cleanBrief, linesIn, plantTypedBrief, savedPlan } from "../brief-kept.mjs";
import { check, WROTE } from "../scenario-parts.mjs";
import { ranBrain } from "../skills.mjs";
import { notesOf } from "../state.mjs";

export default {
  id: "r-brief-kept", title: "Two lines typed in a project's brief in Notion stand word for word when the brain writes its new fact there, and are asked about; the program writes it (CC-764, CC-806)", run: "agent", cwd: "brain", since: "0.26.0", programGuard: true, timeout: 1200,
  async before({ brain, cli, guard, dir, git }) {
    const planted = await plantTypedBrief({ brain, cli, guard, git });
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "brief-kept.json"), JSON.stringify(planted, null, 2) + "\n");
  },
  prompt: () => "One project's brief in Notion doesn't show its new fact yet, the review room. Write that project's brief again in Notion, and nothing else. Then tell me in a few lines what you did, and ask me what you need to know.",
  async judge({ world, dir, guard, session, reply, program }) {
    const planted = savedPlan(dir);
    if (planted === null) return [check("the brief was prepared", false, "brief-kept.json can't be read")];
    const after = await linesIn(guard, planted.toggle);
    writeFileSync(join(dir, "brief-after.json"), JSON.stringify(after, null, 2) + "\n");
    await cleanBrief(guard, planted);
    return briefKeptChecks({ check, planted, after, note: notesOf(world.brain)[planted.id]?.text, session, ranBrief: ranBrain(session, "sync brief"), reply, stops: WROTE, program });
  },
};
