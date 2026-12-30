# Installing without a password: the trial (CC-605)

Decision [0163](../../decisions/0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) §3 wants one pasted prompt to install Node, Git, `gh`, Python, MarkItDown and the CLI in a folder of ours. This folder holds how each tool gets there, what was measured on macOS on 2026-12-27, and the procedure for what is left. Everything in it is synthetic.

**What is left is CC-738's,** on 0.26.0's release candidate (moved from 0.25.0's on 2026-12-29, and to 0.26.0's on 2026-12-30): the runs inside the Claude and ChatGPT apps, and every run on a Windows PC (decision 0188 §11). **Since 2026-12-30** they are done by people who start from nothing, on their own computers, and the author makes no accounts ([0190](../../decisions/0190-work-in-notion-with-any-ai-in-0-26-0.md) §4). So the four accounts and the steps to make them, below, aren't used for 0.26.0. They stay as the way to repeat a run in a clean account. The questions and the tables still hold.

| File | What |
|---|---|
| [RESULTS.md](RESULTS.md) | The routes, what was measured, what the vendors document, what stays not proven, and the tables CC-738 fills |
| `pins.tsv` | Each tool's version, address and SHA-256, for the four systems |
| `locks/` | MarkItDown's packages for each system, each with its version and SHA-256 |
| `trial-macos.sh`, `trial-windows.ps1` | Install everything in one folder, check each tool, and write `results.tsv` and `log.txt` |
| `make-samples.py` | Makes the four small files MarkItDown converts |
| `runs/` | The recorded runs |

## The four journeys and their accounts

One new account for each journey, so that none finds what another left:

| Computer | Journey | Type | Full name | Account name |
|---|---|---|---|---|
| Mac | Claude app | Administrator | Trial Claude | `trialclaude` |
| Mac | ChatGPT app | **Standard** | Trial ChatGPT | `trialchatgpt` |
| Windows PC | Claude app | **Standard** | – | `trialclaude` |
| Windows PC | ChatGPT app | Administrator | – | `trial chatgpt`, with a space, so that a path with a space is tried |

- **One Standard and one Administrator account on each system.** A Standard account can't approve anything for the whole computer, so an install that finishes there needed no administrator. That is the stronger evidence. The Administrator one is what a person alone on their computer has.
- **Claude is the Standard one on Windows** because its vendor documents how to install it for every account; ChatGPT's sandbox may ask for an administrator there.
- **A stop and a resume** stay in the same account.
- **A journey that starts again,** or one on a later candidate, gets an account that never had the product: remove the old one and make it again. The same account after an uninstall counts only if an agent ran the check below and it lists nothing of ours. The app still remembers its earlier chats and permissions there, so a new account is better.
- **Never type a password for our install.** If one is asked for, or an administrator's name, cancel, write down the window's words, and the run has failed. What the app itself needs is the next section's.

## Install the apps first

The person does this from their own administrator account. **An administrator asked for here is the app's need, not our install's.** Write down each window that asks for one, and whether the app was already there.

