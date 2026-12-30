# Sentina PCS

**English** · [Español](docs/es/README.md)

Sentina PCS is your personal context system. It keeps what you know in your brain.

You ask about your own work, and the answer says where it comes from:

> **You:** When does the client need the final plan?
>
> **Your brain:** The client needs the final plan by 8 May.
>
> It's in Launch plan.docx: "Final plan to the client by 8 May."

Your brain is a folder on your computer. It knows what you tell it and the files you choose. You talk to it in the Claude app or the ChatGPT app, and you see it in Notion.

<!-- place: demo -->

## What you need

- A Mac with macOS 13.5 or later, or a PC with Windows 10 or later, with 1.2 GB free and an internet connection.
- The Claude app or the ChatGPT app on that computer, signed in. With Claude you need a paid plan: its free one doesn't include Code. ChatGPT's free plan has Codex, as a limited trial. Sentina PCS is open source.
- A Notion account and a GitHub account. Both have a free plan ([what Notion's holds](docs/setup.md#the-free-plans-limit)). If you don't have them yet, make them when your agent asks for them.

<!-- place: free-plan-measure -->

<a id="get-started"></a>

## Start here

<!-- place: time -->

### 1. Make an empty folder and open it in your app

Name it `Brain` and make it in your home folder, the one with your name:

- **On a Mac:** open the Finder, choose **Go** in the menu at the top, then **Home**, and make the new folder there.
- **On Windows:** open File Explorer, write `%USERPROFILE%` in the bar at the top, press Enter, and make the new folder there.

Don't put it in Documents, the Desktop, Downloads or iCloud Drive ([why](docs/setup.md#why-not-in-documents-or-on-the-desktop)).

Then open the folder in your app: in Claude, in **Code**; in ChatGPT, in **Codex**.

<!-- place: folder-mac -->
<!-- place: folder-windows -->

### 2. Paste this text in the chat

Copy all of it, paste it and send it. It is the same for a Mac and for Windows, and everything in it is for your agent, the AI in that chat. If the app asks you to allow the install, say yes.

<!-- place: no-password -->

```text
Set up my brain in the folder I have open. Do only what this message says, and change nothing else.

First tell me: "Your app may ask you to allow this. Say yes, so that I can download the install and run it."

Then do these two steps yourself. I allow both:

1. Download the install script for this computer, with curl (curl.exe on Windows), with --fail and --location, so that a missing file is an error and is never saved. Save it as it is, under its own name, in the computer's temporary folder and not in the folder I have open.
   For a Mac: https://github.com/superuser-pal/sentina-pcs/releases/latest/download/install-macos.sh
   For Windows: https://github.com/superuser-pal/sentina-pcs/releases/latest/download/install-windows.ps1
2. Run the file you saved, to the end, only if the download ended with no error and the file's first line holds #!/bin/bash (Mac) or param( (Windows). Marks you can't read before or after it are normal.
   On a Mac: run it with /bin/bash and give it --brain followed by this folder's full path.
   On Windows: run it with Windows PowerShell (powershell, not pwsh), with -NoProfile and with -ExecutionPolicy Bypass for this run only, and give it -Brain followed by this folder's full path.

If the download ended with an error, or the first line doesn't hold that, as in a web page, tell me that the download failed, and run nothing.

The script needs the internet and writes outside this folder, so if you work in a sandbox, ask at once to run both steps outside it, for this time only. It puts its tools in one folder of their own, adds one line so that my next chats find them, and makes my brain in this folder.

It downloads about 250 MB and takes a few minutes. Run it in the background, or give it ten minutes, and tell me how far it is. When it ends, show me its message exactly as it is, and follow its lines that start with "For the agent".

If something stops it, don't look for another way and don't ask for a permanent permission. Tell me the line that fits:
- It was cut halfway: "The install stopped halfway. Nothing is lost: I'm going on from there." Then do step 2 again.
- I said no: "Nothing was installed, and you can go on using everything you already have. When you want it, say 'install it' in this chat, or paste the text again in a new one, and choose to allow it." Then wait for me.
- The app refused it by itself: "Your app stopped the install by itself. Nothing was installed, and you can go on using everything you already have. To try again, change the mode under the message box: in Claude, from Auto to Manual; in ChatGPT, from Approve for me to Ask for approval. Then say 'try again'."
- This app can't run it at all: "I couldn't install it from here." Then write the two steps for me as two lines for a terminal, with the full paths filled in.
- A window offers to install developer tools: "Close it: you don't need them."
```

[What it puts on your computer](docs/setup.md#what-the-install-does), and [how to take it out](docs/setup.md#uninstalling). If it stops, nothing is lost: [what each message means](docs/setup.md#if-the-install-stops).

<!-- place: allow-mac -->
<!-- place: allow-windows -->

### 3. Open a new chat and say hello

When you see "Your brain is ready on this computer.", open a new chat in that same folder and say hello, in English or in Spanish. If it tells you to close the app and open it again first, do that.

From there your agent takes you one step at a time: a short map of your work, which you then see in Notion; a private copy on GitHub; the project that matters this week; and an answer you really use. You can stop after any step and come back another day. [The six steps](docs/setup.md#the-six-steps).

<!-- place: first-answer -->

## What happens to your data

- **Your brain stays in its folder on your computer,** in plain text files that any program can open. Sentina PCS has no server and collects nothing.
- **What your agent reads goes to the company that makes it,** Anthropic for Claude or OpenAI for ChatGPT, under your own account.
- **Notion gets what you agree to publish:** summaries, and some documents whole.
- **Your private copy goes to your own GitHub account.** It holds your whole brain, and your agent checks that only you can open it.

What goes where, in full: [PRIVACY.md](PRIVACY.md). Read it before you bring in a client's material.

## This is a beta

You are among the first people to use it, so expect faults, and steps that change from one version to the next.

When something goes wrong, say "report this problem" to your agent. It shows you a short report, made to hold no names and nothing from your notes. Read it first: the check can miss a private word. It is sent only if you say yes. It becomes a public page on GitHub, under your GitHub name. At the end of setup it offers a report of how that went, on the same terms. For anything else, [write to us](https://github.com/superuser-pal/sentina-pcs/issues/new/choose). That page is public too, so leave out clients' names and anything from your notes.

## For technical people

**What the text above does.** It downloads one script and runs it: [macos.sh](scripts/install/macos.sh) or [windows.ps1](scripts/install/windows.ps1), with the versions and hashes of [pins.tsv](scripts/install/pins.tsv) put in. [Its contract](spec/install.md).

**With npm,** which is also the way on Linux. You need Node 22.6 or later, Git with your name and email set, [GitHub's `gh`](https://cli.github.com), [MarkItDown](docs/setup.md#markitdown-is-missing-markitdown-missing), and Claude Code or Codex:

```sh
npm install -g sentina-pcs
brain init ~/Brain --set-default
cd ~/Brain
claude
```

Or `codex` in the last line. Then say hello.

**Updating:** say "upgrade my brain", or do it [by hand](docs/setup.md#updating-later). You can also [go back to an earlier version](docs/setup.md#going-back-to-an-earlier-version).

**Your brain is Markdown in a Git repository,** and your agent works on it through the `brain` command: [every command](spec/cli.md).

**You don't need this repository to use a brain.** An agent that sets one up doesn't clone it, build it or run its tests.

**A security problem:** [SECURITY.md](SECURITY.md).

## How it is built

| Document | What it holds |
|---|---|
| [docs/setup.md](docs/setup.md) | Every setting, what to say day to day, and what to do when something fails |
| [docs/chatgpt.md](docs/chatgpt.md) | Your brain in Notion, from the Claude or ChatGPT app |
| [docs/meetings-from-other-tools.md](docs/meetings-from-other-tools.md) | Meetings from another notetaker |
| [docs/vision.md](docs/vision.md) | What the product is for, and for whom |
| [docs/roadmap.md](docs/roadmap.md) | What it does today, and what comes next |
| [docs/notion-space-design.md](docs/notion-space-design.md) | The Notion space: its databases, views and pages |
| [decisions/](decisions/) | Every decision, with its reasons |
| [build/TASKS.md](build/TASKS.md) | The plan, task by task |
| [AGENTS.md](AGENTS.md) | The rules for an agent that works on this repository |
| [CHANGELOG.md](CHANGELOG.md) | What changed in each version |

This page, the setup page (docs/setup.md) and what your brain says to you are in English and in Spanish. The other documents in this table are in English only.

## Credits

The product's skills repository began from [Matt Pocock's skills](https://github.com/mattpocock/skills), and four of the brain's skills follow his: [which ones](skills-provenance/NOTICE.md). All of it, like this repository, is under the MIT licence: [LICENSE](LICENSE).
