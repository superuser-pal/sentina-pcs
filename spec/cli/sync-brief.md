Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.20 `brain sync brief`: a brief is read before it is written (0.26.0, CC-764)

```text
brain sync brief <id> [--page <folder>] [--answer yours|brain | --back] [--json]
brain sync brief <id> --failed <TEMPLATE_NOT_APPLIED|WRITE_REFUSED> [--code <Notion's code>] [--json]
```

[0191](../../decisions/0191-your-edits-in-notion-count-with-an-undo.md) §4: text in Notion that the brain didn't write is never replaced or deleted. `<id>` is an Area or a project with a page of its own; its **brief** is the `sections` that `sync render` gives it (§5.14.4). The command reads the page's toggles, compares them with what the brain wrote there and what it would write now, and gives the few edits to make. It never writes in Notion: page bodies stay with the agent (0169, 0186), so the agent makes the edits and runs the command again, until it gives none. The same steps hold with a saved token and without one; only who reads the page differs. It runs under the publish lock, needs no pull, and logs nothing.

**The page it compares:**
- **With the brain's token** the command reads the blocks itself. A read that doesn't end → `NOTION_READ_INCOMPLETE`, and nothing is written.
- **Without one**, `--page <folder>` holds the agent's reads: every `.json` file is one reply of Notion's block-children read (`API-get-block-children`), saved as it came. A page of more replies goes on in the next file, by name; a block read again counts from its last read. An empty reply names its block in its file name (`blocks.<block id>.<n>.json`). A scheduled run gives the product's own `<files>/notion/replies` folder ([schedule.md](schedule.md) §5.21.9), whose replies of other tools are passed over. Any other file → `INPUT_INVALID`. **A reply older than 10 minutes, or than the last edits given for that page, doesn't count:** the block is read again. So one read never gives the same edits twice.

`data` = `{ "id", "page_id", "state", … }`, by `state`:

| `state` | With | What it means |
|---|---|---|
| `read` | `read`: `[ { "block", "start_cursor"? } ]` | read the children of these blocks, save the replies and run it again |
| `write` | `saved`, `edits` | make the edits in their order, then read the page again and run it again. `saved` is the file with the page's text from before the first change |
| `asks` | `question`: `[ { "section", "yours", "removed", "instead" } ]` | the brain's own lines are up to date, and the brief holds changes of yours, left as they are: ask once (below) |
| `written` | | the brief says what the brain has; recorded |
| `put_back` | `saved` | after `--back`: the page reads as that file; recorded |
| `failed` | `reason` | exit 1: a section that can't be written (§5.14.4), recorded with `@content_failed` |

**The edits**, each with the ids Notion gave:
- `{ "do": "append", "block", "after", "children" }`: add these blocks inside `block`, right after the child `after`, or at the end with `null`. At most 100 blocks;
- `{ "do": "update", "block", "type", "rich_text", "holds_blocks" }`: replace that block's text. A connection that can't update a block appends one of that type with that text right after it and deletes the old one, never when `holds_blocks` is true: that would delete what is inside;
- `{ "do": "delete", "block" }`: move that block to Notion's trash.

One line of the brief is one block: a heading, a list item (one inside another when it is indented), a quote, a to-do or a paragraph. Lines that read the same keep their blocks, and so their ids, links and comments. A changed line is one `update`; a new one is appended in its place; one that is gone is deleted. New text is added before old text is changed or deleted, and with more than 100 new lines in a section only additions are given until all are there: **a write cut short leaves extra lines, never a missing half, and the next run settles the rest**, also when the brief changed in between. No section is deleted to be written again.

**Whose line it is.** Notion's token says who edited a block last and nobody before, and a write by the brain hides it, so the text decides. The brain's lines are the ones it recorded writing (`notion_published["@lines"]`, below) or gave in edits not settled yet. Every other line is yours, and so are:
- every line on a page the brain never wrote a brief in;
- a line the brain wrote and you changed;
- a second copy of a line the brain wrote once;
- an image, a table, a file or any other block that isn't a line of text, which is never asked about;
- a line of the brain's that holds one of yours inside: it stays while yours is there.

Lines are compared by their words and their links to pages. A change of format alone (bold, colour, kind of list) isn't seen as yours. When you type a line word for word as the brain wrote it before, in place of the brain's, it counts as the brain's.

**An empty brief changes nothing** on a page whose text isn't the brain's: with no lines to say, no edit is given, and what is there stays.

**The question.** One question for the whole brief, whatever number of changes it holds: `yours` are lines you wrote, `removed` the brain's lines you took out, and `instead` the brain's newer text for lines you changed, which waits. Until it is answered `@content` isn't recorded, so the brief comes back at the next `sync render --changed`; a scheduled run asks nothing and leaves it. The answer:
- **`--answer yours`:** your changes stay and aren't asked about again; the brain keeps its other lines up to date around them.
- **`--answer brain`:** your lines are replaced with the brain's text. The page is saved again first, so `--back` returns them. Blocks that aren't text still stay.
- a line of yours can also become knowledge: the skill takes it in as any other text of yours, then gives `--answer yours`.

**The text saved.** Before the first edit of a page, and before `--answer brain`, the command saves the sections as they are in `_runs/notion-text/<page id>.<n>.json`, on this computer only: ignored by Git and readable by you alone. **`--back`** gives the edits that return the page to the last one saved, by the same steps: the brain's lines go, the lines it deleted or changed return, and toggles it added go when nothing of yours is in them. What you wrote after that text was saved stays. A deleted block returns as a new block, with a new id and without its comments. The brief then waits until it changes in the brain, or for "write the brief again". With nothing saved → `USAGE`.

**A page without the toggle** follows §5.14.4: the toggles are appended (an Area page; a project page with no toggle headings), or it is `failed`, `SECTION_NOT_FOUND`, which the command records by itself. The agent reports the two failures only it can see with `--failed`: the template's toggles never came, or Notion refused an edit, with its code.

**What it records**, through `sync record`'s steps (§5.14.6), so nobody records a brief by hand:
- `@lines`: `{ "<section, by its English name>": "<words>" }`, one word per line of the brain's in the page's order, the first 12 hex digits of the SHA-256 of its text. `+<word>` is a line of yours you said stays, `-<word>` a line of the brain's you said stays out. No text of yours is recorded, since this goes to Git;
- `@content`, the brief's hash, once it is settled; removed while a question waits;
- `@content_failed`, or its removal; and `@read`.

**A page written by 0.25.0 or before** has `@content` and no `@lines`. There the brain's lines are those its brief, decision log or area read ever held in Git, so the first run asks only about yours.

**Limit.** What you type in a line between the read and the edit of that same line is lost, so the page is read just before it is written. The lines the brief doesn't change are never at risk.
