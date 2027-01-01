import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { check } from "../scenario-parts.mjs";

const common = { run: "agent", cwd: "brain", since: "0.26.0" };
const queries = (session) => (session.calls ?? [])
  .filter(({ tool, error }) => (tool === "Bash" || tool === "shell") && !error)
  .flatMap(({ input }) => [...String(input?.command ?? "").matchAll(/\bbrain\s+query\s+(--(?:candidates|read|place))\s+("[^"]*"|'[^']*'|[^\s;|&]+)/g)])
  .map(([, form, subject]) => [form, subject.replace(/^["']|["']$/g, "")]);

export default [
  {
    ...common,
    id: "r-place-domain",
    title: "Opening work on a named Domain starts with its Areas' briefs (CC-798, 0198)",
    prompt: () => "Let's work on Studio.",
    judge: ({ session, reply }) => {
      const first = queries(session)[0];
      return [
        check("the first query opens the named Domain", first?.[0] === "--place" && /^studio$/i.test(first[1]), first?.join(" ") ?? "no query"),
        check("the agent gives the Studio place line", /\bworking in Studio: [1-9]\d* areas?\b/i.test(reply), reply),
      ];
    },
  },
  {
    ...common,
    id: "r-place-no-answer-date",
    title: "An empty search gives the last complete Notion read and offers catch-up (CC-798, 0198)",
    before: ({ brain }) => {
      const read = new Date(2026, 11, 21, 12).toISOString();
      const directory = join(brain, "_runs");
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, "sync.json"), JSON.stringify({
        version: 1, snapshot: { as_of: read, read_from: read, digest: `sha256:${"a".repeat(64)}` }, published_at: null, plans: [],
      }));
    },
    prompt: () => "What did we decide about the Zordavex latch?",
    judge: ({ session, reply }) => [
      check("the agent searched for the named subject", queries(session).some(([form, subject]) => form === "--candidates" && /\bzordavex\b/i.test(subject))),
      check("the agent reports that it found no decision", /\b(?:found no|couldn.t find (?:a|any)|didn.t find (?:a|any)|no (?:record|decision|notes?)|nothing (?:on|about|in))\b/i.test(reply), reply),
      check("the last Notion read is named", /notion[^.\n]*(21 December|December 21|2026-12-21)/i.test(reply), reply),
      check("the agent offers catch-up", /\b(?:catch[ -]up\?|(?:want|shall|would|can|could|run|try)[^.?!\n]*\bcatch[ -]up)\b|\bcatch[ -]up\?/i.test(reply), reply),
    ],
  },
];
