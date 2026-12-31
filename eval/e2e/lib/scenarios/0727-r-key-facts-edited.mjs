import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { keyFactsChecks, keyFactsOf, plantKeyFacts, savedEdit, setKeyFacts } from "../key-facts-edited.mjs";
import { check, WROTE } from "../scenario-parts.mjs";
import { notesOf } from "../state.mjs";

export default {
  id: "r-key-facts-edited", title: "A key fact added and one deleted on a project's page in Notion are both asked about, and the page stays as it was left (CC-765)", run: "agent", cwd: "brain", since: "0.26.0", timeout: 1200,
  async before({ brain, guard, dir }) {
    const planted = await plantKeyFacts({ brain, guard });
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "key-facts.json"), JSON.stringify(planted, null, 2) + "\n");
  },
  prompt: () => "I changed some key facts in Notion. Sync my brain with Notion, and nothing else. Then ask me what you need to know.",
  async judge({ world, dir, guard, reply }) {
    const planted = savedEdit(dir);
    if (planted === null) return [check("the key facts were edited", false, "key-facts.json can't be read")];
    const after = await keyFactsOf(guard, planted.page);
    await setKeyFacts(guard, planted.page, planted.name, planted.before);
    return keyFactsChecks({ check, planted, after: after?.text, notes: notesOf(world.brain), reply, stops: WROTE });
  },
};
