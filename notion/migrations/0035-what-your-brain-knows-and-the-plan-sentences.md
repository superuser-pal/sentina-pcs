# 0035 · 0.25.0: What your brain knows on Home, and the two sentences on Notion's plans

**Design change:** decision [0163](../../decisions/0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) §5, CC-609 (release 0.25.0; docs/notion-space-design.md §3.14, §5, §10, §10.1; spec/cli/key-layer.md §5.55.3). It is 0.25.0's one Notion migration, and each part stands alone: a part that a later change of 0.25.0 brings goes after Part B, with its line in the table, its steps, and its boxes in Verify. **Applies to:** every space built or migrated before 0.25.0, in English or Spanish. Needs migration 0034. A step already done changes nothing, so running this again is safe.

**What changes:**
- **Home lists the page "What your brain knows"** (0163 §5): one row of Documents that says what your brain knows about you, your areas and your projects, and what is still to fill in. Your agent writes that page in a session; this migration only gives it its place on Home.
- **Two sentences on Notion's plans** (CC-612): Start here and First things first read as if credits had to be bought. They come with your seat on Business and Enterprise.

| Part | For | Skip it when |
|---|---|---|
| A · What your brain knows, on Home | every space with the Documents module | Documents is off: A1 says so |
| B · The two sentences on Notion's plans | every space with a Start here callout or a First things first page | it has neither: B1 and B2 say so |
| The last steps | every space with a Template version line | it has none |

Run it after `brain upgrade` has put 0.25.0 in place, in an attended session (never from a schedule), in this order: A1, then B1 and B2, then the last steps. **The test space** (decision 0118 §4) gets it from the releasing agent, through the guard, before the end-to-end run (docs/releasing.md): its agent steps and the last step. **The template's copies,** English and Spanish, get the same steps.

Who does each step:
- **agent:** the `brain-notion-change` skill, through your Notion connection, with your yes. Notion's API can answer 200 and still ignore a write, so the agent reads every write back. Before it writes, it reads [the agent notes](README.md#notes-for-the-agent-every-migration) in the README, and records each step with its undo (`brain migration record`, [spec/cli/migration.md](../../spec/cli/migration.md)) before it writes.
- **by hand:** you, in Notion.

**Nothing of yours is deleted.** No row, property, option, page or view goes, and no value you set changes. B1 and B2 replace a sentence the product wrote, and only while it still reads as the product wrote it.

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

## The last steps

### L1 · Template version (by hand, or the agent)

**Already done?** The System callout on your top page reads `Template version: 0035`, or your space has no such line. Otherwise, after every part, if it reads a lower number, change it to `Template version: 0035`, as inline code or plain text. The agent may write it with your yes: it rewrites only that line's text, keeping its block. The line is in English in a space in Spanish too. With a brain, the connect step records it (`notion.template_version`, spec/setup.md §9).

**Undo:** the agent, or you, sets the line back to the number it read before (the step's record keeps it).

**Read back** (agent): the top page's text, read as spec/setup.md §9 reads it, holds the line `Template version: 0035` once.

## What this migration doesn't do

- **It deletes nothing of yours**: no row, property, option, page or view.
- **Parts A and B add no database, property, relation, formula, automation or paid-plan feature.** Part A adds one view of a database you have.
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

The last steps:
- [ ] *(API)* The top page's text holds `Template version: 0035`, read through its callouts and columns.
- [ ] *(with a brain)* `brain config get notion.template_version` reads `"0035"`, and `brain upgrade` names no Notion migration.
