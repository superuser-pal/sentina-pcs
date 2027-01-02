# The Sentina PCS Notion template

A new user **duplicates this template** into their Notion workspace instead of building the space from the prompts (decision 0078 §1). This file is the one source of its link and its version: docs/setup.md and the `brain-setup` skill take them from here (spec/setup.md §6.2, §9). **The link is written in one other place,** the text to paste in a chat, in [README.md](../README.md) and [docs/es/README.md](../docs/es/README.md) (spec/setup.md §20). `tests/start-from-a-chat.test.ts` fails until they and their entries in `scripts/leak-allow.txt` are the links below. The design it follows is [docs/notion-space-design.md](../docs/notion-space-design.md) §10.

Two templates exist; this one is the **Notion template**. The **brain folder** (`templates/brain/`) is the Git repository `brain init` creates.

| | |
|---|---|
| **Link** | https://sentina.notion.site/Sentina-PCS-42f495661e9980bba571d9ca49f44594 |
| **Link in Spanish** | https://sentina.notion.site/Sentina-PCS-591495661e9982e78a1201319fe0e77e |
| **Template version** | `0036` |
| **Version of the Spanish one** | `0034`, published 2026-12-27 (U-40) |
| **Made** | 2026-12-07, for 0.20.0, from a copy of the author's space (CC-443; what was checked is below) |

**Template version** is the four-digit number of the last migration in [migrations/](migrations/) the template includes. The template shows the same number as a line of its own at the foot of its top page, below the closed toggle System and outside it (in the System callout until 0.25.0; as inline code or plain text, spec/setup.md §9), `Template version: NNNN`, and the connect step stores it in `brain.json` as `notion.template_version`; `brain upgrade` then names the migrations newer than it (spec/setup.md §9, spec/cli.md §5.15).

**The words in a link don't matter, its last 32 characters do:** Notion finds a published page by them. On 2026-12-28 both pages still had their earlier titles, and each opened from the link above; the same words with an invented id opened nothing. So these links work before and after the author gives both pages the new title.

## What a duplicate contains

Everything a space built from every prompt has (the build prompts include every migration up to the version above), with **every module**, plus what only the template carries. **The databases on Brain Data are empty:** from 0.20.0 it carries no Example rows ([0136](../decisions/0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) §4). Nothing from anyone's own space: the template is a copy of the author's space, emptied and scrubbed (decision 0084; "Building and updating the template" below).

