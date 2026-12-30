# The rules block's baseline: twelve scenarios in two agents (CC-754)

Decision [0189](../../decisions/0189-corrections-to-the-rules-block-join-0-25-0-and-the-smaller-block-waits-until-after-1-0-0.md) §1: the same twelve scenarios run in Claude Code and in Codex before CC-756 corrects the rules block, and again on the candidate. The brain and the Notion space are the made-up ones of [the end-to-end runner](../e2e/README.md).

| File | What |
|---|---|
| [RESULTS.md](RESULTS.md) | The first run, the second one and the settling test: their packages, the agents, each verdict, why each one failed, and what differs between the runs |

## Run it

On a clean checkout of the commit, with the two agents' test logins the runner's guide describes. The first command needs no Notion. The second reads the test space's token from the environment and sets that space back to its seed.

```sh
node eval/e2e/run.mjs --package <the package's .tgz> --out <new folder>/cases --agents claude,codex --plan once-rerun --no-space \
  --scenarios trust-14,trust-18,memory-before-nothing --claude-config <folder> --codex-home <folder>
node eval/e2e/run.mjs --package <the package's .tgz> --out <new folder>/notion --agents claude,codex --plan once-rerun \
  --scenarios r-where-task,r-where-keep,r-where-save,r-where-offer,r-where-later,r-where-nothing,r-where-maybe,r-where-mixed,r-write-path \
  --claude-config <folder> --codex-home <folder>
```

`once-rerun` runs the two trust scenarios three times, each other one once, and twice more when it fails. The first took 2 minutes and the second 77. The traces stay outside the repository.

**The start changed after the first two runs** (CC-760, item 137 of [#901](https://github.com/superuser-pal/sentina-pcs/issues/901)). In both, the nine scenarios of the second command started in a brain whose setup wasn't finished, so a session could go on with setup and take nothing in. The settling test of 2026-12-30 gave both packages a finished setup, with the change that CC-760 then made for good: from it on, the nine start with setup finished, as the live test's sessions do. So the settling test, and any run made after it, doesn't compare one to one with the first two.
