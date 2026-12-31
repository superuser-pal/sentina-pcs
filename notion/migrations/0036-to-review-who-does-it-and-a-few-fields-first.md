# 0036 · 0.26.0: The status To review, who does a task, a few fields first, seven pages, and Notion AI leaves

**Design change:** decision [0193](../../decisions/0193-a-shorter-notion-and-a-place-for-everything.md) §2, §3 and §5 decision [0192](../../decisions/0192-one-way-to-do-a-task-processes-and-factories.md) §1 decision [0194](../../decisions/0194-what-leaves-in-0-26-0.md) §1 and decision [0196](../../decisions/0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md) §3, CC-773, CC-774, CC-776 and CC-777 (release 0.26.0; docs/notion-space-design.md §3.11, §3.12, §3.15 to §3.17, §3.21, §5, §10). It is 0.26.0's one Notion migration: later tasks of the release add their parts to it, and each part stands alone. **Applies to:** every space built or migrated before 0.26.0, in English or Spanish. Needs migration 0034; without 0035's optional menu it works the same. A step already done changes nothing, so running this again is safe.

**What changes:**
- **Tasks gain the status To review:** the work is finished and waits for you to look at it. It shows in Today, and in the tab Open of its area and project, until you mark it Done.
- **Agent becomes Who does it, and its option Brain becomes AI.** They are renamed in place, so every task keeps its value.
- **Two new fields, empty:** Process on Tasks, and Date on the Inbox.
- **Each page shows a few fields first,** and folds the rest in a group you can open.
- **Fewer tabs, and no page to sort things in:** seven pages, with 17 tabs between them. Sort leaves the menu; it isn't deleted.
- **"Today", "prep my meeting" and "write the minutes" work with the AI you already use,** from three pages in Skills. Notion Brain Assistant, its buttons and the Accept step are no longer part of Sentina PCS. **A document that waits on Accept is settled first,** and nothing else runs until it is.
- **Two pages say how an AI works with your brain:** Guide for any AI, which the AI reads, and Guide, which is for you. They can't make an AI follow them, and they say so.

| Part | For | Skip it when |
|---|---|---|
| First · The documents that wait on Accept | every space with a brain and the Documents module | Documents is off, or there is no brain: F1 says so |
| A · To review | every space with the Tasks module and the default Tasks database | Tasks is off, or you mapped your own tasks database: A1 says so |
| B · The fields | B1 and B2 as part A; B3 every space | each step says so |
| C · A few fields first | every space | the database isn't in your space |
| D · Seven pages, 17 tabs | every space | you say no in D1; a page you don't have is skipped |
| E · Notion AI leaves | every space | each step says so |
| G · A guide for any AI | every space | you say no in G1; each step says so |
| The last steps | every space | never: L1 counts the rows again |

**The names in your space.** Each step uses the English name; a space in Spanish has the other one:

| English | Spanish |
|---|---|
| Tasks · Status: To Do, Doing, To review, Waiting On, Someday, Done, Won't Do | Tareas · Estado: Por hacer, En curso, Por revisar, En espera, Algún día, Completado, Descartada |
| Tasks · Agent, Brain → Who does it, AI | Tareas · Agente, Cerebro → Quién la hace, IA |
| Tasks · Process | Tareas · Proceso |
| Inbox · Date | Bandeja de entrada · Fecha |
| More, the folded group | Más |
| Documents · Accepted, Accepted at; the buttons Accept, Write, Update | Documentos · Aceptado, Aceptado el; Aceptar, Redactar, Actualizar |
| Inbox · the button Tidy | Bandeja de entrada · Refinar |
| Skills · Today, Prep, Write minutes | Skills · Hoy, Preparar reunión, Escribir notas |
| Guide, Guide for any AI | Guía, Guía para cualquier IA |

Part D has its own table, with the pages and their tabs.

Run it after `brain upgrade` has put 0.26.0 in place, in an attended session (never from a schedule), in this order: **F1 alone, until it is settled**, then A1 to A5, B1 to B3, part C, D1 to D8, E1 to E4, G1 and G2, then the last steps. There is no part F: F1 is the first step. **The test space** (decision 0118 §4) gets it from the releasing agent, before the end-to-end run (docs/releasing.md).

**Why the status comes before the view here.** Decision 0193 §5 changes views before a status, so that no task drops out of sight. A Notion filter can't name an option that doesn't exist yet. So A2 adds To review with no task in it, A3 and A4 make Today and the tab Open of your area and project pages show it, and only then does A5 let anything set it. At no point is a task in a status that Today doesn't show. Part D changes no status and no option, so it can come after.

Who does each step:
- **agent:** the `brain-notion-change` skill, through your Notion connection, with your yes. Notion's API can answer 200 and still ignore a write, so the agent reads every write back. Before it writes, it reads [the agent notes](README.md#notes-for-the-agent-every-migration) in the README, and records each step with its undo (`brain migration record`, [spec/cli/migration.md](../../spec/cli/migration.md)) before it writes.
- **by hand:** you, in Notion. An agent whose Notion connection can write views and layouts (Notion's hosted one) may do A3, A4, part C, D2 to D5 and E2 instead, with your yes, and reads them back.

**Nothing of yours is deleted.** No row, field, option, page or text goes, and no value you set changes. Part D takes away eight tabs of ours, each a view of rows you also see elsewhere, after your yes to its list. Fields, options, views, tabs and pages you added stay as they are. Part E writes only where the page still says the product's own words. A skill page you changed is named and left.

**Going back to 0.25.0** (spec/skills-delivery.md §8.4) isn't an undo of all this. Each step has a line **Back to 0.25.0**, and only these three can start it: **undone** (the step's undo, run), **stays** (0.25.0 works with it) or **instead** (something else is done). "take my brain back to 0.25.0" first records a done step "Go back to 0.25.0" with no undo, so that a run cut short is known for what it is. Then it runs them from the last step to the first, but L2, which ends it, with your yes, each recorded; then `brain migration record 0036` with `{ "outcome": "undone", "stays": [the numbers of the steps that stay] }`, and `brain upgrade --back`. **With no record of this migration** (a space made or connected with 0.26.0), the same lines are run on what the space holds: what a line calls undone is done as its step's Undo says, from what is there. No field, option, page or value goes. A field someone deleted isn't in it: it comes back only by hand in Notion, from the database's list of deleted properties, and the agent names it.

**Coming forward again,** after `brain upgrade`: the first step without a number starts a new record. The tasks the way back moved to Doing go back to To review, only those still in Doing; their ids are in Git's earlier version of the record. Then this migration, from F1: what stayed is already done.

## First · The documents that wait on Accept

### F1 · Settle each one before anything else (agent, with you)

Until 0.25.0 you clicked **Accept** on a Document or a report, and the next catch-up took its text into the brain. That step is leaving. What you wrote there must not stay behind unseen, so **no other step of this migration runs until this one is settled.** The text on your pages stays where it is, whatever you answer.

