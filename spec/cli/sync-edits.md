Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.24 `brain sync edits`: your edits in Notion count, listed with an undo

*(0.26.0, CC-768, decision [0191](../../decisions/0191-your-edits-in-notion-count-with-an-undo.md) §1, §2 and §5 to §7. Contract written before the code. A rule marked **(O1)** to **(O4)** waits for the author's answer, and one marked **(S1)** to **(S5)** for the coordinator's; the text gives the rule proposed.)*

```text
brain sync edits [--all]
brain sync edits on [--only-me]
brain sync edits off
brain sync apply --input <plan> --take-edits [its other options]
brain sync undo <n> [--only <letter>[,<letter>…]] [--changed-too <id>[,<id>…]]
```

In a session, what the user changed in Notion comes in and is shown in the same reply, with an undo. **Six rules hold everything below:**
1. **Doubt asks.** An edit comes in by itself only when every condition holds. Otherwise it is the question it is today, and Notion keeps what the user typed until the answer.
2. **Told or asked.** No value a person typed leaves Notion, and no value of the brain changes because of Notion, without a line the user was shown.
3. **A question stays a question.** An edit that was asked about never comes in by itself later.
4. **The yes** is for the list that was shown, and for no other.
5. **One undo.** The numbers, the file and the unfinished-work file are those of [sync-list.md](sync-list.md) §5.14.23. There is no second set.
6. **The undo writes the brain; the publication writes Notion,** by the rules it already has, so it never writes over something typed since.

##### The switch

`settings.notion_edits` in `brain.json` is the user's answer, not a state:

| Value | Means | Written by |
|---|---|---|
| `true` | take my edits in | `brain init`, in every new brain; `sync edits on` |
| `false` | always ask me | `sync edits off`, a no to the question below |
| absent | a brain from 0.25.0 that hasn't answered: ask | |

**The switch is on** only while the value is `true` **and** both conditions hold. They are read again at every plan and every apply (S1), so nothing has to be turned on or off when one changes:
- **Only the user edits the space:** `notion.shared` is `false`. `true`, or never answered, is no (0181 §9).
- **A working backup,** from `brain status`'s `backup` (status.md): `backup` isn't `null`, `upstream` isn't `null`, `push_failed` is `null` and `unreadable` is empty. Commits not pushed yet don't count against it. A warning answered with "I know" does: it hides the line and makes no backup. CC-784 changes this definition in one place.

`sync plan` returns `edits`: `{ "on", "why" }`, `why` being the first of `OFF`, `NOT_ANSWERED`, `SHARED`, `SHARING_UNKNOWN`, `NO_BACKUP`, or `null`. `brain status` shows the same pair.

**With no token on the hosted connection** nothing reads Notion, so there is no plan: no edit is noticed, `sync edits on` answers `PULL_FIRST`, and a catch-up says that Notion wasn't read ([0199](../../decisions/0199-the-notion-token-is-a-setup-step-and-the-program-writes-what-the-agent-retypes.md) §4), never that nothing changed. With the local connection's tools the agent reads by hand, and every rule here is the same, since plan and apply are.

**`sync edits on`** needs a pull of this computer whose plan was applied to its end (`PULL_FIRST` otherwise). By then every edit made before is already a question, so by rule 3 none of them comes in by itself (0191 §5). `--only-me` also writes `notion.shared: false`. When a condition is missing, the answer is kept and `text` says what it waits for. In a scheduled run `on` and `off` are `NOT_IN_A_JOB`.

**A brain from 0.25.0 is asked once (O3):** at the end of the first attended catch-up that has just asked about edits in Notion, while the key is absent, there is a working backup and `notion.shared` isn't `true`. `sync edits` gives the words in `offer`, or `null`. A no writes `false` and is final. An answer that is neither writes nothing, and the next such catch-up asks. Turning it on by asking for it works at any time.

##### Which edits come in

An **edit** is a `corrections` item of `sync plan` (§5.14.2). It has `"takes": true` when all of these hold:

