# 0186 — The program writes the report in the week's new row

**Status:** Accepted (by the author on 2026-12-26)
**Date:** 2026-12-26
**Release:** 0.24.0 (CC-726, #856 item 60)
**Amends:** [0169](0169-the-brain-s-program-reads-and-writes-notion-properties-with-your-own-token.md), for one page body only
**Keeps:** 0169 otherwise (every other page body, templates and every question stay with the agent, and an unattended one waits for the next session); [0096](0096-notion-shows-content-the-session-decides.md) §7 and [0110](0110-the-weekly-row-scheduling-on-mac-and-windows-and-0-16-x-folded-into-0-17-0.md) (the row, its ticks and notes are the user's); [0146](0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md) (a write whose end is unknown is read before anything is sent again)
**Amended by:** [0199](0199-the-notion-token-is-a-setup-step-and-the-program-writes-what-the-agent-retypes.md) (2026-12-31; 0.26.0): §1 and §4: new Documents and reports are made the same way, the program writes an Area's and a project's brief, only the blocks it wrote, and a week's row that already exists gets its new text with the user's ticks and notes kept. In a scheduled run too, when `settings.publish` is `auto`; a brief the user edited waits for them

## Context
A scheduled weekly review in a brain with a saved Notion token wrote its report in the brain and nothing in Notion. A page with a body is made whole, by the agent, and 0169 has an unattended body wait for a session. It was so since 0.22.0: the run was recorded complete and said "row published, body waiting", which was false. From CC-716 it was recorded as failed, every week.

The author was asked whether, in a scheduled weekly review with a saved Notion token, the program may write the report into that week's new row; told that it writes only in the page it has just created, never in what the user wrote or ticked, and that a rerun's text still waits. The answer, on 2026-12-26: "yes, let the program write the report in the new row".

## Decision
1. **One body, in one case.** In the scheduled weekly review, `brain sync publish` makes the week's own new row with its report, in the one call that creates the page. It never writes a body in a page that exists.
2. **Only what the brain itself renders.** The program renders the row again from the brain, with the checks a published page goes through (`reach: local`, what is withheld), and sends the text only when it is the render's. Otherwise the row waits, as before.
3. **Published only when read back.** The row counts as published once its properties and its whole text have been read in Notion. A lost reply or a page with part of the text is neither published nor made again.
4. **Everything else waits:** a rerun's new text, an earlier week's report, an Area's brief, any other page.

## Consequences
- A person with a token finds "Week of 21 Dec 2026" in the Inbox on Monday, with the report and its ticks, from the scheduled run. It costs no model.
- A page with part of its text, which Notion's one-call create makes unlikely, waits for a session: the next catch-up links it to the report, and the session writes its text and keeps the ticks.
- The contract is [sync-publish.md](../spec/cli/sync-publish.md), "The week's new row".

## Evidence
- `tests/weekly-row-token.test.ts`: the whole path on a stand-in for Notion, with a lost reply and a page with part of its text.
- Notion, [Create a page](https://developers.notion.com/reference/post-page), read on 2026-12-26: `markdown` gives the page's content in the create itself.
