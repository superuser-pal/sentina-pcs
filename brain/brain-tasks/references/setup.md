# Setup: connect a folder's work to Notion

spec/connected-workflows.md §2–§4. Ask only for what you can't find, and ask it in one message.

**In a Spanish space** (`notion.language` is `es`), the names here are the English ones: every query and write takes the space's own, from `names` in `brain sync properties` (for Tasks, the mapped ones).

A connected folder is a Factory (0192 §3): factory.md's "Connect a folder" has the question, and comes here for what to find and for the record. No Project or Area is ever offered as the place.

## 1. Find what you can

1. **The working folder:** the current folder unless the user names another. Note whether it is a Git repo, and whether it is a linked repo: `brain status` lists `repos`; a folder whose path is a `repos` entry's `path` is that repo, and its name goes in `folder.repo`. When the folder is not the brain and has no `.brain` file, or its `.brain` (JSON, a plain file read) has a `skills.names` list without `brain-tasks`, connecting also installs the brain skills there, as the question says.
2. **The brain:** `brain status`. Exit 3 means no brain resolves: stop and say so (set `BRAIN_DIR`, or pass `--brain <the brain>`). Any command that stops with `WRONG_BRAIN`: run it again with `--brain <the brain you mean>`. Note `modules` and `notion.tasks_database`.
3. **The Area, and the Projects it serves** if any: search `brain index --json` (titles and aliases) for close matches to the folder's name and what the user said; list the best few, each with where it sits (its Area, and the Area's Domain, from the "Your structure" section of the brain's AGENTS.md), so two similar names can be told apart. A linked repo's come from its kit: never ask them. Create a new one only when the user asks: read `<brain path>/.agents/write-path.md`, the rules for every write there, then `brain note new` through the normal path, then publish it (brain-sync) so it has a Notion page.
4. **Relations** (optional): a Goal, People, Orgs. Only ids the brain has.
5. **Work type and level,** kept in the workflow's record and nowhere in Notion. Work type: `software` for a Git working tree, else `general`. Level: suggest **Tasks only** (`tasks_only`), and say what each of the others publishes when the user asks for more (`tasks_and_finals`, `full`, `custom` with its categories: `brief`, `plan`, `specification`, `decision`, `final`):
   - Tasks only: the tasks, and links to deliverables kept elsewhere;
   - Tasks + final outputs: the tasks, and final deliverables once approved;
   - Full durable record: the tasks, and approved briefs, plans, specifications, decisions and finals;
   - Custom: the tasks, and the approved categories chosen.

   Drafts and logs are never published unless the user asks for one.
6. **The status mapping:** each of the six meanings to an **existing** option of the Tasks database's Status property. Read the options through the MCP. For the default Tasks database (To Do, Doing, To review, Waiting On, Done, Won't Do) it is this one, with `review` on Doing when the database has no To review yet (migration 0036 adds it):

   ```json
   { "todo": "To Do", "in_progress": "Doing", "waiting": "Waiting On", "review": "To review", "done": "Done", "dropped": "Won't Do" }
   ```

   For any other database, propose a mapping from its options and ask once. Map every other existing option to a meaning in `status_read` (for example `{ "Someday": "todo" }`). Never add an option.

## 2. Modules, once per workflow

A connected workflow needs:
- **the Tasks module** (`brain status` `modules.tasks`), with a Brain ID property mapped (a non-empty `notion.tasks.properties.brain_id` in the brain's `brain.json`, read as a file): the Brain ID is how a retry finds a task it already created, so nothing is created twice. Without it, setup can't continue: offer `brain modules on tasks` (its steps are in `notion/modules/tasks.md`), and for a missing Brain ID property explain that it is a structural change the user adds by hand in Notion (decision 0022), then map it.
- **the Documents module**, for any level above Tasks only. If it is off, explain that published plans and deliverables are Documents, and offer `brain modules on documents`. If the user declines, hold the level to Tasks only and say so.

Offer each missing module once; record it in `modules_offered` (`["documents"]`), so it isn't offered again. Never turn a module on without the user's yes.

## 3. The record

On the yes, and only as the step of factory.md that names it:

`brain workflow new --input <file>` with:

```json
{
  "folder_path": "/abs/path/to/acme-site",
  "opted_in": { "statement": "Connect the Acme site relaunch to Notion" },
  "folder": { "repo": "acme-site" },
  "destination": { "factory": "fac-7k2m9q4x" },
  "relations": { "goal": "gol-4h8n2m6c", "people": ["per-3h8w2n6c"] },
  "settings": { "work_type": "general", "logging": "tasks_only", "custom": [] },
  "status_map": { "todo": "To Do", "in_progress": "Doing", "waiting": "Waiting On", "review": "To review", "done": "Done", "dropped": "Won't Do" },
  "status_read": {},
  "modules_offered": ["documents"]
}
```

`folder` only for a linked repo; `relations` only when there are some. `opted_in.statement` is the user's yes in a short sentence. The command writes the record, commits it in the brain, and writes `.brain-workflow.json` in the folder. Tell the user to commit that pointer with the project, like any project file.

**Refusals:**
- `DESTINATION_TAKEN`: that Factory, or that linked repo, already has an open workflow (`brain workflow find --destination <id>`, or `--repo <name>`). On the Factory: continue there. On a Project or an Area: it isn't moved, so offer the move (factory.md, "Work not moved yet").
- `POINTER_EXISTS`: this folder already has an open workflow: the same two cases.
- `MODULE_OFF`, `BRAIN_CONFIG_INVALID`: section 2.
- `UNKNOWN_ID`: a Factory, relation or repo that isn't in the brain.

After setup, the first run (folder-work.md section 4) publishes the tasks as the user agrees on them.
