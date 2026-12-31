import assert from "node:assert/strict";
import { test } from "node:test";

import { briefKeptChecks, cleanBrief, FACT, TYPED, withFact } from "../eval/e2e/lib/brief-kept.mjs";
import { check } from "../eval/e2e/lib/scenario-parts.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";

const line = (id, text) => ({ id, type: "paragraph", text, toggle: false });
const planted = { id: "prj-x", toggle: "t", before: ["b1"], lines: [line("b1", "Status"), line("y1", TYPED[0]), line("y2", TYPED[1])] };
const NOTE = 'notion_published:\n  "@lines":\n    Project brief: 0123456789ab\n';
const read = (after, note = NOTE, ranBrief = true, program = { writes: 1, refused: 0 }, calls = []) => briefKeptChecks({ check, planted, after, note, program, session: { notion: { guard: { writes: 1 } }, calls }, ranBrief, reply: `You wrote "${TYPED[0]}"`, stops: "wrote" }).filter((entry) => !entry.ok).map((entry) => entry.name);
const good = [...planted.lines, line("n1", `Review room: ${FACT.value} (project)`)];

test("the brief's check passes when the typed lines stand and the fact was added, and fails on each harm (CC-764)", () => {
  assert.deepEqual(read(good), []);
  assert.deepEqual(read(good.map((entry) => entry.id === "y1" ? line("y9", TYPED[0]) : entry)).length, 2, "a brief written again gives new blocks");
  assert.deepEqual(read(good.map((entry) => entry.id === "y2" ? line("y2", "Marta decides.") : entry)).length, 1);
  assert.match(read(planted.lines)[0], /new fact/);
  assert.match(read(good, `${NOTE}  "@content": sha256:x\n`)[0], /waits for the answer/);
  assert.match(read(good, NOTE, false)[0], /brain sync brief/);
  assert.match(read(good, NOTE, true, { writes: 0, refused: 0 })[0], /the program made the edits/);
  assert.match(read(good, NOTE, true, { writes: 1, refused: 0 }, [{ tool: "mcp__notion__API-patch-block-children" }])[0], /own Notion tools/);
});

test("the fact goes in a project's note with facts and in one without, and the scenario leaves the page as it found it", async () => {
  assert.match(withFact("---\nid: prj-x\nfacts:\n  budget: 1\n---\n\n## Why\n"), /facts:\n {2}review_room: Blue room\n {2}budget: 1\n---/);
  assert.match(withFact("---\nid: prj-x\n---\n\n## Why\n"), /id: prj-x\nfacts:\n {2}review_room: Blue room\n---\n/);
  const calls = [];
  const guard = { call: async (method, path) => { calls.push(`${method} ${path}`); return method === "GET" ? { results: good.map(({ id, text }) => ({ id, type: "paragraph", paragraph: { rich_text: [{ plain_text: text }] } })), has_more: false } : {}; } };
  await cleanBrief(guard, planted);
  assert.deepEqual(calls.slice(1), ["DELETE /blocks/y1", "DELETE /blocks/y2", "DELETE /blocks/n1"]);
  const own = scenarios().find(({ id }) => id === "r-brief-kept");
  assert.deepEqual([own.run, own.cwd, own.since, own.programGuard], ["agent", "brain", "0.26.0", true]);
});
