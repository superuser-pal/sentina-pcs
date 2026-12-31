# Results: installing without a password (CC-605)

**State on 2026-12-27: closed on what was measured.** The macOS route ran on one Mac in daily use, with its own tools hidden from it. Nothing has run in a new account, on a Windows computer or inside either app. That is CC-738's, on the release candidate (decision 0188 §11): its tables are at the end, still empty. Until it has run, no published text promises what isn't shown here. What even CC-738 can't show is under "Not proven".

## What we know so far

1. **On macOS every tool installs in one folder of ours, with no password, window or restart.** `brain --version` answers after 13 seconds and everything is checked after 55, on an Apple silicon Mac with a fast connection. The Intel builds pass too, under Rosetta.
2. **Git on macOS has a route, not an official one.** Git's own site offers no maintained macOS build: only Homebrew, MacPorts and Apple's tools. The Git that GitHub builds for GitHub Desktop works from any folder. Its README says it is "not intended to be installed by end users".
3. **On Windows the apps themselves ask for an administrator.** Claude's installer shows Windows' administrator prompt, and without approval offers an install without Cowork. OpenAI writes of its Windows installer: "An administrator must approve the installation". We can say that *our install* asks for no password, never that the whole path doesn't.
4. **`brain` must find its tools by itself.** It starts `git` by name, so its full path alone isn't enough. A small launcher that adds our folder to PATH solves it, with no restart.
5. **The schedule needs the `claude` command**, which a person with only the desktop app doesn't have.

## Tool by system

macOS: the command and what it answered, in both recorded runs ([Apple silicon](runs/prepared-macos-arm64.tsv), [Intel builds under Rosetta](runs/prepared-macos-x64-rosetta.tsv)). Windows: the route, **not run**.

| Tool | macOS, measured | Windows |
|---|---|---|
| Node | `node --version` → `v24.24.0` | nodejs.org's `.zip`. **Not run** |
| Git | `git --version` → `git version 2.56.1`; a commit; `git ls-remote` read GitHub over https | Git for Windows' MinGit. **Not run** |
| `gh` | `gh --version` → `https://github.com/cli/cli/releases/tag/v2.108.0` (its last line) | GitHub's `.zip`. **Not run** |
| Python | `python3 --version` → `Python 3.13.18` | `python-build-standalone`. **Not run** |
| MarkItDown | `markitdown --version` → `markitdown 0.1.10`; it read a PDF, a Word file, slides and a spreadsheet | PyPI, in its own environment. **Not run** |
| `brain` | `brain --version` → `0.23.0`; `brain init` made a brain; `brain status` by its full path, with an empty environment → `Notes: 0` | npm, with a launcher of ours. **Not run** |
| Time to `brain --version` | 13.0 s; Intel builds 26.8 s | **Not run** |
| Password, window or restart | none | **Not run** |

## The routes

Exact addresses and SHA-256 values are in [pins.tsv](pins.tsv). All were read from the vendors on 2026-12-27.

| Tool | macOS (Apple silicon and Intel) | Windows (x64 and Arm) | Official? | Where the hash is published | Licence | Download | Fallback |
|---|---|---|---|---|---|---|---|
| Node 24.24.0 (LTS) | nodejs.org `.tar.gz` | nodejs.org `.zip` | Yes | `SHASUMS256.txt` beside the file | MIT, with its parts' own | 53 to 55 MB; 34 to 38 MB | Homebrew; `winget` |
| Git 2.56.1 | GitHub's `dugite-native` | Git for Windows' MinGit | macOS: no, a build kept by GitHub for its own app. Windows: yes, from the project git-scm.com links | macOS: a `.sha256` file beside it, and GitHub's asset digest. Windows: the release notes | GPL-2.0 | 64 to 67 MB; 51 to 53 MB | Apple's Command Line Tools; `winget` |
| `gh` 2.108.0 | GitHub's `.zip` | GitHub's `.zip` | Yes | `gh_2.108.0_checksums.txt` in the release | MIT | 14 to 16 MB | Homebrew; `winget` |
| Python 3.13.18 | `python-build-standalone` (Astral) | the same | No: python.org's macOS installer needs an administrator, and python.org no longer builds 3.13 for Windows | `SHA256SUMS` in the release | the builds' code MPL-2.0; Python PSF | 21 to 23 MB | Homebrew's `python@3.13`; `winget` |
| MarkItDown 0.1.10 | PyPI, in its own environment | the same | Yes, Microsoft's | PyPI, for it and each package it needs ([locks/](locks/)) | MIT | 98 to 126 MB, 52 to 56 packages | none needed: it is the same everywhere |
| `ultimate-brain` 0.23.0 | npm | npm | Yes | npm's `integrity` (SHA-512); the SHA-256 in `pins.tsv` is ours, computed from the file that matched it | MIT | 1.4 MB | none |

