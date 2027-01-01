# The adoption input

spec/connected-workflows.md §11.2–§11.6. The same input goes to `adopt preview` and `adopt apply`; unknown keys fail. Only Notion tasks go in: an item of any other origin is refused (`INPUT_INVALID`).

```json
{
  "sources": [ { "kind": "notion", "ref": "tasks" } ],
  "items": [
    { "origin": { "kind": "notion", "ref": "tasks", "key": "<the page id>" },
      "title": "Write the homepage copy", "body": "", "raw_status": "Doing", "meaning": "in_progress",
      "depends_on": [], "url": null, "brain_id": null }
  ],
  "unsupported": [],
  "conventions": [ { "rule": "Status lives in PLAN.md", "source": "AGENTS.md" } ],
  "selected": null,
  "treatments": {},
  "status_read": {}
}
```

- `sources`: always the one above. A task adopted before that isn't in `items` is reported as missing and left alone.
- `items`: the Tasks database's pages whose Factory relation is this folder's row, and that the workflow doesn't have yet (Brain ID `wi-`). Meeting and source action items (Brain ID `mtg-`, `src-`) are usually not project work: say so and leave them unselected unless the user wants them.
- `origin.key`: the page id. A rerun finds an adopted task by it.
- `raw_status`: the Status option. `meaning`: one of `todo`, `in_progress`, `waiting`, `review`, `done`, `dropped`, from the workflow's `status_map` (the meaning whose option it is) or `status_read`; else your proposal. An option in neither comes back in `status_options`, and `apply` needs `status_read: { "<option>": "<meaning>" }` for it.
- `body`: the task's description; `""` when there is none.
- `depends_on`: the keys of the items this one depends on ("after the page list").
- `url`: `null`. `brain_id`: the task's current Brain ID, as it is, whatever it names, else `null`. The preview says what becomes of it: never search the brain's files or `_workflows/` for it.
- `conventions`: only the rules that **conflict** with a connected workflow, each with the file it came from. For `apply`, each gets `"choice"` (and `"note"` with `adapt`).
- `selected`: `null` for the default (every new item that isn't done or dropped), or the list of keys the user chose.
- `unsupported` and `treatments` stay empty: a Notion task is kept as it is.
