# 0192 — One way to do a task, processes you approve, and every connected folder a Factory

**Status:** Accepted (by the author on 2026-12-30: "yes to all eight decisions", 0190 to 0197)
**Date:** 2026-12-30
**Release:** 0.26.0
**Amends:** [0133](0133-where-things-go-in-notion-and-tasks-for-the-brain-in-0-20-0.md) §7 (tasks for the brain: any connected AI, and To review before Done); [0059](0059-shared-skills-and-connected-workflows.md) (what closes a task; the destinations; the settings on a Project or an Area); [0113](0113-factories-and-domain-homes-in-0-18-0-the-fourteen-features-in-0-19-0-espanol-in-0-20-0.md) §3 and §4 (the statuses an agent sets; a Factory is the only destination); [0085](0085-the-template-keeps-a-system-callout-and-a-skills-database.md) §2 (the brain reads the processes in Skills, which it never did); [0018](0018-notion-tasks-mapping.md) (a tasks database of the user's own is offered the new status and fields)
**Keeps:** [0018](0018-notion-tasks-mapping.md): tasks are kept in Notion only; [0133](0133-where-things-go-in-notion-and-tasks-for-the-brain-in-0-20-0.md) §3: what an AI wrote is kept, never used as proof; the record of a connected folder's work and its claim (`spec/connected-workflows.md` §7, §8.4 and §12)
**Amended by:** —

## Context
There are two ways to give work to an AI. "Tasks for the brain" has no record of who took a task. Connected folders have one, with a claim that stops two agents from taking the same task. In both, an AI can mark its own work Done. A connected folder can hang from a Project, an Area or a Factory, and a Project and an Area carry four settings each for it.

## Decision

### 1. One loop
1. **You give a task to an AI:** Who does it is **AI**. Empty means it is yours.
2. **You ask for it.** An AI never starts one by itself.
3. **It agrees the plan with you,** unless the task follows a process you approved.
4. **It takes the task:** Doing. An AI that finds a task taken leaves it.
5. **It finishes: To review,** with one line on the page that links what it made.
6. **Only you mark it Done.** This holds for code too: a merged pull request brings its task to To review.
7. **The result is copied into the brain,** marked as an AI's work. It is never proof of a fact.

It is built on the connected-work record, not beside it.

**What a chat app can promise.** The program's claim protects Claude Code and Codex. A chat app has no program: it sets Doing, reads the task again and stops if someone else took it. Two chat apps that take the same task in the same moment can still both start. The guide says so.

### 2. Processes
- **A process is a page in Skills** that says how a kind of work is done. A task that follows one **links to it**, so no AI has to find it by itself. Projects get no process and no stage in 0.26.0.
- **It counts once you approve it in a session.** The brain keeps the exact text you approved.
- **If the text changed since, the AI asks again.** Approval is never read from Notion, which can't show who gave it ([0181](0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) §4).

Example: "Monthly report" says: take last month's figures, use the template, leave it in To review. You approve it once. In March someone adds "and send it to the client". The next task that names it shows that line and asks.

Whether a chat app also finds a process with no link is open until trial 4 of [0190](0190-work-in-notion-with-any-ai-in-0-26-0.md). Nothing here counts on it.

### 3. Every connected folder is a Factory
- The settings **Workflow, Work type, Logging level** and **Log artifacts** stop being used on Areas and on Projects, eight in all. A Factory keeps its own.
- **Work tied to a Project or an Area moves to a Factory** on the user's yes, one at a time. Until then it stays readable and nothing new is written under it.
- **With the Factories module off,** connecting a folder still makes a Factory: the same question says that a yes also turns the module on. A no connects nothing, and the folder isn't tied to a Project or an Area instead. This way was settled by Claude Code, and the author is told.

  Example: `Connect workshop-kit? It becomes a Factory in the Area Training, and this turns on Factories in Notion. (yes / no)`
- The eight fields are hidden, not deleted ([0190](0190-work-in-notion-with-any-ai-in-0-26-0.md) §5).

**A routine is not a process.** One routine from your own Notion ([0163](0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) §12) reads a table of yours to answer a question. It takes no task, needs no Factory and approves nothing.

## Where each part is built
CC-773 (the status and the fields), CC-779 (§1), CC-780 (§2), CC-781 (§3).

## Consequences
- `spec/connected-workflows.md` §3, §4, §5, §8, §11 and §15, and `spec/assistant.md`, change before the code. Today §5.2 lets a merged pull request close a task.
- `Doing` no longer stands for two meanings: `review` maps to To review.

## Not taken
- **An AI that starts by itself:** after 1.0.0.
- **An AI that closes what it can check, such as a merged pull request:** then Done would mean two things.

## Evidence
- `spec/connected-workflows.md` §3 to §16, `spec/assistant.md`, `brain/ultimate-assistant/references/tasks-for-the-brain.md`, at 0.25.0.