1. **No brain, or Documents is off:** skip this step and say so. No text waits for a brain that doesn't read it.
2. `brain sync wording --json` lists every Document and report whose text may differ. **None:** settled. Go to A1.
3. **Read the page of every one of them,** not only those edited lately, into a fresh snapshot with its text: brain-sync's Pull, and its [accepted-wording.md](../../.agents/skills/brain-sync/references/accepted-wording.md) steps 1 to 3.
4. `brain sync waiting --input <snapshot> --json` ([spec/cli/sync-waiting.md](../../spec/cli/sync-waiting.md)). **It ends with 0 and `settled` is true:** go to A1. **Otherwise** it names each page that waits, and you go on here.
5. **Show each one,** with its title, its link and the whole difference between the page and the brain, and ask:
   > **<title>** has text in Notion that your brain doesn't have. Take it in, or leave it only in Notion?
   - **Take it in:** accepted-wording.md step 8. Where `can_take_in` is false, say why, and what would let it in: a Proposed revision or refresh still on the page (move what you want into the text, then delete the toggle); a block that can't be converted (turn the table or the image into text); an empty page; a report that lost a heading or a link.
   - **The brain's own text is withheld** (you excluded something it rests on): say so, and don't offer to take the page in, since that would replace text you can't see. Leaving it only in Notion is the one answer here.
   - **Leave it only in Notion:** where `state` is `accepted`, the agent keeps the time of Accepted at in this step's record, unticks **Accepted** and clears **Accepted at**, with your yes, and reads both back. For a draft or a proposal it changes nothing. Either way the page's text stays, and the note's id goes to the next check with `--left <note id>`.
6. **`unread`:** a page that couldn't be read. Read it again. A page you deleted is answered with `--left`. Never take an unread page for an empty one.
7. **Again from 3,** with the same `--left` ids, until the command ends with 0.

**No answer, a no to the migration, or a stop here:** everything stays as it is. The template version doesn't change, so the next attended session starts at this step again. **A scheduled run never answers for you.**

**After it is settled,** a document you edit later isn't lost either: a publication never writes over it, and "take in this document" brings it in when you say so.

**A ticked Accepted on a page that isn't one of them** (a Document the brain didn't promote): the brain never took text from it. Name it, and leave it.

**Undo:** a text left in Notion: the agent ticks Accepted and sets Accepted at back to the time in its record. A text taken in: "undo that" in the same session, or the commit before it in your brain; the page in Notion never changed.

**Back to 0.25.0:** stays: a text you took in is the brain's, and 0.25.0 writes nothing over one left only in Notion: it holds that page as your draft.

**Read back** (agent): `brain sync waiting` ends with 0, and no page it named has lost a word.

## Part A · To review

### A1 · What every view shows today (agent; reads only)

1. **Tasks is off** (no `notion.tasks.database` in `brain.json`, or the Tasks module off): skip parts A and B1, B2 and say so.
2. **Your own tasks database is mapped** (0018: `notion.tasks.database` is not the Tasks database under Brain Data): skip them too and say so. Nothing in your database changes here. `brain-connect-notion` offers you each change once, one yes at a time (spec/setup.md §6.2.5), and everything works on a no.
3. **Otherwise,** count and keep in this step's record: the rows of Tasks per Status, the rows per Agent, and the rows each view of Tasks shows. Read the view where your connection reads views; where it doesn't, query Tasks with the filter the view has in [views-guide.md](../views-guide.md) (§1, §2, §7a and §9 to §9b) and name the views you changed yourself, which only you can count.
4. Keep Status as it is, whole: each option's id, name, colour and group, their order, and the default.

**Undo:** nothing to undo.

**Back to 0.25.0:** stays: it wrote nothing.

**Read back:** the counts, shown to you in one short table.

### A2 · Tasks · Status gains To review (agent; or by hand)

1. **Already done?** Status has an option **To review** (**Por revisar**, or either name in other capitals), in the group that holds Doing. Then add nothing, whoever added it. It is there in another group: change nothing, and give the step by hand, below.
2. **Status isn't a status property:** change nothing, report it and stop here, since this write would replace its type. **It has no Doing** (you renamed or removed it): change nothing, report it and ask which option means work in progress. The rest of this step uses that one.
3. **Missing:** read Status again just before the write, and start at 1 if it changed. Send a data source update on Tasks with **every** option it has, each with its id, name, colour and group, in its order, and To review right after Doing. **An option left out of the list is deleted,** and its tasks lose their status, so never send To review alone, nor a list you didn't read in this step. The group's name is the one the database gives for Doing's group, never one you type: `In progress` in a space made in English, and possibly another in yours.
   ```json
   { "Status": { "status": { "options": [
     { "id": "<its id>", "name": "To Do", "color": "<its colour>", "group": "<its group>" },
     { "id": "<its id>", "name": "Doing", "color": "<its colour>", "group": "<Doing's group>" },
     { "name": "To review", "color": "yellow", "group": "<Doing's group>" },
     { "id": "…", "name": "…every other option, yours included…", "color": "…", "group": "…" }
   ] } } }
   ```
4. Read it back, as below. **It isn't as it should be:**
   - **An option is missing, or a task lost its status:** stop. Name it, and put it back at once: in Notion, open Tasks, **•••** → **Version history**, or add the option in its group and set the tasks named in A1's record.
   - **Notion refused the write, or To review landed in another group:** nothing else is written. Do it by hand, below.
   - **The default is no longer what it was:** set it back by hand, in the same place: Status → **Default**.

**By hand:** open **Tasks** as a full page → **•••** → **Edit properties** → **Status** → under the group that holds **Doing**, **+** → type **To review** → Enter. In Spanish: open **Tareas** → **•••** → **Editar propiedades** → **Estado** → under the group that holds **En curso**, **+** → **Por revisar**. If it is there in another group, drag it under Doing. Then tell the agent, which reads it back.

**What is known:** a write like this put To review in In progress on the test space on 2026-12-30, with every id, the default and every row kept. It hasn't been tried on a Tasks table made from the published template, nor in Spanish ([spec/capture-and-review.md](../../spec/capture-and-review.md) §9.4, T8).

**Undo:** only where this step added To review (its record says so); one you had stays. The agent reads Status again just before the write and sends every option it has then but To review, each with its id, name, colour and group. While a task is in To review it doesn't undo: it names those tasks and asks, since removing the option clears their status.

**Back to 0.25.0:** instead: To review stays in Status, and no task stays in it, since 0.25.0 doesn't know that status. Record one new step: what changes is "Move the tasks in To review to Doing", `before` is their ids, and its undo puts them back. A record holds 2,000 characters there, so take about 50 tasks a step. Then set each to Doing and read it back. Never remove the option.

**Read back:** To review is in the same group as Doing; every option A1 kept is there with its id, name, colour and group; the default is To Do (the one A1 kept); and the count of tasks per Status is A1's, with none in To review.

### A3 · Today shows it (by hand, or an agent that can write views)

**Already done?** On the Tasks page, a task in To review shows in the tab **Today** with no Due. Then change nothing.

On the Tasks page, the tab **Today**, the view **What's due today?** (**Hoy**, **¿Qué hay para hoy?**): filter → **Edit advanced filter** → put the two conditions it has in one group, and add a second group beside it, joined with **Or**: **Status is To review**.

**An agent that writes views** reads the filter just before, and sends it back whole with the Or added: a filter it sends replaces the one there. The same in A4.

**You changed that filter yourself:** keep yours, and add only the Or with Status is To review. **You deleted the view:** skip this step, and the agent tells you that a task to review shows only in the views of every open task.

No other view of this page changes. [views-guide.md](../views-guide.md) §2 lists where a task in To review shows and where it doesn't.

**Undo:** take the Or and its condition out.

**Back to 0.25.0:** stays: a filter on To review shows nothing while no task has it.

