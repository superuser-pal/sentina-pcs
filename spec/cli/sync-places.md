Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.22 `brain sync places`, `places-fill`, `places-question` and `places-record`: what has no place (0.26.0, CC-778)

```text
brain sync places [--input <file|dir> …] [--plan <plan.json>] [--ids <id,…>] [--json]
brain sync places-fill [--input <file|dir> …] [--ids <id,…>] [--json]
brain sync places-question --plan <file> [--input <file|->] [--from <n>] [--all] [--json]
brain sync places-record --plan <file> (--input <file|-> | --applied) [--json]
```

The deterministic half of capture-and-review §20 (decision [0193](../../decisions/0193-a-shorter-notion-and-a-place-for-everything.md) §1): which open rows have no Area, which of them have one sure place, the one question about the others, and what an answer writes. The agent reads Notion, suggests an Area where the brain has none to suggest, and talks with the user. `sync places` and `sync places-question` write nothing.

**The file.** `_assistant/places.json`, in the brain's Git, holds what the user said to leave without a place, and nothing else:

```json
{ "version": 1, "left": [ { "key": "no_area:mtg-7k2m9q4x", "at": "2027-01-04T10:30:12Z" } ] }
```

- `key`: `no_area:<note id>` for a meeting, a Document or a source, `no_area:notion:<page id>` for a task, a project or a goal: the keys of the `no_area` finding (assistant.md §3.3), and no title. A source and its whole Documents have an entry each.
- Missing: nothing was left. Damaged, of another version, or failing this shape: `PLACES_UNREADABLE` from every command here and from `assistant findings`; nothing is written.

##### `brain sync places`

**With no option** it gives the queries to make, one for each database that is configured (Tasks and Goals only with their module on), with the property and option names of the space:

```json
{ "data": { "as_of": "2027-01-04T10:00:00Z", "queries": [
    { "database": "tasks", "query": { "filter": { "and": [
        { "property": "Area", "relation": { "is_empty": true } },
        { "property": "Status", "select": { "does_not_equal": "Done" } },
        { "property": "Status", "select": { "does_not_equal": "Won't Do" } } ] }, "page_size": 100 } },
    { "database": "projects", "query": { "…": "Area empty, Archived unticked, Status neither Done nor Cancelled" } },
    { "database": "goals", "query": { "…": "Area empty, Archived unticked, Status neither Achieved nor Dropped" } } ],
    "pages": [ "<page id of a note with no Area>" ] } }
```

`pages` are the rows of the meetings, Documents and sources that have no Area in the brain. The user may have set one there since, and nothing else reads it for a meeting or a capture. Each is read by id and saved as `places.page.<page id>.json`, or as `{ "gone": true }` when the read answers 404.

A Tasks database with no Area or no Status mapped is asked nothing. A Tasks status is filtered as `status` when `status_type` is `status`. The skill follows `next_cursor` to the end and saves each reply as `places.<database>.<n>.json`, `n` from 1.

**With `--input`**, repeated, each a file or a directory (its `places.*.json` files, in name order), it gives the plan. The meetings, Documents and sources come from the brain, with the Area of their row in Notion. Each database's replies are pages 1 to the last, the last with `has_more` false (`INPUT_INVALID`, `INCOMPLETE_READ: …`), and hold only its own pages (`INPUT_INVALID`). A configured database with no reply is in `not_read`, and the question says so; it isn't an error. **With `--ids`** the plan is of those notes alone and takes nothing of Notion: what a run just wrote, from rows it had just read. With both, `USAGE`. `--plan` is this run's `sync plan` reply: a project it creates already counts as in the brain, and a note whose Area the user set in Notion since (`corrections`) is `waiting`, not asked.

**What counts** (the rows Sort shows, [notion-space-design.md](../../docs/notion-space-design.md)): with no Area,
- a **task** that is neither Done nor Won't Do, a **project** that is neither Done nor Cancelled, a **goal** that is neither Achieved nor Dropped, none of them archived;
- a **meeting** of the last 90 days, a **Document** (`reference`) that isn't archived, a **source** of the last 90 days that isn't minutes and isn't attached to another: a capture that was taken in.

