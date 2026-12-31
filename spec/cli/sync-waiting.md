Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.21 `brain sync waiting` (0.26.0, CC-776)

```text
brain sync waiting --input <snapshot> [--left <note id>]… [--json]
```

Says which Documents and reports hold text in Notion that the brain doesn't have, so [migration 0036](../../notion/migrations/0036-to-review-who-does-it-and-a-few-fields-first.md) can settle them before the Accept step leaves ([0194](../../decisions/0194-what-leaves-in-0-26-0.md) §1). Read-only. It prints note ids, Notion page ids, kinds and reason codes, never a title or a text (eligibility.md §7). With Documents off it is `MODULE_OFF`.

- **`--input`** is a snapshot of `brain sync snapshot` or `sync pull`, recorded and not older than the last apply or publication, as `sync plan` takes it (§5.14.10). For this command the skill reads the page of **every** candidate of `sync wording`, not only those edited since `since`.
- **`--left`**, one for each note: the user saw this page and said to leave its text in Notion only. An id that isn't a note's is `USAGE`.

```json
{ "ok": false, "command": "sync waiting", "warnings": [],
  "data": {
    "settled": false, "read": 3,
    "waiting": [ { "note": "ref-8x9b5jgx", "page_id": "2c4e…", "kind": "document", "state": "accepted", "reason": "EDITED_AFTER_ACCEPTANCE", "can_take_in": true } ],
    "left": ["vw-3vmcxpsm"],
    "unread": [ { "note": "ref-4k8m2p6q", "page_id": "e200…" } ]
} }
```

- **What is looked at:** every candidate of kind `document` or `report` that has a page. One with no `notion` counts when the snapshot has a row with its Brain ID.
- **`waiting`**: the candidates that §5.14.7's table puts in `accepted_wording`, `wording_waiting` or `wording_held`. `state` is `accepted` when Accepted is ticked, else `proposal` when a proposed text is on the page, else `draft`. `reason` is the row's reason, `ACCEPTED` for one that a catch-up takes in as it is. `can_take_in` is true for that one and for a row with `adopt`. It doesn't say whether `brain query --read` withholds the note's own text: the skill sees that when it shows the difference, and then offers no import, only leaving the text in Notion.
- **Not waiting:** a page whose text is the brain's already, or one that hasn't changed since the last publication. Nothing would be lost.
- **`left`**: the notes that `--left` answered. **It never answers an accepted page:** that one waits until its text is in the brain or the user unticks Accepted, so an accepted text can't be passed over by a flag.
- **`unread`**: a candidate whose page isn't in the snapshot with its `wording`. It counts as not settled: an unread page is never taken for an empty one. `--left` answers it, for a page the user deleted.
- **`settled`** is true when `waiting` and `unread` are empty. **The exit code is 1 until then**, so a script stops too.
