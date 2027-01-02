Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.61 `brain notion save` and `brain notion compare`: a saved file of your Notion (0.26.0, CC-770)

```text
brain notion save --output <new file> [--page <link or id>] [--json]
brain notion compare --input <saved file> [--json]
```

**Decisions:** [0190](../../decisions/0190-work-in-notion-with-any-ai-in-0-26-0.md) §4 and §5 (a backup of the space before 0.26.0 touches it, and a deleted field that comes back only by hand); [0169](../../decisions/0169-the-brain-s-program-reads-and-writes-notion-properties-with-your-own-token.md) (the program reads with your token); [0134](../../decisions/0134-the-databases-you-keep-known-placed-under-an-area-and-read-when-the-brain-can-reach-them.md) (your own databases are never copied into the brain: this file is outside it).

`save` reads your Notion space whole and writes it in one JSON file on this computer. `compare` reads the space again and says what differs from that file. **Both only read Notion.** Neither writes in the brain, and neither restores anything (§5.61.5). The file holds the texts and fields of your whole space, readable by anyone who opens it.

**They change no file of the brain** (CC-794), its `.git` included:
- **They run in a brain of another version.** The skills pin (§5.28) doesn't stop them: the first thing to do before an upgrade is to save your Notion, and a brain still on 0.25.0 pins skills that 0.26.0 refuses. They read `brain.json` alone.
- **They finish nothing.** Another command that was cut while it took something in is finished by the next command that isn't one of these two.
- **A refused token isn't noted.** With a `401` they stop with `NOTION_TOKEN_REFUSED`, as every command does, and don't write the refusal record of §5.57.4. The next command that uses the token meets the refusal and notes it.

**Before Notion is called:**
1. `--output` is refused with `OUTSIDE_ROOT` when its folder, links followed, is a folder with a `brain.json` or is under one: this brain or any other. So the file never reaches a brain's backup.
2. It must be an absolute path to a file that isn't there, in a folder that is (`USAGE`).
3. Both need the brain's token (§5.57.4). Without it: `NOTION_TOKEN_NOT_IN_USE`. There is no path through the agent: a read copied by an agent can't be shown to be whole.

`save` is a writing command (§4.1), so it refuses to run by chance on another brain's Notion, and a governing one (§4.2): a scheduled run never makes this copy, only you ask for it. `compare` is a reading one. Calls keep §5.14.15's pace and retries: about 3 a second. A page takes 2 calls or more, so 1,000 pages take about 12 minutes or longer. **Nobody should change the space meanwhile:** the read isn't one instant. Running `compare` right after `save` is the check that nothing moved and that both reads agree.

#### 5.61.1 What is read

**Where it starts.** From each database of `notion.databases`, up its parents to the highest page the token can open: the **top page**. From there down: every page, every database on a page, every row, and every page inside a row. Then the Tasks database of `notion.tasks`, if it wasn't on the way: that database alone, not the pages above it. With `--page`, only that page or database and what is under it, and `scope` is `page`. In a link to a page shown beside its database (`?p=<id>`), it is that page.

| Part | How | Whole when |
|---|---|---|
| a database | `GET /databases/<id>`, then **every** data source it lists, not only the first | each one opened |
| a data source | its fields, with their options and settings; its page templates and which is the default; its rows | the last page of each list, and it isn't in the trash |
| its rows | the query of §5.14.15 with no filter and every field, past Notion's 10,000 by creation time; then the same query with `archive_status` `archived`, since the plain one leaves archived rows out without a word | as there. A row in both answers means that Notion ignored the selector: archived rows are then unread |
| a field's value | from the row. A relation that says `has_more`, and people, a title or a text at Notion's limit of 25 people or mentions, are read again from the page's property endpoint, to the end | the endpoint's last page, and no fewer values than the row gave. A field its data source has and a row or template doesn't give is named, once for each data source |
| a page's text | its **blocks**, level by level to the last, a meeting's notes and transcript and what is inside an `unsupported` block included; and its Markdown (v1, `include_transcript`) | every list of blocks reached its last page |

