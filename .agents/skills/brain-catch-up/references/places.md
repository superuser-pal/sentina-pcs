# What has no place (decision 0193 §1)

Read this at step 6c of a catch-up, and when the user says "what has no place?" («¿qué no tiene lugar?») or "place them" («dales un lugar») in any session. A place is an Area. The contract is spec/capture-and-review.md §20 and the CLI's `sync places`, `sync places-fill`, `sync places-question` and `sync places-record` (cli.md §5.14.22).

**With no Notion token and none of your tools named `API-…`,** run none of the queries: use the empty folder of "Find them", place only notes, and say the review's one line of brain-sync references/no-token.md.

Four rules hold everywhere here. **Never write a guess:** a likeness is a suggestion in the question. **Never create an Area:** when the user names one the brain doesn't have, say so; a new Area is a request of its own. **A yes is for the thing it names,** and "go" to the batch is no answer to this question. **"Leave it" is an answer,** and only the user gives it.

## Find them

1. `brain sync places` gives one query for each database: run each one on its data source (`API-query-data-source`, the filter and `page_size` as given), follow `next_cursor` to the end, and save each reply as `places.<database>.<n>.json` (`n` from 1) in a new folder of the run's folder. A query that fails after one retry leaves no file: the question then says what couldn't be read. It also gives `pages`, the rows of notes with no Area: read each with `API-retrieve-a-page` and save it there as `places.page.<page id>.json`, or `{ "gone": true }` when it answers 404. With nothing to read, or no Notion, use the empty folder.
2. `brain sync places --input <that folder> --plan plan.json`, saved as `places-plan.json`. In a session with no pull, leave out `--plan`.
3. For each item of `ask` with `suggested` empty, look for the Area it most likely belongs in: its title, and `brain query --candidates '<its title>'`. Choose one of the plan's `areas`, or `null` when nothing points to one: an honest "none" is better than a weak one. Save `places-suggested.json`: `{ "suggestions": [ { "key", "area" } ] }`, one for each of them.
4. `brain sync places-question --plan places-plan.json --input places-suggested.json`. Its `text` is the question, `""` when there is nothing to ask. Keep the reply: `shown` says what each number and letter means.

## Ask

In a catch-up, the question goes in the batch of step 2, exactly as `text` gives it. Its default is that everything in it waits for the next catch-up. "More" runs `places-question` again with `--from 11` (then 21…).

Read each answer by `shown`, by number and letter. "Yes to all" is the `area` of option (a) of each one **shown** that has one, and of no other. A title or an Area you can't match to one thing: ask which. "Another area" with no name: ask which. An item with no answer, or "later", is left out of what you record: it is asked at the next catch-up.

A project or goal with no Area is asked here and not as a sync conflict: leave its `MISSING_REQUIRED` or `REQUIRED_EMPTY` out of the batch's conflicts when it is only the Area that is missing.

## Write (Run step 1f)

After the apply and its questions, before any input:

1. `brain sync places-fill --input <that folder>` places what is sure in the brain, and lists it. The sure tasks are step 4.1.2b's.
2. Read each answered task, project or goal in Notion again: one that is closed, in the trash or has another title isn't what they answered about, so leave its answer out, and say it. Then, when the user answered anything: `brain sync places-record --plan places-plan.json --input` with `{ "answers": [ { "key", "answer": "area", "area": "<area id>" }, { "key", "answer": "leave" } ] }`, only what they answered.
3. Its `proposals`, when there are any: `brain proposal new` with them, then one `brain apply` that approves each (`decided_by: chat`), as brain-apply step 3 says. Their `notion_writes` (tasks) are written and settled as its "Notion writes" says: the user's answer is the yes to that write, whatever `settings.publish` is. **Then, at once,** `brain sync places-record --plan places-plan.json --applied`: the publish may now replace what those captures' and Documents' rows had when you asked, and nothing set there since. Never skip it, and never run it before the apply.
4. Its `rows` (projects and goals): read the page's `property` again, and only while it is empty write `payload` to it, and nothing else. The next catch-up takes that project or goal into the brain, and its tasks get its Area then.
5. `placed_already` got a place meanwhile: say it, change nothing. `not_recorded`: name each with its `why`; the other answers are kept. An answered item with `on_row`: say what its row shows, by kind. **A meeting's row keeps** the Areas it had: say it, so the user can change them there. **A capture's or a Document's** shows the chosen Area once the publish wrote it; until then, what it had. One the publish kept (`CHANGED_IN_NOTION`, or an `expect` you found different) shows the Area set there since: name it.
6. Commit: `places: <n> placed, <n> left as they are`.

**After the inputs, before the publish:** `brain sync places --ids <the meetings, Documents and sources this run wrote>`. Fill its sure ones (`places-fill --ids`), and ask the others with the same question, in one message, before the publish. An ingest outside a catch-up does this before its publish too.

## Report

On its own line below the three: `Placed: "Kickoff call" in Clients, "Send the quote" in Clients.`, with the sure notes, the tasks of step 4.1.2b, and what the user placed. More than ten: the first ten and `and <n> more`. A failed write goes under Check, and the next catch-up asks again. Name what was left as it is only when the user asks.

## In a session: "what has no place?", "place them"

The same steps, from "Find them", without the pull, and with `--all` on `places-question`: its text also names what isn't asked (what is sure, what you were told to leave, what waits). Show it as it is. Then:

- Write only what the user answers, as steps 2 to 6 say. A sure thing is placed now only if the user says so: `places-fill` for the notes, and for a sure task its `payload`, written as step 4.1.2b says. Otherwise the next catch-up does it.
- Something left without a place can be placed by name: its key is in the plan's `left`.
- Publish the changed notes as `settings.publish` says (brain-sync "Push").

## Unattended

In the read-only pass: `brain sync places`, its `pages` read and saved as "Find them" says (never its queries), then `brain sync places --input <that folder> --plan plan.json`. An item in its `sure.notes` is waiting work, also when nothing else waits. After the apply: `brain sync places-fill --input <that folder>`; and step 4.1.2b's tasks. No suggestion, no question and no `places-record` (refused in a job).
