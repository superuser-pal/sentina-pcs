# 0035 · 0.25.0: What your brain knows on Home, the two sentences on Notion's plans, the menu if you want it, and the name Sentina PCS

**Design change:** decision [0163](../../decisions/0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) §5, CC-609, and decision [0188](../../decisions/0188-the-scope-review-of-0-25-0.md) §2, §6 and §9, CC-732 and CC-622 (release 0.25.0; docs/notion-space-design.md §3.14, §3.21, §5, §5.1, §10, §10.1; spec/cli/key-layer.md §5.55.3). It is 0.25.0's one Notion migration, and each part stands alone. **Applies to:** every space built or migrated before 0.25.0, in English or Spanish. Needs migration 0034. A step already done changes nothing, so running this again is safe.

**What changes:**
- **Home lists the page "What your brain knows"** (0163 §5): one row of Documents that says what your brain knows about you, your areas and your projects, and what is still to fill in. Your agent writes that page in a session; this migration only gives it its place on Home.
- **Two sentences on Notion's plans** (CC-612): Start here and First things first read as if credits had to be bought. They come with your seat on Business and Enterprise.
- **The menu can become a small database** (CC-732), if you say yes. A no leaves your menu, and everything else, exactly as it was.
- **The product is now called Sentina PCS** (CC-622), so the pages it wrote say so, after your yes. A title or a sentence you changed stays yours. You paste one text in Notion Brain Assistant by hand. In a space in Spanish, «habilidad» becomes «skill», and you paste three button messages.

| Part | For | Skip it when |
|---|---|---|
| A · What your brain knows, on Home | every space with the Documents module | Documents is off: A1 says so |
| B · The two sentences on Notion's plans | every space with a Start here callout or a First things first page | it has neither: B1 and B2 say so |
| C · The menu as a small database, **optional** | a space whose owner wants it, with Notion's hosted connection | you say no: C1 asks once |
| D · The name Sentina PCS | every space | you say no: D1 asks once, with every change in view |
| The last steps | every space with a Template version line | it has none |

Run it after `brain upgrade` has put 0.25.0 in place, in an attended session (never from a schedule), in this order: A1, then B1 and B2, then C1 to C6 if you say yes, then D1 to D7, then the last steps. **The test space** (decision 0118 §4) gets it from the releasing agent, through the guard, before the end-to-end run (docs/releasing.md): its agent steps and the last step, without Part C, which needs the hosted connection and somebody who looks, and without D5, which needs a brain's Git history. **The template's copies,** English and Spanish, get the same steps, Part C included ([TEMPLATE.md](../TEMPLATE.md), "What 0.25.0 changes in both templates").

Who does each step:
- **agent:** the `brain-notion-change` skill, through your Notion connection, with your yes. Notion's API can answer 200 and still ignore a write, so the agent reads every write back. Before it writes, it reads [the agent notes](README.md#notes-for-the-agent-every-migration) in the README, and records each step with its undo (`brain migration record`, [spec/cli/migration.md](../../spec/cli/migration.md)) before it writes.
- **by hand:** you, in Notion.

**Nothing of yours is deleted.** No row, property, option, page or view goes, and no value you set changes. B1 and B2 replace a sentence the product wrote, and only while it still reads as the product wrote it. Part C moves your Spaces, whole, and C6 takes the menu's old links away only when you say so. Part D replaces words the product wrote, shown to you first.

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

**Migration 0036 leaves this step with nothing to do.** Notion Brain Assistant and its buttons left the product in 0.26.0, so skip it, whether or not [part E of 0036](0036-to-review-who-does-it-and-a-few-fields-first.md) has run, and say so. The sentence leaves with 0036's E3.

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

**Migration 0036 leaves this step with nothing to do.** Notion Brain Assistant and its buttons left the product in 0.26.0, so skip it, whether or not [part E of 0036](0036-to-review-who-does-it-and-a-few-fields-first.md) has run, and say so. The item leaves with 0036's E3.

