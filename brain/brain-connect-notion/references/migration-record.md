# The record of a Notion migration

Git's history doesn't hold what changes in Notion. So each step of a migration is recorded in the brain, in `_migrations/<NNNN>.json`: what changes, what was there before, whether it was done, and how to undo it. Only `brain migration record` writes the file (spec/cli/migration.md §5.53). One migration is open at a time.

## Each step, in this order

1. **Before the write,** record the step as planned and commit it (`migration <NNNN>: step <n>`):
   `brain migration record <NNNN> --input <file>` with
   ```json
   { "step": { "what": "Rename Summary to About on Projects", "who": "agent", "target": "<the property's id>",
               "before": "Summary", "undo": { "by": "agent", "how": "Rename About back to Summary, by the property's id" } } }
   ```
   - `who` and `undo.by` are `agent`, `notion-ai` or `you`. `target` is the id of what changes.
   - `before` is what the undo needs: `null` when nothing was there, and for a text over 2,000 characters, with the undo saying that Notion keeps it in the page's version history.
   - `undo` is the migration's own. A migration from before 0.21.0 gives none, so work it out: added, take it out; renamed, rename it back; moved to the trash, restore it; rewritten, put `before` back. `null` only when there is no undo, and `what` says so.
2. **Write in Notion,** and read it back.
3. **Record how it went:** `{ "step": { "n": 2, "state": "done" } }`, or `failed` when it changed nothing. Commit.

A step the user does is recorded when you give it, and `done` when its check passes. **One they leave as it is,** where the migration says that nothing waits for it, is `done` too, with its own undo text in the same input: `{ "step": { "n": 4, "state": "done", "undo": { "by": "you", "how": "Nothing to undo: you left the tab No date as it was" } } }`. Write nothing in Notion for it. They may do it later without telling you, so an undo, and the way back to 0.25.0, first read in Notion whether each step left so is done: done, run the migration's own line for it from what is there; not done, record it `undone`, also without a write. **A step the migration calls needed can't be left:** it is `done` only when you have read in Notion that it holds, and their word alone isn't that. One that a write of yours may cause is recorded **before** that write; after a cut, check it too, and again before `applied`.

**One list of steps by hand.** Each is in the record once, `who` `you`: before you add one, read the record (`brain migration show <NNNN>`), and add none that is there in other words. Give a needed one as soon as it can be done. Give the whole list once, when your own steps are done, from the steps still `planned` and never from memory: the needed first, then the others marked **optional**. Each starts with a link to its page and the name of the space, then the clicks the migration gives, what they see, and one sentence on why it is them. A session that ends earlier gives only the needed ones, and says how many optional ones wait.

**A write that failed** and changed nothing, when its matter is now a step by hand: record the failed one `done`, with `"undo": { "by": "you", "how": "Nothing to undo: Notion refused this write and nothing changed; step 8 does it by hand" }`. One that no step took over stays `failed`: try it again, or ask.

**After the last step:** `{ "outcome": "applied" }`, then the template version ([migrate.md](migrate.md), step 5). Every step must be `done`; while that command is refused, don't touch the template version.

## One that stopped halfway

`brain status` names it. Before anything else in Notion's structure, `brain migration show <NNNN>`. **A step "Go back to 0.25.0" in it:** it was going back, so go on with "Back to 0.25.0" below, never with the migration's order. Otherwise:
1. **Read the target of each `planned` or `failed` step in Notion.** The change is there: `done`. What was there `before` is there: still to do. Anything else: show both values and ask.
2. **Ask one question:** `Migration 0034 stopped after 2 of 5 steps. Continue, or undo it?`
   - **Continue:** the steps left, in the migration's order, as above.
   - **Undo:** the `done` steps, from the last to the first, each with the user's yes. Read each first: one that no longer holds what the migration wrote was changed since, so show it and ask; never write over it. Record each as `undone`, and a planned step that never wrote as `failed`. At the end `{ "outcome": "undone" }`, and the template version back to the record's `from` when the migration had set it. Name what has no undo and stays.

**"Undo Notion migration 0034"** on an applied one is the same, the newest first.

## Back to 0.25.0

"Take my brain back to 0.25.0" («lleva mi cerebro de vuelta a la 0.25.0») isn't the undo of migration 0036, which takes out more. **First ask them to catch up on each of their computers:** "Before we go back, say 'catch up' on each computer where you use your brain" («Antes de volver, di "ponte al día" en cada equipo donde uses tu cerebro»). With 0.26.0 still installed:
1. `brain upgrade --back --dry-run --brain .` names what waits. **What came in from the user's edits in Notion stays,** and 0.25.0 can't undo it: show each `text` of `edits_in`, and ask which to undo now (brain-sync references/your-edits.md, "Undo"). Show `held_links` too, with the link each field has in Notion, and catch up once when there are `unsure_pages`. With `overviews`, show the printed line: the user copies what they typed there first. Nothing of Notion: go to 4.
2. **Notion:** first record and commit `{ "step": { "what": "Go back to 0.25.0", "who": "agent", "target": "the space", "before": null, "undo": null } }`, then its state `done`. Each step of 0036 has a line **Back to 0.25.0**. Run them from the last step to the first, with the user's yes, each read first and recorded. `stays`: leave the step `done`. `instead`: record what it says as a new step.
3. `{ "outcome": "undone", "stays": [<each step still done>] }`, then the template version back to the record's `from` (`0035` when `from` is `0036`, or unknown): `brain config set notion.template_version '"0035"'`. Commit.
4. `brain upgrade --back --brain .`. **Before its `next`,** read the whole page of each of its `weekly_rows` in Notion, at any depth: inside items, toggles and columns, and under a line, and show everything of the user's there, item by item: ticks not yet sent, notes, and each line the brain didn't write (its own are the report's, in `reports/`, and the change's own lines under Show the change, where a person can type too). 0.25.0 can write it all over. Show too each line of a Key Facts field that isn't a `Name: value`: 0.25.0 drops it at the next change of a fact. Wait until they say they have copied it.
5. Give its `next`, line by line. Say that a field someone deleted comes back only by hand in Notion, and that a text pasted in the Claude or ChatGPT app is taken out by hand: 0.25.0 gives its own ("give me the text for ChatGPT"). A skill of theirs or a Factory whose text they changed to `brain-tasks` names a skill that 0.25.0 lacks: offer to change it back.

**Forward again:** a new step without `n` starts a new record. Read the old one first: it has the tasks to put back in To review, and part H's answer and page (New Home).

`MIGRATION_RECORD_INVALID`: the file can't be read. Write nothing over it: offer to bring it back from Git.