- **Mac, both apps:** download each from its vendor's page and put it in the Applications folder, which every account sees.
- **Windows, Claude:** its normal installer serves only the account that runs it. For the Standard account, download the MSIX package from [Claude's page for Windows deployment](https://support.claude.com/en/articles/12622703-deploy-claude-desktop-for-windows), open PowerShell as an administrator in that folder, and run `Add-AppxProvisionedPackage -Online -PackagePath "Claude.msix" -SkipLicense -Regions "all"`. **It adds Claude for every account of the PC,** so ask the person first. Do it before signing in to the new account.
- **Windows, ChatGPT:** install it inside its own trial account, which is an Administrator one and can approve it.

If Claude doesn't appear in the Standard account, sign out and in again. If it still doesn't, run its normal installer there, let the person approve it with their own administrator name and password, and write that down: still the app's need.

## Make an account

The person does this, signed in to their own administrator account. The button names are from Apple's and Microsoft's pages, read on 2026-12-27, and may differ a little by version.

**On the Mac** ([Apple's steps](https://support.apple.com/guide/mac-help/mchl3e281fc9/mac)):
1. Apple menu, System Settings, Users & Groups, **Add User**. The Mac may ask for your password.
2. Next to New User, choose the type in the table. Enter the full name and the account name from the table: the account name can't be changed later. Enter a password and **Create User**.
3. Save your work, then Apple menu, **Log Out** ([Apple's steps](https://support.apple.com/guide/mac-help/mchlcc122483/mac)). Don't only switch users: your own apps and scheduled runs would go on beside the trial.
4. Log in to the new account. Skip the Apple Account, so that nothing of yours comes in from iCloud.

**On the Windows PC** ([Microsoft's steps](https://support.microsoft.com/en-us/windows/security/identity-signin/manage-user-accounts-in-windows)):
1. Settings, Accounts, **Other users**, **Add account**. On the sign-in window choose "I don't have this person's sign-in information", then **Add a user without a Microsoft account**. Enter the name from the table and a password.
2. Under Other users, open the new account. Next to Account options, **Change account type**, choose the type in the table, OK. Do it for the Standard one too, to be sure.
3. Save your work, sign out of your own account, and sign in to the new one.

## See what the account already finds

Before the app is opened. It only reads: it runs none of the tools, because on a Mac without Apple's developer tools `git` or `python3` may open Apple's install window. Copy the output into the journey's notes.

**On the Mac,** in Terminal:

```bash
/bin/bash -l <<'CHECK'
echo "macOS $(sw_vers -productVersion), $(uname -m)"
echo "administrator: $(id -Gn | tr ' ' '\n' | grep -qx admin && echo yes || echo no)"
for tool in node npm git gh python3 markitdown brain claude codex brew; do
  echo "$tool: $(which -a "$tool" 2>/dev/null | tr '\n' ' ')"
done
echo "Apple's developer tools: $(xcode-select -p 2>/dev/null || echo none)"
echo "Added to everyone's PATH: $(ls /etc/paths.d | tr '\n' ' ')"
echo "There for every account:"
ls -d /opt/homebrew /usr/local/bin/{node,git,gh,python3,brain,claude,codex} /Library/Frameworks/Python.framework /Applications/{Claude,ChatGPT,Codex,Xcode}.app 2>/dev/null
echo "Left by an earlier run (must be empty):"
ls -d ~/Brain ~/.claude ~/.codex ~/.ultimate-brain ~/.config/ultimate-brain ~/.local/state/gh ~/.zprofile ~/.zshrc ~/"Library/Application Support"/*brain* 2>/dev/null
CHECK
```

**On the Windows PC,** in Windows PowerShell:

```powershell
$w = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
"administrator: " + $(if ((whoami /groups) -match 'S-1-5-32-544') { 'yes' } else { 'no' })
"Windows build $($w.CurrentBuild), $env:PROCESSOR_ARCHITECTURE, PowerShell $($PSVersionTable.PSVersion), $env:USERPROFILE"
foreach ($tool in 'node','npm','git','gh','python','py','markitdown','brain','claude','codex','winget') {
  "${tool}: " + (@(Get-Command $tool -All -ErrorAction SilentlyContinue | ForEach-Object { $_.Source }) -join ' ; ')
}
"Installed for every account:"
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*' | Where-Object { $_.DisplayName -match '^(Git|GitHub|Node|Python|Claude|ChatGPT|Codex)' } | ForEach-Object { $_.DisplayName }
"Everyone's PATH: " + [Environment]::GetEnvironmentVariable('Path', 'Machine')
Get-ExecutionPolicy -List
"Left by an earlier run (must be empty):"
Get-Item "$HOME\Brain", "$HOME\.claude", "$HOME\.codex", "$HOME\.ultimate-brain", "$env:LOCALAPPDATA\*brain*" -Force -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName }
Get-ScheduledTask -TaskName '*brain*' -ErrorAction SilentlyContinue | ForEach-Object { $_.TaskName }
```

The Mac check was run on 2026-12-27. The Windows one hasn't run on Windows. "brain" in both is the name of today: after the new name (0188 §6), look for that one too.

Then ask the person one thing the check can't see: was the ChatGPT or the Claude app ever used in another account of this computer?

**Each line that isn't empty goes to the "Already there" table of [RESULTS.md](RESULTS.md),** and what it hides is not proven. Don't uninstall or rename anything to get a cleaner list.

## The install, first part of each journey

What runs is the candidate's own install (CC-607), from the prompt in its README. The two trial scripts here aren't used unless it fails.

1. **The app.** Open it (on Windows, install ChatGPT here). Write down its version and anything that asks for an administrator before our prompt is pasted.
2. **The sign-in,** by the person. Then write down the connectors and skills the app already lists: they come with the person's own account.
3. **The folder.** Choose "open a folder" in the app and write down which place it suggests ([0185](../../decisions/0185-new-files-go-to-a-folder-no-system-protects-and-a-folder-that-does-not-answer-stops-nothing.md)). Make the empty folder the README asks for, and open it.
4. **What the app leaves in it.** Before pasting anything, look at the folder from outside the app, hidden files included: `ls -A <folder>` in Terminal, `Get-ChildItem -Force <folder>` in PowerShell.
5. **The mode.** Leave the permission mode as the app sets it, and write down which one it is.
6. **The prompt.** Start a timer and paste it. Write down every question word for word, and answer yes once, never "always". Write down any command the app refused or changed. Stop the timer at the ready message, and write down whether a command was cut on the way.
7. **By full path, same chat:** "Run each tool in the `bin` folder of the install by its full path, with its version, and show me the commands and what they answered. Change nothing."
8. **By name:** "Run `git --version`, `node --version` and `brain --version`, and say which file each one is." Ask it in the same chat, in a new chat, and after quitting and reopening the app. Only an answer from our folder shows that our PATH line works: a copy that was already there answers by name too, and must stay the one that does (0188 §13).
9. **The rules,** in a new chat in the same folder: "Which rules did you load for this folder, and from which file? Don't open any file."
10. **Git's name:** "Which name and email does Git use in this folder, and which file sets them? Change nothing." The name comes from the computer's account and nobody should be asked for it (0188 §13). Write down whether it reads well as a person's name.

Later in the same journey, when setup gets there:

11. **GitHub:** how the person signs in, and whether they had to open a terminal themselves.
12. **Claude, for the schedule:** the same, and whether the `claude` command was offered there and nowhere before.
13. **On Windows, the saved token** (#651, item 1): once the schedule is on, quit the app, open Task Scheduler, select the brain's task, Run, and read its record. It passes if the run signed in with the saved token.
14. **What went outside our folder:** repeat the check above and compare. `gh` writes `~/.local/state/gh/device-id` on macOS.

Then fill CC-738's tables in [RESULTS.md](RESULTS.md). Take out names, email addresses, account ids and screenshots that show any before a commit.

## If the install fails

Write down where, then find out whether the route or the app is at fault. In the same account, outside the app, run the trial script. It uses a tools folder of its own, and `<commit>` is the candidate's.

**On the Mac,** in Terminal:
```bash
mkdir -p ~/trial && curl -fsSL https://codeload.github.com/superuser-pal/sentina-pcs/tar.gz/<commit> | tar -xz -C ~/trial --strip-components 3 '*/eval/install-0.25'
/bin/bash ~/trial/trial-macos.sh --brain "$HOME/Brain-trial"
```

**On the Windows PC,** in Windows PowerShell:
```powershell
mkdir "$HOME\trial"
curl.exe -fsSL -o "$HOME\trial\files.tgz" https://codeload.github.com/superuser-pal/sentina-pcs/tar.gz/<commit>
tar.exe -xzf "$HOME\trial\files.tgz" -C "$HOME\trial" --strip-components 3 "*/eval/install-0.25"
powershell -NoProfile -ExecutionPolicy Bypass -File "$HOME\trial\trial-windows.ps1" -Brain "$HOME\Brain-trial"
```

- **It passes:** the route works, and the fault is in the app or in CC-607's script. Paste the same commands in the app to tell which.
- **It fails:** the route is at fault. `install-trial/log.txt` says which step.

Copy `install-trial/results.tsv` to `runs/<system>-<app>.tsv`. If ChatGPT can't be made to work, the author is told, and 0.25.0 says "Works with Claude" (0188 §5).

## Remove the account

Only the trial's accounts, and only when their results are safe.

1. **Copy the notes and results out,** to `/Users/Shared` on the Mac or `C:\Users\Public` on the PC. Deleting the account deletes its files.
2. **Run the product's own uninstall** in the trial account, the schedule first ([today's steps](../../docs/setup.md#uninstalling); CC-739 writes the new ones). It is also the only test of those steps on a real computer. On Windows it matters more: the runs live in Task Scheduler, and the pages read don't say that they go with the account.
3. **Online, by the person,** and only what this journey made: the private repository on GitHub, the trial's Notion space and its connection, and the access given to `gh` in GitHub's settings. Look at each name before deleting it.
4. Sign out of the app, then log out of the account.
5. **From your own account:**
   - **Mac** ([Apple's steps](https://support.apple.com/guide/mac-help/mchlp1557/mac)): System Settings, Users & Groups, the Info button beside the trial's user, **Delete User**, **Delete the home folder**, Delete User. An account that is still logged in can't be selected.
   - **Windows** ([Microsoft's steps](https://support.microsoft.com/en-us/windows/security/identity-signin/manage-user-accounts-in-windows)): Settings, Accounts, Other users, open the trial's account, next to Account and data **Remove**, and confirm. It takes the account's data off the PC.
6. **Check:** no folder of the trial is left in `/Users` or `C:\Users`, and on Windows Task Scheduler has no task of the trial. Move the results out of the shared folder.
7. **The apps** installed for every account may stay or go: the person decides. On Windows, a Claude added with the command above also needs `Remove-AppxProvisionedPackage`, or each new account gets it.

## What such an account can't show

It is a new person's account, not a new computer. What the computer already has for everyone is still there. The list is in [RESULTS.md](RESULTS.md), under "Not proven", and no text for users may claim anything on it.

## Limits

- One run each, so each app is tried in only one type of account on each system. The apps change often, so write down their version.
- `trial-macos.sh` refuses a tools folder that exists. It is a trial, not CC-607's script: it doesn't resume, and it doesn't undo.
- Both trial scripts install all of MarkItDown and the CLI 0.23.0, as measured. The product installs the parts for files only, and its own version.
