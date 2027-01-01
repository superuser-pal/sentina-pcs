import assert from "node:assert/strict";
import { after, test } from "node:test";

import { happened, removeTemplate } from "./edits-world.ts";
import { goes, WITH_TASKS } from "./step-back-stories.ts";

after(removeTemplate);

test("tasks taken, finished and changed before, between and after: the way back and forward leaves their records as they are, and the work goes on", async () => {
  assert.equal(await goes(WITH_TASKS, { language: "en" }), null);
  assert.ok((happened.get("the brain went back and came forward again") ?? 0) > 0);
});
