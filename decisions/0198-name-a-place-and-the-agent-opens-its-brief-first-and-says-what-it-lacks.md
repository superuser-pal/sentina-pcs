# 0198 — Name a place and the agent opens its brief first, and says what it lacks

**Status:** Accepted (by the author on 2026-12-30: "Yes", to the place rule with the program's form and to the ten fixes)
**Date:** 2026-12-30
**Release:** 0.26.0
**Amends:** [0009](0009-memory-scope-levels.md) (naming a place in the brain's folder brings its lessons in reach); [0041](0041-review-makes-notes-reviewed.md) (the Brief still lists only what is reviewed, and now counts what it leaves out); [0080](0080-english-retrieval-quality-in-0-13-0.md) (a Domain can be named, through the new form only: search and its ranking don't change); [0086](0086-the-brain-works-on-main-and-early-access-requires-gh.md) (the brain takes newer saves from its backup when nothing has to be merged; it still never merges); [0089](0089-the-brains-structure-in-agents-md.md) §1 and §3 (the line that closes "Your structure"; tasks are read again in the same session too); [0112](0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md) §6 and [0189](0189-corrections-to-the-rules-block-join-0-25-0-and-the-smaller-block-waits-until-after-1-0-0.md) §4 (the line of a session's first reply is no longer offline: it asks the backup, never Notion); [0190](0190-work-in-notion-with-any-ai-in-0-26-0.md) §1 (this joins the release)
**Keeps:** [0105](0105-domains-on-projects-meetings-and-documents-and-domains-without-type.md) (a Domain holds Areas); [0089](0089-the-brains-structure-in-agents-md.md) §2 (a linked folder shows only its own place); trust rule 8 (a brief is navigation: an answer cites the notes); [0104](0104-product-design-principles.md); [0181](0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md)
**Amended by:** —

## Context
A brief holds what matters about a project or an area. In the brain's folder only a written instruction makes the agent open it, and that instruction is a search: for "Harbor booking platform" on the made-up reference brain, the project's own brief comes fourth. A Domain can't be found that way at all. The user isn't told which place the agent took.

An audit of 0.25.0 found ten more places where a session works with too little or old context and doesn't say so. The worst is a wrong "no": the agent says the brain has nothing, when Notion has it and nobody has caught up for nine days.

## Decision

### 1. Name a place, and its brief comes first
When the user names a Domain, an Area or a project to work on or ask about, the agent opens its brief before anything else and says so in one line:

> Working in Clients (Acme): 3 active projects. Notion last read on 28 December.

- **A Domain** has no brief of its own: the agent opens the briefs of its active Areas.
- **Two places match:** it asks. "Home, the area, or Home, the project?"
- **None matches:** it says so and goes on with an ordinary search. It never makes a place.
- **A finished or archived project** is taken only when no live place matches, and the line says it is finished.

**The date is when the brain last read Notion,** never the brief's own. A brief's date moves only when its content changes, so a quiet area would look old while being up to date. This date tells the user whether to catch up. The author approved the examples "brief from 28 December" and "Notion last read on 21 December"; this wording was chosen from them by the agent that wrote this record. When Notion was never read, the line has no date.

### 2. When
- When the user asks about the place or starts work on it. **Not** when a request only files something there: "add a task to call Sam for Acme" stays one line.
- Once per place. Again when the user switches place, after the conversation was compacted, or when the session goes on another day.
- With the user there. A scheduled run says no line.

### 3. The program finds the place, the agent speaks
One read-only form of a command that exists: `brain query --place "<the user's words>"`.
- **It matches** titles and aliases of Domains, Areas and projects, ignoring case and accents. An exact name wins over a part of one.
- **It returns** one `place`, with its state, its briefs and the finished `line` in the user's language; or `matches` to ask about; or neither.
- **The brief is worked out from the notes at that moment** and nothing is written. What the user excluded stays out, as in `--read`.
- With the Domains module off, Domains don't match.

A program counts, dates and tells two names apart the same way each time, in both agents.

### 4. Where the instruction lives
In the line that closes "Your structure", which `brain index` and the upgrade write, and in one step of brain-query. **The rules block gets no words from it:** it holds 2,849 of its 2,850. If the shorter block of [0196](0196-eleven-rules-a-guide-for-any-ai-and-a-shorter-block.md) isn't kept, this doesn't change.

**Linked folders and Factories** get no new text. When the user names a place there, brain-query opens it. The brief is never written in the folder.

### 5. The ten fixes

| What went wrong | What happens now |
|---|---|
| "The brain has nothing on that", when Notion has it | A "nothing" and a "latest" answer add "Notion last read on 21 December: catch up?". The program records each complete reading of Notion, also one that found nothing new |
| A brief shows 5 decisions of 14 and doesn't say so | Its section ends with the count: "9 more · 1 not reviewed yet" |
| A second computer works on an old copy | §6 |
| In a long or resumed session, an old task list passes as current | Tasks and statuses are read again each time one is stated, in this session too |
| In a subfolder, a linked folder loses its place | The program looks for `.brain` in the folders above, up to the repository's root |
| In the brain's folder, lessons kept for a project are invisible | Naming the place brings in the lessons kept for it, for that place only. In a linked folder the reach doesn't widen |
| Claude Code's own memory sits beside the brain, with its own version of a fact | §7 |
| Two projects with similar names: the first one's answer comes | The agent asks which |
| An answer hides a change that waits for a yes | A note that is read says how many changes wait on it, and the answer mentions them |
| A chat app reads Notion as if it were the whole brain | The guide for any AI says: not here isn't "not in the brain". Say when this was last published, and to ask in Claude Code or Codex |

### 6. A session starts from the latest copy, and nothing is ever merged
At the start of a session in the brain's folder, of an attended catch-up and of a scheduled run, the program asks the backup for newer saves, with a short time limit.
- **Nothing unsaved here, and the backup is only ahead:** it takes them.
- **Anything else:** it changes no file and says one line: "Your backup has newer changes from another computer. I haven't taken them."
- **No connection, or no backup:** it goes on in silence.

It is done by the command both agents already run before the first reply. A brain whose status line was turned off stays quiet there; its catch-up says the line. A session in a linked folder doesn't ask the backup.

### 7. Claude Code's own memory is off in the brain's folder
A new brain has `"autoMemoryEnabled": false` in its `.claude/settings.json`. An upgraded one is asked once, and a no is final. What Claude Code already noted is not deleted. Other folders keep their setting.

## Consequences
- The specs change first, each in its row's PR: CC-797 to CC-800, CC-777 and CC-787.
- The way back to 0.25.0 needs nothing but that version's `brain index`: no new setting in `brain.json` and no new field. The answer of §7 is kept where 0.25.0 still opens the brain.
- Most briefs change once, when they start to count. So that ships with the safer briefs of [0191](0191-your-edits-in-notion-count-with-an-undo.md) in place.
- The first reply can take a moment longer, up to the time limit of §6.

## Design principles (0104)
- **Simplest first:** no new command name, setting of ours, hook, database, or brief for Domains.
- **The user's effort:** they name the place, as they already do. One question, once, for an upgraded brain.
- **The whole life of each thing:** the place form only reads; exclusions hold; the memory setting deletes nothing.
- **macOS and Windows, Claude Code and Codex:** the same program. §7 is Claude Code's alone, since the setting is.

## Not taken
- **A hook that loads briefs at the start:** it can't know the place yet, and Codex would need another way.
- **A written brief for each Domain:** one more thing to publish and keep fresh.
- **Every brief in AGENTS.md:** read in every session, and over Codex's limit in a large brain.
- **Domains as subjects of search:** it changes the ranking and its measured gates, for the same result.

## Evidence
- The author's yes of 2026-12-30. They also saw, and didn't object to, §2's limit on a quick request and the lessons that come with a place.
- Read at 0.25.0: `src/lib/{structure,searchable,query,views,brain-marker}.ts`, `spec/cli/query.md`, `spec/schema.md` §16, `spec/memory.md` §2.1, `spec/connected-workflows.md` §15 and §16.
- Runs of the program on the made-up reference brain, 2026-12-30. No model was run: what an agent does with a gap is inferred.
- Claude Code's documentation, read 2026-12-30: its own memory is on by default, and a project's settings can turn it off.
