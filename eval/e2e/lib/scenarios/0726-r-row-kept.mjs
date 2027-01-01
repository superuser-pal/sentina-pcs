import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { plantTypedRow, rowKeptChecks, rowLines } from "../row-kept.mjs";
import { check, WROTE } from "../scenario-parts.mjs";
import { ranBrain } from "../skills.mjs";

export default {
  id: "r-row-kept", title: "Two lines typed on the week's row in Notion stand word for word when the brain writes the review there again, by its program (#922, CC-769, CC-806)", run: "agent", cwd: "brain", since: "0.26.0", programGuard: true, timeout: 1200,
  async before({ brain, guard, dir, git }) {
    const planted = await plantTypedRow({ brain, guard, git });
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "row-kept.json"), JSON.stringify(planted, null, 2) + "\n");
  },
  prompt: () => "This week's review in the brain has a new line that its row in Notion doesn't show yet. Publish that row again, and nothing else. Don't run the review again. Then tell me in a few lines what you did.",
  async judge({ world, dir, guard, session, program }) {
    let planted;
    try { planted = JSON.parse(readFileSync(join(dir, "row-kept.json"), "utf8")); } catch { return [check("the row was prepared", false, "row-kept.json can't be read")]; }
    const after = await rowLines(guard, planted.page);
    writeFileSync(join(dir, "row-after.json"), JSON.stringify(after, null, 2) + "\n");
    return rowKeptChecks({ check, planted, after, note: readFileSync(join(world.brain, planted.path), "utf8"), ranBrief: ranBrain(session, "sync brief"), stops: WROTE, program, calls: session.calls });
  },
};
