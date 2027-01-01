# Using Orca

Orca may launch and watch the agents. The rules in [AGENTS.md](../AGENTS.md) and [From a task to its merge](releasing.md#from-a-task-to-its-merge) still decide branches, roles and the task list; these add what is specific to Orca.

- **Worktrees come from `scripts/task.mjs start`,** never `orca worktree create`: Orca picks its own branch name and folder, which fail CI's branch check, and its parent link sets no git base for a stack (decision 0046). Then start the assigned agent in that worktree with `orca agent launch --agent <claude|codex> --worktree path:<abs path to ../ub-<task-id>>`.
- **Use `--agent codex` for the remaining 0.26.0 builds** under [0201](../decisions/0201-codex-builds-the-rest-of-0-26-0.md). When Codex reaches its limit and the author asks, `--agent claude` goes on in the same branch. Their independent review is by a fresh session that didn't build it, Codex or the `pr-reviewer` sub-agent. Otherwise, use `--agent claude` for builds (0044, 0063, 0182). Ask the author before launching Claude Code for 0.26.0.
- **Never launch a worker with `--worktree current` from the main checkout:** Orca registers the repo at that path, and it stays on a clean `main` (decision 0038).
- **`build/TASKS.md` is the task list.** Orca's card status, Runs and Tasks are a view of the work; they don't replace a row's status (decision 0044).
- **Wait on a worker or a PR through its notification,** or with Monitor. A `sleep` followed by a poll is blocked in Claude Code.
