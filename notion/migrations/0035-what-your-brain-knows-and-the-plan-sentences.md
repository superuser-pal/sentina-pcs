# 0035 · 0.25.0: What your brain knows on Home, the two sentences on Notion's plans, and the menu if you want it

**Design change:** decision [0163](../../decisions/0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) §5, CC-609, and decision [0188](../../decisions/0188-the-scope-review-of-0-25-0.md) §2, CC-732 (release 0.25.0; docs/notion-space-design.md §3.14, §3.21, §5, §5.1, §10, §10.1; spec/cli/key-layer.md §5.55.3). It is 0.25.0's one Notion migration, and each part stands alone: a part that a later change of 0.25.0 brings goes after Part C, with its line in the table, its steps, and its boxes in Verify. **Applies to:** every space built or migrated before 0.25.0, in English or Spanish. Needs migration 0034. A step already done changes nothing, so running this again is safe.

**What changes:**
- **Home lists the page "What your brain knows"** (0163 §5): one row of Documents that says what your brain knows about you, your areas and your projects, and what is still to fill in. Your agent writes that page in a session; this migration only gives it its place on Home.
- **Two sentences on Notion's plans** (CC-612): Start here and First things first read as if credits had to be bought. They come with your seat on Business and Enterprise.
- **The menu can become a small database** (CC-732), if you say yes. A no leaves your menu, and everything else, exactly as it was.

| Part | For | Skip it when |
|---|---|---|
| A · What your brain knows, on Home | every space with the Documents module | Documents is off: A1 says so |
| B · The two sentences on Notion's plans | every space with a Start here callout or a First things first page | it has neither: B1 and B2 say so |
| C · The menu as a small database, **optional** | a space whose owner wants it, with Notion's hosted connection | you say no: C1 asks once |
| The last steps | every space with a Template version line | it has none |

Run it after `brain upgrade` has put 0.25.0 in place, in an attended session (never from a schedule), in this order: A1, then B1 and B2, then C1 to C6 if you say yes, then the last steps. **The test space** (decision 0118 §4) gets it from the releasing agent, through the guard, before the end-to-end run (docs/releasing.md): its agent steps and the last step, without Part C, which needs the hosted connection and somebody who looks. **The template's copies,** English and Spanish, get the same steps, Part C included ([TEMPLATE.md](../TEMPLATE.md), "The menu, in 0.25.0").

Who does each step:
- **agent:** the `brain-notion-change` skill, through your Notion connection, with your yes. Notion's API can answer 200 and still ignore a write, so the agent reads every write back. Before it writes, it reads [the agent notes](README.md#notes-for-the-agent-every-migration) in the README, and records each step with its undo (`brain migration record`, [spec/cli/migration.md](../../spec/cli/migration.md)) before it writes.
- **by hand:** you, in Notion.

**Nothing of yours is deleted.** No row, property, option, page or view goes, and no value you set changes. B1 and B2 replace a sentence the product wrote, and only while it still reads as the product wrote it. Part C moves your Spaces, whole, and C6 takes the menu's old links away only when you say so.

## Part A · What your brain knows, on Home

### A1 · The view on Home (by hand, or Notion AI)

**Already done?** Home, the top page (or your Home page, if you kept a separate one), has a view named **What your brain knows** (**Lo que sabe tu cerebro** in a space in Spanish). Then change nothing.

**Documents is off** (no `notion.databases.documents` in `brain.json`, or no Documents database under Brain Data): skip this step. The page then stays in your brain folder, as `reports/what-your-brain-knows.md`, and your agent shows it when you ask.

In Home's left column, below the navigation and above the System callout, add a linked view of Documents, List, with its database title hidden. Not inside the navigation: that block is repeated on every Space.

| | A space in English | A space in Spanish |
|---|---|---|
| The view's name | What your brain knows | Lo que sabe tu cerebro |
| Filter, both together | Origin is Report · Name is "What your brain knows" | Origen is Reporte · Nombre is "Lo que sabe tu cerebro" |
| Show | Name | Nombre |

With Notion AI, on Home: "In the left column, below the navigation and above the System callout, add a linked view of Documents, List, named "What your brain knows": filter Origin is Report and Name is "What your brain knows"; show only Name; hide the database title. Add only this view. Don't change anything else."

The view is empty until your agent publishes the page: say "publish the brain" (in Spanish, «publica el cerebro») in your brain folder.

**Undo:** delete the view from Home (`•••` on the linked view → **Delete**). The page stays in Documents.

**Read back** (you): Home shows the view in its left column, and once the page is published, its one row, which opens it.