**Pages**
- **Sentina PCS**, the top page (Ultimate Brain before 0.25.0). From 0.20.0 it is **Home** ([0136](../decisions/0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) §2): it holds Home's layout, below, and there is no separate Home page. It holds the **Start here** callout (with Notion's info icon; read back on 2026-11-23), at the top of Home's right column, above the buttons (it was the top page's first block before 0.20.0). Its own text is one text: "Start here:" in bold, then, in gray, "This is the Notion half of Sentina PCS.", "Next: install Sentina PCS, and in your brain folder tell your agent "set up my brain".", "Get started shows every step." (a 👉 before it), with "Get started" linked to Start here in the product README on GitHub (`#get-started`); and "Then open First things first: it says what to do next.", with "First things first" linked to the page below (decision 0103 §1).
- **First things first**, a page under the top page: three things to do first (say "set up my brain", say "Today", and connect the Claude or ChatGPT app if you use one). Its exact text and link are [docs/notion-space-design.md](../docs/notion-space-design.md) §10.1 (spec/setup.md §6.4.1).
- **System**, a closed toggle at the foot of the top page, below the columns (0.26.0, [0193](../decisions/0193-a-shorter-notion-and-a-place-for-everything.md) §4; a callout in the left column until 0.25.0, decision 0085). The pages that live under the top page are inside it: **First things first** (first), **How it works** (what it holds: [guide-pages.md](guide-pages.md#the-two-long-guides)), the **Skills** database, the **Spaces** database (the menu, 0.25.0), **Brain Data** and **Archive**, then the line "**Everyday guide** · Daily actions and what to say to your agent." linking the **Everyday guide** page ([docs/guide.md](../docs/guide.md)). Below the toggle, last on the page and **outside it**, the line `Template version: NNNN` (the version above) on its own, formatted as inline code: setup doesn't open a closed toggle.
- **Home** on the top page, and the Spaces Tasks, Projects, Meetings, Plan, Knowledge, **Skills** and **Guide** (0.26.0), with their views, buttons and menu box (docs/notion-space-design.md §5, §5.1). From 0.25.0 these Spaces and Archive are the rows of **Spaces**, and each page has a menu box of its own; each Space and Archive start their left column with a **Home** button (Notion's home icon, *Open page* → the top page), above the navigation (0136 §5). Home has one layout for Domains on and off (0.26.0, 0193 §4). Its left column holds the menu box, then the **Quick access** callout: the view **Areas**, which is empty until the brain publishes the user's areas, and the line "For anything else, type @ here and pick the page." Quick access is on Home only, and no page has a synced block. Its right column holds the Start here callout, three buttons (Quick capture, New task, New meeting), the heading Today (Today's tasks, Today's meetings), the heading Inbox (What's in my inbox?, Meetings to check), the tabs Projects (What's active?) and Tasks (Open tasks), and the line "**What your brain knows** is in Knowledge." There is no Sort page (0.26.0, decision 0193 §2; it held the open rows with no Area). The tabs (0193 §2): Tasks has Today, Next, Waiting, For AI, Done; Projects has Active, Deadlines, Done; Meetings has Calendar, To check, Done; Plan has Areas, Goals; Knowledge has Documents, People, Organisations, Came in; Skills and Guide have none. Each row of Projects, Tasks, Documents, People, Meetings, Inbox and Goals opens with its Alert line, and Domains, Areas, Goals, Projects and Orgs have the Archive this button, which asks first (decision 0119 §1, §2). Before 0.20.0 Home was a page under the top page, with Needs you and Needs a place in its left column and its Domains callout linking the Example Domain (0.19.0), and before 0.19.0 "What's on today?" held the tabs of both cases (decision 0113 §10).
- The Areas and Projects page templates are the author's layout of 0.19.0 (one tabs block, the brain's toggles outside it, no Reports and no My notes: docs/notion-space-design.md §4, CC-433), and the Areas template starts with a callout of five buttons, New project, New task, New meeting, New goal and Quick capture, each making a row in that area (0.20.0, 0136 §3). Documents has the **Favorite** checkbox, yours and Notion-only (decision 0122).
- **Brain Data**, holding the databases below, and no callout about examples.

**Databases**

| Database | Where | Module |
|---|---|---|
| Inbox, Meetings, Projects, Areas, People | Brain Data | Core |
| Domains | Brain Data | Domains (in every space, 0065) |
| Orgs | Brain Data | Orgs |
| Documents | Brain Data | Documents, and Reports (a report is a Documents row) |
| Tasks | Brain Data | Tasks |
| Goals, Key Results | Brain Data | Planning |
| Factories | Brain Data | Factories (0.18.0) |
| Skills (one page per skill: Today, Prep, Write minutes, which holds the minutes prompt, Test my plan, Questions for someone and Research). A database of Notion's own skills type: the title property Skill name, Description (text), Select, Tags and Files; the product reads and writes the title and Description only | in System, on the top page | any AI connected to your Notion; the brain never reads it |
| Spaces (the menu, 0.25.0): Tasks, Projects, Meetings, Plan, Knowledge, Skills, Guide and Archive (hidden) as rows, and the default template New Space. Name, Section, Order, Hidden (docs/notion-space-design.md §3.21) | in System, on the top page | Core; the brain never reads it |

**No Example rows** (0.20.0, [0136](../decisions/0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) §4). Every database on Brain Data is empty, and Brain Data has no callout about examples. A template published before 0.20.0 carried fourteen invented `Example · ` rows from one story and a Brain Data callout saying they were examples (decisions 0084 §3, 0087, 0099, 0113): [template-examples.md](template-examples.md) keeps them as a record. A duplicate of such a template still has them: setup moves them to Notion's trash in its step 3, after one yes, and the skills that read Notion never take anything in from one that is left (spec/setup.md §6.5). In a duplicate of this template that step finds none and goes on.

Twelve databases on Brain Data, and Skills and Spaces in System, on the top page. There is no Review, Decisions or Questions database since 0.16.0 (decisions 0096, 0099). Each database's templates, page layout and buttons are as in [prompts/](prompts/), [modules/](modules/) and [views-guide.md](views-guide.md) §9.

**Modules.** The brain uses the modules `brain.json` turns on: a new brain starts with Orgs, Documents, Reports and Tasks, and Domains after seeding (spec/schema.md §12). The databases and page parts of a module that is off stay in the duplicate, unused, so turning it on later needs no Notion step beyond connecting it. A user with their own tasks database maps it at the connect step (decision 0018) and leaves Tasks unused.

## The steps a duplicate still needs

A duplicate can't carry these. Setup does both, in its step 3 (spec/setup.md §19):
1. **Connect your agent to Notion** (the Notion MCP).
2. **Connect the brain to Notion** (brain-connect-notion): the modules, the database ids, the Tasks database and this template version; then setup searches for Example rows, finds none in a duplicate of this template, and goes on (spec/setup.md §6.5).

A Notion agent is not part of a duplicate (decision 0103 §1), and none is part of Sentina PCS since 0.26.0 ([0194](../decisions/0194-what-leaves-in-0-26-0.md) §1). What survives duplication (relations, the Home buttons, and whether the First things first link in Start here opens the duplicate's own page) is checked on a fresh duplicate (0078 §5, CC-193; U-37 for 0.16.1), which records the result here.

## What was checked (0.20.0, CC-443, 2026-12-07)

The template at the link above was made from a copy of the author's space, as the steps below say, at version `0033`, with the author's yes before each write:
- **Emptied:** every database on Brain Data holds no row, and there is no Example row and no Brain Data callout about examples ([0136](../decisions/0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) §4).
- **By the agent, each write read back:** Skills holds the eleven product skills, each Description holding its text block (`scripts/skills-pages-check.mjs`: 11 same, 0 differs, 0 missing, 0 extra); Inbox's retired Kind options and properties removed; the Meetings template's Ready wording; How it works and the Everyday guide republished from the vendored guides; the top page with the name the product had then; the Domains callout's text; the Archive tab's label; the relation limits Factories → Area and Tasks → Factory, set through the API.
- **By the author:** Start here, the line `Template version: 0033`, the Factories default template, "Created by" hidden in Skills, the Home buttons; and the checks only a person can make: Tasks' Status defaults to To Do, no page or row has a comment, a fresh duplicate's links open its own pages, duplication is allowed and search engine indexing is off.
- **The coordinator's read-only scan** (step 10): clean, with no row, nothing personal and no link out of the copy.
- **Published** by the author, who confirmed that duplication is allowed and search engine indexing is off. The link above was checked by the coordinator through the API on 2026-12-07: the copy's top page is published and reports that link as its public URL.
- **The layout** is the author's, kept by the author's choice of 2026-12-07: the tabs of Projects, Meetings and Archive in the author's order, recorded in 0136 §5.

## Where the published template differs from the design

Read on 2026-12-27, in the English template and its Spanish copy. The databases match [manifest.json](manifest.json). The pages differ:
- **View names.** The template names many views in its own way, listed in [es/template.md](es/template.md#a9--view-names-and-the-titles-of-linked-databases), and a question such as "What's active?" is often the title of the linked database above the view. So 0.25.0's `brain notion check` called 49 of its manifest's views missing (0.26.0 changes pages and views, and CC-792 counts again on its template). Four of them have no view that does their work: Plan's "Which areas have no domain?", Knowledge's "Who's disputed?", and Open and Archived on the Factories database.
- **Views the design doesn't have:** Meetings to review and Reports on Home, Reports in the Documents tab of the Areas and Projects templates, Business and Personal in Home's Areas tab, To review in the Areas template, and No date, To review, Upcoming and Past in the Domains template.
- **Two sections:** the Domains template has no My notes, and the Meetings template no Transcript toggle.
- **The Voice note template** holds a meeting notes block and lacks "[s1] Voice note" and "Selection: Use in brain". A missing Selection line counts as use.
- **One property's capital:** Areas · "Meetings to Review" is "Meetings to review" in the manifest.

## Building and updating the template

The template is a **copy of the author's own space, emptied**, made inside the author's one workspace (decision 0084, amending 0078 §1). Nothing personal may be published: rows are the obvious place, and the scrub list below covers the others. For whoever maintains it (U-27 the first time):

1. **Bring your own space up to date first.** Every migration in [migrations/](migrations/) is applied (`brain upgrade` in your brain names none), and CC-197 is merged and applied, so Check minutes and Voice summary in Skills are the 0079 versions.
2. **Copy.** Duplicate your top page inside your workspace, and name the copy **Sentina PCS**. From here on, work only in the copy: check each page you edit is under it.
3. **Point everything at the copy.** Every linked view (Home, Tasks, Projects, Meetings, Plan, Knowledge, Skills), every relation, every button that adds or edits a page, and every synced block must use the copy's own databases and blocks, never your space's. Re-point or rebuild any that doesn't.
4. **Empty every database.** Delete every row of the twelve databases on Brain Data, and every page under Archive. **Never empty Spaces:** its eight rows are the Spaces themselves, and deleting one deletes that Space. Take out only pages of your own from it, and the old page **Sort** if your space has one: a new space has none (0193 §2). The page Archive is one of the eight: what goes is what is under it, never the page. The author does it with the agent's help: the agent deletes the rows through the API after the author's yes, then empties the copy's trash (0122 §1). In Skills, keep the six skills (Today, Prep, Write minutes, Test my plan, Questions for someone and Research) and check each against [brain-assistant.md](brain-assistant.md): a skill you changed for yourself goes back to the product's text, and Write minutes' body is the text block of [minutes-format.md](minutes-format.md). How it works and Everyday guide hold what [guide-pages.md](guide-pages.md#the-two-long-guides) says, and nothing else. Guide and Guide for any AI hold that file's two texts, whole: a template has the brain's own Tasks and Skills. **In a duplicate** whose user turns Tasks off or keeps tasks in a database of their own, the agent takes the lines on tasks out, with their yes, before it gives the text for Claude or ChatGPT (spec/setup.md §19.7).
   - **The skill pages' layout:** each page holds its skill's whole text block in **Description**, with an empty body; Write minutes alone holds its short line in Description and the minutes prompt in its body ([docs/notion-space-design.md](../docs/notion-space-design.md) §5). A page of a skill brain-assistant.md no longer has goes to the trash. `scripts/skills-pages-check.mjs` compares them all ([docs/releasing.md](../docs/releasing.md), step 6).
5. **Scrub where personal data hides,** ticking each:
   - **Database templates:** each database's templates, their default property values (a person, a project, an area, an org) and their body text.
   - **Select and multi-select options:** only the options of [docs/notion-space-design.md](../docs/notion-space-design.md) §3 stay; delete any other (a client, a tag, a person's name).
   - **Buttons:** what each one sets, inserts or sends (a person, a page, a fixed text).
   - **Views:** filters and sorts that name a person, a page or a value, and view names.
   - **Mentions:** `@` people, pages and dates with reminders, on every page, in callouts and in How it works.
   - **Synced blocks:** none, on any page (0.26.0).
   - **The menu:** Spaces holds the eight rows of the table above and the template New Space, none with a page of yours, and each menu box's view and link are the copy's own.
   - **Icons and covers:** no photo, logo or emoji that points to you or a client.
   - **Titles and text:** no page titled with your name, no person or client named in a page, a formula or a description.
   - **Comments** on any page or row.
   - **The public page:** the workspace's name, icon and `notion.site` domain shown on a published page name nothing personal.
6. **Every module.** Compare the copy with the table above. A module or part your space never had is added from [modules/](modules/) (or its migration), so the template holds every module (0078 §1).
7. **No Example rows** (0.20.0, [0136](../decisions/0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) §4). The twelve databases on Brain Data stay empty, as step 4 left them; Spaces keeps its eight rows and Skills its six. Brain Data has no callout about examples: delete it if the copy has one. [template-examples.md](template-examples.md) is a record of the rows templates carried before 0.20.0, not a step.
8. **Start here and First things first.** Check the callout at the top of the top page's right column, above the buttons, with Notion's info icon and its first line gray after the bold "Start here:" (docs/notion-space-design.md §10), and link its "Get started" to the README's Start here (`#get-started`, which opens it) and its "First things first" to the copy's own First things first page. That page holds [docs/notion-space-design.md](../docs/notion-space-design.md) §10.1 word for word, every to-do unticked, and it is the first page in the toggle System.
9. **Template version.** The last line of the top page, below the toggle System and outside it, is `Template version: NNNN` on its own, the number of the last migration in [migrations/](migrations/) applied to the copy. Record the same number in the table above.
10. **The coordinator's read-only scan.** Give the coordinator session in this repository the copy's top page, shared with its Notion connection. Reading only, through the Notion MCP, it lists every row, database template, select option, mention and page title it can reach, and flags anything that is not the product's own text: from 0.20.0 any row at all but the eight of Spaces and the six of Skills. It also looks for a file name that Notion turned into a web link where the product's text has none ([the agent notes](migrations/README.md#notes-for-the-agent-every-migration)), in both languages. Fix each finding by hand, then ask for the scan again until it finds nothing. What the API can't read (button contents, view filters) is checked by your ticks in step 5 alone.
11. **Publish** the top page with duplication allowed (Share → Publish; search engine indexing off), and put its link in the table above, with one `scripts/leak-allow.txt` entry for it (`notion/TEMPLATE.md:<the link's pattern>`), in the same change as the version.

The copy is the template only: never use it as your own brain's space, and never connect a brain to it.

**When a release adds a migration** (0.26.0 goes its own way, [below](#what-0260-changes-in-both-templates))**:** apply it to the template copy as well (its last step updates the Template version line), add nothing personal, and from 0.20.0 add no Example row (before 0.20.0 the Example rows were left as they were unless [template-examples.md](template-examples.md) changed one in that release: 0.16.0 removed the Decision, Question and Review rows with their databases, which the migration archives, added the example question as a Task (row 10) and changed one line of the Meeting's minutes: [template-examples.md](template-examples.md), "Updating a copy to 0.16.0", says how; 0.16.2 put the Meeting's minutes in the divided layout: "Updating a copy to 0.16.2"; 0.17.0's weekly row changes only the texts of the skills of then, in migration 0030's part D, and adds no Example row: the template's Inbox holds no Weekly row, since a brain's first weekly run writes its own; 0.18.0 adds the Example Factory and sets three relations: "Updating a copy to 0.18.0"; 0.19.0 sets People on the two Example tasks that wait on Sam and the Example Inbox row's Area, in migration 0032's A13: "Updating a copy to 0.19.0", and its template is made again from a copy of the author's space, emptied, with Part A applied where the copy lacks it: decision 0122, CC-443; from 0.20.0 the copy is not seeded, 0136 §4), run the scan again, and change the version above in the same release. A duplicate made earlier is brought up to date with the migrations `brain upgrade` names.

**The skill pages, all of them:** after a release with a migration, or one that changes [brain-assistant.md](brain-assistant.md) or [minutes-format.md](minutes-format.md), compare every page of the template's Skills database with brain-assistant.md's "Skills", not only the pages the migration names, in the layout of step 4 above (the text in Description), and move a page whose skill brain-assistant.md no longer has to the trash. [docs/releasing.md](../docs/releasing.md) step 6 has the command and the offline check.

**In your own space**, your agent makes the same comparison from the installed package, with no copy of this repository: with your yes, it reads every page of your Skills database into a JSON file outside your brain, then runs `node "<product.path>/scripts/skills-pages-check.mjs" <pages.json>`, where `<product.path>` is `data.product.path` of `brain status --json` (run without a file, the script prints the file's form). It compares with the installed version's texts, offline. A page you changed or wrote yourself is listed as `yours`, and stays.

### What 0.26.0 changes in both templates

**0.26.0 has two new templates, and the two published ones aren't touched** ([0197](../decisions/0197-start-from-a-chat-and-github-optional.md) §5, the note of 2027-01-02; CC-792, U-73). A person on 0.25.0 goes on copying those. The version in the table above is the design's; until CC-792 changes the links there, they open 0.25.0's templates, at the version each one shows. The English one first, then the Spanish one, in this order:
1. **The author duplicates the published template** of that language into their workspace, and gives it a working name, such as **Sentina PCS · 0.26.0**. It starts from the published template, not from the author's space: steps 1 to 4 and 7 of "Building and updating the template" aren't done.
2. **The author shares the duplicate with the connection, and the agent checks its version line.** Before any write, the agent checks that the page is the duplicate and not the published one: its id isn't in either link of the table. Each write stays under that page. If the line says `0034`, [migration 0035](#what-0250-changes-in-both-templates) goes first, in the duplicate.
3. **[Migration 0036](migrations/0036-to-review-who-does-it-and-a-few-fields-first.md)** in the duplicate, with the author's yes, as below. In the Spanish one, with the names and texts of [es/template.md](es/template.md).
4. **The skill pages and the guide pages** are compared ([docs/releasing.md](../docs/releasing.md), step 6), the guides last, after the last change to their texts. In each, a file name that became a link is put back as plain text or inline code. Then come the checks of step 5 above and the read-only scan (step 10). The Spanish one gets part C of its file too.
5. **The author gives it the name Sentina PCS and publishes it** (step 11), and removes the connection. Its new link takes the place of the earlier one in the table, before the last candidate.

**In the duplicate,** part D of the migration goes by the templates' own view names, and no tab of theirs is yours to ask about. **The page Sort goes to the trash in each template,** with the author's yes, after D8: nobody links to a template's page, and a new duplicate needs none. Spaces then holds eight rows. **Part E there goes further than in your space,** with the author's yes: a template has no brain, so F1 is skipped; the eight skill pages with no skill any more go to the trash, and so do the buttons Tidy, Write, Update and Accept, by hand. Accepted and Accepted at stay, hidden. Skills then holds six pages: Today, Prep, Write minutes, Test my plan, Questions for someone and Research. **Part G** writes the two guide pages, whole. A fresh duplicate of the new template is then opened, and each link of both must open that duplicate's own page.

**Part H isn't run there:** it makes a second Home beside one in use, and a template has one, its top page, which every Home button already opens. The top page itself gets the new layout ([views-guide.md](views-guide.md) §1), with the author's yes, in this order:
1. **The agent makes the new views** on the top page and reads each back, then puts them in their places: the menu box first in the left column, Quick access with the list of Areas and its line, then the headings, the tabs and the line that opens Knowledge in the right one.
2. **The agent makes the toggle System** below the columns and moves into it each line of the callout System, and the version line below it, outside. Those lines **are** the pages and databases: they are moved, never deleted, and a call that Notion answers with "would delete … child page(s), database(s)" is never confirmed. Each page is then opened by its id.
3. **The author,** by hand: deletes the buttons Ask the brain and New project, and puts the other three in a row, above Today.
4. **What left Home goes:** the author deletes its earlier views and tabs, which the agent names, since an agent never deletes one. The agent takes away the toggle What did the brain take in? once it holds no view, and the empty callout System. Quick access goes from the other pages too, the copies first and the original last.
5. **A fresh duplicate:** each Home button opens its own top page, System holds its own pages, and the connect step reads its version.

**Until its Tasks table is migrated, a new duplicate has Agent with Brain and no To review:** connecting it maps the names it has, and it works.

### What 0.25.0 changes in both templates

Both published templates still have the menu of links, the earlier name and version `0034`. After 0.25.0 is published and you say yes, each gets the whole of [migration 0035](migrations/0035-what-your-brain-knows-and-the-plan-sentences.md) in one sitting. **English first; the Spanish one when the English one is checked.** Each stays published while it changes, so do each in one go.

1. **The agent,** with Notion's own connector in claude.ai, which reaches your whole account: before each write it checks that the target is under that template's top page. It does these in order, with that template's names, and reads each back. Where the migration asks for your yes (C1, D1), a template has it already, and in C3 the agent still stops after the first page, so that you look:
   - part A, the view What your brain knows on Home, and part B, the two sentences on Notion's plans;
   - part C, C1 to C4, the menu. All seven pages go in, none hidden;
   - part D, D3 to D5, the new name and, in the Spanish one, «skill» (D2, the title, is yours, below). A template has no brain, so D5's question has its answer already: both guide pages take the whole text of the release's guides.
2. **You, by hand,** in each template:
   - **The title.** Click the top page's title and type **Sentina PCS**, in both. It is still published, at the same address with other words. An old link goes on working.
   - Spaces → the arrow beside **New** → ••• beside **New Space** (**Espacio nuevo**) → **Set as default** → for every view.
   - In the menu's view, settings → **Layout** → **Card preview**: none, if Notion offers it. It is set page by page, so do it on Home first and tell the agent whether it's worth the other eight places (the seven Spaces and the template).
   - If you want the button in new pages too: in the template New Space, put a **Home** button in place of the link.
   - Look at Home, two Spaces and one page made with **+ New page**. Then delete that page.
3. **The menu of before, when you say the new one is right:** part C's C6, by the agent. Then the last step, `Template version: 0035`.
4. **The agent** reads the template again:
   - seven rows in Spaces, no page of yours, no synced block but Quick access's, the default template set;
   - every page of Skills compared, 3 same ([docs/releasing.md](../docs/releasing.md), step 6), and both guide pages by their headings;
   - the old name and, in the Spanish one, «habilidad», nowhere in any page's text.
5. **A fresh duplicate in another workspace** (the live-only line of CC-732): its top page is called Sentina PCS, each card opens the duplicate's own page, Home stays in it, and **+ New page** gives a page with the menu. Then the duplicate goes to the trash.
6. **The read-only scan** of step 10 above, and the version of the Spanish template in the table at the top. The English one's is there already, and is true once its step 3 is done.

If Notion refuses to move the view into the box in a template, that template keeps its menu of links, and this file says so: the rest of 0035 doesn't depend on it.

## The Spanish template

A second template, for a user whose space is in Spanish (decision [0181](../decisions/0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) §3). It is the English one, copied once and translated: same pages, databases, views and buttons. Every text it holds is in [es/template.md](es/template.md), with who changes it. Its link and version go in the table at the top once it is published.

1. **You copy.** Open the published English template, duplicate it into your workspace, name the top page **Sentina PCS · ES** while you both work on it, and share it with the Notion connection your agent already has. The agent also uses Notion's own connector in claude.ai, for views and layouts, and you paste once the token of the connection the copy is shared with, for the titles of linked databases ("Who changes what, and why" in the same file).
2. **The agent translates.** You say yes to writing in that copy, and only there. The agent does part A of [es/template.md](es/template.md) in order, reads each step back, and stops at the first one that doesn't match. Before each write it checks that the target is inside the copy, and it never searches. A step that Notion refuses moves to your part.
3. **You do part B** of the same file, in order: a prompt that renames the options in use, then the buttons by hand. The agent repairs the views' filters between the two (its C2).
4. **The agent checks.** The rest of part C of the same file, then the read-only scan of step 10 above, until neither finds anything. No brain is connected to the copy: part C reads it from a saved file.
5. **You publish.** Name the top page **Sentina PCS** and publish it as step 11 above says, with duplication allowed and search engine indexing off. Give the agent the link: the link, the version and its `scripts/leak-allow.txt` entry go into this repository in one change. The link is a row of the table at the top, right under **Link**, named exactly **Link in Spanish**: `| **Link in Spanish** | <the link> |`. Setup and the connect step look for that name (spec/setup.md §18.2). Until there is a link there is no such row, and a user with Spanish replies is offered the English template and told why. Then remove the connection from the copy.

**What 0.25.0 changes in it** is what it changes in the English one ([above](#what-0250-changes-in-both-templates)), and three things of its own (decision [0188](../decisions/0188-the-scope-review-of-0-25-0.md) §9, §13): its title, «Segundo Cerebro», becomes **Sentina PCS**; «habilidad» becomes «skill»; and a topic's main line in the minutes is «la línea principal».

**When a release adds a migration,** both templates get it in the same release (for 0.26.0, the new duplicate of each, [above](#what-0260-changes-in-both-templates)):
- The migration's pull request adds each new text to [es/template.md](es/template.md) in Spanish, in the part of who changes it, and each new name to [manifest.json](manifest.json) with its `es` label. It changes the template number that file is written for.
- Share the Spanish template with the connection again, for as long as the work takes. The agent applies the migration to it with the Spanish names and texts, after your yes, and you do the steps only a person can do.
- The `Template version: NNNN` line changes in both templates, and so does the version of each in this file. That line stays in English.
- Part C and the scan run again on the Spanish template. When the skills or the guides changed, so do A14 and A15 of its list.
