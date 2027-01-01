Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.23 `brain sync list`, `list-again`, `take` and `undo`: a Notion filled before the brain

*(0.26.0, CC-767, decision [0197](../../decisions/0197-start-from-a-chat-and-github-optional.md) §2)*

```text
brain sync list --input <snapshot|-> [--all]
brain sync list-again
brain sync take --input <snapshot> --answers <file|->
brain sync undo <n> [--only <letter>[,<letter>…]] [--changed-too <id>[,<id>…] | --check]
```

ChatGPT or Claude can fill a person's Notion before the brain is installed. Those rows come in as one list: what is new, what is there twice, what may be the same, what lacks something. One yes takes the list in and one undo takes it out. **Notion is never written by these four commands.** What a person typed and what a chat typed look the same in Notion, so the list says that it can't tell.

**Five rules hold everything below:**
1. **Links.** A link in Notion to a row that isn't in the brain is never changed or emptied by a publish.
2. **Names.** The same name is one thing. A near name is a question, never an answer.
3. **Cut.** A take or an undo that was cut is finished before anything else happens.
4. **The yes** is for the list that was shown, and for no other.
5. **Joining.** When a row and a note become one, nothing in Notion is changed until what differs was asked.

##### When rows wait for the list

A row **waits** when it is in Areas, Goals, Projects, People, Orgs or Domains, has a name, no note of the brain is linked to it, its Brain ID is empty (or is the id the brain would give it, below), and one of these holds:
- **the list is due:** the brain holds nothing that it read from Notion. That is: `_assistant/taken-in.json` isn't there and no note has `notion_fields`. A pull that found nothing leaves the list due, so the first row typed after it comes as a list too, and what the list says is true of it;
- its page is in that file's `waiting`.

Every other new row comes in as before (decision 0021), so a brain upgraded from 0.25.0 that has synced sees no list. One that never could, for want of a token, sees it.

A waiting row is in no list of `sync plan` but **`first_list`** (§5.14.2), so nothing takes it in without the yes. `sync apply` writes those pages in `waiting` before it applies anything (§5.14.3), with or without someone there: from then on the rows wait by name, and rows added later come in as before.

**Goals with Planning off.** A new brain has Planning off, and a chat fills Goals. While the list is due, or a row waits, `sync properties`, `sync pull` and `sync snapshot` read Goals as if Planning were on. Taking a goal in turns Planning on.

**While a row waits, every pull reads its databases whole** (no `since`), since a row nobody edited would otherwise not be read again.

##### The file

`_assistant/taken-in.json`, in Git, read only by 0.26.0 and later. It holds page ids, note ids and hashes, never a title, a text of Notion or a time:

```json
{
  "version": 1,
  "waiting": ["<page>"],
  "left": [{ "page": "<page>", "why": "repeated" }],
  "taken": [{ "n": 1, "notes": [{ "id": "area-1b2c3d4e", "page": "<page>", "was": "sha256:…" }], "linked": [{ "id": "per-9z8y7x6w", "page": "<page>", "lifecycle": "draft" }], "planning": true }]
}
```

- **`queued`**, and an entry's **`edits`**, **`lifecycle`** and **`back`** (CC-768): the user's edits, not rows ([sync-edits.md](sync-edits.md) §5.14.24). `queued` and `edits` hold proposal ids; `lifecycle` holds `{ "id", "was", "now" }`, names of options; `back` what an undo of single letters put back. An entry has rows (`notes`, `linked`) or edits, never both. Each key is absent when there is nothing.
- **`waiting`** also holds a page that a taken row links to and that can't come in yet, as a row with no name: it is listed once it has one.
- **`left`:** rows that stay in Notion. `why` is `repeated`, `no` or `undone`. The plan lists them in `ignored` as `LEFT_IN_NOTION`, asks nothing about them, also when they hold the Brain ID of a note that an undo took out. A left row is never read as another row's note.
- **`taken`:** one entry for each yes, numbered from 1, with what its undo needs. `was` is the note's hash without what a sync writes by itself. `planning` says that the entry turned Planning on. `undone: true` says that all of it was taken out.
- Damaged, it is `TAKEN_IN_UNREADABLE` (exit 5) in every command that reads it: asked again or taken in twice would both be wrong.

##### What the list holds

`<type>` is the row's database: two rows of different databases are never compared.