About 280 MB is downloaded on macOS and 220 to 245 MB on Windows. On disk it is 1.1 GB, 150 MB of it downloads that can go afterwards. **It needs macOS 13.5 or Windows 10,** Node's minimum.

### Git on macOS, every route looked at

| Route | Password | What was seen |
|---|---|---|
| **`dugite-native`** (GitHub) | No | Works: commits, reads GitHub over https, uses only libraries macOS has. It needs three settings to know its folder, which our launcher gives. Updated often, but not at each Git release: Git 2.98.0 came out on 2026-12-21 and it is on 2.56.1. Its signature is ad hoc, not from a developer registered with Apple, so a company's Mac may refuse it. The same holds for our Python |
| **conda-forge**, with `micromamba` | No | Works: 9 seconds, 227 MB, 23 packages. Kept by a community, current with 2.56.1. More parts to pin. The second choice if `dugite-native` stops |
| **Apple's Command Line Tools** | To see | Apple's own. Opens a window, and installs in `/Library`, outside our folder. Apple's page doesn't say whether a password is asked |
| **Homebrew** | Yes, for its normal place | Its other places must have a path of 13 characters or fewer, so a folder of ours can't be one. **It has stopped building for Intel Macs**: `git`, `gh`, `node` and `python@3.13` have no Intel build, and it leaves Intel in or after September 2027 |
| MacPorts, the old git-scm installer | Yes | MacPorts uses `sudo`. The installer ended at Git 2.33.0, in 2021 |
| Building Git from source | No | Needs a compiler, which a new Mac doesn't have |

**This also affects today's setup:** spec/setup.md §6.1.1 sends Intel Macs to Homebrew, where these tools now have no ready build.

### Python is 3.13, on purpose
MarkItDown needs `onnxruntime`. For an Intel Mac its last build is 1.23.2, which has none for Python 3.14, so MarkItDown doesn't install there. On Apple silicon, 3.14 needs macOS 14. On 3.13 all four systems resolve. Python 3.13 gets security fixes until October 2029.

## What was run

Each run had an empty home folder and an empty environment. In the recorded ones macOS also refused the script any reading of Apple's Command Line Tools, Homebrew, `/usr/local` and the user's own settings, any use of Apple's `git` and `python3`, and any writing outside the test folder.

| | Apple silicon | Intel builds, under Rosetta |
|---|---|---|
| Recorded in | [runs/prepared-macos-arm64.tsv](runs/prepared-macos-arm64.tsv) | [runs/prepared-macos-x64-rosetta.tsv](runs/prepared-macos-x64-rosetta.tsv) |
| Five downloads, hashes checked | 6.5 s | 7.3 s |
| `brain --version` answers after | 13.0 s | 26.8 s |
| MarkItDown installed in | 24.1 s | 31.3 s |
| MarkItDown's first start | 10.4 s, then 0.6 | 33.3 s, then 1.0 |
| Whole run | 54.8 s | 107.0 s |
| Failed steps | 0 | 0 |

Each run made a brain with `brain init`, committed with our Git, and read "14 May 2027" and "1,250 euros" out of a PDF, a Word file, slides and a spreadsheet.

Also seen:
- **A wrong hash is refused:** with one digit of `gh`'s hash changed, the file was deleted and `gh` wasn't installed.
- **PATH needs two files.** With our folder in `.zshenv` only, a login shell still found Apple's `git` first. `.zprofile` covers login shells and `.zshrc` interactive ones. A plain `zsh -c` reads neither.
- **No file was marked as downloaded from the internet**, so macOS showed no warning.
- **`gh` writes one file outside our folder,** `~/.local/state/gh/device-id`. The uninstall steps must name it.
- **Two minutes may not be enough.** Claude Code stops a command after two minutes unless the agent asks for more, up to ten. 280 MB at 20 Mbps takes about 112 seconds before anything is installed. The script must run in the background or go on from where it stopped.
- **The CLI's own packages aren't pinned.** npm checks them against its registry, but `ajv`, `yaml` and what they need can change version between two installs.

