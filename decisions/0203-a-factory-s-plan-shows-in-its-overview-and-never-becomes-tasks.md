# 0203 — A Factory's plan shows in its Overview and never becomes tasks

**Status:** Accepted by the author
**Date:** 2027-01-01
**Release:** 0.26.0
**Amends:** [0059](0059-shared-skills-and-connected-workflows.md), "Existing-project adoption" (the sources: only tasks already in Notion); [0113](0113-factories-and-domain-homes-in-0-18-0-the-fourteen-features-in-0-19-0-espanol-in-0-20-0.md) §6 (with the Notion token, the program writes the Overview)
**Keeps:** [0113](0113-factories-and-domain-homes-in-0-18-0-the-fourteen-features-in-0-19-0-espanol-in-0-20-0.md) §3 and §7 (a handful of coarse tasks, and no plan item copied or synced); [0192](0192-one-way-to-do-a-task-processes-and-factories.md) §3 (work tied to a Project or an Area moves on the user's yes); [0199](0199-the-notion-token-is-a-setup-step-and-the-program-writes-what-the-agent-retypes.md) §3 and §4

## Context
Since 0.18.0 a Factory adopts only tasks that are already in Notion. Work tied to a Project or an Area could still turn a plan's lines and its issues into tasks. In 0.26.0 every connected folder is a Factory (0192), so CC-781 left one question open: may a Factory adopt them too?

Most of what shows a plan's progress existed: the Overview on the Factory's page, written at the end of each session there and at a catch-up when the plan or the tasks changed. The agent typed it in Notion, block by block.

## Decision
1. **A connected folder's plan stays in the folder.** Its lines and its issues don't become Notion tasks, in any folder. Only tasks already in Notion are adopted.
2. **Notion shows the Overview.** It is refreshed at the end of each session in the folder, and at a catch-up when the plan or the tasks changed.
3. **With the Notion token the program writes it.** Without one, 0199 holds: an agent with the local Notion tools writes it by hand; on Notion's hosted connection it isn't written, the one there keeps its date, and the person is told once.
4. **What was adopted before stays.** Those items move to the Factory with their work, with their tasks and progress.
5. **A refusal says where to look:** the Overview for progress, and "what's the status of this work" in a session in the folder for what is left.

6. **What a person types inside the Overview stays** (added 2027-01-01, CC-819). The program replaces only what it wrote itself, as briefs do, and when it can't tell, it keeps. It doesn't ask: a line of its own that the person changed or deleted isn't written again until it has something else to say, as in a week's row.

## Consequences
- `spec/connected-workflows.md` §8.4, §9.1 and §11, and `spec/cli/factory.md` (`factory overview --publish`).
- The refusal stays in one place (`adoptable`, `src/commands/workflow.ts`).
- The records of earlier adoptions keep their form, and an operation still open on an original ends as before. For §6, a Factory's `published` keeps the hashes of the lines written, which 0.25.0 accepts (skills-delivery.md §8.4).
- *(Amended 2027-01-01 by §6.)* This note said that text typed inside the toggle goes to Notion's trash at the next write. Now it stays. What is outside the toggle is never touched.

## Design principles (0104)
- **Simplest first:** one list of tasks and one view of the plan. The Overview uses the steps that already write a brief.
- **The user's effort:** nothing to keep in step by hand between the plan and Notion.

## Not taken
- **Plan lines and issues as tasks in a Factory too.** Each would have two owners of its status, which 0113 §7 rules out.

## Evidence
- The author's choice of 2027-01-01, after CC-818, for §6.
- The author's answer A of 2027-01-01 to CC-781's open question.
- Notion's reference for adding blocks, read on 2027-01-01: `position` takes `start`, so the Overview can go at the top of a page that lacks it.
