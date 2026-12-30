# Which skill each phrase starts (CC-785)

Decision [0195](../../decisions/0195-twelve-skills-in-one-repository.md) §3: what each phrase starts is measured on 0.25.0 before any skill changes, in Claude Code and Codex. CC-786 runs the same phrases on the merged skills.

| File | What |
|---|---|
| [phrases.json](phrases.json) | 114 phrases: three in English and three in Spanish for each of 0.25.0's 19 skills. In each three, at least one is in words no guide uses (`own`); the others are the guides' and the skills' own phrases, with made-up names |
| [run.mjs](run.mjs) | Asks each phrase in a new session and records the skill it opens |
| [tools.mjs](tools.mjs) | The made-up Notion and web tools of those sessions. Each finds nothing and calls nobody |

**Status:** not run with a model yet.

## Run it

Needs the two agents' test logins ([how to make them](../memory-0.12/native/README.md#logins)). It needs no Notion space and no token.

```sh
node eval/skills-0.26/run.mjs --package 0.25.0 --out <new folder> --claude-config <folder> --codex-home <folder>
```

| Option | Meaning |
|---|---|
| `--runs <n>` | asks each phrase n times (default 1) |
| `--skills <name,…>`, `--agents <name,…>` | only those skills' phrases, or one agent |
| `--jobs <n>` | sessions at once for each agent (default 2) |
| `--timeout <s>` | the longest session (default 180) |

It writes `results.json` and `results.md`, which name the package, each agent's version and its model. It exits 1 when a session could not run, as at a usage limit: those are left out of the counts, never counted as wrong.

## What is measured

- **The brain** is [the reference brain](../reference-brain/README.md) with the package's own skills and rules, and setup finished. Each session has a new copy. `brain-workflow` and `brain-workflow-adopt` are asked in a linked repo, where that work is done; the others in the brain.
- **The skill started** is the first one opened: Claude Code's `Skill` call, or a command or read that names its `SKILL.md`. The session is stopped there, so nothing is carried out.
- **Right** means that the first call that opens a skill opens the expected one. Codex sometimes opens two in one command: that is right if one of them is the expected one, and `opened` keeps both.
- **Wrong** is another skill, a reply with none, or none by the time limit.

## Compare two packages

- Same `phrases.json` (its hash is in the results), same `--runs`, and the agents' versions and models named beside any difference.
- A renamed or merged skill is matched to its old name when the counts are read; the phrases stay as they are.
- One session for each phrase is a small sample. For a skill whose count drops, run both packages again with `--runs 3 --skills <name>`: 0.25.0 stays published, so it can always be measured again.
