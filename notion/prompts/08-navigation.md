# Prompt 8 — Navigation

Optional. Before: [Prompt 7](07-spaces-views.md). Next: [Prompt 9](09-assistant-and-guide.md).

The menu: a small database, Spaces, whose rows are the Spaces themselves, shown in a box on every page (docs/notion-space-design.md §3.21, §5.1). **If your agent has Notion's hosted connection, ask it instead:** "run migration 0035" does this as its part C, and reads each step back. That way is tried; pasting this prompt into Notion AI is not, so check the list below with care. Leave out the pages of modules you didn't choose.

```text
On the page "System", create one full-page database "Spaces" with exactly these properties: Name (title), Section (select: Work blue, Brain purple, My pages green), Order (number), Hidden (checkbox). Do not add any other property. Descriptions: Section "Owner: you. The heading this page sits under in the menu."; Order "Owner: you. Its place within its section, lowest first. Empty: last."; Hidden "Owner: you. Ticked, the page is in no menu. Nothing on it changes."; Name "Owner: you. The page's own title."

Then move these existing pages into "Spaces" as rows. Move the pages themselves, with everything on them: do not create new pages, and do not delete any. Set Section and Order: Tasks (Work, 10), Projects (Work, 20), Meetings (Work, 30), Plan (Work, 40), Knowledge (Brain, 10), the page "Skills" (Brain, 20), Guide (Brain, 30), Archive (Brain, 40, with Hidden checked: Guide links it). Do not move the database "Skills".

Then on each of those pages, "Guide" and "Archive" included, place in a narrow left column: first a button "Home" with Notion's home icon, whose one action is Open page → the top page ("Sentina PCS", or the name it has); then a gray callout with a compass icon holding one linked view of "Spaces" named "Menu": Gallery, small compact cards; filter Hidden is not checked; group by Section in the order Work, Brain, My pages, empty groups hidden; sort Order ascending; show Name only; hide the database title. On that top page, which is Home, place the same callout, with no button, in its left column below the "Quick access" callout. Give every page its own callout and its own view: do not use synced blocks.

Then in "Spaces" create a page template "New Space" with two columns: on the left (narrow) the same callout, with a link to that top page and a divider above the view; on the right the text "Write here.". Make it the default template, and show the pages of this database at full width.
```

## Verify
- [ ] "Spaces" is on System, not on Brain Data, and holds one row per Space and Archive, each with a Section and an Order. Each opens the page it was, with its tabs and views.
- [ ] Home and each of those pages show the menu: the same cards, under the same headings. A page hidden in "Spaces" leaves all of them, and comes back to its place.
- [ ] Each Space and Archive start their left column with the Home button (Notion's home icon); clicking it opens the top page. If Notion AI couldn't make it, make it by hand ([../views-guide.md](../views-guide.md) §10).
- [ ] Archive is in no menu.
- [ ] No menu box is a synced block.
- [ ] **+ New page** under a heading opens a page with the menu on the left and "Write here." on the right, in that section. If it opens empty, set the template as the default by hand: the arrow beside **New** → ••• beside "New Space" → **Set as default**.