**The blocks are the page, the Markdown is what you read.** Every block Notion lists is in the page's `blocks`, as Notion gave it, in order and with its `parent`, whatever the Markdown says. Notion's Markdown can leave a block out or stop in a long page, and matching the two could drop one. A block that is a page or a database is there too, for its place. Each block takes about 0.85 KB (measured on made-up blocks of 80 letters): 10,000 blocks are 8.5 MB, against 0.8 MB of Markdown. A file has a limit of 512 million characters, some 600,000 blocks. Past it nothing is written.

**A page with no Markdown can still be complete.** The blocks hold each text with its format and links, each block's type and settings, the order and the nesting, a meeting's transcript included, so the page can be made again from them alone. What they can't hold, the Markdown doesn't give either: it is in `not_given`. So a page whose Markdown didn't come, or came cut (`truncated`), is named in `text_gaps`, counted in the reply, and doesn't make the file incomplete. Its blocks that couldn't be read do. No Markdown is asked for a page with nothing but pages and databases on it: its `text` is `""`.

**A linked view** shows another database's rows and has none of its own. Notion answers for it as for a database, with `data_sources` `[]` (all 450 of the test space's, 2026-12-30), and its documentation doesn't say what `[]` means. So an empty list is never taken for a view on its looks:
1. its views are listed (`GET /views?database_id=<id>`), and each says whose data source it shows: found in the lists of the saved data sources' views (`GET /views?data_source_id=<id>`), else asked (`GET /views/<id>`);
2. that data source has another home (`parent.database_id`): it is a linked view, kept as `views_of` and counted in `linked_views`. Its rows are read once, in their home. It is no gap;
3. its home is this very database: it is a database like any other, and its rows are read;
4. Notion doesn't say, the view can't be opened, or it has nothing but dashboards: `unread`, `no_source`, and the file isn't complete.

This takes one more call for each linked view, and one for each data source. A database that does list a data source with another home is a linked view too. One whose home isn't in the space is named in `outside`: it isn't saved, and that isn't a gap. So are a database that a relation points to (its rows' ids are in the file, not the rows) and one you keep in the brain's registry (`brain.json` `databases`), when they aren't in the file.

