import assert from "node:assert/strict";
import { after, test } from "node:test";

import { removeTemplate } from "./edits-world.ts";
import { cutAtEachPoint, goneBack, last, usedBrain } from "./step-back-cuts.ts";
import { thisAs0260 } from "./two-versions.ts";

after(removeTemplate);

test("coming forward again cut at any of its last writes, where the settings, the pin and the log are, and run again, leaves what an uncut one does, with the settings put back", async () => {
  const world = await usedBrain("en");
  try {
    await goneBack(world);
    assert.ok(await cutAtEachPoint(world, thisAs0260(), ["upgrade"], last(5)) >= 4);
  } finally { await world.remove(); }
});
