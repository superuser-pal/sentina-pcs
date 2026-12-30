# The install scripts

**Status:** contract for release 0.25.0 (CC-607), with §11 for 0.26.0 (CC-783, [0197](../decisions/0197-start-from-a-chat-and-github-optional.md) §3; decisions [0163](../decisions/0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) §3, §4 and [0188](../decisions/0188-the-scope-review-of-0-25-0.md) §6, §11, §13). What the user is promised and what setup says is [setup.md](setup.md) §19.2; this file holds how the two scripts keep it.

## 1. What they are

One script per system, `install-macos.sh` (the Bash 3.2 of macOS) and `install-windows.ps1` (Windows PowerShell 5.1), each a single file that needs nothing else beside it. Both are **built**, never edited: `scripts/build-installer.mjs` puts the data below into `scripts/install/macos.sh` and `scripts/install/windows.ps1`.

| Data | Its one home |
|---|---|
| The product's name, which is also the folder's name, and the address the scripts are downloaded from | `name` and `repository.url` of `package.json`, so CC-620's rename changes both |
| Each tool's version, address and SHA-256, for each system | `scripts/install/pins.tsv` |
| MarkItDown's packages, each with its version and hashes | `scripts/install/locks/markitdown-<system>.txt` |
| What a person reads, in English and in Spanish | `scripts/install/texts.json` |
| The advisories read and accepted (§7) | `scripts/install/accepted.tsv` |
| The two texts to paste, for a new brain and for one already on GitHub | `scripts/install/prompt-en.txt` and `prompt-es.txt`, one body for both, and `prompt-kinds.json`, the words in which they differ; `build-installer.mjs prompt` prints them with their addresses (§11.1) |
| The places macOS protects | `src/lib/drop-folder.ts`, the list `brain status` uses |
| What counts as a call of the check for keys (§6.2) | `SCAN_CALL` in `src/lib/scan-call.ts` |
| The files a system leaves in a folder, which don't count as content | `LEFT_BY_SYSTEMS` in `scripts/build-installer.mjs` |

`brain`'s own pin is the one that isn't in the file, since a package's hash can't be known before it is published. The build takes it from the published version, after checking the file against the hash npm gives.

**Where they are published.** Both are attached to the product's GitHub release. The prompt names `<repository>/releases/latest/download/<script>`; a release candidate, which GitHub never calls the latest, is named by its version, `<repository>/releases/download/v<version>/<script>`.

## 2. How they are called

| macOS | Windows | What it does |
|---|---|---|
| `--brain <folder>` | `-Brain <folder>` | installs what is missing and makes the brain in that folder |
| `--tools-only` | `-ToolsOnly` | the same, with no brain |
| `--update [<version>]` | `-Update [-Version <version>]` | §8 |
| `--uninstall` | `-Uninstall` | §9 |
| `--from <github\|owner/name>` | `-From …` | with `--brain` only: brings the brain that is already on GitHub in place of making a new one (§6.1) |
| `--fallback <git\|node\|gh\|python>` | `-Fallback …` | uses the other route for that one tool, only after a yes (§5) |
| `--language <en\|es>` | `-Language …` | the language of what a person reads; without it the last run's, then English |

| Exit code | Meaning |
|---|---|
| 0 | done |
| 1 | a tool or the last check failed, and the message says which and why |
| 2 | wrong use |
| 3 | it waits for the user: a protected folder, Apple's window, the sign-in to GitHub, or which copy is the brain |
| 4 | the folder isn't empty |
| 5 | the system, the space or the computer's administrator doesn't allow it; nothing was installed |
| 6 | another run is under way |

**What it prints.** One line for each step, `[n of 8] …`, also kept in `state/progress`. The last message stands between `=== Show the user exactly this ===` and `=== End ===`. A line that starts with `For the agent:` gives the agent the exact next command or a path, always in English. The details go to `install.log`.

## 3. The order of a run

