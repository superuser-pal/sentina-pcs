# Work in a Factory

spec/connected-workflows.md §3.5, §8.4, §15 (decision 0113). A **Factory** is a working folder with a row in Notion's Factories database: a linked repo, or any other folder connected to the brain. What the user wants next there is a Task whose **Factory** relation names it, written by hand. The folder's detailed plan stays in the folder: no plan item becomes a task, and no plan item's status is synced, either way. The CLI refuses both.

**In a Spanish space** (`notion.language` is `es`), the names here are the English ones: every query and write takes the space's own, from `names` in `brain sync properties` (for Tasks, the mapped ones).

Everything in folder-work.md section 4 holds in a Factory, with these differences. The overview is in overview.md, and notion.md has the snapshot and the operations. A skill named here that this folder doesn't have (brain-connect-notion, brain-sync) is read in the brain's own `.agents/skills/` (every command's reply gives the brain's path, `brain`).

**A plan in task sections** (the factory starter's `TASKS.md`, task-sections.md): a task you take (step 6) and a request with no task (step 8) get their section there before work starts, as the folder's AGENTS.md says, and at the close (step 12), before the overview, a section still open gets its Stopped line. The section's status is the repo's and the item's is Notion's: neither is copied to the other, and no section becomes a task.

## A session

**Start**
1. **A move or a connection that was cut** (this folder's `AGENTS.md` has no paragraph "This folder is the Factory …"): do step 7 of "The move", below, first. Then read the row: its **Workflow** decides between this and step 4. Connected: read the Factory's tasks through the MCP, and run `brain workflow reconcile <wf> --input <snapshot> --start` (notion.md). Ask the Needs you batch and run `ops`, as in any run. `open_tasks` in the reply is the list to choose from, in its order: Doing first, then To Do. A plain task, one nobody has taken, is the user's: change nothing on it.
2. **No request from the user:** list `open_tasks` by title, each with who has it when it is claimed or `elsewhere` ("taken from another clone of the brain"), and ask which one, **before you plan anything**. With none open, say so and ask what to do.
3. **A direct request** ("make the login faster"): compare it with `open_tasks`, and stop only if one might be it: "This looks like your task *Speed up login*. Is it that one?" Name several in the one question. A yes: that task. A no, or no match: do the request.
4. **Paused** (Workflow is Standard or empty on the row, or the row is archived): say once that this Factory is paused and how to resume (**Workflow: Connected** on its row). When the record still says `connected`, `echo '{ "state": "paused" }' | brain workflow set <wf> --rev <n> --input -`. Read and change no task, reconcile nothing, write no overview, and work from the user's request.

**"What's the status of this work?", "what's left?"** («¿cómo va este trabajo?», «¿qué falta?»): answer from the folder, writing nothing: `brain factory read <fac>` (with issues as overview.md, step 1, says) for the plan's open items and its percentage, and `open_tasks` for the tasks. No plan line becomes a task.

**A task of the user's**
5. **Agree how, in the session.** When the task's **Process** (`Proceso`) names a page of Skills, read [tasks-for-the-brain.md](tasks-for-the-brain.md), "A task that names a process", in the brain's own skills, and do what it says: an approved one that hasn't changed leaves no plan to agree, and step 6 takes `process` in place of `approve`. Otherwise propose how you would do it: its scope, and the points that make it done. Build only after the user's yes to exactly that. A yes that asks for a change is not the agreement: show the changed how and ask again. The agreement is the user's, here in the session; Notion gets no step for it.
6. **Take it,** in one command, then claim it (folder-work.md step 4). Say it is saved only after both returned:

   ```json
   { "title": "Speed up login", "scope": "Cache the session lookup; no change to the login page.",
     "acceptance": [ { "text": "login under 300 ms at the 95th percentile", "met_at": null, "evidence": null } ],
     "approve": true, "status": "in_progress",
     "task": { "page": "<task page id>", "title": "Speed up login", "status": "To Do", "brain_id": null } }
   ```

   `brain workflow item put <wf> --input <file>`, with no `id` and no `--rev`. `task` is the task as you just read it from Notion, and `title` is its title, unchanged. `TASK_TAKEN`: tell the user who holds it (`holder`; with `item: null`, it was taken from another clone of the brain), and ask for another. With a `status` in the details, the task is in Doing or further with no record here: someone started it, a chat app or the user. Say so, leave it, and only when the user says to take it over run the command again with `"take_over": true`. Then reconcile again (no `--start`) and run its `ops`: they send the Brain ID and Doing. The overview waits for the close (step 12). A task you discussed and didn't agree on stays plain: write nothing.
7. **A task with an item already** (`item` in `open_tasks`): claim it, show its saved scope and points, and go on from them, or agree a changed how, recorded with `item put` and `"approve": true`. `item put` with `{ "id", "status": "in_progress", "task": <the task as you just read it> }` sets it back to Doing when it isn't, then reconcile.

**A request with no task**
8. Do it, the folder's way. Make no record and no task before the close.

**The close** (the end of the work, or the user says so)
9. **Work that had no task:** offer a task for it, with the title it would have, so the Factory shows it. On a yes, one `item put` (no `id`) with `"approve": true`, and with `"status": "done"` and `"accepted": { "statement": "<their words>" }` when the user accepts it as done, else its own status; its Notion task comes from the next reconcile's `create_task`. On a no, pass it to the overview (`done`, or `building_now`).
10. **Follow-up work you found,** and what the session settled without being asked for ([folder-places.md](folder-places.md), "When"): offer them in one question, each with its title and where it goes. On a yes to a follow-up, `brain sync tasks --direct --input <file>` with `{ "items": [ { "title": "…", "factory": "<fac id>", "projects": ["<prj id>"] } ] }`, `projects` only when the Factory has exactly one, leaving out any title an open task of the Factory already has, then create each returned page through the MCP in its `database_id` with its `properties` (leave out `pending_relations`). A plain To Do task: nothing is recorded, no `sync record`. With Tasks' Factory property unmapped (`INPUT_INVALID`), say so and list the titles in the report.
11. **Statuses** of the tasks this session took: through their items and operations only. Finished work goes to `review`, a merged PR's too; Done only on the user's words (folder-work.md step 6). Never past the user's value: Done set in Notion wins with no question, and is recorded as their acceptance.
12. Release the claims of items you stop working on, reconcile again, run the `ops`, then write **the overview** (overview.md), once per session and only here, after the offers and the statuses, and report (folder-work.md section 6), naming the Needs you and what isn't in Notion yet.

**Notion unreachable:** say so, and work from the user's request, or from a taken task's saved record when the user names it. Write records only: no task listed or taken, none created, no overview. The next run reconciles.

**Factories turned off** (`MODULE_OFF` from reconcile): say once that Factories is off in this brain, and work locally as when paused. Turning it on again resumes it.

## Connect a folder

Nothing connects by itself. Linking a repo offers it, in the link's own message (brain-repos); asking to connect any other folder ("connect this work to Notion") asks here one question, answered yes or no:

```text
Connect workshop-kit? It becomes a Factory in the Area Training, and this turns on Factories in Notion: a row for each connected folder, with your tasks for it and an overview of what is being built.
Sessions here start from the tasks you write for it. Level: Tasks only. Work type: General. Statuses: To Do, Doing, To review, Waiting On, Done, Won't Do. Plan: PLAN.md. It writes .brain-workflow.json, .brain, a block in AGENTS.md and the brain skills here.
(yes / no)
```

- **With Factories on** (`modules.factories` in `brain status`), its first line ends "in the Area Training." Off, whether it was never asked about, declined or turned off: as above, and the yes turns it on.
- **A no writes nothing:** no module, no record, nothing here. Offer no Project or Area in its place, and ask again only when the user asks to connect. The folder keeps its own tracker (folder-work.md section 2).
- **The brain's own folder is never a Factory.**

**Find, or ask in the same message** (setup.md, section 1): the Area and, if it serves any, the Projects (a linked repo's come from its kit: never ask them); for a plain folder its **plan files**, the files that say what the plan is and hold its checklist, named by the user or confirmed from what the folder has (no other file there is read for the overview); the work type, the level and the status mapping.

**It needs** what setup.md section 2 says, plus the Factories module and `notion.tasks.properties.factory`. With the module off, the yes begins with `brain modules on factories`, the Notion steps of `<product.path>/notion/modules/factories.md` and the rows' publish, as brain-connect-notion's "The Factories module" says. On a Tasks database the user mapped, the Factory property may be missing: ask "Add a Factory property to your tasks database?" (the user adds the relation by hand, or you through the MCP after the yes), then `brain config set notion.tasks.properties.factory '"Factory"'`. A no leaves the row and its overview, and no work can be connected to it.

**On the yes, in this order.** Before step 1, read `<brain path>/.agents/write-path.md`. Commit what each step writes in the brain before the next one (`workflow` commands refuse a dirty tree). A step that fails stops the rest; the next setup finds what exists (the entry in `factory list` by its folder, the row by its Brain ID, the pointer) and does only what is missing.
1. For a folder that isn't a linked repo: `brain factory add --path <path> --name <name> --area <area id>`, with `--project <id>` and `--plan <file>` for each. `FACTORY_EXISTS` names the Factory that has the folder: go on with that one.
2. **Its row:** look its Brain ID up in the Factories database (the trash too), then publish it behind a current pull (brain-sync references/publishing.md): `brain sync render --ids <fac> --plan <plan.json>`, the MCP (with the default template: brain-sync's references/writes.md), `brain sync record`.
3. On the row, set `Workflow` = Connected through the MCP, and read it back.
4. `brain workflow new`, as setup.md section 3 says, with `"destination": { "factory": "<fac id>" }`; for a linked repo also `"folder": { "repo": "<name>" }`.
5. `brain link <folder> --area <area>` (`--repo-name <name>` for a linked repo; `--project <id>` only when it has exactly one). It writes the link back with the Factory paragraph. Tell the user to commit what it wrote when the folder is a Git repo. Failing alone, it leaves a connected Factory without the paragraph: say so.
6. Its first overview (overview.md).

**Refusals:** `DESTINATION_TAKEN` (this Factory has an open workflow: continue there), `INPUT_INVALID` at `/folder_path` (not the Factory's folder), `MODULE_OFF` and `BRAIN_CONFIG_INVALID` (what it needs, above).

**In Codex,** the sandbox may refuse writes outside the working folder, and the brain is outside it: the user approves the command, or runs Codex with full access (a writable root keeps its `.git` read-only, so the brain's commits still fail). A refused write is reported as not saved, never as done.

## Work not moved yet

Work connected before 0.26.0 to a Project or an Area (`destination.project` or `destination.area`) stays readable there, and nothing new is written under it until it moves to this folder's Factory (0192 §3).

**Say why, once in this session and not again,** the first time you meet it here: "Connected folders are Factories now, and this one's work is still tied to the Project Acme website. It is as you left it. To go on with it in Notion, say \"move acme-api's work to its Factory\"." Say no more about it: work in the folder's own tracker (folder-work.md section 2).

**What you may do with it,** and no other write, adoption included (`WORK_NOT_MOVED`, which writes nothing):
- **Read it:** `show`, `find`, `render`, `summary`, `publish-history`.
- **Bring back what an AI already finished on it,** so nothing done is lost: on an item it has, `item put` with `progress_add`, `acceptance` (every `text` unchanged, `met_at` and `evidence` filled in), `links`, and `status` `review`, or `done` with the user's words; `artifact put` for a file made for one of its items, or the user's approval of one it has; `item claim … --release`. It reaches Notion after the move.
- **Move it, or end it** (folder-work.md section 5), on the user's yes.

**The move.** When the user says the words, or wants to go on with this work in Notion:

**First read the old page's four settings** (Workflow, Work type, Logging level, Log artifacts; `Flujo de trabajo`, `Tipo de trabajo`, `Nivel de registro`, `Qué registrar`; a hidden field is still read): what the user set there since the last session is in no record. Workflow Connected is `connected`; Standard or empty, `paused`. Levels: Tasks only `tasks_only`, Tasks + final outputs `tasks_and_finals`, Full durable record `full`, Custom `custom`, with Log artifacts as `custom`: `brief`, `plan`, `specification`, `decision`, `final`. Work type: `software` or `general`. A field that is empty (but Workflow), removed or unreadable: what the record has. Nothing else ever reads them.

**Then ask, in one question:** "Move acme-api's work to its Factory, in the Area Clients? Its tasks, their progress and its documents stay as they are, and each task also shows under the Factory. Level: Tasks only. It writes .brain, a block in AGENTS.md and the brain skills in the folder. (yes / no)" When the page says Standard, add "It stays paused." With Factories off, add that this turns it on, as in "Connect a folder". A no, or no answer: change nothing.

On the yes, in this order; before each step look at what is there, so a move that was cut is run again from the top and doubles nothing. Commit what each step writes in the brain before the next one.
1. **The module,** when it is off ("It needs", above).
2. **The Factory and its row:** steps 1 and 2 of "Connect a folder", with the Area the work is tied to (a Project's own Area; ask when it has none) and, for a Project, `--project <id>`. An entry and a row that are there already are used.
3. **Each item's task page** (`item.notion.page` in `brain workflow show <wf>`): read it just before, and set its Factory relation to the row only while it is empty. Change nothing else on it. One that names another Factory is the user's: leave it and say so. Pass over an item with no page and a page in the trash.
4. **The old page:** remove its **Workflow** toggle (`Flujo de trabajo` when `brain.json` has `notion.language: "es"`), heading and children. Leave its Workflow, Work type, Logging level and Log artifacts as they are.
5. **On the row,** `Workflow` = what the old page says: Connected, or Standard, and then it stays paused.
6. **The record, last:** `echo '{ "destination": { "factory": "<fac id>" }, "state": "connected", "settings": { "work_type": "software", "logging": "tasks_only", "custom": [] } }' | brain workflow set <wf> --rev <n> --input -`, with the `state` and `settings` you read. When its `status_map` has `review` on the option of `in_progress`, on the default Tasks database, and Status has To review (`Por revisar`), send `status_map` too, as it is but for `review`; with no such option, leave the map out. Items, progress, approvals, claims, artifacts and operations keep their ids, so an AI that holds a task goes on with it.
7. **What is missing of these:** `brain link` (step 5 of "Connect a folder"), when this folder's `AGENTS.md` has no paragraph "This folder is the Factory …". **Work that stays paused ends here:** no reconcile and no overview until the user resumes it. Connected: reconcile (notion.md) and run its `ops`, which takes in what the user changed in Notion meanwhile; then the first overview, when `factory list` gives the Factory none.

**Cut after step 6,** the record already names the Factory: a session that finds it so, with the paragraph missing, or the first overview while the row says Connected, goes on at step 7 before anything else, with no new question. A paused Factory with no overview lacks nothing. Never run step 6 twice.

`INPUT_INVALID` at `/destination`: the folder isn't this Factory's; a move runs in a session on the computer that has the folder. Work connected in the brain's own folder is ended, not moved. Nothing moves back.

## Change a setting, pause, end

- **Work type and level:** the user says so in a session ("log the plans too"). Show the change, then `workflow set` with `{ "settings": { "logging": "full" } }`. Future work only.
- **Pause or resume:** the user's, with Workflow on the row. The first session after they resume it reconciles, and writes the first overview when there is none.
- **End** (folder-work.md section 5's steps and yes): the row's `Workflow` is set to Standard. A linked repo's row stays, because its folder is still linked. A plain folder's row is archived by the same command: publish it behind a current pull, as above (`brain sync render --ids <fac> --plan <plan.json>`, MCP, `brain sync record`), and say that its tasks and last overview stay. The folder's paragraph goes with `brain link <folder>` run again, when the user wants it.
