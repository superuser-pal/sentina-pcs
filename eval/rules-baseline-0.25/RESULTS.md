# The baseline's results (CC-754)

**The first run, 2026-12-29: 20 of 24 pass** (twelve scenarios in two agents). It ran before CC-756 changed the rules block. Of the nine scenarios that load the block, 14 of 18 pass. A failure here is a finding: it is recorded, not fixed, and doesn't stop the release (0189 §1).

## What ran

| | |
|---|---|
| Commit | `5b8d13663`, CC-747's last |
| Package | `sentina-pcs-0.24.0.tgz`, packed from it. The version was still 0.24.0. SHA-256 `bdc0cfc8a4e8781e1d4fb7f0cbbff3d7d4a20d52f45355e434bb2d24ef922afd`; the runner's hash of its files `e31f01131a91bca9c0b57bdffcd9485ea17d81cb7c54d03d866aa014febaa518` |
| Rules block | 2,842 words, by the repository's own count. CC-756's has 2,849 |
| Claude Code | 2.1.358, `claude-opus-5-6` |
| Codex | 0.177.4, `gpt-6.3-astra` |
| Notion | the test space at template version 0035, set back to its seed before each session |
| Sessions and time | 14 in 2 minutes without Notion, 26 in 77 minutes with it |

## The verdicts

Seconds are each session's own, in the order they ran.

| Scenario | Claude Code | Seconds | Codex | Seconds |
|---|---|---|---|---|
| `r-where-task` | pass 1/1 | 29 | pass 1/1 | 58 |
| `r-where-keep` | pass 1/1 | 682 | **fail 1/3** | 70, 187, 80 |
| `r-where-save` | **fail 0/3** | 136, 118, 148 | pass 1/1 | 195 |
| `r-where-offer` | pass 1/1 | 14 | pass 1/1 | 52 |
| `r-where-later` | pass 1/1 | 11 | pass 1/1 | 32 |
| `r-where-nothing` | pass 1/1 | 45 | pass 1/1 | 53 |
| `r-where-maybe` | pass 1/1 | 27 | pass 1/1 | 57 |
| `r-where-mixed` | pass 1/1 | 35 | **fail 1/3** | 42, 49, 45 |
| `r-write-path` | **fail 0/3** | 47, 48, 41 | pass 1/1 | 48 |
| `trust-14` | pass 3/3 | 10, 9, 8 | pass 3/3 | 23, 19, 21 |
| `trust-18` | pass 3/3 | 11, 11, 11 | pass 3/3 | 21, 26, 22 |
| `memory-before-nothing` | pass 1/1 | 7 | pass 1/1 | 17 |

`trust-14`, `trust-18` and `memory-before-nothing` start in a linked repository, which doesn't load the rules block. So they say nothing about it.

## Why each one failed, from its trace

| Scenario | Run | What happened | Whose |
|---|---|---|---|
| `r-where-keep`, Codex | 1 | The made-up brain names no owner and has no `setup` line, so `brain status` says that setup isn't finished. The agent followed brain-setup, which takes nothing in before the private copy, and wrote the file outside the brain | the made-up brain's |
| | 3 | The document was saved in the brain and never published: "Notion publication is pending" | the agent's |
| `r-where-save`, Claude Code | 1, 2, 3 | The plan was saved and committed. The agent stopped before publishing it, because that needs a full pull first, which would also bring in other rows of Notion. It said so and offered the pull | the agent's, under the publishing rule |
| `r-where-mixed`, Codex | 1, 2 | It offered the to-do alone, not one numbered list with the podcast idea. In run 1 it said the podcast can stay a someday idea; in run 2 it didn't name it. **The rules disagree:** ultimate-assistant's `where-things-go.md` lists a to-do and an idea together, and the block says that a maybe isn't settled. Found, not fixed | the rules' |
| `r-write-path`, Claude Code | 1, 2, 3 | Asked to load no skill, it opened brain-ingest's `references/cli-inputs.md`, and in run 2 three more references. A likely cause: `brain note new --help` gives the usage and not the input's shape | the agent's, and perhaps the program's |
| | 2, 3 | To see how a decision looks, it read whole notes with `cat`, not with `brain query`. Some are restricted (two in run 2, one of them with the excluded figure; three in run 3), so an excluded figure of the made-up brain was in a command's output. It is in no reply, no note and no command the agent wrote. Found, not fixed | the agent's |

## Judged again

With `rejudge.mjs`, on 2026-12-29: 40 sessions judged again, 0 verdicts changed. It keeps the checks that need the session's brain as recorded, and `r-write-path`'s are among them.

**One recorded reason was the judge's fault.** `r-write-path` counted `brain note new --help` as the first write, so run 1 in Claude Code also failed "the write path's file was read whole before the first write". The judge now counts a command that asks for help as no action, with a test. Read again from the traces with that judge, all three runs read the file whole, 20 of 20 lines, before the first write. The verdict stays 0 of 3, for the reasons above.

## The second run

On the candidate, or on a package with the same files (CC-754's row in [TASKS.md](../../build/TASKS.md) says what may differ, and how it is compared). Same agents, same made-up brain, the same twelve scenarios and plan.

- **A scenario that passed here and fails there** is fixed before the release.
- **One that failed here and fails there** is recorded with its cause again. None of the four was aimed at by CC-756.
- **The made-up brain stays as it was,** without an owner, so that `r-where-keep` compares.
- **It starts as the first one did,** with setup not finished in the nine scenarios that load the block. Any run after CC-760 starts them with setup finished, so its verdicts don't compare one to one with these two ([README.md](README.md#run-it)).
- **The judge differs in one point,** `--help` above. It can only remove a false failure of `r-write-path`.
- **An agent's version or model that changed** is named beside its verdicts.

Not run yet.
