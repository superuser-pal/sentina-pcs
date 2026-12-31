# A copy of a brain that can only reach a copy of its Notion (0.26.0, CC-771)

```text
node --experimental-strip-types scripts/brain-copy.mjs make --brain <folder> --space <saved file> --copy-page <link> --to <new folder> [--retired <file>]
node --experimental-strip-types scripts/brain-copy.mjs run --copy <folder> -- <command> [<argument>...]
```

**Decision:** [0190](../decisions/0190-work-in-notion-with-any-ai-in-0-26-0.md) §4: a release is rehearsed on a copy of the author's brain pointed at a copy of their space, and stops when it touches anything outside the copy.

A tool of this repository, not a `brain` command: it isn't in the package. `make` reads the original and makes the copy. `run` starts a command inside the copy, after looking again. **When something isn't sure, both refuse and say why** (exit 3; 2 for a wrong command). They write nothing in the original, and `make` leaves nothing behind when it refuses.

## 1. Before it: what the owner does by hand

1. **Save the original:** `brain notion save --output <file>` in the original brain ([notion-save.md](cli/notion-save.md)). It must end complete.
2. **Duplicate the top page** in Notion right after, and wait until it has finished. A database of the space that isn't under the top page, such as Tasks, is duplicated too and moved under the duplicate. Its relations then still point at the original: set each one again to the copy's database.
3. **Move the duplicate** out of the original, if it landed inside it.
4. **Make a new connection** (an internal integration), and give it the duplicate only. Never the brain's own.
5. **Give the token** without typing it on the command line:

   ```sh
   ( read -rs NOTION_TOKEN && export NOTION_TOKEN && node --experimental-strip-types scripts/brain-copy.mjs make … )
   ```

   It waits for the token: paste it, nothing shows, and press Enter.
6. **Answer for each id with no pair** (§3).

## 2. The connection

It is refused unless all of this holds:

- it opens the copy's top page, which isn't in the original's saved file, nor inside a page of it, and what is above it answers `404`;
- **every** page, row, template, database and data source of the original's file answers `404`, asked one by one. Another answer, or none, is a refusal: about a third of a second for each;
- everything Notion's search gives it is inside the copy. The search may leave something out, so it is beside the questions above, not in their place;
- the copy is read whole, as `notion save` reads, with nothing unread.

**The copy in Notion itself must not lead back.** Refused, each one named: a field the original has and the copy doesn't show (Notion hides a relation to a database the connection can't open), or with another type; a relation to a database or a row outside the copy; a view of a database outside it; a synced block whose original is outside it. Links and mentions of the original left in the copy's text are counted and told: the program can't follow them.

## 3. The ids

A page of the copy is paired with the original's **by its place:** the same kind and title, inside a paired parent, when it is the only one. Several with one title are told apart by their fields and text. Blocks are paired by their order, on two pages with the same blocks. A field is paired by its name.

Each id in the brain is changed to its pair in every text file and file name, with or without dashes, in small or capital letters. A source's `content_hash` and the hashes of `_agreed/state.json` follow the text when they matched before.

**An id with no pair is named, with its files, and stops the run:** a page in the trash, a page outside the space, a view (`?v=`), one of two rows that are the same, or an id that isn't Notion's. The owner repairs the copy, or puts the ids the copy can do without in a file for `--retired`, one on each line (`#` starts a comment). Each becomes an id that opens nothing. Not asked about: a person's id, which is one in both spaces, and the examples in the product's own skill files, which stay as shipped when they match `skills.lock.json`.

**Then everything is searched for what is left** of the original: any of its ids in another form (other separators, `%2D`, `\u002d`, `&#45;`, UTF-16, joined to other letters), its folder's path (whole, from `~` or `$HOME`, coded, or by `../`), and a Notion token. One found stops the run.

## 4. The files

| In the original | In the copy |
|---|---|
| `.git`: remotes, hooks, worktrees, alternates, history | none of it is read. A new repository with one commit and no remote |
| a symbolic link, another repository or a submodule inside, anything that isn't a plain file | refused, named |
| a hard link | a file of its own |
| `.env*`, `.envrc`, `.npmrc`, `.netrc`, `.mcp.json`, `.codex/`, `.claude/settings.local.json`, `.claude/worktrees/`, `_runs/`, `_weekly/attempt.json`, `node_modules/`, an editor's folder | left out, and told |
| `.claude/settings.json` | only `autoMemoryEnabled` and the deny rules |
| `brain.json`: `notion.token`, `settings.schedule`, `settings.weekly.schedule`, `settings.switches`, `settings.status_line` | taken out; `settings.push` is `remind`; a Google Sheet has `write` `no` |
| the folders of `repos` and `factories`, and the drop folder | a folder that isn't there, inside the copy's |
| its own path in any text | the copy's path |

`--to` is a new folder, outside the original, any brain and any Git repository. It holds `brain/`, and beside it `record.json` (the original's ids, paths and database titles), `calls.log` and `notion-mcp.json`. Delete the folder when the rehearsals end. A brain that changes while it is read is refused.

The history isn't copied: the old commits hold the original's ids and could bring them back. So what the brain reads from its history starts at the copy.

## 5. `run`

Before each command it looks at the copy again. It refuses when there is a link, a file shared with another name, a Git remote or a setting that can add one, alternates, a hook or a file that names the original, a path in `brain.json` outside the copy, a token's name, a schedule on this computer that runs on the copy, or a token in the password store under the copy's name. It then asks Notion again (§2: the top page, the original's roots, databases and data sources, and the search).

The command runs in the copy's folder:

- **Notion** is [the guard](../eval/guard/README.md), with the copy's top page as its root. The program reaches it through `UB_TEST_NOTION_API` and never holds the token. A call outside the copy is refused and never sent.
- **The schedule and the password store** are off (`UB_SCHEDULE_PLATFORM=other`): nothing is installed, and no token is read or saved.
- **Its variables** leave out Git's folders, everything of the brain, of Notion and of the scheduled sign-in, and any that names the original or holds a token. `BRAIN_DIR` is the copy.
- **`claude`** gets `--strict-mcp-config` with one Notion connection, through the guard. One with its own `--mcp-config` is refused, and so is `codex`, whose settings bring connections this tool can't replace.

## 6. What it can't prove

- **A person, or an agent with its own connection to Notion, can still write in the original.** Only what `run` starts goes through the guard. An agent started from a shell under `run`, or outside it, has its own connections.
- **A command runs as you, on your computer:** it can open the original's folder if it is told to. Compare CC-770's file and the original's Git before and after (CC-793).
- **What nobody's connection can see:** a relation to a database that neither token opens; a link inside a zip, a PDF, an image or a coded text.
- **The connection's access later:** `run` asks each time, not in between.
- **How Notion duplicates.** It was tried on a made-up Notion only. The first real duplicate shows whether titles, order and relations come out as here; if they don't, `make` refuses.
- **Schedules, linked repositories, connected apps, Codex and the old history** aren't rehearsed on the copy.

## 7. Tests

`tests/brain-copy.test.mjs`, on made-up brains and the made-up Notion: from the copy, a write to the original space is refused and never sent, a push doesn't reach the backup, and a schedule isn't installed; the original's files, its Git included, are the same after; each way back of §2 to §5 is planted and refused, in `make` and again in `run`.