**Read back** (agent where it reads views; otherwise you): Today shows the rows A1 counted. Set one task of yours to To review: it is in Today, and in none of the other tabs. Set it back.

### A4 · The view Open of your area and project pages (by hand, or an agent that can write views)

**Already done?** On a page made from each template, a task in To review shows in the tab **Tasks**, view **Open**. Then change nothing there.

The tab **Tasks** of an area and a project page has the views Open, Waiting On and Done (**Tareas**: **Abiertas**, En espera, Completadas; a copy of the published template may call the first one **Open Tasks**, **Tareas abiertas**). Open names To Do and Doing, so a finished task would be in none of the three. Add **To review** (**Por revisar**) to its Status condition, which then reads **Status is To Do, Doing or To review**:

1. **The two templates first,** so that every new page has it: **Areas** → the arrow beside **New** → **•••** beside the default template → **Edit** → the tab **Tasks** → **Open** → filter → **Status** → tick **To review**. The same in **Projects**.
2. **Then the pages you have,** which a template doesn't change: the same tick on each area and project you still use. An agent that can write views does them all with your yes. By hand, start with the ones with work in them. A page left as it is loses nothing: its task to review still shows in Today.
3. **You changed that filter yourself:** keep the rest of it, and add only To review. A page with no such view is skipped, and named.

**Undo:** untick To review in the same places; the record keeps the list of pages changed.

**Back to 0.25.0:** stays: as A3.

**Read back** (agent where it reads views; otherwise you): Open shows the rows A1 counted, on the two templates and on each page changed. The pages not changed are named.

### A5 · Folders you connected (agent; with a brain)

Only after A2 to A4. **Already done?** No connected folder's `status_map` has `review` on Doing. Then change nothing.

1. Each folder of `_workflows/` in the brain is a workflow (`wf-…`). For each connected or paused one whose `status_map.review` is the same option as its `in_progress`, on the default Tasks database, read it just before the write (`brain workflow show <wf>`), and send its whole `status_map`, each value as read, with `review` as To review: `brain workflow set <wf> --rev <its rev> --input -` ([spec/connected-workflows.md](../../spec/connected-workflows.md) §12).
2. An item in review now has its task moved from Doing to To review at the next catch-up or session there. A map whose `review` you chose yourself, on another option, stays.

**Undo:** the same, reading the map again first, with `review` on the option it had.

**Back to 0.25.0:** undone, before the tasks of A2 move: 0.25.0 would set To review on a task of a connected folder.

**Read back:** each workflow named shows `review` on To review, and the rest of its map as it was.

## Part B · The fields

### B1 · Agent becomes Who does it, and Brain becomes AI (you, then the agent)

**First the agent reads** every property of Tasks: its id, name, type and options. The state it finds decides, whatever ran before. In Spanish, read Agente for Agent, Quién la hace for Who does it, Cerebro for Brain and IA for AI; a name counts in either language.

| Tasks has | Then |
|---|---|
| **Who does it**, a select with AI and no Brain; no Agent | **Already done?** Yes: only 5 |
| **Agent**, a select with Brain and no AI; no Who does it | 2 to 5 |
| **Agent**, a select with AI and no Brain; no Who does it (it stopped halfway) | 3 to 5 |
| **Who does it**, a select with Brain and no AI; no Agent (you renamed the field first) | 2 on that field, 3 with the description alone, then 4 and 5 |
| **Neither,** and no select of another name with Brain or AI | 1, then 5 |
| **Neither,** but a select of another name with Brain or AI (with a brain, the field `notion.tasks.properties.agent` names) | Change nothing: it is that field under a name of yours, and it works. Say so |
| **Anything else:** both fields, both options in one field, or a field of either name that is another type or a select with neither option | Change nothing, report what is there and ask. It may be yours |

**No write of this step sends a type or options to a field that exists:** Notion would replace what the field holds, and an option left out is deleted with its tasks' values.

1. **Add it.** [Migration 0034](0034-documents-origin-session-and-tasks-for-the-brain.md)'s part B wasn't run. The agent reads the properties again just before the write, and goes back to the table if a field of either name is there now. Then it adds the field with its new names, in one write: a select **Who does it** with the option **AI**, purple, and the description of 3. The template and the tab are 0034's B2 and B3, with the new names.
2. **The option first, by you** (Notion's API can't rename an option): open **Tasks** → **•••** → **Edit properties** → **Agent** → **Brain** → type **AI** → Enter. In Spanish: **Agente** → **Cerebro** → **IA**. **Never add a second option** and never delete Brain: the tasks keep their value only when it is renamed. Then tell the agent.
3. **The field, by the agent:** it reads that the option has the id it had and the name AI, and only then renames the property by its id, sending its name and description and nothing else:
   ```json
   { "Agent": { "name": "Who does it",
                "description": "Owner: you. AI means a task for your AI: the next session in the brain lists it and does it with you. The brain sets it only on a task it makes for itself after your yes." } }
   ```
   In Spanish the name is `Quién la hace` and the description `Dueño: tú. IA marca una tarea para tu IA: la próxima sesión en el cerebro la muestra en su lista y la hace contigo. El cerebro lo pone solo en una tarea que crea para sí mismo después de tu sí.`
4. **The view and the template that use it** follow by id: the tab **For the brain** (**For AI** once D2 has run) and the template **For the brain** (its name stays). A view can keep an option's old name in its filter: 28 of 111 did on 2026-12-27. So the agent, or you, looks at the tab: its filter reads **Who does it is AI**, and it shows the rows A1 counted. It reads Brain, or it is empty: set the filter's value to AI again.
5. **With a brain,** the mapping: `brain config set notion.tasks.properties.agent '"Who does it"'` (`'"Quién la hace"'` in Spanish).

**You don't want the new names:** leave them. Say so, and the agent skips this step; tasks for the brain go on working with Agent and Brain. Don't stop between 2 and 5: the brain picks the option by the field's name.

**Undo:** the agent reads the properties again, renames the property back to Agent by its id (its name alone, and only while no other field is named Agent) and sets the mapping back; you rename the option back to Brain. A field that 1 added is removed instead, and only while no task has a value in it: otherwise the agent names those tasks and asks. Going back to a version of the brain before 0.26.0 needs this undo first: it writes Brain, which Notion would add as a second option.

**Back to 0.25.0:** undone, by its table's names read backwards: you rename the option AI to Brain, the agent renames the field to Agent and sets the mapping back. **A field that 1 added is renamed too, never removed.** 0.25.0 writes Brain, and would add it as a second option otherwise. A tab's filter that still reads AI is set to Brain.

**Read back:** Who does it has the id Agent had, with the option AI, whose id is the one Brain had, no option Brain, and every other option it had; the count of tasks per option is A1's.

### B2 · Tasks · Process (agent)

1. **Already done?** Tasks has **Process** (**Proceso**), a relation to Skills. Then add nothing. **A property of either name that is anything else** (another type, or a relation to another database) is yours: change nothing, report it and ask.
2. **No Skills database, or the connection can't see it** (it is on System, outside Brain Data): skip this step and say which. Nothing waits for it.
3. **Missing:** read the properties again just before the write, and start at 1 if one of either name is there now. Then add it with a data source update on Tasks, sending only the new property, one-way, so Skills gets none:
   ```json
   { "Process": { "relation": { "data_source_id": "<Skills' data source>", "type": "single_property", "single_property": {} },
                  "description": "Owner: you. The page of Skills that says how this kind of task is done. Empty is fine." } }
   ```
   In Spanish: `Proceso`, `Dueño: tú. La página de Skills que dice cómo se hace este tipo de tarea. Puede quedar vacío.`

