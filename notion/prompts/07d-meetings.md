# Prompt 7d — Meetings Space views

Paste into your agent **while you are on the "Meetings" page**, after [Prompt 6](06-templates.md). Other Spaces: [index](07-spaces-views.md). Every view, with its use case, is in [../views-guide.md](../views-guide.md).

Three tabs since 0.26.0 (decision 0193 §2). Meetings you create ahead of time are in Calendar; they stay out of To check until their day.

First delete the lines of modules you didn't choose ([CHECKLIST](../CHECKLIST.md)).

```text
Ignore the module names in square brackets at the start of lines.
On this page ("Meetings") add three tabs, each with linked views of "Meetings":
1. Tab "Calendar": Calendar by Date, named "When did we meet?": show Name, Brain Status.
2. Tab "To check", with two views, one below the other:
   a. Table, named "Which minutes need review?": filter Brain Status is New and Date is on or before today; sort Date descending; show Name, Date, Project, Brain Status.
   b. List, named "What's waiting for the catch-up?": filter Brain Status is Ready; sort Date ascending; show Name, Date, Project.
3. Tab "Done": Table, named "What did the brain take in this week?": filter Brain Status is Done and Ingested At is within the past week (relative date); sort Ingested At descending; show Name, Ingested At.

Put the views in a tabs block (one view per tab, except To check, which holds both its views; tab labels as given, in this order). If you can't create tabs, add them as separate views of one linked view instead.

Rules: only add linked views of the existing databases on "Brain Data"; never create a new database on this page. Name each view exactly as written, question mark included, and hide its database title. In every view hide the properties "Brain ID", "Last Synced", "Created time" and "Last edited time" unless the view lists them under show. Show only the properties listed. Leave the navigation column as it is. Do not add other content.
```

## Verify
- [ ] Three tabs, in this order: Calendar, To check, Done.
- [ ] A meeting dated tomorrow shows in Calendar, not in To check. One set to Ready shows in To check's second view.