A row in the trash, one whose title starts with `Example · ` (or its Spanish form), a person, an organisation, a report and a capture not taken in yet are never here.

```json
{ "data": {
    "as_of": "2027-01-04T10:01:00Z", "read": ["tasks", "projects", "goals"], "not_read": [],
    "areas": [ { "id": "area-2m7c4h8n", "title": "Clients" } ],
    "sure": {
      "notes": [ { "id": "mtg-7k2m9q4x", "kind": "meeting", "title": "Kickoff call", "area": "area-2m7c4h8n", "area_title": "Clients", "from": "project" } ],
      "tasks": [ { "page_id": "…", "title": "Send the quote", "area": "area-2m7c4h8n", "area_title": "Clients", "from": "project", "property": "Area", "payload": { "type": "relation", "value": ["…"], "mode": "if_empty" } } ] },
    "ask": [ { "n": 1, "key": "no_area:notion:…", "keys": ["no_area:notion:…"], "kind": "task", "title": "Renew the licence", "suggested": [], "tasks": 0, "on_row": [], "row_had": [] } ],
    "left": [], "waiting": [], "later": []
} }
```

Each row is in the first of these that holds. Two are `sure` before any of them, also when they were left once: a task that capture-and-review §6.5 fills, and a meeting or source whose row in Notion has one Area that the brain knows (`from` `notion`): the user chose it. That one isn't sure when the Area is archived, when the rows and notes it belongs with (a source and its whole Documents) have another Area too, or when one of those rows wasn't read. An **archived** Area (its `lifecycle`, its folder, or Archived ticked in Notion) is never a sure place, for any row, and is never suggested.
1. **`left`:** its key is in the file.
2. **`waiting`:** it was already asked, or its answer is being written. `reason` `proposal`: a pending proposal that gives it an Area (the user's own edit in Notion, or an item of a 0.25.0 Weekly row). `reason` `write`: an approved change whose write in Notion isn't settled. `reason` `skipped`: a "skip" or a "no" of the last 30 days (assistant.md §8).
3. **`sure`:** one place, that the brain knows and the user didn't choose against. A **task**: capture-and-review §6.5's rule. A **note**: `from` `project`, all its projects are in the brain and in one Area; or `from` `source`, the source and whole Documents it belongs with ([proposal.md](proposal.md) `set_field`) are in one Area. The Area isn't archived. A note whose Area the user emptied in Notion (an applied `notion_correction` to no value) is never sure: it is asked, with that Area suggested.
4. **`later`:** a note whose row wasn't read (`reason` `unread`), or whose row has one Area that the next pull takes in (`reason` `notion`): one the brain doesn't know yet. Both are looked at before `sure`. With `--plan` the pull is done, so only an Area that the plan creates waits here. **Any other Area on a row is asked,** never left for a catch-up that won't read it: a Document's own, an archived one, one the brain still doesn't know after the pull, or two different ones on the same thing. `on_row` then names what the rows and notes have, `{ title, archived, where }` each (`title` `null` for an Area the brain doesn't know; `where` `notion` for one on a row, `brain` for one that only a note of its group has), and the ones that can be used are suggested. Nothing is written before the answer. `row_had`, for a capture and a Document, holds what each row had when it was read, `{ id, area: [ <page id> ] }`, for `places-record --applied`; it is empty for a meeting, a task, a project and a goal, and with `--ids`. A task whose project isn't in the brain yet, when no `--plan` was given (`reason` `project`), and a task whose Area has no page in Notion yet (`reason` `area`). The next catch-up places or asks each.
5. **With its project:** a task whose project is itself in `ask`, `left` or `waiting` isn't an item of its own. Its project's `tasks`, in each of those three lists, counts it, and the text says it. It gets the project's Area at a later catch-up.
   **A project or a goal that waits in the list of a Notion filled before the brain** (0.26.0, [sync-list.md](sync-list.md) §5.14.23: in `waiting` of its file, or in `first_list` of `--plan`) is in none of these lists, and a task of such a project isn't asked about: that list asks for its Area.