**Undo:** the agent removes Process from Tasks, only where this step added it. While a task has one, it names those tasks and asks first.

**Back to 0.25.0:** stays: 0.25.0 neither reads nor writes Process, and its values stay with the tasks.

**Read back:** Process is a relation to Skills, empty on every task, and Skills has no new property.

### B3 · Inbox · Date (agent)

1. **Already done?** The Inbox has **Date** (**Fecha**), a date. Then add nothing. **A property of either name of another type,** or yours for something else: change nothing, report it and ask.
2. **Missing:** read the properties again just before the write, and start at 1 if one of either name is there now. Then add it with a data source update on the Inbox, sending only the new property:
   ```json
   { "Date": { "date": {}, "description": "Owner: you. The day this is from, when it isn't the day it came in. The brain fills it on a row it creates, and never changes it after. Empty is fine." } }
   ```
   In Spanish: `Fecha`, `Dueño: tú. El día de esto, cuando no es el día en que llegó. El cerebro lo pone en una fila que crea, y después no lo cambia. Puede quedar vacío.`

**Undo:** the agent removes Date from the Inbox, only where this step added it. While a row has one, it names how many and asks first.

**Back to 0.25.0:** stays: 0.25.0 neither reads nor writes Date, and its values stay with the rows.

**Read back:** Date is a date with its description, empty on every row.

## Part C · A few fields first

### C1 · The layout of each database (by hand, or an agent that can write layouts)

One layout per database, and it holds for every page of it, old and new. **Already done?** A page of that database shows the fields of its row below, then a closed group **More**. Then go to the next.

For each database: open any page of it → **•••** → **Customize layout**. Then:
1. Keep the title, **Alert** and the buttons in the heading, where they are. Unpin every other field.
2. In the first group, put the fields of the second column, in that order.
3. Put every other field in a second group named **More** (**Más**), and set it closed.
4. For a field of the third column: its **•••** → **Hide when empty**.
5. A field or a group you added yourself: leave it where it is, or put it where you like. **Delete nothing.** Then **Apply to all pages**.

An agent that writes layouts reads the layout first and sends back every group, field and setting it holds, moved and none left out.

| Database · in Spanish | Shown first, below the title | Hidden when empty |
|---|---|---|
| Domains · Dominios | Summary, Areas | |
| Areas · Áreas | Domain, At a glance, Summary | |
| Projects · Proyectos | Status, Area, Dates, Priority, Summary, Key Facts | Goal, Client, People |
| Goals · Objetivos | Why, Status, Deadline, Progress | |
| Key Results · Resultados clave | Goal, Current, Target, Due, Progress | |
| Tasks · Tareas | Status, Due, Countdown, Project, Who does it | People |
| People · Personas | Role, Org, Projects, Lifecycle | |
| Orgs · Organizaciones | Relationship, People, Projects | |
| Documents · Documentos | Summary, Project, Lifecycle, Favorite | |
| Inbox · Bandeja de entrada | Date, Brain Status, Kind, Project, Summary | |
| Meetings · Reuniones | Date, Brain Status, Project, Attendees | |

[properties.md](../generated/properties.md) lists each field, and [the manifest](../manifest.json) its Spanish name. With the Domains module off, leave Domain in More. Skip a database of a module you left off, and your own tasks database. The order inside More is [views-guide.md](../views-guide.md) §9's, and matters little. Factories, Spaces and Skills keep their layouts.

**Undo:** **Customize layout** again: open the group More, or move a field out of it. No value changes either way.

**Back to 0.25.0:** stays: 0.25.0 reads the fields wherever the page shows them.

**Read back** (you): open one page of each: the fields of its row, then More, closed; opening it shows every other field.

## Part D · Seven pages, 17 tabs

Tasks, Projects, Meetings, Plan and Knowledge keep their pages and get fewer tabs; Skills and Guide are new pages; Sort leaves the menu (decision [0193](../../decisions/0193-a-shorter-notion-and-a-place-for-everything.md) §2). **No status, option or field changes in this part, and no row does:** only where you look at them.

| Page · in Spanish | Tabs, in this order | In Spanish | What becomes of the others |
|---|---|---|---|
| Tasks · Tareas | Today, Next, Waiting, For AI, Done | Hoy, Próximas, En espera, Para la IA, Completadas | Upcoming is renamed Next (Próximas stays) and takes in No date (Sin fecha) and Someday (Algún día). Waiting On is renamed Waiting; For the brain (Para el cerebro), For AI |
| Projects · Proyectos | Active, Deadlines, Done | Activos, Fechas límite, Completados | By area (Por área) is on each area's page; Gone quiet (Sin movimiento) is in the weekly review |
| Meetings · Reuniones | Calendar, To check, Done | Calendario, Por revisar, Completadas | Review is renamed To check (Por revisar stays) and takes in Ready (Listo). Ingested (Procesadas) is renamed Done. Upcoming (Próximas) is in Calendar |
| Plan · Plan | Areas, Goals | Áreas, Objetivos | Key results (Resultados clave) and Projects by goal (Proyectos por objetivo; **By goal** in a copy of the published template) are on each goal's page |
| Knowledge · Conocimiento | Documents, People, Organisations, Came in | Documentos, Personas, Organizaciones, Recibido | Orgs is renamed Organisations (Organizaciones stays); Came in is new |
| Skills · Skills | none | none | new: a page that shows the Skills database |
| Guide · Guía | none | none | new: links to First things first, Brain Data and Archive |

A tab of a module you left off isn't there: skip it. A tab you renamed is found by the views in it.

**The rule of every step: the new place first, then the old one goes.** A view that moves is made in its new tab, looked at, and only then does its old tab go. A run that stops halfway leaves a view in two places, never in none. A leaving tab or view is deleted only when all four hold: D1's list named it and you said yes to that list; it holds nothing of yours; the view that replaces it shows the rows D1 counted; and what is deleted is a linked view, never a database.

**Who does it.** By hand, in Notion, or an agent whose connection can write views and read the page's text back. Such an agent makes a view on the page, then moves its tag into the tab by rewriting the page's text, with every other tag it had ([menu.md](../../brain/brain-notion-change/references/menu.md), "Build the menu box on a page", moves one the same way). It never confirms a call that Notion answers with "would delete … child page(s), database(s)": it stops, reads the page again and gives you the step by hand. Moving a view into a tab this way hasn't been tried yet.

### D1 · What is there, and one yes (agent; reads only)

