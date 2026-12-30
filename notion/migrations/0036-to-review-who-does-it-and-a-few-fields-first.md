# 0036 · 0.26.0: The status To review, who does a task, and a few fields first

**Design change:** decision [0193](../../decisions/0193-a-shorter-notion-and-a-place-for-everything.md) §3 and §5 and decision [0192](../../decisions/0192-one-way-to-do-a-task-processes-and-factories.md) §1, CC-773 (release 0.26.0; docs/notion-space-design.md §3.11, §3.12, §3.15). It is 0.26.0's one Notion migration: later tasks of the release add their parts to it, and each part stands alone. **Applies to:** every space built or migrated before 0.26.0, in English or Spanish. Needs migration 0034; without 0035's optional menu it works the same. A step already done changes nothing, so running this again is safe.

**What changes:**
- **Tasks gain the status To review:** the work is finished and waits for you to look at it. It shows in Today, and in the tab Open of its area and project, until you mark it Done.
- **Agent becomes Who does it, and its option Brain becomes AI.** They are renamed in place, so every task keeps its value.
- **Two new fields, empty:** Process on Tasks, and Date on the Inbox.
- **Each page shows a few fields first,** and folds the rest in a group you can open.

| Part | For | Skip it when |
|---|---|---|
| A · To review | every space with the Tasks module and the default Tasks database | Tasks is off, or you mapped your own tasks database: A1 says so |
| B · The fields | B1 and B2 as part A; B3 every space | each step says so |
| C · A few fields first | every space | the database isn't in your space |
| The last steps | every space | never: L1 counts the rows again |

**The names in your space.** Each step uses the English name; a space in Spanish has the other one:

| English | Spanish |
|---|---|
| Tasks · Status: To Do, Doing, To review, Waiting On, Someday, Done, Won't Do | Tareas · Estado: Por hacer, En curso, Por revisar, En espera, Algún día, Completado, Descartada |
| Tasks · Agent, Brain → Who does it, AI | Tareas · Agente, Cerebro → Quién la hace, IA |
| Tasks · Process | Tareas · Proceso |
| Inbox · Date | Bandeja de entrada · Fecha |
| More, the folded group | Más |

Run it after `brain upgrade` has put 0.26.0 in place, in an attended session (never from a schedule), in this order: A1 to A5, B1 to B3, part C, then the last steps. **The test space** (decision 0118 §4) gets it from the releasing agent, before the end-to-end run (docs/releasing.md).

**Why the status comes before the view here.** Decision 0193 §5 changes views before a status, so that no task drops out of sight. A Notion filter can't name an option that doesn't exist yet. So A2 adds To review with no task in it, A3 and A4 make Today and the tab Open of your area and project pages show it, and only then does A5 let anything set it. At no point is a task in a status that Today doesn't show.

