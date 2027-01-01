import assert from "node:assert/strict";
import { after, test } from "node:test";

import { removeTemplate } from "./edits-world.ts";
import { cutAtEachPoint, spread, usedBrain } from "./step-back-cuts.ts";
import { thisAs0260 } from "./two-versions.ts";

after(removeTemplate);

test("the step back cut at any of its writes, recovered and run again, leaves what an uncut one does", async () => {
  const world = await usedBrain("es");
  try { assert.ok(await cutAtEachPoint(world, thisAs0260(), ["upgrade", "--back"], spread(2)) >= 3); } finally { await world.remove(); }
});