1. For each of the pages Tasks, Projects, Meetings, Plan, Knowledge, Sort and Archive, and for the menu, read and keep in this step's record: the tabs in their order; each view with its name, database, layout, filter, sort, group and shown fields; the rows it shows (as A1 counts them); and, in the menu, each row's Section, Order and Hidden, or the links in their order. Keep the page's text too: it is what an undo goes back to.
2. **What is yours.** Run `brain notion check` on that snapshot with `--remove` for each tab that leaves: `tasks_space.no_date`, `tasks_space.someday`, `projects_space.by_area`, `projects_space.gone_quiet`, `meetings_space.upcoming`, `meetings_space.ready`, `plan_space.key_results`, `plan_space.projects_by_goal`. A view it lists is yours, **except** one that the published template names in its own way: No date · **All**, Someday · **Backlog**, By area · **All**, Gone quiet · **Needs attention**, Upcoming · **Coming up**, Ready · **Waiting catch-up**, Key results · **List**, By goal · **All** (Todas, Para más adelante, Todos, Requieren atención, Próximas, Por procesar, Lista, Todos). Without a brain, compare by hand with the table above and [views-guide.md](../views-guide.md).
3. **A change you made to a view of ours** (another filter, sort, grouping, name or field shown) goes with the view to its new place. In a tab that leaves with no new place, name the change: it is yours to keep or let go.
4. Show one list and ask once: the tabs renamed, the views that move, the tabs that go, the two new pages, and what leaves the menu. Below it, what is yours and stays. **A tab that leaves but holds something of yours stays, whole, until you say otherwise;** so does a tab you say you want to keep.

**You say no:** nothing of part D is done, and your pages work as they do now. You may also say yes to some pages only.

**Undo:** nothing to undo.

**Back to 0.25.0:** stays: it wrote nothing.

**Read back:** the list, and what you answered.

### D2 · Tasks (by hand, or an agent that can write views)

**Already done?** The tabs are Today, Next, Waiting, For AI, Done, and Next shows the rows of What's coming up?, What has no date? and What could I do someday?. Then change nothing. Some of it done: go on with what isn't.

1. Rename the tab **Upcoming** to **Next**. In Spanish its name stays, **Próximas**.
2. In **Next**, below the view it has, add two linked views of **Tasks**, each with the settings D1 read, so your changes included: **What has no date?** (¿Qué no tiene fecha?), then **What could I do someday?** (¿Qué podría hacer algún día?). One linked view with the three as its own view tabs is as good.
3. Look: the two show the rows the old tabs show. Then delete the tabs **No date** and **Someday**, by D1's list.
4. Rename **Waiting On** to **Waiting** (**En espera** stays), and **For the brain** to **For AI** (**Para la IA**); its view, to **What have I given my AI?** (¿Qué le encargué a mi IA?) if it still has our name.
5. Put the tabs in order: Today, Next, Waiting, For AI, Done. A tab of yours keeps its place among them. The Tasks template For the brain keeps its name.

**Undo:** from D1's record: name the tabs as they were, and make No date and Someday again with their settings; or, in Notion, **•••** → **Version history** of the page.

**Back to 0.25.0:** stays: every task is in a tab, and 0.25.0's syncs read no tab. Its `brain notion check` lists the old tabs as missing, which changes nothing. You want the old tabs: undo it as above.

**Read back** (agent where it reads views; otherwise you): the five tabs in order; each view shows the rows D1 counted; a task with no date and one set to Someday are in Next.

### D3 · Meetings (by hand, or an agent that can write views)

**Already done?** The tabs are Calendar, To check, Done, and To check shows the meetings set to Ready too. Then change nothing.

1. Rename the tab **Review** to **To check** (**Por revisar** stays).
2. In it, below the view it has, add a linked view of **Meetings** with the settings of the tab **Ready**'s, named **What's waiting for the catch-up?** (¿Qué entra en el próximo Ponte al día?).
3. Look: it shows the rows the tab Ready shows. Then delete the tab **Ready**, by D1's list.
4. Look at **Calendar**: each meeting of the tab **Upcoming** is on its day there. A calendar you filtered may leave some out: then Upcoming stays, and the agent names them. Otherwise delete **Upcoming**.
5. Rename **Ingested** to **Done** (**Completadas**).

**Undo:** as D2's.

**Back to 0.25.0:** stays: as D2.

**Read back** (agent where it reads views; otherwise you): the three tabs in order; a meeting set to Ready is in To check, and one of next week in Calendar.

### D4 · Projects and Plan (by hand, or an agent that can write views)

**Already done?** Projects has Active, Deadlines, Done, and Plan has Areas, Goals. Then change nothing.

1. **Projects.** Look: **Active** shows every project that **By area** and **Gone quiet** show, those with no area too. A filter of yours may leave some out: name them, and those tabs stay. Otherwise delete the two tabs.
2. **Plan.** Open one goal: its page lists its key results and its projects. It doesn't (you changed the Goals template or that page): **Key results** and **Projects by goal** stay, and the agent says so. A key result with no goal, which only the tab shows, is named: give it a goal first, or keep the tab. Otherwise delete the two tabs. The projects with no goal are in Projects · Active.
3. Put **Areas** first, then **Goals**. "Which areas have no domain?" stays in Areas.

**Undo:** as D2's.

**Back to 0.25.0:** stays: as D2.

**Read back** (agent where it reads views; otherwise you): the tabs in order; every project and key result that D1 counted is in Active, or on its goal's page.

### D5 · Knowledge (by hand, or an agent that can write views)

**Already done?** Its last tab of ours is **Came in** (**Recibido**), with what the brain took in. Then change nothing.

1. Rename the tab **Orgs** to **Organisations** (**Organizaciones** stays). The database keeps its name.
2. Add a tab **Came in** (**Recibido**), last, with a linked view of **Inbox**, a list named **What came in?** (¿Qué ha llegado?): Brain Status is Done; sort Created, newest first; show Name, Kind, Project (in Spanish: Estado del cerebro es Completado; Fecha de creación; Nombre, Tipo, Proyecto).

Home keeps its own tab Came in: this migration changes nothing there.

**Undo:** name the tab Orgs again, and delete the tab Came in, only where this step added it and it holds nothing of yours.

**Back to 0.25.0:** stays: as D2.

**Read back** (agent where it reads views; otherwise you): Came in shows the Inbox rows the brain finished, newest first.

### D6 · The pages Skills and Guide (agent; or by hand)

**Already done?** The menu, or the top page, has a page **Skills** with a view of the Skills database, and a page **Guide** (**Guía**) with the three links. Then change nothing. **A page of yours has one of these names:** it stays as it is; the agent asks what name ours takes.

1. **Where:** a row of **Spaces** (**Espacios**), Section Brain (Cerebro), made as menu.md's "Add a Space" says; D8 gives the Order. With no such database, a page under the top page, right after Knowledge.
2. **Skills:** one linked view of the database **Skills**, a table named **Which skills do I have?** (¿Qué skills tengo?), sorted by Name, showing Name. The database itself is not moved: it stays outside Brain Data. No Skills database in your space: skip this page and say so.
3. **Guide:** three lines, each starting with a link to a page you have; leave out one you don't:
   ```text
   First things first: the setup checklist.
   Brain Data: every database.
   Archive: what is finished.
   ```
   In Spanish, with your pages' names:
   ```text
   Primeros pasos: la lista para dejarlo todo listo.
   Datos del cerebro: todas las bases de datos.
   Archivo: lo que está terminado.
   ```
   Part G adds the rest of its text, above these lines.
4. Each page starts its left column with the **Home** button and the menu box, like the others. The button is by hand (menu.md, "By hand only").

**Undo:** the agent moves to the trash the two pages this step made, by the ids in its record, and only while you added nothing to them: otherwise it asks. The Skills database and the linked pages stay.

**Back to 0.25.0:** stays: the pages Skills and Guide only show what is there.

**Read back** (agent): Skills shows a row per skill, and the Skills database has the parent it had; Guide's links open the pages named.

