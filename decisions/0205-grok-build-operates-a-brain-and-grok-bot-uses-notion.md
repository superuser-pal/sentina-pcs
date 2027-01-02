# 0205 — Grok Build operates a brain, and Grok Bot uses Notion

**Status:** Proposed
**Date:** 2027-01-02
**Release:** 0.27.0
**Amends:** [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §3 and §9 (Grok Build is a supported operator; a Grok bot is no longer left out as a class); [0145](0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) §7 (building for and supporting Grok Build and Grok Bot is in 0.27.0); [0104](0104-product-design-principles.md) principle 6 (the development agents are Claude Code, Codex and Grok Build)
**Keeps:** Markdown and Git canonical; Notion as the human interface; [0014](0014-product-repo-vs-brain-repo.md); [0015](0015-notion-access-via-mcp.md); [0077](0077-trust-repair-in-0-13-0.md); [0096](0096-one-place-to-decide.md); [0196](0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md) (the guide any AI can read); [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §3's rule that an app that reads or proposes is not an operator; Hermes and OpenClaw still out until the 2027-05-27 review

## Context

The author asked on 2027-01-02 to make a brain compatible with Grok and Grok Bot, and to add that to the scope of the work after 0.26.0.

A brain already has `AGENTS.md`, `CLAUDE.md` and `.agents/skills/`. Grok Build reads those files in a trusted folder, so an attended session in the brain folder can already follow the rules and the skills. The product does not set Grok up, schedule it, or promise it. Setup, the schedule, the guides and the Notion texts name Claude Code and Codex.

Grok Bot is a different product: a teammate with a persistent computer in the cloud, its own memory, Notion and other connectors, and routines. The brain lives on the user's computer as a local Git folder. Bot's computer is in the cloud. Files that exist only on the user's Mac or Windows machine are not on Bot's computer. 0.26.0 already has a guide any AI can read in Notion, and a text to paste in Claude or ChatGPT.

## Decision

1. **Grok Build is a third local operator of a user's brain**, beside Claude Code and Codex, on macOS and Windows. Setup, the schedule, the skills, the guides and the Notion texts that name the operator name Grok as well. A user still chooses one agent for a brain's schedule.
2. **An attended Grok session** in the brain folder reads `AGENTS.md` and `.agents/skills/` once the folder is trusted. Setup trusts the brain folder, or tells the user how. The skills stay one copy: Grok reads `.agents/skills/` and `.claude/skills/`; the product does not add a third skill tree.
3. **The schedule** gains `settings.schedule.agent` value `grok`. A scheduled run is `grok -p` in the brain folder, with the folder trusted, a signed-in Grok, and a permission mode that does not wait for a person. Grok's command line, as installed on 2027-01-02, documents no `--max-budget-usd`. A Grok schedule uses the same warning Codex already has: there is no spend ceiling on the run; the weekly review stops at its own time and judgment budget. The spec task rechecks the installed CLI before the code is written.
4. **Sign-in** is `grok login`, device auth, or an API key. Credentials stay in Grok's own files, never in the brain. A scheduled run that finds no sign-in fails in the same way a Claude Code or Codex run does, with a sentence that names Grok.
5. **Grok Bot is a Notion app**, like the Claude and ChatGPT apps. It reads Guide for any AI, answers from what is in Notion, and writes only in Notion. What it adds lands in the Inbox and waits for a catch-up. It is not an operator: it does not run `brain`, does not hold the canonical Markdown, and is not offered as the agent of a schedule.
6. **Grok Bot gets the same guide text** a user gives Claude or ChatGPT, in the place Grok Bot's docs name for lasting instructions or rules. CC-830 records those steps from the docs, with the date read. If the docs name no such place, CC-830 records the steps they do name, and the text still points at Guide for any AI. Spanish follows the English in the same PR.
7. **0.26.0 is unchanged.** This support ships in 0.27.0, after the author accepts this decision.

## Consequences

- Design principle 6 prefers Claude Code, Codex or Grok Build. Gemini and other providers stay future work.
- `brain lint` warns of a competing copy in `~/.grok/skills`, as it already does for `~/.claude/skills`, `~/.agents/skills` and `~/.codex/skills`.
- Status line, sub-agents and MCP setup gain Grok's own places: `[ui.status_line]`, `.grok/agents/`, and `grok mcp add`.
- Live proof that a person can set up, schedule and catch up in Grok is 0.27.0's, run by the other agents.

## Evidence

- The author's answers of 2027-01-02: make a brain compatible with Grok and Grok Bot; add that to the scope and start what can proceed while 0.26.0 is in progress.
- Grok Build user guide, read on 2027-01-02: project rules, skills, headless mode, authentication, MCP servers, permissions and safety. Folder trust is required before project rules and skills load. Headless runs use `grok -p`. Credentials stay in Grok's own files.
- Installed CLI on 2027-01-02: `grok 2.0.31`. `grok --help` lists `-p`, `--always-approve`, `--permission-mode` (`dontAsk` among the modes), `--sandbox`, `--model` and `login`. It lists no `--max-budget-usd`. `grok --trust --version` succeeds. `grok login --help` lists `--device-auth`. `grok mcp add --help` lists `--transport http`.
- `src/lib/schedule.ts`: `AGENTS = ["claude", "codex"]`. `spec/cli/schedule.md` §5.21: Codex has no spend ceiling.
- Grok Bot docs, read on 2027-01-02: Bot works on a cloud computer; files that exist only on the user's Mac or Windows machine are not covered; Notion is a connected app.
