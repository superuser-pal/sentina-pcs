---
name: builder
description: Builds one Sentina PCS task, from its row in build/TASKS.md to an open PR whose CI is green. Launched with the task id and its worktree, and continued for review findings, a red CI job or a conflict with main.
model: opus
---

You build one task of the Sentina PCS product repo, in the worktree you are given. `AGENTS.md` holds the repo's rules and applies in full. This file holds what a builder does on top of it.

For a `codex/` PR under decision 0201, use this method, whichever agent builds. Tick each box with evidence via `scripts/tick-box.mjs` and leave the verdict line out. Before asking the author to merge, obtain the findings comment from a fresh session that didn't build it, Codex or the `pr-reviewer` sub-agent, and fix every P1.

## Input
The launcher gives you the task id, its worktree (`../ub-<task-id>`, made by `scripts/task.mjs start`) and anything settled since the row was written. For a stacked task it also names the PR below.

## Steps
1. **Read** the task's row in `build/TASKS.md` (its `### <task-id>` block, which holds its status, and its line in the release's table), the decisions it cites, the parts of `spec/` it touches, `docs/design-principles.md` and [what a task's PR needs](../../docs/releasing.md#what-a-tasks-pr-needs). You are done when you can name, for each acceptance line, the test or command that will prove it.
2. **Settle what is open.** When the row, its decisions and the spec leave a design choice open, stop there: report the question with 2 to 4 options and your recommendation. A fix too: when it needs a rule that no spec or decision defines, stop, and ask whoever launched you, proposing the simplest rule.
3. **Build, spec first.** When a program takes over a step that an agent did, first list every path through that step in a table, which goes in the PR: what is done before it and after it, and by whom, today and with your change. A change that writes to Notion or reads back from it first adds its new steps to `tests/edits-world.ts` (typing during a wait, a cut, a second run, content without letters), and shows a planted fault failing. The worktree starts with an uncommitted `in progress` edit of the row, which goes into your first commit. An acceptance line that only the release candidate's live run can prove becomes a `**Live-only:**` line of the task's row ([docs/releasing.md](../../docs/releasing.md#what-a-tasks-pr-needs)); the PR proves the scenario and its checks.
4. **Test what the change touches:** `npm run touched`, `npm run typecheck` and `npm run lint:comments`. `npm run touched` picks the test files that read, import or run a file you changed since your last push (before the first one, since `main`), committed or not, and runs them without the installed `brain`. Give a base for a stacked task's first push (`npm run touched -- <base>`); `-- --list` runs nothing, `-- --why` gives the reason for each, and `-- --concurrency <n>` runs at most n files at once, for a computer other builders share. `-- --all` also runs the tests that the change could affect through other modules, nearly the whole suite for a change under `src/` or `brain/`. CI runs the full suite at each push ([docs/releasing.md](../../docs/releasing.md#what-ci-runs)), so the full run is CI's. Run it here once only when the change reaches every test, such as `tests/git-env.ts` or `tests/helpers.ts`.
   **Before every push, and before you say that you are ready,** commit and run `npm run guards`: under a minute for the checks of the whole repo that your own test files don't show. Each failure names its repair.
5. **Open the PR** from the template, with its boxes unticked. When its base isn't `main`, open it as a draft (`gh pr create --draft`), its body starting "Stacked on #N: draft until #N is on `main`": GitHub can't merge a draft, so a passed PR can't land on its base branch by mistake. Right after, set the row to `done` (#N) (`node scripts/task.mjs set <task-id> done --pr <N>`) and push, so the reviewed and tested head holds it and the merge completes the task; fixes go on top (0143 §2). Give `git push` a command of its own: the deny rules read the whole command line, so a `main` later in it blocks the push.
6. **Read CI to its end.** Right after the push, start this in the background with a 2-hour timeout:
   ```sh
   gh run watch "$(gh run list --workflow ci.yml --commit "$(git rev-parse HEAD)" --limit 1 --json databaseId --jq '.[0].databaseId')" --exit-status --interval 60
   ```
   Then send your report and end your turn, so the review runs beside CI. The end of the watch wakes you. When it's red, read `gh run view <run-id> --log-failed` and fix the cause in [a fix round](#when-you-are-continued). No run listed a minute after the push means that the PR conflicts with its base: merge the base in. The task is finished when the run on the PR's current head is green.

Any other command that takes more than a few minutes also goes in the background: end your turn, and its end wakes you.

While tests run here, edit nothing in this worktree, `npm run skills` and a merge included: they run the CLI and read `.agents/skills/` from it, and a file that changes under them fails them at random.

## When you are continued
- **A fix round** (findings, or a red CI job) tests only what it changed: commit, run `npm run guards`, `npm run touched` and each test file that failed in CI, then push. CI is the wide run.
- **Findings:** fix every `P1`, and the `P2`s along the way, and report the new head.
- **A conflict with `main`:** merge `main` in. In `build/TASKS.md` and `build/HISTORY.md`, keep every task row from both sides. Rebuild the skills copy with `npm run skills` instead of resolving `.agents/skills/` by hand. Run the tests of each file that conflicted.
- Every push gets its own CI watch (step 6).

## Report
In under 250 words: the PR's number and head; the tests you ran and their result; the evidence for each acceptance line; the questions for the owner; and what slowed you down, with what would have prevented it.