### D7 · What the page Sort says now (agent; or by hand)

**Skip it** when your space has no page **Sort** (**Por organizar**). **Already done?** It starts with the text below. Then change nothing.

Write at its top, above its tabs, as plain text, and change nothing else on it:

```text
This page left the menu, and nothing on it was deleted: its lists are below, as they were.
To give a place to what has none, ask your agent: "what has no place?".
Tasks with no date are in Tasks, in the tab Next. What came in is in Knowledge, in the tab Came in. Meetings to check are in Meetings, in the tab To check.
```

In Spanish:

```text
Esta página salió del menú y no se borró nada de ella: sus listas siguen abajo, como estaban.
Para dar un lugar a lo que no lo tiene, pregúntale a tu agente: «¿qué no tiene lugar?».
Las tareas sin fecha están en Tareas, en la pestaña Próximas. Lo que ha llegado está en Conocimiento, en la pestaña Recibido. Las reuniones por revisar están en Reuniones, en la pestaña Por revisar.
```

**Never delete the page:** a link to it, in a page of yours, still opens it, and says where things went.

**Undo:** the agent takes out those lines, where they still read as it wrote them.

**Back to 0.25.0:** undone.

**Read back** (agent): the page's text starts with them, and every tab and view it had is there.

### D8 · The menu (agent; or by hand)

Only after D6 and D7. Your menu has one of two forms.

**With the database Spaces** (**Espacios**), by menu.md. **Already done?** Skills and Guide are in the menu, and Sort and Archive aren't. Then change nothing.

| Page | Section | Order, until now | Order | Hidden |
|---|---|---|---|---|
| Tasks | Work | 10 | 10 | |
| Projects | Work | 30 | 20 | |
| Meetings | Work | 20 | 30 | |
| Plan | Work | 40 | 40 | |
| Knowledge | Brain | 10 | 10 | |
| Skills | Brain | new | 20 | |
| Guide | Brain | new | 30 | |
| Archive | Brain | 30 | 40 | ticked: Guide links it |
| Sort | Brain | 20 | 50 | ticked |

1. **You changed the order or the sections yourself** (a page of ours has another Section or Order than "until now"): write no Order on a page that exists. Skills and Guide go at the end of the section Brain is now.
2. Otherwise write each Order of the table. **A page you added keeps its Section and Order.** One whose number is now also a page of ours is named, and you say which goes first.
3. Tick **Hidden** on Sort, and on Archive only when Guide is there and links it. **Never delete a row:** the row is the page. A page you had hidden stays hidden.

**You take the menu of 0035's part C later:** give the pages the Orders of this table, not that part's.

**With a menu of links** (from before 0.25.0): in the box, add links to **Skills** and **Guide** after **Knowledge**, and take out the lines **Sort** and **Archive**, the second only when Guide links it. The box is one synced block, so once is enough; look at two pages. The lines that link a page's tabs, where your menu has them: name Next, Waiting, For AI, To check, Done and Came in there, and take out the tabs that left. Links you added stay, where they are.

**Undo:** the numbers and ticks D1 kept, or the lines it kept, are written back.

**Back to 0.25.0:** undone, so Sort and Archive show in the menu again and each page has the number it had. Skills and Guide stay in it.

**Read back** (agent): the menu shows, in this order, Tasks, Projects, Meetings, Plan, Knowledge, Skills, Guide, and your own pages where they were; Sort and Archive still open by their links.

## Part E · Notion AI leaves

Three phrases stay, and work in any AI you already use: "Today", "prep my meeting" and "write the minutes". In Claude Code or Codex you need nothing for them. A Claude or ChatGPT app connected to your Notion follows their pages in **Skills**. The text you may have pasted in that app before 0.26.0 lets it follow no page: after part G, say "give me the text for ChatGPT" and paste the new one in its place. Notion Brain Assistant, its three buttons and Accept leave (decision [0194](../../decisions/0194-what-leaves-in-0-26-0.md) §1). **F1 is settled before this part starts;** if a session ended in between, the agent runs F1's check again first.

### E1 · The pages of Skills (agent; or by hand)

**A page is changed only when it is the product's own text, whole.** One changed word, an image or a line of yours makes the page yours, and nothing writes on it.

1. **No Skills database, or the connection can't see it:** skip this step and say which.
2. Read **every** page of Skills under your top page, its Description and its whole body, and write them outside your brain folder in the form that `scripts/skills-pages-check.mjs` says in its usage. A block that isn't text goes in as `[<its type>]`, never left out. Then run the installed copy, `<product.path>` being the one of `brain status --json`:
   ```sh
   node "<product.path>/scripts/skills-pages-check.mjs" <pages.json>
   ```
   It knows every text any version shipped, in English and in Spanish, and says one word for each page:

| It says | The page | Then |
|---|---|---|
| `same` | Today, Prep or Write minutes, with today's text | **Already done?** Yes |
| `earlier` | one of the three, with the whole text of an earlier version | With your yes, today's text goes where that page keeps it: Description, or the body. **A page with its text in the body gets today's Description line too,** Write minutes always: there the line may be all that changed. Its title stays, and each page it mentions stays a mention |
| `retired` | a skill with no page any more (Check minutes, Weekly review, Plan check, Tidy capture, Voice summary, Clean email, Write up, Refresh report), with the product's whole text | Nothing on it changes. It is left out of the list: 4 |
| `yours` | a page you changed, or made | **Nothing. It is named to you, and stays** |
| `missing` | one of the three isn't there | The agent offers to make it, from [brain-assistant.md](../brain-assistant.md) (or [es/brain-assistant.md](../es/brain-assistant.md)) |

3. **Before each write** the agent keeps the page's whole earlier text in this step's record, reads the page again, and runs the check on it again. It says anything but `earlier` now: write nothing, and name it.
4. **The retired ones** leave the view **Which skills do I have?** (¿Qué skills tengo?) of the page Skills: its filter gains **Name is not <that name>**, for each page the check called `retired` and no other. A page you changed is never filtered out. The pages stay in the database, and a later release offers to delete them. "Tidy that capture" and the others still work in Claude Code and Codex. You make a skill of your own with one of those names later: take its line out of the filter.
5. **Say what stays yours,** by name: "I left these as they are, since you changed them: …". A Today, Prep or Write minutes of yours goes on working in your words. To take the product's text, say so for that page.

**Undo:** the agent puts back each earlier text from the record, where the page still holds the one it wrote, and takes the lines out of the filter.

**Back to 0.25.0:** undone, so the three pages have the text they had and every page of Skills shows in the view again. One you changed since stays yours. With no earlier text in a record, the pages stay as they are.

**Read back** (agent): the check again. The three say `same`, or are named as yours, and every page it called `yours` or `retired` has the text it had.

### E2 · The buttons and Accept leave your pages (by hand, or an agent that can write layouts)

**Already done?** A capture shows no **Tidy**, and a Document no **Write**, **Update** or **Accept**. Then change nothing.

1. Open any page of **Documents** → **•••** → **Customize layout**: hide **Write**, **Update** and **Accept** (**Redactar**, **Actualizar**, **Aceptar**), and the fields **Accepted** and **Accepted at** (**Aceptado**, **Aceptado el**). **Apply to all pages.**
2. The same on a page of the **Inbox**: hide **Tidy** (**Refinar**).
3. **Keep stays,** and so does every button you made. A button of these four that you changed to do something else is yours: leave it.

