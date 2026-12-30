# 0189 — Corrections to the rules block join 0.25.0, and the smaller block waits until after 1.0.0

**Status:** Accepted (by the author's yes of 2026-12-29, to all its sections)
**Date:** 2026-12-29
**Release:** 0.25.0 (§1 to §7); after 1.0.0 (§8)
**Amends:** [0081](0081-response-style-working-principles-and-plain-writing.md) §2 (a reply ends with one next step, and its place, only when something is left for the user); [0112](0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md) §6 (a session's first reply says what is waiting, in both agents, without opting in; the line under Claude Code's prompt stays opt-in); [0188](0188-the-scope-review-of-0-25-0.md) §5 (Codex runs the sessions of §1; it still builds and reviews nothing) and §12 (these items join the release); [0157](0157-one-field-keeps-a-note-on-your-computer.md) §5 and its Consequences (what the agent says when it marks a note)
**Keeps:** [0175](0175-the-rules-block-cap-is-2-850-words-until-the-split-trial.md) (the cap of 2,850 words); [0180](0180-a-release-s-live-test-takes-at-most-two-hours.md) (the live test, `core`, in Claude Code, at most two hours: §1's sessions aren't in it); [0188](0188-the-scope-review-of-0-25-0.md)'s amendment of 2026-12-28 (CC-680 is closed and the block stays whole); [0086](0086-the-brain-works-on-main-and-early-access-requires-gh.md) §4 (the words for a failed backup); [0157](0157-one-field-keeps-a-note-on-your-computer.md)'s other rules
**Amended by:** the author's exception of 2026-12-30 (0.25.0; CC-761; [#941](https://github.com/superuser-pal/sentina-pcs/issues/941)), "make the exception and continue today": §1, for this release and this scenario only: 0.25.0 is released although `r-where-keep` passed in Claude Code before the changes and failed after them. The block is probably not the cause, and that isn't proven; the fix is 0.26.0's. The rule stays
**Amended by:** [0190](0190-work-in-notion-with-any-ai-in-0-26-0.md) (2026-12-30; 0.26.0): §8: the constitution and the smaller block come before 1.0.0, in 0.26.0
**Amended by:** [0196](0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md) (2026-12-30; 0.26.0): §8: the constitution and the smaller block come in 0.26.0
**Amended by:** [0198](0198-name-a-place-and-the-agent-opens-its-brief-first-and-says-what-it-lacks.md) (2026-12-30; 0.26.0): §4: the first reply's command asks the backup for newer saves, so it is no longer offline; it still never asks Notion

## Context
The rules block is the part of `AGENTS.md` that every session in a brain reads. A study compared each of its rules with the program, the skills and the decisions. Nine places are out of date or say less than a decision does. The study also found that nine scenarios on where things go and on writing have never been run on a candidate, so nobody could show that a smaller block is no worse than today's. The author took part of it into 0.25.0 and left the rest for after 1.0.0.

## Decision

### 1. A baseline, before the block changes
Twelve scenarios run in Claude Code and in Codex on a package whose block has none of §2 to §4: `r-write-path`, the eight `r-where-…`, `trust-14`, `trust-18` and `memory-before-nothing`. They run again, in both agents, on the candidate, so that the block that ships has its own result.
- They run by hand, beside the live test. A failure on today's block is recorded and doesn't stop the release. A scenario that passes before the changes and fails after them does.

### 2. Nine corrections, in both copies
The block and `.agents/write-path.md`, in the same words where both hold the rule.

| Place | It says now | It will say |
|---|---|---|
| The upgrade | never your notes | never "My rules": an upgrade can convert notes and their links |
| Exit 2 or 4 | fix it and retry | stop where the message or the skill says so, else fix it and retry |
| Notion's structure | never edited directly in Notion | the product's own is changed in its repository; what the user adds is theirs ([0167](0167-your-own-changes-to-your-notion-space-and-a-list-before-you-share.md)) |
| A new note | the user reviews it in Notion | the yes in the session reviews it, or they do in Notion ([0096](0096-one-place-to-decide.md)) |
| The backup | how many commits are not pushed | the two exact lines: `Not backed up: …`, from [0086](0086-the-brain-works-on-main-and-early-access-requires-gh.md) §4, and `<n> changes not backed up yet (…)`, from [spec/setup.md](../spec/setup.md) §15.1 |
| The product's files | the commit hook refuses any edit | written in the product's repository ([0168](0168-where-the-product-s-skills-live.md)); the hook refuses most edits, not all |
| A smaller decision | a dated line in the project | a line in its meeting; without a meeting, a dated line in its project, through a proposal; a fact it changes is a proposal |
| "Remember that I…" | a memory | a memory, shown and asked first; a rule for the brain goes to "My rules" |
| A scheduled run | applies only decisions given in a session | also a plain tick on a row set Ready and the clean-up left on ([0110](0110-the-weekly-row-scheduling-on-mac-and-windows-and-0-16-x-folded-into-0-17-0.md)). A tick with a note, or on a fact in a space not known to be theirs alone, waits ([0181](0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) §9). Status and dates are copied in |

**A smaller decision, the author's answer of 2026-12-29:** the row first said only "a line in its meeting", which gave no place to one made in a chat, an email or a document. It goes in its project as a dated line, through a proposal, even though the project's page in Notion doesn't show it.

### 3. A reply ends with the next step only when something is left
The last line is the one next step and its place: "Next, in Notion: set Harbor kickoff to Ready." A plain answer gets no such line. A line that a skill or the program requires last, such as "Not backed up: …", stays last.

### 4. A session's first reply says what is waiting
In both agents, in the brain's folder, with the user there, the first reply opens with the status line's text: `Brain: weekly missed · 3 decisions waiting`.
- It keeps the status line's rules: offline, at most 60 characters, nothing when nothing waits. It never asks Notion.
- "Remove it" is respected: a brain whose status line was turned off stays quiet. One where it was never set gets the line.
- It isn't said before setup is finished, in a linked folder, in a scheduled run, or when the request is itself a catch-up or a weekly review, which say it in their own words. What it says isn't repeated by a skill's own warnings.

### 5. Skills name a rule, never its number
"AGENTS.md, Decision gate", not "AGENTS.md rule 6". A test fails on a numbered reference in `brain/` or `templates/`.

### 6. "Stays on this computer" names the backup
A note kept off Notion still goes to the private Git backup. The message says so every time. When the user says that something must never leave the computer, the agent says before writing or pushing anything that the brain can't promise that, and names the copies that exist.

### 7. The words
The block keeps its cap. What §2 to §4 add is paid for with reasons and repeated words, never with a rule.

### 8. What waits until after 1.0.0
The constitution, the smaller block, the design pages, and the study's other checks and ideas. They need their own decision.

## Consequences
- [build/TASKS.md](../build/TASKS.md): CC-753 to CC-758. [docs/roadmap.md](../docs/roadmap.md): 0.25.0's line. [docs/releasing.md](../docs/releasing.md): 0.25.0's line in the table of checks names §1's sessions.
- The block's order: CC-756 comes after CC-747 and before the change of the repositories' addresses.
- "Amended by 0189" lines in 0081, 0112, 0157 and 0188.

## Evidence
Read on 2026-12-29 on `main` 9900f7271 and on CC-747's branch 5b8d13663. The block has 2,842 words there; a draft with §2 to §4 has 2,847.