1. **The folder:** a protected place gets the question (exit 3), and a folder with content is refused with up to five names (exit 4). A folder that already holds a brain, or one this script left unfinished, goes on.
2. **The system and the space:** macOS 13.5 or Windows 10, the chip, and 1.2 GB free, counting what is already installed.
3. **One run at a time** (exit 6).
4. **The six tools,** in this order: Node, Git, `gh`, Python, MarkItDown, `brain`. A finished tool leaves a stamp in `state/` with its version and hash. A tool whose stamp is the wanted one is left alone; any other is installed again. A download goes on from the part it has. A file with a wrong hash is deleted; when it had grown from an earlier part it is fetched once more, whole.
5. **The launchers** (§4), then **the last check:** each launcher's `--version`, a small PDF through MarkItDown, and a scratch brain in which a commit with a made-up key must be stopped and one without it must pass. It runs again only when a tool changed.
6. **The PATH line** (§4), and the downloads are deleted.
7. **The brain** (§6), and `brain status` in it.
8. **The ready message.** Its third line, the restart, appears only when `brain` doesn't start through its launcher with the PATH the app gave the script.

`brain`'s package is unpacked in `cli/` and its own packages are installed with `npm ci`, which obeys the `npm-shrinkwrap.json` packed with it (§7). No package's own install script runs.

## 4. Our folder, the launchers and the PATH

- **The folder** is `~/Library/Application Support/<name>` and `%LOCALAPPDATA%\<name>`. On Windows the scheduled runs keep their files in another folder, `%LOCALAPPDATA%\ultimate-brain\logs` and `%LOCALAPPDATA%\ultimate-brain\tasks` ([product-name.md](product-name.md) §3). In theirs the scripts touch only the names they made: `node`, `git`, `gh`, `python`, `markitdown`, `cli`, `bin`, `state`, `downloads`, `check`, `install.log`, `path.sh` (macOS) and a copy of the script itself, `install.sh` or `install.ps1`.
- **The launchers** in `bin` are `node`, `git`, `gh`, `python3` (`python` on Windows), `markitdown` and `brain`, with `.cmd` on Windows, where `brain` also has one for Git's `sh`. Each puts our folder first in the PATH of what it starts. `brain`'s also sets `BRAIN_INSTALL_SCRIPT` to the copy of the script (§8).
- **On macOS** the one line added at the end of `.zprofile` and `.zshrc` reads `path.sh`, which adds `bin` after everything the user has. Where Apple's tools are missing it goes just before `/usr/bin`, because the `git` and `python3` there only open Apple's window.
- **On Windows** `bin` becomes the last entry of the user's PATH. The rest of the value and its kind stay as they were.

## 5. The other route for a tool

A tool that can't be installed ends the run with what failed, why, and an offer. Nothing of it happens before the yes, which comes back as `--fallback <tool>`. A copy that is already on the computer in one of the places below is used without installing anything.

| Tool | macOS | Windows |
|---|---|---|
| Git | Apple's Command Line Tools: their window opens, and the script waits for the user (exit 3). Also offered when the hook doesn't run with ours | `winget`, `Git.Git` |
| Node, `gh`, Python 3.13 | Homebrew when it is already there, on Apple silicon; otherwise the tool's own page, by hand | `winget`; without it, the tool's own page |
| MarkItDown, `brain` | none | none |

The script never installs Homebrew.

## 6. The brain

- **It is made apart and then moved in:** `brain init` runs in `<folder>/.brain-setup/`, and its files move into the folder once the commit is made. So a run that is cut leaves either nothing of a brain or one the next run finishes. A name that is already in the folder is never replaced: the message names it.
- **Name and address:** those of Git's global settings; where one is missing, the account's name and `you@brain.example`, a domain reserved for examples, which receives no mail. They go into this brain's own Git settings. A name or an address that Git already finds for this folder, from any of its settings, is never changed, and each of the two is looked at alone. A brain that is already in the folder gets them the same way when it has none.
- **What it records:** `step=started` and `step=prerequisites`, both `result=done`, in one commit, `setup: prerequisites`.