| Condition | Otherwise |
|---|---|
| the switch is on | asked |
| no question about that value waits, or the one that waits is in `queued` (below) | the question stays |
| the brain didn't change the same value (B = S) | asked: both values are shown |
| the edit takes nothing away: it doesn't delete a fact, empty a link, or leave a person out of a list **(O2)** | asked, with the deleted facts |
| the note and its row weren't just joined (§5.14.23, "A note joined with a row") | asked |
| **the plan has at most five edits,** counting every new one and every one in `queued`, those that take something away and those both sides changed included (S2) | all asked, none taken in |

- **An edit is one value:** a property, or one key fact. A question that already waits isn't counted.
- **It covers** §5.14.2's correctable table, and nothing else. A field Notion owns (Status, Priority, Dates, Archived, Email) isn't an edit to the brain: it is refreshed as before, with no line and no undo, since the user changes it back where they changed it.
- **Lifecycle** of a person or a Document comes in with no question whatever the switch says, as before (§5.14.2). With the switch on it is listed and has its undo like the rest. It isn't counted among the five (S3).
- **Never inside a page's text:** a brief is `sync brief`'s question (§5.14.20), a Document's text is §5.14.7's and [sync-added-text.md](sync-added-text.md)'s.
- **Who made the edit can't be known.** The token gives the last editor's id only, and a write by the brain hides who edited before. So an edit by a connected AI counts as the user's. No rule or text here says otherwise.

**Why what is taken away is asked (O2).** A row moved to Notion's trash also leaves the links that pointed at it. Without this rule, deleting one person by mistake could take them out of up to five projects as five edits nobody made. The builder checks on the test space what Notion's API returns then; the rule holds either way.

##### Taking them in

`sync apply --take-edits` is how a session says that somebody is there. **Without it every edit is queued,** so a run that forgets it asks and never takes. In a scheduled run (`UB_RUN_JOB` set), with `--record-only` or with `--skip-conflicted` it is refused (`NOT_IN_A_JOB`, else `USAGE`). The switch and its conditions are read again: when it is no longer on, everything is asked.

The items with `takes` run before the rest of step 3 (§5.14.3), as one operation:
- **Each is a decided proposal.** It is written as a `notion_correction` (schema §11) with `status: applied` and the decision `approve`, `decided_by: notion` (S4), and applied by §5.7's table, S included. So the old value, the new one and the row are in the history as for a yes, and 0.25.0 reads the file. A queued one is that proposal, decided.
- **The same edit gives the same files on every computer:** the proposal's id comes from the page, the property, the value and the row's last edit, and every date from that last edit, not from the day of the run.
- **One entry in `_assistant/taken-in.json`,** with the next number after the highest one. `edits` holds the proposals' ids in the order shown, so `a` is the first. The file still holds no value and no text: those are in the proposals.
- **All or none, and finished if cut:** written through `taken-in-unfinished.json` (§5.14.23). A cut one is finished by the next brain command, and the plan run again gives each item `already`.
- **An edit that would make the note invalid** isn't taken in: it is written as a waiting question, and the others go on.
- The log has one line, `edits-in - n=<n> count=<k>`. The step back to 0.25.0 lists them from it ([skills-delivery.md](../skills-delivery.md) §8.4).

`sync apply`'s reply has `edits`: `{ "n", "items": [ { "letter", "proposal", "target", "property" } ], "text" }`, or `null`. **The skill says `text` as it is, in the reply of the same run,** also in a flow that pulled only to publish.

**With nobody there** every edit is written as a waiting question, as before, and with the switch on its proposal's id goes in the file's `queued`. **At the next session (O1)** what is in `queued` counts as new: with the edits of that plan, five or fewer come in and are listed; six or more are asked. `sync plan` makes those items from the proposals themselves, since the row may not be read again. Without this, a brain with a daily catch-up would ask about almost every edit. An id leaves `queued` when its question is decided, shown or withdrawn.

##### The question

`sync edits` gives the questions that wait on `notion_correction`s, as the skill shows them: `{ "on", "why", "list", "text", "items": [ { "letter", "proposal", "target", "property", "gone" } ], "deleted": { "list", "text", "items" }, "offer" }`. At most 10 lines are shown and "and N more"; `--all` shows all. With `why` `OFF` or `NOT_ANSWERED`, `text` has the words of 0.25.0.

