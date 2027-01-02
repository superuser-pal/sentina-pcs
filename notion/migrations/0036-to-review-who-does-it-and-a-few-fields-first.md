# 0036 · 0.26.0: The status To review, who does a task, a few fields first, seven pages, a new Home, and Notion AI leaves

**Design change:** decision [0193](../../decisions/0193-a-shorter-notion-and-a-place-for-everything.md) §2 to §5 decision [0192](../../decisions/0192-one-way-to-do-a-task-processes-and-factories.md) §1 and §3 decision [0194](../../decisions/0194-what-leaves-in-0-26-0.md) §1 and decision [0196](../../decisions/0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md) §3, CC-773, CC-774, CC-775, CC-776, CC-777 and CC-781 (release 0.26.0; docs/notion-space-design.md §3.11, §3.12, §3.15 to §3.17, §3.21, §5, §10). It is 0.26.0's one Notion migration: later tasks of the release add their parts to it, and each part stands alone. **Applies to:** every space built or migrated before 0.26.0, in English or Spanish. Needs migration 0034; without 0035's optional menu it works the same. A step already done changes nothing, so running this again is safe.

**What changes:**
- **Tasks gain the status To review:** the work is finished and waits for you to look at it. It shows in Today, and in the tab Open of its area and project, until you mark it Done.
- **Agent becomes Who does it, and its option Brain becomes AI.** They are renamed in place, so every task keeps its value.
- **Two new fields, empty:** Process on Tasks, and Date on the Inbox.
- **Each page shows a few fields first,** and folds the rest in a group you can open.
- **Four fields leave the pages of your areas and projects:** Workflow, Work type, Logging level and Log artifacts. Connected folders are Factories now, so nothing reads them but the move of work that is still tied to one of those pages. They keep their values.
- **Fewer tabs, and no page to sort things in:** seven pages, with 17 tabs between them. Sort leaves the menu; it isn't deleted.
- **"Today", "prep my meeting" and "write the minutes" work with the AI you already use,** from pages in Skills. Notion Brain Assistant, its buttons and the Accept step are no longer part of Sentina PCS. **A document that waits on Accept is settled first,** and nothing else runs until it is.
- **Two pages say how an AI works with your brain:** Guide for any AI, which the AI reads, and Guide, which is for you. They can't make an AI follow them, and they say so.
- **A new, shorter Home,** as a page of its own, if you say yes. The Home you have stays as it is.

| Part | For | Skip it when |
|---|---|---|
| First · The documents that wait on Accept | every space with a brain and the Documents module | Documents is off, or there is no brain: F1 says so |
| A · To review | every space with the Tasks module and the default Tasks database | Tasks is off, or you mapped your own tasks database: A1 says so |
| B · The fields | B1 and B2 as part A; B3 every space | each step says so |
| C · A few fields first | every space | the database isn't in your space |
| D · Seven pages, 17 tabs | every space, after your yes to D1's list | you say no in D1; a page you don't have is skipped |
| E · Notion AI leaves | every space | each step says so |
| G · A guide for any AI | every space, **after a yes of its own** in G1 | you say no in G1; each step says so |
| H · The new Home | every space, **after a yes of its own** in H1 | you say no in H1, or your top page has the new layout |
| The last steps | every space | never: L1 counts the rows again |

**A yes to this migration isn't a yes to parts G and H.** Each makes something new and asks its own question. Nothing else waits for them: after a no to one or both, the migration is whole.

**The names in your space.** Each step uses the English name; a space in Spanish has the other one:

| English | Spanish |
|---|---|
| Tasks · Status: To Do, Doing, To review, Waiting On, Someday, Done, Won't Do | Tareas · Estado: Por hacer, En curso, Por revisar, En espera, Algún día, Completado, Descartada |
| Tasks · Agent, Brain → Who does it, AI | Tareas · Agente, Cerebro → Quién la hace, IA |
| Tasks · Process | Tareas · Proceso |
| Inbox · Date | Bandeja de entrada · Fecha |
| More, the folded group | Más |
| Areas and Projects · Workflow, Work type, Logging level, Log artifacts | Áreas y Proyectos · Flujo de trabajo, Tipo de trabajo, Nivel de registro, Qué registrar |
| Documents · Accepted, Accepted at; the buttons Accept, Write, Update | Documentos · Aceptado, Aceptado el; Aceptar, Redactar, Actualizar |
| Inbox · the button Tidy | Bandeja de entrada · Refinar |
| Skills · Today, Prep, Write minutes, Test my plan, Questions for someone, Research | Skills · Hoy, Preparar reunión, Escribir notas, Poner a prueba mi plan, Preguntas para alguien, Investigar |
| Guide, Guide for any AI | Guía, Guía para cualquier IA |
| New Home | Inicio nuevo |

Parts D and H have their own tables, with the pages, their tabs and their views.

Run it after `brain upgrade` has put 0.26.0 in place, in an attended session (never from a schedule), in this order: **F1 alone, until it is settled**, then A1 to A5, B1 to B3, C1 and C2, D1 to D8, E1 to E4, G1 and G2, H1 to H5, then the last steps. There is no part F: F1 is the first step. **The test space** (decision 0118 §4) gets it from the releasing agent, before the end-to-end run (docs/releasing.md).

**Why the status comes before the view here.** Decision 0193 §5 changes views before a status, so that no task drops out of sight. A Notion filter can't name an option that doesn't exist yet. So A2 adds To review with no task in it, A3 and A4 make Today and the tab Open of your area and project pages show it, and only then does A5 let anything set it. At no point is a task in a status that Today doesn't show. Part D changes no status and no option, so it can come after.

Who does each step:
- **agent:** the `brain-connect-notion` skill, through your Notion connection, with your yes. Notion's API can answer 200 and still ignore a write, so the agent reads every write back. Before it writes, it reads [the agent notes](README.md#notes-for-the-agent-every-migration) in the README, and records each step with its undo (`brain migration record`, as the skill's [migration-record.md](../../.agents/skills/brain-connect-notion/references/migration-record.md) says) before it writes.
- **by hand:** you, in Notion. An agent whose Notion connection can write views and layouts (Notion's hosted one) may do A3, A4, part C, E2 and, but for the deletions, D2 to D5 instead, with your yes, and reads them back.
- **always you,** whatever the connection: deleting a tab or a view (D2 to D4, and the undo of a step that added one), renaming the option Brain (B1), every button (D6, H3, H5), and your own assistant (E4). Notion answers an agent that takes a tab out with "would delete … database(s)", and the agent never confirms that call. It gives you these in the one list below.

**The steps by hand, in one list.** Each is a step of the record whose `who` is `you`, and it is there once: before the agent adds one, it reads the record, and adds none that is there already, in whatever words. What you get is read from the record's steps still `planned`, never from memory:
- **A needed one** comes as soon as you can do it, since something goes wrong or waits without it.
- **The whole list** comes once, when the agent's own steps are done, just before L1: the needed ones first, then the others, each marked **optional**, numbered, each once. A session that ends before that, or a later one, gives in full only the needed ones still planned, and says in one line how many optional ones wait.
- **Each one starts with a link** to the page it opens, made from its id, with the name of your space: "Tasks, in Brain Data, in <your top page's name>". Then what you do, what you see, and why it is you. The agent fills in this space's names, tabs and numbers.

| Step | Needed | What you do | What you see | Why it is you |
|---|---|---|---|---|
| B1 · the option | yes, if you want the new names | Open the link to **Tasks**. At the top right of the table, **•••** → **Edit properties** → **Agent** → click the option **Brain** → type **AI** over it → Enter. Never delete it, and never add a second one | one option, **AI**, in the same purple | Notion's API can't rename an option |
| A2 · the default | yes, unless the agent reads that it is right | Open the link to **Tasks**. **•••** → **Edit properties** → **Status** → find what makes **To Do** the default: the option's own menu (click **To Do**, then **Set as default** or words like it), or a line **Default** among the settings of Status. Then press **New** in the table | the new task has **To Do**. Delete it | Notion's API only reads the default |
| A2 · To review, A3, A4 | yes, when the agent's connection can't, or Notion refused | the by-hand text of that step | its read back | the step says it |
| C1 · More | optional | Open the link to one page of **Domains** → **•••** → **Customize layout** → the group **More** → set it closed → **Apply to all pages**. The same for each database of C1's table | a few fields, then **More**, closed | the connection that writes layouts can't close a group |
| D2 to D4 · the old tabs | optional | Open the link to each page, and delete the tabs the list names there: the tab's own menu (right-click it, or its **•••**), then the choice that deletes or removes the tab, never the database | its rows in the new place, which the list names | an agent never deletes a tab |
| D6 · Home on Skills and Guide | optional | Open the link to **Skills**. At the top of the left column type `/button`, Enter. Name it **Home** → **Add action** → **Open page** → your top page → **Done**. The same on **Guide** | a click opens your top page | no program can make a button |
| D7 · the drag, D8 · the menu by hand | optional, only when the agent's connection leaves them to you | the by-hand text of that step | its read back | that connection can't write above the first block, or in the menu |
| E4 · your assistant | optional, only if you made one | E4's steps | **Agents** without it | no connected AI can see it |
| H3 · three buttons | optional, after a yes in H1 | Open the link to **New Home**, and H3's steps, with its table | three buttons in one row, each making its row | no program can make a button |
| H5 · Home opens New Home | optional, after a yes in H1 | H5's steps | a click opens New Home | no program can change a button |
| any other step of D, E or G that the agent's connection can't do | as that step says | the by-hand text of that step | its read back | the step says it |
| a write Notion refused | optional, but for A2 to A4 | the place, the words there now and the words to type | the new words | the record's step says what Notion answered |

In a space in Spanish, each name is the one of the table above: **Tareas** → **Agente** → **Cerebro** → **IA**, and **Tareas** → **Estado** → **Por hacer**. **The words of a menu may differ a little in your Notion:** look for the choice that does the same, and trust what you see at the end, not the label. Notion's help page on statuses gave no steps for the default when it was read on 2027-01-01. You don't find it: tell the agent what the menu shows, and change nothing else.

**A write that failed** and changed nothing doesn't hold the record open once you have its matter as a step by hand. The agent adds that step, or finds it there, and closes the failed one: `done`, with the undo "Nothing to undo: Notion refused this write and nothing changed; step <n> does it by hand". The step by hand then counts. A failed write that nobody took over stays `failed`, and the migration stays open.

**When something isn't there.** Your space may lack what a step names: a step by hand of an earlier migration was never done, or you took it away. The agent can't tell which. So it makes none of it on its own, never stops for it, and names it. Each part says what it does:

| Part | What may be missing, or still there | What it does |
|---|---|---|
| A | the tab Today or its view; the view Open, in a template or on a page | skips it and names it: a task to review then shows in the views of every open task |
| B | the field Agent; the template or the tab For the brain | B1's table says it for the field; nothing is changed for the template; D1 offers the tab |
| C | a database, or a field of C1's table | skips it and adds none |
| D | a page; a tab that stays; a tab that leaves; tabs that migration 0033 took away | "When a tab isn't there, or an old one is", in part D |
| E | a page, a text, a button or a field | nothing to change there: says so |
| G, H | the page Guide, Knowledge, the menu | G1, G2, H2 and H4 say where things go without them |

**A step you leave as it is.** What only you can do is a step of its own in the record: one for each tab to delete, each button, each layout. It is `planned` until the agent reads that it is done, and the migration stays open while one is planned. Nothing waits for these, so you may say "I keep it" or "not now" to any of them: a tab to delete (D2 to D4), a layout (C1, C2, E2), a button (D6, H3, H5), your assistant (E4), the drag of D7, the menu when D8 is by hand. The agent then closes the step, with nothing undone and nothing written in Notion:

```json
{ "step": { "n": 12, "state": "done", "undo": { "by": "you", "how": "Nothing to undo: you left the tab No date as it was" } } }
```

Just before L1 it names, in one question, those still planned: done by now, or left as they are? With no answer the record stays open, and the next session asks again. You may still do a step you left, any day, and need not say so: what an undo would need is in D1's record. In an undo, and on the way back to 0.25.0, the agent first looks in Notion at each step left this way, since you may have done it later. **Done:** it runs that step's own line, Undo or Back to 0.25.0, from what is there. **Not done:** it records the step `undone`, with no write. **These can't be left so,** because a later step or your next task needs them: To review where people look (A2 to A4), the default of Status (A2), the option AI (B1, which has its own no), and the new places of D2, D3 and D5, which D1's answer settles.

**Nothing of yours is deleted.** No row, field, option, page or text goes, and no value you set changes. Part D takes away eight tabs of ours, each a view of rows you also see elsewhere, after your yes to its list. Fields, options, views, tabs and pages you added stay as they are. Part E writes only where the page still says the product's own words. A skill page you changed is named and left.

**Going back to 0.25.0** (spec/skills-delivery.md §8.4) isn't an undo of all this. Each step has a line **Back to 0.25.0**, and only these three can start it: **undone** (the step's undo, run), **stays** (0.25.0 works with it) or **instead** (something else is done). "take my brain back to 0.25.0" first records a done step "Go back to 0.25.0" with no undo, so that a run cut short is known for what it is. Then it runs them from the last step to the first, but L2, which ends it, with your yes, each recorded; then `brain migration record 0036` with `{ "outcome": "undone", "stays": [the numbers of the steps that stay] }`, and `brain upgrade --back`. **With no record of this migration** (a space made or connected with 0.26.0), the same lines are run on what the space holds: what a line calls undone is done as its step's Undo says, from what is there. No field, option, page or value goes. A field someone deleted isn't in it: it comes back only by hand in Notion, from the database's list of deleted properties, and the agent names it.