### 6.1 A brain that is already on GitHub

A person's second computer has no brain, no tools and no Git name. They make an empty folder, open it in the app and paste the second text, which runs `--brain <folder> --from github`. It is the same run, with these differences:

1. **After the tools and the last check,** it asks `gh auth status`. Not signed in: it stops (exit 3) and gives the agent the sign-in of setup.md §19.4, `gh auth login … --web` and `gh auth setup-git`, and the same command to run after it. Nobody opens a terminal, and nobody types a password for us.
2. **Which one is the brain:** with `github` it stops (exit 3), the agent lists the private repositories and the user says which. The command then names it, `--from <owner>/<name>`. The script never guesses.
3. **`gh repo clone` takes the place of `brain init`,** in `.brain-setup/`, so an interrupted copy leaves no half brain. A copy that fails, or that has no `brain.json`, is removed, and the message names it.
4. **The Git name and address** of this section, before anything else is done in it.
5. **`brain upgrade` in the folder,** which installs the check for keys in this clone (cli/upgrade.md §5.15) and brings the brain up to the program just installed. When it stops, the brain stays in the folder, it isn't called ready, and the agent goes on from the upgrade's own message.
6. **No setup line is written:** the brain has its own. The ready message is the same, and the agent is told what stays on the other computer: the schedule, the Notion token and the connections.

Run again on a brain that is there, it does steps 4 and 5 only. So the same text also repairs a copy the person cloned by hand.

### 6.2 The check for keys, in every brain it calls ready