## Part B · The two sentences on Notion's plans

For both steps, "the product's sentence" is the text under **Before**, compared without its links. **Changed by you, or in other words?** The agent shows you both texts, changes nothing, and leaves it as it is unless you say which one you want.

### B1 · Start here's last sentence (agent; or by hand)

Read the Start here callout's whole text, the blocks inside it included.
1. **Already done?** It holds the text under **After**. Then change nothing.
2. **There is no Start here callout,** or no sentence on Notion's plan in it: skip this step and say so.
3. **It holds the product's sentence:** replace that sentence, keep every other text of the callout with its colors and links, and link the words in the last column.

**English**
- **Before:** Notion Brain Assistant and its buttons need Notion's Business or Enterprise plan with Notion credits.
- **After:** Notion Brain Assistant and its buttons need Notion's Business or Enterprise plan. They run on the credits included in your seat each month: you don't buy any.
- **Link:** "the credits included in your seat" → https://www.notion.com/help/how-ai-credits-work-for-custom-agents

**Spanish**
- **Before:** Notion Brain Assistant y sus botones necesitan el plan Business o Enterprise de Notion con créditos de Notion.
- **After:** Notion Brain Assistant y sus botones necesitan el plan Business o Enterprise de Notion. Funcionan con los créditos incluidos en tu cuenta cada mes: no compras ninguno.
- **Link:** "los créditos incluidos en tu cuenta" → https://www.notion.com/help/how-ai-credits-work-for-custom-agents

**Undo:** the agent puts the earlier sentence and its link back, from the step's record.

**Read back** (agent): the callout holds the text under After once, the text under Before nowhere, and its other links open what they opened.

### B2 · First things first, item "Check your plan" (agent; or by hand)

Open **First things first** (**Primeros pasos** in Spanish) under your top page, and find the to-do that starts with **Check your plan.** (**Comprueba tu plan.**).
1. **Already done?** Its text is the one under **After**. Then change nothing.
2. **There is no such page or item:** skip this step and say so.
3. **It holds the product's text:** replace it, keep its first words in bold and its box as it is, ticked or not, and link the same words as in B1.

