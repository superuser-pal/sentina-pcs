# The menu as a database: what the trials showed

CC-732, 2026-12-28, for decision [0188](../../decisions/0188-the-scope-review-of-0-25-0.md) §2. On one disposable page of the test space, with invented content, and one copy of it in another workspace. An agent made everything through Notion's hosted connection; the user looked in the app. The design that came out of it: [docs/notion-space-design.md](../../docs/notion-space-design.md) §3.21 and §5.1.

**Result: both trials passed, and the user chose the database.** The menu of links did as well as the database in every job, so accuracy is not the reason. What decided is how the menu grows and what a mistake does ("Side by side", below).

## The two trials

| Trial | Result | Seen by |
|---|---|---|
| 1. A linked view of a small database of pages sits in the menu box | **Passed.** The box showed on the pages that had it, and its entries opened the right pages. Later, grouped under headings, it also looked right | the user, in the app, on a computer |
| 2. The page, published and copied into another workspace, has a menu of its own | **Passed.** After a row was renamed in the original, the copy still showed the old name, and its page lacked a line added to the original. That held for a synced box and for a box of its own. **+ New page** in the copy still used the default template. Home stayed in the copy's workspace | the user, in the app |

**In trial 1 the agent put the view in the box.** The task asked whether a person can; nobody has tried dragging it in.

## Seen in the app, by the user

- The menu with Home on top, then cards under coloured headings that fold, each with **+ New page**.
- With the template set as the default, **+ New page** under a heading made a page with the menu on the left and the text to write over on the right, in that section. Its order was empty.
- On a phone, once, in the copy: the menu comes first and the page's content is below it, after scrolling.

## Seen through the connection only

| What | Result |
|---|---|
| Make a linked view straight in a callout, or in a column | **Refused:** `validation_error`, "cannot contain a linked database" |
| Make it on the page, then move it into the callout or the column by rewriting the page's text | **Worked** each time it was tried. Filter, sort and shown properties were kept. Notion doesn't document it |
| Move an ordinary page into the database | **Worked.** Headings, lists, to-dos, a callout, columns, tabs and a linked view read back the same |
| Add a page, change its order, hide it | **Worked.** The view returned the right pages in the right order |
| A page with no order | Comes last in its section |
| Give each page a box of its own, not synced | **Worked** on two pages and in the template. After a page was moved up, one of these boxes and the synced one returned the same rows in the same order |
| Move a synced copy leaving it empty, as Notion's guide to page text says | **Refused:** "This operation would delete 1 child page(s), database(s)". Never confirm that: it names the view that all the copies share |
| Full width for every page of the database, and the properties in the side panel | **Set,** once, in the database's page layout |
| Full width on an ordinary page, outside the database | **Set,** page by page, and read back. Giving it in the call that makes the page wasn't tried |
| A page made from the template | Has two columns, full width and a box with a view of its own |
| Set the template as the default; a button; no picture on the cards | **Can't be done** through the connection. The user set the default by hand |

**Synced boxes.** The trial stopped at 10, the original and 9 copies. Notion says that deleting the original of more than 10 removes them all. That is why the product's boxes aren't synced.

## Side by side with a menu of links

One agent changed both menus through the same connection, in three rounds, with six jobs: add a Space, move it up, move it to another section, rename it, hide it and bring it back, and say what is there.

**All 18 jobs on each side were right the first time.** No refusal, nothing damaged. Calls that write: 20 for the database, 21 for the links.

| | The database | The links |
|---|---|---|
| More than ten Spaces | no limit | the synced box reaches Notion's limit |
| Hide and bring back | the page keeps its section and its place | the agent has to remember both |
| A new Space | one write, with the template | two, so it can stop halfway with a page in no menu |
| A wrong write | one card is in the wrong place | the menu changes on every page |
| The first build | harder: it depends on the move that Notion doesn't document | easy, nothing refused |
| Order | a number, with gaps to leave and to renumber | the order of the lines |

**What this comparison can't say:** the menus were small (10 to 13 entries), one agent did both and knew that it was being compared, and nothing of it was seen in the app. It doesn't show how often a hurried or weaker agent would fail.

## Not seen

- **Dragging the view into the box by hand.** The steps by hand say so.
- **A real Space moved into the database,** with its Home button. No page of the trial had a button, which the connection can't make. Migration 0035 moves one Space first and stops for you to look.
- **Taking an old menu out of a real space** (migration 0035's C6).
- **Where the heading of a section added later shows** in the menu.
- **A view moved into a tab.**
- **Notion AI building any of this** from Prompt 8.
- **The published templates with this menu,** and a fresh copy of them. That is done at the release ([notion/TEMPLATE.md](../../notion/TEMPLATE.md)).
- **The Spanish names in Notion.** The trial was in English.
- **The phone more than once,** or any other phone.
