# Writing the row and the Areas: the exact calls

For a run that writes through the Notion tools: a scheduled one with no Notion token, or a session. These are all the calls the week's publication needs: look for no other instructions, and read no other skill's files, but where a line here sends you.

**Every name comes from render.** Its `properties`, their options, and the toggle's name in `sections` are already in the space's own language: copy them as they stand, and translate nothing. `"Last Synced"` and `"Area brain brief"` below are examples from an English space.

Load the tools once, in one search: `API-retrieve-page-markdown`, `API-update-page-markdown`, `API-patch-page`, `API-post-page`, `API-get-block-children`, `API-delete-a-block`, `API-patch-block-children`, `API-update-a-block`. Make the calls of one numbered step side by side, in one message. The reply to a write is one line with its id: you need nothing more of it, and read nothing back.

1. **A row `skipped` with `ROW_STATE_REQUIRED`** (something was excluded; any other row goes to step 2): `API-retrieve-page-markdown` `{ "page_id": "<its notion>" }`, then its to-dos as [row.md](row.md) says, written to `<base>.row.json`. Then render that row again, alone, with `--row-state <base>.row.json`: its item has a `body`.
2. **The row's body:**
   - a row with `by_line`: `brain sync brief <the report's id>`, this week's row first, then as brain-sync's [references/writes.md](../../brain-sync/references/writes.md), "How to write a section", says, until `written`. The edits can be for an earlier week's page: make them as given. It keeps every line the user wrote and records the row's text. Never use `replace_content` here. Then step 5 for its properties;
   - a row with `body: null` and no `by_line`: only its properties, step 5;
   - a row with `action: update` and a `body` (step 1's only): `API-update-page-markdown` `{ "page_id": "<page_id>", "type": "replace_content", "replace_content": { "new_str": "<the item's body, exactly as render gave it>" } }`;
   - a row with `action: create`: first `API-post-page` `{ "parent": { "type": "data_source_id", "data_source_id": "<the Inbox's>" }, "properties": { … } }`, the data source being the one in `data_sources` that the pull's reply for the item's `database_id` showed; then the body as above, on the id that comes back;
3. **The Areas' briefs,** one Area at a time: `brain sync brief <area id>`, then as that same "How to write a section" (step 1) says. It names each block to read and each line to write, keeps what the user wrote in the brief, and records the brief.
4. **`asks`** in a scheduled run: the brain's lines are written, and the user's wait for a session. It is no failure.
5. **The properties,** of the row and of each Area: `API-patch-page` `{ "page_id": "…", "properties": { … } }`, each property of the item, its `type` around its `value`: `{ "Last Synced": { "date": { "start": "2026-11-09T07:12:00Z" } } }`, `{ "select": { "name": "New" } }`, `{ "title": [ { "text": { "content": "…" } } ] }`, `{ "rich_text": [ { "text": { "content": "…" } } ] }`.
6. **Record** the lot in one `brain sync record --input <base>.syncrecord.json`: `{ "records": [ { "id": "<the item's id>", "notion": "<page id>", "synced_at": "<now, UTC>", "published": <the item's published, as render gave it, less an Area's `@content`> } ] }`. Leave out an item whose write failed: the next publish sends it again.
