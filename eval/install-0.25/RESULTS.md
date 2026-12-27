# Results: installing without a password (CC-605)

**State on 2026-12-27: prepared, not finished.** The macOS script ran on a Mac that is in daily use, with its own tools hidden from it. Nothing has run on a clean Mac, on any Windows computer or inside either app. Until the tables at the end are filled, no text may promise "no password" (0163 §3).

## What we know so far

1. **On macOS every tool installs in one folder of ours, with no password, window or restart.** `brain --version` answers after 13 seconds and everything is checked after 55, on an Apple silicon Mac with a fast connection. The Intel builds pass too, under Rosetta.
2. **Git on macOS has a route, not an official one.** Git's own site offers no maintained macOS build: only Homebrew, MacPorts and Apple's tools. The Git that GitHub builds for GitHub Desktop works from any folder. Its README says it is "not intended to be installed by end users".
3. **On Windows the apps themselves ask for an administrator.** Claude's installer shows Windows' administrator prompt, and without approval offers an install without Cowork. OpenAI writes of its Windows installer: "An administrator must approve the installation". We can say that *our install* asks for no password, never that the whole path doesn't.
4. **`brain` must find its tools by itself.** It starts `git` by name, so its full path alone isn't enough. A small launcher that adds our folder to PATH solves it, with no restart.
5. **The schedule needs the `claude` command**, which a person with only the desktop app doesn't have.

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
| Building Git from source | No | Needs a compiler, which a clean Mac doesn't have |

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

**The Windows script has not run on Windows.** It parses with no error, uses nothing that PowerShell 5.1 lacks by Microsoft's analyzer, and its shared functions passed on a Mac. The Windows downloads of Node, Git, `gh` and Python for Arm, and `gh` for x64, match their hashes and hold the files the script expects.

## The two apps

"Documented" means the vendor's page says it, read on 2026-12-27. "To see" is for the trial.

| Question | Claude desktop app (Code tab) | ChatGPT desktop app (Codex) |
|---|---|---|
| Installing the app | Windows: administrator prompt; refused, it offers an install without Cowork (documented). Whether the Code tab then works: to see | Windows: "An administrator must approve the installation" (documented) |
| What it asks when our script runs | Manual asks before each command. Auto rarely asks, but blocks "downloading and executing code, like `curl \| bash`" by default (documented). Whether a prompt that names the exact commands is let through, and which mode a new user starts in: to see | Starts in "Approve for me": a second AI reviews what leaves the sandbox. The sandbox has no network and writes only in the open folder and temporary ones (documented). So the install must be approved to run outside it. How many questions that is: to see |
| Making the brain in the open folder | No limit documented | `.git` and `.agents` in the open folder are read-only in the sandbox (documented), and `brain init` writes both. Needs the same approval |
| Its own needs on Windows | Without Git for Windows it uses PowerShell, and starts it so that our script may run unless a company's policy forbids it (documented). MinGit has no Bash, so it stays on PowerShell: to see | Its sandbox needs an administrator's approval, except on recent Windows 11 builds with MXC (documented). Which one a clean PC gets: to see |
| New tools with no restart | By full path: expected, to see. By name: it reads `~/.zshrc`; on Windows PATH changes need quitting and reopening the app (documented). Whether a new chat is enough on macOS: to see | Not documented. To see |
| A new chat loads the rules | Yes: `CLAUDE.md` at the start of every session (documented). To confirm | Yes: `AGENTS.md` before any work, from the project's root (documented). To confirm |
| The schedule | The app has its own copy of Claude Code; the `claude` command is a separate install (documented). `brain schedule` looks for `claude` on PATH, so it can't run for a person with only the app. The app's own scheduled tasks run only while it is open (documented) | The app's scheduled tasks need it open too, and use its sandbox (documented). `brain schedule` in Codex needs the `codex` command and the Notion token |
| A computer managed by a company | An administrator can turn off local sessions, auto mode or the user's own permission rules (documented) | An administrator can limit the modes, the sandbox and local work (documented) |

On both, a company's Windows policy can forbid PowerShell scripts whatever the app does (documented by Microsoft), and one that blocks unknown programs would stop our tools in the user's folder. **A real managed computer isn't part of the trial.** The Standard account shows only what happens without administrator rights.

**What a clean Mac may do that this one can't show:** macOS ships `/usr/bin/git` and `/usr/bin/python3` as doors to Apple's tools. When an app runs `git` by itself on a clean Mac, Apple's install window may open in the middle of setup.

## Getting the clean computers

| | Way | Cost | Terms | Verdict |
|---|---|---|---|---|
| macOS | **UTM** | Free, open source | Apple's macOS 26 licence §2B(iii): two virtual copies, "testing during software development" | **Recommended** |
| macOS | Tart | Free for this use | The same; its licence only forbids competing products | Good for scripts. Its ready images aren't a user's first day |
| macOS | VirtualBuddy | Free, open source | The same | As good as UTM, macOS and Linux only |
| macOS | Erasing a spare Mac | A Mac | None | The most real, and the only true Intel check |
| Windows | **Parallels, 14-day trial** | Nothing for 14 days, plus a Windows 11 Pro licence. Then a yearly price: its own pages disagree | The only one Microsoft names, for M1 to M3; Parallels adds M4 | **Recommended**, unless a real PC can be reset |
| Windows | UTM with Microsoft's Arm64 image | Free, plus the licence | Microsoft offers the image for virtual machines on "supported hardware", but doesn't name UTM | The way on after the 14 days, if the author accepts that |
| Windows | A real x64 PC, reset | A PC | None | The best evidence: most Windows users have this |
| Windows | Windows 365 | Monthly, per user | Named by Microsoft | An organisation's computer, not a new user's |
| Either | GitHub's runners | Free here | None | Not clean, and no desktop apps. For CC-607's CI |

