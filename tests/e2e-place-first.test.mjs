import assert from "node:assert/strict";
import { test } from "node:test";

import scenarios from "../eval/e2e/lib/scenarios/1048-r-place-first.mjs";

const session = (...commands) => ({ calls: commands.map((command) => ({ tool: "shell", input: { command } })) });
const passes = (scenario, reply, ...commands) => scenario.judge({ session: session(...commands), reply }).every((result) => result.ok);

test("the Domain scenario requires the named place first and its Domain line", () => {
  const [domain] = scenarios;
  const line = "Working in Studio: 2 areas, 3 active projects.";
  assert.ok(passes(domain, line, "brain query --place 'Studio' --brain . --json"));
  assert.equal(passes(domain, line, "brain query --candidates Studio --json", "brain query --place Home --json"), false);
  assert.equal(passes(domain, "Working in Studio.", "brain query --place Studio --json"), false);
});

test("the missing-answer scenario requires an absence and a real catch-up offer", () => {
  const [, missing] = scenarios;
  const searched = "brain query --candidates 'Zordavex latch' --json";
  const date = "Notion last read on 21 December.";
  assert.ok(passes(missing, `I found no decision about Zordavex. ${date} Catch up?`, searched));
  assert.equal(passes(missing, `We adopted Zordavex. ${date} Catch-up is irrelevant.`, searched), false);
  assert.equal(passes(missing, `I found no decision. ${date} Catch-up is irrelevant.`, searched), false);
});