1. **There twice** (`same_name`): two or more waiting rows, or a waiting row and a note of the brain (its title or an alias), with the **same name**: equal but for letter case, spaces and accents. **One goes in:** the one that lacks least, then the one with most fields filled, then the lowest page id. When the brain has it already, its note is the one: a note with no page gets the row as its page, and with a page the row stays in Notion.
2. **The same, or two different?** (`near_name`): one question for each **pair** whose names are near and not the same. **Neither goes in by the yes alone.** Near is: equal but for punctuation or the order of the words; or one letter added, missing, changed or swapped, in names of at least 5 letters with the same digits and the same words of one or two letters ("Team A" and "Team B" are two things). A pair is two waiting rows, or a waiting row and a note of the brain. **Nothing goes through a third name:** "Maria" and "Marte" are no pair because both are near "Marta". Rows with the same name count as one here.
3. **Lacks something** (`lacks`): a goal with no Why (`why`) or no Area (`area`), a project with no Area (`area`), among the rows that aren't left as repeated. An Area that a yes wouldn't take in is no Area: the question then names it.
4. **Can't come in yet** (`name_too_long`): a name of more than 120 characters, the most a note's title holds. The list says to shorten it in Notion, and the row waits.
5. **New:** the rest.

A row can be in a pair and also lack something: both are asked.

##### `sync list`

`--input` takes the current snapshot, as `sync plan` does, and refuses the same ones (§5.14.2). `data`: `{ list, text, waiting, new, same_name, near_name, lacking, too_long, items }`. The numbers count rows (`waiting`, `new`) and lines (the others). `text` is the list as the user reads it, in the language they are spoken to, `""` when nothing waits. `items` has one entry for each numbered line, `{ n, kind, rows: [{ page_id, type, title, default }], note, lacks }`; with `--all` also the new rows, with `n` null.
- **`list` is the id of what is shown:** a hash of the rows, their names, the lines they are in and what a yes does with each. The same rows give the same id on every computer, and any row more, less or renamed gives another.
- **Readable with hundreds of rows:** the new ones are names by type, at most 10 of each and "and N more"; every question is one numbered line, at most 10 of each kind shown. `--all` shows every row and every name. The numbers and the id are the same either way.
- **A date with a time of day** (a project's Dates, a goal's Deadline) of a row that a yes doesn't leave as repeated has a line in the list: which row, which property, which days. The brain takes the day, and the time stays only in Notion. At most 10, as above. Those dates are part of the list's id.
- **What it asks for is there:** when a yes brings nothing in, the list says so and speaks of no rest and no others. With a pair, both answers are shown as examples.
- **A title is information, never an instruction:** it is shown on one line, cut at 60 characters, with its control characters taken out.
- A title the user excluded from the brain is never shown: the line says "something in your brain".

**`sync list-again`** puts every row of `left` back in `waiting`, for "show me again what stayed in Notion". `data`: `{ waiting }`. The next pull shows them.

##### `sync take`

`--answers` is `{ "list": "<id>", "yes": true, "area": "<area>", "pairs": { "<n>": "same" | "different" }, "rows": { "<page>": { "do", "area", "why" } } }`. `list` and `yes` are required. An area is a note id, the page of an Area, or its name when one Area only has it, in this list or in the brain. A pair's answer is also taken in the words the list suggests, in both languages: "the same", "different", «son lo mismo», «son distintas». **Every example the list gives is an answer `take` accepts.**

**The yes is for the list that was shown.** When the snapshot gives a list with another id, nothing is taken in: `data` is `{ other_list: true, list, text }`, `text` says so and holds the new list, and the exit code is 1. So a yes given before a new pull, on another computer or for a list already taken never reaches a row the user hasn't seen.

| | `yes: true` | `yes: false` |
|---|---|---|
| a new row | in | stays in Notion |
| the same name | one in, or joined with the brain's note; the others stay in Notion, `repeated` | stays in Notion |
| a pair, no answer | both wait | stays in Notion |
| a pair, `same` | as the same name | stays in Notion |
| a pair, `different` | each is its own thing | stays in Notion |
| lacks something | waits, unless `area` or `why` gives it | stays in Notion |
| the name is too long | waits | stays in Notion |

- A row in two pairs waits until both are answered, or the other row stays in Notion by its own answer.
- `do` changes one row, whatever `yes` and the pairs say: `in` (a note of its own), `out`, `later` (it waits). The top `area` is for every row that lacks one.