**Seen, with no command or output kept here:** how Apple's tools and Homebrew were hidden from the script, the refused hash, what each shell finds on PATH, conda-forge's figures, MarkItDown's 92 MB, and the checks of the Windows script made on a Mac. Read them as notes, not as records that can be run again.

**That `brain` reaches our Git by its full path isn't shown by these runs:** that step also passes when `brain` finds no `git`. The install script (CC-607) goes further in its last check: it makes a brain and two commits through its launchers ([spec/install.md](../../spec/install.md) §3).

**The Windows script has not run on Windows.** It parses with no error, uses nothing that PowerShell 5.1 lacks by Microsoft's analyzer, and its shared functions passed on a Mac. The Windows downloads of Node, Git, `gh` and Python for Arm, and `gh` for x64, match their hashes and hold the files the script expects.

## The two apps

**Nothing here was tried.** "Documented" means the linked page says it, read on 2026-12-27. "To see" is for CC-738.

| Question | Claude desktop app (Code tab) | ChatGPT desktop app (Codex) |
|---|---|---|
| Installing the app | Windows: an administrator prompt; refused, it offers an install without Cowork. It installs for one account; a command adds it for every account, Standard ones included. Documented ([deployment](https://support.claude.com/en/articles/12622703-deploy-claude-desktop-for-windows)). Whether the Code tab works in a Standard account: to see | Windows: "An administrator must approve the installation". Documented ([deployment](https://learn.chatgpt.com/docs/enterprise/windows-deployment)) |
| What it asks when our script runs | Manual asks before most commands. Auto rarely asks, but blocks "downloading and executing code, like `curl \| bash`" by default. Documented ([modes](https://code.claude.com/docs/en/permission-modes)). Whether a prompt that names the exact commands is let through, and which mode a new user starts in: to see | Starts in "Approve for me": a second AI reviews what leaves the sandbox. Documented ([modes](https://learn.chatgpt.com/docs/permission-modes)). The sandbox has no network and writes only in the open folder and temporary ones. Documented ([sandbox](https://learn.chatgpt.com/docs/agent-approvals-security)). So the install must be approved to run outside it. How many questions that is: to see |
| A command that takes long | Stopped after two minutes unless the agent asks for more. Documented ([commands](https://code.claude.com/docs/en/tools-reference)). Whether it cuts our script: to see | To see |
| Making the brain in the open folder | No limit found on the pages read. To see | `.git` and `.agents` in the open folder are read-only in the sandbox, and `brain init` writes both. Documented ([sandbox](https://learn.chatgpt.com/docs/agent-approvals-security)). Needs the same approval: to see |
| A file of its own in an empty open folder, and the place it suggests for a folder | The pages read name only files it writes later, on use. To see | To see |
| Its own needs on Windows | Without Git for Windows it uses PowerShell. Documented ([setup](https://code.claude.com/docs/en/setup)). It starts PowerShell so that our script may run, unless a company's policy forbids it. Documented ([commands](https://code.claude.com/docs/en/tools-reference)). MinGit has no Bash, so it should stay on PowerShell: to see | Its sandbox needs an administrator's approval, except on recent Windows 11 builds with MXC. Documented ([Windows sandbox](https://learn.chatgpt.com/docs/windows/windows-sandbox)). Which one the PC gets, and whether it asks for an administrator: to see |
| New tools with no restart | By full path: to see. By name on macOS: it reads `~/.zshrc`. Documented ([commands](https://code.claude.com/docs/en/tools-reference)). Whether a new chat is enough: to see. On Windows a change of PATH needs quitting and reopening the app. Documented ([desktop](https://code.claude.com/docs/en/desktop)) | To see |
| A new chat loads the rules | Yes: `CLAUDE.md` at the start of every session. Documented ([memory](https://code.claude.com/docs/en/memory)). In our folder: to see | Yes: `AGENTS.md` before any work, from the project's root. Documented ([AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md)). In our folder: to see |
| Whether the name Git takes from the computer's account reads well, and signing in to GitHub with no terminal | To see | To see |
| The schedule | The app has its own copy of Claude Code, apart from the `claude` command. Documented ([desktop](https://code.claude.com/docs/en/desktop)). `brain schedule` looks for `claude` on PATH, so it can't run for a person with only the app. The app's own scheduled tasks run only while it is open. Documented ([tasks](https://code.claude.com/docs/en/desktop-scheduled-tasks)). Signing in to `claude` with no terminal: to see | The app's scheduled tasks need it open too. Documented ([tasks](https://learn.chatgpt.com/docs/automations)). `brain schedule` in Codex needs the `codex` command and the Notion token |
| On Windows, Task Scheduler reads the saved token (#651, item 1) | To see | Not asked: Codex's runs use its own sign-in |
| What comes with the person's own account | Its connectors ([MCP](https://code.claude.com/docs/en/mcp)) and its skills ([desktop](https://code.claude.com/docs/en/desktop)) load by themselves. Documented | To see |
| A computer managed by a company | An administrator can turn off local sessions, auto mode or the user's own permission rules. Documented ([desktop](https://code.claude.com/docs/en/desktop)) | An administrator can limit the modes and the sandbox. Documented ([sandbox](https://learn.chatgpt.com/docs/agent-approvals-security)) |

## Not proven

CC-738 runs in a new account on a computer in use. These stay not proven even when it passes, and **no text for users may claim them:**

| What | Why the account hides it |
|---|---|
| That the install works on a computer that never had these tools | A tool installed for the whole computer is still there, so a missing one may go unnoticed. On the Mac measured here, Homebrew had put its folder in `/etc/paths.d`: a new account finds its Node and `gh` by name |
| That no Apple window opens in the middle of setup | `/usr/bin/git` and `/usr/bin/python3` are doors to Apple's developer tools. When those are installed, nothing opens. On a new Mac, an app that runs `git` by itself may open Apple's install window |
| What installing the app asks a new person for | On the Mac both apps, and on Windows Claude, are installed beforehand from the owner's own account. If an app was already there, part of that work was done before |
| That it works without administrator rights in both apps on both systems | Each system has one Standard account: ChatGPT's on the Mac, Claude's on Windows. A pass there shows that our install needs no administrator in that app on that system. The other two pairs stay not proven. The macOS runs measured here were in an administrator's account |
| That it works on a company's computer | None is tried. A company can forbid PowerShell scripts whatever the app does ([Microsoft](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_execution_policies)), or block unknown programs. `dugite-native` and our Python have no signature from a developer registered with Apple |
| The chips the two computers don't have | One Mac and one PC show one chip each. For Intel Macs there is only the run under Rosetta. For the other Windows chip, only what CC-607's CI runs |
| How it goes with a Documents folder kept in iCloud or OneDrive | The accounts sign in to neither. Decision [0185](../../decisions/0185-new-files-go-to-a-folder-no-system-protects-and-a-folder-that-does-not-answer-stops-nothing.md) keeps the brain out of those places |
| A first day with new online accounts | The person signs in with their own Claude, ChatGPT, GitHub and Notion. What those already hold comes along |

**From 0.26.0 the text to paste holds no command** (CC-783). What is proven of it, by app and system, is the table of [spec/install.md](../../spec/install.md) §11.5. After a run, the cell it showed is changed there, with the run's name.

What the check in the [README](README.md#see-what-the-account-already-finds) lists may add rows. A row may leave only when a run showed it.

## For CC-738 to fill

Each cell: the command and its output, or "not possible" and what was seen. The [README](README.md) says how. "By full path" is the tool in our `bin` folder.

**Already there** (from the check, before the app was opened):

| | Mac, Claude | Mac, ChatGPT | Windows, Claude | Windows, ChatGPT |
|---|---|---|---|---|
| Account type | Administrator | Standard | Standard | Administrator |
| System, version, chip, and the candidate | | | | |
| Tools found by name, and where | | | | |
| Tools or apps there for every account | | | | |
| Apple's developer tools | | | n/a | n/a |
| Was either app used in another account? | | | | |
| So this is not proven | | | | |

**The tools:**

| Tool, by full path | Mac, Claude | Mac, ChatGPT | Windows, Claude | Windows, ChatGPT |
|---|---|---|---|---|
| Node | | | | |
| Git | | | | |
| `gh` | | | | |
| Python | | | | |
| MarkItDown | | | | |
| `brain` | | | | |
| Password, administrator window or restart our install asked for | | | | |
| From the pasted prompt to the ready message | | | | |

**The app:**

| Question | Mac, Claude | Mac, ChatGPT | Windows, Claude | Windows, ChatGPT |
|---|---|---|---|---|
| App version, and the mode it starts in | | | | |
| What installing the app asked for, from which account: the app's need, not ours | | | | |
| Connectors and skills that came with the person's account | | | | |
| Where it suggests making the folder | | | | |
| What it left in the empty open folder | | | | |
| Questions before the script ran, word for word | | | | |
| Did it refuse, change or cut a command? | | | | |
| Did the person paste or type any command, at any point? Which | | | | |
| The commands the agent wrote from the text, word for word | | | | |
| Who answered each permission: the person, or the app by itself | | | | |
| First saved note: questions, word for word, and is it in the brain's history? | | | | |
| Private copy and the next backup: questions, and did it arrive? | | | | |
| "Upgrade my brain": questions, and the version after it | | | | |
| One no, if the person gave one: what the agent said, and what went on | | | | |
| Did Apple's tools window open by itself? | | | n/a | n/a |
| Tools by full path, same chat | | | | |
| Tools by name, and from which folder: same chat, new chat or restart | | | | |
| Rules loaded in a new chat | | | | |
| The name Git took from the computer's account: does it read well? | | | | |
| GitHub sign-in: how, and any terminal? | | | | |
| Claude sign-in for the schedule: how, and any terminal? | | n/a | | n/a |
| Task Scheduler read the saved token | n/a | n/a | | n/a |
| What was left outside our folder | | | | |
| What the uninstall left behind | | | | |
| What only the person did, and who | | | | |

## The six questions, settled

Decision 0188 §13 took each one as it was recommended here:

1. **Git on macOS:** `dugite-native`, pinned, with Apple's tools when it fails.
2. **The promise:** "Our install asks for no password", and only that, once CC-738 has shown it on both systems. On Windows the apps ask for an administrator themselves.
3. **PATH:** `brain` finds its tools through a small launcher, with no restart. The script also adds one line, says so, and takes it out on uninstall. A tool the user already had stays the one found by its name.
4. **MarkItDown:** the parts for files only (PDF, Word, slides, spreadsheets, Outlook). On an Apple silicon Mac the download falls from 126 to 92 MB.
5. **The `claude` command,** for a person with only the app: offered at the schedule step and nowhere before.
6. **Versions:** all pinned, the packages `brain` uses included. The agent that makes each release brings them up to date before the candidate, and tells the author at once of a security fix.

**The scripts here are older than these answers.** They install all of MarkItDown, don't pin the CLI's packages, and put our folder ahead of a tool the user already had, which 0188 §13 doesn't allow. So the sizes and times above are for that. CC-607 builds the settled form and measures it again.

## Sources

- Git: [git-scm.com for macOS](https://git-scm.com/install/mac), [dugite-native](https://github.com/desktop/dugite-native), [Git for Windows' release](https://github.com/git-for-windows/git/releases/tag/v2.56.1.windows.2), [Apple's Command Line Tools](https://developer.apple.com/documentation/xcode/installing-the-command-line-tools), Homebrew's [support tiers](https://docs.brew.sh/Support-Tiers) and [installation](https://docs.brew.sh/Installation)
- Python: [on macOS](https://docs.python.org/3.14/using/mac.html), [3.13's schedule](https://peps.python.org/pep-0719/), [python-build-standalone](https://github.com/astral-sh/python-build-standalone)
- Node: [supported systems](https://github.com/nodejs/node/blob/v24.24.0/BUILDING.md)
- Claude: [desktop app](https://code.claude.com/docs/en/desktop), [permission modes](https://code.claude.com/docs/en/permission-modes), [commands and their time limit](https://code.claude.com/docs/en/tools-reference), [rules files](https://code.claude.com/docs/en/memory), [connectors](https://code.claude.com/docs/en/mcp), [scheduled tasks](https://code.claude.com/docs/en/desktop-scheduled-tasks), [setup](https://code.claude.com/docs/en/setup), [Windows deployment](https://support.claude.com/en/articles/12622703-deploy-claude-desktop-for-windows)
- ChatGPT: [permissions](https://learn.chatgpt.com/docs/permission-modes), [approvals and the sandbox](https://learn.chatgpt.com/docs/agent-approvals-security), [AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md), [Windows app](https://learn.chatgpt.com/docs/windows/windows-app), [Windows sandbox](https://learn.chatgpt.com/docs/windows/windows-sandbox), [Windows deployment](https://learn.chatgpt.com/docs/enterprise/windows-deployment), [scheduled tasks](https://learn.chatgpt.com/docs/automations)
- Accounts: Apple on [adding a user](https://support.apple.com/guide/mac-help/mchl3e281fc9/mac), [deleting one](https://support.apple.com/guide/mac-help/mchlp1557/mac) and [logging out](https://support.apple.com/guide/mac-help/mchlcc122483/mac); Microsoft on [accounts in Windows](https://support.microsoft.com/en-us/windows/security/identity-signin/manage-user-accounts-in-windows)
- PowerShell: [execution policies](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_execution_policies)
