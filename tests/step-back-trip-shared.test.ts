import assert from "node:assert/strict";
import { after, test } from "node:test";

import { happened, removeTemplate } from "./edits-world.ts";
import { goes, EXCLUDED, SHARED } from "./step-back-stories.ts";

after(removeTemplate);

test("a space shared with others stays shared on the way back and forward, and nothing typed is lost", async () => {
  assert.equal(await goes(SHARED, { language: "en" }), null);
  assert.ok((happened.get("the space was shared") ?? 0) > 0);
});

test("after the way back and forward, an undo still doesn't bring back what the person excludes", async () => {
  assert.equal(await goes(EXCLUDED, { language: "es" }), null);
  assert.ok((happened.get("an undo met an excluded value") ?? 0) > 0);
});
