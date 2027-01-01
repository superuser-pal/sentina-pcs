# Publish only behind a current pull (spec/cli.md §5.14.4)

The one rule for every skill that writes the brain's pages to Notion with `brain sync render`. A publication needs the plan of a pull that is **at most 3 hours old**, so an edit the user made in Notion is read before the brain writes over it. The CLI refuses anything else (`PULL_REQUIRED`).

**First, can this run publish?** With `notion_token.path` `agent` in `brain status` and no Notion tool of yours named `API-…`, it can't, whichever skill sent you here: do none of the steps below, and say the one line of [no-token.md](no-token.md).

1. **Did this session already pull?** Use that pull's `plan.json` while it is current, for any number of publications: after a catch-up, the catch-up's plan. Don't pull again for each one.
2. **Otherwise pull first:** commit what you wrote, then run brain-sync's Pull, steps 1 to 8, its apply included, and keep its `plan.json`.
3. **Publish** with `--plan <plan.json>` on every render: `brain sync render --changed --plan <plan.json>`, or `--ids <id>,… --plan <plan.json>`. Then write it one of these two ways, whichever skill sent you here, and commit:
   - **With `notion_token.path` `program`** (`brain status`): give the render `--output <tmp>/render.json`, then `brain sync publish --render <tmp>/render.json`. The program writes and records each item, and makes the page of a new Document, report or week's row with its whole text. Never type that text into Notion, and never make or record that page yourself. For an Area, a project or a week's row it leaves `waiting` `body`, `brain sync brief <id>` writes the text, by the program too ([writes.md](writes.md), "How to write a section"). Then do [writes.md](writes.md), "After the program made a page": an Ask row to close, a box to untick, a file to attach. For what it leaves, see brain-sync's Push, step 10; for a page it didn't make, [writes.md](writes.md), "A new page the program didn't make".
   - **With `agent`** and the local connection's tools (`API-…`): write each item through the MCP, then `brain sync record` ([by-hand.md](by-hand.md), "Push").
   **A warning `TIME_GOES` of a render** (a goal's Deadline loses the time or the end date Notion has): say its `message` as it is in this run's reply, in Check when the report has one, or in your answer to the run that started you.
   **Look just before you write by hand:** read the page right before each write, and again after any wait. A **property** that no longer holds its `was` was typed by a person: leave it out of the write and of the `published` you record ([writes.md](writes.md), "`was`"). A **text** has no `was` to compare with: write a brief only with `brain sync brief`, and any other text only when the page's `last_edited_time`, read before your first write to it, isn't after the pull; otherwise leave it, also out of the `published` you record, and name it. For a page this run has just made, the time to compare with is the one your last write to it answered, not the pull.
4. **When the pull fails** (Notion can't be reached, a database can't be read to its end), publish nothing. The notes stay in Git, and the next publication that can read Notion sends them: say so in one line.

With `settings.publish: ask`, ask before step 2: a no needs no pull.

**`LOCAL` in `skipped`:** the user keeps that note on this computer. Nothing to do, and never send it another way (brain-apply references/local-note.md).

**`LINKS_WAITING` in `skipped`:** the page What your brain knows waits for the pages this render creates. Record those, then `--pending` gives it: [key-context-page.md](key-context-page.md). `EDITED_IN_NOTION` there is an edit on that page to show in a session.

**Renders without a plan.** Three, and no other:
- `--preview`: to look at or show what would be sent. Its payloads are never written to Notion.
- `--pending <render.json>`: the pending relations, and a page skipped `LINKS_WAITING`, of an earlier render of this publication, from the file its `--output` saved. Repeat, each with its own new `--output`, until none is left. `--changed --plan <plan.json>` again does the same.
- `--first`: the brain's first publication, while nothing of it is in Notion (the map of brain-setup).

**Never edit `plan.json` or `snapshot.json`.** What a run decides about an item is an option of `sync apply` (`--verified`, `--hold`: accepted-wording.md step 5).

## When a command refuses

Its message names the next step: take it once, and report only if it is refused again (an unattended catch-up's `TOO_OLD`: its unattended.md, step 6). `PLAN_APPLIED` means nothing is missing: go on with the publication.
