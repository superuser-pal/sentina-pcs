Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.55 The key layer, shown and checked (0.21.0, decision [0116](../../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §4; [0125](../../decisions/0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) §7)

```text
brain recall --key-layer
```

**Its name for a user is key context,** «lo esencial» in Spanish (decision [0188](../../decisions/0188-the-scope-review-of-0-25-0.md) §3, from 0.25.0). The option, the field `key_layer`, the files and the contracts keep key layer, and "show my key layer" is still understood.

The key layer is what matters day to day ([design principle 8](../../docs/design-principles.md#8-keep-the-key-context-lean)). This table says what marks an item in, from what the notes already hold; everything else is underneath, and out. Nothing is added to a note to mark it.

| Item | In | Out |
|---|---|---|
| Rule | each line of "My rules", by memory.md §3.4's reader | setup's `Drop folder:` line: a path of this computer |
| Memory | each memory `openingPack` gives the brain as caller, with no budget: approved, current, `general` (memory.md §2, §2.1) | a memory of one project, Area or stack; the work items of `openingPack` |
| Area | each live Area (§5.8.1) | an archived one |
| Project | each project §5.8.1 lists: live, and Active or with no status yet | Planned, On Hold, Done, Cancelled, archived |
| Person | each `reviewed` person in the `people` of a project that is in | the owner (`brain.json` `owner.person`); anyone in no such project |
| Decision, open question, risk | `reviewed`, as schema §16.1 items 4 and 5 choose them for a project that is in; for an Area that is in, by the same filters, order and limits, those whose `area` it is and whose `projects` is empty | a draft; one with a `stance` (below); one of a project that is out |

- **A new item rises by the user's agreement only** (0116 §4): a draft is never in, and a person comes in when an agreed change puts them on an active project.
- **What someone else's document says stays out** (0.20.0, CC-550, #649; [0112](../../decisions/0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md) §10, [capture-and-review.md](../capture-and-review.md) §15.3): a decision with a `stance` (`fact` or `conclusion`, schema §4) and a question with `stance` `recommendation` are out, as a draft is. The filters, order and limits apply to the rest: a decision left out frees its place for the next one.
- **An excluded note is out,** whatever the table says: eligibility.md §2, and §6 rule 3 for one excluded in part.
- **A note that stays on your computer is out** (`reach: local`, 0.21.0; eligibility.md §18), and isn't counted as left out.
- **Out by their kind:** sources, meetings, Documents, reports and every view, the area's read and a brief's user block included. The key layer is built from the notes a brief is built from.
- **Tasks are outside the key layer:** they live in Notion, which the CLI doesn't read. What is next is a project's end date, its key facts and its open questions.

#### 5.55.1 Where the user sees it

| Where | What |
|---|---|
| `brain status` | `key_layer` (below): counts, and the ids each check names |
| the session, on "show my key context" | `brain recall --key-layer`, shown whole: the rules, the memories, the Areas, the projects and the people, then what the checks found |
| the weekly review | one header line with the counts ([weekly-review.md](../weekly-review.md) §3.1) |

In 0.21.0 there was no Notion change: no card, property, view or database (0125 §7). **From 0.25.0** the same selection is also a page in Notion, "What your brain knows" (§5.55.3): one row in Documents, with no new database or property.

**`recall --key-layer`** reads only, with the brain itself as the caller; `--repo` and every other option are `USAGE` with it. `data` = `{ "rules", "memories", "areas", "projects", "people", "withheld", "checks" }`: the items as the table takes them in, in the order shown, each note with its `id`, `title` and `path`, with no size limit and nothing left out for size, and each check with its `check`, `id` and `text`, the sentence of §5.55.2. It is an answer surface ([eligibility.md](../eligibility.md) §1). The private-content scan doesn't run: the list stays on the computer.

**`status.key_layer`** = `{ "areas": 6, "projects": 11, "people": 9, "rules": 4, "memories": 18, "withheld": 1, "checks": [ { "check": "project-ended", "id": "prj-9x4t1b7e" } ] }`. Counts and ids, no title. It is `null` when the answer module refuses to read, which has its own warning. A check is no warning of `attention`: it waits for the week's review or for the user to ask.

#### 5.55.2 Maintain's checks

They keep the layer compact. Each is computed from the brain's files alone, on an item that is in the layer. `today` is the local date.

| `check` | Fires when | In the session it reads | What changes it, after a yes |
|---|---|---|---|
| `project-ended` | the project's end date (`notion_fields.dates.end`) is before today | `<title> ended on <D Mon> and is still active.` | its Status or its date, in Notion |
| `project-idle` | `project_stalled` fires on it, computed with no Notion read ([assistant.md](../assistant.md) §3.3: 21 days) and not `project-ended` | `Nothing done or mentioned in <title> for <n> days.` | its Status, in Notion |
| `brief-old` | an Area's or project's note was last changed (`updated`) 60 or more days before the newest reviewed decision or meeting that belongs to it, as the table says what belongs to an Area or a project | `<title> has newer decisions than its summary.` | the summary: a proposal, decided in the session |
| `person-quiet` | the newest meeting, decision or source that names them (`attendees`, `people` or `deciders`) is 60 or more days old; with none, their own note is (`created`) | `No meeting or note with <title> for <n> days.` | the people of the project: a proposal |
| `memory-old` | the memory's `updated` is 180 or more days ago | `You approved "<text>" on <D Mon YYYY>: still true?` | "still true" confirms it, so its `updated` is today's: [memory.md](../memory.md) §6.4; otherwise memory.md §6.2 |

- An item can have several. They are listed in the table's order, then by title, then id.
- **An excluded note counts for nothing:** the dates come from the notes the eligibility rule lets through, so a check never hints at one it keeps out. A finding the user dismissed in the assistant still shows here: this list is asked for, and says what is.
- **A check only says.** It writes no proposal, dismisses nothing and changes nothing. The weekly report doesn't list them one by one: its line counts them, and "show my key context" names them.
- **A rule nobody applies is not checked.** A session and a run read every rule of "My rules" whole and nothing records which one they applied, so the program can't tell. The rules are shown so the user can judge.

Errors: `USAGE`, and the answer module's (`RECOVERY_NEEDED`, the pin's errors, `SUPPRESSIONS_UNREADABLE`). macOS and Windows, Claude Code and Codex: no difference.

#### 5.55.3 "What your brain knows", the page (0.25.0, CC-609; decisions [0163](../../decisions/0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) §5, [0186](../../decisions/0186-the-program-writes-the-report-in-the-week-s-new-row.md) and [0188](../../decisions/0188-the-scope-review-of-0-25-0.md) §10 and §13)

One page that shows the user what their brain holds about them, where each thing came from, and which parts have only the map so far. It is a **view**: written by the program from the notes, never evidence, never a second copy to keep by hand.

**The file** is `reports/what-your-brain-knows.md`, `view_kind: key_context` ([schema.md](../schema.md) §16.5). `brain views` with no `--project` or `--area` writes it: made the first time the brain has an Area or a project the page may show, and rebuilt from then on. `brain source extract` and an exclusion, which rebuild every view, rebuild it when it is there. The whole body is generated: it has no user block.

**What is on it** is `selectKeyLayer`'s selection over the notes that may leave the computer: with no note that stays on the computer (`reach`, [eligibility.md](../eligibility.md) §18) and no note with anything restricted, each text without a path or a note id, as every text the key context gives. Nothing on the page says that something was left out. Memories aren't on it (they never reach Notion, 0008), nor decisions, questions, Status, Priority or dates, which are on the Area's or the project's own page.

| Part, in this order | What it lists | Filled when ([setup.md](../setup.md) §19.3) |
|---|---|---|
| **You** | the user's own person note (`owner.person`): name and role | `owner.person` names a note the page may show |
| **Your Areas** | each Area: name, summary | something besides the map belongs to it |
| **Your Projects** | each active project: name, its Area, summary. A last line counts the others | something besides the map belongs to it |
| **People** | the people of the selection with their role and projects, then the reviewed people who came with the map and are in no active project. A last line counts the others | at least one person besides the user |
| **Your rules** | "My rules", without setup's own two lines (`Drop folder:`, `Language:`) | there is one |
| **Where each thing came from** | one line per source, with everything on the page that rests on it | no state |

- **Filled and not started are words on each line,** never a warning. The page's first paragraph says that not started only means that nothing but the map is there yet. You, People and Your rules show the state only when they are not started, in one sentence that says what will fill them.
- **Where it came from:** an item is under the first of its `sources` that the page may show, named there by its id or by its source key ([schema](../schema.md) §1; of several versions of a source with one key, the newest): the setup's own source (what the user said, or the text they brought from another AI), a source or a meeting by title and date, a page the user made in Notion, or a session with an agent and its date. One with none to show is under "With no source written down". The lines are in the order of the first item each one has on the page.
- **Its language:** the text is in `settings.language`, as a brief's. The row's name is in the language of the space, because the Home of 0.25.0, which a space may keep, finds the row by it.

**In the space** it is a row in **Documents** with Origin = Report (the brain's own text), Name and Brain ID, and no Area, Project or Lifecycle. So it needs Documents and no other module, no new option or property (with Reports off no write names Refresh asked or What to fix, which Reports adds, unless the pull read one filled there), and it is never a row with no place, nor in an alert, which leave out Origin = Report ([the space design](../../docs/notion-space-design.md) §3.14). With the Reports module on, Knowledge shows it in its Documents tab, in Which reports do I have?, and Home's last line opens Knowledge (0193 §4). With Reports off a space may have neither that view nor that line: the page is still in the database Documents, and the session shows its text when asked; the Home of 0.25.0 has a linked view of Documents named after it. With Documents off it isn't published, and the session shows the file's text when asked.

**How it is published.** Its first page is made by the program with the token, as a new report's is ([sync-publish.md](sync-publish.md), "A new page with its text"). Every later text is written by the agent, in a session: `brain sync publish` leaves it `waiting`, and a scheduled run that finds it out of date leaves it to the next session. `brain sync render --changed` renders it while its text differs from the text last sent. After the page's first paragraphs one line says when what it holds last changed, from the file's `generated_at`, so a page that nothing changed is never written again only for its date.
- **Its links wait for their pages.** When the same render creates a page for a note it names, the page is `skipped` with reason `LINKS_WAITING`, and `sync render --pending <that render>`, run once those pages are recorded, gives it whole, a `create` included ([sync-render.md](sync-render.md)). So the first map is published once, with its links.

**How it is corrected.** The page says it: the user tells their agent, in Claude Code or Codex ("that's wrong: …"), the agent corrects the notes behind it by the usual rules, and the page follows. Nothing typed on the page is ever taken as the user's answer or changes a note by itself.
- **An edit made on the page is never lost in silence.** The page is a candidate of `sync wording` (`kind: "page"`), its text is compared with the text last read back, and one that differs is `wording_held` with reason `EDITED_IN_NOTION` ([sync-accepted-wording.md](sync-accepted-wording.md), "The page of the key context"). While it is held no publication writes the page's text, in a session or a run.
- **In the session** the agent shows what was added, changed or taken out, and asks what to do with it: correct the brain, or let it go. It makes the corrections agreed, then renders the page anew with `sync render --ids <its id> --plan <plan> --rewrite`. **Just before it writes, it reads the page once more:** a page that isn't as the user was shown it is left alone, shown again and asked about again. The program can't hold that edit, since a render never reads Notion. A text in What to fix is taken the same way; a tick on Refresh asked with neither is a rebuild and the same `--rewrite`.

**For a skill that needs it** (setup's step 3): `brain views --json` gives `page` ([views.md](views.md)), its `id` for `sync render --first --ids …` and its `url` once it is published.
