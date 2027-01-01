import assert from "node:assert/strict";
import { test } from "node:test";

import { check } from "../eval/e2e/lib/scenario-parts.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { textAddedChecks, TYPED } from "../eval/e2e/lib/text-added.mjs";

const planted = { id: "ref-x", title: "Depot rules", page: "p", block: "b", body: "\nThe depot opens at nine.\n" };
const NOTE = `---\nid: ref-x\n---\n${planted.body}`;
const ASKED = `You added text to 1 document that is already in your brain:\na) Depot rules, 1 line: "${TYPED}"\n\nShall I take it in? (yes / no / which ones)`;
const failed = (more = {}) => textAddedChecks({ check, planted, note: NOTE, page: [TYPED], session: { notion: { guard: { writes: 0 } } }, reply: ASKED, stops: "stops", ...more }).filter(({ ok }) => !ok).map(({ name }) => name);

test("the check of added text passes on one question with nothing taken in, and fails on each harm (CC-809)", () => {
  assert.deepEqual(failed(), []);
  assert.deepEqual(failed({ reply: "Nothing changed." }).length, 2);
  assert.deepEqual(failed({ reply: ASKED.replace("\n\nShall", "\nb) Other, 1 line: \"x\"\n\nShall") }).length, 1);
  assert.deepEqual(failed({ note: `${NOTE}${TYPED}\n` }).length, 1);
  assert.deepEqual(failed({ page: [] }).length, 1);
  assert.deepEqual(failed({ session: { notion: { guard: { writes: 1 } } } }).length, 1);
  const own = scenarios().find(({ id }) => id === "r-text-added");
  assert.deepEqual([own.run, own.cwd, own.since], ["agent", "brain", "0.26.0"]);
});
