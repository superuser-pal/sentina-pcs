# A new Space on request

"Make me a Space for my courses" («hazme un espacio para mis cursos»): one page of views of the databases the user already has, with its place in the menu. The design is docs/notion-space-design.md §5.2. The page is the user's: no check calls it drift. Never in a scheduled run.

It needs Notion's **hosted connection** (its tools are `notion-fetch`, `notion-create-pages`, `notion-create-view` and so on). Read [menu.md](menu.md) first: its three rules hold here, and the menu, its names and the box are there.

**In a Spanish space** (`notion.language` is `es`), the names here are the English ones: every view takes the space's own, from `names` in `brain sync properties` (for Tasks, the mapped ones), and the menu's from menu.md's table, since that command doesn't list Spaces.

## 1. Look, and write nothing

1. **What it is about.** Find it in the brain: an Area, a Project, a Domain, an Org or a person, and its page in Notion (`notion` in its note). Several fit: take the closest and say which.
2. **Which databases show it.** Those of `brain config get notion.databases` and `notion.tasks.database`, and one the user keeps when they name it or it is connected. Fetch each for its fields and options, never its rows. One to four views, each with a filter that the database can hold today.
3. **It needs a new database or a property** (a list of courses with their price, say): say which, make nothing, and stop. "Make me a database …" is a request of its own (brain-connect-notion).
4. **The menu.** Find Spaces as menu.md says. No page in it may have the new name: one there, propose another name.

## 2. Propose, once and short

> **Courses**, in the menu under My pages, last.
> 1. **Projects**: those of Reading and courses not finished, by date
> 2. **Tasks**: the open ones of Reading and courses, by due date
>
> **By hand:** nothing. If Notion refuses to put the views beside the menu, they stay below it.
> **Undo:** say "undo the Space Courses". Only that page goes to the trash.
>
> Shall I make it?

- The section is My pages unless the user names another. Use the names the space has.
- One more line for a step by hand you know of already, such as the link in a menu of links (§4).
- **Nothing is written before the yes.** A changed proposal is shown again. The yes covers that page and nothing else.

## 3. Make it

1. **The page:** menu.md, "Add a Space", with its Section and its Order. Both, always: without them it falls outside the headings.
2. **Each view,** in the proposal's order: `notion-create-view` with `parent_page_id` the new page, the database's `data_source_id`, its `name` and `type`, `show_data_source_title` `false`, and as `configure` the filter, the sort and two to four properties. A relation is filtered by the page's address:
   ```text
   FILTER "Area" = "<the Area's page>" AND "Status" IN ("Planned", "Active", "On Hold"); SORT BY "Dates" ASC; SHOW "Name", "Status", "Dates"
   ```
3. **Move them to the right.** They land at the end of the page. Fetch it, then one `notion-update-page` with `update_content` that puts their `<database …>` tags, whole and in order, in place of "Write here.", and takes them from the end.
4. **Read back.** The right column holds each view once, the left one its menu box as it was, and nothing is left at the end. Fetch each view: its filter and sort are the proposal's. `full_width` is `true`, else set it on this page.

**Moving them is refused, or the read back is wrong:** don't try another way. Leave the views at the end of the page, or put them back there, each once, and keep the line in the right column. The page works, with its views below the menu. Say so, and give the step by hand: "Drag each view into the right column, by the ⋮⋮ on its left."

**A call gives no clear answer:** look in Spaces and on the page before you send it again. **It stops halfway:** go on from what is there. If you can't, say what is there and offer to undo it.

**Then record it,** so that it can be undone another day, and commit (`notion: the Space Courses`):
`brain log notion-space - --title "Courses" page=<the page's id> state=made`

**Report,** in a few lines: the page's link, its section, whether the views are beside the menu or below it, any step by hand, and how to undo it.

## 4. The space has no Spaces database

The user said no to it, or hasn't upgraded. The menu is a box of links, a synced block. In the proposal, the first line says "with a link in your menu". Then:

1. **The page** goes under the space's top page, with `full_width` `true` and one line: a mention of the top page. The views go under it as step 2 makes them, and stay there. **No copy of the menu:** Notion removes every copy when there are more than 10 and the original goes.
2. **The link:** fetch a page that has the menu, then one `update_content` that adds `<mention url="<the new page>">Courses</mention>` after its last Space. Read it back: every link that was there still is.
3. **Refused:** put nothing else in the box. The step by hand: "In the menu, click at the end of the last Space, press Enter, type @Courses and choose the page."

## 5. Without the hosted connection

Write nothing, not even with the local connection's tools (`API-…`), which can't make a view. Say so, and offer both ways:
- **Connect it:** "connect the brain to Notion" (brain-connect-notion), then ask again.
- **By hand:** in the menu, **+ New page** under My pages; give it its name; in place of "Write here." type `/linked view`, choose the database, and set the filter you name. Give the views of the proposal, each with its filter. With a menu of links (§4), it is a new page under the top page, then its link.

## 6. Undo

"Undo the Space Courses" («deshaz el espacio Cursos»).

1. **Was it made here?** `brain log find notion-space --json`: the page whose last line says `state=made`. The user's page isn't one of them: it wasn't made on request, so don't trash it. Offer to hide it (menu.md).
2. **Did the user edit it?** Fetch the page. It was edited when its `page_last_edited_at` is later than that line's `at`, or it holds something you didn't put there. **Edited:** write nothing. Name what was added, and ask: "You wrote on it: <what>. Put it in the trash all the same?" Only a yes to that goes on.
3. **Trash that page only.** `notion-delete-pages` with its id, first without `user_confirmed`: Notion lists what would go. The page, and at most its own views: send it again with `user_confirmed` `true`. Anything else in the list, such as a page inside it: ask, as for an edited one.
4. **A menu of links:** take out its one line, and read the others back.
5. **Record it** and commit: `brain log notion-space - --title "Courses" page=<id> state=undone`. Say that nothing the views showed has changed, and that the page can be restored from Notion's trash.

## Later changes

Adding a view to the page, or changing one, is not part of this yet: the user does it in Notion, and the page is theirs to change. Its name, section and place are menu.md's.