**Coming forward again,** after `brain upgrade`: the first step without a number starts a new record. The tasks the way back moved to Doing go back to To review, only those still in Doing; their ids are in Git's earlier version of the record. Then this migration, from F1: what stayed is already done.

## First · The documents that wait on Accept

### F1 · Settle each one before anything else (agent, with you)

Until 0.25.0 you clicked **Accept** on a Document or a report, and the next catch-up took its text into the brain. That step is leaving. What you wrote there must not stay behind unseen, so **no other step of this migration runs until this one is settled.** The text on your pages stays where it is, whatever you answer.

1. **No brain, or Documents is off:** skip this step and say so. No text waits for a brain that doesn't read it.
2. `brain sync wording --json` lists every Document and report whose text may differ. **None:** settled. Go to A1.
3. **Read the page of every one of them,** not only those edited lately, into a fresh snapshot with its text: brain-sync's Pull, and its [accepted-wording.md](../../.agents/skills/brain-sync/references/accepted-wording.md) steps 1 to 3.
4. `brain sync waiting --input <snapshot> --json` (`--help` gives its usage). **It ends with 0 and `settled` is true:** go to A1. **Otherwise** it names each page that waits, and you go on here.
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

**Read back** (agent): `brain sync waiting` ends with 0, and no page it named has lost a word. The reply names each text left only in Notion by its title, with its link and why it couldn't come in.

## Part A · To review

### A1 · What every view shows today (agent; reads only)

1. **Tasks is off** (no `notion.tasks.database` in `brain.json`, or the Tasks module off): skip parts A and B1, B2 and say so.
2. **Your own tasks database is mapped** (0018: `notion.tasks.database` is not the Tasks database under Brain Data): skip them too and say so. Nothing in your database changes here. `brain-connect-notion` offers you each change once, one yes at a time (spec/setup.md §6.2.5), and everything works on a no.
3. **Otherwise,** count and keep in this step's record: the rows of Tasks per Status, the rows per Agent, and the rows each view of Tasks shows. Read the view where your connection reads views; where it doesn't, query Tasks with the filter the view has in [views-guide.md](../views-guide.md) (§1, §2, §7a and §9 to §9b) and name the views you changed yourself, which only you can count.
4. Keep Status as it is, whole: each option's id, name, colour and group, their order, and the default, as the API gives it. **It may give none** (`default_option` is `null`), as on the test space: keep that, and don't take it for a fault. Then the agent asks you, before A2 writes: "Open **Tasks** in Brain Data and press **New**. Which status does the new task get? Then delete it." It keeps your answer in this step's record, or "not known" when you don't say, and goes on. **Where a new task must start** is one rule, whatever happened before this run: **the migration isn't closed while new tasks start in a status that Today doesn't show,** such as Someday or one of the group Complete, unless you say in words that you want that. Your answer above says what happens now; it isn't that wish. Where the default has to be set, it goes to the one the API gave before To review was added, if Today shows it; otherwise, or with "not known", To Do.
5. **Tasks with no status:** name each one, with its link. A2 gives them one, with your yes.

**Undo:** nothing to undo.

**Back to 0.25.0:** stays: it wrote nothing.

**Read back:** the counts, shown to you in one short table, and the tasks with no status.

### A2 · Tasks · Status gains To review (agent; or by hand)

1. **Already done?** Status has an option **To review** (**Por revisar**, or either name in other capitals), in the group that holds Doing. Then add nothing, whoever added it, but do 3, leaving out "before I add To review" in its question, then 5: the tasks with no status and the default are looked at all the same. It is there in another group: change nothing, and give the step by hand, below.
2. **Status isn't a status property:** change nothing, report it and stop here, since this write would replace its type. **It has no Doing** (you renamed or removed it): change nothing, report it and ask which option means work in progress. The rest of this step uses that one.
3. **First, the tasks with no status** that A1 named. The write below can give Status a default, and each of them then shows that one, which the API can't empty again. So the agent asks: "These tasks have no status: <their names>. Shall I set them to To Do before I add To review?" (To Do under the name your space has for it.) With your yes they are one step of the record, `before` being their ids, about 50 tasks a step, and each is read back. **You say no:** give each a status yourself, and A2 waits until then. In a tasks table with none, go on. **Then record the step by hand for the default** (the list's "A2 · the default"), `planned`, **before the write of 4**, so that a session cut after the write still has it. 5 closes it, or gives it to you.
4. **Missing:** read Status again just before the write, and start at 1 if it changed. Send a data source update on Tasks with **every** option it has, each with its id, name, colour and group, in its order, and To review right after Doing. **An option left out of the list is deleted,** and its tasks lose their status, so never send To review alone, nor a list you didn't read in this step. The group's name is the one the database gives for Doing's group, never one you type: `In progress` in a space made in English, and possibly another in yours.
   ```json
   { "Status": { "status": { "options": [
     { "id": "<its id>", "name": "To Do", "color": "<its colour>", "group": "<its group>" },
     { "id": "<its id>", "name": "Doing", "color": "<its colour>", "group": "<Doing's group>" },
     { "name": "To review", "color": "yellow", "group": "<Doing's group>" },
     { "id": "…", "name": "…every other option, yours included…", "color": "…", "group": "…" }
   ] } } }
   ```
5. Read it back, as below. **It isn't as it should be:**
   - **An option is missing, or a task lost its status:** stop. Name it, and put it back at once: in Notion, open Tasks, **•••** → **Version history**, or add the option in its group and set the tasks named in A1's record.
   - **Notion refused the write, or To review landed in another group:** nothing else is written. Do it by hand, below.
   - **The default is a status that Today doesn't show** (A1, 4): the default is **a needed step by hand,** and you get it at once. It is another than before, and Today shows it: the agent names it, and closes the step. It is `null`: you press **New** and say which status the task gets. The agent says why: "From now on each new task starts as <the default it read>. With Someday, it isn't in Today, not even when it is due today, so you could miss it." Once you say it's done, the agent reads `default_option` again. **Only when it reads a status that Today shows is the step done, and until then the migration can't be closed.** "Done" alone doesn't close it, unless the API gives `null`, and "not now" leaves it open. You want new tasks to start there: say so, and the step is `done` with your words in its record.

**By hand:** open **Tasks** as a full page → **•••** → **Edit properties** → **Status** → under the group that holds **Doing**, **+** → type **To review** → Enter. In Spanish: open **Tareas** → **•••** → **Editar propiedades** → **Estado** → under the group that holds **En curso**, **+** → **Por revisar**. If it is there in another group, drag it under Doing. Then tell the agent, which reads it back.

