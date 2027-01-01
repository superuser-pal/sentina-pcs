# Notice

Sentina PCS ships the agent skills that each brain pins, the `brain-*` skills, from [its product repository](https://github.com/superuser-pal/sentina-pcs). From 0.26.0 its npm package and its Git tag carry the same snapshot, and no other repository takes part in a release.

The skills began in a copy of [mattpocock/skills](https://github.com/mattpocock/skills) by Matt Pocock, under the MIT licence in [LICENSE](LICENSE). That copy is [sentina-pcs-skills](https://github.com/superuser-pal/sentina-pcs-skills), which keeps its full Git history and the releases through 0.25.0. Sentina PCS is not affiliated with or endorsed by him.

The commit of his repository last read is in `skills-provenance/upstream.json`, and the one of sentina-pcs-skills that the skills were taken from in `skills-provenance/import.json`, both in the product repository. The `upstream` of the `snapshot.json` beside this file names his repository and that commit too. His general skills are in his repository, where he maintains them, and in the history of sentina-pcs-skills.

## What each path is

Everything listed here is local, which is the word [LICENSE](LICENSE) uses: the Sentina PCS contributors' work, not Matt Pocock's.

| Path in the product repository | What it is |
|---|---|
| `brain/` | The operational skills |
| `.agents/skills/` | The copy built from `brain/`, which the package ships and each brain gets |
| `snapshot.config.json` | The range of the program the skills need, and the skills a linked folder gets |
| `skills-provenance/NOTICE.md`, `skills-provenance/upstream.json`, `skills-provenance/import.json` | This file, and the two commits above |
| The last paragraph of `skills-provenance/LICENSE` | The licence line for the paths above. The rest of `LICENSE` is Matt Pocock's, verbatim |

What sentina-pcs-skills holds beside them (its tools, its schemas, its own pages) is local too, and its own notice lists it.

## Texts that follow a skill of Matt Pocock's

Written for the brain by the Sentina PCS contributors, from his skill of the same purpose, read at the commit in `skills-provenance/upstream.json`. The paths on the right are in [his repository](https://github.com/mattpocock/skills):

| Text | Follows |
|---|---|
| `brain/brain-query/references/grilling.md` | `skills/productivity/grilling` and `skills/productivity/grill-me` |
| `brain/brain-query/references/questions.md` | `skills/productivity/to-questionnaire` |
| `brain/brain-query/references/research.md` | `skills/engineering/research` |
| "Wait, what?", in `templates/brain/AGENTS.md` of Sentina PCS | `skills/productivity/wait-what` |

## Another author's skill, not in the product

humanizer, a general skill, was copied unchanged from [blader/humanizer](https://github.com/blader/humanizer) under the MIT licence (Copyright (c) 2025 Siqi Chen) into `third-party/humanizer/` of sentina-pcs-skills. Its licence is kept verbatim there as `LICENSE`, and its `ORIGIN.md` records the commit and the files copied. No release of Sentina PCS ships it and no brain installs it.

A skill of another author that the product ever ships carries its origin and licence in its own folder, and is listed here when it's added.

## To check an earlier release

Each tag `brain-v<version>` of sentina-pcs-skills is never moved or deleted. There, `node tools/verify-release.mjs --tag <tag> --repo <owner>/sentina-pcs-skills` rebuilds the tag and compares it with its release.
