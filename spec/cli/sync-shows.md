Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.19 `brain sync shows`: the Notion pages that show a note (0.25.0, CC-758)

```text
brain sync shows <id> [--json]
```

For eligibility.md §18.9: which pages in Notion show this note, asked before or after it gets `reach: local`. Read-only, and it reaches no network: it says what the brain sent, not what Notion holds now. No note with that id → `UNKNOWN_ID`.

```json
{ "ok": true, "command": "sync shows", "warnings": [],
  "data": {
    "note": "dec-7k2m9q4x",
    "own": [],
    "pages": [
      { "id": "prj-9x4t1b7e", "type": "project", "title": "Acme website", "page_id": "…", "state": "shows", "local": false }
    ],
    "not_compared": { "unpublished": 2, "written_in_notion": 1, "factories": 0 }
} }
```

**How it finds them.** It renders everything `sync render` publishes (§5.14.4) twice in memory: as the brain is, and as if only this note had `reach: local`. A page whose title, text property or body differs names the note, by the rules of eligibility.md §18.6. So there is no list of folders or types here: what `sync render` publishes, this covers, a new kind included. A relation isn't a difference: it shows the title of the note's own page, which is in `own`.

- **`own`**: the pages of the note itself, and of the notes that hold the same text and stay with it (eligibility.md §18.2), as `id`, `type` and `page_id`. For a question, `type` is `task`: the task that tracks it. The `notion` of a decision, a question or a proposal names an archived page, and isn't listed.
- **`pages`**: the pages of others, sorted by file. `state` is:

| `state` | When |
|---|---|
| `shows` | the page holds what the brain has now, and that names the note |
| `may_show` | the page holds an older text, or one the program can't make now (its part is off, its row was left out, the note is local itself), and the brain's text names the note, or the note links to that one or is in that Area |
| `cant_tell` | a Document whose body is written in Notion (`origin: promoted` or `session`), when the brain's copy names the note or the note links to it. A draft that already has a page counts too. The brain doesn't read that body here. Its title or summary naming the note is `shows` |

- **`not_compared`**: how many other pages could not be compared and have no such link: `unpublished`, `written_in_notion`, and `factories` (a Factory's page with an overview, whose text the brain doesn't keep). So a note with a page that names the note asked about is never left out, whatever its lifecycle or origin: when the program can't judge its page, `state` says so.
- **No name that stays here is printed.** The note asked about is given by its id only, and what points to it in another title reads "a note". `title` is `null` for a page whose note is local itself (`local: true`; that page stays as it is until the person deletes it) or for a view that is withheld, and an excluded note has the title its page has (eligibility.md §8).
- **It doesn't find** a page that names the subject in its own words (eligibility.md §18.6), what a person wrote in Notion, or a task made from the note, but for a question's.

**Time.** It makes each page's text two or three times over: about half a second in a brain of a few hundred notes, 3 seconds at 2,000 and half a minute at 10,000 (made-up notes, `eval/speed`, a busy M4 Pro, 2026-12-29).

The human output is a line for each page and one for each count above zero.
