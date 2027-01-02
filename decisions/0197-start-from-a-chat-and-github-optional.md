# 0197 — Start from a chat, install with no command, and GitHub is optional

**Status:** Accepted (by the author on 2026-12-30: "yes to all eight decisions", 0190 to 0197)
**Date:** 2026-12-30
**Release:** 0.26.0
**Amends:** [0163](0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) §2 and §5 (a chat can fill Notion before anything is installed), §3 (no prompt with commands to paste) and §6 (the private copy is offered, not required); [0086](0086-the-brain-works-on-main-and-early-access-requires-gh.md) §3 (a GitHub account and `gh` signed in are no longer needed); [0078](0078-onboarding-and-early-access-in-0-14-0.md) §1 and §2 (when the template is copied, and setup's first step); [0188](0188-the-scope-review-of-0-25-0.md) §13 (what waits when the private copy can't be checked); [0084](0084-the-notion-template-is-the-authors-emptied-space-with-example-rows.md) (each version has its own template link)
**Keeps:** [0163](0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) §3's rule that no text promises what a run hasn't shown, §4 (any first message goes on with setup), §7 and §8; [0086](0086-the-brain-works-on-main-and-early-access-requires-gh.md) §1, §2 and §4 (one working branch, no pull requests, "backup" and not Git words); [0104](0104-product-design-principles.md)
**Amended by:** [0199](0199-the-notion-token-is-a-setup-step-and-the-program-writes-what-the-agent-retypes.md) (2026-12-31; 0.26.0): §3: one named exception. Where the password window for the Notion token can't open, the user can type one command in a terminal, or leave the token for later, and setup finishes

## Context
Today a person installs first and sees something of theirs later. Setup stops without a GitHub account, a thing many people don't have and don't know.

## Decision

### 1. Start from a chat
The user copies a short text from the repository's page and pastes it in ChatGPT or Claude. The app follows it: it helps them copy the template, asks about their work and fills their Notion: areas, projects, goals, people. Installing comes after, when they want the brain to keep it. Filling an empty Notion is a task the user gave the app, so it fits rule 1 ([0196](0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md) §3).

- **The text itself holds the steps that can't be missed:** check that the Notion is empty and that there is one copy of the template, show the list of what it will write, and wait for a yes. A link in it only adds background: nothing that must be followed is behind one.
- **It stops** when the Notion already has rows, or when it finds more than one copy of the template.
- **It says what it can't do:** until the brain is installed, nothing has a history, a source or an undo.
- **It is the same text for both apps,** in English and Spanish. It holds no command.
- If an app doesn't follow the text or can't write in Notion (trials 1 and 2 of [0190](0190-work-in-notion-with-any-ai-in-0-26-0.md)), its user installs first, as in 0.25.0.

### 2. What the chat filled is taken in once, as one list
When the brain is installed and connected, it shows one list: what is new, what may be repeated and what lacks something. A row made twice is shown and never taken in twice. A goal with no Why is asked about, not dropped. One yes takes the list in, and one undo takes it back out.

### 3. Install with no command to paste
The user says what they want in the app. The AI asks for permission and runs the install. This is a promise only once the journeys have shown it on a Mac and on Windows.

### 4. GitHub is optional
- Setup offers a private copy, with one plain warning for a no: "Your brain is only on this computer. If you lose the computer, you lose it."
- **Without a backup the brain works,** and says at the end of a run that there is no copy.
- **Your edits in Notion keep being asked about until a backup exists** ([0191](0191-your-edits-in-notion-count-with-an-undo.md) §2).
- **Only a private GitHub copy counts as a backup in 0.26.0.** A folder in OneDrive or iCloud doesn't count yet: the warning stays, and edits in Notion go on being asked about. The program can check a private Git copy and nothing else. (The author, 2026-12-30.)
- The private copy can be added at any time.

### 5. Each version has its own template link
0.26.0's template is a new one with a new link, in each language. The link of 0.25.0 stays as it is, so nobody on 0.25.0 copies a space their version doesn't know.

**Note, 2027-01-02: how the new ones are made.** The author's answer of that day. Each new template starts as a duplicate of the published one of its language, English and Spanish, and is brought to migration 0036 there. It is published with a link of its own. For 0.26.0 nothing is written in the two published ones, and no new copy of the author's space is made ([0084](0084-the-notion-template-is-the-authors-emptied-space-with-example-rows.md)). The steps are in [notion/TEMPLATE.md](../notion/TEMPLATE.md#what-0260-changes-in-both-templates) (CC-792).

## Where each part is built
CC-767 (§2), CC-782 (§1), CC-783 (§3), CC-784 (§4), CC-792 (§5).

## Consequences
- `spec/setup.md` §5 to §7, §9 and §19, `spec/install.md` and `spec/cli/status.md` change before the code.
- `docs/chatgpt.md`, the README and the setup page, in both languages.

## Not taken
- **Pasting only the link** (the author, 2026-12-30). Tried that day in an ordinary chat, on paid accounts: ChatGPT read the repository's page and a page it links, word for word. Claude reached them and gave the sense, not the exact words; it says that its tool passes on a smaller model's reading. So a step that must be followed can't sit behind a link.
- **A form or a website that fills Notion:** the product runs no service.
- **A backup made without asking:** it would need an account the user didn't choose.

## Evidence
- `spec/setup.md` §6, §7 and §19, `spec/install.md`, `docs/setup.md`, `docs/chatgpt.md`, `notion/TEMPLATE.md`, at 0.25.0.
