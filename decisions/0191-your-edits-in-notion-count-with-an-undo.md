# 0191 — Your edits in Notion count, with an undo, and a brief is never emptied

**Status:** Accepted (by the author on 2026-12-30: "yes to all eight decisions", 0190 to 0197)
**Date:** 2026-12-30
**Release:** 0.26.0
**Amends:** [0101](0101-where-notion-ai-and-the-brain-each-write.md) §4 (an edit is taken in and shown, where it was asked about first); [0023](0023-notion-edits-as-user-corrections.md) and [0027](0027-what-notion-corrections-can-change.md) (when an edit applies; a key fact added or deleted is noticed); [0062](0062-changes-reach-the-brain-only-when-you-say-so.md) (a deleted key fact is noticed, and the accepted gap when a page is written gets smaller); [0145](0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) §4 (changed wording there follows this decision); "No unrestricted two-way sync" in [AGENTS.md](../AGENTS.md)
**Keeps:** [0027](0027-what-notion-corrections-can-change.md)'s list of what an edit can change: a judgement, such as an Assessment, is never taken from Notion; [0062](0062-changes-reach-the-brain-only-when-you-say-so.md): the brain doesn't watch pages it already took in, and text deleted from one is not a request; [0096](0096-one-place-to-decide.md) §4 (a run with nobody there decides nothing); [0181](0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) §5 and §9 (a shared space, and no answer counts as shared)
**Amended by:** the author's answer of 2026-12-31 (0.26.0; CC-768), "yes, ask me once at the next catch-up": Keeps, 0062: text added to a document the brain already took in is asked about once, so §1 doesn't cover it. The plan's own detail, which the author may change, is in CC-768's row: among it, that the question comes whatever the switch of §7 says
**Amended by:** the author's answers of 2026-12-31 (0.26.0; CC-768), "yes" to four questions on how §1 to §7 work:
- **§2, nobody there:** edits found by a scheduled run wait for the next session and come in then, listed, with no question if they are five or fewer.
- **§2 and §3, something taken away:** what you take away in Notion always asks: a deleted fact, an emptied link, a person left out of a list.
- **§7, a brain from 0.25.0:** it is asked once, right after the first attended catch-up that finds edits of the user's.
- **§6, the undo:** edits taken in after a yes can also be undone. An undo corrects Notion at once, even when publishing waits for approval.

## Context
Since 0101, each edit to a value the brain holds waits for a yes in the next session. That is safe, and it asks the user to approve what they just typed.

Three faults were read in 0.25.0's code and skills:
- A key fact **added** in Notion that the brain has no record of is skipped, and nothing says so.
- A key fact **deleted** in Notion is listed as ignored, and comes back.
- Where the agent writes a page by hand, a section is deleted and written again whole. Text the user typed in it can be lost.

## Decision

### 1. In a session, your edit is your yes
The brain takes the edit in and shows it in the same reply, with an undo.

Example: in Notion you change Atlas's budget from 80,000 to 95,000. You say "catch up". The reply says: `Taken in from Notion: Atlas · Budget 80,000 → 95,000. To put it back: undo 1.`

- **It covers** the values [0027](0027-what-notion-corrections-can-change.md) lets you correct: key facts, a Name, a Summary, a Why, and the links between notes. The old value stays in the history.
- **It can't tell you from your AI.** An edit by an AI you connected counts as yours. That is 0101 §4's reason for asking, and it is still true. The list and the undo take the place of the question. 
- **What was tried** (trial 5 of [0190](0190-work-in-notion-with-any-ai-in-0-26-0.md), on 2026-12-30): the brain's own token gives only the last editor's id, and a write by the brain hides who edited before it. So a run by the program alone can't tell the two apart. **Open:** by Notion's page, its app connection can list who changed what, AIs included, so a session might. Nothing here counts on it.

### 2. When it asks instead
- **More than five values changed at once.** They become one question, listed.
- **The change is inside a brief.**
- **Others can edit that space,** or nobody has said whether they can.
- **There is no working backup yet** ([0197](0197-start-from-a-chat-and-github-optional.md) §4: a private GitHub copy).
- **A key fact was deleted** (§3).

With nobody there, a run queues every edit for the next session.

### 3. Key facts added and deleted are noticed
Both appear in the list. Neither disappears nor returns without a word. An added one follows §1 and §2.

**A deleted one is always asked about:** remove it from the brain too, or put it back in Notion. Several make one question. The old value stays in the history. A line deleted by mistake looks the same as one deleted on purpose.

Example: `Deleted in Notion: Atlas · Budget 80,000. (a) remove it from the brain too (b) put it back.`

### 4. A page's text is read before the brain writes it
- **An empty brief never replaces a written one.**
- **Only the lines that changed are written.**
- **The page's text is saved on the computer** before the brain changes that page for the first time.
- **A change of yours inside a brief is one question.** Until you answer, the brain leaves those lines alone.

What stays of 0062's gap: text typed in the moment between the read and the write can still be lost, now only in the lines being written.

### 5. Edits that already wait
The upgrade applies none of them. Each is asked about once, until none is left.

### 6. The undo, and its limit
An undo puts the old value back in the brain and in Notion, and the history keeps both. **It can't take back** a message already sent or work already done with the wrong value.

### 7. It ships behind a switch
- **A new brain:** it turns on by itself once there is a working backup and the user said that nobody else can edit the space. Until then each edit is asked about.
- **A brain upgraded from 0.25.0:** it is asked once. A no is final, and the user can turn it on later.
- **The author's own brain:** off until the last step of its upgrade ([0190](0190-work-in-notion-with-any-ai-in-0-26-0.md) §4).

The step back to 0.25.0 takes the setting out first, since an older version refuses a settings file with a key it doesn't know.

### 8. The line in AGENTS.md
"No unrestricted two-way sync" becomes: "The user's own edits to a value the brain publishes come in, listed with an undo; a change inside a page's text is asked about. There is no other two-way sync."

## Open
Whether a session can tell the user's edit from an AI's: the part of trial 5 that hasn't run. Nothing waits for it.

## Where each part is built
CC-764 (§4), CC-765 (§3), CC-768 (§1, §2, §5 to §7).

## Consequences
- `spec/cli/sync-plan.md`, `sync-apply.md` and `sync-render.md` change before the code.
- Trust rule 10 of the rules block changes with [0196](0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md).

## Not taken
- **Every edit taken in, always:** a bulk change by an AI would replace true facts with nobody looking.
- **Asking about every edit, as today:** the user approves their own words.

## Evidence
- `src/lib/sync.ts` (the key facts of a row), `brain/brain-ingest/references/notion.md` (the section written whole), `spec/cli/sync-plan.md`, at 0.25.0.