6. **`ask`:** every other row, numbered from 1: projects, goals, meetings, Documents, sources, tasks, each by title. `suggested` holds 0 to 2 Areas: the finding's own (assistant.md §3.3), the Areas of a task's projects, the Area of a project's goal, or the Area of the note that the row belongs to. A source and its whole Documents are one item, and `keys` holds the key of each.

`areas` are the Areas that can be named: not archived. When two have the same title, each `title` also says its Domain, `Clients (Work)`, and its id when that isn't enough, here and wherever the Area is shown. A title that rests on content you excluded is given as its citing label (eligibility.md).

Exit 0. Errors: `USAGE`, `INPUT_UNREADABLE`, `INPUT_INVALID`, `UNKNOWN_ID`, `PLACES_UNREADABLE`, `DISMISSALS_UNREADABLE`.

##### `brain sync places-fill`

Writes the Area of each `sure.notes` item, computed again at that moment, on the note and on the source and whole Documents it belongs with. `--input` is `sync places`'s: a note whose row wasn't read is not written, since the user may have chosen another Area there. It never writes a task: `sync plan`'s `task_areas` does (capture-and-review §6.5). `--ids` limits it to those notes, as above. It writes no proposal, creates no Area, and doesn't change `lifecycle`. One log line each: `place <id> "<title>" area=<area id>`. It is allowed while a job runs: it asks nothing and guesses nothing.

```json
{ "data": { "placed": [ { "id": "mtg-7k2m9q4x", "kind": "meeting", "title": "Kickoff call", "area": "area-2m7c4h8n", "area_title": "Clients", "from": "project" } ], "changed": ["knowledge/meetings/…"] } }
```

##### `brain sync places-question`

