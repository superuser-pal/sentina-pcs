Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.20 `brain sync brief`: a brief is read before it is written (0.26.0, CC-764)

```text
brain sync brief <id> [--page <folder>] [--answer yours|brain --question <asked> | --back] [--json]
brain sync brief <id> --failed <TEMPLATE_NOT_APPLIED|WRITE_REFUSED> [--code <Notion's code>] [--json]
```

[0191](../../decisions/0191-your-edits-in-notion-count-with-an-undo.md) §4: text in Notion that the brain didn't write is never replaced or deleted. `<id>` is an Area or a project with a page of its own, or a weekly review with an Inbox row ([The week's row](#the-weeks-row), below); its **brief** is the `sections` that `sync render` gives it (§5.14.4). The command reads the page's toggles, compares them with what the brain wrote there and what it would write now, and gives the few edits to make. **With the brain's token in use the program makes the edits itself** ([0199](../../decisions/0199-the-notion-token-is-a-setup-step-and-the-program-writes-what-the-agent-retypes.md) §3; [The program makes the edits](#the-program-makes-the-edits), below). Without one, the agent makes them and runs the command again, until it gives none. The rules of whose line it is are the same on both paths. It runs under the publish lock, needs no pull, and logs nothing.

**The page it compares:**
- **With the brain's token** the command reads the blocks itself. A read that doesn't end → `NOTION_READ_INCOMPLETE`, and nothing more is written. When the page changes while it is read (a block shows in two places, or is gone before what is inside it is read), it is read again from its start, up to 3 times in a row, and then the same error says so. With `--page`, the agent's path is taken, with a token too.
- **Without one**, `--page <folder>` holds the agent's reads: every `.json` file is one reply of Notion's block-children read (`API-get-block-children`), saved as it came. A page of more replies goes on in the next file, by name; a block read again counts from its last read. An empty reply holds no block, so its file name does: `blocks.<block id>.<n>.json`, or the hook's own name. A scheduled run gives the product's own `<files>/notion/replies` folder ([schedule.md](schedule.md) §5.21.9), whose replies of other tools are passed over. Any other file → `INPUT_INVALID`. **A reply older than 10 minutes, or than the last edits given for that page, doesn't count:** the block is read again. So one read never gives the same edits twice.

`data` = `{ "id", "page_id", "state", … }`, by `state`:

| `state` | With | What it means |
|---|---|---|
| `read` | `read`: `[ { "block", "start_cursor"? } ]` | read the children of these blocks, save the replies and run it again |
| `write` | `saved`, `edits` | make the edits in their order, then read the page again and run it again. `saved` is the file with the page's text from before the first change |
| `asks` | `asked`, `question`: `[ { "section", "yours", "removed", "instead" } ]` | the brain's own lines are up to date, and the brief holds changes of yours, left as they are: ask once (below) |
| `written` | | the brief says what the brain has; recorded |
| `put_back` | `left_out`, `not_back`, `kept`? | after `--back`: the page is back as it was saved, but for `left_out` lines the brain no longer says and the blocks of `not_back`; recorded. `kept` is the saved file, when it stays (below) |
| `stopped` | `reason`, `code`? | the program only, exit 1: it stopped before the end (below) |
| `waits` | `reason` `PUBLISH_ASK` | a scheduled run, and `settings.publish` isn't `auto`: nothing was read or written (below) |
| `failed` | `reason`, `code`? | exit 1: a section that can't be written (§5.14.4), recorded with `@content_failed` |

**The edits**, each with the ids Notion gave:
- `{ "do": "append", "block", "after", "children" }`: add these blocks inside `block`, right after the child `after`, or at the end with `null`. At most 100 blocks;
- `{ "do": "update", "block", "type", "rich_text", "holds_blocks" }`: replace that block's text. A connection that can't update a block appends one of that type with that text right after it and deletes the old one, never when `holds_blocks` is true: that would delete what is inside;
- `{ "do": "delete", "block" }`: move that block to Notion's trash.

One line of the brief is one block: a heading, a list item (one inside another when it is indented), a quote, a to-do or a paragraph. Lines that read the same keep their blocks, and so their ids, links and comments. A changed line is one `update`; a new one is appended in its place; one that is gone is deleted. New text is added before old text is changed or deleted, and with more than 100 new lines in a section only additions are given until all are there: **a write cut short leaves extra lines, never a missing half, and the next run settles the rest**, also when the brief changed in between. No section is deleted to be written again.

<a id="the-program-makes-the-edits"></a>

**The program makes the edits (0.26.0, CC-806).** It never answers `read` or `write`. It reads the page, works out the edits, makes them in their order, reads the page again, and so on until nothing is left. Its reply has `made`, how many edits Notion took in this run, and `saved` when it made any.
- **Read just before each edit.** Before it changes or deletes a block, or adds lines after one, it reads that block again, and what is inside one it deletes. When the block isn't as the plan read it (its words, their form, its tick, its place, what it holds, or it is gone), the edit isn't made: the page is read again and planned again. So a line you edited meanwhile is yours, by the rule below, and goes in the one question. **Limit:** what you type in that same line between this read and the edit, under a second, is lost.
- **One call for each edit,** never sent twice in a run, but after a `429`, which Notion refuses whole: `PATCH /blocks/<block>/children` with `children` and, after a block, `position` `{ "type": "after_block", "after_block": { "id": … } }` (Notion's API from version 2026-03-11 has no `after`); `PATCH /blocks/<block>` with the type's `rich_text`, which leaves a tick, a colour and what is inside as they are; `PATCH /blocks/<block>` with `in_trash: true`.
- **An edit whose end isn't known** (no answer, a `5xx`, a `409`) → `stopped`, `NO_ANSWER`. The next run reads the page first, as every run does, so an edit that arrived isn't made again (0146). While its lines aren't on the page and less than 10 minutes have passed, the next run stops before it adds lines in that same place: `stopped`, `RECENT`.
- **An edit Notion refuses** (any other `4xx`): the page is read and planned once more, since you may have moved or deleted that line. When nothing can be made then either, a brief is `failed`, `WRITE_REFUSED`, with Notion's `code`, recorded as `--failed` records it; a week's row is `stopped`, `REFUSED`, and comes back at the next publish. A `401` or a `403` is about the token, not the text: `stopped`, `REFUSED`, at once, with nothing recorded as failed. The same end as a refused brief, with no `code`, when Notion took every edit and the page read again still asks for the same ones.
- **`stopped`, `BUSY`:** Notion asks to wait longer than a command may. **`CHANGING`:** the page was still changing after 20 rounds.
- **Stopped or cut anywhere,** the page has extra lines at most, never a missing half. Nothing is recorded as written, and the same command finishes it.
- **A scheduled run** (`UB_RUN_JOB` set) writes only when `settings.publish` is `auto` (0051), on both paths: otherwise `waits`, exit 0, before anything is read. `--answer` and `--back` are your word: `NOT_IN_A_JOB` there. A brief that holds changes of yours ends in `asks`, exit 0: the brain's own lines are up to date, and the question waits for a session.

**On the hosted connection with no token** nobody can write a brief or the row's new text: that connection has no tool for blocks. The skill doesn't start, says so once for the whole request with the words of 0199 §4, and records nothing. The text stays in the brain, and stays due.

**Whose line it is.** Notion's token says who edited a block last and nobody before, and a write by the brain hides it, so the brain keeps its own record. One rule decides, in every run, answer and `--back`: **a line is the brain's when the record says the brain put that text in that block; every other line is yours, and in doubt it is yours.** Its words alone never make a line the brain's, so a line of yours that reads the same as one of its lines is told from it, whoever wrote it first.
- **The record** is `_runs/notion-text/<page id>.record.json`, on this computer only: which blocks are the brain's and which are yours, by id, with the hash of the brain's text in each; what the last edits given put in which block; and between which blocks each new line was to go. It holds no text of yours. **It is written before the edits are given**, so a write cut at any step is known at the next read.
- **A new block** (Notion gives it its id) is the brain's when it holds a text the last edits added, in the place they gave it. By the program it is known sooner: Notion's answer to the edit has the new blocks' ids, which are noted as the brain's when their words are the ones sent, so moving one doesn't make it yours. Anywhere else it is yours: a line you copied; one of the brain's you cut and pasted; and a new line of the brain's that you moved or changed before the next run read it, which looks the same as one you typed. It is asked about and never deleted; the brain's own text is written again in its place. A line you drag after it was read keeps its id, and so stays whose it was.
- **An answer passes a line on:** with `--answer brain`, a line of yours that the brain's text now says word for word becomes the brain's, without an edit. `--back` does the same the other way.
- **The record is used when it matches `notion_published["@lines"]`** (below), which goes to Git. On another computer, or when the file is gone, the first run goes by `@lines` instead: by text, in the page's order, then by text alone.

So these are yours: every line on a page the brain never wrote a brief in; a line the brain wrote and you changed; and a copy you typed of one of its lines. A line inside one of yours is asked about like any other, and one of the brain's that you dragged there is still the brain's. An image, a table, a file or any other block that isn't a line of text is never touched or asked about. A line of the brain's that holds one of yours inside keeps its block while yours is there: when the brain withdraws that line, its words are replaced with "The brain took its line out here.", in the space's language.

Lines are compared by their words and their links to pages. A change of format alone (bold, colour, kind of list) isn't seen as yours. One case can't be told apart: after a write was cut, a line you type word for word as a missing one, where it was to go. When several new lines were to go in that gap, any of them typed anywhere in the gap counts, not only one in its exact place. It counts as the brain's.

**An empty brief changes nothing** on a page whose text isn't the brain's: with no lines to say, no edit is given, and what is there stays.

**The question.** One question for the whole brief, whatever number of changes it holds: `yours` are lines you wrote, `removed` the brain's lines you took out, and `instead` the brain's newer text for lines you changed. **It holds back only those lines.** Everything else goes through while it waits: a new line of the brain's is written, and one it withdrew or withheld is taken out. A newer text is `instead` only when it is plainly for the line you changed: both start with the same words before a colon (`Budget: …`), the brain says that label once in the section, and a line it wrote is gone. In any other case the brain's text is written beside yours, so none is lost. Until the question is answered `@content` isn't recorded, so the brief comes back at the next `sync render --changed`; a scheduled run asks nothing and leaves it.

**The answer** names the question it is for, by its `asked`: `--answer yours|brain --question <asked>` (one without the other → `USAGE`). When the page no longer holds the same changes, or the brain's text for them moved, the answer isn't used and the command asks again with what is there now: what you weren't shown is never decided for you. An answer given twice does nothing more. Cut short, it goes on at the next run, with the answer or without; until it is finished, the other answer to the same question takes its place.
- **`yours`:** your changes stay and aren't asked about again; only the lines in `removed` and `instead` stay out. A later text of the brain's for them is a new line, written beside yours.
- **`brain`:** the lines in `yours` are replaced with the brain's text. The page is saved again first, once, however often the answer is cut and run again, so `--back` returns every one of them. Blocks that aren't text still stay.
- a line of yours can also become knowledge: the skill takes it in as any other text of yours, then gives `--answer yours`.

**The text saved.** Before the first edit of a page, and before the first edit of `--answer brain`, the command saves the sections as they are in `_runs/notion-text/<page id>.<n>.json`, on this computer only: ignored by Git and readable by you alone. It marks which blocks are the brain's; a line it can't tell is marked yours.

**`--back`** gives the edits that return the page to the last text saved, by the same steps. **That file is deleted only when each of your lines in it is on the page, word for word,** so a further `--back` returns the one before: every text saved can be reached, newest first. **A block that isn't text** (a table, an image, a file) and is no longer in the brief can't be written back by the brain. Then the file isn't deleted: it is set aside as `<page id>.<n>.kept.json`, which no later `--back` takes, `kept` gives its path and `not_back` the type of each such block, by Notion's name. The message says so, and that Notion's trash or the page's version history has the block: the file holds which block it was, not what was inside. With none left, because the page is already back or the brain never changed it from here → `USAGE`.
- **Your lines** all return, and what you wrote after that text was saved stays. One that is still on the page as it was isn't written again, wherever you dragged it. One that was replaced, deleted or changed since returns, also when you were the one who changed it, or typed the same words again elsewhere: both stay.
- **The brain's lines** go when they weren't there. One that was there returns only if the brief still says it now, and no more often than the brief does. **Text the brain has since withheld, withdrawn or changed never returns:** it may be out for a reason, and the page may be shared. `left_out` counts those lines, and the message says how many and that "write the brief again" writes the brain's text of now; neither quotes them. A line of yours inside one of them returns in its place.
- A toggle you deleted returns, with its lines. One the brain added goes when nothing of yours is in it. A line with no words is never written back, and one of yours that holds others (a toggle with no title) is never given any. A deleted block returns as a new block, with a new id and without its comments.
- The brief then waits until it changes in the brain, or for "write the brief again".

**A page without the toggle** follows §5.14.4: the toggles are appended (an Area page; a project page with no toggle headings), or it is `failed`, `SECTION_NOT_FOUND`, which the command records by itself. The agent reports the two failures only it can see with `--failed`: the template's toggles never came, or Notion refused an edit, with its code.

**What it records**, through `sync record`'s steps (§5.14.6), so nobody records a brief by hand:
- `@lines`: `{ "<section, by its English name>": "<words>" }`, one word per line of the brain's in the page's order, the first 12 hex digits of the SHA-256 of its text. `+<word>` is a line of yours you said stays, `-<word>` a line of the brain's you said stays out. No text of yours is recorded, since this goes to Git;
- `@content`, the brief's hash, once it is settled; removed while a question waits;
- `@content_failed`, or its removal; and `@read`.

**A page written by 0.25.0 or before** has `@content` and no `@lines`. There the brain's lines are those its brief, decision log or area read ever held in Git, so the first run asks only about yours. A copy you typed there of a line the brief ever had counts as the brain's.

**Limit.** What you type in a line between the read and the edit of that same line is lost, so the page is read just before it is written, and by the program each line too. The lines the brief doesn't change are never at risk.

**When the record is lost in the middle of a cut write** (its file deleted, or the write gone on with on another computer), the brain can't tell the lines that write had added from yours. Then:
- the new and changed lines already on the page are asked about as yours, and the brain's text for them is written again, so they are there twice. One with a label (`Budget: …`) isn't doubled: the question shows the same text under `yours` and `instead`;
- with `--answer yours`, or with no answer, **they stay, also after the brain withdraws or withholds that text.** `--answer brain` takes them out;
- none of your own lines is deleted without your answer, but for one that reads word for word as a line `@lines` has and the page no longer shows elsewhere: that one counts as the brain's.

So finish a cut write on the computer that began it: run the command again there. A record lost between writes, with nothing cut, does none of this: `@lines` has every line. Only `--back` may then write a line of yours a second time: when it can't tell that a line on the page is the one it saved, it gives you both.

##### The week's row

**With a weekly review's id** (0.26.0, CC-769; with the token written by the program, CC-806; [weekly-review.md](../weekly-review.md) §15.7) the same steps write its Inbox row, by the same rule of whose line it is. What differs:
- **The whole page is one section,** `row` in `@lines` and in the record, and its blocks are read down to the inside of each item, and of a column (`column_list`, `column`). An item is one to-do that holds its **Show the change** toggle and its **Your note:** line.
- **It asks nothing,** so it has no `asks`, and `--answer` → `USAGE`. Your text stays, as after `--answer yours`. A line of the brain's that you took out or changed stays out while its words are the same; `-<word>` in `@lines` keeps it.
- **An item is known by its label,** not by its words: a changed `A1` is one `update` of its to-do, so its tick, its note and what you typed in it stay. No second to-do with a label is added while one is on the page, at any depth: an item inside another block is updated there. The brain's lines follow the page's order when you dragged them.
- **A row with no lines recorded** (a new one that got part of its text, or one from before 0.26.0): the brain's lines are those of the report, as it is now and as Git has it. So the missing ones are added and none is there twice.
- **When only the one action's line is due** (weekly-review.md §3.6), or only text from an earlier row, no other line of the brain's changes.
- **Rows that go first.** When an item moved here from an earlier row, that row's page is read too, and `read` can name its blocks. Asked for a row that others wait for, the command writes those first, oldest week first, so `edits` can be for another week's page: make them as they are and run it again. An earlier row isn't written while the latest review, which took its items, has no page yet → `USAGE`: publish that one first. An earlier page that is gone gives nothing.
- **A copy is saved** at the start of each write, and `--back` works as for a brief.
- **What it records:** `@lines`, `@content`, `@row_text` ([sync-render.md](sync-render.md)) and `@carried`, the proposals whose text of yours came along, so it comes once. `@content` and `@row_text` are removed before the first edits of a changed report, so a cut write comes back in the next `sync render --changed`.
- **A row that must be written whole,** because of something excluded (weekly-review.md §15.8) → `USAGE`; that is `sync render --row-state`'s. `--failed` → `USAGE`: an edit Notion refused is left, and the row comes back.
