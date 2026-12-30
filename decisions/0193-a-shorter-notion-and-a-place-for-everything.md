# 0193 — A shorter Notion, and a place for everything

**Status:** Accepted (by the author on 2026-12-30: "yes to all eight decisions", 0190 to 0197; Home's layout, §4, isn't settled and waits for U-69)
**Date:** 2026-12-30
**Release:** 0.26.0
**Amends:** [0136](0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) §1 (the Sort page leaves), §2 (what Home links to; its layout is not settled here) and §5 (the pages' tabs); [0120](0120-every-open-row-has-an-area-and-domain-homes-in-the-author-s-layout.md) §1 (a Project is a place too, since it gives the Area), §2 and §7 (no list of rows with no place), §3 (what the Alert asks) and §4 (when the question is asked); [0110](0110-the-weekly-row-scheduling-on-mac-and-windows-and-0-16-x-folded-into-0-17-0.md) (the weekly row's line on rows with no place leaves); [0188](0188-the-scope-review-of-0-25-0.md) §2 (the menu's rows)
**Keeps:** [0105](0105-domains-on-projects-meetings-and-documents-and-domains-without-type.md) (a Domain holds Areas; everything else reaches it through the Area); [0188](0188-the-scope-review-of-0-25-0.md) §2 (the menu is the database Spaces, and the user's own pages stay in it); [0120](0120-every-open-row-has-an-area-and-domain-homes-in-the-author-s-layout.md) §6 (no row is refused or hidden for having no Area); [0018](0018-notion-tasks-mapping.md); [0181](0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md)
**Amended by:** —

## Context
Notion has seven pages in the menu and 24 tabs. A new row shows every field. Sort is a page the user must visit to put things in place. A project already gives its area, and the weekly review asks about the same rows again.

## Decision

### 1. A place for everything, and no Sort page
1. **A project or an area is a place.** A project gives the area, and the area gives the domain.
2. **The AI places what it adds,** at that moment. If it isn't sure, it asks in the same reply.
3. **What the user adds is never blocked.** The next catch-up places what it is sure of and lists it. The rest goes in one question, with a suggestion for each.
4. **Never a guess, and never a new area made to fit.** "Leave it" is an answer, and isn't asked about again.
5. **Outside the rule:** people, organisations, reports, and captures not taken in yet.

Example: you add the task "Renew the licence" with no project. The next catch-up asks: `1 thing has no place: "Renew the licence". Operations? (a) yes (b) another area (c) leave it.`

### 2. Seven pages, 17 tabs

| Page | Tabs | Where the others go |
|---|---|---|
| **Tasks** | Today, Next, Waiting, For AI, Done | Next joins Upcoming, No date and Someday, in that order. For AI replaces For the brain |
| **Projects** | Active, Deadlines, Done | By area is on each area's page. Gone quiet is in the weekly review |
| **Meetings** | Calendar, To check, Done | Upcoming is in Calendar. Ready joins To check, marked as waiting for the catch-up |
| **Plan** | Areas, Goals | Key results, and projects by goal, are on each goal's page |
| **Knowledge** | Documents, People, Organisations, Came in | Came in moves from Home. Reports are a view inside Documents |
| **Skills** | – | The database, which had no entry in the menu |
| **Guide** | – | The user's page ([0196](0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md) §3). It links the guide for any AI, the setup checklist, Brain Data and Archive |

Sort leaves the menu. Archive stays as a page, linked from Guide. A page the user added keeps its place.

### 3. Fields: a few first, the rest folded

| Database | Shown first |
|---|---|
| Domains | Name, Summary, Areas |
| Areas | Name, Domain, At a glance, Summary |
| Projects | Name, Status, Area, Dates, Priority, Summary, Key Facts; Goal, Client and People when filled |
| Goals | Name, Why, Status, Deadline, Progress |
| Key Results | Name, Goal, Current, Target, Due, Progress |
| Tasks | Name, Status, Due, Countdown, Project, Who does it; People when waiting |
| People | Name, Role, Org, Projects, Lifecycle |
| Organisations | Name, Relationship, People, Projects |
| Documents | Name, Summary, Project, Lifecycle, Favorite |
| Inbox | Name, Date, Brain Status, Kind, Project, Summary |
| Meetings | Name, Date, Brain Status, Project, Attendees |

- **Agent becomes Who does it, and its option Brain becomes AI.** They are renamed in place, so every value stays.
- **New:** the status To review and a process on Tasks ([0192](0192-one-way-to-do-a-task-processes-and-factories.md)), and Date on the Inbox.
- **Nothing is deleted.** Accept and its two companions stop being used ([0194](0194-what-leaves-in-0-26-0.md)).

### 4. Home is not settled here
Its new layout waits for the author's yes, and U-69 holds it. Until then **today's Home stays**, corrected only where another section takes something from it: Sort, Notion AI, and the tabs and names above. Nothing else in 0.26.0 waits for it.

**If the yes doesn't come before the last candidate,** 0.26.0 is published with today's Home, corrected only as above, and the new one comes in a later release (the author, 2026-12-30).

### 5. A space that exists
Views are changed before a status or an option is, so that no task drops out of sight. A page, a view or a field the user added isn't touched. A tasks database of the user's own is offered the changes, one yes at a time.

## Open
**Home's layout,** which needs the author's yes (U-69).

## Where each part is built
CC-773 (§3), CC-774 (§2 and the end of Sort), CC-775 (§4, blocked), CC-778 (§1).

## Consequences
- `spec/weekly-review.md` §3.3, `spec/assistant.md` §3 and `spec/capture-and-review.md` change before the code.
- `docs/notion-space-design.md`, `notion/manifest.json` and one migration, in both languages.

## Not taken
- **An area made required:** Notion can't do it, and a guess hides a row better than an empty field does.
- **Sort kept beside the question:** two places for one job.

## Evidence
- `notion/views-guide.md` (the 24 tabs of §2 to §7), `docs/notion-space-design.md` §3 to §5, `spec/weekly-review.md` §3.3, at 0.25.0.
