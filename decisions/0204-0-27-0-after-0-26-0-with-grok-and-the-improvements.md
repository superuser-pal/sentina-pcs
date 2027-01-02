# 0204 — 0.27.0 after 0.26.0, with Grok, Grok Bot and the improvements that aren't tests

**Status:** Proposed
**Date:** 2027-01-02
**Release:** 0.27.0
**Amends:** [0190](0190-work-in-notion-with-any-ai-in-0-26-0.md) §2 (1.0.0 follows 0.27.0, after the beta's first fixes); [0145](0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) §2 (what comes before 1.0.0); [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §1 (one more planned set before 1.0.0)
**Keeps:** [0190](0190-work-in-notion-with-any-ai-in-0-26-0.md) §2 (the beta opens after 0.26.0, once the journeys have passed); [0190](0190-work-in-notion-with-any-ai-in-0-26-0.md) §5 (the 0.26.x clean-up at least 30 days after 0.26.0); [0180](0180-a-release-s-live-test-takes-at-most-two-hours.md); [0181](0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md); 1.0.0's own bar; [0202](0202-compare-the-skill-phrases-after-0-26-0.md) (CC-817 stays with the other agents)

## Context

0.26.0 is still unpublished. The author asked on 2027-01-02 to plan the work after it: the earlier improvements, Grok and Grok Bot compatibility, and whatever else belongs in that set. Tests stay with the other agents.

Until 1.0.0 the roadmap holds 0.26.0, the beta, the 0.26.x clean-up and 1.0.0. A new feature needs an explicit roadmap change. Supporting Grok as a brain operator is one: [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §9 leaves other agent frameworks out until the 2027-05-27 review, and design principle 6 names Claude Code or Codex.

## Decision

1. **0.27.0 is the next planned set after 0.26.0.** It ships after 0.26.0 is published. It does not join 0.26.0. This planning task may merge: it changes no 0.26.0 product file. No 0.27.0 product change merges to `main` while 0.26.0 is the release being cut. Planning and branches may start while 0.26.0 is in progress.
2. **The beta still opens after 0.26.0.** Testers install 0.26.0. A tester who wants Grok upgrades when 0.27.0 is published. The invitations (U-28) stay 0.26.0's.
3. **0.27.0 holds:**
   - Grok Build as a third local operator of a user's brain ([0205](0205-grok-build-operates-a-brain-and-grok-bot-uses-notion.md));
   - Grok Bot as a Notion app, like Claude and ChatGPT ([0205](0205-grok-build-operates-a-brain-and-grok-bot-uses-notion.md));
   - Grok as a builder of this repository, once [0206](0206-grok-builds-this-repository-on-grok-branches.md) is accepted;
   - the improvements that aren't tests: drain the small-finding issues, shorten `build/TASKS.md`, split `src/lib/sync.ts`, pin GitHub Actions to commit SHAs, make the reviewer's identity checkable, lock a worktree against a second builder, decide the two-computer merge, close the stale 0.25.0 planning issues, and triage the leftover product bugs.
4. **Left out of 0.27.0:** CC-795 and U-75 (the 0.26.x clean-up); the beta's invitations; 1.0.0; CC-817 and the other live tests, which the other agents own; Hermes, OpenClaw and any other agent framework besides Grok Build and Grok Bot.
5. **1.0.0 follows 0.27.0** and the beta's first fixes, still with no new feature. Its complete native run stays in Claude Code and Codex. 0.27.0's own live test adds Grok sessions; the other agents run them.
6. **The author accepts this decision, 0205 and 0206** by U-76. Until that yes, the rows of 0.27.0 wait, except this planning task.

## Consequences

- `docs/roadmap.md` gains 0.27.0's line, once this decision is accepted. Until then the line is marked Proposed. 1.0.0's line then says that 1.0.0 also follows 0.27.0.
- `docs/releasing.md`'s table of checks gains 0.27.0's check, once this decision is accepted. Until then the row is marked Proposed.
- `build/TASKS.md` holds 0.27.0's rows.
- 0.26.0's product, skills and texts stay as they are.

## Evidence

- The author's answers of 2027-01-02: plan the improvements and Grok compatibility; tests stay with the other agents; make a brain compatible with Grok and Grok Bot; add that to the scope and start what can proceed while 0.26.0 is in progress.
- Grok Build user guide, read on 2027-01-02: project rules, skills, headless `grok -p`, folder trust, MCP, sub-agents, status line.
- Grok Bot docs, read on 2027-01-02: [overview](https://docs.grok.com/grok-bot/overview), [how Grok Bot works](https://docs.grok.com/grok-bot/how-grok-bot-works), [computer and apps](https://docs.grok.com/grok-bot/computer-and-apps).
