import assert from "node:assert/strict";
import { after, test } from "node:test";

import { happened, removeTemplate } from "./edits-world.ts";
import { goes, TWICE } from "./step-back-stories.ts";

after(removeTemplate);

test("back and forward twice, with an undo before the first: only what is still in is named, and nothing is lost", async () => {
  assert.equal(await goes(TWICE, { language: "es" }), null);
  assert.equal(happened.get("the brain went back and came forward again"), 2);
});