**English**
- **Before:** **Check your plan.** Notion Brain Assistant and its buttons need Notion's Business or Enterprise plan with Notion credits. Without credits, skip items 2 to 6 and 8 (the buttons won't work on your plan): do item 7, then ask Claude Code or Codex for a skill by its name instead, such as "prep my 3pm" or "tidy that capture".
- **After:** **Check your plan.** Notion Brain Assistant and its buttons need Notion's Business or Enterprise plan. They run on the credits included in your seat each month: you don't buy any. On Free or Plus, skip items 2 to 6 and 8 (the buttons won't work on your plan): do item 7, then ask Claude Code or Codex for a skill by its name instead, such as "prep my 3pm" or "tidy that capture".

**Spanish**
- **Before:** **Comprueba tu plan.** Notion Brain Assistant y sus botones necesitan el plan Business o Enterprise de Notion con créditos de Notion. Sin créditos, sáltate los puntos 2 a 6 y el 8 (los botones no funcionan en tu plan): haz el punto 7 y después pídele a Claude Code o Codex una skill por su nombre, por ejemplo «prepara mi reunión de las 3» o «refina esa captura».
- **After:** **Comprueba tu plan.** Notion Brain Assistant y sus botones necesitan el plan Business o Enterprise de Notion. Funcionan con los créditos incluidos en tu cuenta cada mes: no compras ninguno. Con el plan Free o Plus, sáltate los puntos 2 a 6 y el 8 (los botones no funcionan en tu plan): haz el punto 7 y después pídele a Claude Code o Codex una skill por su nombre, por ejemplo «prepara mi reunión de las 3» o «refina esa captura».

**Undo:** the agent puts the earlier text and its link back, from the step's record.

**Read back** (agent): the item holds the text under After, its box is as it was, and the page's other items are unchanged.

## Part C · The menu as a small database (optional)

The menu of links on every page becomes a small database, **Spaces** (docs/notion-space-design.md §3.21, §5.1), whose rows are your Spaces themselves. You then order, hide or add a Space in one place, and **+ New page** in the menu makes a page that already has the menu. **Your menu works as it is: this part is a choice, not a repair.**

It needs Notion's **hosted connection,** the one you sign in to with your Notion account (claude.ai's Notion connector, or Notion's own MCP server), because the token connection has no tool for views. The agent's text for each write is [menu.md](../../brain/brain-notion-change/references/menu.md) of the skill brain-notion-change: the box, its view, and what to do when Notion refuses.

| | A space in English | A space in Spanish |
|---|---|---|
| The database | Spaces | Espacios |
| Its properties | Name · Section · Order · Hidden | Nombre · Sección · Orden · Oculto |
| The sections | Work (blue) · Brain (purple) · My pages (green) | Trabajo · Cerebro · Mis páginas |
| The view in each box | Menu | Menú |
| The template | New Space, with "Write here." | Espacio nuevo, with «Escribe aquí.» |

**Two rules in every step.** The agent never confirms a call that Notion answers with "would delete … child page(s), database(s)": it stops and reads the page again. And from C3 on, a Space is a row: deleting the row, or the database, deletes the Space.

### C1 · Your yes or no (you)

**Already done?** A database Spaces (Espacios) with Section, Order and Hidden sits outside Brain Data, and your pages show a view of it. Then skip this part. Built in part, from a run that stopped: go on with the first step that isn't done.

The agent asks one question: "Your menu can become a small database: you order, hide and add Spaces in one place. It moves your Spaces into it, one first, so you can look. Your menu of today stays until you say so. Do you want it?"

**A no, or no hosted connection:** nothing of this part is written or recorded, your menu stays exactly as it is, and the last steps set the version to 0035 all the same. Nothing asks again. Say "run part C of migration 0035" the day you want it.

**Undo:** nothing to undo.

**Read back** (agent): your answer, in the session.

### C2 · The database and its template (agent)

**Already done?** The database is there with its four properties and the template. Then change nothing.

1. Make the database full page **on System**, or on the top page when your space has no System page. Never under Brain Data. Its properties, their options with the colours above, and these descriptions:

   | Property | English | Spanish |
   |---|---|---|
   | Name · Nombre | Owner: you. The page's own title. | Dueño: tú. El título de la propia página. |
   | Section · Sección | Owner: you. The heading this page sits under in the menu. | Dueño: tú. El encabezado del menú bajo el que está esta página. |
   | Order · Orden | Owner: you. Its place within its section, lowest first. Empty: last. | Dueño: tú. Su lugar dentro de su sección, del menor al mayor. Vacío: al final. |
   | Hidden · Oculto | Owner: you. Ticked, the page is in no menu. Nothing on it changes. | Dueño: tú. Marcado, la página no sale en ningún menú. Nada cambia en ella. |
2. Set the page layout of the database to full width, with the properties in the side panel.
3. Make the template: two columns, 25 and 75, the menu box on the left with the link to your top page and a divider above the view, the line to write over on the right. Leave its Section and Order empty.
4. Add a line that links the database to the System callout, after Skills.

**Undo:** once no page of yours is in it (C3's undo first), the agent takes the line out of the callout, and you move the empty database to the trash.

**Read back** (agent): the four properties with their descriptions and options, full width, the template with its box inside the left column, and the database outside Brain Data.

### C3 · Your Spaces go in, one first (agent; then you look)

**Already done?** Every Space you have, and Archive, is a row with a Section and an Order. Then change nothing.

| Section | Pages, with their Order (those of your modules) |
|---|---|
| Work · Trabajo | Tasks 10 · Meetings 20 · Projects 30 · Plan 40 |
| Brain · Cerebro | Knowledge 10 · Sort 20 · Archive 30 |

1. For each page, the agent records the page it sits under today. **Home isn't moved:** it is the top page. A Space of your own is listed, and goes under My pages (Mis páginas) only if you say so.
2. It moves **one** page, sets its Section and Order, and stops. **You look:** its tabs and views are there, its **Home** button still works, and so does your menu's link to it. Something is wrong: C3's undo, and the part stops there.
3. It moves the others, one by one, reading each back.

**Undo:** the agent moves each page back under the page the record names. It lands at the end of that page, not where it was. Its content, its address and the links to it don't change.

**Read back** (agent): for each page, the same blocks, tabs and views as before the move, its Section and its Order; no page is left where it was.

### C4 · A menu box on each page (agent)

**Already done?** The left column of Home and of each row has a box with a view of Spaces. Then change nothing on that page.

On Home below your menu of today, and on each row below it too, so that you see both: a plain callout, compass icon, gray, with one view of Spaces, as menu.md says. A page that starts with the Home button gets no link in the box. **Each page has a box of its own, never a synced block:** Notion removes every copy when the original of more than 10 is deleted.

The view can't be made straight in a callout. The agent makes it on the page and moves it in by rewriting the page's text, which Notion doesn't document. **Refused, or the read-back is wrong:** it puts the page back as it was and gives you the step by hand: drag the view Menu from the end of the page into the box, or into the left column. Or stop here: the menu of today is still on every page.

**Undo:** the agent takes the box and its view out of the page. The view is a window: your Spaces stay.

**Read back** (agent): on each page, one box in the left column with the view inside, gallery, grouped by Section, Hidden left out, sorted by Order; everything else on the page as before.

### C5 · What only you can click (by hand)

**Already done?** **+ New page** in the menu opens a page with the menu on its left. Then only look at 2.

1. Open Spaces → the arrow beside **New** → **•••** beside the template → **Set as default** → for every view.
2. If the cards show a picture and you don't want it: the view's settings → **Layout** → **Card preview**. It is set page by page.

**Undo:** the same menu takes the default away.

**Read back** (agent): the template reads as the default. (You): click **+ New page** under a heading of the menu, look at the page, and delete that new page.

### C6 · The menu of before goes (agent, after you have looked)

**Already done?** No page shows the menu of links. Then change nothing.

Only when you say the new menu is right. The menu of before is one synced block that every page repeats, or two (Tier 1 and Tier 2).
1. The agent reads the original and shows you what it holds. **Quick access, and anything you added, stays.** It takes out only the callout or the lines that link your Spaces, in the original, and every copy follows.
2. **If nothing would be left in the block:** it takes out the copies first and the original last.
3. A menu that isn't a synced block goes page by page.

**This step hasn't been tried on a real space.** If Notion refuses, or answers that it would delete a page, the agent stops, and you delete the box by hand in the same order. Keeping both menus does no harm.

**Undo:** the agent writes the links back in the original from the step's record. A copy that was taken out is put back by hand: copy the original, and paste it as **Paste and sync**.

**Read back** (agent): Home and each row show Quick access as before, one menu box, and no list of links; every Space is still a row of Spaces.

## The last steps

### L1 · Template version (by hand, or the agent)

**Already done?** The System callout on your top page reads `Template version: 0035`, or your space has no such line. Otherwise, after every part, if it reads a lower number, change it to `Template version: 0035`, as inline code or plain text. The agent may write it with your yes: it rewrites only that line's text, keeping its block. The line is in English in a space in Spanish too. With a brain, the connect step records it (`notion.template_version`, spec/setup.md §9).

**Undo:** the agent, or you, sets the line back to the number it read before (the step's record keeps it).

**Read back** (agent): the top page's text, read as spec/setup.md §9 reads it, holds the line `Template version: 0035` once.

## What this migration doesn't do

- **It deletes nothing of yours**: no row, property, option, page or view. C6 takes out the old menu's links, never the pages they open.
- **Parts A and B add no database, property, relation, formula, automation or paid-plan feature.** Part A adds one view of a database you have. Part C, if you say yes, adds one database, Spaces, which the brain never reads.
- **It doesn't write the page "What your brain knows".** Your agent does, in a session (spec/cli/key-layer.md §5.55.3).
- **It doesn't change a sentence you rewrote.** B1 and B2 show it to you and wait.

## Verify

Three kinds: *(API)* the agent reads it back; *(you)* only you can see it, and the agent never ticks it from what it read; *(with a brain)* it needs a connected brain.

Part A:
- [ ] *(you)* Home's left column has the view What your brain knows below the navigation, and no other Space shows it.
- [ ] *(with a brain)* After the agent publishes the page, the view lists that one row, and Sort's tab Documents doesn't.

Part B:
- [ ] *(API)* Start here's text holds "the credits included in your seat" (in Spanish, "los créditos incluidos en tu cuenta"), linked, and "with Notion credits" ("con créditos de Notion") nowhere, unless you kept your own words.
- [ ] *(API)* First things first's item **Check your plan.** says "On Free or Plus, skip items 2 to 6 and 8" ("Con el plan Free o Plus, sáltate los puntos 2 a 6 y el 8"), and its box is as it was.

Part C, if you said yes:
- [ ] *(API)* Spaces sits outside Brain Data and holds each of your Spaces and Archive, each with a Section and an Order.
- [ ] *(API)* Home and each row have one menu box, none of them synced, each with a view of its own.
- [ ] *(you)* The menu's cards open your Spaces, and their Home buttons work. **+ New page** under a heading opens a page with the menu, in that section.
- [ ] *(with a brain)* `brain notion check` names no difference because of Spaces.

Part C, if you said no:
- [ ] *(API)* No database Spaces was made, and the menu is the one of before.

The last steps:
- [ ] *(API)* The top page's text holds `Template version: 0035`, read through its callouts and columns.
- [ ] *(with a brain)* `brain config get notion.template_version` reads `"0035"`, and `brain upgrade` names no Notion migration.
