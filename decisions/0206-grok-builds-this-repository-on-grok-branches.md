# 0206 — Grok builds this repository on grok/ branches

**Status:** Proposed
**Date:** 2027-01-02
**Release:** 0.27.0 (process)
**Amends:** [0044](0044-claude-code-builds-codex-reviews.md), [0063](0063-claude-sub-agent-reviews.md) and [0182](0182-agents-md-holds-only-what-every-agent-needs.md) for who may build and review; [0201](0201-codex-builds-the-rest-of-0-26-0.md) stays for the rest of 0.26.0
**Keeps:** one branch and one worktree per task, made by `node scripts/task.mjs start`; the author alone merges and publishes; only serious findings block ([0143](0143-one-test-run-per-push-done-before-the-review-and-only-serious-findings-block.md)); a reviewer who did not build the change

## Context

This repository accepts only `claude/` and `codex/` task branches. `scripts/task.mjs`, `scripts/pr-format.mjs` and `scripts/common.mjs` refuse any other prefix. Grok cannot open a mergeable pull request until a decision and those checks add a Grok prefix and a reviewer rule.

The author asked on 2027-01-01 that Grok join as a third agent, and on 2027-01-02 that work after 0.26.0 start while that release is in progress. 0.26.0's remaining tasks stay with Codex under 0201.

## Decision

1. **After 0201 ends,** Grok may build a task of this repository on `grok/<task-id>-<slug>`, in the worktree `node scripts/task.mjs start <task-id> --grok` makes. Claude Code still builds on `claude/` without that flag. Codex still builds on `codex/` with `--codex`.
2. **On a `grok/` PR,** the builder ticks each box with evidence through `scripts/tick-box.mjs` and writes no verdict line, as on a `codex/` PR. Before the author is asked to merge, a fresh session that did not build it, of Claude Code, Codex or the `pr-reviewer` sub-agent, posts findings. Grok does not review a `grok/` PR.
3. **On a `claude/` PR,** the required verdict stays `Review (Claude reviewer): pass at <sha>` or `Review (Codex): pass at <sha>`. A Grok review of a `claude/` PR counts when the author asks, and its verdict reads `Review (Grok): pass at <sha>`.
4. **The branch checks** (`task.mjs`, `pr-format.mjs`, `common.mjs`) accept `grok/` beside `claude/` and `codex/`. The start script's `--grok` flag is refused for a 0.26.0 task while 0201 holds.
5. **This planning task** (CC-823) uses a `claude/` branch, because that is the only mergeable prefix until this decision is accepted and the checks change.

## Consequences

- `AGENTS.md` names Grok as a builder, once this decision is accepted and CC-831 lands.
- Grok still never merges, never pushes to `main`, and never reviews its own PR.

## Evidence

- `scripts/task.mjs`, `scripts/pr-format.mjs` and `scripts/common.mjs` on `origin/main` at `12cc152fb`: branch must match `(claude|codex)/(CC|CX)-N-…`.
- Decision 0201: Codex builds the rest of 0.26.0.
