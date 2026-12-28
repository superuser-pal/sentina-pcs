# 0187 — The rules-block trial and the language discussion move to 0.25.0

**Status:** Accepted (by the author on 2026-12-27)
**Date:** 2026-12-27
**Release:** 0.24.0 (CC-727)
**Amends:** [0181](0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md), its consequence that CC-680 stays in 0.24.0
**Keeps:** [0139](0139-a-wrap-up-offered-once-and-a-word-budget-before-the-rules-block-is-split.md) §3 and [0175](0175-the-rules-block-cap-is-2-850-words-until-the-split-trial.md) (what must pass before text leaves the rules block, and its cap until then); the rest of 0181; [0180](0180-a-release-s-live-test-takes-at-most-two-hours.md)'s list and its two hours

## Context
`release.mjs` refuses a version while one of its rows is open, and nothing merges between a candidate and its release. With CC-714 merged, two rows would still hold 0.24.0:

- **CC-680, the shorter rules block.** It needs `r-write-path` to pass in Claude Code and in Codex, then the author's yes. 0.24.0 uses no Codex.
- **CC-411, how pre-release versions come out and how English and Spanish are managed.** It waits for a session the author opens. Its questions, such as what testers install, matter when the beta opens, which is on 0.25.0.

## Decision
1. **CC-680 moves to 0.25.0.** Its rule doesn't change: no text leaves the block until `r-write-path` has passed in both agents and the author has said yes after that. The one Codex run still needs the author's permission. Until then the block stays whole.
2. **CC-411 moves to 0.25.0,** to be settled before the beta opens. It also answers who keeps the Spanish template in step, what testers install, and whether release notes are in Spanish.

## Consequences
- 0.24.0 ships with the rules block whole, its trial file beside it, as in 0.23.0. Nothing a user sees changes.
- Until CC-411 is settled, releases are cut as `docs/releasing.md` says, and 0106 §5 stands as 0181 changes it.
- 0.25.0 can't be released while either row is open: each is done, dropped or moved again by then.

## Evidence
- The author's answer of 2026-12-27 to the proposal to move both rows: "yes, i agree".
- The rows and their conditions: CC-680 and CC-411 in [build/TASKS.md](../build/TASKS.md).
