# A copy of a brain that can only reach a copy of its Notion (0.26.0, CC-771)

```text
node --experimental-strip-types scripts/brain-copy.mjs make --brain <folder> --space <saved file> --copy-page <link> --to <new folder> [--retired <file>]
node --experimental-strip-types scripts/brain-copy.mjs run --copy <folder> -- <command> [<argument>...]
```

**Decision:** [0190](../decisions/0190-work-in-notion-with-any-ai-in-0-26-0.md) §4: a release is rehearsed on a copy of the author's brain pointed at a copy of their space, and stops when it touches anything outside the copy.

A tool of this repository, not a `brain` command: it isn't in the package. `make` reads the original and makes the copy. `run` starts a command inside the copy, after looking again, in a system sandbox that can't open the original.

**It works on macOS only.** Elsewhere this tool has no sandbox as strong, so `make` and `run` both refuse with that reason before they read, make or start anything: a copy that nothing can hold isn't made.

**Never open the copy, start an agent in it or run Git in it outside `run`,** not even to look. A command can leave a file there that starts a program when something else opens the folder: a Git setting on a plain `git status`, an agent's hook, an editor's task. Nothing would hold that program. **When something isn't sure, both refuse and say why** (exit 3; 2 for a wrong command). They write nothing in the original, and `make` leaves nothing behind when it refuses.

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
7. **Sign in to Claude Code for the copy.** In a terminal outside the copy, run `claude setup-token`, follow it in the browser, and give `run` the token it prints in `CLAUDE_CODE_OAUTH_TOKEN`, the same way as in step 5. The everyday sign-in can't be used: the Mac's Keychain is out of reach in the sandbox. This token can't open claude.ai's connectors. The tool makes Claude Code's settings folder itself (§4).
8. **Look at the copy's automations, buttons and connected apps in Notion,** and turn off each one that writes outside the copy. The program can't see them, and Notion runs them itself: a change in the copy could start one.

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

**Then everything is searched for what is left** of the original: any of its ids in another form (other separators, `%2D`, `\u002d`, `&#45;`, UTF-16, joined to other letters), its folder's path, and a Notion token. One found stops the run. A path is read without quotes and escapes, with `.` and `..` followed and links resolved, from `~`, `~<user>` or `$HOME`, coded or whole.

**This search is a warning, not the wall:** a script can build a path in more ways than a search can list. What keeps a command away from the original is the sandbox (§5).

## 4. The files

| In the original | In the copy |
|---|---|
| `.git`: remotes, hooks, worktrees, alternates, history | none of it is read. A new repository with one commit and no remote |
| a symbolic link, another repository or a submodule inside, anything that isn't a plain file | refused, named |
| a hard link | a file of its own |
| `.env*`, `.envrc`, `.npmrc`, `.netrc`, `.mcp.json`, `.codex/`, `.claude/settings.local.json`, `.claude/worktrees/`, `_runs/`, `_back/` (settings kept by a step back, which the next upgrade would turn on again), `_weekly/attempt.json`, `node_modules/`, an editor's folder, in any capitals | left out, and told |
| `AGENTS.md`, `brain.json` and the like in other capitals | refused, named |
| `.claude/settings.json` | only `autoMemoryEnabled` and the deny rules |
| `brain.json`: `notion.token`, `settings.schedule`, `settings.weekly.schedule`, `settings.switches`, `settings.status_line` | taken out; `settings.push` is `remind`; a Google Sheet has `write` `no` |
| the folders of `repos` and `factories`, and the drop folder | a folder that isn't there, inside the copy's |
| its own path in any text | the copy's path |
| its backups' paths and addresses in any text (each remote of its Git, to fetch and to push) | a folder that isn't there |

`--to` is a new folder, outside the original, any brain and any Git repository. It holds `brain/`, and beside it `record.json` (the original's ids, paths, backups and database titles), `calls.log`, `notion-mcp.json`, `gitconfig`, and the folders `home`, `tmp`, `folders`, `schedule` and `claude` (Claude Code's settings) of §5. `record.json` keeps the identity of each folder a command writes in. It can't be in the original's backup either. Delete the folder when the rehearsals end. A brain that changes while it is read is refused.

The history isn't copied: the old commits hold the original's ids and could bring them back. So what the brain reads from its history starts at the copy. To rehearse the step back to 0.25.0 ([skills-delivery.md](skills-delivery.md) §8.4), make the copy while the brain is still on 0.25.0: its one commit then holds the files that `brain upgrade --back` reads. A copy made after the upgrade refuses that step. Nor is it made from a brain already run on an unreleased `main`: its briefs were written before the program recorded their lines, so it would ask once about every line with a link, which no user of a published version sees.

## 5. `run`

**The wall is macOS's sandbox** (`sandbox-exec`), for the command and everything it starts. It denies all but what is named:

