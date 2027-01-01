# The Notion token (spec/setup.md §17)

A key that lets the brain's own program read and update Notion. It never passes through you: the user pastes it in a password window that the program opens, or in a terminal of their own.

**When:**
- **In setup, once,** right after the user saw their map in Notion (step 3), and always before step 4. Skip it in silence when `notion_token.name` is set, or when `brain log find setup` has a line with `step=notion-token`, whatever its result.
- **"Set up my Notion token",** at any time, whatever was recorded. With `notion_token.name` set, go to [a new token](#a-new-token-in-place-of-the-old-one).

Never in a scheduled run. A setup that is past step 3 already, or a finished brain, isn't asked.

## 1. What it is, and one question

**Your Notion tools are the hosted connection's** (none is named `API-…`), or you have none in this chat:

```text
One more thing for Notion, about five minutes, once on each computer: a Notion token. It is a key that lets your brain's own program read and update your Notion.
With it, what you add or change in Notion comes into your brain, and your new notes go to Notion.
Without it, I still save your notes, answer from them and add tasks to your Notion. But what you write in Notion doesn't come in, and later notes don't go there. Nothing on this computer is lost.
Do you own this Notion workspace?
1. Yes, let's do it now
2. Yes, but later
3. No, it belongs to someone else
4. I don't want a token
```

**They are the local connection's** (named `API-…`): the user already has a token for you. Ask this instead:

```text
One more thing for Notion, about two minutes: your brain's own program can read and update your Notion too, faster than I do. You paste once more the token you already made for me.
Without it nothing stops: I go on reading and updating your Notion with my own connection.
Shall we? (yes / later / no)
```

On a yes, never look for that token yourself. Say this, then go to part 3:

> Open https://app.notion.com/developers/connections, choose the connection you made for me, and copy its API token from its Configuration tab. Don't paste it here. Tell me when you have copied it.

Once it is saved, suggest the hosted connection for your own work, since Notion no longer maintains the local one. Taking the token out of the local connection's settings is the user's choice.

**The answers.** Log each, commit `setup: Notion token`, and go on with setup:

| Answer | Log | Say |
|---|---|---|
| later, the window was closed, a no to opening it or trying again, or the permission was refused | `step=notion-token result=failed reason=later` | "Fine, that can wait. Say "set up my Notion token" on any day." |
| no | `step=notion-token result=declined reason=no` | "Fine, I won't ask again." |
| it belongs to someone else, and no to part 2 as well | `step=notion-token result=declined reason=not-owner` | "Fine, I won't ask again." |

A no is never asked about again, and nothing offers the token after it.

## What was in Notion before

After the token's answer, before step 4, whether or not part 4 of [notion.md](notion.md) found other things there. ChatGPT, Claude or the user may have filled Notion before setup.

- **The token is saved:** when `notion.shared` is `false` and `settings.notion_edits` is `true` in `brain.json`, first say the line of brain-sync references/your-edits.md, "Only they can edit it", unless you said it already. Then `brain sync pull --output <a new folder>/snapshot.json`, then the list, by brain-sync references/first-list.md. Nothing to show: go on in silence. Apply nothing else of that pull: the first catch-up does. "Later" or no answer: go on, and the first catch-up shows the list.
- **No token, and your Notion tools are the local connection's:** the same list, from a read by hand (brain-sync references/by-hand.md, "Pull").
- **No token, on the hosted connection:** take in nothing, and never read the rows one by one yourself. When notion.md part 4 found other things there, say once:
  - after "later": "The <n> other things in your Notion are still only there, not in your brain. Once your token is saved, I'll show you one list of them the next time we catch up."
  - after a no: "The <n> other things in your Notion stay only there, not in your brain: bringing them in needs the token." Nothing more, and no offer.

**A token saved on another day** changes nothing here: the list comes at the next catch-up.

## 2. Make it in Notion

The names are those of Notion's pages on 2026-12-31. They can change: say what to look for.

**The owner,** on "now". Never offer them the other kind.

```text
Three things in Notion:
1. Open https://app.notion.com/developers/connections and choose New connection. Name it "My brain", choose API token, then Create connection.
2. In your Notion, open the page "<top page>", choose ••• at the top right, then Connections, then Add connection, and pick "My brain". It gets that page and everything under it, and nothing else.
3. Go back to the connection and open its Configuration tab. Check that it can read, update and insert content, and copy the API token. Don't paste it here.
Tell me when you have copied it.
```

`<top page>` is the page Brain Data is in, by its name in their Notion ("Sentina PCS" in a fresh duplicate; "Ultimate Brain" or "Segundo Cerebro" in one from before 0.25.0).

**Someone whose Notion belongs to another person.** The two warnings come before any step:

```text
Then only a personal access token can work. Two things to know before you make one:
- It reaches everything you can see in that Notion, not only your brain's pages.
- It lasts one year at most. After that you make another.
Not every Notion allows it: on Plus any member can make one, on Business and Enterprise an administrator decides, and on Free only the owner can. A guest can't.
Do you want one? (yes / later / no)
```

On the yes:

```text
Two things in Notion:
1. Open https://www.notion.so/developers/tokens and choose New token. Name it "My brain", pick this workspace, leave Notion API chosen, and choose how long it lasts.
2. Choose Create token and copy it. Notion shows it only once. Don't paste it here.
Tell me when you have copied it, or if Notion doesn't let you make one.
```

Notion doesn't let them: "Then it has to wait until your Notion allows it. Say "set up my Notion token" if that changes." Log it as "later".

## 3. Paste it

Only once they say that they copied it: the window waits a minute and a half, then closes by itself, before an app stops the command at two minutes.

**In a sandbox** (Codex in the ChatGPT app), first ask for permission to run the command outside it, as [permission.md](permission.md) says, with no try inside. The reason: "Open a window for your Notion token, and check it with Notion".

**On a Mac,** say this, then run `brain notion token set --window`:

> A window opens now, called "Sentina PCS: your brain's Notion token". Paste the token there and choose Save. If you don't see it, look behind your other windows.

**On Windows,** nobody has seen that window open yet, so never say that it opens. Say this with the line below it, then run the same command:

> I'll try to open a password window. If one appears, leave the name as it is, paste the token as the password and choose OK. If none appears, open PowerShell yourself, not in this chat, paste this line and press Enter. It asks you for the token there.

```powershell
& "<launcher>" notion token set --brain "<brain folder>"
```

**Read the answer, then `brain status`.** The token is saved when the command says `saved` and `notion_token` has `state` `saved` and `path` `program`. **No answer, because the app cut the command:** for a first token `brain status` alone tells. For one that replaces another it can't, since the old one reads as `saved` too: say you don't know, and offer the window again.

| The command answers | Then |
|---|---|
| `state` `saved` | log `step=notion-token result=done`, commit, and say "Saved. From now on your brain's own program reads your Notion, updates your pages' properties, and writes your briefs, your weekly review and new documents and reports." |
| `not-saved`, `reason` `closed` | it is "later" (part 1) |
| `not-saved`, `reason` `stopped`, or the app cut it | ask once "The app stopped this before I could see it saved. Shall I open the window again?" |
| `not-saved`, `reason` `no-answer` | ask once "The window closed before you answered, so nothing was saved. Shall I open it again?" On Windows ask first whether a window appeared at all: if not, the line they have is the way |
| `WINDOW_NOT_OPENED`, `reason` `sandbox` | ask for the permission, above. Again after their yes: the line for a terminal, or "later" |
| `WINDOW_NOT_OPENED`, any other `reason` | the line for a terminal, or "later": on Windows they have it already, on a Mac it is below |
| `INPUT_INVALID` | say its reason in your words and offer to open the window again. `top-page-not-shared`: the page isn't shared with the connection (part 2, item 2), or that person's account can't open it |
| `NOTION_UNREACHABLE` | "Notion didn't answer, so nothing was saved. Shall we try again?" |
| `SECRET_STORE_UNAVAILABLE` | "This computer's password store didn't take the token." With what the message says, and "later" |

**The line for a terminal** on a Mac. It asks twice and shows nothing while they paste:

> The window can't open here. Open Terminal, not this chat, paste this line and press Enter. It asks you for the token there. Tell me when it says Saved, or say "later".

```sh
"<launcher>" notion token set --brain "<brain folder>"
```

**In a sandbox, once it is saved,** say once: "In this app, each later command that reads or updates your Notion needs that same permission, so the app may ask you again."

## A new token in place of the old one

**`state` `unreadable`:** the token may still be there, so ask for no new one yet. Say this and stop. Only when it is still `unreadable` after they tried, or they want to change it, go on below.

```text
This computer's password store didn't answer, so I can't tell whether your Notion token is still there. Unlock it or restart your computer, then say "set up my Notion token" again. You may not need a new one.
```

`notion_token.refused` set, or `state` `missing`, or they want to change it. Say which it is, give the steps, then part 3. The one in use stays until the new one is accepted.

```text
Your brain needs a new Notion token on this computer. Which kind did you make?
- A personal access token: it lasts one year at most, so it may have run out, and Notion never shows it again. Open https://www.notion.so/developers/tokens, choose New token, and copy it.
- A connection's: open https://app.notion.com/developers/connections, choose yours, and open its Configuration tab. Copy its API token, or refresh it there first if Notion stopped accepting it.
Don't paste it here. Tell me when you have copied it.
```

## A token pasted in the chat

Don't use it, repeat it or save it anywhere, not even a part of it:

> I haven't used that token and I won't repeat it, but this chat has seen it, so it needs replacing. For a connection, refresh its API token on its Configuration tab in Notion. For a personal access token, revoke it and make a new one. Tell me when you have copied the new one, and I'll ask for it outside this chat.

**Never** the token in the brain, a log line, a command or the setup report either.
