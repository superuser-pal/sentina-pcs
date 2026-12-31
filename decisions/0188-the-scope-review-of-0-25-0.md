# 0188 — The scope review of 0.25.0: what joins it, what waits, and the exact name

**Status:** Accepted (by the author merging CC-730's PR; §1 to §11, §15's first part and §16 are the author's answers; §12, §13 and §15's table are defaults that the merge settles)
**Date:** 2026-12-27
**Release:** 0.25.0; a 0.25.x (§12, first item); after 1.0.0 (§4)
**Amends:** [0163](0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) §1, §3, §5, §6, §7, §10, §12, §13 and §14 (what the release holds, where the folder goes, a new account in place of a clean computer, the install's trial moved to the candidate, the map's people and order, what a private copy nobody could check means, the first part of a file, Notion AI only when the user asks, the routine from your own Notion in a 0.25.x, the two apps in the check, what waits); [0164](0164-the-product-is-called-sentina-from-0-25-0.md) §1 to §4 and §6 (the exact name, one constant, what keeps its internal name, one last version of the old package, and the lawyer's answer received, so nothing waits for it); [0167](0167-your-own-changes-to-your-notion-space-and-a-list-before-you-share.md) §5 and §7 (a new Space on request comes forward); [0181](0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) §1 and §7 (the setup page in Spanish is a task of its own; «skill» in place of «habilidad»); [0112](0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md) §9 and [0170](0170-narrow-0-23-0-and-move-four-features-to-1-next.md) ("Think it through" leaves `1.next` and becomes the grilling skill); [0125](0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) §7 (saved, it is a Document and not a report); [0078](0078-onboarding-and-early-access-in-0-14-0.md) §2 and §3 (the settings screen on request, the people of the map reviewed); [0169](0169-the-brain-s-program-reads-and-writes-notion-properties-with-your-own-token.md) (when setup asks for the Notion token); [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §4 and §8 (the name of the key layer where a user reads it; the discussion §8 left open, settled in §15); [0136](0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) §5 (the menu, only if §2's trials pass); [0059](0059-shared-skills-and-connected-workflows.md) and [0095](0095-the-skills-repo-has-its-own-readme.md) (the general skills leave the public skills repository); [0145](0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) §6 (three more items after the first month); [0104](0104-product-design-principles.md) §6 and [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §3 (with the text for Claude or ChatGPT, the app may add a task the user asks for, after a yes: §13)
**Keeps:** the rest of 0163, 0164 and 0167; Markdown and Git canonical, and no unrestricted two-way sync; [0104](0104-product-design-principles.md) §3 (a new Notion database only with its review, §2 below); [0180](0180-a-release-s-live-test-takes-at-most-two-hours.md) (the live test, `core`, in Claude Code, at most two hours); [0181](0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) §6 (a skill keeps one text, in English); [0185](0185-new-files-go-to-a-folder-no-system-protects-and-a-folder-that-does-not-answer-stops-nothing.md)
**Amended by:** the author's answer of 2026-12-28 (0.25.0; CC-744): §5 and §15: CC-680 is closed as `dropped`. The rules-block trial ends with the block whole, as [0139](0139-a-wrap-up-offered-once-and-a-word-budget-before-the-rules-block-is-split.md) §3 allows; its Codex run isn't made, [0175](0175-the-rules-block-cap-is-2-850-words-until-the-split-trial.md)'s cap stays, and which rules the block needs goes to a separate study after 0.25.0; CC-732's trials (2026-12-28; 0.25.0): §1's limit on views and §2's copies of the menu, each in a dated note under its section
**Amended by:** [0189](0189-corrections-to-the-rules-block-join-0-25-0-and-the-smaller-block-waits-until-after-1-0-0.md) (2026-12-29; 0.25.0): §5: Codex runs the twelve scenarios of 0189 §1, by hand and beside the live test; it still builds and reviews nothing; §12: nine corrections to the rules block, a next step only when something is left, what is waiting in a session's first reply, rules named and not numbered, and the backup named for a note kept off Notion join 0.25.0
**Amended by:** the author's answers of 2026-12-29 (0.25.0 and 0.25.1; CC-754): §11 and §5: the journeys, with the ChatGPT app in them, run on 0.25.1's candidate, and 0.25.0 is published without them. So what only they can show stays unproven in 0.25.0, and no text claims it: the install inside the two apps, a Windows PC in use, "no password", the times, the pictures and the Free plan's measure. The extra candidate that was to follow them isn't needed for 0.25.0; §15: testers install 0.25.1 and then each later 0.25.x
**Amended by:** the author's answer of 2026-12-30 (0.26.0; CC-761): §11, §5 and §15: there is no 0.25.1. The journeys run on 0.26.0's candidate, and testers install 0.26.0 and then each later 0.26.x
**Amended by:** [0190](0190-work-in-notion-with-any-ai-in-0-26-0.md) (2026-12-30; 0.26.0): §4: edits in Notion and the page for other AIs come in 0.26.0, and a Factory that picks its structure still waits; §12: one routine from your own Notion (CC-614) is built in 0.26.0; §5 and §11: the install near the end is run by people who start from nothing, on their own Mac and Windows computers, and not in new accounts on the author's; §15: those people try a candidate
**Amended by:** [0193](0193-a-shorter-notion-and-a-place-for-everything.md) (2026-12-30; 0.26.0): §2: the menu's rows
**Amended by:** [0194](0194-what-leaves-in-0-26-0.md) (2026-12-30; 0.26.0): §16: Notion AI isn't part of the product
**Amended by:** [0195](0195-twelve-skills-in-one-repository.md) (2026-12-30; 0.26.0): §8: three of the four skills become pages in Skills, and "wait, what" a line in the rules
**Amended by:** [0196](0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md) (2026-12-30; 0.26.0): §4: the page for other AIs is the guide in Notion; §13: the text to paste in a chat sends it to the guide
**Amended by:** [0197](0197-start-from-a-chat-and-github-optional.md) (2026-12-30; 0.26.0): §13: setup goes on without a private copy
**Amended by:** [0199](0199-the-notion-token-is-a-setup-step-and-the-program-writes-what-the-agent-retypes.md) (2026-12-31; 0.26.0): §13: setup asks for the Notion token right after Notion is connected, with or without a schedule; later is allowed and a no is kept

## Context
0163 and 0164 were agreed on 2026-12-16, before 0.21.0 to 0.24.0 were built. Before 0.25.0 starts, its rows were read against `main`, Notion's, Claude's and ChatGPT's public pages were read again, and the author answered this scope review on 2026-12-27. Two issues held ideas for it: #886 (the menu, a new Space, one text for the apps) and #887 (the product's words). #742 held the small findings on 0163.