- **Files:** nothing under `/Users`, `/Volumes`, the home folder or the shared temporary folders is read, except the copy's `brain`, `home`, `folders`, `tmp`, `schedule` and `claude`, the program and this repository. A program installed with npm is read with its package and the packages its `package.json` names as dependencies, and theirs, wherever npm put them. What else is installed beside them stays closed. Only those folders of the copy are written, and **the folders themselves can't be moved, removed, replaced or given other permissions.** A last rule denies the original's folder and each local backup, by name and by real path, wherever they are.
- **Network:** the guard's port on this computer. For `claude`, also a door that connects to `api.anthropic.com` and nothing else. So a token or a sign-in that a script finds opens neither Notion nor a Git host.
- **Terminals:** the one it runs in, and no other.
- **The Keychain, other apps, `launchctl` and `cron`:** out of reach.

**A run doesn't trust what the one before it left.** First, each of those folders must be the one `make` made: a real folder with no link in its path, the same owner, and the identity in `record.json`. A program reached through a link from the copy to another place isn't started. The tool's own Git calls on the copy run in the sandbox too, where they can write nothing. What a command names is shown without control codes.

Before each command it tries the sandbox: a write in the copy must work, and a write beside it and a read of the original and of each backup must fail. It refuses when one doesn't, when there is no `sandbox-exec`, and when the original has moved.

**Its home is the copy's own,** with no settings of the brain, Git, SSH or `gh`, and no credential helper. Of the owner's variables only the path, the language, the terminal, the time zone and the user's name pass.

**Then it looks at the copy again.** It refuses when there is a link, a file shared with another name, a Git remote or a setting that can add one, alternates, a hook or a file that names the original or a backup, a path in `brain.json` outside the copy, a token's name, a schedule on this computer that runs on the copy, or a token in the password store under the copy's name. It then asks Notion again (§2: the top page, the original's roots, databases and data sources, and the search).

**Before the command and after it,** it looks in the copy's Git for what starts a program or reaches another place: any setting but the few plain ones Git and the program write, any hook but the program's own, a link or a file in place of `.git`, its settings or its hooks, another repository inside, any link in the brain, and what can't be read. All that is found is told together, with exit 3.

The command runs in the copy's folder:

- **Notion** is [the guard](../eval/guard/README.md), with the copy's top page as its root. The program reaches it through `UB_TEST_NOTION_API` and never holds the token. A call outside the copy is refused and never sent.
- **The schedule and the password store** are off (`UB_SCHEDULE_PLATFORM=other`): nothing is installed, and no token is read or saved.
- **`claude`**, by any name or link, has the copy's `claude` folder for its settings, never the everyday one. It gets one connection, Notion through the guard (`--strict-mcp-config`), with claude.ai's connectors (`disableClaudeAiConnectors`, `ENABLE_CLAUDEAI_MCP_SERVERS=false`) and Chrome (`--no-chrome`) off. An option that can bring another connection or other settings is refused.
- **`codex`** is refused: its settings bring connections this tool can't replace.

## 6. What it can't prove

- **What `run` didn't start.** A person, or an agent started outside `run`, can still open the original and its Notion. Compare CC-770's file and the original's Git before and after (CC-793).
- **Notion's own side.** An automation or a button of the duplicate runs in Notion, with its maker's access. The API doesn't show them, so the owner looks (§1).
- **What a command leaves running.** A program can outlive `run`. It stays in the sandbox, but it can change the copy after the last look, which is one more reason never to open the copy.
- **`sandbox-exec` itself.** Apple calls it deprecated, and its rules aren't documented. The trial before each command and the tests are the evidence.
- **Reading other programs' variables.** The sandbox can't stop a script from reading the variables of the user's other programs, a token among them. The closed network makes it useless inside `run`, but the script can write it in the copy: delete the copy's folder at the end.
- **Claude Code's own side.** Its documentation doesn't say whether `--strict-mcp-config` leaves out claude.ai's connectors, an organization's servers or Chrome, so each is turned off by its own setting where there is one; an organization's settings always apply. Version 2.1.358, not signed in, started in the sandbox with the guarded Notion as its only connection. No signed-in session was tried.
- **What nobody's connection can see:** a relation to a database that neither token opens; a link inside a zip, a PDF, an image or a coded text.
- **The connection's access later:** `run` asks each time, not in between.
- **How Notion duplicates.** It was tried on a made-up Notion only. The first real duplicate shows whether titles, order and relations come out as here; if they don't, `make` refuses.
- **Not rehearsed on the copy:** schedules, linked repositories, connected apps, Codex, the old history, and anything that reads the web or pushes.

## 7. Tests

`tests/brain-copy.test.mjs`, on made-up brains and the made-up Notion: from the copy, a write to the original space is refused and never sent, a push doesn't reach the backup, and a schedule isn't installed; the original's files, its Git included, are the same after; each way back of §2 to §5 is planted and refused, in `make` and again in `run`. Scripts that write the original's path in ten ways fail **with the text search switched off**, so the sandbox alone holds. A test takes out each deny rule by itself and shows that its own probe then gets through, and a new deny rule without a probe fails it. Others swap each folder between two runs, and leave a program in the copy's Git in twenty-two ways. The tests of `run` need macOS.
