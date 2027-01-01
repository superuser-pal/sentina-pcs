# 0199 — The Notion token is a setup step, and the program writes what the agent retypes

**Status:** Accepted (by the author on 2026-12-31: "yes, make the token a normal setup step"; and the same day, on the four questions this record had left open, "yes to all four")
**Date:** 2026-12-31
**Release:** 0.26.0
**Amends:** [0137](0137-scheduled-runs-sign-in-from-the-secure-store-and-nothing-wakes-the-computer.md) §1 and [0160](0160-the-command-that-saves-the-scheduled-sign-in-checks-it-first.md) (the Notion token can also be entered in a password window; the Claude sign-in stays in a terminal); [0169](0169-the-brain-s-program-reads-and-writes-notion-properties-with-your-own-token.md) (the program also writes the text of the pages in §3, and a person with no token is told what they miss); [0186](0186-the-program-writes-the-report-in-the-week-s-new-row.md) §1 and §4 (more than one page body, with nobody there too, and a week's row that already exists); [0188](0188-the-scope-review-of-0-25-0.md) §13 (when setup asks for the token); [0197](0197-start-from-a-chat-and-github-optional.md) §3 (one named exception); [0015](0015-notion-access-via-mcp.md) and [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7 (page bodies no longer all stay with the agent); [0190](0190-work-in-notion-with-any-ai-in-0-26-0.md) §1 (this joins the release)
**Keeps:** [0051](0051-unattended-catch-up-and-schedules.md) (a run with nobody there publishes only when `settings.publish` is `auto`); 0137 otherwise (the secure store only, one item per brain on each computer, no fallback to a file, and the agent sees a name and a state); 0160's check before a token replaces the one in use; [0191](0191-your-edits-in-notion-count-with-an-undo.md) §4 (a brief is read before it is written, and your lines are left alone); [0146](0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md) (a write whose end is unknown is read before anything is sent again); [0104](0104-product-design-principles.md)
**Amended by:** —

## Context
Setup connects the agent to Notion through Notion's **hosted connection**: the user signs in from the app. The **token** is a separate key that lets the brain's own program read and write Notion. Since 0.25.0 it is asked for only after a yes to a schedule, and a no is answered with "everything works as it does now".

That is untrue on the hosted connection. Without a token:
- **A full read of Notion never ends.** The program needs the replies of Notion's API. The hosted connection answers in another form, without the time of the last edit, and the agent may not retype a reply.
- **So nothing comes in and little goes out.** New rows, meetings, ticks and edits aren't taken in. After setup's first publication, notes aren't sent, because each publication starts with that read.
- **What works:** saving notes and answering from them, setup's first publication, and the tasks a catch-up makes.

A token alone doesn't close two gaps:
- **New Documents and reports** are typed again by the agent, whole, to reach Notion. Sometimes it stops there (#941).
- **Briefs** are changed block by block. The hosted connection has no tools for blocks, so there the agent can't write them at all.

A brain whose agent uses the older local connection, with its `API-…` tools, can do both by hand today. The new texts must be true for it too.

## Decision

### 1. The token is a normal step of setup
- **When:** in the step that connects Notion, once the user has seen their map there, and no longer only after a schedule.
- **For whom:** whoever owns the Notion workspace, since only an owner can make the connection the token comes from.
- **Someone whose Notion belongs to another person** is offered Notion's **personal access token,** where their plan allows it. By Notion's pages, read on 2026-12-30: any member can make one on the Plus plan, and on Business or Enterprise when an administrator allows it. They are warned first of two things: it reaches everything they can see, not only the brain's pages, and it lasts one year at most.
- **What it says first:** what the token gives, what doesn't work without it, and about how long it takes.
- **"Later" and "no" are both fine.** Setup goes on and can finish. A no is kept and never asked again. "Set up my Notion token" opens the step at any time.
- **An upgraded brain** isn't asked at the upgrade. It hears §4's line when something needs the token.

### 2. It is entered in a password window, never in the chat
- **The brain's program opens the system's own password window,** on macOS and on Windows. The agent starts the command, and the user pastes the token in the window.
- **The value goes from the window to the secure store,** once Notion has accepted it. It is never in the chat, an argument, the command's output, a log or a file.
- **The window says whose it is:** the brain's, for the Notion token, and not for the computer's password. Closing it saves nothing and counts as "later".
- **It opens only for a user who is there,** never in a scheduled run.
- **A token pasted in the chat isn't used or repeated.** The agent says so and asks the user to replace it in Notion with a new one.
- **Where the window can't open,** the user can type one command in a terminal, as today, or leave the token for later. Setup finishes either way. **This is the one named exception to [0197](0197-start-from-a-chat-and-github-optional.md) §3,** which promises no command to paste. It doesn't keep the beta closed ([0190](0190-work-in-notion-with-any-ai-in-0-26-0.md) §2), since nobody must do it.
- **If the window opens in neither app on one of the two systems,** the author is asked again.
- **It was tried small first,** as the author was told (Evidence). Each app and system where nobody has seen the window open is listed as not proven, and no text promises it there.

### 3. With the token, the program writes the text the agent retypes
**First, new Documents and reports.** The program makes the page with its whole text in one call. The page counts as published only when it was read back whole. A lost answer is settled by looking for the page, never by making a second one. It is what 0186 does for the week's new row.

**Then, the briefs of Areas and projects.** The program makes the edits that `brain sync brief` gives the agent today:
- it reads the page just before it writes;
- it changes only blocks it wrote;
- it stops at a line the user edited, leaves it as it is, and asks once (0191 §4).

**A week's report that is already in Notion** gets its new text the same way. The user's ticks and notes stay.

**In a scheduled run too,** all of this, only if the user already lets the brain publish by itself (0051). A brief they edited still waits for them.

**On the hosted connection, a brief and a week's row that exists need the token.** There is no other way to change a block there.

**What stays with the agent:** a page made from a template, a new version of a Document that is already in Notion, or of a report that isn't the week's, moving a page to the trash, and every judgement.

### 4. People without a token are told what doesn't work, when it matters
| When | What they are told |
|---|---|
| At the setup step, after "later", a no, or "I don't own it" | What works, what doesn't, and that nothing on their computer is lost |
| They ask for something that needs it: "catch up", publish, keep a document in full, a brief | What wasn't done, where their text is, and that it needs the token. With no recorded no, also the words "set up my Notion token" |
| A token stops working, or isn't on this computer | The same, in place of "your agent does it" |
| A scheduled run | One line in its report |

- **One line for each request,** not one for each note, and never a question that comes back.
- **After a no,** the line says only what wasn't done and why. It offers nothing.
- **It says what is true for that connection.** With the local connection's tools the agent does the work by hand, and the line isn't shown.

Example, on "catch up": `I couldn't read your Notion: that needs a Notion token, which this brain doesn't have. Your notes are safe on this computer. To add it, say "set up my Notion token".`

No text says any longer that everything works without one. The sentences that say so are listed in the rows that own their files.

**How a scheduled run is recorded** (2026-12-31, chosen in CC-805 as a default, not yet asked of the author). A run on the hosted connection in a brain with no token set up is recorded as **complete**, not as failed: nothing went wrong, and a failure would come back every day after a no. Its record says that Notion wasn't read, so nothing reads as up to date. This holds only when the program itself finds that no token is set up. A token that Notion refused, that isn't on this computer, or that the computer's store didn't give keeps its own warning, and anything else that fails in the run still makes it fail (spec/cli/notion-token.md §5.57.7).

## Details chosen by the agent
The agent that wrote this record chose these, inside what the author accepted: the step's place in setup, that an upgraded brain isn't asked, that the line after a no offers nothing, and what happens to a token pasted in the chat. From the window's trial, and not asked of the author: in the ChatGPT app the agent asks for permission first, before it runs the command, and says why, since that app's sandbox lets it open no window and reach no Notion. From the review of the same work: the weekly review lists the databases you registered, wherever they are, and any other only inside the brain's own space, whatever the token can see, asking about 20 places at most in one review, and a token isn't refused for a beginning the program doesn't know.

## What waits until after the beta
- **The program reading hosted replies.** They lack the last edit, a mark for the trash and a sure sign for an empty value. A value read wrongly could lead the brain to write over the user's.
- **The program signing in to the hosted connection by itself.** It has the same gaps and no tools for blocks.
- **`ntn login`,** Notion's own command-line sign-in, which would leave nothing to paste. It is one more program to install, and nobody has tried it here.

## Where each part is built
CC-803 (§1, §2, and §4 in setup and in the token's own messages), CC-766 (§3, new Documents and reports, and §4 for a document kept in full), CC-806 (§3, briefs and the week's row), CC-805 (§4 in the other skills and messages), CC-790 (the guides and the setup page).

## Consequences
- `spec/setup.md` §17 and §19, `spec/cli/notion-token.md`, `sync-publish.md` and `sync-brief.md` change before the code.
- CC-767 and CC-768 need a full read of Notion. On the hosted connection with no token they do nothing, and say so.
- #941 closes with the token and not without one: there, the reply says that the page isn't in Notion.
- **Nothing is known that the step back to 0.25.0 must undo.** The token, its name and the answer are 0.25.0's own. A row that finds otherwise declares it (`spec/skills-delivery.md` §8.4).

## Design principles (0104)
- **Simplest first:** it extends two paths that exist, the week's new row and `brain sync brief`. No new database, setting or service.
- **The user's effort:** one more step in setup, once on each computer. It takes away the wait for things that would never arrive.
- **The whole life of each thing:** `brain notion token remove` and a token that stops working stay as they are, with true words.
- **macOS and Windows, Claude Code and Codex:** one behaviour, with a permission asked first in the ChatGPT app, and the terminal where the window can't open.

## Not taken
- **The program saves the agent's replies through a hook** (CC-766 as first planned). The hosted replies lack what the brain needs. In Codex each hook must also be approved by the user, and one that isn't is skipped with no warning.
- **Publishing one new document over the hosted connection, with no token.** Its page would appear once and never be updated.
- **Only the plain words of §4.** A beginner's brain would never take in what they do in Notion.

## Evidence
- The author's answer of 2026-12-31. They were asked about the token as a normal step, in a window the program opens and never in the chat; the program writing new documents, reports and briefs with it; and true words about what doesn't work without one. They were told that the window is tried on a small scale first.
- Their second answer that day, "yes to all four", with the recommendation shown for each: a terminal command or later where the window can't open; the personal token, with its two warnings; writing in scheduled runs when the brain already publishes by itself; and the text of a week's report that is already in Notion.
- One reply of the hosted connection to a query on a made-up database, 2026-12-30, with the author's yes: no last edit, no mark for the trash, and "there are more rows" with no way to ask for them.
- Codex 0.180.0 with a made-up local server, 2026-12-30: a hook that wasn't approved was skipped with no warning.
- Notion's documentation on tokens, and Microsoft's on its password window.
- The window's trial, 2026-12-31, on a Mac, with a made-up word:
  - Claude Code and Codex, started from a terminal app: it opened, and the word was stored, read back and deleted.
  - The Claude desktop app: the same, at once, and Notion answered.
  - The ChatGPT desktop app: inside its sandbox the window was refused and Notion couldn't be reached. Run again outside the sandbox, after the user's yes, everything worked.
  - **Windows: not tried.** No text promises the window there.
- `src/lib/{sync-snapshot,sync-pull,notion-write,row-body}.ts`, `spec/cli/{sync-publish,sync-brief,notion-token}.md`, `spec/setup.md` §17 and §19.