Open **First things first** (**Primeros pasos** in Spanish) under your top page, and find the to-do that starts with **Check your plan.** (**Comprueba tu plan.**).
1. **Already done?** Its text is the one under **After**. Then change nothing.
2. **There is no such page or item:** skip this step and say so.
3. **It holds the product's text:** replace it, keep its first words in bold and its box as it is, ticked or not, and link the same words as in B1.

**English**
- **Before:** **Check your plan.** Notion Brain Assistant and its buttons need Notion's Business or Enterprise plan with Notion credits. Without credits, skip items 2 to 6 and 8 (the buttons won't work on your plan): do item 7, then ask Claude Code or Codex for a skill by its name instead, such as "prep my 3pm" or "tidy that capture".
- **After:** **Check your plan.** Notion Brain Assistant and its buttons need Notion's Business or Enterprise plan. They run on the credits included in your seat each month: you don't buy any. On Free or Plus, skip items 2 to 6 and 8 (the buttons won't work on your plan): do item 7, then ask Claude Code or Codex for a skill by its name instead, such as "prep my 3pm" or "tidy that capture".

**Spanish**
- **Before:** **Comprueba tu plan.** Notion Brain Assistant y sus botones necesitan el plan Business o Enterprise de Notion con créditos de Notion. Sin créditos, sáltate los puntos 2 a 6 y el 8 (los botones no funcionan en tu plan): haz el punto 7 y después pídele a Claude Code o Codex una habilidad por su nombre, por ejemplo «prepara mi reunión de las 3» o «refina esa captura».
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

**Part D of [migration 0036](0036-to-review-who-does-it-and-a-few-fields-first.md) ran before this one?** It did when your space has a page Guide (Guía) of ours, or the page Sort (Por organizar) starts by saying that it left the menu. Then the table below is out of date: take the pages, the Order and the Hidden of that migration's D8. Skills and Guide go in, and Sort and Archive get **Hidden** ticked in the same write as their Section and Order, so neither shows in the new menu.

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

## Part D · The name Sentina PCS

Ultimate Brain is now called **Sentina PCS** (Sentina Personal Context System). This part writes the new name where the product wrote the old one in your space: the top page's title, Start here, First things first, the skill pages and the two guides. In a space in Spanish, «habilidad» also becomes «skill». After it, you paste one text by hand, and in Spanish three more.

**Everything works the same with a yes or a no.** The brain finds your space by the ids of its pages and databases, and this part changes none. Links, buttons, databases, properties, options, views, `Template version:` and the names of the skills stay. In a space in Spanish one link changes too, the setup guide's (D3).

**The rule for every text.** The agent compares what your page says with the words under **Before**, without their links, bold and colours:
- **It says those words:** it replaces them with the ones under **After**, and nothing else. The style, links and mentions around them stay, and so does a box you ticked.
- **It says the words under After:** done, nothing to write.
- **It says something else:** you, or an older version, wrote it. The agent shows it to you beside the new text, and leaves it as it is unless you say which one you want.

The old name anywhere else, such as in a note, a task or a page of yours, is yours. The agent neither changes it nor lists it.

### D1 · The list, and your yes (agent, then you)

**Already done?** Nothing in D2 to D4 still says its Before, **and** each guide page is done by D5's own "Already done?", or stays whole by its point 3. Then say so, name a page that stays whole, write nothing, and go to D6.

The agent reads the places of D2 to D5 and writes nothing yet. Then it shows one list, in three groups:
1. **What changes:** each place, with the text before and the text after.
2. **What stays because you changed it:** each title or text that is yours, by its name, and each guide page that stays whole, with what keeps it so (D5).
3. **What your space doesn't have,** such as a guide page: one line.

Then it asks one question: "Shall I write these changes?" **That one yes covers D2 to D5,** and you can leave out any line of the list. Each write is still recorded first and read back.

**A no:** nothing is written or recorded, your space keeps the old name, and the last steps set the version to 0035 all the same. Nothing asks again. Say "run part D of migration 0035" the day you want it.

**Undo:** nothing to undo.

**Read back** (agent): your answer, in the session.

### D2 · The title of your top page (agent)

The top page is the one Brain Data is in (Datos del cerebro in a space in Spanish).

**Already done?** Its title is **Sentina PCS**. Then change nothing.

- **Before:** Ultimate Brain
- **After:** Sentina PCS

In a space in Spanish, the title the product gave is another one:
- **Before:** Segundo Cerebro
- **After:** Sentina PCS

**Any other title is yours** ("My space", or "Ultimate Brain · Test"): it stays, and the agent names it. Only the title is written, never the icon or the content. A link to the page keeps working, and each one that shows its title shows the new one.

**Undo:** the agent puts the earlier title back, from the step's record.

**Read back** (agent): the title, and the page's id, which is the one it had.

### D3 · Start here and First things first (agent)

**Already done?** No text below still says its Before. Then change nothing.

**Start here,** the callout on the top page. In English:
- **Before:** This is the Notion half of Ultimate Brain.
- **After:** This is the Notion half of Sentina PCS.
- **Before:** Next: install Ultimate Brain, and in your brain folder tell your agent "set up my brain".
- **After:** Next: install Sentina PCS, and in your brain folder tell your agent "set up my brain".

In Spanish (Empieza aquí):
- **Before:** Esta es la mitad de Ultimate Brain que vive en Notion.
- **After:** Esta es la mitad de Sentina PCS que vive en Notion.
- **Before:** Ahora instala Ultimate Brain y, en la carpeta de tu cerebro, dile a tu agente «configura mi cerebro».
- **After:** Ahora instala Sentina PCS y, en la carpeta de tu cerebro, dile a tu agente «configura mi cerebro».
- **Before:** La guía de instalación muestra todos los pasos (en inglés).
- **After:** La guía de instalación muestra todos los pasos.

**First things first,** the page under the top page: its opening line and its item "Set up your brain". In English:
- **Before:** "Your top page" is the page this one sits under ("Ultimate Brain" unless you renamed it).
- **After:** "Your top page" is the page this one sits under ("Sentina PCS" unless you renamed it).
- **Before:** Install Ultimate Brain first: Get started shows every step.
- **After:** Install Sentina PCS first: Get started shows every step.

In Spanish (Primeros pasos), the opening line, the items "Dale acceso", "Comprueba las menciones", "Elige tu agente" and "Configura tu cerebro". Its item "Comprueba tu plan" is B2's.
- **Before:** «Tu página principal» es la página en la que está esta («Segundo Cerebro», si no le cambiaste el nombre).
- **After:** «Tu página principal» es la página en la que está esta («Sentina PCS», si no le cambiaste el nombre).
- **Before:** El agente usa las habilidades de la base de datos Skills que tenga en Herramientas y acceso, así que deja ahí solo una: la que está dentro de tu página principal.
- **After:** El agente usa las skills de la base de datos Skills que tenga en Herramientas y acceso, así que deja ahí una sola base de datos Skills: la que está dentro de tu página principal.
- **Before:** Comprueba las menciones de sus habilidades.
- **After:** Comprueba las menciones de sus skills.
- **Before:** Deja el mensaje como está: el nombre de la habilidad, su «Lo confirmo» y su @Esta página.
- **After:** Deja el mensaje como está: el nombre de la skill, su «Lo confirmo» y su @Esta página.
- **Before:** Instala antes Ultimate Brain: la guía de instalación muestra todos los pasos (en inglés).
- **After:** Instala antes Sentina PCS: la guía de instalación muestra todos los pasos.

**The link of «la guía de instalación»,** in both Spanish texts that name it: with the new text it opens https://github.com/superuser-pal/sentina-pcs/blob/main/docs/es/setup.md, the setup page in Spanish. It opened the README, in English. Where the text stays because you changed it, so does its link.

**You kept your own title in D2?** The opening line is changed all the same: it says which title the page has when nobody changed it.

**Undo:** the agent puts each earlier sentence back, with its link, from the step's record.

**Read back** (agent): each text under After once, its Before nowhere, the links open what they opened, but for the setup guide's in Spanish, which opens the address above, and every box is as it was.

### D4 · The skill pages (agent)

**With 0.26.0 installed, skip this step** and say so: [part E of migration 0036](0036-to-review-who-does-it-and-a-few-fields-first.md) gives Today, Prep and Write minutes their whole text, with the new name. It knows a page as the product's by its whole text, so a page with one sentence changed here would count as yours.

The pages of **Skills**, linked from System on your top page.

**Already done?** No page below still says its Before. Then change nothing.

In English:
- **Today**
  - **Before:** Goal: show what's waiting for me today in Ultimate Brain.
  - **After:** Goal: show what's waiting for me today in Sentina PCS.
- **Weekly review,** which also says now that a changed fact may wait
  - **Before:** the next catch-up applies your ticks. Waiting for you is decided in Claude Code or Codex
  - **After:** the next catch-up applies your ticks; a changed fact may wait for your next session in Claude Code or Codex. Waiting for you is decided in Claude Code or Codex

In Spanish, where a topic's main line is also called «la línea principal» now:
- **Hoy**
  - **Before:** Objetivo: mostrar lo que me espera hoy en Ultimate Brain.
  - **After:** Objetivo: mostrar lo que me espera hoy en Sentina PCS.
- **Revisar notas**
  - **Before:** una viñeta con lo esencial y viñetas que empiezan en negrita
  - **After:** una viñeta con la línea principal y viñetas que empiezan en negrita
  - **Before:** una línea de lo esencial de más de unas 25 palabras, una línea de más de unas 15 palabras
  - **After:** una línea principal de más de unas 25 palabras, otra línea de más de unas 15 palabras
- **Escribir notas,** in the prompt of its body
  - **Before:** Primero, una viñeta con lo esencial, sin prefijo:
  - **After:** Primero, una viñeta con la línea principal, sin prefijo:
  - **Before:** contando la de lo esencial.
  - **After:** contando la línea principal.
  - **Before:** tiene solo la línea de lo esencial.
  - **After:** tiene solo la línea principal.
  - **Before:** (cada tarea, cada título de tema, cada viñeta de lo esencial o con prefijo)
  - **After:** (cada tarea, cada título de tema, cada línea principal y cada viñeta con prefijo)
  - **Before:** (cada tarea, línea de lo esencial y línea con prefijo)
  - **After:** (cada tarea, línea principal y línea con prefijo)

- **Where the text is.** In a space from the template it is in **Description**. That property is written whole, so send back every piece it had, with its style and its mentions, and only those words changed.
- **A page from before 0.18.0** has the text in its body and one short line in Description, which may also hold the old name. That line changes too when, with the new name in it, it is word for word the skill's **Description:** line in [brain-assistant.md](../brain-assistant.md), or **Descripción:** in [es/brain-assistant.md](../es/brain-assistant.md).
- **The page's title, and a skill you wrote yourself,** stay.
- **A page that says neither text** has the words of an earlier version, or yours. Name it. To see the difference with the product's text, the agent runs `scripts/skills-pages-check.mjs`, as [TEMPLATE.md](../TEMPLATE.md) says ("In your own space").

**Undo:** the agent puts each earlier sentence back, from the step's record.

**Read back** (agent): each changed page has the text under After, every mention it had, and the same title.

### D5 · The two guides (agent)

**How it works** and **Everyday guide** (Cómo funciona and Guía diaria), linked from System, are copies of the product's guides. 0.25.0 changed much of both, so a page is replaced whole or left whole.

**Already done?** The page has the headings of the installed guide, in its order, and says "Sentina PCS" where it said the old name. Then change nothing.

| Page | The installed guide, in your brain folder |
|---|---|
| How it works · Cómo funciona | `.agents/skills/brain-howto/references/guide.md` · `references/es/guide.md` |
| Everyday guide · Guía diaria | `references/everyday-guide.md` · `references/es/everyday-guide.md`, in the same folder |

1. **Is anything on the page yours?** The agent reads the page's blocks, not only its words. Your brain's Git has every version of the guide it ever had: `git log --format=%h -- <the file>`, and `git show <commit>:<the file>` for each. A line of the page that is in none of them, compared by its words, is yours, or from before your brain. **So is every one of these, words or not:** an image, a file, a video, an embed, a bookmark, a drawing, a database, a page inside it, or a block the connection can't read. The guides have none of them. **So is a link** to an address that none of those versions has, but for the link between the two guides, and one Notion made of the words it is on (`AGENTS.md`). **Never yours by themselves:** a table, which is compared by the words in its cells, a divider and an empty line. The guides are full of them.
2. **Nothing is:** the page takes the installed guide's text. In D1's list this is one line: the page's name, how many of its sections change, that a colour, bold or other format you gave to the guide's own words goes with it, and that Notion keeps the earlier text in the page's version history. A link that isn't an address on the web becomes plain text.
3. **Something is, or your brain has no such history:** the page stays whole, and nothing on it is written. The agent names it, shows up to five of those lines, and names each of those blocks and links with the heading it is under ("an image under Meetings"). It never carries them over to a new text. Say "replace it all the same" if you don't need them.

**Undo:** you, on the page: ••• → **Version history** → the version before → **Restore**.

**Read back** (agent): the page's headings are the guide's, in order, and its page id is the one it had.

### D6 · Paste Notion Brain Assistant's Instructions (by hand)

**Migration 0036 leaves this step with nothing to do.** Notion Brain Assistant and its buttons left the product in 0.26.0, so skip it, whether or not [part E of 0036](0036-to-review-who-does-it-and-a-few-fields-first.md) has run, and say so. An agent you keep goes on with its text.

Notion's API can't read or write an agent's Instructions, so only you can do this. **No Notion Brain Assistant?** Skip this step.

**Already done?** Your agent's Instructions start with the first line under **After**, and hold the other texts under **After** too. Then change nothing.

Open **Agents → Notion Brain Assistant → Instructions**. Then one of the two:

**You never changed them: paste them whole.** The agent gives you the text in one block, from the installed package: the block under **Instructions** in [brain-assistant.md](../brain-assistant.md), or under **Instrucciones** in [es/brain-assistant.md](../es/brain-assistant.md) for a space in Spanish. Select all, paste it, and replace each `[@Brain Data]` and `[@How it works]` (`[@Datos del cerebro]`, `[@Cómo funciona]`) with an @mention of that page under your top page.

**You added rules of your own: change only these.** Your lines and mentions stay. In English:
- The first line.
  - **Before:** You are Notion Brain Assistant, my helper for the Ultimate Brain workspace.
  - **After:** You are Notion Brain Assistant, my helper for the Sentina PCS workspace.
- The end of the rule on a Weekly row's ticks.
  - **Before:** I tick, then set the row Ready, and the next catch-up applies it.
  - **After:** I tick, then set the row Ready, and the next catch-up applies it; a changed fact may wait for my next session in Claude Code or Codex.
- The first rule, new in 0.24.0. If you don't have it, paste it right under "Rules:".
  - **After:** - Answer in the language I write in. The brain may write a row in English or in Spanish: read its headings in either, and its name too ("Semana del 9 nov 2026" is "Week of 9 Nov 2026"). On a page, use the exact words, names and fixed headings your skill gives.

In Spanish:
- The first line.
  - **Before:** Eres Notion Brain Assistant, mi ayudante para el espacio de Ultimate Brain.
  - **After:** Eres Notion Brain Assistant, mi ayudante para el espacio de Sentina PCS.
- «habilidad» becomes «skill», and «habilidades» becomes «skills», in six places. Nothing else around them changes.

**Undo:** you, the same way: put the earlier text back. Copy it somewhere before you paste.

**Read back** (you): the first line says Sentina PCS, and each mention opens the page under your top page. Then ask it **Run Today** (**Ejecuta Hoy**): it answers as before.

### D7 · The messages of three buttons, in a space in Spanish (by hand)

**Migration 0036 leaves this step with nothing to do.** Notion Brain Assistant and its buttons left the product in 0.26.0, so skip it, whether or not [part E of 0036](0036-to-review-who-does-it-and-a-few-fields-first.md) has run, and say so. The three buttons are hidden by 0036's E2.

A space in English skips this step: its three messages don't change. So does one with no Notion Brain Assistant.

**Already done?** The three messages say "Ejecuta tu skill". Then change nothing. **A button that still says "habilidad" keeps working:** it calls its skill by the same name.

For each: open the database as a full page → ••• → Propiedades → the button → its message. Replace the message with this one. Then delete `@Esta página`, type `@` in its place and pick the current page. Leave the agent it is sent to as it is.
1. **Bandeja de entrada → Refinar:**
   ```text
   Ejecuta tu skill Refinar captura en esta página de la Bandeja de entrada: @Esta página. Lo confirmo: reemplaza el texto que hay debajo del título por el nuevo, como dice la skill. No cambies el título, el Estado del cerebro ni ninguna propiedad.
   ```
2. **Documentos → Redactar:**
   ```text
   Ejecuta tu skill Redactar en esta página de Documentos: @Esta página. Lo confirmo: hazlo como dice la skill. No cambies ninguna propiedad ni ninguna otra página.
   ```
3. **Documentos → Actualizar:**
   ```text
   Ejecuta tu skill Actualizar reporte en este reporte: @Esta página. Lo confirmo: añade o reemplaza el desplegable Actualización propuesta como dice la skill. No cambies el texto del reporte que está fuera de él, ni ninguna propiedad.
   ```

**You wrote a message of your own?** Change only the word «habilidad» in it, or leave it.

**Undo:** you, the same way, with the word «habilidad» in place of «skill».

**Read back** (you): click each button on a page you can throw away: Notion Brain Assistant answers on that page. Then delete that page.

## The last steps

### L1 · Template version (by hand, or the agent)

**Already done?** The System callout on your top page reads `Template version: 0035`, or your space has no such line. Otherwise, after every part, if it reads a lower number, change it to `Template version: 0035`, as inline code or plain text. The agent may write it with your yes: it rewrites only that line's text, keeping its block. The line is in English in a space in Spanish too. With a brain, the connect step records it (`notion.template_version`, spec/setup.md §9).

**Undo:** the agent, or you, sets the line back to the number it read before (the step's record keeps it).

**Read back** (agent): the top page's text, read as spec/setup.md §9 reads it, holds the line `Template version: 0035` once.

## What this migration doesn't do

- **It deletes nothing of yours**: no row, property, option, page or view. C6 takes out the old menu's links, never the pages they open.
- **Parts A, B and D add no database, property, relation, formula, automation or paid-plan feature.** Part A adds one view of a database you have. Part C, if you say yes, adds one database, Spaces, which the brain never reads.
- **It changes no id.** The name is only text: the brain finds your space after Part D as it did before it.
- **It doesn't write the page "What your brain knows".** Your agent does, in a session (spec/cli/key-layer.md §5.55.3).
- **It doesn't change a sentence you rewrote.** B1, B2 and Part D show it to you and wait.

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

Part D, if you said yes:
- [ ] *(API)* The top page is called Sentina PCS, or has the title you gave it, and its id is the one it had.
- [ ] *(API)* The words under **Before** in D3 and D4 are nowhere in Start here, First things first and the skill pages, but in the texts you kept.
- [ ] *(API)* Running part D again finds nothing to write.
- [ ] *(you)* Notion Brain Assistant's Instructions start with the line that says Sentina PCS, and **Run Today** answers as before.
- [ ] *(you)* In a space in Spanish, the messages of Refinar, Redactar and Actualizar say "Ejecuta tu skill".
- [ ] *(with a brain)* `brain notion check` reads the same databases as before, and names no difference because of the name.

Part D, if you said no:
- [ ] *(API)* The top page has the title it had.

The last steps:
- [ ] *(API)* The top page's text holds `Template version: 0035`, read through its callouts and columns.
- [ ] *(with a brain)* `brain config get notion.template_version` reads `"0035"`, and `brain upgrade` names no Notion migration.
