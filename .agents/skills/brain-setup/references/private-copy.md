# Step 4: the private copy

A copy of the brain in the user's own GitHub account, that only they can open. It comes right after the map, and nothing more goes into the brain until it works or the user goes on without it (SKILL.md, "Nothing more goes in before the private copy"). **It is optional:** nobody needs a GitHub account, or `gh`, to use the brain. It is "your private copy" or "your backup" in everything they read, and "where files are kept safe online" when they ask what GitHub is.

## 1. Say what it is, and ask

> Your map is saved, but on this computer only. Let's keep a private copy so you never lose this. It goes to GitHub, a free service that keeps files safe online, in an account that only you can open. It takes about 5 minutes. Shall we?

**It is asked once.** A yes to SKILL.md's "Next: a private copy" line, or asking for the copy themselves, is already the yes: say this without "Shall we?" and go straight on to part 2.

- **No, "later", or "go on without it":** say once, "That's fine. Your brain is only on this computer. If you lose the computer, you lose it. Say "make my private copy" when you want one." Log `step=backup result=declined`, commit `setup: no private copy`, and go on to the next step in the same message, taking in what was waiting for the copy. Don't offer it again in setup.
- **The same answer about a copy that is there and doesn't count** (anyone can open it, it can't be opened, it isn't on GitHub): "That's fine. That copy doesn't count as a backup: if you lose the computer, you can lose your brain. Say "fix my backup" when you want to." One that anyone can open gets one sentence more: "Nothing more is sent to it while anyone can open it." Log, commit and go on as above. The no is about going on, and never makes that copy count.
- **They already have OneDrive, iCloud, Dropbox or a disk,** or the brain's folder is inside one of them: it changes nothing above. Only a private copy on GitHub counts. Add to the no's answer, once, with the service's name: "OneDrive keeps your files, and it isn't a private copy of your brain: I can't check that it has all of it."
- **Asked for after a no, or after setup:** parts 2 and 3. The copy gets the whole history, not only what is new. Setup's log line and commit are the same.
- **An `origin` is there already** (`checks.remote` passes), from an earlier version or an earlier chat: don't ask. Make "The check" below; when it passes, log `step=backup result=done`, commit, and say nothing but the last message.

## 2. Sign in to GitHub

This part and the next need the internet and the app's permission. How to ask, and what to say after a no: [permission.md](permission.md). After a no, log nothing.

**`gh` isn't on the computer:** [prerequisites.md](prerequisites.md), "One piece is missing", now and not before. On a no to installing it, part 1's no.

`gh auth status --hostname github.com` first: signed in, skip this part without a word. Not signed in:

1. Start `gh auth login --hostname github.com --git-protocol https --web` **in the background** and read what it prints: a one-time code and a page. It waits for the user, for up to 15 minutes.
2. Give both, with the code it printed:

   ```text
   Three things to do in your browser:
   1. Open https://github.com/login/device
   2. Sign in. If you have no account, make a free one there first, then open the page again.
   3. Type this code: <code>. Then choose "Authorize".
   Tell me when it's done. I never see your password.
   ```

3. On "done", `gh auth status --hostname github.com` again. It passes: `gh auth setup-git --hostname github.com`, and go on. It doesn't: look at what the command printed; a code that ran out gets a new one, once.
4. **No code came out** (the app doesn't let the command run, or it ended by itself): give the one line, whole, with `gh`'s full path when it isn't found by its name, and wait:

   > I can't open the sign-in from here. Open the Terminal app on your computer, paste this line, press Enter and follow what it says. Then come back and say "done".

   The line is `gh auth login --hostname github.com --git-protocol https --web`. On Windows the app is called PowerShell.
5. **Still not signed in:** log `step=backup result=failed reason=gh-signed-out`, commit, and say "GitHub didn't let you in, so there is no private copy yet. Nothing is lost: your brain is on this computer. We can try again now, or go on without it." Go on without it: part 1's no.

Never ask for a password, a code or a key in the chat. The brain keeps the name and the address it saves with: signing in changes neither.

## 3. Make it

1. **A look at the whole history for keys,** before the first send to a new copy: `brain secrets scan --history`. Nothing found: go on without a word. `SECRET_FOUND`: send nothing yet, name each file and rule and never the key, and say: "Before I send it: your brain's history holds <n> keys or tokens. Change each one where it was made, so that the old one stops working. Then say "go on"." On that, or when they say it isn't a key, `brain secrets allow <fingerprint> --reason "<why>"`, commit `brain.json`, and look again.
2. **No `origin`:** `gh repo create <brain folder name> --private --source <brain folder> --push`, on the brain's working branch. The name is taken: try `<brain folder name>-2`, and so on, without asking; say the name at the end. Another failure: reason `remote-failed`.
3. **The check,** below.
4. **It passes:** `git push -u origin <working branch>` when the branch has no upstream yet, then `git remote set-head origin <working branch>`, so that `brain status` finds the working branch from then on. Log `step=backup result=done`, commit `setup: private copy`, and send that commit too.
5. **It fails:** log `step=backup result=failed reason=<code>`, commit, say the fix below, and stop here.

Then say:

> Done: your private copy is in your GitHub account, as <name>, and only you can open it. From now on I keep it up to date by myself.

## The check

After the user's no (`backup.copy.declined` `true`) there is no check. Otherwise it is made here, on coming back, and before the first thing taken in in each chat until setup ends. Two things, in the brain folder:

1. **It is private:** `gh repo view --json isPrivate` says `true`.
2. **Everything reached it:** `git push` succeeds, or has nothing to send. With changes waiting and no upstream, `git push -u origin <working branch>`. Never before 1 passes.

| What happened | Log | Say |
|---|---|---|
| both pass | `step=backup result=done`, unless `backup.copy.works` is `true` and the latest line is `done` | nothing more, or "your private copy is up to date" on coming back |
| no internet, GitHub out of reach, a time-out | nothing: you couldn't check | "I couldn't check your private copy." |
| not signed in | `result=failed reason=gh-signed-out` | "GitHub asks you to sign in again." Then part 2 |
| `isPrivate` is `false` | `result=failed reason=remote-public` | "Anyone can open your copy on GitHub right now. Shall I make it private?" On the yes, `gh repo edit --visibility private --accept-visibility-change-consequences`, then the check again. On a no: "Then nothing more goes in until only you can open it, or you say "go on without it"." That is part 1's no. After setup: "Then it doesn't count as a backup." |
| `gh` can't open it (deleted, a folder, another host, no access) | `result=failed reason=remote-failed` | "I can't open your copy on GitHub: it may have been deleted or moved. Shall I make a new one?" On the yes, `git remote remove origin`, then part 3 |
| the send is refused | `result=failed reason=push-failed` | [backup.md](backup.md)'s words for that failure, and "fix my backup" |

**A log reply with `files`** names a file that goes in the same commit.

**`done` needs both, in the same chat.** A copy that is private but didn't get everything isn't done, and neither is one you couldn't look at.
