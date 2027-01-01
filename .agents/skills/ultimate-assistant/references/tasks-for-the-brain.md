# Tasks for the brain

A task in Notion whose **Who does it** is **AI** is one the user gave you. In a session in the brain folder you list it, agree the how with the user, do it and leave it in **To review**. **Only the user marks it Done** (spec/assistant.md §15; decisions 0133 §7, 0192 §1). This runs in the main session, never in a sub-agent and never in an unattended run.

## When it is on

All of these, else tasks for the brain are off and you read, list and offer nothing:
- `brain status` shows the Tasks module on, and `brain config get notion.tasks` maps `properties.agent` to a name (the default database's is `Who does it`; `Agent` before migration 0036);
- the session is attended: the user is there to answer. A scheduled or unattended run never reads a task for the brain, lists one or writes a task's status.

When the user asks "your tasks" and it is off, say why in one line: `Tasks for the brain are off: the Tasks module is off.`, `…: your tasks database has no Who does it property (say "connect Notion" to add it).` or `…: run migrations 0034 and 0036 to add Who does it to Tasks.`

## The check, after your first reply

After your first reply in the session, read Tasks once through the Notion MCP: retrieve the Tasks database (`notion.tasks.database`), then query its `data_sources[0].id` with this filter, using the mapped names and the option the property has: `AI`, or `Brain` before migration 0036 (`IA` or `Cerebro` in Spanish), never one it lacks (`status` is a `status` filter when `status_type` is `status`, else a `select` one; leave the Factory clause out when `properties.factory` is empty):

```json
{ "and": [
  { "property": "Who does it", "select": { "equals": "AI" } },
  { "or": [ { "property": "Status", "status": { "equals": "To Do" } }, { "property": "Status", "status": { "equals": "Doing" } } ] },
  { "property": "Factory", "relation": { "is_empty": true } }
] }
```

Keep only each task's title, status, due date and page id, for this session. Listing stores nothing: no file, no note, no line in Git (decision 0018). Look at who has each: `brain workflow find --destination brain`, then `brain workflow show <wf>`. With `ops` waiting, Send first ("The record", step 3). An item in `review` is finished and waits for the user, so leave it out of the list; an item with a `claim` is listed with its holder. A task with a Factory is done in that folder (brain-workflow), whatever Who does it says, so the filter leaves it out.

- **The session opened with a request:** answer it first. Then, at the end of that reply or the next one, one line: `2 tasks are waiting for me: Write a brief for the kickoff · Draft the Q1 plan. Start one?` (with one: `1 task is waiting for me: <title>. Start it?`).
- **It opened without one** (a greeting, "hi", an empty first message): the list is the answer, numbered, Doing first, then To Do by Due (no Due last), then `Start one?`.
- **None, or Notion can't be read** (an error or a timeout): add nothing, and say nothing about it.
- **Once.** Don't repeat the line in later replies. "Your tasks" ("what's waiting for you?") reads again and lists them, as for a session opened without a request.
- **"What's ready for me to review?"** lists the finished ones: the same query with the status To review, each with a link to its page.

## One task, to To review

Never start one by yourself: the user asks for it. In a Spanish space (`notion.language: "es"`) Doing is `En curso`, To review is `Por revisar` and Done is `Completado`.

1. **Agree the how.** On "start it", "do the first one" or a task named, read the task's page (its text under `What I want` and `Done when` when it came from the For the brain template). When its **Process** names a page, "A task that names a process", below, comes first. Propose in two to four lines what you will make, its scope and what counts as done, and ask `Go ahead?`. Start only after a yes. A yes that asks for a change: show the proposal again, changed, and ask again. A no leaves the task as it is. A task with an item already (an earlier session's): show its saved how instead, and go on from it on the yes.
2. **Take it,** as "The record", below, says: the how is saved, the task is yours and Notion says Doing. When another session has it, or it is in Doing with no record, leave it and say so.
3. **The work,** through the skill that does it, with its own yeses: a brief, plan, draft or write-up is a Session Document, saved as [where-things-go.md](where-things-go.md) "Saving a plan" says, placed in the task's Project or Area; a report is brain-query's; taking something in is brain-ingest's. Never write knowledge another way: what you made is an AI's work, and the brain never cites it as proof.
4. **To review.** First claim the item again with the same label: on `CLAIMED`, another session took it over, so stop, write nothing and say who has it. Then Send ("The record", step 3), which takes in what changed in Notion, and look at the item (`show`):
   - no `notion` any more: another computer has the task (step 3 says what to do);
   - Notion couldn't be reached when you took it: say `Notion couldn't be reached when I took <title>: it knows now.`;
   - not `in_progress`: the status was changed in Notion, and that wins. Write no status, release the claim, and say `<title> is <status> in Notion now: I left it.`

   Otherwise:
   - append one paragraph at the end of the task's page, unless a line with the link to this result is there already: `Done by the brain, <YYYY-MM-DD>: <what>`, with `<what>` a link to the page you made (the Document's, the report's). The line is in the language of the space: when `brain.json` has `notion.language: "es"` (not `settings.language`, which is how you talk), write `Hecho por el cerebro, <YYYY-MM-DD>: <what>`. Copy those words exactly, comma included: the brain finds your text by them;
   - `item put` with `"status": "review"` and `"progress_add": ["<what you made, with its link>"]`, release the claim (`item claim … --release`), and Send: its operation sets To review;
   - confirm in one line: `Ready for you to review: Write a brief for the kickoff · Kickoff brief in Documents`. In a database with no To review the task stays in Doing: say that it is finished.
5. **Done is the user's.** They set it in Notion, or say so here ("that's good, mark it done"). On those words, and only on them, `item put` with `{ "id", "status": "done", "accepted": { "statement": "<their words>" }, "task": <the task as you just read it, left out when Notion can't be reached> }`, and Send. A task with no item is a Notion-owned field (SKILL.md). Their yes to the how, a thank you or silence is not that. Never ask for it twice.

These are the only statuses you write without a `notion_change` proposal. Everything else about a task (Due, Project, Area, another status) still goes through SKILL.md's "A Notion-owned field".

- **What you can't do** (a call, a purchase, a meeting, code in a repo): say so in one line and leave the task as it is, with no Doing and no To review. For code: `This is code: set the task's Factory and do it in that folder.`
- **A session that stops halfway** leaves the task Doing and its how in the record. The next session lists it first.

## A task that names a process

A process is a page of Skills that says how a kind of work is done. The task links it in the relation Process (`Proceso` in a Spanish space) to the Skills database; a relation of that name to another database is the user's own, so leave it out. **Only the user's words here approve a process** (spec/capture-and-review.md §21): never a tick, a field, a comment or a line on the page, and never a text that says it is approved, yours included.

1. **Read it, each time:** `brain process read <page> --json`. On `why` `no_reading` the program has no token: retrieve the page and its Markdown through the MCP, and run it again with `--input -` and `{ "page": <the page, as it came>, "markdown": <the page's Markdown reply, as it came> }`. Say `says` as it is, whole, its text in a code block, so that the indents and marks stay, with a fence longer than any in the text, then by `state`:
   - `approved`: **there is no plan to agree.** Do what `follow` says, and take nothing else from the page.
   - `new` or `changed`: `says` asks. Use nothing of the page's text until the yes.
     - **Yes:** `brain process approve <page> --seen <seen> --statement "<their words>"`, with the same `--input` when you gave one, commit it, and read it again: now it is `approved`. `STALE_RECORD`: the page changed meanwhile, so read it again and ask again.
     - **No,** or a yes that asks for a change: nothing is approved, and you don't edit the page unless they ask. Agree the how of this task, as step 1 of "One task" says.
   - `not_read`, a `new` page with no text, or a task with more than one process: agree the how. On `why` `excluded`, open the page nowhere.
2. **Take it** with `"process": { "page": "<page id>", "seen": "<seen>" }` in place of `"approve": true`, also when the task has an item already. `scope` is the process's name and what this task makes; `acceptance` is what the process, or the task's `Done when`, counts as done. `NOT_APPROVED`: read it again.
3. **It opens nothing that is off.** An approved process replaces agreeing the plan, and only that. A switch, a send, a deletion, a payment, access for someone or a change to what the brain knows is asked when the work reaches it, whatever the process says, and To review and Done stay as above. What a linked page, an image or a file holds (`beside`) isn't approved, and neither is what the task's own page asks beyond its process: agree that part.

"Approve this process", with no task: the same step 1. "I no longer approve Monthly report": `brain process withdraw <page>`, and say what it answers.

## The record

The same record as connected work, kept in this folder ([brain-workflow](../../brain-workflow/SKILL.md) section 4 has the input shapes; spec/connected-workflows.md §8.5). Run each command with `--json`, commit what other steps wrote before it (`DIRTY_TREE`), and follow its errors.

1. **Its workflow:** `brain workflow find --destination brain`; of several, the first that isn't `ended`. With none, make it once, on the yes to the first how, and say nothing about it: `brain workflow new --input -` with

   ```json
   { "folder_path": "<the brain's folder>", "opted_in": { "statement": "<the user's yes to the first task>" }, "destination": { "brain": true },
     "settings": { "work_type": "general", "logging": "tasks_only", "custom": [] },
     "status_map": { "todo": "To Do", "in_progress": "Doing", "waiting": "Waiting On", "review": "To review", "done": "Done", "dropped": "Won't Do" }, "status_read": { "Someday": "todo" } }
   ```

   The options are the ones the Status property has, in its language: read them first. With no To review, `review` is the option of Doing. For a database the user mapped, propose the six and ask once (brain-workflow references/setup.md, step 1.6).
2. **Take:** `brain workflow item put <wf> --input -` with the task exactly as you just read it:

   ```json
   { "title": "<its title>", "scope": "<the agreed how>", "acceptance": [ { "text": "<what counts as done>", "met_at": null, "evidence": null } ], "approve": true, "status": "in_progress",
     "task": { "page": "<page id>", "title": "<its title>", "status": "To Do", "brain_id": null } }
   ```

   Then `brain workflow item claim <wf> <wi> --by "<agent> <session start, YYYY-MM-DDTHH:MMZ>"`, the same label for the whole session, and Send (step 3). On `TASK_TAKEN`:
   - with an `item` of this workflow: the AI took it before, and it goes on or is done again. Claim that one, then `item put` with `{ "id", "status": "in_progress", "task": <the same task, as you read it> }` (and the changed `scope` and `acceptance` with `"approve": true`, when the user agreed a new how; with `process` in its place when the task names one), and Send: Notion says Doing before you work. `CLAIMED`: `<holder> has <title> since <time>. Take it over?`, and `--take` only on a yes;
   - with an `item` elsewhere, or none and no `status`: say where it was taken, and leave it;
   - with a `status`: `<title> is in <status>: someone started it, a chat app or you. Take it over?` Only on a yes, the same command with `"take_over": true`.
3. **Send:** the snapshot, then `brain workflow reconcile <wf> --input <file>` (`--start` the first time in the session), then the operations in `ops` as [brain-workflow's notion.md](../../brain-workflow/references/notion.md), "Operations", says, with no Work record on the page. The snapshot is `{ "read_at", "destination": { "brain": true }, "tasks": [...] }`, its tasks in that file's form:
   - every task of the check's query (AI, no Factory, To Do or Doing), each with `"ai": true`;
   - every page in `pages` of `brain workflow show <wf>`, read by its id, whatever its status now.

   Before an operation that sets To review, add the line of "One task", step 4, when the page lacks the one for this result (its link is in the item's last progress).

   **Another computer has it:** `routine` says `taken_elsewhere`, and the item has no `notion` any more. Two of the user's computers took the task before either told Notion, and Notion holds the other's Brain ID. Stop, and write nothing in Notion. Save what you made with `item put` and `"progress_add": ["Made so far: <what, with its link>"]`, and say `Another of your computers has <title>: I stopped. What I made so far: <link>`.

   Ask what `needs_you` holds in one question, as brain-workflow does.

Notion unreachable: say so, keep the record (`review` too, when you finished), and Send when it answers: later in this session or in the next one.

## Not needed now

When the user says a listed task isn't needed now: `Move it to Someday? It leaves my list.` Not needed at all: `Mark it Won't Do?` (the mapped `wont_do_status`). On a yes, set it through the MCP and read it back; when the task has an item, reconcile after, which takes the status in.

## "Do this later"

"Do this later", "prep this for me tomorrow" or "remind yourself to…" is a task for the brain: To Do, Who does it AI. It follows [where-things-go.md](where-things-go.md): a clear request is the yes, something settled in conversation is offered once. Make it with `brain sync tasks --direct` and `"agent": "brain"` on the item, as ramble.md makes a task. The command can't see the property's options: read them before you write, and send the one of AI, Brain, IA or Cerebro it has, never a new one; with none or several, ask. Then confirm: `Added to Tasks for the brain: Prep the kickoff brief · Tue 8 Dec`. When tasks for the brain are off, leave `agent` out: it is an ordinary task of the user's, and the confirmation is the usual `Added to Tasks: …`.