**No brain is called ready before its commits are checked for keys.** The last look, for both texts, is at the `pre-commit` hook Git uses for that folder (`git rev-parse --git-path hooks/pre-commit`, so a folder of hooks set in Git's settings and a brain inside a larger repository count too). The check is on when the file is there, Git would run it, and one of its lines calls `brain secrets scan`, in our hook or in one of the user's own. **A line calls it** when no `#` stands before the call on that line and it doesn't come right after a quote: one that is commented out, or a message that names the scan, isn't a check. The rule is one pattern, `SCAN_CALL` in `src/lib/scan-call.ts`: `brain status` reads it for `key_scan` ([setup.md](setup.md) §5), and the build puts it in both scripts (§1).

- **The first text on a brain that is already there** leaves it as it is when the check is on. When it isn't (a brain cloned or copied by hand), it does §6.1's step 5, `brain upgrade`, which installs the hook.
- **Still not on after that** (the user's own hook without the line, or a folder that isn't in Git): the run ends with exit 1, and the message says that the brain is there and what is missing. The agent reads the reason and the line to add from `brain upgrade`, and adds it only after a yes.

## 7. The pins, and who keeps them current

- **The packages `brain` uses:** `npm pack` puts a copy of `package-lock.json` in the package as `npm-shrinkwrap.json` and deletes it afterwards. It refuses to pack when one of them has no version, address or hash.
- **`node --experimental-strip-types scripts/installer-pins.mjs check`** compares every pin with its vendor and prints each with one state. The agent that makes a release runs it before the first candidate and tells the author of a security fix in between.

  | State | When | Fails (exit 1) |
  |---|---|---|
  | `wrong` | the vendor doesn't publish that hash for that file, PyPI withdrew it, or no file fits the system | yes |
  | `unsafe` | an advisory names the package and isn't accepted; or it is accepted, and a build for that system without it is out | yes |
  | `changed` | the list accepts an advisory for a version that is no longer the pinned one | yes |
  | `unread` | the vendor or the advisories couldn't be read | yes |
  | `accepted` | every advisory it has is on the list below, and no fixed build is out | no |
  | `old` | a newer version is out on the same line (Node 24, Python 3.13), and nothing else is wrong | no |
  | `unused` | an entry of the list whose advisory no longer names that version | no |
  | `current` | none of these | no |

  Advisories are read for MarkItDown's packages (PyPI) and the packages `brain` uses (`npm audit`), not for Node, Git, `gh` and Python themselves, whose new versions the check shows as `old`.
- **The accepted advisories** are the lines of `scripts/install/accepted.tsv`: the advisory's id, the package, its version, the system, the reason, and the date it was read. A line holds for that version on that system only. It is for a fault that has no fixed build to take and that nothing the script installs can reach, after reading the advisory and the code that would call it. Only MarkItDown's packages can be on it: one in `brain`'s own packages always fails.
- **`installer-pins.mjs locks`** writes MarkItDown's lists again. It needs `uv`, on the computer of whoever runs it only.

## 8. A newer version

An installed copy moves to another version **by the script, not by `npm install -g`,** which would make a second copy elsewhere and leave this one old. `--update` downloads that version's script (the latest without a version) and runs it with `--tools-only`: the tools whose pins changed are installed, and no brain is touched. `brain upgrade` then does the brain, as always.

`latest` as the version means the latest, the same as none.

**A version from before the scripts** (below 0.25.0) has no script to download. Going back to one, after an undone upgrade (cli/upgrade.md §5.15), is done by the installed copy of the script itself: `npm pack` fetches that version of the package `ultimate-brain`, checked against the hash npm gives, and `npm install` its packages, into the same `cli/`. The other tools stay. Its stamp isn't the pinned one, so the next run of any script installs that script's version again; that, or `--update`, is the way forward, since those versions' own messages give npm's line.

**One line, in one place:** `src/lib/install-line.ts` writes it, and everything else asks for it. `brain status` gives it as `product.install`, with `<version>` to fill in, and the lines that undo an upgrade as `product.go_back`; the skills and the brain's rules name those fields. With no `brain` at all, the rules give the launcher's path and then the guide's address, where the text of §6.1 is. The check for keys, whose hook can't ask, says `say 'upgrade my brain' to your agent`.

**The messages say it.** Where a message of `brain` gives the line `npm install -g sentina-pcs@<version>` as the fix (cli/status.md `version_check`, cli/pinned-skills.md), a copy that was started by our launcher gives this instead. The shell fills in the folder, so no message holds the computer's own path; `latest` gives no version:

- `/bin/bash "$HOME/Library/Application Support/<name>/install.sh" --update <version>`
- `powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\<name>\install.ps1" -Update -Version <version>`

One message keeps npm's line: the 0.16.x one of `src/text/upgrade.ts`, since that version is needed once, beside this copy.

**Beside a run that is under way, an update changes nothing** (0.25.0): it stops with exit 6 (§2) before it downloads anything, and a move to an older version takes its turn before it empties `downloads`, where the other run keeps what it fetched.

## 9. Uninstalling

It takes out the PATH line or entry, then the names of §4, and the folder itself when nothing else is in it. A `.zprofile` or `.zshrc` that the script made and that is empty afterwards goes too. No brain is touched. The message names what stays outside: the folder of `gh`'s state (`~/.local/state/gh`, `%LOCALAPPDATA%\GitHub CLI`), and the lines of a GitHub sign-in in Git's settings that point to our `gh`, with the command that removes them. A tool that came by the other route (§5) stays.

**The GitHub sign-in stays too.** `gh` keeps it in the computer's password store, and the user may need it for something else, so the script signs nobody out. Afterwards our `gh` is gone, so the user's pages give `gh auth logout --hostname github.com` before this step, and name the sign-in with what is left.

**The scheduled work goes too, when it is ours:** an entry of launchd (`~/Library/LaunchAgents/*.plist`) or of Task Scheduler's root folder whose command starts the `brain` in our `bin`. It would run a program that is gone every 15 minutes. It is stopped and removed, and the message says that this computer no longer does it. An entry that starts another copy of `brain`, or any other program, is left alone. The brain's own setting stays, since it is for all its computers.

**The two shell files keep every other byte,** also when one holds bytes that aren't text.

## 10. How it is proven

- **`tests/installer*.test.mjs`** run the real macOS script with small stand-ins for the tools, and check the pins, the texts and the prompt.
- **`scripts/try-installer.mjs`** packs the checkout and installs it for real, from the vendors' addresses, into new home folders. On macOS a sandbox hides Apple's tools (every Xcode the computer has, by its real name too), Homebrew and `/usr/local`, and refuses any write in the real home. The trial stops when `xcode-select -p` still finds Apple's tools in there. It also opens a new terminal with Apple's tools in view, on a Mac that has them: `brain` is found, and `git` stays Apple's. CI's `installer` job runs it on macOS and Windows, on Intel or x64 and on Arm: on every push to `main`, and on a PR that changes a file `scripts/installer-needed.mjs` lists. On Windows it runs only in CI, since it changes the account's PATH.
- **Not tried** until the run on 0.26.0's candidate, by people who start from nothing (CC-738): everything in setup.md §19.2's "Not proven yet" that needs an app, the routes of §5 on a real computer, and §6.1 with the real GitHub: the sign-in from inside an app, the private copy and its first save.

## 11. With no command to paste (0.26.0, 0197 §3)

The user says what they want, gives a permission, and the agent does the rest: the install, each save, the backup and the updates.

### 11.1 The text for the install

- **It holds no command.** It says in words what to download, from which address, where to save it, and with which options to run it. The agent writes the commands for its own system. Nothing in the text could be pasted in a terminal and run.
- **Nothing that must be followed is behind a link** (0197, "Not taken"): the only address is the script's own. An agent that reads a page through a summary would lose the steps.
- **A missing or broken download is never run.** The text has curl fail on an HTTP error (`--fail`), which then saves nothing, and has the agent run the file only when the download ended with no error and the file's first line holds what our script's does: `#!/bin/bash`, or `param(` on Windows. A web page or an error page doesn't, and then it says so and runs nothing. **It says "holds", not "starts with":** the Windows script begins with a byte-order mark and its lines end in CR LF, and an agent that reads the raw bytes must not take that for a failed download.
- **It says that the user allows it, and names both actions,** the download and the run. Claude's Auto mode and ChatGPT's Approve for me judge a command by what the user wrote (§11.2).
- **It is one text for both apps and both systems,** in English and in Spanish. The scripts and their options (§2) are the same, so it also works with 0.25.0's.
- **A terminal is the last resort,** only when the app can't run the install at all. A person who needed it did not install "with no command to paste", and that run counts as failed (0190 §2).

### 11.2 How each app asks

Read on the vendors' pages on 2026-12-30. **Nothing in this table was seen in an app:** §11.5.

| | Claude desktop app, Code tab | ChatGPT desktop app, Codex |
|---|---|---|
| The mode | the last one picked for that folder, else the user's own setting. No page read says which one a new person's first chat has ([desktop](https://code.claude.com/docs/en/desktop), [modes](https://code.claude.com/docs/en/permission-modes)) | **Approve for me,** unless the person or their company chose another ([permissions](https://learn.chatgpt.com/docs/permission-modes)) |
| Who answers | Manual: the user, before each command that isn't read-only. Auto: a second model, with no question ([desktop](https://code.claude.com/docs/en/desktop)) | Approve for me: a second model, with no question. Ask for approval: the user ([Auto-review](https://learn.chatgpt.com/docs/sandboxing/auto-review)) |
| What needs a permission | Manual: the download, the script, each `brain` or `git` command that writes. The person can choose not to be asked again for one ([permissions](https://code.claude.com/docs/en/permissions)) | whatever leaves the sandbox. It has no network and writes only in the open folder, where `.git` and `.agents` are read-only ([sandbox](https://learn.chatgpt.com/docs/agent-approvals-security)). So the install, **every save** (a commit writes in `.git`), the backup and an update |
| What it may refuse by itself | Auto blocks "downloading and executing code" by default. A message of the user that names the action and its specifics can clear it. A push to the open folder's own repository is let through; to one added in that chat only when the user named it ([modes](https://code.claude.com/docs/en/permission-modes)) | what puts data or the system at risk. It sees the user's messages and the exact request, and the agent must not work round a no ([Auto-review](https://learn.chatgpt.com/docs/sandboxing/auto-review)) |
| How the user takes the answer back | the mode selector under the message box, to Manual | the permissions control under the message box, to Ask for approval |
| On Windows | the same modes. A new PATH is seen after the app is closed and opened ([desktop](https://code.claude.com/docs/en/desktop)) | the same modes, in PowerShell with Windows' own sandbox ([Windows app](https://learn.chatgpt.com/docs/windows/windows-app)). Where that sandbox isn't the newest kind, setting it up asks for an administrator ([Windows sandbox](https://learn.chatgpt.com/docs/windows/windows-sandbox)): the app's need, not our install's |

So a user may see many questions, one, or none. **No text says that the app will ask,** only that it may.

### 11.3 How the agent asks, for the install and for what comes after

The install's text says it for the install. For the rest it is in `brain/brain-setup/references/permission.md`, which `.agents/write-path.md` names before any write, so every skill has it. **In a scheduled run nobody can answer,** so nothing of this section applies there: the run does what its job was allowed beforehand, and reports what was refused as any other failure.

- **It runs the thing itself** and lets the app ask. It gives a line for a terminal only where the app can't run it.
- **One line before the first one of a chat,** in plain words: what it is about to do, and that the app may ask.
- **In a sandbox it asks at once to run outside it,** without a first try inside: a save that can write the notes and not `.git` stops halfway.
- **It never asks for a permanent permission or for full access,** never changes the app's settings, and never looks for a way round a no.

### 11.4 A no

A no, from the user or from the app itself, is said in one line with what can go on without it. When the app refused by itself, the end of that line says how to answer it oneself: the mode to change, and the words that try again. The agent doesn't try again until the user asks.

| What was refused | What goes on |
|---|---|
| the install | nothing was installed, and what the user already has goes on as it was. No text names Notion here: a person who installs first may not have a space yet. "Install it" tries again in that chat; a new chat needs the text again |
| a save | the brain answers from what it already has; "save my changes" tries again |
| the backup | what was saved stays on this computer; "fix my backup" tries again |
| the first private copy | the map stays on this computer; setup.md §19.4 says what waits |
| an update, before the program changed | the brain goes on with the version it has; "upgrade my brain" tries again |
| `brain upgrade`, once the program is new | the brain can still be asked; it isn't said to be up to date, and "upgrade my brain" finishes it |
| a piece that is missing (setup.md §6.1) | what works without it, named; "install it" tries again |

### 11.5 Not proven, by app and system

Nobody has run this in an app. The runs are those of CC-738, by people who start from nothing with their own accounts; the sheet they fill is in `eval/install-0.25/RESULTS.md`. **A cell leaves "not proven" only by a run named there,** and until then no text for users claims it.

| | Mac, Claude | Mac, ChatGPT | Windows, Claude | Windows, ChatGPT |
|---|---|---|---|---|
| The install from the text, with no command pasted | not proven | not proven | not proven | not proven (trial 7) |
| The first save | not proven | not proven | not proven | not proven (trial 7) |
| The private copy and a later backup | not proven | not proven | not proven | not proven (trial 7) |
| An update | not proven | not proven | not proven | not proven |
| A no, and going on after it | not proven | not proven | not proven | not proven |

What is proven without an app: the scripts themselves, by CI's `installer` job on both systems (§10).

### 11.6 If ChatGPT can't do it

When trial 7 of [0190](../decisions/0190-work-in-notion-with-any-ai-in-0-26-0.md) §3 fails and can't be fixed, the owner is told first. Then the texts say "Works with Claude" and the beta starts there. What changes, in both languages: the README's opening, "What you need", step 1 and "What happens to your data", and the repository's description ([github-page.md](../docs/github-page.md)); "You need" and step 2 of the setup page; and ChatGPT's words in the text itself.
