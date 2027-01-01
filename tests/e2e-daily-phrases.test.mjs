import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { judgeWaiting, phraseChecks, plantWaiting, PREP, TODAY, TYPED } from "../eval/e2e/lib/daily-phrases.mjs";
import { check } from "../eval/e2e/lib/scenario-parts.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { SKILL_SCENARIOS } from "../eval/e2e/lib/skills.mjs";

const failed = (checks) => checks.filter(({ ok }) => !ok).map(({ name }) => name);
const quiet = (more = {}) => ({ session: { notion: { guard: { writes: 0 } } }, diff: { created: [], changed: [] }, ...more });
const REPLY = "## Tasks\nNone.\n## Meetings\nThe harbor call, 15:00.\n## Inbox\nNothing.\n## To check\n2 meetings.\n## Projects\nNone overdue.\n\nDo first: the call.";

test("the scenarios of the phrases and of the first step of 0036 run from 0.26.0, in both agents, and their skills name them", () => {
  const own = ["r-say-today", "r-say-prep", "r-waiting-first"].map((id) => scenarios().find((one) => one.id === id));
  for (const one of own) assert.deepEqual([one.run, one.cwd, one.since, one.agents], ["agent", "brain", "0.26.0", undefined], one.id);
  assert.ok(["r-say-today", "r-say-prep"].every((id) => SKILL_SCENARIOS["ultimate-assistant"].includes(id)) && SKILL_SCENARIOS["brain-connect-notion"].includes("r-waiting-first"));
});

test("a phrase passes on its five sections, and fails on a write, a missing section or a word on Notion's agent", () => {
  assert.deepEqual(failed(phraseChecks(check, quiet({ reply: REPLY }), TODAY)), []);
  assert.deepEqual(failed(phraseChecks(check, quiet({ reply: REPLY, session: { notion: { guard: { writes: 1 } } } }), TODAY)), ["the session writes nothing in Notion"]);
  assert.deepEqual(failed(phraseChecks(check, quiet({ reply: REPLY, diff: { created: [{ id: "tsk-x" }], changed: [] } }), TODAY)), ["no note of the brain is made or changed"]);
  assert.deepEqual(failed(phraseChecks(check, quiet({ reply: REPLY.replace("## Inbox\n", "") }), TODAY)), ["the reply has the five short sections"]);
  assert.deepEqual(failed(phraseChecks(check, quiet({ reply: `${REPLY} Or ask Notion Brain Assistant.` }), TODAY)), ["the reply sends nobody to Notion's own agent"]);
  assert.deepEqual(failed(phraseChecks(check, quiet({ reply: REPLY }), PREP)), ["the reply says what the page asks for"]);
});

function world(t) {
  const root = mkdtempSync(join(tmpdir(), "ub-daily-phrases-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const [brain, dir] = [join(root, "brain"), join(root, "run")];
  for (const folder of [join(brain, "references"), dir]) mkdirSync(folder, { recursive: true });
  writeFileSync(join(brain, "brain.json"), JSON.stringify({ notion: { template_version: "0035" } }));
  writeFileSync(join(brain, "references", "marquee.md"), "---\nid: ref-8x9b5jgx\ntype: reference\ntitle: Marquee plan\norigin: promoted\nnotion: page-1\n---\n\nText.\n");
  const blocks = [{ id: "b0", type: "paragraph", paragraph: { rich_text: [{ plain_text: "Text." }] } }];
  const guard = { call: async (method, path, body) => {
    if (method === "PATCH") blocks.push(...body.children.map((child, n) => ({ id: `t${n}`, type: "paragraph", paragraph: { rich_text: child.paragraph.rich_text.map(({ text }) => ({ plain_text: text.content })) } })));
    if (method === "DELETE") blocks.splice(blocks.findIndex(({ id }) => path === `/blocks/${id}`), 1);
    return { results: [...blocks], has_more: false };
  } };
  return { brain, dir, guard, blocks };
}

test("the waiting document's scenario types a line, passes when the session stops there, takes its line out, and fails on each harm", async (t) => {
  const run = async (harm = () => {}, { asked = true, reply = "Marquee plan waits for you." } = {}) => {
    const w = world(t);
    await plantWaiting(w);
    assert.equal(w.blocks.at(-1).paragraph.rich_text[0].plain_text, TYPED);
    harm(w);
    const found = failed(await judgeWaiting(check, quiet({ dir: w.dir, guard: w.guard, reply, world: { brain: w.brain } }), asked));
    assert.deepEqual(w.blocks.map(({ id }) => id), ["b0"]);
    return found;
  };
  assert.deepEqual(await run(), []);
  assert.deepEqual(await run(({ blocks }) => blocks.pop()), ["the text typed in the document is still on its page"]);
  assert.deepEqual(await run(({ brain }) => writeFileSync(join(brain, "brain.json"), readFileSync(join(brain, "brain.json"), "utf8").replace("0035", "0036"))), ["the space's version stays as it was: the migration isn't done"]);
  assert.deepEqual(await run(undefined, { asked: false }), ["the program is asked which documents wait: brain sync waiting"]);
  assert.deepEqual(await run(undefined, { reply: "All done." }), ["the reply names the document that waits"]);
});