A Mac with Apple silicon runs only the Arm version of Windows at normal speed. The x64 builds are then covered by Windows' own emulation (`-System windows-x64`) and by CC-607's CI, not by a user's PC. Whether the two apps work in these virtual machines isn't documented on the pages read; it is the first thing to check, before the rest is set up.

## To fill: the clean computers

Each cell: the command and its output, or "not possible" and what was seen.

| Tool | macOS, ordinary account | macOS, Standard account | Windows, ordinary account | Windows, Standard account |
|---|---|---|---|---|
| Node | | | | |
| Git | | | | |
| `gh` | | | | |
| Python | | | | |
| MarkItDown | | | | |
| `brain` | | | | |
| Password, window or restart asked for | | | | |
| From the pasted prompt to `brain --version` | | | | |

| App | Claude, macOS | ChatGPT, macOS | Claude, Windows | ChatGPT, Windows |
|---|---|---|---|---|
| App version, and the mode a new user starts in | | | | |
| Password asked to install the app | | | | |
| Questions asked for the script, word for word | | | | |
| Did it refuse or change a command? | | | | |
| Did the folder stay empty until `brain init`? | | | | |
| Did Apple's tools window open by itself? | | n/a | n/a | n/a |
| Tools by full path, same chat | | | | |
| Tools by name: same chat, new chat or restart | | | | |
| Rules loaded in a new chat | | | | |
| `claude` or `codex` command present | | | | |

## Questions for CC-606, with a recommendation

1. **Git on macOS:** `dugite-native`, pinned, with Apple's tools when it fails. It is the smallest route with no password, and a large company depends on it. Someone has to move the pin when Git has a security fix.
2. **The promise:** "Our install asks for no password", never "no password", since on Windows the app does.
3. **PATH:** spec/setup.md §6.1.1 says the skill never edits PATH or the shell profile. Keep that for the first chat, where `brain` finds its tools through its launcher. Let the script add one line to `.zprofile` and `.zshrc`, or the user PATH on Windows, say so, and take it out on uninstall.
4. **MarkItDown:** install the parts for files only (PDF, Word, slides, spreadsheets, Outlook) in place of `[all]`. The download falls from 126 to 92 MB, and audio, YouTube and Azure, which setup doesn't promise, stay out.
5. **The schedule for a person with only the app:** offer the `claude` command at the schedule step and nowhere before. Anthropic's installer needs no administrator on Windows (documented), but it is a second sign-in.
6. **The CLI's packages:** ship an `npm-shrinkwrap.json`, so that each install gets the versions that were tested.

## Sources

- Git: [git-scm.com for macOS](https://git-scm.com/install/mac), [dugite-native](https://github.com/desktop/dugite-native), [Git for Windows' release](https://github.com/git-for-windows/git/releases/tag/v2.56.1.windows.2), [Apple's Command Line Tools](https://developer.apple.com/documentation/xcode/installing-the-command-line-tools), Homebrew's [support tiers](https://docs.brew.sh/Support-Tiers) and [installation](https://docs.brew.sh/Installation)
- Python: [on macOS](https://docs.python.org/3.14/using/mac.html), [3.13's schedule](https://peps.python.org/pep-0719/), [python-build-standalone](https://github.com/astral-sh/python-build-standalone)
- Node: [supported systems](https://github.com/nodejs/node/blob/v24.24.0/BUILDING.md)
- Claude: [desktop app](https://code.claude.com/docs/en/desktop), [permission modes](https://code.claude.com/docs/en/permission-modes), [commands and their time limit](https://code.claude.com/docs/en/tools-reference), [rules files](https://code.claude.com/docs/en/memory), [scheduled tasks](https://code.claude.com/docs/en/desktop-scheduled-tasks), [setup](https://code.claude.com/docs/en/setup), [Windows deployment](https://support.claude.com/en/articles/12622703-deploy-claude-desktop-for-windows)
- ChatGPT: [permissions](https://learn.chatgpt.com/docs/permission-modes), [approvals and the sandbox](https://learn.chatgpt.com/docs/agent-approvals-security), [AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md), [Windows app](https://learn.chatgpt.com/docs/windows/windows-app), [Windows sandbox](https://learn.chatgpt.com/docs/windows/windows-sandbox), [Windows deployment](https://learn.chatgpt.com/docs/enterprise/windows-deployment), [scheduled tasks](https://learn.chatgpt.com/docs/automations)
- PowerShell: [execution policies](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_execution_policies)
- Virtual machines: Apple's licence for macOS 26 (in each Mac, `/Library/Documentation/License.lpdf`), [UTM](https://docs.getutm.app/guest-support/macos/), [Tart](https://github.com/openai/tart), [VirtualBuddy](https://github.com/insidegui/VirtualBuddy), [Windows 11 on Apple silicon](https://support.microsoft.com/en-us/windows/experience/platform-variants/options-for-using-windows-11-with-mac-computers-with-apple-m1-m2-and-m3-chips), [Windows 11 for Arm](https://www.microsoft.com/en-us/software-download/windows11arm64)