## Decision

### 1. Ask your agent for a new Space (0.25.0)
A **Space** is a page of your Notion that shows your work from one angle, such as Meetings or Projects. "Make me a Space for my courses": the agent proposes the page from the databases you already have, waits for your yes, builds it, reads it back and tells you how to undo it.
- **It makes one page of views.** It makes no database or property, and changes nothing that was there except the menu's entry for the new page.
- **The page is yours** (0167 §1): it is not drift, and an upgrade leaves it in place.
- **What stays out:** the rest of Shape my space (0167 §5: changing a view or a property, after 1.0.0) and Architect (0167 §7: several Spaces or databases designed together, no release).
- **Its limits:** it needs Notion's hosted connection. Notion's documents allow the agent a view placed directly on a page, not inside a column, a tab or a callout, and no button. So the page is simple, or it ends with one step by hand, said before the yes.

**2026-12-28, after CC-732's trials.** The last point is no longer the whole story. Notion still refuses to **make** a view in a column or a callout. But a view made on the page **moved** into one when the agent rewrote the page's text, and it kept its filter, sort and shown properties. Notion doesn't document this, so the agent reads the page back each time, and a refusal is still one step by hand. A button and a view in a tab stay as this section says: neither was tried.

The author: "I want to keep it for 0.25.0". Recommended was after 1.0.0, and on 2026-12-26 the author had named it as the first to move out if time ran short. That no longer holds: §12 says what waits in its place.

### 2. The menu becomes a Spaces database, if two trials pass (0.25.0)
Today the menu is a box of links placed by hand, repeated on each Space. It becomes a small database, **Spaces**, with one row per Space, shown in that box. The agent can then read, order and hide the entries.
- **Trial 1:** the table can sit in the menu box, a synced callout.
- **Trial 2:** a published copy, opened in **another workspace**, shows its own pages and not the original's.
- **If either fails, today's menu stays.** A new Space then gets a link in it, from the agent or as one step by hand.
- **No existing database fits** (0104 §3). The others hold your work and what the brain knows, and their rows are published, sorted and searched as such. A Space is a page for looking at them. Kept in Documents, it would show up as knowledge and as something to sort.
- It is optional in a space that exists: the brain never reads the menu. The agent hides a Space and never deletes its row, since the row is the page.
- **No more than 10 copies of a synced box:** Notion removes every copy when the original of more than 10 is deleted. The menu has 8 today, so a Space made on request gets no synced copy.