**What is known:** writes like this put To review in In progress on the test space on 2026-12-30 and on 2027-01-01, in English, with every id kept. **The default isn't safe:** on 2027-01-01 the API gave `null` before and **Someday**, the first option of the list, after. The one task with no status then showed Someday, and a write that emptied it was answered with 200 and changed nothing. Notion's reference calls [`default_option` read-only](https://developers.notion.com/reference/property-object), and gives no way to set it. **By hand it can be set:** the author set it back to To Do there on 2027-01-01 and, by their word, it held. It wasn't read back through the API, and the labels they clicked weren't noted. The write hasn't been tried on a Tasks table made from the published template, nor in Spanish ([spec/capture-and-review.md](../../spec/capture-and-review.md) §9.4, T8).

**Undo:** only where this step added To review (its record says so); one you had stays. The agent reads Status again just before the write and sends every option it has then but To review, each with its id, name, colour and group. While a task is in To review it doesn't undo: it names those tasks and asks, since removing the option clears their status. **The default:** that write can move it too, so the agent reads `default_option` again after it. It isn't the one A1 read: the agent gives you the same step by hand as in the list, back to the one A1 read, or to To Do where A1 read `null`, which can't be had again, or a status that Today doesn't show. You wanted that one: it stays. The undo ends when the agent has read it back. **The tasks that got To Do:** the agent empties the Status of those still in To Do. Where Notion answers with the default instead, it sets To Do again and names them: that can't be undone.

**Back to 0.25.0:** instead: To review stays in Status, and no task stays in it, since 0.25.0 doesn't know that status. Record one new step: what changes is "Move the tasks in To review to Doing", `before` is their ids, and its undo puts them back. A record holds 2,000 characters there, so take about 50 tasks a step. Then set each to Doing and read it back. Never remove the option. The default you set and the tasks that got To Do stay: 0.25.0 works with both. The default is still one that Today doesn't show: the agent gives you the same step by hand first.

**Read back:** To review is in the same group as Doing; every option A1 kept is there with its id, name, colour and group; `default_option` is a status that Today shows, or the one you said you want, or is still `null` if it was `null`; no task is without a status; and the count of tasks per Status is A1's, with the tasks of 3 in To Do and none in To review.

### A3 · Today shows it (by hand, or an agent that can write views)

**Already done?** On the Tasks page, a task in To review shows in the tab **Today** with no Due. Then change nothing.

On the Tasks page, the tab **Today**, the view **What's due today?** (**Hoy**, **¿Qué hay para hoy?**): filter → **Edit advanced filter** → put the two conditions it has in one group, and add a second group beside it, joined with **Or**: **Status is To review**.

**An agent that writes views** reads the filter just before, and sends it back whole with the Or added: a filter it sends replaces the one there. The same in A4.

**You changed that filter yourself:** keep yours, and add only the Or with Status is To review. **There is no tab Today, or no such view in it:** skip this step, and the agent tells you that a task to review shows only in the views of every open task.

No other view of this page changes. [views-guide.md](../views-guide.md) §2 lists where a task in To review shows and where it doesn't.

**Undo:** take the Or and its condition out.

**Back to 0.25.0:** stays: a filter on To review shows nothing while no task has it.

**Read back** (agent where it reads views; otherwise you): Today shows the rows A1 counted. Set one task of yours to To review: it is in Today, and in none of the other tabs. Set it back.

### A4 · The view Open of your area and project pages (by hand, or an agent that can write views)

**Already done?** On a page made from each template, a task in To review shows in the tab **Tasks**, view **Open**. Then change nothing there.

The tab **Tasks** of an area and a project page has the views Open, Waiting On and Done (**Tareas**: **Abiertas**, En espera, Completadas; a copy of the published template may call the first one **Open Tasks**, **Tareas abiertas**). Open names To Do and Doing, so a finished task would be in none of the three. Add **To review** (**Por revisar**) to its Status condition, which then reads **Status is To Do, Doing or To review**:

1. **The two templates first,** so that every new page has it: **Areas** → the arrow beside **New** → **•••** beside the default template → **Edit** → the tab **Tasks** → **Open** → filter → **Status** → tick **To review**. The same in **Projects**.
2. **Then the pages you have,** which a template doesn't change: the same tick on each area and project you still use. An agent that can write views does them all with your yes. By hand, start with the ones with work in them. A page left as it is loses nothing: its task to review still shows in Today.
3. **You changed that filter yourself:** keep the rest of it, and add only To review. **A page or a template with no such view** (you changed it, or a step by hand of an earlier migration was never done) is skipped, and named. [views-guide.md](../views-guide.md) §9 to §9b has the view, if you want to add it.

**Undo:** untick To review in the same places; the record keeps the list of pages changed.

**Back to 0.25.0:** stays: as A3.

**Read back** (agent where it reads views; otherwise you): Open shows the rows A1 counted, on each template and page changed. The ones not changed are named, a template with no such view too.

### A5 · Folders you connected (agent; with a brain)

Only after A2 to A4. **Already done?** No connected folder's `status_map` has `review` on Doing, apart from work that isn't moved (1). Then change nothing.

1. Each folder of `_workflows/` in the brain is a workflow (`wf-…`). **Pass over one whose `destination` is a Project or an Area:** its work isn't moved yet, and the command refuses it (`WORK_NOT_MOVED`). Name its folder, and say that its tasks say To review once it moves, with the words that `brain upgrade` gives ("move acme-api's work to its Factory"). The move sets its map. For each other connected or paused one whose `status_map.review` is the same option as its `in_progress`, on the default Tasks database, read it just before the write (`brain workflow show <wf>`), and send its whole `status_map`, each value as read, with `review` as To review: `brain workflow set <wf> --rev <its rev> --input -` ([spec/connected-workflows.md](../../spec/connected-workflows.md) §12).
2. An item in review now has its task moved from Doing to To review at the next catch-up or session there. A map whose `review` you chose yourself, on another option, stays.

**Undo:** the same, reading the map again first, with `review` on the option it had. A folder whose work moved since has its map from the move: give it back too, with `review` on the option of `in_progress`. Work that isn't moved had nothing changed here.

**Back to 0.25.0:** undone, before the tasks of A2 move: 0.25.0 would set To review on a task of a connected folder. The same for a map that a move set; work that isn't moved still has its own.

**Read back:** each workflow changed shows `review` on To review, and the rest of its map as it was. Each one passed over shows its map as it was, and was named.

## Part B · The fields

### B1 · Agent becomes Who does it, and Brain becomes AI (you, then the agent)

**First the agent reads** every property of Tasks: its id, name, type and options. The state it finds decides, whatever ran before. In Spanish, read Agente for Agent, Quién la hace for Who does it, Cerebro for Brain and IA for AI; a name counts in either language.

| Tasks has | Then |
|---|---|
| **Who does it**, a select with AI and no Brain; no Agent | **Already done?** Yes, when its description doesn't have the old words, "Brain means a task for the brain" («Cerebro marca una tarea para el cerebro»): only 5. It still has them (a run was cut before that write): the description of 3, then 5 |
| **Agent**, a select with Brain and no AI; no Who does it | 2 to 5 |
| **Agent**, a select with AI and no Brain; no Who does it (it stopped halfway) | 3 to 5 |
| **Who does it**, a select with Brain and no AI; no Agent (you renamed the field first) | 2 on that field, the description of 3, then 4 and 5 |
| **Neither,** and no select of another name with Brain or AI | 1, then 5 |
| **Neither,** but a select of another name with Brain or AI (with a brain, the field `notion.tasks.properties.agent` names) | Change nothing: it is that field under a name of yours, and it works. Say so |
| **Anything else:** both fields, both options in one field, or a field of either name that is another type or a select with neither option | Change nothing, report what is there and ask. It may be yours |

**Only 3's second write sends options to a field that exists,** and it sends every one, each with its id, as just read: an option left out is deleted with its tasks' values.

1. **Add it.** [Migration 0034](0034-documents-origin-session-and-tasks-for-the-brain.md)'s part B wasn't run. The agent reads the properties again just before the write, and goes back to the table if a field of either name is there now. Then it adds the field with its new names, in one write: a select **Who does it** with the option **AI**, purple, and the description of 3. The template and the tab are 0034's B2 and B3, with the new names.
2. **The option first, by you** (Notion's API can't rename an option): open **Tasks** → **•••** → **Edit properties** → **Agent** → **Brain** → type **AI** → Enter. In Spanish: **Agente** → **Cerebro** → **IA**. **Never add a second option** and never delete Brain: the tasks keep their value only when it is renamed. Then tell the agent.
3. **The field, by the agent:** it reads that the option has the id it had and the name AI, and only then renames the property, by its id, sending **its name alone**:
   ```json
   { "<the field's id>": { "name": "Who does it" } }
   ```
   Name and description together are refused ("not a valid property schema"), since [a description goes beside the type's settings](https://developers.notion.com/reference/update-data-source-properties). On the test space, Notion's hosted connection made the rename: `RENAME COLUMN "Agent" TO "Who does it"`. Use it when the API refuses the name alone.

   **Then the description, in a write of its own,** the field read again just before, with every option it has:
   ```json
   { "<the field's id>": {
       "select": { "options": [ { "id": "<its id>", "name": "AI", "color": "<its colour>" },
                                { "id": "…", "name": "…every other option, yours included…", "color": "…" } ] },
       "description": "Owner: you. AI means a task for your AI: the next session in the brain lists it and does it with you. The brain sets it only on a task it makes for itself after your yes." } }
   ```
   Read back: the same options with the same ids, as many tasks with AI, and the new words. This second write follows Notion's reference and hasn't been run on a space yet. **Notion refuses it:** it is an optional step by hand, **Tasks** → **•••** → **Edit properties** → **Who does it** → the place for its description (an **ⓘ** beside the name, or a line that says description) → paste the text. The old words, "Brain means a task for the brain", never stay without being named.

   In Spanish the name is `Quién la hace` and the description `Dueño: tú. IA marca una tarea para tu IA: la próxima sesión en el cerebro la muestra en su lista y la hace contigo. El cerebro lo pone solo en una tarea que crea para sí mismo después de tu sí.`
4. **The view and the template that use it** follow by id: the tab **For the brain** (**For AI** once D2 has run) and the template **For the brain** (its name stays). A view can keep an option's old name in its filter: 28 of 111 did on 2026-12-27. So the agent, or you, looks at the tab: its filter reads **Who does it is AI**, and it shows the rows A1 counted. It reads Brain, or it is empty: set the filter's value to AI again. **There is no such tab or template:** nothing to look at. Neither is made here; D1 offers the tab.
5. **With a brain,** the mapping: `brain config set notion.tasks.properties.agent '"Who does it"'` (`'"Quién la hace"'` in Spanish).

**You don't want the new names:** leave them. Say so, and the agent skips this step; tasks for the brain go on working with Agent and Brain. Don't stop between 2 and 5: the brain picks the option by the field's name.

**Undo:** the agent reads the properties again, renames the property back to Agent by its id (its name alone, and only while no other field is named Agent), writes the earlier description back from the record, as in 3, and sets the mapping back; you rename the option back to Brain. A field that 1 added is removed instead, and only while no task has a value in it: otherwise the agent names those tasks and asks. Going back to a version of the brain before 0.26.0 needs this undo first: it writes Brain, which Notion would add as a second option.

**Back to 0.25.0:** undone, by its table's names read backwards: you rename the option AI to Brain, the agent renames the field to Agent, writes its earlier description back and sets the mapping back. **A field that 1 added is renamed too, never removed.** 0.25.0 writes Brain, and would add it as a second option otherwise. A tab's filter that still reads AI is set to Brain.

**Read back:** Who does it has the id Agent had, with the option AI, whose id is the one Brain had, no option Brain, every other option it had, and a description that says AI, or the step by hand for it; the count of tasks per option is A1's.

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
3. Put every other field in a second group named **More** (**Más**), and set it closed. On Areas and Projects, C2 then hides four of them.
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

[properties.md](../generated/properties.md) lists each field, and [the manifest](../manifest.json) its Spanish name. With the Domains module off, leave Domain in More. Skip a database that isn't there, one of a module you left off, and your own tasks database. A field of the table that your database doesn't have is left out: none is added. The order inside More is [views-guide.md](../views-guide.md) §9's, and matters little. Factories, Spaces and Skills keep their layouts.

**Undo:** **Customize layout** again: open the group More, or move a field out of it. No value changes either way.

**Back to 0.25.0:** stays: 0.25.0 reads the fields wherever the page shows them.

**Read back** (you): open one page of each: the fields of its row, then More, closed; opening it shows every other field.

### C2 · Four fields leave the page of an area and of a project (by hand, or an agent that can write layouts)

**Already done?** A page of Areas and one of Projects show no **Workflow**, **Work type**, **Logging level** or **Log artifacts**, in More either. A space made with 0.26.0 has none of the eight. Then change nothing.

1. Open any page of **Areas** → **•••** → **Customize layout**: hide **Workflow**, **Work type**, **Logging level** and **Log artifacts** (**Flujo de trabajo**, **Tipo de trabajo**, **Nivel de registro**, **Qué registrar**). **Apply to all pages.**
2. The same on a page of **Projects**.
3. **Factories keeps its Workflow,** pinned as it is: it pauses a folder's work.

**Hide, never delete.** Nothing reads them any more but the move of work still tied to that page, and every value stays. An agent reads, before and after, which of the four each database has, by id, and how many areas and projects have each one filled in: both are the same.

**One you renamed** is hidden under your name for it, if you no longer use it; kept in sight if you do. **One you removed,** or that your space never had, stays out: add none.

**Undo:** **Customize layout** again: show them.

**Back to 0.25.0:** undone: 0.25.0 reads from them how work connected to a project or an area is kept.

**Read back** (agent where it reads layouts; otherwise you): one page of each shows none of the four. *(API)* Areas and Projects still have those of the four they had before this step, by id, with the values they had.

## Part D · Seven pages, 17 tabs

Tasks, Projects, Meetings, Plan and Knowledge keep their pages and get fewer tabs; Skills and Guide are new pages; Sort leaves the menu (decision [0193](../../decisions/0193-a-shorter-notion-and-a-place-for-everything.md) §2). **No status, option or field changes in this part, and no row does:** only where you look at them.

| Page · in Spanish | Tabs, in this order | In Spanish | What becomes of the others |
|---|---|---|---|
| Tasks · Tareas | Today, Next, Waiting, For AI, Done | Hoy, Próximas, En espera, Para la IA, Completadas | Upcoming is renamed Next (Próximas stays) and takes in No date (Sin fecha) and Someday (Algún día). Waiting On is renamed Waiting; For the brain (Para el cerebro), For AI |
| Projects · Proyectos | Active, Deadlines, Done | Activos, Fechas límite, Completados | By area (Por área) is on each area's page; Gone quiet (Sin movimiento) is in the weekly review |
| Meetings · Reuniones | Calendar, To check, Done | Calendario, Por revisar, Completadas | Review is renamed To check (Por revisar stays) and takes in Ready (Listo). Ingested (Procesadas) is renamed Done. Upcoming (Próximas) is in Calendar |
| Plan · Plan | Areas, Goals | Áreas, Objetivos | Key results (Resultados clave) and Projects by goal (Proyectos por objetivo; **By goal** in a copy of the published template) are on each goal's page |
| Knowledge · Conocimiento | Documents, People, Organisations, Came in | Documentos, Personas, Organizaciones, Recibido | Orgs is renamed Organisations (Organizaciones stays); Came in is new; Documents gains a view of your favorites |
| Skills · Skills | none | none | new: a page that shows the Skills database |
| Guide · Guía | none | none | new: links to First things first, How it works, Everyday guide, Brain Data and Archive |

A tab of a module you left off isn't there: skip it. A tab you renamed, or whose name has other capitals, is found by the views in it.

**When a tab isn't there, or an old one is.** D1's list says each of these, and your one answer covers them:
- **A page isn't there:** skip its step.
- **A tab of the table that stays or is renamed isn't there** (For the brain, if migration 0034's B3 was never done; Projects · Done, if 0033's A4 wasn't): the list offers to make it, with its new name and the view [views-guide.md](../views-guide.md) gives it. You say no: the page goes without it, and the step counts as done. A view of For AI filters on the field and option B1 left: Who does it is AI, or Agent is Brain. With neither field, it isn't offered.
- **A tab that leaves isn't there:** nothing goes. If its view has a new place, the list offers the view there, as views-guide.md gives it.
- **A tab that migration 0033 took away is still there:** a step by hand was never done, or you kept it. It is yours, so it stays, unless you say in the same answer that it goes. No view replaces it. Its rows are in these places, and the agent reads them there before it gives you the tab to delete; a row that none of them shows is named, and the tab stays:
  - Tasks · **Questions** and **Risks**: Today, Next and Waiting, by their status and date.
  - Projects · **Factories**: the database Factories in Brain Data, and the tab Factories of each area's page.
  - Knowledge · **Inbox**: Came in, once D5 has made it, for what the brain took in; the database Inbox in Brain Data for the rest.

**The rule of every step: the new place first, then the old one goes.** A view that moves is made in its new tab, looked at, and only then does its old tab go. A run that stops halfway leaves a view in two places, never in none. **Before it adds a tab or a view, the agent looks for it in that place,** by the id in the record, else by its name in either language: one that is there isn't added again. **It looks on the whole page too:** a view is made on the page and then moved, so a run cut between the two left it below the tabs. That one is moved, never made again. **Making and moving are two steps of the record,** and the id of each view or tab it makes goes in the undo of its step at once, as in H2, before anything else is written. A leaving tab or view is deleted only when all four hold: D1's list named it and you said yes to that list; it holds nothing of yours; the rows D1 counted in it are in the view that replaces it, or, where none does, in the places this part names for them; and what is deleted is a linked view, never a database.

**Who does it.**

| | An agent whose connection can write views | Only you |
|---|---|---|
| D1 | reads, lists and asks | the one answer |
| D2, D3 | renames tabs and views, makes the views in their new place, puts the tabs in order, reads the rows back | deletes No date, Someday; Ready, Upcoming |
| D4 | looks, and puts the tabs in order | deletes By area, Gone quiet; Key results, Projects by goal |
| D5 | all of it | nothing |
| D6 | the two pages | their Home buttons |
| A tab 0033 took away | reads its rows in their places | deletes it, if you said that it goes |
| D7 | all of it. Any connection that writes a page's text can | nothing, or one drag |
| D8 | all of it. Only Notion's hosted connection can (menu.md) | nothing |

With no such connection, D2 to D5 and D8 are all by hand. **Where a step below says "delete", it is you:** the agent first reads back that the new place shows the rows, then gives you the tabs to delete, page by page, as one item of the list of steps by hand. You may do it later: until then a view is in two places, and nothing is lost. Each tab is a step of its own in the record, done when the agent has read that the tab is gone, or when you say that you keep it ("A step you leave as it is", above).

The agent makes a view on the page, then moves its tag into the tab by rewriting the page's text, with every other tag it had ([menu.md](../../brain/brain-connect-notion/references/menu.md), "Build the menu box on a page", moves one the same way). It never confirms a call that Notion answers with "would delete … child page(s), database(s)": it stops, reads the page again and gives you the step by hand. So it sends no text without a tab that is there, and keeps the tag of each one until you delete it. Moving a view into a tab this way worked on the test space on 2027-01-01, in English; it hasn't been tried in Spanish.

### D1 · What is there, and one yes (agent; reads only)

1. For each of the pages Tasks, Projects, Meetings, Plan, Knowledge, Sort and Archive, and for the menu, read and keep in this step's record: the tabs in their order; each view with its name, database, layout, filter, sort, group and shown fields; the rows it shows (as A1 counts them); and, in the menu, each row's Section, Order and Hidden, or the links in their order. Keep the page's text too: it is what an undo goes back to.
2. **What is yours.** Run `brain notion check` on that snapshot with `--remove` for each tab that leaves: `tasks_space.no_date`, `tasks_space.someday`, `projects_space.by_area`, `projects_space.gone_quiet`, `meetings_space.upcoming`, `meetings_space.ready`, `plan_space.key_results`, `plan_space.projects_by_goal`. A view it lists is yours, **except** one that the published template names in its own way: No date · **All**, Someday · **Backlog**, By area · **All**, Gone quiet · **Needs attention**, Upcoming · **Coming up**, Ready · **Waiting catch-up**, Key results · **List**, By goal · **All** (Todas, Para más adelante, Todos, Requieren atención, Próximas, Por procesar, Lista, Todos). Without a brain, compare by hand with the table above and [views-guide.md](../views-guide.md).
3. **A change you made to a view of ours** (another filter, sort, grouping, name or field shown) goes with the view to its new place. In a tab that leaves with no new place, name the change: it is yours to keep or let go.
4. Show one list and ask once: the tabs renamed, the views that move, the tabs that go (which you delete), the tabs that aren't there and could be made, the two new pages, and what leaves the menu. Below it, what is yours and stays. **A tab that leaves but holds something of yours stays, whole, until you say otherwise;** so does a tab you say you want to keep.

**You say no:** nothing of part D is done, and your pages work as they do now. You may also say yes to some pages only.

**Undo:** nothing to undo.

**Back to 0.25.0:** stays: it wrote nothing.

**Read back:** the list, and what you answered.

### D2 · Tasks (by hand, or an agent that can write views)

**Already done?** The tabs are Today, Next, Waiting, For AI, Done (less one you said no to in D1, and with any you kept), and Next shows the rows of What's coming up?, What has no date? and What could I do someday?. Then change nothing. Some of it done: go on with what isn't.

1. Rename the tab **Upcoming** to **Next**. In Spanish its name stays, **Próximas**.
2. In **Next**, below the view it has, add two linked views of **Tasks**, each with the settings D1 read, so your changes included: **What has no date?** (¿Qué no tiene fecha?), then **What could I do someday?** (¿Qué podría hacer algún día?). One linked view with the three as its own view tabs is as good.
3. Look: the two show the rows the old tabs show. Then **you delete** the tabs **No date** and **Someday**, by D1's list.
4. Rename **Waiting On** to **Waiting** (**En espera** stays), and **For the brain** to **For AI** (**Para la IA**); its view, to **What have I given my AI?** (¿Qué le encargué a mi IA?) if it still has our name. **There is no tab For the brain:** with your yes in D1, add **For AI** with that view, a list of Tasks: Who does it is AI, and Status is To Do or Doing; sort Status, Doing first, then Due; show Name, Status, Project, Due (in Spanish: Quién la hace es IA; Estado es Por hacer o En curso). You said no: go on without it.
5. Put the tabs in order: Today, Next, Waiting, For AI, Done. A tab of yours keeps its place among them. The Tasks template For the brain keeps its name.

**Undo:** the old places first, from D1's record: make No date and Someday again, where you deleted them, with their settings. Look: each shows its rows. Then you take out what this step added, by the ids in its record, and only that: in Next, the views **What has no date?** and **What could I do someday?**, and the tab **For AI** if this step made it. One that was there before, or that holds something of yours now, stays and is named. Then name the tabs and the view of For the brain as they were, in their order. Or, in Notion, **•••** → **Version history** of the page, which also takes back what you changed on it since.

**Back to 0.25.0:** stays: every task is in a tab, and 0.25.0's syncs read no tab. Its `brain notion check` lists the old tabs as missing, which changes nothing. You want the old tabs: undo it as above.

**Read back** (agent where it reads views; otherwise you): the five tabs in order, less one you said no to, and any of yours; each view shows the rows D1 counted; a task with no date and one set to Someday are in Next.

### D3 · Meetings (by hand, or an agent that can write views)

**Already done?** The tabs are Calendar, To check, Done, and To check shows the meetings set to Ready too. Then change nothing. Some of it done, or Ready still there because you haven't deleted it or you keep it: go on with what isn't, and add nothing twice.

1. Rename the tab **Review** to **To check** (**Por revisar** stays).
2. In it, below the view it has, add a linked view of **Meetings** with the settings of the tab **Ready**'s, named **What's waiting for the catch-up?** (¿Qué entra en el próximo Ponte al día?). It is in To check already: don't add it again.
3. Look: it shows the rows the tab Ready shows. Then **you delete** the tab **Ready**, by D1's list.
4. Look at **Calendar**: each meeting of the tab **Upcoming** is on its day there. A calendar you filtered may leave some out: then Upcoming stays, and the agent names them. Otherwise **you delete** **Upcoming**.
5. Rename **Ingested** to **Done** (**Completadas**).

**Undo:** the old places first, from D1's record: make Ready and Upcoming again, where you deleted them, with their settings. Look: each shows its rows. Then you take out of To check the view **What's waiting for the catch-up?**, by the id in the record, only if this step added it and it holds nothing of yours. Then name the tabs as they were, in their order. Or the page's version history, as in D2.

**Back to 0.25.0:** stays: as D2.

**Read back** (agent where it reads views; otherwise you): the three tabs in order; a meeting set to Ready is in To check, and one of next week in Calendar.

### D4 · Projects and Plan (by hand, or an agent that can write views)

**Already done?** Projects has Active, Deadlines, Done, and Plan has Areas, Goals, with any you kept. Then change nothing. Some of it done: go on with what isn't.

1. **Projects.** Look: **Active** shows every project that **By area** and **Gone quiet** show, those with no area too. A filter of yours may leave some out: name them, and those tabs stay. Otherwise **you delete** the two tabs.
2. **Plan.** Open one goal: its page lists its key results and its projects. It doesn't (you changed the Goals template or that page, or they never had them): **Key results** and **Projects by goal** stay, and the agent says so. A key result with no goal, which only the tab shows, is named: give it a goal first, or keep the tab. Otherwise **you delete** the two tabs. The projects with no goal are in Projects · Active.
3. Put **Areas** first, then **Goals**. "Which areas have no domain?" stays in Areas.

**Undo:** from D1's record: make again the tabs you deleted, with their settings, and put the tabs in the order they had. This step added nothing, so nothing is taken out. Or the page's version history, as in D2.

**Back to 0.25.0:** stays: as D2.

**Read back** (agent where it reads views; otherwise you): the tabs in order; every project and key result that D1 counted is in Active, or on its goal's page.

### D5 · Knowledge (by hand, or an agent that can write views)

**Already done?** Its last tab of ours is **Came in** (**Recibido**), with what the brain took in, and its tab Documents shows your favorites. Then change nothing. Some of it done: go on with what isn't.

1. Rename the tab **Orgs** to **Organisations** (**Organizaciones** stays). The database keeps its name.
2. Add a tab **Came in** (**Recibido**), last, with a linked view of **Inbox**, a list named **What came in?** (¿Qué ha llegado?): Brain Status is Done; sort Created, newest first; show Name, Kind, Project (in Spanish: Estado del cerebro es Completado; Fecha de creación; Nombre, Tipo, Proyecto).
3. **With the module Documents:** in the tab **Documents**, add a view after the ones it has, a list named **What are my favorites?** (¿Cuáles son mis favoritos?): Favorite is checked and Lifecycle is not Archived; sort Name; show Name, Project, Summary (in Spanish: Favorito, Ciclo de vida, Archivado; Nombre, Proyecto, Resumen). It is there already, or Documents has no Favorite: skip it.

The Home you have keeps its own tabs Came in and Documents: this migration changes nothing there.

**Undo:** name the tab Orgs again. You delete the tab Came in and the view What are my favorites?, each only where this step added it and it holds nothing of yours.

**Back to 0.25.0:** stays: as D2.

**Read back** (agent where it reads views; otherwise you): Came in shows the Inbox rows the brain finished, newest first, and What are my favorites? the documents you marked.

### D6 · The pages Skills and Guide (agent; or by hand)

**Already done?** The menu, or the top page, has a page **Skills** with a view of the Skills database, and a page **Guide** (**Guía**) with its links. Then change nothing. **A page of yours has one of these names:** it stays as it is; the agent asks what name ours takes.

1. **Where:** a row of **Spaces** (**Espacios**), Section Brain (Cerebro), made as menu.md's "Add a Space" says; D8 gives the Order. With no such database, a page under the top page, right after Knowledge.
2. **Skills:** one linked view of the database **Skills**, a table named **Which skills do I have?** (¿Qué skills tengo?), sorted by Name, showing Name. The database itself is not moved: it stays outside Brain Data. No Skills database in your space: skip this page and say so.
3. **Guide:** five lines, each starting with a link to a page you have; leave out one you don't:
   ```text
   First things first: the setup checklist.
   How it works: what each part is for.
   Everyday guide: daily actions, and what to say to your agent.
   Brain Data: every database.
   Archive: what is finished.
   ```
   In Spanish, with your pages' names:
   ```text
   Primeros pasos: la lista para dejarlo todo listo.
   Cómo funciona: para qué sirve cada parte.
   Guía diaria: lo de cada día, y qué decirle a tu agente.
   Datos del cerebro: todas las bases de datos.
   Archivo: lo que está terminado.
   ```
   Part G adds the rest of its text, above these lines.
4. Each page starts its left column with the **Home** button and the menu box, like the others. You make the button (menu.md, "By hand only").

**Undo:** the agent moves to the trash the two pages this step made, by the ids in its record, and only while you added nothing to them: otherwise it asks. The Skills database and the linked pages stay.

**Back to 0.25.0:** stays: the pages Skills and Guide only show what is there.

**Read back** (agent): Skills shows a row per skill, and the Skills database has the parent it had; Guide's links open the pages named.

### D7 · What the page Sort says now (agent; or by hand)

**With any connection that writes a page's text.** One that can't write above the first block puts the lines at the end, and asks you to drag them to the top once. **With none:** you paste them there.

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

Only after D6 and D7. Your menu has one of two forms. **With neither,** write nothing: the pages are in Notion's sidebar under your top page, and the agent says so. A page or a line that isn't there is left out.

**Only with Notion's hosted connection,** as menu.md says. With another one, or none, the agent writes nothing in the menu and gives you this step by hand: open **Spaces** (**Espacios**), which is under your top page, and in the table below type each Order, give Skills and Guide the section Brain, and tick Hidden where it says; or, with a menu of links, change the lines in the box.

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

Three phrases stay, and work in any AI you already use: "Today", "prep my meeting" and "write the minutes". Three pages are new, for the same use: **Test my plan**, **Questions for someone** and **Research** (**Poner a prueba mi plan**, **Preguntas para alguien**, **Investigar**; decision [0195](../../decisions/0195-twelve-skills-in-one-repository.md) §1). In Claude Code or Codex you need nothing for them. A Claude or ChatGPT app connected to your Notion follows their pages in **Skills**. The text you may have pasted in that app before 0.26.0 lets it follow no page: after part G, say "give me the text for ChatGPT" and paste the new one in its place. Notion Brain Assistant, its three buttons and Accept leave (decision [0194](../../decisions/0194-what-leaves-in-0-26-0.md) §1). **F1 is settled before this part starts;** if a session ended in between, the agent runs F1's check again first.

### E1 · The pages of Skills (agent; or by hand)

**A page is changed only when it is the product's own text, whole.** One changed word, an image or a line of yours makes the page yours, and nothing writes on it.

1. **No Skills database, or the connection can't see it:** skip this step and say which.
2. Read **every** page of Skills under your top page, its Description and its whole body, and write them outside your brain folder in the form that `scripts/skills-pages-check.mjs` says in its usage. A block that isn't text goes in as `[<its type>]`, never left out. Then run the installed copy, `<product.path>` being the one of `brain status --json`:
   ```sh
   node "<product.path>/scripts/skills-pages-check.mjs" <pages.json>
   ```
   It knows every text any version shipped, in English and in Spanish. Capitals in a title don't count, and a changed text is yours whatever its title. It says one word for each page:

| It says | The page | Then |
|---|---|---|
| `same` | one of the six, with today's text | **Already done?** Yes |
| `earlier` | one of the six, with the whole text of an earlier version | With your yes, today's text goes where that page keeps it: Description, or the body. **A page with its text in the body gets today's Description line too,** Write minutes always: there the line may be all that changed. Its title stays, and each page it mentions stays a mention |
| `retired` | a skill with no page any more (Check minutes, Weekly review, Plan check, Tidy capture, Voice summary, Clean email, Write up, Refresh report), with the product's whole text | Nothing on it changes. It is left out of the list: 4 |
| `yours` | a page you changed, or made | **Nothing. It is named to you, and stays** |
| `missing` | one of the six isn't there: the three new ones, in a space from before 0.26.0 | The agent offers to make them, with one yes for all, from [brain-assistant.md](../brain-assistant.md) (or [es/brain-assistant.md](../es/brain-assistant.md)) |

3. **Before each write** the agent keeps the page's whole earlier text in this step's record, reads the page again, and runs the check on it again. It says anything but `earlier` now: write nothing, and name it.
4. **The retired ones** leave the view **Which skills do I have?** (¿Qué skills tengo?) of the page Skills: its filter gains **Name is not <the page's own title, its capitals included>**, for each page the check called `retired` and no other. A page you changed is never filtered out. The pages stay in the database, and a later release offers to delete them. "Tidy that capture" and the others still work in Claude Code and Codex. You make a skill of your own with one of those names later: take its line out of the filter.
5. **Say what stays yours,** by name: "I left these as they are, since you changed them: …". One of the six that you changed goes on working in your words. To take the product's text, say so for that page.

**Undo:** the agent puts back each earlier text from the record, where the page still holds the one it wrote, and takes the lines out of the filter. A page it made goes to the trash, if you didn't change it since.

**Back to 0.25.0:** undone, so the earlier pages have the text they had and every page of Skills shows in the view again. Of the pages this step made, each with its text untouched goes to the trash; one you changed since stays yours, and the agent names it. With no earlier text in a record, the pages stay as they are.

**Read back** (agent): the check again. The six say `same`, or are named as yours, and every page it called `yours` or `retired` has the text it had. No file name became a link ([the agent notes](README.md#notes-for-the-agent-every-migration)). The check compares words alone, so the agent looks at the links itself.

### E2 · The buttons and Accept leave your pages (by hand, or an agent that can write layouts)

**Already done?** A capture shows no **Tidy**, and a Document no **Write**, **Update** or **Accept**. Then change nothing.

1. Open any page of **Documents** → **•••** → **Customize layout**: hide **Write**, **Update** and **Accept** (**Redactar**, **Actualizar**, **Aceptar**), and the fields **Accepted** and **Accepted at** (**Aceptado**, **Aceptado el**). **Apply to all pages.**
2. The same on a page of the **Inbox**: hide **Tidy** (**Refinar**).
3. A button or a field that isn't there needs nothing: add none.
4. **Keep stays,** and so does every button you made. A button of these four that you changed to do something else is yours: leave it.

**Hide, never delete.** The brain still reads Accepted, so a click on a page nobody looked at isn't lost. A later release offers to delete them.

**Undo:** **Customize layout** again: show them.

**Back to 0.25.0:** undone, before anything is typed on a Document: 0.25.0 takes your text in only by Accept.

**Read back** (agent where it reads layouts; otherwise you): the four buttons are on no page, and Documents still has Accepted, with no page ticked that F1 didn't name.

### E3 · The texts that spoke of it (agent; or by hand)

Each only where the page still says the text under **Before**, word for word, and **in every place that says it:** a space may hold Start here and the line on Everyday guide twice. Each place is a step of its own. A page or a template that isn't there is skipped and named. **Already done?** It says the one under **After**, or the text isn't there. A sentence you changed stays, and is named.

| Where | Before | After |
|---|---|---|
| Start here, the callout | Then open First things first: create your own Notion Brain Assistant and select it in its buttons. | Then open First things first: it says what to do next. |
| Empieza aquí | Después abre Primeros pasos: crea tu propio Notion Brain Assistant y elígelo en sus botones. | Después abre Primeros pasos: dice qué hacer a continuación. |
| Start here, its last sentence | the one that starts "Notion Brain Assistant and its buttons need Notion's Business or Enterprise plan" and speaks only of credits | nothing: the sentence goes |
| Empieza aquí | la que empieza «Notion Brain Assistant y sus botones necesitan el plan Business o Enterprise de Notion» y solo habla de créditos | nothing |
| System, the callout, and the same line anywhere else on the top page or on Home, as below Home's tabs | Everyday guide · Daily actions, buttons and Notion AI prompts. | Everyday guide · Daily actions and what to say to your agent. |
| Sistema, y la misma línea en cualquier otro lugar de la página principal o de Inicio | Guía diaria · Acciones del día, botones y prompts de Notion AI. | Guía diaria · Acciones del día y qué decirle a tu agente. |
| The Inbox template Voice note | then ask Notion Brain Assistant: Voice summary. | then ask your agent: Voice summary. |
| Nota de voz | pídele a Notion Brain Assistant: Resumen de voz. | pídele a tu agente: Resumen de voz. |
| The default template of Projects, its gray line | The brain writes only inside its toggles: Project brief and Decision log, and Workflow or Repo tasks when you connect work or link a repo. | The brain writes only inside its toggles: Project brief and Decision log, and Repo tasks when you link a repo. |
| La plantilla predeterminada de Proyectos, su línea gris | El cerebro escribe solo dentro de sus desplegables: Resumen del proyecto y Registro de decisiones, y Flujo de trabajo o Tareas del repo cuando conectas un trabajo o enlazas un repo. | El cerebro escribe solo dentro de sus desplegables: Resumen del proyecto y Registro de decisiones, y Tareas del repo cuando enlazas un repo. |
| Documents, the descriptions of Accepted and Accepted at | Owner: you, through the Accept button. The brain clears it once it has taken the accepted text in. | Owner: you. Not used since 0.26.0: the brain only clears it. |
| Documentos, las descripciones de Aceptado y Aceptado el | Dueño: tú, con el botón Aceptar. El cerebro lo vacía cuando ya ha procesado el texto aceptado. | Dueño: tú. Ya no se usa desde la 0.26.0: el cerebro solo lo vacía. |

**A description** is written beside its field's type (`"checkbox": {}` for Accepted, `"date": {}` for Accepted at), by the field's id. Notion refuses it: leave it, since both fields are hidden. **Other texts that changed have their own step:** the descriptions of Who does it, Process and Date in B1 to B3, and the line of Quick access on New Home in H2. On the Home you have, "Put shortcuts to your Domains or Areas here: type @ and pick the page." stays, since it is still true there. On a project's page that you already have, the gray line stays too: a brief from before may still have its Workflow toggle.

**First things first** (**Primeros pasos**). Its opening lines and eight items become the three of [notion-space-design.md](../../docs/notion-space-design.md) §10.1, or of [es/template.md](../es/template.md) A12 in Spanish:
1. The agent shows you the whole page as it is, beside the new text, and asks once. It can't know which words are yours, so you say which items stay.
2. With your yes, it writes the new opening, keeps **Set up your brain** where it is with its tick, adds the two new items after it, and takes out the items on Notion Brain Assistant (**Check your plan**, **Create your own Notion Brain Assistant**, **Give it access**, **Paste its Instructions and replace the mentions**, **Check the mentions in its skills**, **Select your agent in the three buttons**, **Run Today and check the buttons**) but the ones you kept. The record keeps each one's text and tick.
3. **An item you wrote stays,** always.

**The guides, How it works and Everyday guide** (**Cómo funciona**, **Guía diaria**): as step D5 of [migration 0035](0035-what-your-brain-knows-and-the-plan-sentences.md) says, with the installed guides of 0.26.0. What each page takes is in [guide-pages.md](../guide-pages.md#the-two-long-guides), the one place that says it. A page with anything of yours stays whole.

**Undo:** the agent puts each text back from the record. The guides: you, on the page, **•••** → **Version history**.

**Back to 0.25.0:** undone, since the guides would describe 0.26.0. In First things first, each item you wrote and each tick made since stays.

**Read back** (agent): the top page and Home hold no Before any more, but in words you kept; each place says its After once, its other text and links are the ones it had, and First things first has your items and ticks. In the two guides too, no file name became a link ([the agent notes](README.md#notes-for-the-agent-every-migration)).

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

**Read back** (agent): the page's text is the block, with none of the lines your space goes without, its parent is Guide or the top page, and each mention has the id of this space's own page. No file name became a link ([the agent notes](README.md#notes-for-the-agent-every-migration)).

### G2 · What the page Guide says (agent; or by hand)

**No page Guide of ours** (you said no to D6): skip this step and say so. **Already done?** Its right column has the text under "Guide" in guide-pages.md, whole. Then change nothing.

1. **The right column has only D6's lines, word for word,** without those D6 left out: with your yes, the agent writes the rest of the text above them, and the line on Guide for any AI just before them. D6's lines stay as they are.
2. **It has anything else,** one changed word included: the page is yours. Name it and leave it, and show you the text, so that you add what you want by hand.
3. The Home button and the menu, in the left column, don't change.

**Undo:** the agent takes out the lines it added, where they still read as it wrote them.

**Back to 0.25.0:** undone, since the lines describe 0.26.0: the ones that read as in guide-pages.md go, with the link to Guide for any AI, and D6's lines stay. A line you wrote or changed stays, and is named.

**Read back** (agent): the text is there once, its links open the pages named, and the left column is as it was.

## Part H · The new Home

A shorter Home ([0193](../../decisions/0193-a-shorter-notion-and-a-place-for-everything.md) §4): what is due today, what came in, and your work. **It is a new page, called New Home (Inicio nuevo). The Home you have stays as it is, whole:** its layout, its buttons, your shortcuts, your views and its title. Nothing in this part writes on it, moves anything out of it or hides it.

```text
Left                        Right
[the menu]                  [Quick capture] [New task] [New meeting]
Quick access                Today
  your open Areas             Today's tasks · Today's meetings
  + your own shortcuts      Inbox
                              What's in my inbox? · Meetings to check
                            Projects | Tasks
                            What your brain knows is in Knowledge.
```

**What isn't on it, and where it is.** The Home you have keeps all of it too:

| Not on New Home | Where it is |
|---|---|
| The areas after the tenth | below the ten, Notion's **Load more**; with Planning on, also in Plan |
| Documents, and your Favorites | with Documents on: Knowledge, in the tab Documents (Favorites, once D5 has put it there) |
| What your brain knows | with Reports on: the same tab. With Reports off, ask your agent in the chat |
| What came in | Knowledge, in the tab Came in, if you said yes to part D for that page. If not, only the Home you have |
| The calendar | Meetings, in the tab Calendar |
| First things first, How it works, Brain Data, Archive | the page Guide, if part D made it. If not, where you open them now |
| The buttons New project and Ask the brain | start a project in Projects; ask in the chat |

**A module that is off** leaves out only its own blocks. The rest of the page is the same:

| Off | New Home is without |
|---|---|
| Tasks | Today's tasks, the tab Tasks and the button New task |
| Reports, or Documents (which turns Reports off) | the last line, on What your brain knows: Knowledge has no view that shows it |
| Orgs | Client, in What's active? |
| Planning, Domains, Factories | nothing |

| English | Spanish |
|---|---|
| New Home | Inicio nuevo |
| Quick access · Areas | Acceso rápido · Áreas |
| For anything else, type @ here and pick the page. | Para cualquier otra cosa, escribe @ aquí y elige la página. |
| Quick capture · New task · New meeting | Captura rápida · Nueva tarea · Nueva reunión |
| Today · Today's tasks · Today's meetings | Hoy · Tareas de hoy · Reuniones de hoy |
| Inbox · What's in my inbox? · Meetings to check | Bandeja de entrada · ¿Qué hay en mi bandeja de entrada? · Reuniones por revisar |
| Projects · What's active? | Proyectos · ¿Qué proyectos están activos? |
| Tasks · Open tasks | Tareas · Tareas abiertas |
| **What your brain knows** is in Knowledge. | **Lo que sabe tu cerebro** está en Conocimiento. |

### H1 · What there is, and one yes (agent; reads only)

**Already done?** The agent looks for these, in this order, and the first that fits decides. "The record" is this migration's, and after a way back to 0.25.0 also the earlier one, which is in Git.

| What it finds | What it does |
|---|---|
| Your top page has the layout above, as in a copy of 0.26.0's template | There is one Home. Skip part H and say so |
| The record has the new page's id, and the page is there | Your yes stands: it asks nothing again. In a new record it first notes the page, with its id and H2's undo. Then it goes on at the first of H2, H3 and H4 that isn't done, whether the run stopped or the space came back from 0.25.0 |
| The record has the id and H2 isn't undone, but the page is in the trash or gone | You took it away. It says so and makes no other, unless you ask for part H: then the question below, and after a yes a new page, whose id is the one that counts from then on |
| The record has your no | Nothing, unless you ask for part H |
| No id anywhere, and there is a page called New Home | It holds nothing but blocks of the drawing, and H2 was planned: a run stopped before it noted the id. It notes it now and goes on as above. Otherwise it asks whether the page is yours or the one of this part |
| None of these, or H2 is undone | The question below |

1. **Which page is the Home you have:** the one with Home's views, such as What's in my inbox? (¿Qué hay en mi bandeja de entrada?), whatever it is called. Look at the top page first, then at each page called Home (Inicio) under it. Two have them: it is the top page, and the question names the other, which stays too. **None has them:** say so; the new page can still be made.
2. Read it, and keep in this step's record the links in its **Quick access** callout (**Domains** in an earlier space) and its views. The views that aren't ours are those `brain notion check` lists as yours with that page as `home`; what it calls missing there is the new layout, so leave that out. **In a space from before 0.20.0** it also lists views that an earlier release made: the agent says that it can't tell them from yours. They all stay.
3. Ask one question for the whole part, with the drawing above:
   > Shall I make a new, shorter Home beside the one you have? It would be the first page of your menu. The one you have stays exactly as it is. I would copy these shortcuts of yours to the new one: <the links that aren't an open Area; those are in its list>. These views of yours stay where they are: <the views>. Name any you want on the new one too. Three buttons are yours to make afterwards, by hand.
4. **A page of yours is already called New Home:** ask, in the same question, what name ours takes. **Your space has no menu:** say, in place of the menu, where the page will be (H4).

**You say no:** nothing of part H is done, and the Home you have goes on as before. The record keeps the answer, as this step, so no later run asks again; without a brain there is no record, and it would. Say "do part H of migration 0036" to be asked again, also after you deleted the page.

**Undo:** nothing to undo.

**Back to 0.25.0:** stays: it wrote nothing.

**Read back:** the question, and what you answered.

### H2 · The page (agent; or by hand)

**Already done?** The page of the record has every block of the drawing but the buttons, less those of a module that is off. Some of it there: go on with what isn't.

**The agent** needs a connection that can write views (Notion's hosted one). Without it, make the page by hand: a new page named New Home, then [Prompt 7a](../prompts/07a-home.md)'s two columns and [views-guide.md](../views-guide.md) §1's table, without the Start here callout and without the toggle System. It has no id in a record then, so a later run asks whether the page is this part's.

1. **Make the page.** With the database **Spaces** (**Espacios**): a row, Section Work (Trabajo), Order 5, by [menu.md](../../brain/brain-connect-notion/references/menu.md)'s "Add a Space", with **Hidden (Oculto) ticked until H4**. The first page of Work has an Order of 5 or less, since you changed it: take a lower number than that one's. Without the database: a page under the top page, at full width. Notion then shows a line with its name at the end of the top page, as it does for any page under another; nothing else there changes. **Record its id at once,** in the step's undo, before anything goes on it.
2. **Its left column** starts with a menu box of its own, as on any page you add: a link to the top page, a divider, and the view Menu. The link opens your top page, which is the Home you have, or holds it. With a menu of links, or with none, the box holds plain links to your pages, never a synced copy: Notion removes every copy of an original with more than 10.
3. **Its views,** each made on the page and then moved to its place in the page's text, as menu.md's "Build the menu box on a page" does. The names are the table's above, each with its database title hidden:

   | Where | View | Database, layout | Filter | Sort | Show |
   |---|---|---|---|---|---|
   | Quick access | Areas | Areas, list, 10 rows | Archived is unchecked | Name | Name |
   | Today | Today's tasks | Tasks, list | (Status is To Do and Due is on or before today) or Status is Doing or To review | Due, earliest first | Name, Project, Due, Status |
   | Today | Today's meetings | Meetings, list | Date is today | Date, earliest first | Name, Date, Project |
   | Inbox | What's in my inbox? | Inbox, list | Brain Status is New or Ready | Created, oldest first | Name, Kind, Brain Status |
   | Inbox | Meetings to check | Meetings, list | Brain Status is New and Date is on or before today | Date, newest first | Name, Date, Project |
   | the tab Projects | What's active? | Projects, gallery, small cards | Status is Active and Archived is unchecked | Priority, then Name | Name, Countdown, Client, Task Progress |
   | the tab Tasks | Open tasks | Tasks, list | Status is not Done and is not Won't Do | Due, earliest first | Name, Status, Project, Due |

   In a Spanish space, each field and option by the name the database has, as the agent reads it. A field your space doesn't have isn't shown. Tasks is off: leave out Today's tasks and the tab Tasks. Your own tasks database: the same views on it, with the statuses you mapped. No To review in Status (A2 wasn't done): leave it out of the filter.
4. **Its texts:** the headings, the line under the list of Areas, the shortcuts H1 agreed, each under that line, and the last line, with Knowledge as a link to that page. **Write the last line only when Knowledge shows the view Which reports do I have?** (¿Qué reportes tengo?), where What your brain knows is. Without it the line would lead nowhere. In the place of the buttons, one line: "Your three buttons go here." («Aquí van tus tres botones.»)
5. **A view of yours that you named** is made below the tabs, with the settings H1 read. The one you have stays where it is.

**Notion refuses to move a view, or the read back is wrong:** the agent tries no other way and never confirms a call that would delete something. The views stay at the end of the page, in the drawing's order, and you drag each to its place, or leave them. If only the tabs are refused, the two views stand one below the other. Moving a view into a tab and a column this way worked on the test space on 2027-01-01, in English; it hasn't been tried in Spanish.

**Undo:** the agent moves this page to the trash, by the id in its record, and only while you added nothing to it: otherwise it asks, or hides it. What the views showed stays: it lives in its databases. The Home you have was never touched.

**Back to 0.25.0:** stays: 0.25.0 reads no page of this kind, and H4's step takes it out of the menu.

**Read back** (agent): the page has each block of the drawing once, in its place, but the buttons; each view has the filter of the table and shows the rows that filter gives; the Home you have reads word for word as in H1, or with one line more, the new page's, when it is your top page and there is no database Spaces.

### H3 · Its three buttons (you)

**Already done?** New Home has the three, in one row. Then change nothing.

Notion lets no program make a button. On New Home, at the line "Your three buttons go here.":

1. Type `/button` (`/botón`), press Enter, and give it the first name below. **Add action** → **Add page to…** → the database, then each property of the table with its value. Turn on **Open page after creation**. **Done.**

   | Button | Add page to | Set |
   |---|---|---|
   | Quick capture | Inbox | Kind: Capture. Brain Status: Ready |
   | New task | Tasks | Kind: Task. Nothing else |
   | New meeting | Meetings | Date: today |

2. The same for the other two. Then drag the second and the third beside the first, so that they stand in one row, and delete the line.

Tasks is off: no New task. Your own tasks database: add the page to it, and set the Kind you mapped, or nothing. **Perhaps quicker, and not tried yet:** on the Home you have, open the ⋮⋮ beside one of these buttons, choose **Copy**, and paste it on New Home; then click it once and look at the row it makes.

**No time for it now?** Go on with H4: the page works without them. The record has this step from the moment H2 is done, as an optional one, and you may leave it. Say "do part H of migration 0036" when you want them.

**Undo:** delete the three buttons on New Home.

**Back to 0.25.0:** stays: they make the rows the earlier buttons make.

**Read back** (you): click each once. A capture has Kind Capture and Brain Status Ready; a task, Kind Task and Status To Do; a meeting, today's date. Delete the three rows.

### H4 · The menu shows it (agent; or by hand)

**Already done?** New Home is the first page of the menu, or this step was done, not undone, and you moved or hid the page since: that is your choice. Then change nothing. **A run that stopped before this step, or a way back to 0.25.0, left it out of the menu:** do it now.

- **With the database Spaces:** untick **Hidden** on its row. Every page's menu shows it at once.
- **With a menu of links:** add a link to it as the first line of the box you have. It is one synced block, so once is enough. **The one place where the Home you have shows something new is its menu,** which is every page's.
- **With no menu at all:** write nothing. The page is in Notion's sidebar under your top page, and its line is at the end of that page. Star it (☆) to have it in your Favorites.
- **You take the database Spaces later** (0035's part C): New Home goes in as a row, Section Work, Order 5.

**Undo:** tick Hidden again, or take out that link.

**Back to 0.25.0:** undone. The page stays, out of the menu, and the Home you have, which was never hidden, is the only one again. When you come forward, H1 finds the page and this step shows it again.

**Read back** (agent): the menu shows New Home first, then Tasks, and every other page where it was.

### H5 · The Home buttons of your pages (you, only if you like)

The **Home** button at the top of each Space goes on opening the Home you have, since no program can change a button. New Home is in the menu right below it, so nothing depends on this step. To make a button open New Home: point at it → its ⚙️ → the action **Open page** → choose **New Home** → **Done**. One page at a time: up to eight, Archive included. It is one optional step of the record, added when H4 is done.

**Already done?** You left them, or each one you wanted opens New Home.

**Undo:** choose the page it opened before.

**Back to 0.25.0:** stays: a button you changed goes on opening New Home, which is still there. Choose the earlier page yourself, if you want.

**Read back** (you): click each button you changed.

## The last steps

### L1 · The same rows in every view (agent; reads only)

Count again what A1 and D1 counted. **Every view shows the rows it showed,** Today included and wherever part D put it. For a tab that went with no view in its place, each row it showed is in the view D3 or D4 names, or on its goal's page. And the tasks per Status and per Who does it are the same. The tasks with no status that A2 gave To Do are counted there. A count that differs is named, with the tasks, before anything else is done: a task that changed meanwhile explains it, or the step that caused it is undone.

**Where new tasks start, looked at once more,** whatever the record says, also after a cut or an earlier run: the agent reads `default_option` of Tasks · Status again. It is a status that Today doesn't show, and the record doesn't hold your words that you want it: "A2 · the default" is planned again, or added, and the migration stays open until it is read as right. Part A was skipped: nothing to look at.

**Undo:** nothing to undo.

**Back to 0.25.0:** stays: it wrote nothing.

**Read back:** the two tables side by side, in one reply.

### L2 · Template version (by hand, or the agent)

**Already done?** The line on your top page (in the System callout, or at the foot in a copy of 0.26.0's template) reads `Template version: 0036`, or your space has no such line. Otherwise, once F1 is settled and after the parts above, with no needed step by hand still planned and L1's look at the default passed, if it reads a lower number, change it to `Template version: 0036`, as inline code or plain text. The agent may write it with your yes: it rewrites only that line's text, keeping its block. With a brain, the connect step records it (`notion.template_version`, spec/setup.md §9).

**Undo:** the agent, or you, sets the line back to the number it read before (the step's record keeps it).

**Back to 0.25.0:** undone, last of all: the line on the page, and `notion.template_version`, read what the record's `from` says, or `0035` when `from` is this migration or unknown.

**Read back** (agent): the top page's text holds the line `Template version: 0036` once.

## What this migration doesn't do

- **It doesn't delete your Notion Brain Assistant,** and changes no skill page of yours.
- **It changes no guide page of yours,** and it can't make an AI follow the guide.
- **It takes in no document without your yes,** and passes over none that waits.
- **It deletes no field, option, page or row.** Fields that are used less are folded, not removed; Sort and Archive are hidden from the menu, not removed. The tabs it takes away are D1's list, and only after your yes.
- **It touches no page, tab or view you added,** and no filter, sort or name of a view that you changed: the change goes with the view.
- **It changes nothing on the Home you have.** Part H makes a page beside it, and makes none after a no.
- **It changes no button.** Notion lets no program make, read or change one.
- **It sets no task to To review, and gives none a Process or an AI.**
- **It touches no tasks database of your own.** `brain-connect-notion` offers each change there.

## Verify

Three kinds: *(API)* the agent reads it back; *(you)* only you can see it, and the agent never ticks it from what it read; *(with a brain)* it needs a connected brain. An item about something your space doesn't have, or about a step you left as it was, holds when the agent named it and nothing there changed.

First:
- [ ] *(with a brain)* Before anything else ran, `brain sync waiting` ended with 0. Each page it had named is taken in or was left by your answer, and its text in Notion is what it was.

Part A:
- [ ] *(API)* Tasks · Status holds To review in the same group as Doing, once.
- [ ] *(API)* Every option Status had before keeps its id, name, colour and group, one added by hand included; the default the API gives is the one it gave before, `null` included, or another that Today shows, or one you said in words that you want; no task lost its status, and one that had none has To Do.
- [ ] *(API)* On a Tasks table made from the published template, in English and in Spanish, the same two items hold, or the step by hand was needed: write down which, and the group's name as the database gives it.
- [ ] *(you)* A new task in Tasks gets a status that Today shows, To Do as in a space as we ship it, or the one you said in words that you want.
- [ ] *(you)* A task set to To review, with no Due, shows in Today, and in no other tab of Tasks. Set it back.
- [ ] *(you)* The same task, placed in a project and its area, shows in the view Open of both pages, and so it does on a page made new from each template. One with no view Open was named in A4.
- [ ] *(with a brain)* Each connected folder on the default Tasks has `review` on To review.

Part B:
- [ ] *(API)* Tasks · Who does it is a select whose option AI has the id Brain had; there is no Agent and no option Brain; the tasks with AI are the ones that had Brain. Or, by B1's table: the field was added, with AI and no task in it; your field of another name is as it was; or you didn't want the new names, and Agent and Brain are as they were.
- [ ] *(API)* Tasks · Process is a one-way relation to Skills, and Inbox · Date is a date; both are empty, where this migration added them. With no Skills database, or one the connection can't see, there is no Process, and B2 named it.
- [ ] *(API)* The description of Who does it says AI and not Brain, or its step by hand is named.
- [ ] *(you)* The tab For the brain (For AI after part D) shows the tasks it showed. There was none: For AI is there after a yes in D1, with the tasks whose Who does it is AI, or it isn't after a no.
- [ ] *(with a brain)* `brain config get notion.tasks.properties.agent` reads `"Who does it"`, or `"Quién la hace"`; or the name of your own field, or Agent (Agente), where B1 left it.

Part C:
- [ ] *(you)* One page of each database shows the fields of C1's table first, and More closed below them. A field you added is still there.
- [ ] *(you)* An area and a project show no Workflow, Work type, Logging level or Log artifacts, and a Factory shows its Workflow. *(API)* As many areas and projects have each of the four filled in as before.

Part D:
- [ ] *(API)* Tasks, Projects, Meetings, Plan and Knowledge have the tabs of part D's table, in that order, less the ones you said no to in D1, and any tab of yours; in English and in Spanish. The tabs that leave are gone once you deleted them, and one you kept is there, whole. No view is there twice: one What has no date?, one What could I do someday?, one What's waiting for the catch-up?.
- [ ] *(API)* A tab, a view with another filter, and a page in the menu that were added before the run are there after it, unchanged.
- [ ] *(you)* A task with no date and one set to Someday are in Next; a meeting set to Ready is in To check; a meeting of next week is in Calendar; a project with no area is in Active.
- [ ] *(API)* Skills shows a row per skill, and the Skills database has the parent it had. Guide's links open First things first, How it works, Everyday guide, Brain Data and Archive, or those of them the space has.
- [ ] *(API)* Sort is hidden, or out of the box of links (or you have D8 by hand), and not in the trash; it starts with D7's text, with its tabs below. A link to it opens it.

Part E:
- [ ] *(API)* The skills check says `same` for the six pages, or names them as yours; each page it called `yours` or `retired` has the text it had, in English and in Spanish.
- [ ] *(you)* A capture and a Document show none of the four buttons, and Keep is there.
- [ ] *(API)* Start here, System and First things first name no Notion Brain Assistant, but in words you kept; no line of the top page or of Home says "buttons and Notion AI prompts".
- [ ] *(you)* In your Claude or ChatGPT app: "Today: follow the page Today in Skills, in my Notion." It lists what is due and changes nothing.

Part G:
- [ ] *(API)* Guide for any AI has the product's text, in English and in Spanish, and each of its links opens this space's own page. One that was there with other words is unchanged, and was named.
- [ ] *(API)* Guide says what your AI does and won't do, with its links below. A Guide you had changed is unchanged, and was named.
- [ ] *(you)* In your Claude or ChatGPT app, with the new text pasted: "Save this for my brain: the hall has no power on Mondays." It shows you the row and waits for your yes.

Part H:
- [ ] *(API)* After a yes: New Home has the drawing's blocks and views, in English and in Spanish, and the Home that was there reads as before the run, a shortcut and a view added by hand included.
- [ ] *(API)* After a no: no page was made, and nothing on any page changed. A second run asks nothing.
- [ ] *(API)* A run stopped after H2, and a space that went back to 0.25.0 and came forward: the next run asks nothing, makes no second page, and puts New Home back in the menu.
- [ ] *(API)* With Reports off, New Home has no line on What your brain knows, and with Tasks off nothing on tasks.
- [ ] *(you)* New Home is the first page of the menu. A task set to To review with no Due shows in Today's tasks; a To Do task due next week shows in Open tasks only; a new Area shows in Quick access by itself.
- [ ] *(you)* The three buttons make a capture (Ready), a task (To Do) and a meeting (today).
- [ ] *(you)* On a phone, New Home shows the menu and the areas, then Today.

The last steps:
- [ ] *(with a brain)* Each step by hand is in the record once, and you were given each once in the whole list, the needed ones first.
- [ ] *(API)* The rows of each view, counted in A1 and in L1, are the same.
- [ ] *(API)* `brain notion check` on a fresh snapshot finds no difference that wasn't there before, in English and in Spanish, with New Home as `home`, or no `home` after a no (the skill's [check.md](../../.agents/skills/brain-connect-notion/references/check.md)).
- [ ] *(API)* The top page's text holds `Template version: 0036`, read through its callouts and columns.
- [ ] *(with a brain)* `brain config get notion.template_version` reads `"0036"`, and `brain upgrade` names no Notion migration.