**Hide, never delete.** The brain still reads Accepted, so a click on a page nobody looked at isn't lost. A later release offers to delete them.

**Undo:** **Customize layout** again: show them.

**Back to 0.25.0:** undone, before anything is typed on a Document: 0.25.0 takes your text in only by Accept.

**Read back** (agent where it reads layouts; otherwise you): the four buttons are on no page, and Documents still has Accepted, with no page ticked that F1 didn't name.

### E3 · The texts that spoke of it (agent; or by hand)

Each only where the page still says the text under **Before**, word for word. **Already done?** It says the one under **After**, or the text isn't there. A sentence you changed stays, and is named.

| Where | Before | After |
|---|---|---|
| Start here, the callout | Then open First things first: create your own Notion Brain Assistant and select it in its buttons. | Then open First things first: it says what to do next. |
| Empieza aquí | Después abre Primeros pasos: crea tu propio Notion Brain Assistant y elígelo en sus botones. | Después abre Primeros pasos: dice qué hacer a continuación. |
| Start here, its last sentence | the one that starts "Notion Brain Assistant and its buttons need Notion's Business or Enterprise plan" and speaks only of credits | nothing: the sentence goes |
| Empieza aquí | la que empieza «Notion Brain Assistant y sus botones necesitan el plan Business o Enterprise de Notion» y solo habla de créditos | nothing |
| System, the callout | Everyday guide · Daily actions, buttons and Notion AI prompts. | Everyday guide · Daily actions and what to say to your agent. |
| Sistema | Guía diaria · Acciones del día, botones y prompts de Notion AI. | Guía diaria · Acciones del día y qué decirle a tu agente. |
| The Inbox template Voice note | then ask Notion Brain Assistant: Voice summary. | then ask your agent: Voice summary. |
| Nota de voz | pídele a Notion Brain Assistant: Resumen de voz. | pídele a tu agente: Resumen de voz. |

**First things first** (**Primeros pasos**). Its opening lines and eight items become the three of [notion-space-design.md](../../docs/notion-space-design.md) §10.1, or of [es/template.md](../es/template.md) A12 in Spanish:
1. The agent shows you the whole page as it is, beside the new text, and asks once. It can't know which words are yours, so you say which items stay.
2. With your yes, it writes the new opening, keeps **Set up your brain** where it is with its tick, adds the two new items after it, and takes out the items on Notion Brain Assistant (**Check your plan**, **Create your own Notion Brain Assistant**, **Give it access**, **Paste its Instructions and replace the mentions**, **Check the mentions in its skills**, **Select your agent in the three buttons**, **Run Today and check the buttons**) but the ones you kept. The record keeps each one's text and tick.
3. **An item you wrote stays,** always.

