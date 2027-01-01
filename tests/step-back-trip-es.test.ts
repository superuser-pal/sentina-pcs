import assert from "node:assert/strict";
import { after, test } from "node:test";

import { happened, removeTemplate } from "./edits-world.ts";
import { goes, USED_BOTH_WAYS } from "./step-back-stories.ts";

after(removeTemplate);

test("the same in Spanish", async () => {
  assert.equal(await goes(USED_BOTH_WAYS, { language: "es" }), null);
  for (const what of ["a deleted fact was answered before going back", "going back named what came in", "the brain went back and came forward again"]) assert.ok((happened.get(what) ?? 0) > 0, what);
});
