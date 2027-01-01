# Which skill each phrase starts (CC-785)

Decision [0195](../../decisions/0195-twelve-skills-in-one-repository.md) §3: what each phrase starts is measured on 0.25.0 before any skill changes, in Claude Code and Codex. CC-786 runs the same phrases on the merged skills.

| File | What |
|---|---|
| [phrases.json](phrases.json) | 114 phrases: three in English and three in Spanish for each of 0.25.0's 19 skills. In each three, at least one is in words no guide uses (`own`); the others are the guides' and the skills' own phrases, with made-up names |
| The same file, `places` | A group of its own: 16 phrases, eight in each language, that name a domain, an area or a project |
| [briefs.mjs](briefs.mjs) | Finds which briefs a session read, and adds the project called Home that one phrase needs |
| [run.mjs](run.mjs) | Asks each phrase in a new session and records the skill it opens |
| [tools.mjs](tools.mjs) | The made-up Notion and web tools of those sessions. Each finds nothing and calls nobody |

**Status:** run on 0.25.0 on 2026-12-30: [RESULTS.md](RESULTS.md).

## Run it

Needs the two agents' test logins ([how to make them](../memory-0.12/native/README.md#logins)). It needs no Notion space and no token.

```sh
node eval/skills-0.26/run.mjs --package 0.25.0 --out <new folder> --claude-config <folder> --codex-home <folder> \
  --claude-model claude-opus-5-6 --codex-model gpt-6.3-astra --keep-out <folder,…>
```

| Option | Meaning |
|---|---|
| `--runs <n>` | asks each phrase n times (default 1) |
| `--groups <skills,places>` | only one group (default both) |
| `--skills <name,…>`, `--agents <name,…>` | only those skills' phrases, without the places, or one agent |
| `--after <earlier run>` | asks only the sessions that run has as `not run`, and joins both. Same package, list, `--runs` and `--anchor`, or it refuses |
| `--keep-out <folder,…>` | folders no session can read, such as your own brain: the sandbox refuses them |
| `--claude-model <name>`, `--codex-model <name>` | the model of each agent. Without it, the login's default, which can change by itself: name it in a run to compare |
| `--jobs <n>` | sessions at once for each agent (default 2) |
| `--timeout <s>` | the longest session (default 180; a phrase that names a place gets at least 300) |

It writes `results.json` and `results.md`, which name the package, each agent's version and its model. The results also keep the runner's commit, the models asked for and how many folders were closed, never which. Codex's own app connectors are always off. It exits 1 when a session could not run, as at a usage limit: those are left out of the counts, never counted as wrong.

**A run in two parts** (a rule set on 2026-12-30, before the second part of the first run was made). A session that ended in a skill, a reply or a timeout keeps that first result, right or wrong, and is never asked again. Only one that is `not run` takes its result from the later part. The results name each part, its agents and when it started.

## What is measured

- **The brain** is [the reference brain](../reference-brain/README.md) with the package's own skills and rules, and setup finished. Each session has a new copy. `brain-workflow` and `brain-workflow-adopt` are asked in a linked repo, where that work is done; the others in the brain.
- **The skill started** is the first one opened: Claude Code's `Skill` call, or a command or read that names its `SKILL.md`. The session is stopped there, so nothing is carried out.
- **The session's folder has a neutral name.** Both agents are shown the folder they work in, so its name gives neither the phrase nor its skill; `folder` in the results says which it was.
- **Right** means that the first call that opens a skill opens the expected one. Codex sometimes opens two in one command: that is right if one of them is the expected one, and `opened` keeps both. A pattern such as `brain-workflow*/SKILL.md` opens each skill it matches; a search over the skills' files (`grep`, `rg`) by pattern opens none.
- **Wrong** is another skill, a reply with none, or none by the time limit.

## Places named

For the piece of 0.26.0 that opens a place's brief when the user names it. On 0.25.0 it is a baseline, so nothing here is right or wrong, and it isn't in the skills' counts.

- **The session runs to its reply,** which is kept in the results. The first skill opened, and every brief read before that reply, are recorded.
- **A brief is read** when a call's output shows the start of its text beside its id or path. A search that only lists it doesn't count. The number in brackets says how many calls came before.
- **Beside it, the briefs of the place named.** "None" where the new piece should open none: two places called Home, a name that no place has, and a request that only files a task.
- **Notion is made up and empty here,** so these replies say nothing about reading a project's tasks.

## Compare two packages

- Same `phrases.json` (its hash is in the results), same `--runs`, the same models by name (CC-786: `claude-opus-5-6` and `gpt-6.3-astra`, as this run had), the same number of closed folders, and the agents' versions named beside any difference.
- The phrases stay as they are, under 0.25.0's 19 names. When the package has no skill of that name, the one expected is what replaced it (`RETIRED_SKILLS` in `src/lib/own-skills.ts`), and the table names both. `brain-wait-what` has none: a reply that opens no skill is right, and any skill is wrong.
- One session for each phrase is a small sample. For a skill whose count drops, run both packages again with `--runs 3 --skills <name>`: 0.25.0 stays published, so it can always be measured again. The package under test writes the brain's views itself, so an older one runs on today's reference brain; that brain has changed since this run, so name the runner's commits too.
