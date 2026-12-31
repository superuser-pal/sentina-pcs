# Reports

Ask the brain a question in the Inbox and get a living report on the project's or area's page, which you can refresh and correct (decisions 0043, 0045, 0048, 0071; docs/notion-space-design.md §3.11 and §3.14). Off by default. A report is a page of the **Documents** database with Origin Report, so Reports needs the Documents module: `brain modules on reports` turns Documents on too. Your Ask rows stay in the Inbox. (Before 0.9.1 reports were Inbox rows of Kind Report; [migration 0019](../migrations/0019-reports-move-to-documents.md) moves them.)

## Turning it on

Build the Documents module first if your space doesn't have it ([documents.md](documents.md)).

### 1 · Properties

| Change | Who |
|---|---|
| Documents: add **Refresh asked** (checkbox) and **What to fix** (text). Origin, Accepted and Accepted at come with the Documents module | agent |
| A two-way relation Documents "Asked in" ↔ Inbox "Report" (a report's Ask rows, an Ask row's report) | agent |
| Descriptions: Refresh asked "Owner: you, ticked by hand to queue a full refresh from the brain's notes. Waiting for the brain; it clears it."; What to fix "Owner: you. On a report: what it gets wrong; the brain clears it."; Asked in and Report "Owner: brain." | agent |

### 2 · Views and the Ask button

**Your agent**, on each page in turn:
> - Home, only if yours is the one of before 0.26.0 (on the new one you ask in the chat): next to the button "Quick capture", add a button "Ask the brain": Add page to "Inbox", set Kind = Ask and Brain Status = New, open the page after creation.
> - Knowledge, in its Documents tab: add a view "Which reports do I have?" of Documents, List: Origin is Report; sort Last edited time descending; show Name, Project, Area, Refresh asked, What to fix.
> - Home, only if yours is the one of 0.26.0 (the top page of its template, or New Home): last in the right column, the text "What your brain knows is in Knowledge.", with "What your brain knows" in bold and "Knowledge" a link to that page. It is there already: leave it.
>
> Don't change anything else.

### 3 · Refreshing a report, and the layout

**By hand** (the API can't create buttons or edit page layouts):
1. **Documents → no Update button** (0.26.0, [0194](../../decisions/0194-what-leaves-in-0-26-0.md) §1): to refresh a report, tick **Refresh asked** on its page, or say "refresh this report" in your brain.
2. **Page layout** (open any Documents row → **Customize layout**): put Refresh asked and What to fix first in the collapsed group More ([views-guide.md](../views-guide.md) §9).

### Verify
- [ ] `brain modules` shows `reports` and `documents` on, with nothing missing.
- [ ] **Ask the brain**, on a Home of before 0.26.0, creates an Inbox row with Kind Ask and Brain Status New.
- [ ] After the next catch-up, the Ask row is Done and its Report relation links a Documents page with Origin Report, which shows in Knowledge's "Which reports do I have?", with its Project and Area (from 0.19.0 a project or area page shows no reports, docs/notion-space-design.md §4).
- [ ] Ticking **Refresh asked** by hand on that page queues a full refresh: the next catch-up rewrites the report in place (same page) and clears the box (it waits while a Proposed refresh or an edit of yours is on the page).
- [ ] After you edit a report's text, "take in this document" in your brain shows the change and imports it after your yes.

## Turning it off

The brain stops answering Ask rows and refreshing reports, and no longer publishes reports to Notion; "report on …" in chat still works and answers in chat. Documents stays on. You may hide: the Ask the brain button on a Home of before 0.26.0, the "Reports" headings on project and area pages made before 0.19.0, the "Which reports do I have?" view and, with it, the last line of the new Home ("What your brain knows is in Knowledge."), which then leads to nothing, and the Update button, Refresh asked and What to fix in the Documents layout. Turning Documents off turns Reports off too.
