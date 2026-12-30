Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.20 `brain sync brief`: a brief is read before it is written (0.26.0, CC-764)

```text
brain sync brief <id> [--page <folder>] [--answer yours|brain --question <asked> | --back] [--json]
brain sync brief <id> --failed <TEMPLATE_NOT_APPLIED|WRITE_REFUSED> [--code <Notion's code>] [--json]
```

[0191](../../decisions/0191-your-edits-in-notion-count-with-an-undo.md) §4: text in Notion that the brain didn't write is never replaced or deleted. `<id>` is an Area or a project with a page of its own; its **brief** is the `sections` that `sync render` gives it (§5.14.4). The command reads the page's toggles, compares them with what the brain wrote there and what it would write now, and gives the few edits to make. It never writes in Notion: page bodies stay with the agent (0169, 0186), so the agent makes the edits and runs the command again, until it gives none. The same steps hold with a saved token and without one; only who reads the page differs. It runs under the publish lock, needs no pull, and logs nothing.

**The page it compares:**
- **With the brain's token** the command reads the blocks itself. A read that doesn't end → `NOTION_READ_INCOMPLETE`, and nothing is written.
- **Without one**, `--page <folder>` holds the agent's reads: every `.json` file is one reply of Notion's block-children read (`API-get-block-children`), saved as it came. A page of more replies goes on in the next file, by name; a block read again counts from its last read. An empty reply holds no block, so its file name does: `blocks.<block id>.<n>.json`, or the hook's own name. A scheduled run gives the product's own `<files>/notion/replies` folder ([schedule.md](schedule.md) §5.21.9), whose replies of other tools are passed over. Any other file → `INPUT_INVALID`. **A reply older than 10 minutes, or than the last edits given for that page, doesn't count:** the block is read again. So one read never gives the same edits twice.

`data` = `{ "id", "page_id", "state", … }`, by `state`:

| `state` | With | What it means |
|---|---|---|
| `read` | `read`: `[ { "block", "start_cursor"? } ]` | read the children of these blocks, save the replies and run it again |
| `write` | `saved`, `edits` | make the edits in their order, then read the page again and run it again. `saved` is the file with the page's text from before the first change |
| `asks` | `asked`, `question`: `[ { "section", "yours", "removed", "instead" } ]` | the brain's own lines are up to date, and the brief holds changes of yours, left as they are: ask once (below) |
| `written` | | the brief says what the brain has; recorded |
| `put_back` | `left_out` | after `--back`: the page is back as it was saved, but for `left_out` lines the brain no longer says; recorded |
| `failed` | `reason` | exit 1: a section that can't be written (§5.14.4), recorded with `@content_failed` |

**The edits**, each with the ids Notion gave:
- `{ "do": "append", "block", "after", "children" }`: add these blocks inside `block`, right after the child `after`, or at the end with `null`. At most 100 blocks;
- `{ "do": "update", "block", "type", "rich_text", "holds_blocks" }`: replace that block's text. A connection that can't update a block appends one of that type with that text right after it and deletes the old one, never when `holds_blocks` is true: that would delete what is inside;
- `{ "do": "delete", "block" }`: move that block to Notion's trash.

One line of the brief is one block: a heading, a list item (one inside another when it is indented), a quote, a to-do or a paragraph. Lines that read the same keep their blocks, and so their ids, links and comments. A changed line is one `update`; a new one is appended in its place; one that is gone is deleted. New text is added before old text is changed or deleted, and with more than 100 new lines in a section only additions are given until all are there: **a write cut short leaves extra lines, never a missing half, and the next run settles the rest**, also when the brief changed in between. No section is deleted to be written again.

**Whose line it is.** Notion's token says who edited a block last and nobody before, and a write by the brain hides it, so the brain keeps its own record. One rule decides, in every run, answer and `--back`: **a line is the brain's when the record says the brain put that text in that block; every other line is yours.**
- **The record** is `_runs/notion-text/<page id>.record.json`, on this computer only: the brain's blocks by id with the hash of their text, the text it has handed out and doesn't yet know the block of, the blocks it has given to delete, and the ids of your lines. It holds no text. **It is written before the edits are given**, so a write cut at any step is known as the brain's.
- **A block the record doesn't know** (Notion gives a new one its id) is the brain's when its text was handed out and not yet settled, or when it stands for a recorded block that is no longer on the page, in the same order first: a line you cut and pasted elsewhere stays the brain's. A block recorded as yours stays yours.
- **The record is used when it matches `notion_published["@lines"]`** (below), which goes to Git. On another computer, or when the file is gone, the rule starts again from `@lines`, by text and order.