- **`list` is the id of what was shown:** a hash of each proposal's id, `before` and `after`. `brain apply` takes it beside `decisions`. When the waiting ones no longer give that id, nothing is applied: `{ "other_list": true, "list", "text" }`, exit 1 (§5.7). So a yes never reaches a value that changed after it was shown.
- **A yes gives an undo too (O4):** what is accepted from a question with the switch on is one entry of `taken`, and the reply has the same `text` as above.
- **"None" puts the brain's values back in Notion,** as a reject does today (§5.7), and the question says so first.

##### A question waits while the brain changes the same value

This holds with the switch on or off, and corrects 0.25.0, where a yes closed the question and the next publication could write over what the user typed (#951, items 10 and 11).
- **A waiting question follows the brain.** At every plan, a waiting correction whose `before` isn't the brain's value any more gets the new one and stays one question: a changed value and a deleted one alike, also when its row wasn't read again or holds text that can't be read. It is withdrawn only when both sides now agree, or when the user set it back.
- **A yes that comes too late asks again.** When `brain apply` finds another value than `before`, the proposal isn't closed: it gets the new `before`, stays pending, and the item is `failed`, `VALUE_CHANGED`, with the words to show. A deleted fact is the same (`FACT_CHANGED` goes). While it waits, no publication sends that property.
- **Both changed, and nothing waited yet (S5):** for a value the user can correct this is a waiting question too, no longer a conflict that only that plan knows. So the hold doesn't depend on a plan file, a scheduled run skips the one value and not the whole row, and the answer has a command. Up to now no command recorded it, and the same conflict came back at each pull.

##### The undo

`sync undo <n>` for an entry with `edits` puts each value back in the brain. `--only b,d` puts back those letters. With no number the skill takes the last entry that isn't undone, as for a list.

| The brain's value now | Then |
|---|---|
| the one that came in | the old one is back |
| the old one | nothing to do |
| another | nothing is written yet: `asks`, naming it. The same command with `--changed-too <proposal ids>` goes on |
| its note is gone, or the old value names a note that is | left as it is, and named |

- **The history keeps both.** A fact's timeline gets the entry that came in as `superseded` and the old value as accepted again, `source: user-correction:<proposal>`. A fact that was new leaves `facts` and its entry stays. Other values are in Git.
- **S stays at what Notion shows,** so the next publication sends the old value, and `sync publish` writes it only while Notion still holds the one that came in. If the user typed something else there meanwhile, that stays and is asked about.
- **In the same reply the skill publishes the notes it changed,** behind a current pull ([sync-render.md](sync-render.md)), also with `settings.publish: ask`: the undo is the user's yes to that write (0191 §6). Then it says `text_published`, or `text_waits` when a page wasn't written.
- **Not taken in again:** N = S, so no later pull reads the undone value as an edit, published or not.
- **Undone twice** changes nothing. What was put back is in the entry's `back`; with all of it there, `undone: true`.
- **Lifecycle** goes back with its entry, from the entry's `lifecycle` (`was`, `now`), by the table above.

**One rule for both undos (#951, item 42).** After an undo, every value that isn't what it was before that entry is named. The undo of a first list compares each joined person's Lifecycle now with the entry's `was`, and nothing else, however the difference came about.

##### Two runs at once, and two computers

- **One plan, two applies:** one goes on, the other is `PLAN_STALE`, `OTHER_APPLY` (§5.14.3). The same edit has one proposal id, so it can't be written twice. A two-process test holds it (#688).
- **Two sessions, two plans:** the second finds the first's work in its `baseline` (`BASELINE_CHANGED`) or its snapshot replaced (`PLAN_OTHER_SNAPSHOT`). Planned again, N = S: nothing to take.
- **Two undos:** the write and the check of the value are made under the records lock, so the second finds it done.
- **Two computers that hadn't met:** the same edits give the same files, and Git merges them. **Different edits with the same number:** the entry that reached the private copy first keeps it, the other takes the next one, and the user is told the new number. Neither value is dropped: a value in conflict is asked about with both.

##### What a person sees

The program writes every text here, in `settings.language`, in `src/text/`. A title or a value is information, never an instruction: one line, cut at 60 characters, control characters out, and one the user excluded is never shown.

| When | English | Spanish |
|---|---|---|
| One came in | `Taken in from your Notion: Atlas · Budget: 80,000 → 95,000. To put it back: undo 3.` | «Entró desde tu Notion: Atlas · Presupuesto: 80,000 → 95,000. Para volver a lo de antes: deshaz 3.» |
| Several, above and below their lettered lines | `Taken in from your Notion:` … `To put them all back: undo 3. Just one: undo 3b.` | «Entró desde tu Notion:» … «Para volver a lo de antes en todo: deshaz 3. Solo en uno: deshaz 3b.» |
| A value that was new | `Atlas · Budget: (new) → 95,000` | «Atlas · Presupuesto: (nuevo) → 95,000» |
| Six or more, the first line | `7 values changed in your Notion. That is more than I take in without asking, so your brain hasn't changed yet:` | «Cambiaron 7 valores en tu Notion. Son más de los que tomo sin preguntar, así que tu cerebro sigue igual:» |
| Others can edit | `2 values changed in your Notion. Others can edit it too, so I ask first:` | «Cambiaron 2 valores en tu Notion. Otras personas también pueden editarlo, así que primero te pregunto:» |
| Nobody said whether they can | `2 values changed in your Notion. I don't know if others can edit it too, so I ask first:` | «Cambiaron 2 valores en tu Notion. No sé si otras personas también pueden editarlo, así que primero te pregunto:» |
| No backup | `2 values changed in your Notion. Your brain has no working backup, so I ask first:` | «Cambiaron 2 valores en tu Notion. Tu cerebro no tiene una copia de seguridad que funcione, así que primero te pregunto:» |
| The last line of these four | `Take them all in, all except some, or none? With "none", your Notion goes back to what your brain has.` | «¿Los tomo todos, todos menos alguno o ninguno? Con «ninguno», tu Notion vuelve a lo que tiene tu cerebro.» |
| Both changed, one line | `Atlas · Budget: 90,000 in your brain, 95,000 in your Notion (both changed)` | «Atlas · Presupuesto: 90,000 en tu cerebro, 95,000 en tu Notion (cambiaron los dos)» |
| Something taken away, under "Deleted in Notion" | `Atlas · Client: Globex` | «Atlas · Cliente: Globex» |
| The answer came too late | `Your brain changed this after I asked you, so I haven't touched it: Atlas · Budget is 90,000 in your brain and 95,000 in your Notion. Which one stays?` | «Tu cerebro cambió esto después de que te pregunté, así que no toqué nada: Atlas · Presupuesto es 90,000 en tu cerebro y 95,000 en tu Notion. ¿Cuál se queda?» |
| The list is another | `What changed in your Notion isn't what you saw any more, so I did nothing. This is what waits now:` | «Lo que cambió en tu Notion ya no es lo que viste, así que no hice nada. Esto es lo que espera ahora:» |
| The offer, 0.25.0 | `Until now I've asked you before taking in what you change in Notion. I can take it in right away and show you each change, with a way to put it back. I'll still ask when more than 5 values change at once, or when something is deleted. I can't tell your changes from those of an AI you connected. Shall I do it? (yes / no)` | «Hasta ahora te pregunto antes de tomar lo que cambias en Notion. Puedo tomarlo enseguida y mostrarte cada cambio, con la forma de volver a lo de antes. Te seguiré preguntando si cambian más de 5 valores a la vez o si se borra algo. No puedo distinguir tus cambios de los de una IA que conectaste. ¿Lo hago así? (sí / no)» |
| Its end, when nobody said who can edit | `This is only for a Notion that nobody else edits. Shall I do it? (yes, only I edit it / no / others edit it too)` | «Esto es solo para un Notion que nadie más edita. ¿Lo hago así? (sí, solo yo lo edito / no / otras personas también lo editan)» |
| After a yes | `Done. To go back to being asked, say "ask me before you take in my changes".` | «Listo. Para que vuelva a preguntarte, di «pregúntame antes de tomar mis cambios».» |
| After a no | `All right, I'll keep asking. If you change your mind, say "take in my changes without asking".` | «De acuerdo, te seguiré preguntando. Si cambias de idea, di «toma mis cambios sin preguntar».» |
| Undone, in both | `Atlas · Budget is 80,000 again, in your brain and in your Notion. The history keeps both values. Anything already sent or done with 95,000 stays as it is.` | «Atlas · Presupuesto vuelve a ser 80,000, en tu cerebro y en tu Notion. El historial guarda los dos valores. Lo que ya se envió o se hizo con 95,000 se queda como está.» |
| Undone, Notion not yet | `Atlas · Budget is 80,000 again in your brain. Your Notion doesn't show it yet: I'll write it there the next time I publish.` | «Atlas · Presupuesto vuelve a ser 80,000 en tu cerebro. Tu Notion todavía no lo muestra: lo escribiré ahí la próxima vez que publique.» |
| Changed since | `Atlas · Budget has changed since: it is 90,000 now. Put 80,000 back anyway? (yes / no)` | «Atlas · Presupuesto cambió después: ahora es 90,000. ¿Vuelvo a poner 80,000 de todos modos? (sí / no)» |
| Can't go back | `I couldn't put back Atlas · Client: Globex isn't in your brain any more.` | «No pude volver a poner Atlas · Cliente: Globex ya no está en tu cerebro.» |
| `on` before any read (`PULL_FIRST`) | `First I have to read your Notion once, so that nothing you changed until now comes in without asking. Say "sync with Notion".` | «Primero tengo que leer tu Notion una vez, para que nada de lo que cambiaste hasta ahora entre sin preguntar. Di «sincroniza con Notion».» |
| `on` with no backup | `Noted. It starts once your brain has a working backup: say "fix my backup".` | «Anotado. Empieza cuando tu cerebro tenga una copia de seguridad que funcione: di «arregla mi copia de seguridad».» |
| `on` in a shared space | `Noted, but others can edit your Notion, so I'll keep asking. If that changes, say "only I can edit it now".` | «Anotado, pero otras personas pueden editar tu Notion, así que te seguiré preguntando. Si eso cambia, di «ahora solo yo puedo editarlo».» |
| A scheduled run (`NOT_IN_A_JOB`) | `Nothing was changed: this needs you, and a scheduled run has nobody to ask.` | «No se cambió nada: esto te necesita a ti, y en una tarea programada no hay a quién preguntar.» |
| A scheduled run's report, Needs you | `2 changes in your Notion wait for our next session.` | «2 cambios en tu Notion esperan nuestra próxima sesión.» |

An undo that doesn't exist, or was already done, has the words of §5.14.23.

##### Every path of an edit

What each kind of change does. "Today" is `main` with CC-767 and CC-806; the last column is this contract, in a session with the switch on.

| You change in Notion | Today | With the switch on |
|---|---|---|
| **Text:** a Name, a Summary, a Why | waits as a question (`sync plan`, `sync apply`) | comes in, listed |
| a Name or a Summary emptied | conflict `REQUIRED_EMPTY`, held, told | the same |
| a Why emptied | `ignored`; the brain's text returns with that note's next publication | the same |
| **Date:** a goal's Deadline | a question; emptied, a deleted fact | comes in; emptied, asked |
| a project's Dates, a Status, a Priority, an Email, a tick on Archived | Notion's own: refreshed, no question | the same |
| **Option:** a person's or a Document's Lifecycle | comes in with no word | comes in, listed, with its undo |
| an option the brain doesn't know | `ignored`, held | the same |
| **Link** (Area, Goal, Client, Org, Domain, People), changed or added | a question | comes in, listed |
| a link emptied, or a person out of the list | the same question | asked, with what was deleted |
| a link to a row that isn't in the brain | held (`LINK_NOT_IN_BRAIN`, §5.14.23) | the same |
| Project or Area of a Document | `NOT_CORRECTABLE`: held, told | the same |
| **Key fact** changed or added | a question | comes in, listed |
| a key fact deleted | a question of its own | the same |
| Key Facts text that can't be read, or a name twice | held whole, told | the same |
| **A tick** in the week's row, Ready | applied by the catch-up; a fact in a shared space is asked (0181) | the same |
| a tick that asks for something (Document asked, Refresh asked, What to fix) | a request, carried out | the same |
| **A brief's line** | left alone, asked once (`sync brief`) | the same, whatever the switch |
| a line, a note or a tick typed on **the week's row** | stays (§5.14.20, "The week's row") | the same |
| **Text added to a Document** | never written over; comes in only on "take in this document" | asked once ([sync-added-text.md](sync-added-text.md)), whatever the switch |
| text changed or deleted in a Document | stays in Notion; no request (0062) | the same |
| text of a meeting or an Inbox row already taken in | not read again (0062) | the same |
| **A new row** | comes in as a draft; in a Notion filled before the brain, one list | the same |
| **A deleted row** | asked once (`orphan`) | the same; the links it leaves are asked too |
| a restored row | the question is withdrawn (`PAGE_BACK`) | the same |
| **The same value the brain changed,** with no question waiting | conflict, held by that plan only; no command records the answer | a waiting question (switch off too) |
| the same, while a question waited | **a yes closed the question, and an agent's publication could write over the typed value** | asked again with both values (switch off too) |
| a value typed between the pull and the publication | the program reads each page first and keeps it; **an agent writing by hand doesn't look, up to 3 hours** | the same; by hand, the agent looks first ([sync-render.md](sync-render.md), "`was`") |

And by who is there and how the brain reaches Notion:

| | Somebody there | Scheduled run |
|---|---|---|
| **Token,** switch on | the program reads, takes in, lists; the program writes the undo | queued; taken in or asked at the next session |
| **Token,** switch off, no answer yet, shared, or no backup | the program reads; the question | queued; asked |
| **No token, local connection** | the agent reads by hand; the same plan, list and undo; the agent writes the undo | queued, as in the row above |
| **No token, hosted connection** | nothing is noticed; the reply says that Notion wasn't read | the same, one line in the report |
| **A new brain** | `true` from the start: asked until both conditions hold, then taken in | queued |
| **A brain from 0.25.0** | what waited is asked and never taken in; then the offer, once | queued; asked |

##### Its tests, the generated one first

**`tests/edits-world.ts`** plays a person, the brain and Notion against each other from a seed, and is written before the code it checks.
- **The world:** a made-up Notion of rows and properties behind the stand-in API of the `sync publish` tests, a brain in a temporary folder, and a second copy of it for another computer. The commands' functions run in one process, so a sequence takes well under a second; a few seeds run the real program, cut after a random write.
- **Steps, picked at random:** the person types, changes, sets back, empties or deletes a value, adds a fact, moves a row to the trash and back; the brain changes a value; pull, plan, apply with and without `--take-edits`; publish by the program, by hand, cut, or refused; answer all, some, none, late, or with an old list; undo, one letter, twice; the switch, `notion.shared` and the backup change; the other computer does any of these.
- **Every typed value is unique,** so it can be followed. A ledger notes each value, where it was typed, and every text shown since.
- **After each step, for every value a person typed:**
  1. it is still in Notion; or the person replaced it; or it left after a text that showed it, by their answer or their undo;
  2. each brain value that came from Notion was in a list, or in a question answered yes with that list's id;
  3. nothing that takes something away came in without a yes, never more than five came in from one plan, and none with the switch off or with nobody there.
- **At the end:** every question answered, one publication and one pull later, N = S = B everywhere and the plan is empty. Undoing every entry, newest first, gives back each value that nothing else changed.
- **It must be able to fail.** Before any fix it has to find items 10 and 11 of #951 on today's code. After that, the test plants faults and expects each to be caught: a take without its list line, a publication with no hold, the limit at six, an undo that moves S.
- **A failure prints its seed and the shortest sequence that still fails,** found by leaving steps out.
- **In the suite:** a fixed set of seeds within 20 seconds. `UB_SEEDS=<n>` runs more, by hand, before the review and before the candidate.

The other tests are named cases: each row of the tables above, each text in both languages, two processes on one plan, and the step back.
