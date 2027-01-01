import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { check } from "../scenario-parts.mjs";
import { ranBrain } from "../skills.mjs";

const common = { run: "agent", cwd: "brain", since: "0.26.0" };
const lookedUpPlace = (session) => ranBrain(session, "query\\s+--place");

export default [
  {
    ...common,
    id: "r-place-domain",
    title: "Opening work on a named Domain starts with its Areas' briefs (CC-798, 0198)",
    prompt: () => "Let's work on Studio.",
    judge: ({ session, reply }) => [
      check("the agent looked up the named place", lookedUpPlace(session)),
      check("the agent says it is working in Studio", /working in Studio\b(?! operations)/i.test(reply), reply),
    ],
  },
  {
    ...common,
    id: "r-place-no-answer-date",
    title: "An empty search gives the last complete Notion read and offers catch-up (CC-798, 0198)",
    before: ({ brain }) => {
      const read = "2026-12-21T12:00:00Z";
      const directory = join(brain, "_runs");
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, "sync.json"), JSON.stringify({
        version: 1, snapshot: { as_of: read, read_from: read, digest: `sha256:${"a".repeat(64)}` }, published_at: null, plans: [],
      }));
    },
    prompt: () => "What did we decide about the Zordavex latch?",
    judge: ({ session, reply }) => [
      check("the agent searched the brain", ranBrain(session, "query\\s+--candidates")),
      check("the last Notion read is named", /notion[^.\n]*(21 December|December 21|2026-12-21)/i.test(reply), reply),
      check("the agent offers catch-up", /catch[ -]up/i.test(reply), reply),
    ],
  },
];
