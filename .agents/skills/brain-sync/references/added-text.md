# Text the user adds to a document (spec/cli.md §5.14.25)

Read at a catch-up ("Look", "Ask", "Take in"), and before you replace a Document's page by hand ("Before you replace a page"). Never decide by eye what is new on a page: the program compares, and its sentences go to the user as they are.

**In a Spanish space** (`notion.language` is `es`), every query and write takes the space's own names, from `names` in `brain sync properties`.

**With no Notion token and none of your tools named `API-…`,** do nothing of this file: no page is read or replaced there, and the one line of [no-token.md](no-token.md) covers it.

## Look

After the snapshot and **before `brain sync plan`**, with Documents on:

1. **`brain sync added --input <snapshot.json>`,** attended or not. With the brain's Notion token the program reads the pages that need it: never read one yourself. In a scheduled run it reads none and only keeps the question for the next session. Its notes go in the run's next commit.
2. **When `to_read` isn't empty** (in a session), read those pages and no other, by `page_id`, as accepted-wording.md steps 2 and 3 say. Put each row, with its `wording` object, in the same rows file, make the snapshot again with it, use that one for everything after, and run step 1 again. Show the `text` of that last run, and with it the `text` of each page in an earlier run's `unread`, which isn't said twice. **A page Notion says is in the trash or not found, and only that:** add `--gone <page_id>` to that run, one for each. One you couldn't read for another reason stays for the next session.
3. **Without the token (your tools are named `API-…`), when Documents were read only since a cut-off:** a page edited before it can be missing. Query Documents from the earliest `since` in `watched` (`brain sync wording`) with `Brain ID` alone, and put the rows edited at or after their own `since` in the rows file before step 1.

## Ask

When its `text` isn't empty, show it as it is, in the batch: one question for all the documents. **It waits by default: "go" isn't a yes to it.** With `unread` alone there is nothing to ask: put its sentence under Check.

## Take in

After `sync apply`, when the user answered: write `{ "list": "<its list>", "take": ["a"], "leave": ["b"] }` in a file outside the brain and run `brain sync added --input <the same snapshot.json> --answers <file>`. "Yes" takes every letter, "no" leaves every letter, and one they said nothing about goes in neither. Say its `text`.

- **`other_list`:** this answer took nothing in. Say its `text`, which also covers what an earlier answer took in, and ask again when it holds a list.
- **A `taken` item with a `source`:** the lines are in the brain as a source of their own. It is an input of this run: ask its parts and write its notes as any input's (brain-ingest references/parts.md), citing that source. Never make a second source for it. End it with `brain log ingest <source id> created=<n> proposals=<n> tasks=<n>`, also when it gave no note.
- **`to_take_in`,** in any reply of this command: sources made from lines the user said yes to in a run that was cut, before their parts were asked. Take each in now, after `sync apply`, as a `taken` item with a `source`. First say: "From last time, what you added to Kiln notes."

## Before you replace a page

Whenever you replace the page of a Document with an item's `body`, attended or not (publishing.md step 3, "Look just before you write by hand"):

1. **Read the page as Markdown** and write `{ "note": "<the item's id>", "page_edited_at": "<its last_edited_time>", "markdown": "<the reply's markdown, unchanged>", "whole": true }` in a file. `whole` is `false` when the reply is `truncated` or names `unknown_block_ids`.
2. **`brain sync added --page <file>`**, and do what its `do` says:
   - **`comments`:** it comes first for every page that can be replaced, also when nobody typed on it. Ask Notion for the open comments, add `"comments"` to the file and run it again: `none`, `some`, or `unread` when you couldn't ask for all of them. A hosted connection gives a page's comments in one request, those inside the text too. A local one gives those of one block at a time: ask for the page and for each of its blocks. Never write `none` without asking: the page stays when you can't.
   - **`replace`:** the page holds only what the brain sent. Write the item's `body`.
   - **`write`:** the user's lines are there. Write the `body` of the reply, not the item's.
   - **`stays`:** leave the page's text alone. Write the item's properties, and record it without `@content` and `@git_body`.
3. **Read the page once more, right before the write.** When its `last_edited_time` or its text isn't the one in the file, go back to 1.
4. **Say its `text`** in the report when it isn't empty: what was updated with the user's lines kept, or what stayed and why.
