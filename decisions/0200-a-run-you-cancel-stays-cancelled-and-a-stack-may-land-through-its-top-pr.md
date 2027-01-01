# 0200 — A run you cancel stays cancelled, and a stack may land through its top PR

**Status:** Proposed (accepted when the author merges CC-813's PR)
**Date:** 2027-01-01
**Release:** 0.26.0 (process; CC-813)
**Amends:** [0179](0179-the-tests-run-in-parts-and-macos-runs-on-main.md) §3 ("GitHub's reason for the cancel isn't read, so a job cancelled by hand starts again too") and [0184](0184-the-macos-tests-run-in-parts-too.md) §3; [0046](0046-stacked-task-branches.md) ("The user merges bottom-up")
**Keeps:** the rest of 0179 §3 and 0184 §3: three attempts in all, only for an open PR's head or `main`'s newest commit, and not while another run covers it; the reviewer's pass on every PR; the author alone merges

## Context
`rerun-macos` restarted runs that the author's account had cancelled by hand, because their commit was still an open PR's head. On 2026-12-31 that used up to about 370 of 2,230 Mac minutes. GitHub does say who cancelled a run, in the notes (annotations) of its cancelled jobs.

In 0.25.0 the author let three stacks reach `main` through their top PRs, each time as an exception to 0046.

## Decision

### 1. A run cancelled by hand isn't restarted
Before it restarts a run, `rerun-macos` reads the annotations of the run's cancelled jobs. When one begins "The run was canceled by" or "The run was canceled forcefully by", the run stays cancelled. Every other reason is treated as before: a lost runner starts again, and so does a run that a newer one replaced, when 0179 §3's limits allow it. When the annotations can't be read, nothing is restarted and the job fails, as for anything else it can't read.

### 2. A stack may land through its top PR
The top PR may be merged alone once every PR below it has the reviewer's pass on a head that the top PR holds. It takes `main` as its base, its own head has the reviewer's pass, and CI's required jobs pass there. That is one merge and one CI run for the stack. Bottom-up stays possible.

## Consequences
- A run cancelled by hand on `main` stays cancelled too, and `release.mjs` refuses until someone reruns it, with a message of its own that gives the command.
- A cancel by hand counts for the whole run, also when other jobs of it were cancelled for another reason.
- If GitHub changes its words, a run cancelled by hand starts again, as before this decision.

## Evidence
Annotations read from GitHub's API on 2027-01-01:

| Run | What its cancelled jobs say |
|---|---|
| 53057558541, attempt 1 | "The run was canceled by @…", on some jobs with "The operation was canceled." |
| 53057558541, attempt 2; 53066466599, all three attempts; 53068505989, attempt 1 | "The run was canceled forcefully by @…" |
| 53068505989, attempt 2 | "Canceling since a higher priority waiting request for ci-978 exists"; its `test-windows` was then cancelled by hand |
| 51342042405 | "The job was not acquired by Runner of type hosted even after multiple attempts" |

"The operation was canceled." stands beside more than one reason, so it tells nothing.
