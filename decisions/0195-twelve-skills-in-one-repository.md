# 0195 — Twelve skills, in one repository

**Status:** Accepted (by the author on 2026-12-30: "yes to all eight decisions", 0190 to 0197)
**Date:** 2026-12-30
**Release:** 0.26.0
**Amends:** [0059](0059-shared-skills-and-connected-workflows.md) (a repository of skills beside this one); [0072](0072-ultimate-assistant.md) §1 (the skill Ultimate Assistant); [0095](0095-the-skills-repo-has-its-own-readme.md) (the skills repository's own pages); [0168](0168-where-the-product-s-skills-live.md) §4 (the public copy each release sends there); [0188](0188-the-scope-review-of-0-25-0.md) §8 (three of its four skills become pages, and one becomes a line)
**Keeps:** [0168](0168-where-the-product-s-skills-live.md): skills are written in `brain/`, in the product's own PR; [0059](0059-shared-skills-and-connected-workflows.md)'s fixed, tested set of skills for each brain; [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §6 (a skill you made your own stays yours); the credits in `skills-provenance/`
**Amended by:** —

## Context
There are 19 skills, and several share their phrases. Since 0168 all of them are written here. The other repository holds only a copy of each release, and a release can't be made without it.

## Decision

### 1. Twelve skills

| Skill | Today |
|---|---|
| `brain-query`, `brain-ingest`, `brain-catch-up`, `brain-setup`, `brain-howto`, `brain-sync`, `brain-apply`, `brain-weekly-review`, `brain-reflect`, `brain-repos` | The same ten |
| `brain-tasks` | `ultimate-assistant`, `brain-workflow` and `brain-workflow-adopt` |
| `brain-connect-notion` | It takes in `brain-notion-change`. The part that changes the product's own design moves out of the user's skills, to this repository |

- **`brain-grilling`, `brain-research` and `brain-to-questionnaire` become pages in Notion's Skills,** which any AI can follow.
- **`brain-wait-what` becomes one line in the rules.**
- **If chat apps can't use a page in Skills** (trial 4 of [0190](0190-work-in-notion-with-any-ai-in-0-26-0.md)), 14 stay: `brain-grilling` and `brain-research` too, and the questionnaire goes into `brain-query`.

### 2. The old names
- **The upgrade moves the schedule.** The weekly review's schedule names `ultimate-assistant` today and would stop. It is paused, changed, tried and started again.
- **Each linked folder is updated and checked,** since it holds its own copies.
- **A skill the user made their own is never removed.** The upgrade names it and says what replaces it.

### 3. A merge must earn its place
What each phrase starts today is measured first, in both agents. A merged skill must be picked as often as before. **If it isn't, that merge waits,** and the others go on.

### 4. One repository
- A release reads its skills' version here and is made without the other repository.
- That repository is archived in the clean-up ([0190](0190-work-in-notion-with-any-ai-in-0-26-0.md) §5), after an upgrade and a return both worked without it. Its releases stay online.

## Where each part is built
CC-785 (the measure), CC-786 (§1 to §3), CC-789 (§4).

## Consequences
- `spec/skills-delivery.md` §8 to §10 and `spec/surface.md` change before the code.
- `snapshot.config.json`: its range, and the skills a linked folder gets.

## Not taken
- **One skill for everything:** it would be long, and read whole for each request.

## Evidence
- `brain/` (19 folders), `src/lib/schedule.ts` (the weekly review's skills), `snapshot.config.json`, at 0.25.0.
