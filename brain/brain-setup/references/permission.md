# When the app asks for permission

The user's yes to what is written is one thing, and the app's permission to run it is another. This file is about the second: for a save, a backup, an update, and a piece to install (spec/install.md §11 in the Sentina PCS repository). In a scheduled run nobody can answer: this file doesn't apply there, and a refusal is reported as any other failure.

## Asking

1. **Run it yourself and let the app ask.** Never hand the user a command while the app can run it.
2. **One line before the first one of a chat,** then no more: "Your app may ask you to allow this: I'm about to save what you agreed. Say yes." In place of "save what you agreed": "send it to your private copy", "get the newest version", "install <tool>". Say "may": in some modes a second AI answers and the user sees no question.
3. **In a sandbox** (Codex in the ChatGPT app), ask at once to run the command outside it, with no first try inside. The sandbox has no network and can't write in the brain's `.git` or `.agents`, so this holds for `git commit`, `git push`, `gh`, `brain upgrade`, the install script, and each `brain` command that commits or uses the Notion token. Reading needs no permission.
4. **Give the reason in plain words,** as the user would say it ("Save your notes in your brain"), and ask for one thing at a time.
5. **Never ask for a permanent permission or for full access,** and never change the app's settings.

## A no

From the user or from the app itself: say **one line** and go on with what can go on. Try nothing that needs the same permission again until the user asks, and never look for another way to do it.

| What was refused | Say |
|---|---|
| a save | "Not saved yet: the permission was refused. I can go on answering from what your brain already has. Say "save my changes" to try again." |
| the backup | [backup.md](backup.md)'s last line, with its reason for a refused permission |
| the first private copy | "No private copy yet: the permission was refused. Your map stays on this computer, and you can still correct it and ask about it. Say "make my private copy" to try again." |
| the newest version of the program | "Nothing was updated: the permission was refused. Your brain goes on with the version it has. Say "upgrade my brain" to try again." |
| `brain upgrade`, once the program is new | "The program is new, but your brain isn't up to it yet: the permission was refused. You can go on asking me things. Say "upgrade my brain" to finish." |
| the window for the Notion token (log it as "later", [notion-token.md](notion-token.md)) | "No Notion token yet: the permission was refused. Setup goes on without it. Say "set up my Notion token" to try again." |
| a missing piece | "<tool> isn't installed: the permission was refused. <what goes on without it>. Say "install it" to try again." |

- **After a refused save,** leave the files as they are, and hold what was agreed in this chat. When they ask again, do the refused step, and nothing twice.
- **The app refused by itself, with no question to the user:** the same line, still one, with this in place of its last sentence: "Your app decided that by itself: to answer it yourself, change the mode under the message box, in Claude from Auto to Manual, in ChatGPT from Approve for me to Ask for approval, then say "try again"."
