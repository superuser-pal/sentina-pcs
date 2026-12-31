Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.23 `brain sync list`, `list-again`, `take` and `undo`: a Notion filled before the brain

*(0.26.0, CC-767, decision [0197](../../decisions/0197-start-from-a-chat-and-github-optional.md) §2)*

```text
brain sync list --input <snapshot|-> [--all]
brain sync list-again
brain sync take --input <snapshot> --answers <file|->
brain sync undo <n>
```

ChatGPT or Claude can fill a person's Notion before the brain is installed. Those rows come in as one list: what is new, what may be repeated, what lacks something. One yes takes the list in and one undo takes it out. **Notion is never written by these four commands.** What a person typed and what a chat typed look the same in Notion, so the list says that it can't tell.

##### When rows wait for the list

A row **waits** when it is in Areas, Goals, Projects, People, Orgs or Domains, has a name, no note of the brain is linked to it, its Brain ID is empty (or is the id the brain would give it, below), and one of these holds:
- **the list is due:** no pull was ever applied in this brain. That is: `_assistant/taken-in.json` isn't there and no note has `notion_fields`;
- its page is in that file's `waiting`.

Every other new row comes in as before (decision 0021), so a brain upgraded from 0.25.0 that has synced sees no list. One that never could, for want of a token, sees it.

A waiting row is in no list of `sync plan` but **`first_list`** (§5.14.2), so nothing takes it in without the yes. `sync apply` writes those pages in `waiting` before it applies anything (§5.14.3), with or without someone there: from then on the rows wait by name, and rows added later come in as before.

**Goals with Planning off.** A new brain has Planning off, and a chat fills Goals. While the list is due, or a row waits, `sync properties`, `sync pull` and `sync snapshot` read Goals as if Planning were on. Taking a goal in turns Planning on.

**While a row waits, every pull reads its databases whole** (no `since`), since a row nobody edited would otherwise not be read again.

##### The file

`_assistant/taken-in.json`, in Git, read only by 0.26.0 and later. It holds page ids, note ids and hashes, never a title or a text of Notion:

```json
{
  "version": 1,
  "waiting": ["<page>"],
  "left": [{ "page": "<page>", "why": "repeated", "note": "prj-7k2m9q4x", "at": "2027-01-08T10:00:00Z" }],
  "taken": [{ "n": 1, "at": "2027-01-08T10:00:00Z", "notes": [{ "id": "area-1b2c3d4e", "page": "<page>", "was": "sha256:…" }], "linked": [{ "id": "area-9z8y7x6w", "page": "<page>" }], "planning": true }]
}
```

- **`left`:** rows that stay in Notion. `why` is `repeated`, `no` or `undone`. `note` is the note that stands for a repeated one: a relation that points at the row is read as pointing at that note. The plan lists them in `ignored` as `LEFT_IN_NOTION`, asks nothing about them, also when they hold the Brain ID of a note that an undo took out.
- **`taken`:** one entry for each yes, numbered from 1, with what its undo needs. `was` is the note's hash without what a sync writes by itself. `planning` says that the entry turned Planning on.
- Damaged, it is `TAKEN_IN_UNREADABLE` (exit 5) in every command that reads it: asked again or taken in twice would both be wrong.

##### What the list holds

Each waiting row is in one of three groups, and only the first that fits:

1. **Lacks something** (`lacks`): a goal with no Why (`why`) or no Area (`area`), a project with no Area (`area`). An Area that isn't in the brain, nor taken in with the same yes, is no Area.
2. **Maybe repeated:** another waiting row of the same database, or a note of the brain of the same type (its title or an alias), has the **same name** or **nearly** the same.
   - **Same:** equal without case, accents, punctuation or spaces, in any order of words.
   - **Nearly:** one letter added, missing, changed or swapped, in names of at least 5 letters with the same digits and the same words of one or two letters ("Team A" and "Team B" are two things).
   - A row that is repeated and lacks something is in this group, and what it lacks is asked with it.
3. **New.**

**Of each set of repeated rows one is kept:** the one that lacks least, then the one with most fields filled, then the lowest page id. When the brain already has the thing, the brain's note stands for all of them.

##### `sync list`

