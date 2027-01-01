# A place the user names, and its tasks (decision 0198)

Read by brain-query when the user names a Domain, an Area or a project to ask about it or to work on it. **Not** when the request only files something there: "add a task to call Sam for Harbor" stays one line.

**When:** once per place. Again when they switch to another place, after the conversation was compacted, and when the session goes on another day.

## 1. Find it, before any other search

`brain query --place '<their words for the place>' --json` (add `--brain .` in the brain repo). It reads only, and finds a place by its name or an alias.

- **`place`:** that is the one. Go to 2.
- **`matches`:** ask which, in one question, with each one's kind and what it is in: "Home, the Area, or Home, the project?" When `more` isn't 0, say that there are others. Open none until they choose; then run `--place` with the `id` of their choice.
- **Neither:** say that no place has that name, and go on with the ordinary search (SKILL.md, step 1). Never make a place.

## 2. Read its briefs, and say the line

- **Say `place.line` as it comes,** at the start of your reply (after the status line, when the reply opens with one), once for that place. It says by itself when a project is finished, and when Notion was last read. In a scheduled run, say no line.
- **`briefs`** holds the place's own brief; for a Domain, the brief of each of its Areas. Read them all now. A brief lists its recent decisions, open questions, meetings and, with the Documents module on, its Documents, and an Area's also its Projects.
- **A brief is a map, never evidence.** Read the notes you cite with `brain query --read` (SKILL.md, step 2). With `user_text_withheld`, something the user wrote there is left out: don't guess it. A brief with no `title` is cited by its `cite` label.
- **Lessons kept for the place,** in the brain's own folder and for an Area or a project only: `brain recall --search '<words>' --place <id> --json`, and a memory's whole text with `brain query --read <id> --place <id> --json`. Use them for that place alone. In a linked folder leave `--place` out of both: its reach doesn't widen.

## 3. Its tasks live only in Notion (decision 0089)

In the brain repo, with the Tasks module on and Notion connected:

1. Query the mapped Tasks database (`brain config get notion.tasks --brain . --json`) through its data source, filtered on the mapped `project` (or `area`) relation containing the page's Notion id, every page (follow `next_cursor`).
2. Say that the statuses are as of now.
3. **Read them again each time you state a task or its status, in this session too.** Never answer from an earlier list, a file or a report.

In a linked repo, or when Notion doesn't answer, say that the tasks are in Notion and weren't read.