**A copy of a synced block** has the original's blocks, read as its own. Notion can answer `404` for the copy's blocks though the original can be read (6 copies of the test space's menu, 2026-12-30). So every copy is asked for its blocks, whatever its `has_children` says, and one that gives none (a `403`, a `404` or an empty list) is read from its original. An empty original counts as empty only when Notion opens it and says `has_children: false`. Otherwise there is text on the page that the file may not have. It is `unread`, `original_not_shared`, with the page's title, and the file isn't complete until you share the original's page with the token or unsync the block.

**The end of a list** is `has_more: false` and nothing else. A list that promises more and gives no cursor, has no `has_more`, says `request_status` `incomplete`, or holds an entry that is no object was not read whole. Nor was an empty list under a block that says `has_children: true`.

**What Notion gives no program, or this file leaves out:**
- **Attached files:** their names only, in `files`. Notion's address for one lasts an hour, so it is kept without its signature and its `expiry_time`. That is the only thing changed in what Notion gives, and only inside its own file objects (`"type": "file"` with `file.url`) and custom emojis, and in the signed addresses of a Markdown. A field, an option or a text of yours is never recognised by its name: a field called `expiry_time` is a field like any other.
- **Blocks with no content in the API** (`unsupported`, such as a button): named in `not_given`, with their page and type. So is a formula or rollup Notion answers `unsupported` or `incomplete`, with its field: Notion works it out, so there is nothing to restore.
- **The trash, comments, a page's history, views with their filters, page layouts, automations, agents and who has access.** They aren't asked for, and are in no list of the file.
- **A relation to a database not shared with the token.** Notion leaves the field out of the data source and out of its rows without a word, so nothing can name it.
- **Pages outside the space,** also when a page links to them.
- **A page never shared with the token,** or a link to one: Notion says nothing about it.

#### 5.61.2 Complete, incomplete, stopped

| | When | The file | Exit |
|---|---|---|---|
| **Complete** | every list was read to its last page and nothing failed: `unread` is empty | written, `complete` `true` | 0 |
| **Not complete** | something couldn't be read: each is in `unread` | written, `complete` `false`. The reply starts `NOT COMPLETE` | 1 |
| **Stopped** | Notion stopped answering: a call with no answer or a `429` after its retries, or three failures (`5xx`) in a row; for the Markdown, a `429` after its retries, or three pages in a row with no answer or a `5xx`; a refused token (`NOTION_TOKEN_REFUSED`) | **none**, not even a part: `NOTION_READ_INCOMPLETE`, with how many pages were read | 3 |

The file gets its name only once it is whole on the disk, so a computer that stops in the middle leaves no file with that name.

`unread[]`: `{ "what", "id", "title", "inside", "field"?, "why", "status" }`. `what` is `page`, `database`, `data_source`, `blocks`, `field`, `rows`, `archived_rows` or `templates`. `why`:

| `why` | Means |
|---|---|
| `not_shared` | `403` or `404`: the token can't open it, or it is gone |
| `refused` | another `4xx` |
| `notion_error` | a `5xx` after the retries, or a reply that isn't whole: no list, no next page where one was promised, fewer values than before |
| `in_trash` | the page, database or data source is in the trash |
| `no_source` | a database that lists no data source, and Notion doesn't say whose rows it shows |
| `original_not_shared` | a copy of a synced block whose original the token can't open, above |
| `too_many` | past what Notion gives, and the read can't go on |
| `selector_ignored` | archived rows, above |
| `not_in_place` | a database the brain knows, under a top page that was read whole, that was on none of its pages. It is read on its own, but something around it may be missing |

#### 5.61.3 The file

One line of JSON, readable only by your user on macOS (`0600`):

| Key | Holds |
|---|---|
| `format` | `1` |
| `scope` | `space`, or `page` with `--page` |
| `started`, `finished` | the times of the read |
| `complete`, `unread`, `files` | above |
| `not_given[]` | `{ page, title, type, block or field }` |
| `text_gaps[]` | `{ page, title, why, status }`: `why` as in `unread`, or `no_answer`, or `truncated` |
| `roots[]` | `{ id, kind, above }`: where the read started, and what is above it (`workspace`, `not_shared`, `not_asked`, `not_in_place`) |
| `databases[]` | `{ id, inside, title, object, sources, views_of }` |
| `sources[]` | `{ id, inside, title, object, default_template }`: `default_template` is the id of its default page template, or `null`; `object.properties` is every field with its settings |
| `pages[]` | `{ id, inside, kind, title, object, text, blocks }`: `kind` is `page`, `row` or `template`; `object` is Notion's page, its fields whole; `text` its Markdown, or `null`; `blocks` every block under it, nested ones after what holds them |

`inside` is the id of what holds it: a page for a page or a database, a database for a data source, a data source for a row or a template; `null` for a root. Ids are 32 digits, no dashes. Nothing of the brain, and no token, is in it. The read and these lists are `src/lib/space-read.ts`; CC-771 pairs a space with its copy from them.

`save`'s `data`: `{ output, scope, complete, counts, unread, text_gaps, outside, left_out, notion }`, `counts` `{ databases, data_sources, linked_views, rows, pages, templates, files, not_given, text_gaps }`, a linked view not counted as a database.

**It is not a full backup, and every reply says so,** complete or not. `left_out` is always `["attached_files", "trash", "comments", "page_history", "views", "page_layouts", "automations", "agents", "access", "not_shared", "relations_to_databases_not_shared", "outside_the_space"]`. `outside[]` is `{ source, title, database }`; `source` or `database` is `null` when it isn't known. The text ends by asking for an export by hand, with its files, from Notion's settings, before anything is deleted. An agent passes that on with the result.

#### 5.61.4 `notion compare`

It reads from the file's `roots`, as `save` does, and pairs the two:
1. **by id;** a page back from the trash keeps its id;
2. **then by place:** two parts neither of which has a pair, of one kind, with the same title, inside a paired parent, when each is the only one so. That is a page made again from the file. Two rows with one title made again are never guessed: they read as missing and new.

| In the reply | Means |
|---|---|
| `missing`, `added` | in the file and not in Notion now; in Notion now and not in the file |
| `changed[]` | `fields`: `{ name, change }`, `missing`, `added`, `type` or `changed`, for a data source its fields and for a page its values; `parts`: `title`, `description`, `text`, `icon`, `cover`, `place`, `archived`, and for a data source `default_template` |
| `not_compared` | one of the two reads doesn't have it, or a part above it, so it is called neither missing nor new |
| `complete`, `unread` | of each read, `file` and `now` |
| `same` | `true` only when both reads are complete and every list above is empty |

A field missing from the data source is told once there, not again on each row. **Made again with no values, it is told on every row that had one.** Not compared, since a restore can't set them or Notion works them out: ids (a link or relation to a paired page counts as the same), who made or edited something and when, formulas, rollups, unique ids, buttons, an attached file's content (its name is), the order of a relation's, a person field's or a multi-select's values, and a page's or database's own settings (locked, inline, public address). What isn't compared is told by a field's type or by its place in Notion's reply, never by a name you can give. A link to a page counts as the same whatever title is in it; its `?…` and `#…` are compared.

**A page's text** is its Markdown and its blocks. Where one of the reads has it in `text_gaps`, the blocks alone are compared.

Exit 0 when `same`, else 1. A file that `save` didn't write, or cut short, is `INPUT_UNREADABLE` or `INPUT_INVALID`, and Notion isn't called.

#### 5.61.5 Restoring from the file

By hand, or by the agent through its own connection, after your yes. Then `notion compare`.

| Lost | The way back |
|---|---|
| a page, a row or a database | first, Notion's trash: it comes back with its id and links. Gone from there: made again from the file, a page from `text`, or from `blocks` where `text` is `null`, cut or leaves something out, a row from `object.properties`, a database from its `sources`. It has a new id, so a relation to it is set again |
| **a field** | **by hand only, in Notion's settings for that database,** where deleted fields are listed: it comes back with its values (tried on 2026-12-30). Made again by a program it is new and empty: its values are then set again, row by row, from the file |
| which template is the default | by hand, in the database's menu of templates: `default_template` says which it was |
| an attached file | from Notion's trash with its page, or from an export made by hand in Notion, with its files, before anything was deleted. It isn't in this file |

#### 5.61.6 Tests

On a stand-in Notion (`UB_TEST_NOTION_API`), never the real one: a space with nested pages and blocks, a linked view, two data sources, archived rows, templates, long relations and lists of several pages is saved whole; each kind of failure gives a file that isn't complete and names it, and each kind of stop gives no file; every block is in the file, whatever the Markdown leaves out; a database with no data source listed is a linked view only when Notion says whose rows it shows, and its rows are read when they are its own; a synced copy is read from its original; a page with no Markdown is named and counted, and three in a row stop the read; a list whose end isn't sure, a page or data source in the trash and a field a row doesn't give are named; an `--output` in this brain, another brain, a folder under one or a link into one is refused with no call; no call writes; the token and a file's signature are in no output; fields and options named like Notion's own keys are saved, and a change in each is found. `compare` finds the page, the database and the field that were deleted, and the page made again. The proof on Notion itself is `node eval/notion-save/prove.mjs`, which writes only under the test space's Scratch page (`eval/notion-save/README.md` says how to give it the token).

**Language** ([language.md](../language.md)): what a person reads is in the brain's language. `what`, `why`, `kind`, `change` and every key are the same in both.
