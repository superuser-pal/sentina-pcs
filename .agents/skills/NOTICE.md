# Notice

Sentina PCS ships the managed `brain-*` skills from [its product repository](https://github.com/superuser-pal/sentina-pcs). Its npm package and product Git tag carry the same snapshot. The [sentina-pcs-skills repository](https://github.com/superuser-pal/sentina-pcs-skills) retains the prior `brain-v` releases and its Git history. Starting in 0.26.0, releases use the product repository alone.

The skills lineage began as a copy of [mattpocock/skills](https://github.com/mattpocock/skills) by Matt Pocock under the MIT licence in [LICENSE](LICENSE). Sentina PCS is unaffiliated with Matt Pocock. The product keeps the imported fork and upstream revisions in `skills-provenance/import.json` and `skills-provenance/upstream.json`. The shipped manifest records the upstream repository and commit in `upstream`. His general skills are available from his own repository.

## Product-owned paths

The product contributors maintain `brain/`, `snapshot.config.json`, and the attribution records in `skills-provenance/`. The `.agents/skills/` copy is generated from those paths. The original upstream copyright and licence cover the upstream material identified here.

## Texts that follow a skill of Matt Pocock's

Sentina PCS contributors wrote these texts for the brain after reading the corresponding skills at the recorded upstream commit. The paths on the right are in Matt Pocock's repository.

| Product text | Upstream skill |
|---|---|
| `brain/brain-query/references/grilling.md` | `skills/productivity/grilling` and `skills/productivity/grill-me` |
| `brain/brain-query/references/questions.md` | `skills/productivity/to-questionnaire` |
| `brain/brain-query/references/research.md` | `skills/engineering/research` |
| “Wait, what?” in the brain rules in `templates/brain/AGENTS.md` | `skills/productivity/wait-what` |

The historical fork also contains humanizer by [Siqi Chen](https://github.com/blader/humanizer), under the MIT licence. Its licence and recorded source commit remain in that repository's `third-party/humanizer/` folder.