Who does each step:
- **agent:** the `brain-notion-change` skill, through your Notion connection, with your yes. Notion's API can answer 200 and still ignore a write, so the agent reads every write back. Before it writes, it reads [the agent notes](README.md#notes-for-the-agent-every-migration) in the README, and records each step with its undo (`brain migration record`, [spec/cli/migration.md](../../spec/cli/migration.md)) before it writes.
- **by hand:** you, in Notion. An agent whose Notion connection can write views and layouts (Notion's hosted one) may do A3, A4 and part C instead, with your yes, and reads them back.

**Nothing of yours is deleted.** No row, field, option, view, page or text goes, and no value you set changes. Fields, options and views you added stay as they are.

## Part A · To review

### A1 · What every view shows today (agent; reads only)

1. **Tasks is off** (no `notion.tasks.database` in `brain.json`, or the Tasks module off): skip parts A and B1, B2 and say so.
2. **Your own tasks database is mapped** (0018: `notion.tasks.database` is not the Tasks database under Brain Data): skip them too and say so. Nothing in your database changes here. `brain-connect-notion` offers you each change once, one yes at a time (spec/setup.md §6.2.5), and everything works on a no.
3. **Otherwise,** count and keep in this step's record: the rows of Tasks per Status, the rows per Agent, and the rows each view of Tasks shows. Read the view where your connection reads views; where it doesn't, query Tasks with the filter the view has in [views-guide.md](../views-guide.md) (§1, §2, §7a and §9 to §9b) and name the views you changed yourself, which only you can count.
4. Keep Status as it is, whole: each option's id, name, colour and group, their order, and the default.

**Undo:** nothing to undo.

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

**Read back:** To review is in the same group as Doing; every option A1 kept is there with its id, name, colour and group; the default is To Do (the one A1 kept); and the count of tasks per Status is A1's, with none in To review.

### A3 · Today shows it (by hand, or an agent that can write views)

**Already done?** On the Tasks page, a task in To review shows in the tab **Today** with no Due. Then change nothing.

On the Tasks page, the tab **Today**, the view **What's due today?** (**Hoy**, **¿Qué hay para hoy?**): filter → **Edit advanced filter** → put the two conditions it has in one group, and add a second group beside it, joined with **Or**: **Status is To review**. Or with Notion AI, on the Tasks page:

```text
In the view "What's due today?" on this page, change only its filter. It has two conditions now: Status is To Do or Doing, and Due is on or before today. If it has any other, change nothing and tell me. Keep both together in one group, and add beside that group, joined with Or: Status is To review. Don't change the sort, the properties shown or any other view.
```

**An agent that writes views** reads the filter just before, and sends it back whole with the Or added: a filter it sends replaces the one there. The same in A4.

**You changed that filter yourself:** keep yours, and add only the Or with Status is To review. **You deleted the view:** skip this step, and the agent tells you that a task to review shows only in the views of every open task.

No other view of this page changes. [views-guide.md](../views-guide.md) §2 lists where a task in To review shows and where it doesn't.

**Undo:** take the Or and its condition out.

**Read back** (agent where it reads views; otherwise you): Today shows the rows A1 counted. Set one task of yours to To review: it is in Today, and in none of Upcoming, No date, Waiting On, Someday, Done and For the brain. Set it back.

### A4 · The view Open of your area and project pages (by hand, or an agent that can write views)

**Already done?** On a page made from each template, a task in To review shows in the tab **Tasks**, view **Open**. Then change nothing there.

The tab **Tasks** of an area and a project page has the views Open, Waiting On and Done (**Tareas**: **Abiertas**, En espera, Completadas; a copy of the published template may call the first one **Open Tasks**, **Tareas abiertas**). Open names To Do and Doing, so a finished task would be in none of the three. Add **To review** (**Por revisar**) to its Status condition, which then reads **Status is To Do, Doing or To review**:

1. **The two templates first,** so that every new page has it: **Areas** → the arrow beside **New** → **•••** beside the default template → **Edit** → the tab **Tasks** → **Open** → filter → **Status** → tick **To review**. The same in **Projects**.
2. **Then the pages you have,** which a template doesn't change: the same tick on each area and project you still use. An agent that can write views does them all with your yes. By hand, start with the ones with work in them. A page left as it is loses nothing: its task to review still shows in Today.
3. **You changed that filter yourself:** keep the rest of it, and add only To review. A page with no such view is skipped, and named.

**Undo:** untick To review in the same places; the record keeps the list of pages changed.

**Read back** (agent where it reads views; otherwise you): Open shows the rows A1 counted, on the two templates and on each page changed. The pages not changed are named.

### A5 · Folders you connected (agent; with a brain)

Only after A2 to A4. **Already done?** No connected folder's `status_map` has `review` on Doing. Then change nothing.

1. Each folder of `_workflows/` in the brain is a workflow (`wf-…`). For each connected or paused one whose `status_map.review` is the same option as its `in_progress`, on the default Tasks database, read it just before the write (`brain workflow show <wf>`), and send its whole `status_map`, each value as read, with `review` as To review: `brain workflow set <wf> --rev <its rev> --input -` ([spec/connected-workflows.md](../../spec/connected-workflows.md) §12).
2. An item in review now has its task moved from Doing to To review at the next catch-up or session there. A map whose `review` you chose yourself, on another option, stays.

**Undo:** the same, reading the map again first, with `review` on the option it had.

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
2. **The option first, by you** (Notion's API can't rename an option): open **Tasks** → **•••** → **Edit properties** → **Agent** → **Brain** → type **AI** → Enter. In Spanish: **Agente** → **Cerebro** → **IA**. **Never add a second option** and never delete Brain: the tasks keep their value only when it is renamed. Then tell the agent. Notion AI can do it too, on Brain Data:
   ```text
   In the database "Tasks" on this page, rename the option "Brain" of the select property "Agent" (or "Who does it", if I renamed it already) to "AI". If that property already has an option "AI", change nothing and tell me. Rename it in place, so that it keeps its id and its colour. Never delete an option and never create one. If you can't rename it in place, leave it as it is and tell me. Change nothing else: no property, view, filter, template or row.
   ```
3. **The field, by the agent:** it reads that the option has the id it had and the name AI, and only then renames the property by its id, sending its name and description and nothing else:
   ```json
   { "Agent": { "name": "Who does it",
                "description": "Owner: you. AI means a task for your AI: the next session in the brain lists it and does it with you. The brain sets it only on a task it makes for itself after your yes." } }
   ```
   In Spanish the name is `Quién la hace` and the description `Dueño: tú. IA marca una tarea para tu IA: la próxima sesión en el cerebro la muestra en su lista y la hace contigo. El cerebro lo pone solo en una tarea que crea para sí mismo después de tu sí.`
4. **The view and the template that use it** follow by id: the tab **For the brain** and the template **For the brain** (their names stay). A view can keep an option's old name in its filter: 28 of 111 did on 2026-12-27. So the agent, or you, looks at the tab: its filter reads **Who does it is AI**, and it shows the rows A1 counted. It reads Brain, or it is empty: set the filter's value to AI again.
5. **With a brain,** the mapping: `brain config set notion.tasks.properties.agent '"Who does it"'` (`'"Quién la hace"'` in Spanish).

**You don't want the new names:** leave them. Say so, and the agent skips this step; tasks for the brain go on working with Agent and Brain. Don't stop between 2 and 5: the brain picks the option by the field's name.

**Undo:** the agent reads the properties again, renames the property back to Agent by its id (its name alone, and only while no other field is named Agent) and sets the mapping back; you rename the option back to Brain. A field that 1 added is removed instead, and only while no task has a value in it: otherwise the agent names those tasks and asks. Going back to a version of the brain before 0.26.0 needs this undo first: it writes Brain, which Notion would add as a second option.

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

**Read back:** Process is a relation to Skills, empty on every task, and Skills has no new property.

### B3 · Inbox · Date (agent)

1. **Already done?** The Inbox has **Date** (**Fecha**), a date. Then add nothing. **A property of either name of another type,** or yours for something else: change nothing, report it and ask.
2. **Missing:** read the properties again just before the write, and start at 1 if one of either name is there now. Then add it with a data source update on the Inbox, sending only the new property:
   ```json
   { "Date": { "date": {}, "description": "Owner: you. The day this is from, when it isn't the day it came in. The brain fills it on a row it creates, and never changes it after. Empty is fine." } }
   ```
   In Spanish: `Fecha`, `Dueño: tú. El día de esto, cuando no es el día en que llegó. El cerebro lo pone en una fila que crea, y después no lo cambia. Puede quedar vacío.`

**Undo:** the agent removes Date from the Inbox, only where this step added it. While a row has one, it names how many and asks first.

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

**Read back** (you): open one page of each: the fields of its row, then More, closed; opening it shows every other field.

## The last steps

### L1 · The same rows in every view (agent; reads only)

Count again what A1 counted. **Every view shows the rows it showed,** Today included, and the tasks per Status and per Who does it are the same. A count that differs is named, with the tasks, before anything else is done: a task that changed meanwhile explains it, or the step that caused it is undone.

**Undo:** nothing to undo.

**Read back:** the two tables side by side, in one reply.

### L2 · Template version (by hand, or the agent)

**Already done?** The System callout on your top page reads `Template version: 0036`, or your space has no such line. Otherwise, after the parts above, if it reads a lower number, change it to `Template version: 0036`, as inline code or plain text. The agent may write it with your yes: it rewrites only that line's text, keeping its block. With a brain, the connect step records it (`notion.template_version`, spec/setup.md §9).

**Undo:** the agent, or you, sets the line back to the number it read before (the step's record keeps it).

**Read back** (agent): the top page's text holds the line `Template version: 0036` once.

## What this migration doesn't do

- **It deletes no field, option, view or row.** Fields that are used less are folded, not removed.
- **It changes nothing on Home,** whose new layout waits for the author (0193 §4).
- **It sets no task to To review, and gives none a Process or an AI.**
- **It touches no tasks database of your own.** `brain-connect-notion` offers each change there.

## Verify

Three kinds: *(API)* the agent reads it back; *(you)* only you can see it, and the agent never ticks it from what it read; *(with a brain)* it needs a connected brain.

Part A:
- [ ] *(API)* Tasks · Status holds To review in the same group as Doing, once.
- [ ] *(API)* Every option Status had before keeps its id, name, colour and group, one added by hand included; the default is To Do; no task lost its status.
- [ ] *(API)* On a Tasks table made from the published template, in English and in Spanish, the same two items hold, or the step by hand was needed: write down which, and the group's name as the database gives it.
- [ ] *(you)* A task set to To review, with no Due, shows in Today, and in none of Upcoming, No date, Waiting On, Someday, Done and For the brain. Set it back.
- [ ] *(you)* The same task, placed in a project and its area, shows in the view Open of both pages, and so it does on a page made new from each template.
- [ ] *(with a brain)* Each connected folder on the default Tasks has `review` on To review.

Part B:
- [ ] *(API)* Tasks · Who does it is a select whose option AI has the id Brain had; there is no Agent and no option Brain; the tasks with AI are the ones that had Brain.
- [ ] *(API)* Tasks · Process is a one-way relation to Skills, and Inbox · Date is a date; both are empty.
- [ ] *(you)* The tab For the brain shows the tasks it showed.
- [ ] *(with a brain)* `brain config get notion.tasks.properties.agent` reads `"Who does it"`, or `"Quién la hace"`.

Part C:
- [ ] *(you)* One page of each database shows the fields of C1's table first, and More closed below them. A field you added is still there.

The last steps:
- [ ] *(API)* The rows of each view, counted in A1 and in L1, are the same.
- [ ] *(API)* `brain notion check` on a fresh snapshot finds no difference that wasn't there before, in English and in Spanish ([spec/cli/notion-check.md](../../spec/cli/notion-check.md)).
- [ ] *(API)* The top page's text holds `Template version: 0036`, read through its callouts and columns.
- [ ] *(with a brain)* `brain config get notion.template_version` reads `"0036"`, and `brain upgrade` names no Notion migration.
