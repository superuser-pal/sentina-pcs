# Check the Notion space

1. **Find the databases** from `brain config get notion.databases` (+ `notion.tasks.database`). Without a brain, search for the page titled exactly **"Brain Data"** (ask if there is more than one), and use the ids of its child databases ([connect.md](connect.md), steps 1 and 2). **Then the menu's,** Spaces, by [menu.md](menu.md), "Find it": in the snapshot when it's there, not a word when it isn't.
2. **Write the snapshot** of what the connection reads (spec/cli.md §5.56.1), outside the brain: each database with its `id` (always), its `title`, and each property's `id`, `name`, `type` and, for a select, multi-select or status, its options' names; each product page you can read, by its key in `<product.path>/notion/manifest.json` (`pages`), with its `views` (`name`, `tab`) and `sections` (its headings', toggles' and callouts' labels), `null` for what the connection can't read. Which page is `home`, and what a `tab` is: [menu.md](menu.md), "Which page is Home".
3. **Run** `brain notion check --input <file>` and show its `lines`. When `binding_changed` is `true`, run `brain config set notion.properties '<binding>'` and commit in the brain (`config: Notion properties`), so a field the user renamed stays the brain's. Compare yourself: a relation's database (its `database_id` against the configured ids, notion/prompts/03-relations.md) and its pair; no two options of one property sharing an id; the ownership description (notion/prompts/05-ownership.md).
4. **Report** one line per difference, most serious first, each with how to fix it:
   - **Breaks the brain:** a line that holds a publish, a pull or a write. Fix:
     - a missing select option is added **by hand** (property → Edit property → Add an option);
     - a missing property or relation is restored with the matching migration, or with the matching part of a build prompt, quoted as a one-off prompt. Never re-run a whole build prompt on an existing space.
     - If the user meant the change, the product's own structure can only change in a release: say so, and that the brain goes by the earlier structure until then.
   - **Harmless:** an ownership description, a line that holds nothing; the user's own properties, options and views are fine.

   **Not checkable through the API**, so point to the Verify lists in notion/prompts/ and notion/views-guide.md: a template's content, a view's filter and layout, and display formats (percent on Progress, a date range on Dates, time on Last Synced).

**Never change anything in Notion while checking.** A fix made here skips the user's yes. Report the fix; make it with the migration, or by hand.
