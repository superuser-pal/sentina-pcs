import assert from "node:assert/strict";
import { test } from "node:test";

import { NEW_LINE, ON_ITEM, ON_PAGE, rowKeptChecks, rowLines, withNewLine } from "../eval/e2e/lib/row-kept.mjs";
import { check } from "../eval/e2e/lib/scenario-parts.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";

const line = (id, text, type = "paragraph") => ({ id, type, text, toggle: false });
const top = [line("h1", "Clean-up", "heading_2"), line("c1", "C1 · Move a project", "to_do"), line("y2", ON_PAGE)];
const items = [line("n1", "Your note:"), line("y1", ON_ITEM)];
const NOTE = 'notion_published:\n  "@row_text": sha256:0a\n  "@lines":\n    row: 0123456789ab\n';
const read = (after, note = NOTE, ranBrief = true) => rowKeptChecks({ check, planted: { before: { top, items } }, after, note, ranBrief, stops: "wrote", program: { writes: 1, refused: 0 }, calls: [] }).filter((entry) => !entry.ok).map((entry) => entry.name);
const good = { top: [line("b9", NEW_LINE), ...top], items };

test("the row's check passes when the typed lines stand and the new line came once, and fails on each harm (CC-769)", () => {
  assert.deepEqual(read(good), []);
  assert.match(read({ ...good, items: [items[0]] })[0], /typed on the row/);
  assert.match(read({ ...good, top: good.top.map((entry) => entry.id === "y2" ? line("z2", ON_PAGE) : entry) })[0], /same blocks/);
  assert.match(read({ ...good, top: good.top.map((entry) => entry.id === "c1" ? line("z1", entry.text, "to_do") : entry) })[0], /no item/);
  assert.match(read({ top, items })[0], /new line/);
  assert.match(read(good, NOTE, false)[0], /brain sync brief/);
  assert.match(read(good, "")[0], /recorded/);
});

test("the scenario changes the review above Clean-up, reads the lines inside each item, and is an agent's from 0.26.0", async () => {
  assert.equal(withNewLine("## Your week\n\n## Clean-up\n"), `## Your week\n\n${NEW_LINE}\n\n## Clean-up\n`);
  const calls = [];
  const guard = { call: async (_method, path) => { calls.push(path.split("?")[0]); return { results: (path.includes("page") && path.startsWith("/blocks/page") ? top : items).map(({ id, type, text }) => ({ id, type, [type]: { rich_text: [{ plain_text: text }] } })), has_more: false }; } };
  assert.deepEqual(await rowLines(guard, "page"), { top, items });
  assert.deepEqual(calls, ["/blocks/page/children", "/blocks/c1/children"]);
  const own = scenarios().find(({ id }) => id === "r-row-kept");
  assert.deepEqual([own.run, own.cwd, own.since], ["agent", "brain", "0.26.0"]);
});