`--plan` is `sync places`'s reply. `--input` holds the agent's suggestion for each item of `ask` whose `suggested` is empty, `null` when it has none (`INPUT_INVALID` for one missing, twice, for another item, or an Area that isn't in `areas`):

```json
{ "suggestions": [ { "key": "no_area:notion:…", "area": "area-2m7c4h8n" }, { "key": "no_area:src-…", "area": null } ] }
```

The text, for one thing and for several:

```text
1 thing has no place: "Renew the licence". Operations? (a) yes (b) another area (c) leave it.
```

```text
3 things have no place:
  1. "Renew the licence" (task): (a) Operations (b) another area (c) leave it
  2. "Office move" (project, its 4 tasks go with it): (a) Operations (b) Clients (c) another area (d) leave it
  3. "Scanned form" (Document): (a) another area (b) leave it
Answer by number ("1a, 2 Clients, 3b"), or "yes to all" for each one whose (a) names an area. What you don't answer, I ask at the next catch-up.
```

- It shows 10 from `--from <n>` (default 1), with the numbers of the plan. With more after them: `<k> more: say "more" to see them.` "yes to all" answers only the ones shown.
- `shown`: each one shown, `{ n, key, options: [ { letter, answer, area? } ] }`, `answer` `area` (with `area`), `another` or `leave`: what each letter means, so an answer never lands on another row.
- An item with `on_row` says it beside its kind: `"Split call" (meeting, in Notion it has Clients and Finance)`, `(meeting, in Notion it has Old shop, archived)`. **For a capture or a Document it also says what the answer does to the row,** since the Area chosen replaces the ones there: `"Contract" (capture, in Notion it has Clients and Finance; only the one you choose stays)`. An Area that only the brain has is said as that: `in Notion it has Clients, and in the brain Finance`.
- With a database in `not_read`: `I couldn't read your tasks, so they aren't here.`
- `--all`, for "what has no place?", adds what isn't asked, each named: the sure ones with their Area, the ones left without a place, the ones that wait and the ones for later, a project with how many tasks go with it. With none of any kind: `Everything open has a place.`

```json
{ "data": { "text": "…", "shown": [ { "n": 1, "key": "no_area:notion:…", "options": [ { "letter": "a", "answer": "area", "area": "area-2m7c4h8n" }, { "letter": "b", "answer": "another" }, { "letter": "c", "answer": "leave" } ] } ], "total": 1, "more": 0 } }
```

##### `brain sync places-record`

The input holds the answers the user gave, and only those. An item with no answer isn't in it, and is asked at the next catch-up:

```json
{ "answers": [ { "key": "no_area:notion:…", "answer": "area", "area": "area-2m7c4h8n" }, { "key": "no_area:mtg-…", "answer": "leave" } ] }
```

- A `key` is of the plan's `ask` or `left` (so what was left can be placed by name), once (`INPUT_INVALID`). An `area` is one of the plan's `areas` or another Area of the brain in use (`UNKNOWN_ID`, `INPUT_INVALID`). No Area is ever created. An input that breaks these rules is the agent's to correct: nothing is recorded and the error names each.
- `leave` adds each of the item's keys to the file. `area` takes them out of it. A note that got an Area since the plan, or a task whose Area was approved since and isn't written in Notion yet (two sessions at once), is in `placed_already` and nothing is recorded or proposed for it.
- **One answer that can't be recorded doesn't take the others with it.** It is in `not_recorded`, `{ key, title, reason, why }`, `why` in the user's language, and the rest are recorded. `reason`: `changed`, the note is gone, closed, has another title or belongs with other notes than when it was asked, so the answer isn't put on it; `waiting`, a change that gives it an Area waits for an answer since; `area_gone`, the Area was archived or deleted since; `area_unpublished`, the thing is a row in Notion and the Area has no page there. Each is asked again at the next catch-up, but a `waiting` one, which is asked as the change it is.
- **What it returns to write:** `proposals`, the input of `brain proposal new` for each note (`set_field`) and each task (`notion_change`), with the finding's key, to apply with the user's yes; and `rows`, for each project and goal, the Area to write in Notion, only while it is empty. The brain has no note for these yet: the next catch-up takes them in.

```json
{ "data": { "left": 1, "removed": 0, "placed_already": [], "not_recorded": [],
    "proposals": [ { "kind": "notion_change", "database": "tasks", "page": "…", "page_title": "Renew the licence", "property": "area", "value_before": [], "value_after": ["…"], "why": "you said where it goes", "source": "agent:ultimate-assistant/20270104T103012Z", "finding": "no_area:notion:…" } ],
    "rows": [ { "database": "projects", "page_id": "…", "title": "Office move", "property": "Area", "payload": { "type": "relation", "value": ["…"], "mode": "if_empty" } } ] } }
```

**`--applied`**, after those proposals were applied and before the publish, instead of `--input`: what the user was asked about becomes what the publish may replace. For each entry of `row_had` of an item of `ask` whose answer was applied (an applied `set_field` with the item's key, and the note has an Area now), the note's `notion_published.Area` becomes the entry's `area`, the pages its row had when the question was asked. The next render then sends the chosen Area with that as its `expect` (§5.14.4), so an Area the user sets on the row after the question is never overwritten. It is a run of its own, because that baseline without the note's Area would read as the user's row to empty. A note published since the plan (`last_synced` after its `as_of`) is left alone. It changes nothing else in the note, records no publish (`last_synced` and `published_at` stay), and logs nothing. A run that stops before it writes over nothing either: the publish finds the row different from the baseline and keeps it. `data`: `{ "held": [ "<note id>" ], "changed": ["…"] }`. With `--input` too, or neither: `USAGE`.

The file is written atomically under the records lock, its entries sorted by key, and only when it changes; it logs `places - left=<n> removed=<n>`. It is refused while a job runs (`NOT_IN_A_JOB`, §4.2): an answer is the user's.

Exit 0. Errors: `USAGE`, `INPUT_UNREADABLE`, `INPUT_INVALID`, `UNKNOWN_ID`, `PLACES_UNREADABLE`, `WRITE_CONFLICT`, `NOT_IN_A_JOB`.

**In a Spanish brain** the question, the output and the errors a person meets are Spanish. **In a Spanish space** the queries and `rows` use its names (`Área`, `Estado`, `Archivado`), and the pages are turned into English as they are read.