**2026-12-28: both trials passed, and the menu is the database** (the author's yes, that day).
- **Trial 1:** the menu showed in the app and opened its pages, in the synced box. The agent put the view there; nobody tried dragging it in by hand.
- **Trial 2:** in a copy in another workspace, the menu showed the copy's own pages, in the synced box and in a box of its own, and its Home link stayed in the copy.
- **The menu is not a synced box.** Each page gets a box of its own with its own view of the one database, so the limit of 10 goes away: a Space made on request gets the menu like any other. The cost is that the box's Home link and the view's settings are changed page by page.
- **It isn't more accurate than the links.** Compared side by side, an agent changed both menus without a mistake. The author chose the database for having no limit, and for keeping a hidden Space's section and place.

The author: "yes".

### 3. The words, before the new name (0.25.0)
Only words a user meets in 0.25.0 go in.

| Word | Spanish | What happens |
|---|---|---|
| key context | lo esencial | replaces "key layer" where a user reads it. "Show my key layer" is still understood, and command and field names stay |
| your agents, outside agents | tus agentes, agentes externos | who runs your brain, and any other app that reads it |
| skill | la skill, las skills | replaces «habilidad» (§9) |
| local brain, cloud brain | – | not used with users: "saved in your brain", "not in Notion yet" |
| execution, context stream | – | wait for the feature that needs them |

The author: "I agree".

### 4. What waits until after 1.0.0
- **Your direct edits in Notion, taken in by the sync:** you or your own AI edit what the brain knows on its Notion page, and the next sync takes the edit into your files and lists it with an undo. It would change what 0101 lets each side write, so it needs a decision of its own.
- **A Factory that picks its own structure** from what it is for: a routine, an automation or a project.
- **A "For agents" page in Notion,** which tells another AI what is where and what it may change.

They go in the roadmap now, with no order between them. The author: "yes, it can wait until after 1."

### 5. ChatGPT's app is used as a user would; Codex builds and reviews nothing
0163 §1 and §13 promise both apps. The ChatGPT app is used only in the journeys on the candidate (CC-738). The live test, `core`, stays in Claude Code. If the install or the journey fails in ChatGPT in a way we can't fix, 0.25.0 says "Works with Claude", and the author is told before any text changes. The author: "yes". One question stays apart: the single Codex run that ends the rules-block trial (CC-680, from 0.24.0) is made only if the author allows it.

### 6. The name is Sentina PCS
**Sentina PCS** stands for **Sentina Personal Context System**, and the package is `sentina-pcs`, which was free on npm on 2026-12-27. The author: "Sentina PCS which stands for Sentina Personal Context System".
- 0164 is otherwise unchanged, with this name wherever it says Sentina for the product. Its web address stays.
- **One constant holds it:** the program takes the product's name, the package's and the repositories' from one place, and a test compares the texts written by hand with it.
- **Nothing waits for the lawyer any more** (0164 §6). On 2026-12-27 the author received the answer and decided to use the name. Filing the trademark, and taking the names on npm and GitHub, are the author's (U-59).
- The new name keeps its place in the order: after the words (§3), and before the README and the demo (0164 §5).

### 7. What each scheduled weekly review cost, on your computer (0.25.0)
- **Claude Code:** the cost it reports for the run.
- **Codex:** the tokens it reports, and an **estimate** in US dollars from a list of prices with its date. When the model's price isn't on the list, tokens only.
- It is kept in the run's record on your computer and shown beside the weekly limit. It never goes to Git, Notion or the problem report, and nothing sends it.
- On a subscription, the text says that it counts against your plan and is not a charge.

Recommended was Claude only. The author: "for both codex and claude for 0.25.0".

### 8. Four skills made for the brain, and the general ones leave the public repository (0.25.0)
The author wanted neither all of Matt Pocock's general skills nor none: a few, made for the brain. Every user gets four:

| Skill | What it does |
|---|---|
| **Grilling** | tests a plan or a decision with you. It reads your notes first, asks only what they don't answer, and cites them |
| **To questionnaire** | "What do I need to ask Marta?": the questions for someone else, from what your notes leave open |
| **Research** | looks for the answer outside your brain, in a session. What it finds waits in your Inbox with its sources |
| **Wait, what** | explains the last thing again, simpler |

- **Grilling takes over "Think it through"** (0112 §9), which leaves `1.next`. Its five ways of thinking are things you may ask grilling for. Its rules stay: a line from your notes is told apart from reasoning, it says when the notes are too thin, and it writes nothing unless you ask. **"Save it" makes a Document,** with what is settled, what is open and the reasoning, marked as reasoning; the brain never uses it later as proof of a fact. This replaces the report that 0125's defaults gave a kept "Think it through": a report needs a source for each line, and reasoning has none.
- **In both languages** as every skill (0181 §6): one text in English, its phrases understood in both, its answers in yours.
- **The other general skills leave the public skills repository,** and the daily sync with them. First, the author's own computer takes them from a separate full copy of his repository; only then are they removed here. Matt Pocock's licence, the history and the credit stay, and the README credits him.

The author: "B all now". Recommended was to make them after 1.0.0. The room comes from §12.

### 9. In Spanish the word is «skill»
«Habilidad» becomes «skill» in the program, the skills, the Spanish guides and Notion. What a person already types keeps working: «revisa mis habilidades». The author, on #887: "in Spanish the word is 'skill', not 'habilidad'", because it is widely known with AI.

### 10. The people in your first map are reviewed
Setup shows your map once and you say yes. The people in it become `reviewed` with that yes, so they appear on "What your brain knows". People the brain finds later still start as drafts. This changes the author's choice of 2026-11-11, by which people named at setup were drafts. The author: "ok, this option".

### 11. The install is tried on the candidate, in a new account on each computer
**When.** Trying the install in the Claude and ChatGPT apps, and on a Windows PC, is part of the release and not a step before building. This changes 0163 §3, where a trial comes first.
- **CC-605 closes** with what was measured on macOS and a written procedure.
- **CC-607 is built** from CC-605's routes and the vendors' documentation. Its Windows script runs for the first time in CI.
- **The runs in both apps, on both systems,** join the journeys on the candidate (CC-738).
- **0163 §3's other rule stays:** until the run has passed, no published text promises what it hasn't shown. The README and the setup page leave those sentences out, and CC-738 adds them after the run. So there is always one more candidate after the journeys, which repeats only what 0135 asks.
- **The risk:** a surprise in the apps shows only on the candidate, when everything is built on the install. It may need a fix and another candidate.

**Where.** On two personal computers of the author's that are in use, a second Mac and a Windows PC, each app's run in a **separate new user account** of its own. Nothing is reset or erased, and no virtual machine is used. The author: "light config to simulate a new environment".

**What this can't show:**
- A tool installed for the whole computer may already be there, so a missing one may go unnoticed.
- Apple's window that offers its developer tools may not appear, though a new Mac may open it.

What those hide is **not proven**, the results say so, and no text for users may claim it. This also changes 0163 §3 and §13, which ask for a clean Mac and a clean Windows PC.

### 12. Defaults: what waits
Settled by Claude Code and said to the author. **The merge accepts them;** change any here before merging.

| What | Default |
|---|---|
| One routine from your own Notion (0163 §12, CC-614) | Moves to a 0.25.x, to make room for §8 |
| If 0.25.0 still doesn't fit | The first weekly review (0163 §11, CC-613) is next to wait. The setup page in Spanish (CC-737) moves only if the author is asked and agrees. Nothing else leaves without asking |
| 0.25.x (0163 §13) | Fixes for what blocks a tester, CC-614, and whatever this table moves there. No other new feature |

### 13. Defaults: how things are built
Also settled by Claude Code, and accepted by the merge.

| What | Default | Changes |
|---|---|---|
| Where the brain's folder goes | `~/Brain`. If the folder the user opened is in a place macOS protects, nothing is written there: setup says why, asks one question, and makes `~/Brain` on the yes | 0163 §3 |
| The order of the first wow | The map is agreed and **saved in the brain first,** then Notion is connected to show it | 0163 §5 |
| "What your brain knows" | A row in Documents, linked from Home. It never shows in Sort | – |
| The settings screen | Not a step. The usual settings are written, and "show my settings" shows them | 0078 §2 |
| The private copy can't be checked | Nothing more is loaded until it can, and setup says it couldn't check | 0163 §6 |
| What is read of a file before its yes | At most the first 2,000 characters, about a page | 0163 §7 |
| The schedule | Offered after setup ends, once | 0078 §2 |
| The Notion token | Asked only after a yes to the schedule. Before that, setup doesn't mention it | 0169 |
| A quiet first week | The first weekly review writes its row and says the week was quiet, as 0163 §11 decided. Later quiet weeks write none | spec/weekly-review.md §9.1 |
| «Lo esencial» in the Spanish minutes | A topic's main line becomes «la línea principal», so that «lo esencial» is only the key context | – |
| The gender of «skill» | Feminine: «la skill», «las skills» | – |
| The names of the four skills | Each starts with `brain-`, so none clashes with a general skill of the same name that a user has. CC-735 sets them | – |
| The text for Claude or ChatGPT (#886, part 3) | One text for both, under 1,500 characters, the shortest limit on their free plans. It asks for a yes itself and doesn't count on the app to ask. Offered once, after setup ends or when the user names the need. **The app may add a task** when the user asks for one and says yes to it (the author, 2026-12-27), and never from a meeting: the brain already makes a meeting's tasks | – |
| Git on macOS | The build GitHub keeps for its own app, `dugite-native`, since Git has no official one. Apple's tools are the fallback | – |
| What the texts may promise | "Our install asks for no password", and only that, once CC-738's run has shown it on both systems: on Windows the Claude and ChatGPT apps ask for an administrator themselves. Nothing that §11 leaves unproven | 0163 §3 |
| How `brain` finds its tools | A small launcher of ours, with no restart. The script also adds our folder to the PATH, one line, says so, and takes it out on uninstall | spec/setup.md §6.1.1 |
| A tool the user already had | Stays the one found by its name: our PATH line never hides it. On a Mac without Apple's tools, `/usr/bin/git` and `/usr/bin/python3` only open Apple's window, so they don't count as had | – |
| Git's name and email | Those Git already has. Otherwise the name of the computer's account and a placeholder address that receives no mail, in this brain only, with no question | – |
| MarkItDown | The parts for files only: PDF, Word, slides, spreadsheets and Outlook. Audio, YouTube and Azure stay out | spec/setup.md §6.1 |
| The `claude` command, for a person who has only the app | Offered at the schedule step, which needs it, and nowhere before | – |
| What the install downloads | Every version is pinned, the packages `brain` itself uses included. The agent that makes each release brings the pins up to date before the candidate, and tells the author at once of a security fix in between | – |
| The extension and the local server | Keep their internal name, `ultimate-brain`, so that Claude Desktop replaces the old extension and keeps its settings. What people read changes | 0164 §3 |
| "Ultimate Assistant" | Stays: it is a skill's name | – |
| What the new package gives | Only the `brain` command | – |
| The old package | One last version, at 0.25.0, that points to the new one. It is published only with the author's yes | 0164 §4 |
| The published Spanish template's title, «Segundo Cerebro» | Stays until the new name, which changes it together with the Spanish messages that name it | – |

### 14. Open
**Which sessions leave `core`** so that setup's fit in two hours. The author is asked with the measured times of 0.24.0's candidate (CC-617). It stops no row that can start now.

**Closed on 2026-12-28.** Asked "Do you agree to take the five sessions out of the live test, so the new setup fits in two hours?", the author said: "i agree". The five are `r-spanish-words-1`, `r-spanish-words-2`, `r-closed-tasks`, `r-person-report` and `r-folder-where`. The two Spanish ones run first if time is left on the day.

### 15. Releases, and the two languages
CC-411's discussion, which 0116 §8 left open. CC-411 and CC-680, two rows of 0.24.0, are both in 0.25.0's scope by the author's word ([0187](0187-the-rules-block-trial-and-the-language-discussion-move-to-0-25-0.md) moved them), and this answers what 0187 §2 asks.

**Release notes are in English only,** in the changelog and on GitHub's release page. The author: "only english".

The rest are defaults settled by Claude Code, and **the merge accepts them:**

| What | Default |
|---|---|
| What a beta tester installs | Finished versions only: 0.25.0, then each 0.25.x. Candidates stay for our own checks, and no text sends a tester to one |
| Notion's template, in a task's PR | A PR that changes the English template changes the Spanish one with it, 0181's rule |
| Notion's templates, at each release | The agent brings both published templates up to date after the author's yes, and gives the author **one list** with the by-hand steps of both |

0106 §5 as 0181 changed it stands otherwise. **CC-680** needs the author's yes to its Codex run at that moment, and it is not given here.

### 16. Notion AI only when the user asks
**The agent never brings up paying for Notion AI by itself.** 0163 §10 had it give one recommendation when a need showed. The author, on that advice: "not sure i want this", and then chose this way.

- **A need gets the free way.** Marta says: "I have six online meetings a week, and bringing them all here is a lot of work." The agent says to paste what was said or drag in the file, and it writes the minutes. It doesn't name Notion AI.
- **Asked "should I pay for Notion AI?",** it says what Notion AI does for that need, what it costs that day by Notion's own page, and the free way. Marta decides: no advice to pay or to wait, and no number of meetings.
- **Setup's end doesn't name it either,** and nothing is recorded, since there is no answer to remember.

What stays of 0163 §10: no question about a plan in setup, no claim about a plan that wasn't checked, and in the cloud and on the phone Notion AI sees only what is published.

## Where each part is built

| Part | Rows |
|---|---|
| §1 | CC-733 |
| §2 | CC-732, U-64 |
| §3, §9 | CC-731; CC-622 for a Notion space that exists |
| §4 | `docs/roadmap.md`; no row before a scope review |
| §5 | CC-738; CC-617 for `core` |
| §6 | CC-619 to CC-622, CC-615, CC-616, CC-737, U-57 to U-59 |
| §7 | CC-724 |
| §8 | CC-735; CC-616 for the credits; U-56 for the removal |
| §10 | CC-606 (contract), CC-611 |
| §11 | CC-605, CC-607, CC-738, U-63; CC-615 and CC-739 for the texts |
| §12 | CC-614, CC-613, CC-737 |
| §13 | CC-606 (contract), CC-607, CC-608, CC-609, CC-610, CC-611, CC-613, CC-731, CC-734, CC-735, CC-736, CC-616, CC-619, CC-620, CC-622, CC-738 |
| §14 | CC-617 |
| §15 | CC-411; CC-617 for `docs/releasing.md`; CC-615 for the release page; CC-680; U-28 |
| §16 | CC-606 (contract), CC-736; CC-739 for the guides |

## Consequences
- 0.25.0 grows by the words, the menu, a new Space, the four skills, the saved cost and the text for the apps. It loses one feature, CC-614.
- Every row merges when it is ready, in the order of `build/TASKS.md`. The new name comes late in that order only because it touches most files.
- 0.25.0's rows no longer send skill text to another repository (0168), and both languages change in the same PR (0181).
- [0163](0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) had two slips, now corrected in its "Amended by" line: its Release line left out §14, and §13 allowed one exception where §14 names two.
- A brain gets four more skills to load by name, which the word budget counts.

## Not taken
- **A new Space after 1.0.0, the four skills after 1.0.0, and the cost for Claude only:** each was recommended, and the author chose otherwise.
- **"Sentina" alone** as the product's name.
- **«Ejecución» for your tasks and projects:** in Spanish it already names a scheduled run in the texts of 0.24.0.

## Evidence
- The author's answers of 2026-12-27, quoted above, and their comment of the same day on #887. That the lawyer answered is as the author reported it that day; the answer itself is kept outside this repo.
- The rows of 0.25.0 read against `main` at d3fe841c, by reading only.
- Two trials of 2026-12-27, on a Mac in daily use: the install routes, with the Mac's own tools hidden (CC-605), and the move between two packages (CC-619). Neither has run on Windows, in a new account or in the two apps.
- Public pages read on 2026-12-27; nothing was tried in Notion, Claude or ChatGPT. Notion: [synced blocks](https://www.notion.com/help/synced-blocks) (the 10 copies), [views in the API](https://developers.notion.com/guides/data-apis/working-with-views) (a view's parent is a page), [blocks](https://developers.notion.com/reference/block) (no buttons), [duplicating public pages](https://www.notion.com/help/duplicate-public-pages) (says nothing of linked views, hence trial 2). ChatGPT: [custom instructions](https://help.openai.com/en/articles/8096356-chatgpt-custom-instructions) (1,500 characters on Free and Go).
- Not confirmed: that the install works as described on a computer that never had these tools, which §11's accounts can't fully show, and how the two apps treat the script, known only from their vendors' pages (CC-738); how Claude Desktop treats an extension whose name changes, read in the app's code and not tried (CC-619); whether a linked view can sit in a synced callout, and what a copy's linked view points at (CC-732); what Codex and Claude Code return in a scheduled run on a real account (CC-724).
