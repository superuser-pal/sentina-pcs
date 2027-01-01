# 0194 — Notion AI, context packs, the Claude Desktop extension and old versions leave

**Status:** Accepted (by the author on 2026-12-30: "yes to all eight decisions", 0190 to 0197)
**Date:** 2026-12-30
**Release:** 0.26.0
**Amends:** [0035](0035-notion-ai-prompts-read-only.md), [0054](0054-brain-assistant-buttons.md), [0058](0058-acceptance-is-current-as-of-the-click-minute.md), [0101](0101-where-notion-ai-and-the-brain-each-write.md) §3, §7 and §8.4 to §8.6, [0103](0103-first-things-first-and-upgrades-with-unrelated-work.md) §1, [0163](0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) §10 and [0188](0188-the-scope-review-of-0-25-0.md) §16 (Notion AI); [0043](0043-see-what-the-brain-took-in.md) and [0045](0045-review-in-one-row-fix-before-ingest.md) (Refresh asked and What to fix no longer have a button; the living reports themselves stay); [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §4 and [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §5.1 (context packs); [0140](0140-rules-for-the-local-server-s-tools-numbers-and-dates-checked-and-readers-of-source-text-without-tools.md) §1 and [0152](0152-the-local-server-s-contract-three-marks-names-pass-captures-wait-and-the-version-range.md) (the local server and its extension); [0166](0166-save-this-chat-a-short-handoff-you-approve-once.md) (Save this chat was to use the server); [0109](0109-meetings-use-the-inbox-s-status-names.md) (Meetings' old status names are no longer read)
**Keeps:** [0101](0101-where-notion-ai-and-the-brain-each-write.md) §8.1 to §8.3 (minutes from any tool, or written by the agent from a transcript); [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §4 (the key layer, which feeds "What your brain knows"); [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §3 (switches and the secret scan); [0021](0021-notion-first-creation.md) (what you create in Notion comes in)
**Amended by:** —

## Context
Each of these helps few people, and each costs tests, texts in two languages and a choice at setup. Notion AI's buttons need a paid plan. A pack is uploaded by hand and grows old. The extension serves one app on one computer. An AI that reads Notion with the guide ([0196](0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md)) does the same for everyone.

## Decision

### 1. Notion AI leaves
- **Notion Brain Assistant,** its instructions, its three buttons and the Accept step (Accept, Accepted, Accepted at) are no longer part of the product.
- **Today, Prep and Write minutes stay,** as pages in Skills. Any connected AI can follow them.
- **Before the upgrade, a document that waits on Accept is settled** in a session: taken in, or left as it is.
- **The user deletes their own assistant.** The product can't, and the migration says how.
- **Meetings from Notion's own notes still come in,** as from any other tool.

### 2. Context packs leave
"Make my context pack" answers that the app can read Notion with the guide.

### 3. The Claude Desktop extension leaves, and the local server with it
Nothing else uses the server, so its commands go too. **What it saved and nobody took in is taken in first.** The upgrade stops and says so when something waits.

### 4. Versions before 0.25.0 leave
- **0.26.0 opens a brain on 0.25.0 or later.** An older one is refused and left unchanged, with the way: 0.25.0 first, then 0.26.0.
- The conversions, old names and old states read only for them go from the program and the skills.
- **Added on 2027-01-01, by the author: a brain whose version record is missing or damaged.** The record is `skills.lock.json`. The version then comes from the newest good copy of it in the brain's Git history, which the brain's creation, each upgrade and each step back leave. 0.25.0 or later goes on. For an older one, none, or a history that can't be read, `brain upgrade` changes nothing and gives the same two steps. Commit messages aren't read, since a person can write one. Every other command refuses an older version in the same way; when no version is found it goes on as before, and only the upgrade, which would mark the brain as new, stops.
- **Clarified on 2027-01-01:** "read only for them" keeps what a 0.25.0 brain, or a Notion space with migrations still to do, can hold. So Meetings' old status names, and the `references` and `concepts` keys that migrations 0009 and 0005 store, are still read.

### 5. What leaves is hidden first
Nothing the user wrote is deleted. Fields and pages go for good only in the clean-up ([0190](0190-work-in-notion-with-any-ai-in-0-26-0.md) §5).

## Where each part is built
CC-776 (§1), CC-788 (§2 to §4).

## Consequences
- `spec/cli/pack.md`, `spec/cli/mcp.md` and `spec/surface.md` lose what leaves; `spec/cli/upgrade.md` gets the refusal, first.
- CC-626 and CC-627 (Save this chat) lose the server they were planned on. They are planned again with the guide in `1.next`.
- CC-546 asks that a brain of every version since 0.14.0 still opens. It now says 0.25.0.
- #630 and #709 are about packs and the server, and close with CC-788.

## Not taken
- **Notion AI kept as optional:** its texts, its checks and its choice would stay for everyone.

## Evidence
- `notion/brain-assistant.md`, `src/lib/pack.ts`, `src/mcp/`, `scripts/build-extension.mjs`, `src/lib/upgrade-*.ts`, at 0.25.0.
