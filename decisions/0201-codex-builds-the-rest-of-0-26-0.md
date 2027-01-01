# 0201 — Codex builds the rest of 0.26.0

**Status:** Proposed (the author accepts it by merging CC-816)
**Date:** 2027-01-01
**Release:** 0.26.0 (process)
**Amends:** [0182](0182-agents-md-holds-only-what-every-agent-needs.md) §4 and [0063](0063-claude-sub-agent-reviews.md) for who builds and reviews during 0.26.0. Uses [0171](0171-codex-builds-0-23-0-and-claude-code-reviews-and-tests-it-at-the-end.md) §2 for the existing merge check and keeps [0143](0143-one-test-run-per-push-done-before-the-review-and-only-serious-findings-block.md) for the task row and severity rules.

## Decision

1. Codex builds the remaining 0.26.0 tasks on `codex/<task-id>-<slug>` branches in the worktrees made by `node scripts/task.mjs start <task-id> --codex`. This applies until 0.26.0 is published or a later decision supersedes it.
2. On a `codex/` PR, `merge-ready` waits for no second agent's verdict, as `reviewersFor` in `scripts/common.mjs` already defines. The builder ticks each acceptance and check box through `scripts/tick-box.mjs` with its evidence and writes no verdict line. On a `claude/` PR, the required verdict still reads `Review (Claude reviewer): pass at <sha>` or `Review (Codex): pass at <sha>`.
3. Before the author is asked to merge a Codex PR, a fresh Codex session that did not build it reviews its head using [the PR reviewer method](../.claude/agents/pr-reviewer.md) and posts a findings comment. The builder fixes every P1 before asking the author to merge. The reviewer rechecks fixes on the resulting head.
4. Once the Claude Code limit renews and before the first candidate, Claude Code reviews all the Codex PRs together. Record its findings in CC-794. Obtain the author's permission before starting Claude Code or using the test space.
5. The author alone merges and publishes. When Codex reaches its usage limit, the author may ask Claude Code to go on, and the other way round: this decision lets either build. Work goes on in the same worktree, branch and PR. A PR that Claude Code built, wholly or in part, gets a `pr-reviewer` review of its head before the author is asked to merge, also on a `codex/` branch, where `merge-ready` doesn't wait for it. There the reviewer ticks the boxes, and every P1 is fixed first. Existing CI, task row and branch requirements apply.

This changes the work of the development agents. PCS behavior and user journeys are unchanged.
