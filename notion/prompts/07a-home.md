# Prompt 7a — Home

Paste into your agent **while you are on the top page** ("Sentina PCS", or the name it has), after [Prompt 6](06-templates.md). Other Spaces: [index](07-spaces-views.md). Every view, with its use case, is in [../views-guide.md](../views-guide.md) §1.

The top page is Home: there is no separate Home page (decision 0136 §2). It is short since 0.26.0 (decision 0193 §4): what is due today, what came in, and your work. It has one layout, with the Domains module on or off, and every heading, tab and view on it is a short label, never a question, but two: "What's in my inbox?" and "What's active?" (docs/notion-space-design.md §4, §5).

**In a space you already use, don't paste this:** migration 0036 part H makes the new Home as a page of its own and leaves the one you have as it is.

First delete the lines of modules you didn't choose ([CHECKLIST](../CHECKLIST.md)).

```text
[Tasks] When mapping your own Tasks database, substitute its mapped status property and its To Do, Doing, To review, Done and Won't Do option names in every Tasks filter below, and add the New task button's page to that database, setting its mapped Kind property to Task, or nothing if it has none.
Ignore the module names in square brackets at the start of lines.
On this page (the top page: "Sentina PCS", or the name it has), below what it already holds, in two columns, the left one a quarter of the width:

In the left column, top to bottom:
First the navigation, as it is, if the page has one.
1. A callout "Quick access" holding a linked view of "Areas", List, at most 10 rows, named "Areas": filter Archived is unchecked; sort Name; show Name. Below the view, in the same callout, the text "For anything else, type @ here and pick the page."

In the right column, top to bottom:
First the "Start here" callout, moved here from the top of the page, unchanged.
Then three columns, one button in each:
2. A button "Quick capture": Add page to "Inbox", set Kind = Capture and Brain Status = Ready, open the page after creation.
[Tasks] 3. A button "New task": Add page to "Tasks", set Kind = Task, open the page after creation. Set nothing else: Status keeps the database's default, and the task has no Project and no Due.
4. A button "New meeting": Add page to "Meetings", set Date = today, open the page after creation.
Then a heading 3 "Today", and below it:
[Tasks] 5. A linked view of "Tasks", List, named "Today's tasks": filter (Status is To Do and Due is on or before today) or Status is Doing or Status is To review; sort Due ascending; show Name, Project, Due, Status.
6. A linked view of "Meetings", List, named "Today's meetings": filter Date is today; sort Date ascending; show Name, Date, Project.
Then a heading 3 "Inbox", and below it:
7. A linked view of "Inbox", List, named "What's in my inbox?": filter Brain Status is New or Ready; sort Created ascending; show Name, Kind, Brain Status.
8. A linked view of "Meetings", List, named "Meetings to check": filter Brain Status is New and Date is on or before today; sort Date descending; show Name, Date, Project.
Then a tabs block, one linked view per tab:
9. Tab "Projects": linked view of "Projects", Gallery with small cards, named "What's active?": filter Status is Active and Archived is unchecked; sort Priority then Name; show Name, Countdown.
[Tasks] 10. Tab "Tasks": linked view of "Tasks", List, named "Open tasks": filter Status is not Done and Status is not Won't Do; sort Due ascending; show Name, Status, Project, Due.
If you can't create tabs, add the two views one below the other instead.
[Reports] Last, the text "What your brain knows is in Knowledge.": "What your brain knows" in bold, and "Knowledge" a link to that page.

Below the two columns, last on the page, a closed toggle "System". Move into it, without deleting any, the lines of the pages "First things first", "Brain Data" and "System", in this order. Leave the lines of the other pages where they are.

Rules: only add linked views of the existing databases on "Brain Data"; never create a new database on this page. Name each view exactly as written, and hide its database title. In every view hide the properties "Brain ID", "Last Synced", "Created time" and "Last edited time" unless the view lists them under show. Show only the properties listed. Leave the "Start here" callout's text, the pages and the navigation as they are. Never delete a page's line: that deletes the page. Do not add other content.
```

**By hand, after it:** the buttons, if your agent couldn't make them, since Notion's API can't ([../views-guide.md](../views-guide.md) §1 has each one's action). In the toggle System, if you published the Everyday guide as a page ([docs/guide.md](../../docs/guide.md)), the line "**Everyday guide** · Daily actions and what to say to your agent." with "Everyday guide" linking it, last. The published template also has its `Template version: NNNN` line below the toggle, outside it (docs/notion-space-design.md §10); a space built here has none.

## Verify
- [ ] The top page holds the two columns, and there is no separate Home page. You decide what the brain proposes in your agent session, and the week's review is an Inbox row, Kind Weekly, in "What's in my inbox?", whose actions and clean-up you tick there (decisions 0096, 0110).
- [ ] The left column holds the navigation, if you have one, then the "Quick access" callout: your open Areas by name, and one line. A new Area shows up by itself; an archived one leaves.
- [ ] The right column starts with the "Start here" callout, then the buttons in three columns (those of your modules).
- [ ] Quick capture creates an Inbox row with Kind Capture and Brain Status **Ready**; New meeting opens a page dated today with the default template.
- [ ] (Tasks) New task sits between them and opens a new Tasks row with Kind Task, the default Status (To Do) and no project or due date (decision 0106 §12).
- [ ] (Tasks) "Today's tasks" shows a To Do task due today or before, and every task that is Doing or To review, with any Due or none. It shows no To Do task that is due later or has no date.
- [ ] "Today's meetings" shows today's only. "Meetings to check" shows those with Brain Status New, dated today or before.
- [ ] "What's in my inbox?" shows the New and Ready rows, oldest first, with Name, Kind and Brain Status only (#146).
- [ ] The tabs are Projects and Tasks (Tasks module), with Domains on or off, and "Open tasks" holds no Done and no Won't Do.
- [ ] (Reports) The last line of the right column opens Knowledge, where "Which reports do I have?" shows What your brain knows once your agent has published it. Without Reports there is no such line, since Knowledge doesn't show that page.
- [ ] System is closed when the page opens, and holds First things first, Brain Data and System. All three still open.
- [ ] No heading, tab or view on Home is a question, but "What's in my inbox?" and "What's active?".
