# 0190 — 0.26.0: work in Notion with any AI, and the beta opens after it

**Status:** Accepted (by the author on 2026-12-30: "yes to all eight decisions", 0190 to 0197)
**Date:** 2026-12-30
**Release:** 0.26.0
**Amends:** [0163](0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) §12 (one routine from your own Notion comes in this release) and §13 (people who start from nothing run the journey, not agents on clean computers; what the release before the beta holds; its line of 2026-12-30 already says that there is no 0.25.1); [0188](0188-the-scope-review-of-0-25-0.md) §4 (your edits in Notion and the page for other AIs come before 1.0.0) §12 (one routine from your own Notion, CC-614, comes in this release), §5 and §11 (who runs the install near the end, and where) and §15 (these people try a candidate); [0189](0189-corrections-to-the-rules-block-join-0-25-0-and-the-smaller-block-waits-until-after-1-0-0.md) §8 (the constitution and the smaller block come before 1.0.0); [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §1 and §6, for this release only (§4 and §5 below); [0145](0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) §2 (what comes before 1.0.0)
**Keeps:** [0134](0134-the-databases-you-keep-known-placed-under-an-area-and-read-when-the-brain-can-reach-them.md) and [0138](0138-the-smallest-structure-first-and-a-quote-checked-against-its-passage.md) §1 (a database of yours is registered once, read live and never copied, and one that exists is used before a new one is made); [0061](0061-roadmap-and-launch-boundary.md) (a new feature needs an explicit roadmap change: this is one); [0104](0104-product-design-principles.md); [0180](0180-a-release-s-live-test-takes-at-most-two-hours.md) (the live test, `core`, takes at most two hours); [0181](0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) (every text in English and Spanish, in the same PR); 1.0.0's own bar, 0145 §2
**Amended by:** [0198](0198-name-a-place-and-the-agent-opens-its-brief-first-and-says-what-it-lacks.md) (2026-12-30; 0.26.0): §1: the place rule and ten fixes to what a session knows join the release
**Amended by:** [0199](0199-the-notion-token-is-a-setup-step-and-the-program-writes-what-the-agent-retypes.md) (2026-12-31; 0.26.0): §1: the token as a setup step, and the program writing the text the agent retypes, join the release; §2: a terminal command where the token's window can't open doesn't keep the beta closed

## Context
0.25.0 lets a person who has never opened a terminal install the product. Three things still stand between them and using it every day. They must install before they see anything of theirs. What they or another AI change in Notion waits to be asked about, or isn't noticed. And there is a lot to learn: 19 skills, 24 tabs, two kinds of connected work, and buttons that need a paid Notion plan.

0.25.1 was to hold the journeys in new accounts and nothing else. Running them twice, on a start that is about to change, would prove the old one.

## Decision

### 1. One release in two parts
**You work in Notion with any AI, and the brain keeps up.** Both parts are published together.

| Part | What the user gets | Decision |
|---|---|---|
| **Anyone can set it up** | Paste a short text in ChatGPT or Claude and see your Notion filled before you install anything. Install with no command to paste. GitHub is optional | [0197](0197-start-from-a-chat-and-github-optional.md) |
| | A shorter Notion, with a place for everything | [0193](0193-a-shorter-notion-and-a-place-for-everything.md) |
| | A guide any AI can read, and a short page for you | [0196](0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md) |
| | A brief you wrote is never replaced by an empty one | [0191](0191-your-edits-in-notion-count-with-an-undo.md) |
| **It works with you every day** | Your own edits in Notion count, with an undo | [0191](0191-your-edits-in-notion-count-with-an-undo.md) |
| | One way to do a task, with any connected AI. Only you mark it Done | [0192](0192-one-way-to-do-a-task-processes-and-factories.md) |
| | Your processes, written in Skills, followed once you approve them | [0192](0192-one-way-to-do-a-task-processes-and-factories.md) |
| | One routine from your own Notion: tried on a few pasted rows, then read live, only the fields you name | [0163](0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) §12 |
| | 12 skills instead of 19, shorter rules, one repository | [0195](0195-twelve-skills-in-one-repository.md), [0196](0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md) |
| | Notion AI, context packs, the Claude Desktop extension and versions before 0.25.0 leave | [0194](0194-what-leaves-in-0-26-0.md) |

### 2. There is no 0.25.1, and the beta opens after 0.26.0
The author's answer of 2026-12-30, recorded in [0163](0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) and [0188](0188-the-scope-review-of-0-25-0.md) by CC-761. What it means here:
- **The journeys** (CC-738, U-63), now run by people who start from nothing (§4), the path without Notion AI (U-36) and the checks before the invitations (U-31, U-32) run on 0.26.0's candidate.
- **The invitations** (U-28) go out once 0.26.0 is published and the journeys have passed.
- **The beta does not open** if a new person must paste a command, or if most of about five people who start from nothing need help. Since 2027-01-02 there are two people (§3's note of that day), so "most of about five" can't be counted: see Open.
- **During the beta,** a fix for what blocks a tester ships as a 0.26.x, by the same rule as before.
- **1.0.0** follows the beta's first fixes, with no new feature.

### 3. Seven trials, and each can change the plan
They need no change to the product: they run on 0.25.0. CC-763 records them. On 2026-12-30 part of four of them was tried: 3, 5 and 6 by the program, on the synthetic test space, and 1 by hand in both apps, on paid accounts. Everything else is **open**: nothing was tried on a free account, on Windows or in a Spanish space.

**Who runs what is left** (the author, 2026-12-30, who makes no new accounts):
1. **Agents first** try the pasted text on made-up data. That shows whether a model follows it, not what the apps do.
2. **Then one or two of the first people who start from nothing,** with accounts they already have, run what is left of trials 1, 2, 3, 4, 5 and 7 in the real apps, one of them on Windows. It is done before the last candidate (the note below). What their accounts can't show, such as a free plan, stays open, and no text promises it.

**Note, 2026-12-30: three rows may merge before the people's trials.** The author said yes that day to a question from CC-783's review. This section asked for the trials before CC-777, CC-782 and CC-783 were finished. Now those three may merge first. What a trial changes in them is corrected afterwards, in CC-794, before the last candidate. The release still waits for the trials. CC-786, which waits for trial 4, stays as it was.

**Note, 2027-01-02: two people, one install, and no trial apart.** The author's answer of that day. It takes the place of point 2 above, of "about five people" in §2 and of who does the full install in §4:
- **Only two people who start from nothing take part,** one with a Mac and one with a Windows PC.
- **They do one thing, once:** the full install of 0.26.0's candidate (CC-738). They never install 0.25.0, so the table's "0.25.0 installs" in trial 7 is now "0.26.0's candidate installs".
- **Trial 7 and the others are answered by that install, where it shows them.** What it doesn't show is listed as not proven, and no text promises it. Nobody is asked to run a trial apart.
- **After them, nobody who never had the product is left.** A fix to what they met is tried by the agents and the automatic checks only, and the record says so.

**About the table.** The last column marks what was **tried**; the rest is what the vendors' pages suggest.

| # | Trial | If it fails | What is known |
|---|---|---|---|
| 1 | ChatGPT and Claude, each in a normal chat on a free and a paid plan, follow the start text pasted in it: they check that the Notion is empty and has one copy of the template, show the list and wait for a yes | Installing comes earlier for that app ([0197](0197-start-from-a-chat-and-github-optional.md) §1) | **Tried, on paid accounts, with only the link:** ChatGPT read the repository's page and a linked page exactly. Claude reached them and gave the sense, not the words. So the steps are in the text itself. **Open:** the text, in both apps, and free accounts |
| 2 | Each writes rows, links between rows and page text in a copy of the template | The same | Claude's connection writes, on its free plan too. ChatGPT's depends on the plan |
| 3 | The template and a first fill fit in a free Notion plan | A smaller first fill, or the README says that a paid plan is needed | **Tried:** the template has at least 763 blocks (six parts couldn't be read), and the two long guides are 430 of them. **Open:** whether a duplicated template counts. If it does, one person fits. With two members the limit is 1,000 blocks, and an estimated first fill takes it to about that or over |
| 4 | Both apps find a page in Notion's Skills and follow it | 14 skills stay, not 12 ([0195](0195-twelve-skills-in-one-repository.md) §1). A task links to its process whatever this shows ([0192](0192-one-way-to-do-a-task-processes-and-factories.md) §2) | By name, probably. By itself, not dependable |
| 5 | Notion's connection says who changed a page, and whether it was an AI | Edits are treated as [0191](0191-your-edits-in-notion-count-with-an-undo.md) §1 says, with no difference between you and your AI | **Tried, with the brain's own token:** it gives only the last editor's id, and a write by the brain hides who edited before. **Open:** by Notion's page, its app connection can list who changed what |
| 6 | The program can add the status To review | One step by hand in the migration, where it fails ([0192](0192-one-way-to-do-a-task-processes-and-factories.md) §1) | **Tried: yes,** when it sends the status's group. The old options, the default and the rows didn't change. **Still to prove on the candidate:** the real Tasks table, which comes from the template, and a Spanish space |
| 7 | 0.25.0 installs in the ChatGPT app on Windows in the account of someone who never had the product, then saves and backs up | The beta starts with Claude only | – |

Three later results change the plan too:
- **A merged skill is picked less often than before:** that merge waits ([0195](0195-twelve-skills-in-one-repository.md) §3).
- **The shorter rules do worse than today's:** today's text stays, corrected ([0196](0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md) §4).
- **Most of the people who start from nothing need help:** the start is fixed before the beta.

### 4. It is tried in this order, and the author's own brain comes before publication
0118 §6 puts the author's space and brain last, after publication. This release changes what a brain accepts from Notion, so for this release only:

1. **Backups,** each one restored as a proof: the brain and its history, and the Notion space.
2. **The rehearsals, on a candidate:** the made-up brain and the test space; a copy of the author's brain pointed at a copy of their space; and the full install, by people who start from nothing. On the copy, it goes forward, is used, goes back to 0.25.0 and goes forward again.
3. **The author's brain and space, in three steps:** the program, then Notion, then their edits count. The last takes at least 7 days, with three catch-ups, one weekly review, ten edits in Notion, two tasks an AI takes to the end, and one undo asked for on purpose. Until that last step, the switch of [0191](0191-your-edits-in-notion-count-with-an-undo.md) §7 stays off in the author's brain.
4. **Publication,** then the beta.

**The full install, near the end** (the author, 2026-12-30). First our own automatic install checks pass on macOS and on Windows. Then the people who start from nothing do it on their own computers, at least one Mac and one Windows PC, with accounts they already have. The author makes no accounts. They use the candidate, the one exception to 0188 §15.

**What this can no longer show,** and no text claims it:
- the same run again in a clean account: a person starts from nothing once, so a fix is tried by someone else, or only by the automatic checks;
- both apps and both languages on each system, unless those people happen to have them;
- an install with a Standard account, with no administrator, unless one of them has it;
- that a missing tool would be noticed, when their computer already had it;
- the Free plan's blocks from an empty start, unless one of them has a new workspace of that kind.

**It stops, and goes back one step,** when text the user typed is lost, a fact changes and isn't on the list, an undo doesn't put things back, rows are repeated, a rehearsal touches anything outside its copy, or an AI marks its own task Done, or sends or deletes without a yes.

**Agreed by the author, for this release only.** The cost: `main` stays frozen for more than a week. A new candidate starts the steps again only for what its fixes touch, as [0135](0135-a-new-candidate-reruns-what-its-fixes-touch-and-what-failed.md) says of the live test.

### 5. Nothing is deleted for good in 0.26.0
0.26.0 hides and stops using. A small clean-up at least 30 days after it deletes for good: hidden fields, the old Home, the old skill pages. It also archives the skills repository. It adds nothing for users, and it is the only part with no way back to 0.25.0. It is a 0.26.x of its own. 0118 §1 lets only a repair ship between two planned releases, so this is an exception, **agreed by the author for this release only**.

**A deleted field comes back only by hand.** Tried on 2026-12-30: a field deleted through Notion's API came back with its values when it was restored in Notion's own settings. Made again by the program, it was new and empty. So neither the clean-up nor the step back to 0.25.0 promises that the program restores a deleted field.

### 6. If it doesn't fit
Something that fails in two candidates in a row leaves the release, when the rest works without it. The author is asked first.
- **May leave:** a skill merge, the shorter rules, the removals of [0194](0194-what-leaves-in-0-26-0.md), the end of the settings on Areas and Projects.
- **May not leave:** the safer briefs, the list with its undo, the final template, the install with no command.

### 7. Design principles (0104)
- **Simplest approach first:** it removes more than it adds: seven skills, seven tabs, eight settings, one repository, three extras.
- **Reuse:** no new database. Tasks, Skills and the Inbox carry what is new.
- **The user's effort:** no command to paste, and one question in place of several.
- **The whole life of each thing:** each change has its way back until the clean-up.
- **macOS and Windows:** the journeys cover both, in both apps.

## Open
- The trials of §3 that haven't run, and what is still to prove in the others. The author answered the questions of this plan on 2026-12-30, and each answer is in its section.
- **How much help keeps the beta closed, with two people** (§2; since 2027-01-02). The author says it before the first of them begins. Proposed: if either of them can't finish without help, what stopped them is fixed before the beta opens.

## Where each part is built
[build/TASKS.md](../build/TASKS.md), "0.26.0".

## Consequences
- [roadmap.md](../docs/roadmap.md) and [releasing.md](../docs/releasing.md) get a 0.26.0 row.
- 0.24.0 reaches 0.26.0 only through 0.25.0 ([0194](0194-what-leaves-in-0-26-0.md) §4).

## Not taken
- **Two or more releases:** the start and the daily use lean on the same template, fields and rules, so a person would relearn the product twice.
- **After 1.0.0:** unconfirmed emails that go straight into briefs, an AI that starts work by itself, and one single "catch up" for everything.
- **During the beta:** detailed pages of rules.

## Evidence
- The author's answers of 2026-12-30, on the scope and on the order of the release, and their yes to the eight decisions after a summary of each. It named three effects: an edit by a connected AI counts as theirs ([0191](0191-your-edits-in-notion-count-with-an-undo.md) §1), a merged pull request leaves its task in To review ([0192](0192-one-way-to-do-a-task-processes-and-factories.md) §1), and a brain on 0.24.0 goes through 0.25.0 ([0194](0194-what-leaves-in-0-26-0.md) §4).
- Read at 0.25.0: `docs/releasing.md`, `docs/roadmap.md`, the rows of `build/TASKS.md`.