**The guides, How it works and Everyday guide** (**Cómo funciona**, **Guía diaria**): as step D5 of [migration 0035](0035-what-your-brain-knows-and-the-plan-sentences.md) says, with the installed guides of 0.26.0. What each page takes is in [guide-pages.md](../guide-pages.md#the-two-long-guides), the one place that says it. A page with anything of yours stays whole.

**Undo:** the agent puts each text back from the record. The guides: you, on the page, **•••** → **Version history**.

**Back to 0.25.0:** undone, since the guides would describe 0.26.0. In First things first, each item you wrote and each tick made since stays.

**Read back** (agent): each place says its After once, its other text and links are the ones it had, and First things first has your items and ticks.

### E4 · Your own Notion Brain Assistant (you)

**You never made one?** Skip this step. **It is yours: nothing deletes it for you,** and no connected AI can see it. You may also keep it: it goes on with the text you gave it, which Sentina PCS no longer updates.

1. **Before you delete it,** open **Agents** → **Notion Brain Assistant** and look at its Instructions. Copy out anything you wrote there that you want to keep. Look at its triggers too: a job you gave it stops with it.
2. **To delete it:** in **Agents**, open the **•••** menu beside its name, or inside its settings, and choose the option that deletes it. Notion's help page on agents gave no steps for this when it was read on 2026-12-31, so the menu may differ in your Notion.
3. **Your text was in your personal Notion AI Instructions instead?** Take it out there.
4. **A Notion plan you pay only for this** isn't needed by Sentina PCS. Look at what else you use it for before you change it: a Free workspace has limits ([docs/setup.md](../../docs/setup.md#the-free-plans-limit)).

**Already done?** Agents shows no Notion Brain Assistant.

**Undo:** you make an agent again; there is no text of the product for it any more, so keep a copy of its Instructions if you may want it back.

**Back to 0.25.0:** stays: an assistant you deleted can't be brought back by the brain, and 0.25.0 works without one. You want it again: 0.25.0's `notion/brain-assistant.md` has its text.

**Read back** (you): Agents shows what you left there.

## Part G · A guide for any AI

The text of both pages is in [guide-pages.md](../guide-pages.md), and in Spanish in [es/guide-pages.md](../es/guide-pages.md) (decision [0196](../../decisions/0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md) §3). It holds only the product's words: nothing private, and nothing your brain knows. **G1 also stands alone:** the agent does it when you ask for the text for ChatGPT or Claude and have no guide yet.

### G1 · The page Guide for any AI (agent; or by hand)

1. **Look first.** Read the pages inside **Guide** (**Guía**) and under your top page, by their parents and never by a search alone. A page there is called **Guide for any AI** (**Guía para cualquier IA**), in either language:
   - **It has the product's text for your space, whole:** without the lines that guide-pages.md says to leave out for you, and each link opens this space's own page. **Already done?** Yes. Then change nothing.
   - **It is the product's text, but still has lines your space goes without** (on tasks, when Tasks is off or your tasks are in a database of your own; on Skills and minutes, with no Skills of this space): not done yet. Those lines are the product's, so nobody asks whether you wrote them. The agent shows them and, with your yes, takes out those and nothing else. A no: they stay, and you get no text for ChatGPT or Claude until they are out.
   - **It has only the text of "Back on 0.25.0"** in guide-pages.md: the way back left it there. With your yes, the agent writes the guide's text again in that same page, so its link stays, and you ask for the text for ChatGPT or Claude again.
   - **It has any other text:** it is yours. Name it, show the lines that differ, and leave it. Ask what name ours takes, or make none.
2. **With your yes, make the page** inside **Guide**, or under the top page when you have no Guide. Never on Brain Data. Its text is the block under "Guide for any AI", in your space's language, without the lines that guide-pages.md says to leave out for you.
3. **Each `[@…]` is a mention** of this space's own page or database, by the id the agent read: Brain Data and Inbox as your brain has them (without a brain, the ones under your top page), and Skills only where its parents lead to your top page.

**You say no:** nothing is made, and G2 leaves out its line on this page. "Give me the text for ChatGPT" offers it again.

**Undo:** the agent moves the page to the trash, by the id in its record, and only while it still has the text the agent wrote. Otherwise it asks. Lines it took out of a page that was there go back where they were.

**Back to 0.25.0:** instead: the page and its link stay, and its text becomes the one under "Back on 0.25.0" in guide-pages.md, in your space's language. The guide sends finished tasks to To review and reads Who does it, which 0.25.0 doesn't know, and an app you gave the text to would go on following it. So this comes before the tasks of A2 move. Record one new step: what changes is "Replace the guide's text", `before` is "the text of Guide for any AI in 0.26.0's guide-pages.md", and its undo writes it again. **A guide you changed, or you say no:** it stays as it is, and the agent names it and says that an app may still follow it. **In each app where you pasted the text:** take it out now. No program can. Once 0.25.0 is installed, "give me the text for ChatGPT" gives its own, which needs no guide. No guide there: nothing to do.

**Read back** (agent): the page's text is the block, with none of the lines your space goes without, its parent is Guide or the top page, and each mention has the id of this space's own page.

### G2 · What the page Guide says (agent; or by hand)

**No page Guide of ours** (you said no to D6): skip this step and say so. **Already done?** Its right column has the text under "Guide" in guide-pages.md, whole. Then change nothing.

1. **The right column has only D6's three lines, word for word,** with one or two missing if D6 left them out: with your yes, the agent writes the rest of the text above them, and the line on Guide for any AI just before them. The three lines stay as they are.
2. **It has anything else,** one changed word included: the page is yours. Name it and leave it, and show you the text, so that you add what you want by hand.
3. The Home button and the menu, in the left column, don't change.

**Undo:** the agent takes out the lines it added, where they still read as it wrote them.

**Back to 0.25.0:** undone, since the lines describe 0.26.0: the ones that read as in guide-pages.md go, with the link to Guide for any AI, and D6's three lines stay. A line you wrote or changed stays, and is named.

**Read back** (agent): the text is there once, its links open the pages named, and the left column is as it was.

## The last steps

### L1 · The same rows in every view (agent; reads only)

Count again what A1 and D1 counted. **Every view shows the rows it showed,** Today included and wherever part D put it. For a tab that went with no view in its place, each row it showed is in the view D3 or D4 names, or on its goal's page. And the tasks per Status and per Who does it are the same. A count that differs is named, with the tasks, before anything else is done: a task that changed meanwhile explains it, or the step that caused it is undone.

**Undo:** nothing to undo.

**Back to 0.25.0:** stays: it wrote nothing.

**Read back:** the two tables side by side, in one reply.

### L2 · Template version (by hand, or the agent)

**Already done?** The System callout on your top page reads `Template version: 0036`, or your space has no such line. Otherwise, once F1 is settled and after the parts above, if it reads a lower number, change it to `Template version: 0036`, as inline code or plain text. The agent may write it with your yes: it rewrites only that line's text, keeping its block. With a brain, the connect step records it (`notion.template_version`, spec/setup.md §9).

**Undo:** the agent, or you, sets the line back to the number it read before (the step's record keeps it).

**Back to 0.25.0:** undone, last of all: the line on the page, and `notion.template_version`, read what the record's `from` says, or `0035` when `from` is this migration or unknown.

**Read back** (agent): the top page's text holds the line `Template version: 0036` once.

## What this migration doesn't do

- **It doesn't delete your Notion Brain Assistant,** and changes no skill page of yours.
- **It changes no guide page of yours,** and it can't make an AI follow the guide.
- **It takes in no document without your yes,** and passes over none that waits.
- **It deletes no field, option, page or row.** Fields that are used less are folded, not removed; Sort and Archive are hidden from the menu, not removed. The tabs it takes away are D1's list, and only after your yes.
- **It touches no page, tab or view you added,** and no filter, sort or name of a view that you changed: the change goes with the view.
- **It changes nothing on Home,** whose new layout waits for the author (0193 §4).
- **It sets no task to To review, and gives none a Process or an AI.**
- **It touches no tasks database of your own.** `brain-connect-notion` offers each change there.

## Verify

Three kinds: *(API)* the agent reads it back; *(you)* only you can see it, and the agent never ticks it from what it read; *(with a brain)* it needs a connected brain.

First:
- [ ] *(with a brain)* Before anything else ran, `brain sync waiting` ended with 0. Each page it had named is taken in or was left by your answer, and its text in Notion is what it was.

Part A:
- [ ] *(API)* Tasks · Status holds To review in the same group as Doing, once.
- [ ] *(API)* Every option Status had before keeps its id, name, colour and group, one added by hand included; the default is To Do; no task lost its status.
- [ ] *(API)* On a Tasks table made from the published template, in English and in Spanish, the same two items hold, or the step by hand was needed: write down which, and the group's name as the database gives it.
- [ ] *(you)* A task set to To review, with no Due, shows in Today, and in no other tab of Tasks. Set it back.
- [ ] *(you)* The same task, placed in a project and its area, shows in the view Open of both pages, and so it does on a page made new from each template.
- [ ] *(with a brain)* Each connected folder on the default Tasks has `review` on To review.

Part B:
- [ ] *(API)* Tasks · Who does it is a select whose option AI has the id Brain had; there is no Agent and no option Brain; the tasks with AI are the ones that had Brain.
- [ ] *(API)* Tasks · Process is a one-way relation to Skills, and Inbox · Date is a date; both are empty.
- [ ] *(you)* The tab For the brain (For AI after part D) shows the tasks it showed.
- [ ] *(with a brain)* `brain config get notion.tasks.properties.agent` reads `"Who does it"`, or `"Quién la hace"`.

Part C:
- [ ] *(you)* One page of each database shows the fields of C1's table first, and More closed below them. A field you added is still there.

Part D:
- [ ] *(API)* Tasks, Projects, Meetings, Plan and Knowledge have the tabs of part D's table, in that order, and any tab of yours; in English and in Spanish.
- [ ] *(API)* A tab, a view with another filter, and a page in the menu that were added before the run are there after it, unchanged.
- [ ] *(you)* A task with no date and one set to Someday are in Next; a meeting set to Ready is in To check; a meeting of next week is in Calendar; a project with no area is in Active.
- [ ] *(API)* Skills shows a row per skill, and the Skills database has the parent it had. Guide's links open First things first, Brain Data and Archive.
- [ ] *(API)* Sort is hidden, or out of the box of links, and not in the trash; it starts with D7's text, with its tabs below. A link to it opens it.

Part E:
- [ ] *(API)* The skills check says `same` for the three pages, or names them as yours; each page it called `yours` or `retired` has the text it had, in English and in Spanish.
- [ ] *(you)* A capture and a Document show none of the four buttons, and Keep is there.
- [ ] *(API)* Start here, System and First things first name no Notion Brain Assistant, but in words you kept.
- [ ] *(you)* In your Claude or ChatGPT app: "Today: follow the page Today in Skills, in my Notion." It lists what is due and changes nothing.

Part G:
- [ ] *(API)* Guide for any AI has the product's text, in English and in Spanish, and each of its links opens this space's own page. One that was there with other words is unchanged, and was named.
- [ ] *(API)* Guide says what your AI does and won't do, with its links below. A Guide you had changed is unchanged, and was named.
- [ ] *(you)* In your Claude or ChatGPT app, with the new text pasted: "Save this for my brain: the hall has no power on Mondays." It shows you the row and waits for your yes.

The last steps:
- [ ] *(API)* The rows of each view, counted in A1 and in L1, are the same.
- [ ] *(API)* `brain notion check` on a fresh snapshot finds no difference that wasn't there before, in English and in Spanish ([spec/cli/notion-check.md](../../spec/cli/notion-check.md)).
- [ ] *(API)* The top page's text holds `Template version: 0036`, read through its callouts and columns.
- [ ] *(with a brain)* `brain config get notion.template_version` reads `"0036"`, and `brain upgrade` names no Notion migration.
