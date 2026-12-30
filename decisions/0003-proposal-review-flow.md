# 0003 — Where proposals live and how they are approved

**Status:** Accepted
**Date:** 2026-10-11
**Refined by:** [0077](0077-trust-repair-in-0-13-0.md) (every proposed change names its supporting passages, checked at creation and before apply)
**Amended by:** [0096](0096-one-place-to-decide.md) (2026-11-15; 0.16.0): proposals are decided in the session, in chat; a change that removes or replaces what the brain holds needs a yes, and text added to a note or a link goes in directly in an attended run; the Review database is removed
**Amended by:** [0196](0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md) (2026-12-30; 0.26.0): "What needs approval": in a session, what the user says and something new copied exactly from the tool that owns it go in directly, a copy that differs from a stored value is asked about, and anything else new is shown first; with nobody there it is kept as `draft`, as before

## Context
Agents propose changes (new decisions, fact updates, contradictions, memories). Options: Notion review queue, Git pull requests, chat only.

## Decision
- **Asynchronous:** pending proposals are files in `_proposals/` in the repo, published as rows in a Notion **Review** database (Approve / Reject / Edit). The next agent run applies approved rows to Markdown and commits.
- **In session:** when the user is present, the agent may ask for approval in chat instead.
- Git PRs are not part of the user experience; Git is the history underneath.

## What needs approval (resolved 2026-10-11)
- **Applies directly:** new notes (meeting summaries, new people, new decisions, new open questions). They land with lifecycle `draft` (0005), visible in Notion, reversible via Git.
- **Always a proposal:** any change to an existing note (fact updates, additions to project notes), any new note that **supersedes** an existing one (e.g. a decision replacing an older decision), contradictions, and merges suggested by dedup.
- Each review row shows what changes and the source sentence that triggered it.
- Unattended runs (future schedulers) may only add notes and flag; they never apply proposals.

Origin: obsidian-second-brain ingest confirmation gate (reviews/04-obsidian-second-brain.md).

## Evidence
reviews/02-obsidian-wiki.md (staged writes + patch files), reviews/01-claude-obsidian.md (inspect → approve → apply).
