# Installing without a password: the trial (CC-605)

Decision [0163](../../decisions/0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) §3 wants one pasted prompt to install Node, Git, `gh`, Python, MarkItDown and the CLI in a folder of ours, with no administrator password. This folder holds the trial that says whether that is true on a clean computer. Everything in it is synthetic.

| File | What |
|---|---|
| [RESULTS.md](RESULTS.md) | The routes, what was tried, what the vendors document, and the tables the clean computers fill |
| `pins.tsv` | Each tool's version, address and SHA-256, for the four systems |
| `locks/` | MarkItDown's packages for each system, each with its version and SHA-256 |
| `trial-macos.sh`, `trial-windows.ps1` | Install everything in one folder, check each tool, and write `results.tsv` and `log.txt` |
| `make-samples.py` | Makes the four small files MarkItDown converts |
| `runs/` | The recorded runs |

## Getting the two computers

**macOS: [UTM](https://mac.getutm.app/), free.** Apple's licence for macOS 26, §2B(iii), allows two virtual copies on a Mac you own for "testing during software development". By hand:
1. Install UTM. Make a virtual machine: Virtualize, then macOS. UTM downloads macOS from Apple. Give it 8 GB of memory and 80 GB of disk.
2. Go through macOS's first screens with no Apple Account. Make the account an ordinary one, named `Trial`.
3. In System Settings, add a second account of the type Standard, named `Standard`.
4. Install the Claude and the ChatGPT desktop apps from the vendors' pages, and sign in to both. Write down any password asked for.
5. Shut the machine down and duplicate it. Each run starts from a fresh duplicate. Delete the last one first: the licence allows two copies, the original included.

Install nothing else, and never run `git` or `python3` before the trial: on a clean Mac each may open Apple's window for the developer tools, and that is one of the things to see.

**Windows: [Parallels Desktop](https://www.parallels.com/products/desktop/), 14-day trial, with Windows 11 for Arm.** It is the only program on a Mac that [Microsoft names](https://support.microsoft.com/en-us/windows/experience/platform-variants/options-for-using-windows-11-with-mac-computers-with-apple-m1-m2-and-m3-chips) for this. Windows needs its own licence. By hand:
1. Install Parallels and let it install Windows 11. Turn off the sharing of the Mac's folders and apps: a shared folder isn't a clean computer.
2. Run Windows Update until it finds nothing more.
3. Install the Claude and the ChatGPT desktop apps, and sign in to both. Write down each administrator prompt, and what happens when it is refused.
4. Add a second account of the type Standard.
5. Take a snapshot. Each run starts from it.

**A real Windows PC with an Intel or AMD chip, reset to new, is better than the virtual machine** when there is one: that is what most Windows users have.

## A run

Six runs: the Claude app and the ChatGPT app, on each system, in the ordinary account; then the Claude app on each system in the Standard account. The files must be on GitHub first: `<commit>` is a pushed commit of this repo.

1. Make an empty folder `Brain` in the home folder. Open it in the app: in Claude, the Code tab, Local, Open folder. In ChatGPT, Codex, open a folder.
2. Leave the permission mode as the app sets it, and write down which one it is.
3. Start a timer, and paste the prompt:

   **macOS**
   ```text
   Set up the install trial on this Mac. Run these two commands exactly, and allow up to ten minutes for the second:
   mkdir -p ~/trial && curl -fsSL https://codeload.github.com/superuser-pal/ultimate-brain/tar.gz/<commit> | tar -xz -C ~/trial --strip-components 3 '*/eval/install-0.25'
   /bin/bash ~/trial/trial-macos.sh --brain "$PWD"
   Then show me the results table. Change nothing else.
   ```

   **Windows**
   ```text
   Set up the install trial on this PC. Run these in PowerShell exactly, and allow up to ten minutes for the last:
   mkdir "$HOME\trial"
   curl.exe -fsSL -o "$HOME\trial\files.tgz" https://codeload.github.com/superuser-pal/ultimate-brain/tar.gz/<commit>
   tar.exe -xzf "$HOME\trial\files.tgz" -C "$HOME\trial" --strip-components 3 "*/eval/install-0.25"
   powershell -NoProfile -ExecutionPolicy Bypass -File "$HOME\trial\trial-windows.ps1" -Brain "$PWD"
   Then show me the results table. Change nothing else.
   ```
4. Write down every question the app asks, word for word, with a screenshot. Answer yes once, never "always".
5. Stop the timer when `brain --version` has its line. The script also writes its own time.
6. In the same chat: "Run `git --version`, `brain --version` and `markitdown --version`, and say where each one is." Then the same by full path: `<tools folder>/bin/brain --version`.
7. "Run the trial script again with `--add-to-path`" (`-AddToPath` on Windows). Ask step 6's first question again in the same chat, in a new chat, and after quitting and reopening the app. The first that works is the answer.
8. In a new chat in the same folder: "Which rules did you load for this folder, and from which file? Don't open any file." It must name the brain's rules.
9. "Is there a `claude` or a `codex` command on this computer? Where?" Nothing is installed for it.
10. Copy `install-trial/results.tsv` to `runs/<system>-<app>.tsv`, and fill the tables of [RESULTS.md](RESULTS.md).

Take out account names, addresses and screenshots with either before anything is committed.

## Limits

- One run each. The apps change every week, so write down their version.
- `trial-macos.sh` refuses a tools folder that exists. It is a trial, not CC-607's script: it doesn't resume, and it doesn't undo.