So these are yours: every line on a page the brain never wrote a brief in; a line the brain wrote and you changed; and a copy you typed of one of its lines that is still there. An image, a table, a file or any other block that isn't a line of text is never touched or asked about. A line of the brain's that holds one of yours inside keeps its block while yours is there: when the brain withdraws that line, its words are replaced with "The brain took its line out here.", in the space's language.

Lines are compared by their words and their links to pages. A change of format alone (bold, colour, kind of list) isn't seen as yours. When you type a line word for word as the brain wrote it, in place of the brain's, or while a write of that same line is unfinished, it counts as the brain's.

**An empty brief changes nothing** on a page whose text isn't the brain's: with no lines to say, no edit is given, and what is there stays.

**The question.** One question for the whole brief, whatever number of changes it holds: `yours` are lines you wrote, `removed` the brain's lines you took out, and `instead` the brain's newer text for lines you changed. **It holds back only those lines.** Everything else goes through while it waits: a new line of the brain's is written, and one it withdrew or withheld is taken out. A newer text is `instead` only when it is plainly for the line you changed: both start with the same words before a colon (`Budget: …`), the brain says that label once in the section, and a line it wrote is gone. In any other case the brain's text is written beside yours, so none is lost. Until the question is answered `@content` isn't recorded, so the brief comes back at the next `sync render --changed`; a scheduled run asks nothing and leaves it.

**The answer** names the question it is for, by its `asked`: `--answer yours|brain --question <asked>` (one without the other → `USAGE`). When the page no longer holds the same changes, or the brain's text for them moved, the answer isn't used and the command asks again with what is there now: what you weren't shown is never decided for you. An answer given twice does nothing more. Cut short, it goes on at the next run, with the answer or without; until it is finished, the other answer to the same question takes its place.
- **`yours`:** your changes stay and aren't asked about again; only the lines in `removed` and `instead` stay out. A later text of the brain's for them is a new line, written beside yours.
- **`brain`:** the lines in `yours` are replaced with the brain's text. The page is saved again first, once, however often the answer is cut and run again, so `--back` returns every one of them. Blocks that aren't text still stay.
- a line of yours can also become knowledge: the skill takes it in as any other text of yours, then gives `--answer yours`.

**The text saved.** Before the first edit of a page, and before the first edit of `--answer brain`, the command saves the sections as they are in `_runs/notion-text/<page id>.<n>.json`, on this computer only: ignored by Git and readable by you alone. It marks which blocks are the brain's; a line it can't tell is marked yours.

**`--back`** gives the edits that return the page to the last text saved, by the same steps. When the page is back, that file is deleted, so a further `--back` returns the one before: every text saved can be reached, newest first. With none left, because the page is already back or the brain never changed it from here → `USAGE`.
- **Your lines** all return, and what you wrote after that text was saved stays. One that is still on the page isn't written again, wherever it is.
- **The brain's lines** go when they weren't there. One that was there returns only if the brief still says it now, and no more often than the brief does. **Text the brain has since withheld, withdrawn or changed never returns:** it may be out for a reason, and the page may be shared. `left_out` counts those lines, and the message says how many and that "write the brief again" writes the brain's text of now; neither quotes them. A line of yours inside one of them returns in its place.
- A toggle the brain added goes when nothing of yours is in it. A deleted block returns as a new block, with a new id and without its comments.
- The brief then waits until it changes in the brain, or for "write the brief again".

**A page without the toggle** follows §5.14.4: the toggles are appended (an Area page; a project page with no toggle headings), or it is `failed`, `SECTION_NOT_FOUND`, which the command records by itself. The agent reports the two failures only it can see with `--failed`: the template's toggles never came, or Notion refused an edit, with its code.

**What it records**, through `sync record`'s steps (§5.14.6), so nobody records a brief by hand:
- `@lines`: `{ "<section, by its English name>": "<words>" }`, one word per line of the brain's in the page's order, the first 12 hex digits of the SHA-256 of its text. `+<word>` is a line of yours you said stays, `-<word>` a line of the brain's you said stays out. No text of yours is recorded, since this goes to Git;
- `@content`, the brief's hash, once it is settled; removed while a question waits;
- `@content_failed`, or its removal; and `@read`.

**A page written by 0.25.0 or before** has `@content` and no `@lines`. There the brain's lines are those its brief, decision log or area read ever held in Git, so the first run asks only about yours.

**Limit.** What you type in a line between the read and the edit of that same line is lost, so the page is read just before it is written. The lines the brief doesn't change are never at risk. A write cut short on one computer and gone on with on another has no record there, so the brain's new lines may be asked about as yours.