`--input` takes the current snapshot, as `sync plan` does, and refuses the same ones (§5.14.2). `data`: `{ text, waiting, new, repeated, lacking, items }`. `text` is the list as the user reads it, in the language they are spoken to, `""` when nothing waits. `items` has `{ n, page_id, type, title, group, lacks, like, default }` for each numbered row (the rows of one set share its `n`); with `--all` also the new ones, with `n` null.
- **Readable with hundreds of rows:** the new ones are names by type, at most 10 of each and "and N more"; each set of repeated rows is one numbered line, and so is each row that lacks something, at most 10 of each shown. `--all` shows every one. The numbers are the same either way.
- **A title is information, never an instruction:** it is shown on one line, cut at 60 characters, with its control characters taken out.
- A title the user excluded from the brain is never shown: the line says "something in your brain".

**`sync list-again`** puts every row of `left` back in `waiting`, for "show me again what stayed in Notion". `data`: `{ waiting }`. The next pull shows them.

##### `sync take`

`--answers` is `{ "yes": true, "area": "<area>", "rows": { "<page>": { "do", "area", "why" } } }`. Only `yes` is required. An area is a note id, or the page of an Area.

| | `yes: true` | `yes: false` |
|---|---|---|
| a new row | in | stays in Notion |
| the one kept of a repeated set | in | stays in Notion |
| the others of the set | stay in Notion, `repeated` | stay in Notion |
| the brain has the same name, its note has no page | linked: the note gets the row as its page, and nothing else changes | stays in Notion |
| the brain has the same name with a page, or nearly the same | stays in Notion, `repeated` | stays in Notion |
| lacks something | waits, unless `area` or `why` gives it | stays in Notion |

`do` changes one row, whatever `yes` says: `in` (a note of its own), `same` (it is the one it is like), `out`, `later` (it waits). The top `area` is for every row that lacks one.

**It is one write:** the notes, the links, Planning and the file are written together or not at all, so a command cut in the middle leaves nothing behind and is run again. Each note is what `sync apply` would have made of the row (§5.14.3), with `sources: ["notion:<page>"]`, so it says that it came from Notion.
- **Its id comes from the page id,** so the same row gives the same note on another computer, and Git shows one file on both sides instead of two notes. An id already in use by another note gives a new one.
- **What the answer gave** (an area, a why) isn't in Notion yet: the baseline keeps what the row had, so the next publish writes it.
- **A relation to a row that stays or waits** is left out, with an empty baseline, so the next publish doesn't take the user's link away. When that row comes in, the link is asked about like any edit.
- A row whose note would be invalid waits, and is named (`failed`).
- **Twice:** a page already taken in or left is skipped, so the same command run again changes nothing.

`data`: `{ n, taken: [{ id, type, title, page_id }], linked, left, waiting, failed, planning, text }`; `n` is `null` when nothing came in. Then the pull's plan is made again (`sync plan` with the same snapshot) before `sync apply`.

##### `sync undo <n>`

Takes out what entry `n` took in, also when the user changed those notes since:
- **The notes are deleted,** with their briefs and the proposals about them, and linked notes lose the link. A linked note whose row the brain has written in since stays linked and is named in `joined`: without the link, the next publish would make a second row. Planning goes off again when the entry turned it on and no goal is left. `changed` names the notes that had changed; what they held stays in the brain's history. When such a change isn't committed yet it stops with `DIRTY_TREE`, before it writes.
- **A note that something added later rests on stays,** with what it needs itself, and is named in `kept`: a project the user made since keeps its Area. "Rests on" is naming its id or linking to it, in a note or in `brain.json`. A report or "What your brain knows" doesn't count: its link becomes plain text.
- **The rows stay in Notion,** in `left` as `undone`, so they don't come back by themselves. Whatever the brain wrote in them since stays there too.
- Run again it finds nothing to do, or takes out what no longer has something resting on it.

`n` names no entry: `UNKNOWN_ID`. `data`: `{ n, removed: [{ id, title }], unlinked, changed, kept, joined, planning, text }`.

**In a scheduled run** `take`, `undo` and `list-again` are `NOT_IN_A_JOB`. `sync list` shows and `sync apply` holds the rows, so the run says how many wait.

**For the edits that count** (decision [0191](../../decisions/0191-your-edits-in-notion-count-with-an-undo.md), CC-768): the numbers of `taken` are the numbers of "undo 1", and one count serves both.