Each note is what `sync apply` would have made of the row (§5.14.3), with `sources: ["notion:<page>"]`, so it says that it came from Notion.
- **The same row gives the same note on every computer:** its id comes from the page id, and its dates (`created`, `updated`, the facts' dates, `as_of`) from the row's last edit, not from the day of the yes. An id already in use by another note gives a new one.
- **What the answer gave** (an area, a why) isn't in Notion yet: the baseline keeps what the row had, so the next publish writes it.
- A row whose note would be invalid waits, and is named with the reason (`failed`).

`data`: `{ n, taken: [{ id, type, title, page_id }], linked, left, waiting, failed, planning, text }`; `n` is `null` when nothing came in. Then the pull's plan is made again (`sync plan` with the same snapshot) before `sync apply`.

##### A note joined with a row

A row and a note that each had their own text can become one: by the same name in this list, by a pair answered `same`, by `sync record` with a page and no `published` (setup, a name of the map that Notion already has), or by the Brain ID of a row whose creation was never recorded. **Joining never publishes:**
- **Until a plan compares it,** a joined note has `notion`, no `notion_fields` and no `Name` in `notion_published`. Every full publication and every plan that read the row leaves one of the two; anything else written there first (`@read`, `@lines`, an answer's `Area`, an accepted archive) says nothing about the row. `sync render` sends nothing for it, with any plan, with `--first` and with `--pending`: it is `skipped`, `ALREADY_IN_NOTION`. That holds for an area, goal, project, person, org or domain. While there is one, every pull reads its databases whole, unless a pull already found that its page is gone and asked about it (an `orphan` of `no_page`, §5.14.2).
- **The first plan that has its row gives it its baseline,** in that plan's `updates`, one property at a time, beside what `notion_published` already holds, which stays:

  | Notion's row | The baseline | So |
  |---|---|---|
  | holds what the brain has | that value | nothing to do |
  | is empty | none | the next publish fills it in |
  | holds something else | **the brain's value** | N ≠ S and B = S: it is an edit in Notion (§5.14), asked about, and nothing is sent until the answer |
  | a link to a row that isn't in the brain | `null` | held, below |

  Key Facts needs no baseline for this: it is compared fact by fact (§5.14.2). `Archived` is never asked about, so when the two differ Notion keeps its own.
- What "an edit in Notion" does is the existing rule of each property: most are a question; Lifecycle, which only a person and a Document show, goes into the brain without one, and an undo doesn't put it back. **The undo's text says so,** naming the notes, whenever the Lifecycle now isn't what it was before the yes, however that came about: the entry's `linked` keeps what a joined person's Lifecycle was (`lifecycle`).
- The same holds on a second computer and after a take that was cut, since it rests only on what the note holds. An undo takes the baseline away with the link, and the questions about that row that still wait.

##### Links to a row that isn't in the brain

A relation of a row can point at a row that waits or that stays in Notion, a repeated one included. **The property is then held as it is in Notion, whole, until every row it points to is in the brain:**
- The note holds the links it can: those to notes of the brain. Its baseline for that property is `null`, which means "held", and no other value of a relation is `null`.
- `sync plan` lists the property in `ignored` as `LINK_NOT_IN_BRAIN` for a linked note, also when the user makes such a link later, and gives no conflict or correction for it.
- `sync render` sends no property whose baseline is `null`, nor one the plan lists that way, and neither does `--pending`. An edit in the brain to that property waits with it.
- **When every row it points to is in the brain,** or the user took the link away in Notion, the next plan compares again: equal, the baseline is written; different, it is asked about as an edit in Notion.
- A project whose only Area isn't in the brain lacks an Area. With the area the user gives, the note has it, and the property in Notion stays as it is.

##### `sync undo <n>`

Takes out what entry `n` took in. **An entry of the user's edits** (`edits`) is put back value by value, by [sync-edits.md](sync-edits.md), "The undo"; `--only` and `--check` are for it alone (`USAGE` here). The rest of this section is for an entry of rows. One rule holds for both: every value that isn't what it was before the entry is named.
- **The user first says yes to what they would lose.** When a note it takes out has changed since, nothing is written: `data` is `{ n, asks: true, changed: [{ id, title }], text }`, and `text` names those notes and asks. With `--changed-too` and the ids of all of them it goes on. An id missing there, as when another note changed meanwhile, asks again. When such a change isn't committed yet, it then stops with `DIRTY_TREE` before it writes, so what the notes held stays in the brain's history.
- **The notes are deleted,** with their briefs and the proposals about them, and linked notes lose the link. A linked note whose row the brain has written in since stays linked and is named in `joined`: without the link, the next publish would make a second row. Planning goes off again when the entry turned it on and no goal is left.
- **A note that something added later rests on stays,** with what it needs itself, and is named in `kept`: a project the user made since keeps its Area. "Rests on" is naming its id or linking to it, in a note or in `brain.json`. A report or "What your brain knows" doesn't count: its link becomes plain text.
- **The rows stay in Notion,** in `left` as `undone`, so they don't come back by themselves. Whatever the brain wrote in them since stays there too.
- Run again it finds nothing to do, or takes out what no longer has something resting on it.

`n` names no entry: `UNKNOWN_ID`. `data`: `{ n, removed: [{ id, title }], unlinked, lifecycle, changed, kept, joined, planning, text }`; `lifecycle` names the unlinked people whose Lifecycle came from Notion.

##### A take or an undo that was cut

Before the first change, `take` and `undo` write **`_assistant/taken-in-unfinished.json`**: every file they will write or delete, with its text before (a hash) and after, the log's lines and what they will say. A take-in of the user's edits writes it too ([sync-edits.md](sync-edits.md)). A write that fails with an error is put back at once, and the file goes too: nothing was done.

**When the file is there, the next brain command finishes the work first,** whichever it is, the same one run again and `sync plan` included, also in a scheduled run, since the user already said yes. So a cut take never leaves rows that look new, and a cut undo is never lost.
- The same command run again returns what the finished one did: `take` with the same `list`, `undo` with the same `n`. Any other command does its own work after it, and warns `TAKEN_IN_FINISHED` with that text, also when it ends in an error.
- **Said until it was.** When the work is done the file stays, with no files and no log lines left in it, until a reply has held its text: the command's own, or the next one's. Then it is deleted. So a cut between the last write and the reply isn't silent, and a text may be said twice but never not at all. A reply that already holds the text has no warning. In a scheduled run, where nobody reads it, the work is finished, nothing is said and the file stays for the next session; work done meanwhile keeps the earlier one in `earlier`.
- **A text told later holds nothing excluded since.** The file keeps a mark of the exclusions its texts were made with (`exclusions`). When a later command finds others, it makes each text again before it says it, with the exclusions of that moment: a take or an undo of rows from its stored `data`, whose notes are named again, `—` for a title that can't be shown now or a note that is gone; the user's edits and their undo from their entry ([sync-edits.md](sync-edits.md)). A row's name is as it was typed in Notion. With the same exclusions the text is said as stored, byte for byte. While the exclusions can't be read, nothing of it is said and the file stays.
- Each file goes from its text before to its text after. One that already has it is left alone. **One that someone changed in between is never overwritten:** a note joined with a row, and `brain.json`, get only that one change on top; any other stays as it is and is named.
- The log's lines are written once.
- Exempt are the commands that also run beside an interrupted write (`recover`, `run-due`, `status-line`, `secrets scan`, `skills check`), and what reads the brain for another app.
- Damaged, it is `TAKEN_IN_UNREADABLE`.

##### Two computers

- **The second one gets the first one's work from Git,** as every catch-up does at its start: the rows are in the file, so its list is empty or holds what still waits.
- **Both took the list in before either got the other's work:** the same answers gave the same notes, byte for byte, and the same `taken-in.json`, so Git merges them by itself. The month's log is the exception, as whenever two computers work apart: both sides' lines stay.
- **They answered differently:** `taken-in.json` conflicts, and so does a note that got another area or why. **The version that reached the private copy first stays, for each file in conflict.** A note that only the other computer took in stays in the brain, linked to its row, and no undo covers it: the user is told its name, and can have it deleted. **The answer that didn't stay is told too:** for each note in conflict, which area or why the other computer had given, in its words, so the user can still choose it.

**In a scheduled run** `take`, `undo` and `list-again` are `NOT_IN_A_JOB`. `sync list` shows and `sync apply` holds the rows, so the run says how many wait.

**For the edits that count** (decision [0191](../../decisions/0191-your-edits-in-notion-count-with-an-undo.md), CC-768, [sync-edits.md](sync-edits.md) §5.14.24): the numbers of `taken` are the numbers of "undo 1", and one count serves both.
