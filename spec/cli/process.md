Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.62 `brain process`: the processes you approve (0.26.0, CC-780)

```text
brain process read <page> [--input <file|->] [--json]
brain process approve <page> --seen <print> --statement "<words>" [--input <file|->] [--json]
brain process withdraw <page> [--json]
```

The program's half of capture-and-review §21, which says what is compared. `<page>` is a Notion page id or its link.

**How the page is read.** With a token the program reads the page and its Markdown. With none, or one it can't use, `--input` gives the two replies as they came: `{ "page": <the page>, "markdown": <its page content as Markdown> }`. A reply of another page is `INPUT_INVALID`. With a token that works, `--input` is refused (`USAGE`): the program's own reading is the one that counts.

**`process read`** writes nothing and always ends with exit 0, also when the page can't be read:

```json
{ "data": { "page": "<page id, 32 characters>", "title": "Monthly report", "state": "changed", "why": null,
    "approved_at": "2027-03-03T10:00:00Z", "follow": null, "text": null,
    "changes": [ { "kind": "added", "line": "- and send it to the client" } ],
    "beside": [], "seen": "sha256:…", "says": "…" } }
```

| `state` | Meaning | `follow` | `text` |
|---|---|---|---|
| `new` | never approved, or withdrawn | `null` | the whole text, to show |
| `approved` | the page says what was approved | the approved copy's text: what the AI does | `null` |
| `changed` | it says something else | `null` | `null`: nothing of it is given to follow. `says` has the whole new text with its marks, to show; `changes` has each marked line, `added`, `taken_out`, `was`, `now`, `moved_away` or `moved_here` |
| `not_read` | it couldn't be read whole; `why` is `not_opened`, `no_answer`, `trash`, `not_whole` `no_reading` (no token and no `--input`) or `excluded` | `null` | `null` |

- `beside`: what the text names and isn't approved (`image`, `file`, `page`, `database`, `link`), each `{ kind, name, address }`.
- `seen`: the print of what was compared, or `null` when it wasn't read.
- `says`: the words for the person, in their language, with the question when there is one.

**A page the person excluded** (any record for it in `_suppressions/`, capture-and-review §5) isn't read, and `--input` isn't looked at: `not_read` with `why` `excluded`, an empty `title`, and `says` in one sentence. `process approve` and `workflow item put` with `process` refuse it (`NOT_APPROVED`), also when it was approved before. `process withdraw` still removes the copy. One function holds the check, before anything is read.

**`process approve`** reads the page again. Another print is `STALE_RECORD`, a page not read whole `NOT_APPROVED`, an empty `--statement` or an empty page `INPUT_INVALID`; nothing is written. It writes the copy, and a log line `process-approved` whose title is the page's name:

```json
{ "version": 1, "page": "<page id, 32 characters>", "title": "Monthly report", "description": "", "markdown": "…",
  "approved": { "at": "2027-03-03T10:00:00Z", "statement": "Yes, that's how I want it" } }
```

**`process withdraw`** removes the copy, with a log line `process-withdrawn`. With none it changes nothing.

Both writes are the person's alone (`NOT_IN_A_JOB` in a scheduled run). A copy that can't be read, of another version or for another page, is `PROCESS_UNREADABLE` from every command that needs it: it is never taken for an approval, and never written over by itself.

**Where the approval counts:** `workflow item put` with `process` ([connected-workflows.md](../connected-workflows.md) §8.4), and nowhere else.
