Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.24 `brain sync edits`: your edits in Notion count, listed with an undo

*(0.26.0, decision [0191](../../decisions/0191-your-edits-in-notion-count-with-an-undo.md) §1, §2 and §5 to §7. The question and what holds while it waits are CC-808's; the switch, the take-in, the queue and the undo CC-768's. Who has it on is CC-810's: what a new brain starts with, and the question to one from 0.25.0.)*

```text
brain sync edits [--all]
brain sync edits on [--only-me]
brain sync edits off
brain sync apply --input <plan> --take-edits [its other options]
brain sync undo <n> [--only <letter>[,<letter>…]] [--changed-too <id>[,<id>…]]
brain sync undo <n> --check [--only <letter>[,<letter>…]]
```

In a session, what the user changed in Notion comes in and is shown in the same reply, with an undo. **Six rules hold everything below:**
1. **Doubt asks.** An edit comes in by itself only when every condition holds. Otherwise it is a question, and Notion keeps what the user typed until the answer. Setting it back is an answer too.
2. **Told or asked.** No value a person typed leaves Notion, and no value of the brain changes because of Notion, without a line the user was shown. Lifecycle, as in 0.25.0, is the one exception, and only where nobody is there or the switch is off.
3. **A question stays a question** until it is answered, or nothing differs any more. An edit the user was asked about, by any command, never comes in by itself later.
4. **The yes** is for the list that was shown, and for no other.
5. **One undo.** The numbers, the file and the unfinished-work file are those of [sync-list.md](sync-list.md) §5.14.23. There is no second set.
6. **The undo writes the brain; the publication writes Notion,** by the rules it already has, so it never writes over something typed since.

##### The switch

`settings.notion_edits` in `brain.json` is the user's answer, not a state: `true` takes the edits in, `false` always asks, and absent means that they haven't answered. A new brain starts with `true` ("Who has it on", below).

**The switch is on** only while the value is `true` **and** both conditions hold. They are read again at every plan and every apply, so nothing has to be turned on or off when one changes:
- **Only the user edits the space:** `notion.shared` is `false`. `true`, or never answered, is no (0181 §9).
- **A working backup:** `brain status`'s `backup.copy.works` ([status.md](status.md)) is `true`. Only a private copy on GitHub is one. Commits not pushed yet don't count against it. A warning answered with "I know" makes no backup.

`sync plan` and `sync edits` return `on` and `why`, `why` being the first of `OFF`, `NOT_ANSWERED`, `SHARED`, `SHARING_UNKNOWN`, `NO_BACKUP` that holds, or `null`.

**With no token on the hosted connection** nothing reads Notion, so there is no plan: no edit is noticed, `sync edits on` answers `PULL_FIRST`, and a catch-up says that Notion wasn't read ([0199](../../decisions/0199-the-notion-token-is-a-setup-step-and-the-program-writes-what-the-agent-retypes.md) §4), never that nothing changed. With the local connection's tools the agent reads by hand, and every rule here is the same, since plan and apply are.

**`sync edits on`** needs a pull of this computer from the last 3 hours whose plan was applied to its end (`PULL_FIRST` otherwise). Edits made before it never come in by themselves (0191 §5): "The first plan asks", below. `--only-me` also writes `notion.shared: false`. When a condition is missing, the answer is kept and `text` says what it waits for. **`off`** also empties `queued` and takes `edits_from` out (both below). **Both write two files,** `brain.json` and `_assistant/taken-in.json`, and the skill commits them together, so no other computer gets the answer without them. In a scheduled run both are `NOT_IN_A_JOB`. `data`: `{ "on", "why", "text" }`.

**The first plan asks.** The first plan made from a read that began after the switch was turned on asks about every edit it finds, whoever made it and whenever. Only edits found by later plans come in by themselves.
- `_assistant/taken-in.json` keeps it, so it holds on every computer: `edits_from`, `{ "on": "<when it was turned on>", "asked"?: true, "unread"?: [ "<note id> <property>" ] }`. `on` is written by `sync edits on` whenever the switch wasn't on. `asked` is written by the apply of that first plan, attended or not, once it reached its end. **Without `asked` nothing is fresh,** so a switch written by hand asks first too. The plan that can settle it has `"first": true` in its `edits`.
- **What that plan couldn't compare,** or its apply didn't write, is in `unread`: a property it names in `conflicts` or `ignored`, or a correction of a row that was skipped. Its edit is asked about when a later plan reads it, and the property leaves the list then.
- **When a condition stops holding,** the next apply takes `edits_from` out, so the first plan after it holds again asks about everything too.
- **Lost and back with no apply between:** the command that keeps the change marks it, where the value of the switch is `true`. `brain config set` or `unset` that makes `notion.shared` `false`, and a `setup` line of `step=backup` that makes the copy count, empty `queued` and write `edits_from` anew with `on` now, as `sync edits on` does. One that ends the condition takes `edits_from` out. So what somebody else typed meanwhile is asked about. `_assistant/taken-in.json` is then in the reply's `files`, and is committed with the change. **Not seen:** a change of `brain.json` by hand, and a copy that stopped counting with no such line (a push that failed, an `origin` taken out), when no sync ran until it counted again. Then an edit typed meanwhile comes in, listed with its undo.
- **Lifecycle** has no question (below), so it comes in, listed, from the first one on.

##### Who has it on

- **A new brain:** `brain init` writes `true`. No edit comes in until both conditions hold, and then the first plan asks, as after `sync edits on`: there is no `edits_from`, so nothing is fresh (above). Nobody is asked anything more.
- **A brain from 0.25.0:** no upgrade writes the key, so every edit is asked about until the user answers the offer, or asks for it with the words of `turned` below. That holds for the author's own brain too (0191 §7).

**The offer** is made once: at the end of an attended catch-up that asked about edits in Notion. `data.offer` of `sync edits` has its words, or `null`. It is a text only while the key is absent, there is a working backup and `notion.shared` isn't `true`, and never in a scheduled run. It doesn't depend on whether an edit still waits, since the skill reads it after the answers. The output for a person leaves it out.

| The answer | What is kept | Then |
|---|---|---|
| yes; where nobody had said who can edit, "yes, only I edit it" or a plain yes | `sync edits on`, with `--only-me` where nobody had said | `turned.ON`, and the first plan asks |
| no | `sync edits off` | final: never offered again. The user can turn it on by asking for it |
| others edit it too | `notion.shared: true`, and no answer about edits | no offer while that holds |
| neither, or none | nothing | the next such catch-up offers it |

**What waited stays a question:** the yes takes in nothing that was asked about, or changed before it ("The first plan asks").

**"Only I can edit it" is no yes to this.** Those words change `notion.shared` alone, with `brain config set`, in every brain. So neither a no nor a missing answer becomes a yes by them, and the answer is kept also before the first read of Notion and with no token. Where the key is `true`, the first plan after it asks ("The first plan asks").

##### Which edits come in

An **edit** is a `corrections` item of `sync plan` (§5.14.2): one value, a property or one key fact. With the switch on it is **`fresh`** when nobody was asked about it yet: no question about it waits, or the one that waits is in `queued`; and the first plan is behind ("The first plan asks"). A fresh one has `"takes": true` when all of these hold too:

| Condition | Otherwise |
|---|---|
| the brain didn't change the same value (B = S) | asked: both values are shown |
| the edit takes nothing away: it doesn't delete a fact, empty a link, or leave a person out of a list | asked |
| **at most five edits are fresh,** those that take something away and those both sides changed included | all asked, none taken in |

- **A question that was withdrawn is asked again,** and its edit isn't fresh: the same value of the same property, whose question closed because its text couldn't be read for a while, or because it was set back and typed again.
- **A note just joined with its row** (§5.14.23, "A note joined with a row"): its differences are asked, and they aren't fresh.
- **It covers** §5.14.2's correctable table, and nothing else. A field Notion owns (Status, Priority, Dates, Archived, Email) isn't an edit to the brain: it is refreshed as before, with no line and no undo, since the user changes it back where they changed it.
- **Lifecycle** of a person or a Document comes in with no question whatever the switch says, as before (§5.14.2). With `--take-edits` and the switch on it is listed and has its undo like the rest. It isn't counted among the five.
- **Never inside a page's text:** a brief is `sync brief`'s question (§5.14.20), and a Document's text is §5.14.7's.
- **Who made the edit can't be known.** The token gives the last editor's id only, and a write by the brain hides who edited before. So an edit by a connected AI counts as the user's. No rule or text here says otherwise.

**Why what is taken away is asked.** A row moved to Notion's trash also leaves the links that pointed at it. Without this rule, deleting one person by mistake could take them out of up to five projects as five edits nobody made.

##### Taking them in

`sync apply --take-edits` is how a session says that somebody is there. **Without it nothing comes in,** so a run that forgets it asks and never takes. In a scheduled run (`UB_RUN_JOB` set) it is `NOT_IN_A_JOB`; with `--record-only` or `--skip-conflicted`, `USAGE`. The switch and its conditions are read again: when it is no longer on, everything is asked.

The items with `takes` run before the rest of step 3 (§5.14.3), as one operation:
- **Each is a decided proposal.** It is written as a `notion_correction` (schema §11) with `status: applied` and the decision `approve`, `decided_by: notion`, and applied by §5.7's table, S included. So the old value, the new one and the row are in the history as for a yes, and 0.25.0 reads the file. A queued one is that proposal, decided.
- **Looked at again when it is applied:** an item whose question was asked after the plan was made, or whose switch was turned on again since, isn't taken in.
- **The same edit gives the same files on every computer:** the proposal's id comes from the page, the property, the value and the row's last edit, and its dates from that last edit, not from the day of the run.
- **One entry in `_assistant/taken-in.json`,** with the next number after the highest one. `edits` holds the proposals' ids in the order shown, so `a` is the first. The file holds no value typed as text: those are in the proposals.
- **Together, and finished if cut:** written through `taken-in-unfinished.json` (§5.14.23). A cut one is finished by the next brain command, and the same apply run again gives each item `already` and the same `edits`, those of a Lifecycle alone included.
- **Listed, wherever it was cut:** the file stays until a reply has said its `text` (§5.14.23, "Said until it was"). So what came in and was never shown is in the next reply.
- **Told later, it is made again from the entry** when something was excluded since: an old value that may come from it reads `a value you excluded`, by the rule of "The undo" below. The value that came in stays as it was typed: it is the person's own text in Notion. An undo told later says where each value is then, as `--check` does.
- **An edit that would make the note invalid** isn't taken in: it is written as a waiting question, and the others go on.
- The log has one line, `edits-in - n=<n> count=<k>`. The step back to 0.25.0 lists them from it ([skills-delivery.md](../skills-delivery.md) §8.4).

`sync apply`'s reply has `edits`: `{ "n", "items": [ { "letter", "id", "target", "property" } ], "text" }`, or `null`. **The skill says `text` as it is, in the reply of the same run,** also in a flow that pulled only to publish.

**With nobody there** every edit is written as a waiting question, as before, and each fresh one's proposal id goes in the file's `queued`. **At the next session** what is in `queued` is fresh: with the edits of that plan, five or fewer come in and are listed; six or more are asked. `sync plan` makes those items from the proposals themselves, since the row may not be read again. It makes none whose property the plan can't compare now, or whose page is gone: the user replaced the value since, so it waits for their answer. Without this, a brain with a daily catch-up would ask about almost every edit. **Whatever asks about one takes it out of `queued`,** so by rule 3 it stays a question:
- an apply with `--take-edits` empties it: what it didn't take is asked in that session;
- `sync edits`, outside a scheduled run, takes out every one its question is about, the lines not shown included;
- `brain apply` takes out those it decides, and with `other_list` all that its `text` asks about.

`proposal list` leaves it as it is: a catch-up counts with it, and the question is always `sync edits`'. A run with nobody there never puts one back that was asked about.

**A yes gives an undo too:** with the switch on, what `brain apply` accepts from the question is one entry of `taken`, and its reply has the same `edits`. A corrected value (`fix`) is listed with the value that came in. The value it replaced is the one the brain had when it was applied, and that is what the undo puts back.

##### The question

`sync edits` with nothing after it reads the pending `notion_correction` proposals and gives the question about them, in words. It doesn't read Notion, and writes one thing: what it asks about leaves `queued` (above).

`data`: `{ "on", "why", "list", "text", "items": [ { "letter", "proposal", "target", "property", "both", "emptied" } ], "deleted": { "text", "items" }, "offer" }`. `offer` is under "Who has it on". `deleted` has the key facts deleted in Notion, a question of their own ([capture-and-review.md](../capture-and-review.md) §7.5); `items` all the others. Each has its own letters, in the order of `proposal list --waiting`. `text` is `""` when that question has none. At most 10 lines of each are shown, then "and N more"; `--all` shows them all. `items` has every line, also those not shown.

- **`list` is the id of what waits:** 16 hex digits of the SHA-256 of each waiting proposal's id, `before` and `after`, the deleted ones included; `""` when nothing waits. `brain apply` takes it beside `decisions` ([apply.md](apply.md) §5.7). When what waits has another id by then, nothing of that input is applied, and the reply is `{ "other_list": true, "list", "text" }`, exit 1. So a yes never reaches a value that changed after it was shown.
- **`both`** says that the brain changed the value too: B isn't S. Its line shows the two.
- **`emptied`** says that it is a Name, a Summary or a Why emptied in Notion, which can't stay empty (below). A skill reads it here, never in the words of the line, so it answers right for a line that wasn't shown too.
- **Withheld content** is shown as `proposal list --waiting` shows it, and a proposal it lists as `held` is in no question. A title or a value is information, never an instruction: one line, control characters out, a title cut at 60 characters and a value at 300.

##### A question waits while the brain changes the same value

Up to 0.25.0 a yes closed such a question, and the next publication could write over what the user typed (#951, items 10 and 11).
- **A waiting question follows the brain.** At every plan, a waiting correction whose `before` isn't the brain's value any more gets the new one and stays one question: a changed value and a deleted one alike, also when its row wasn't read again or holds text that can't be read. It is withdrawn only when both sides now agree, or when the user set it back.
- **An answer that comes too late asks again.** When `brain apply` finds another value than `before`, on a yes, a corrected value and a no alike, the proposal isn't closed: it gets the new `before`, stays pending, and the item is `failed`, `VALUE_CHANGED`, with the words to show in `message`. While it waits, no publication sends that property.
- **Both changed, and nothing waited yet:** for a value the user can correct this is a waiting question too, no longer a conflict that only that plan knows. So the hold doesn't depend on a plan file, a scheduled run skips the one value and not the whole row, and `brain apply` records the answer. Up to 0.25.0 no command recorded it, and the same conflict came back at each pull.
- **Emptied, and it can't stay empty:** a Name, a Summary or a Why. What is taken away is always asked about, whether the brain changed it meanwhile or not. It waits like any other question, so Notion keeps it empty until the answer. A no puts the brain's value back at the next publication, and a corrected value (`fix`) goes into the brain and into Notion. **The first question already says so,** and what happens to that line on "accept all": it is put back. So the skill sends a `reject` for a yes and for a no alike, for each item with `emptied`. An `approve` sent anyway is never carried out: the item is `failed`, `CANT_STAY_EMPTY`, with the words to show in `message`, and the question stays. Up to 0.25.0 nothing was asked: a Why was named as ignored, and a Name or a Summary was a conflict that came back at each pull.
- **A property the pull doesn't compare is never asked about,** since no plan knows what it was: the Area of a capture's row is one (#951, item 22). Changed in Notion after the brain wrote it, it stays as the user left it, and each publication that would send another value leaves it out and names it. Nothing is overwritten; the brain keeps its own value.
- **Lifecycle** is no correction: changed on both sides it stays the conflict `BOTH_CHANGED`.

##### The undo

`sync undo <n>` for an entry with `edits` puts each value back in the brain. `--only b,d` puts back those letters. With no number the skill takes the last entry that isn't undone, as for a list.

| The brain's value now | Then |
|---|---|
| the one that came in | the old one is back |
| the old one | nothing to do |
| another | nothing at all is written yet: `asks`, naming it. The same command with `--changed-too <ids>` goes on |
| its note is gone, the old value names a note that is, or the note would break a rule of the brain with it | left as it is, and named |
| any, and the old value may repeat something the user excluded or had forgotten since | left as it is, and named, with no word of the value |

- **The history keeps both.** A fact's timeline gets the entry that came in as `superseded` and the old value as accepted again. A fact that was new leaves `facts` and its entry stays. The proposal holds both values of any other.
- **The old value comes back as the entry it was** (#951, item 53): a copy of the entry that held it when the edit came in, or of each one when several did, with its `source`, `passage`, `expires`, `stance` and `note`. Only `from` and `learned` are new, the day of the undo. So what is excluded later hides it as it hides any other value of that source (eligibility.md §9.5). Only when no entry held the old value, a fact `brain lint` already names, its source is `user-correction:<proposal>`.
- **What the brain has now is never printed past an exclusion:** a question or a `--check` that names the brain's current value says `a value you excluded` (eligibility.md §4.3) when its source was excluded since.
- **Excluded or forgotten since** (§5.23, §5.59): the undo never brings it back. For a fact, when no entry of its timeline that is still allowed holds the old value. For a Name, a Summary or a Why, whose source isn't known by itself, when anything its note rests on is excluded, or was cleaned out of it. A link names a note, so it goes back.
- **The same rule says when a line hides the old value,** in the list of what came in and in the undo: only when the undo couldn't bring it back. In a brain that excluded something else, the old value is shown. Where its source can't be known (a Name, a Summary or a Why of a note that rests on something excluded), it is hidden.
- **S stays at what Notion showed,** so the next publication sends the old value, and it is written only while Notion still holds the one that came in. If the user typed something else there meanwhile, that stays and is asked about.
- **In the same reply the skill publishes the notes it changed** (`publish`, their ids), behind a current pull ([sync-render.md](sync-render.md)), also with `settings.publish: ask`: the undo is the user's yes to that write (0191 §6). Then it runs `sync undo <n> --check`, with the same `--only`, and says its `text`: **what Notion has is said only from what was read back after the write** (S, which `sync record` takes from that read).
- **Not taken in again:** N = S, so no later pull reads the undone value as an edit, published or not. For this the take-in records Lifecycle's S too, which 0.25.0 left to the next pull.
- **Undone twice** changes nothing. What was put back is in the entry's `back`; with all of it there, `undone: true`.
- **Lifecycle** goes back with its entry, from the entry's `lifecycle` (`id`, `was`, `now`), by the table above. Its letters follow the others', and its id is the note's.

`data`: `{ "n", "asks"?, "undone", "changed", "stuck", "publish", "text" }`. The log line is `edits-undo - n=<n> count=<k>`.

**`--check`** writes nothing. `data`: `{ "n", "items": [ { "letter", "id", "in_notion", "because" } ], "stuck", "text" }`, an item for each value that was put back. With `--changed-too`, or for an entry of a list, `USAGE`. `because` is `null` when Notion has the value, and otherwise:

| `because` | When | `text` says that the brain is back, and |
|---|---|---|
| `ASKED` | the user typed another value there since, and it waits | what Notion has, why, and "what needs my decision" |
| `SAME_FIELD_ASKED` | another key fact of the same project or person waits, and Key Facts is held whole | that Notion has the other value, which fact waits, and "what needs my decision" |
| `NOT_WRITTEN` | nothing read back says that it is there: not published yet, kept because something was typed since, or the write failed | that Notion doesn't show it yet, and what happens if they changed it there |
| `BRAIN_CHANGED` | the brain changed it again after the undo, so there is nothing to compare | not that the brain is back: that it has changed since, and what the brain has now |

The `text` of the undo itself says it in the same words, before the publication.

**One rule for both undos (#951, item 42).** After an undo, every value that isn't what it was before that entry is named. The undo of a first list compares each joined person's Lifecycle now with the entry's `was`, and nothing else, however the difference came about.

##### Two runs at once, and two computers

- **One plan, two applies:** one goes on, the other is `PLAN_STALE`, `OTHER_APPLY` (§5.14.3). The same edit has one proposal id, so it can't be written twice. A two-process test holds it (#688).
- **Two sessions, two plans:** the second finds the first's work in its `baseline` (`BASELINE_CHANGED`) or its snapshot replaced (`PLAN_OTHER_SNAPSHOT`). Planned again, N = S: nothing to take.
- **Two undos:** the write and the check of the value are made under the records lock, so the second finds it done.
- **Two computers that hadn't met:** the same edits give the same files, and Git merges them. Different ones conflict in `taken-in.json`, and §5.14.23's rule holds ("Two computers"): the version that reached the private copy first stays, and the user is told which values came in with no undo. They are in their proposals.

##### What a person sees

The program writes these texts, in `settings.language`, in `src/text/`. A value that ends in a full stop gets no second one. Only the line of a scheduled run's report is the skill's (brain-catch-up references/unattended.md).

| When | English | Spanish |
|---|---|---|
| One came in | `Taken in from your Notion: Atlas · Budget: 80,000 → 95,000. To put it back: undo 3.` | «Entró desde tu Notion: Atlas · Presupuesto: 80,000 → 95,000. Para volver a lo de antes: deshaz 3.» |
| Several, above and below their lettered lines | `Taken in from your Notion:` … `To put them all back: undo 3. Just one: undo 3b.` | «Entró desde tu Notion:» … «Para volver a lo de antes en todo: deshaz 3. Solo en uno: deshaz 3b.» |
| The same, when some of its lines aren't listed any more (undone, or replaced since): only listed letters are named | `To put it back: undo 3a.` or `To put them all back: undo 3a,c. Just one: undo 3c.` | «Para volver a lo de antes: deshaz 3a.» o «Para volver a lo de antes en todo: deshaz 3a,c. Solo en uno: deshaz 3c.» |
| The question, more than five with the switch on: its first line | `7 values changed in your Notion. That is more than I take in without asking, so your brain hasn't changed yet:` | «Cambiaron 7 valores en tu Notion. Son más de los que tomo sin preguntar, así que tu cerebro sigue igual:» |
| Others can edit | `2 values changed in your Notion. Others can edit it too, so I ask first:` | «Cambiaron 2 valores en tu Notion. Otras personas también pueden editarlo, así que primero te pregunto:» |
| Nobody said whether they can | `2 values changed in your Notion. I don't know if others can edit it too, so I ask first:` | «Cambiaron 2 valores en tu Notion. No sé si otras personas también pueden editarlo, así que primero te pregunto:» |
| No backup | `2 values changed in your Notion. Your brain has no working backup, so I ask first:` | «Cambiaron 2 valores en tu Notion. Tu cerebro no tiene una copia de seguridad que funcione, así que primero te pregunto:» |
| The last line of these four, for one value | `Take it in? With "no", your Notion goes back to what your brain has.` | «¿Lo tomo? Con «no», tu Notion vuelve a lo que tiene tu cerebro.» |
| The same, for several | `Take them all in, all except some, or none? With "none", your Notion goes back to what your brain has.` | «¿Los tomo todos, todos menos alguno o ninguno? Con «ninguno», tu Notion vuelve a lo que tiene tu cerebro.» |
| The offer to a brain from 0.25.0 | `Until now I've asked you before taking in what you change in Notion. I can take it in right away and show you each change, with a way to put it back. I'll still ask when more than 5 values change at once, or when something is deleted. I can't tell your changes from those of an AI you connected. Shall I do it? (yes / no)` | «Hasta ahora te pregunto antes de tomar lo que cambias en Notion. Puedo tomarlo enseguida y mostrarte cada cambio, con la forma de volver a lo de antes. Te seguiré preguntando si cambian más de 5 valores a la vez o si se borra algo. No puedo distinguir tus cambios de los de una IA que conectaste. ¿Lo hago así? (sí / no)» |
| Its end, in place of the last question, when nobody said who can edit | `This is only for a Notion that nobody else edits. Shall I do it? (yes, only I edit it / no / others edit it too)` | «Esto es solo para un Notion que nadie más edita. ¿Lo hago así? (sí, solo yo lo edito / no / otras personas también lo editan)» |
| After `on` | `Done. The next time I read your Notion I still ask about what I find. After that, what you change there comes in, and I show you each change. To go back to being asked, say "ask me before you take in my changes".` | «Listo. La próxima vez que lea tu Notion todavía te pregunto por lo que encuentre. Después, lo que cambies ahí entra, y te muestro cada cambio. Para que vuelva a preguntarte, di «pregúntame antes de tomar mis cambios».» |
| After `off` | `All right, I'll ask first. If you change your mind, say "take in my changes without asking".` | «De acuerdo, primero te pregunto. Si cambias de idea, di «toma mis cambios sin preguntar».» |
| `on` before any read (`PULL_FIRST`) | `First I have to read your Notion once, so that nothing you changed until now comes in without asking. Say "sync with Notion".` | «Primero tengo que leer tu Notion una vez, para que nada de lo que cambiaste hasta ahora entre sin preguntar. Di «sincroniza con Notion».» |
| `on` with no backup | `Noted. It starts once your brain has a working backup: say "fix my backup".` | «Anotado. Empieza cuando tu cerebro tenga una copia de seguridad que funcione: di «arregla mi copia de seguridad».» |
| `on` in a shared space, or one nobody described | `Noted, but others can edit your Notion, so I'll keep asking. If that changes, say "only I can edit it now".` / `Noted, but I don't know if others can edit your Notion, so I'll keep asking. If nobody else can, say "only I can edit it".` | «Anotado, pero otras personas pueden editar tu Notion, así que te seguiré preguntando. Si eso cambia, di «ahora solo yo puedo editarlo».» / «Anotado, pero no sé si otras personas pueden editar tu Notion, así que te seguiré preguntando. Si nadie más puede, di «solo yo puedo editarlo».» |
| Undone, in both | `Atlas · Budget is "80,000" again, in your brain and in your Notion. The history keeps both values. Anything already sent or done with "95,000" stays as it is.` | «Atlas · Presupuesto vuelve a ser «80,000», en tu cerebro y en tu Notion. El historial guarda los dos valores. Lo que ya se envió o se hizo con «95,000» se queda como está.» |
| Undone in the brain, and not in Notion: the same, with one of the next three after "in your brain." | `Atlas · Budget is "80,000" again in your brain.` … | «Atlas · Presupuesto vuelve a ser «80,000» en tu cerebro.» … |
| `NOT_WRITTEN` | `Your Notion doesn't show it yet. I write it there when I publish. If you changed it there since, yours stays and I ask you about it: say "sync with Notion".` | «Tu Notion todavía no lo muestra. Lo escribo ahí cuando publique. Si lo cambiaste ahí después, lo tuyo se queda y te pregunto: di «sincroniza con Notion».» |
| `ASKED` | `Your Notion still has "99,000": you changed it there, and that waits for your answer. Say "what needs my decision".`; emptied there: `In your Notion it is still empty: …` | «Tu Notion todavía tiene «99,000»: lo cambiaste ahí, y eso espera tu respuesta. Di «qué tengo que decidir».»; «En tu Notion sigue vacío: …» |
| `SAME_FIELD_ASKED` | `Your Notion still has the other value: Launch date, in the same field, waits for your answer first. Say "what needs my decision", and then I write this one too.` | «Tu Notion todavía tiene el otro valor: Fecha de lanzamiento, en el mismo campo, espera primero tu respuesta. Di «qué tengo que decidir», y después escribo también este.» |
| Undone, several: above and below their lettered lines | `These are back to what they were, in your brain and in your Notion:` or `… in your brain:`, … then, when Notion lacks some, `In your Notion too: b.` and `a: ` with one of the three above, … `The history keeps both values. Anything already sent or done with the others stays as it is.` | «Estos vuelven a ser lo que eran, en tu cerebro y en tu Notion:» o «… en tu cerebro:», … «También en tu Notion: b.» … «El historial guarda los dos valores. Lo que ya se envió o se hizo con los otros se queda como está.» |
| `BRAIN_CHANGED` | `Atlas · Budget has changed in your brain since I put it back: it is "90,000" now.` | «Atlas · Presupuesto cambió en tu cerebro después de que lo puse de vuelta: ahora es «90,000».» |
| Changed since | `Atlas · Budget has changed since: it is "90,000" now. Put "80,000" back anyway? (yes / no)` | «Atlas · Presupuesto cambió después: ahora es «90,000». ¿Vuelvo a poner «80,000» de todos modos? (sí / no)» |
| Can't go back | `I couldn't put back Atlas · Client: "Globex" isn't in your brain any more.` With the note itself gone: `I couldn't put back Budget: its note isn't in your brain any more.` | «No pude volver a poner Atlas · Cliente: «Globex» ya no está en tu cerebro.» / «No pude volver a poner Presupuesto: su nota ya no está en tu cerebro.» |
| The old value breaks a rule of the brain by now | `I couldn't put back Atlas · Budget: with the old value the note would break a rule of your brain.` | «No pude volver a poner Atlas · Presupuesto: con el valor de antes la nota rompería una regla de tu cerebro.» |
| The old value may repeat something excluded | `I left Atlas · Budget as it is: the value before it may repeat something you excluded.` | «Dejé Atlas · Presupuesto como está: el valor de antes puede repetir algo que excluiste.» |
| `--only` with a letter the list doesn't have (`USAGE`) | `Undo 3 has no line f.` | «Deshacer 3 no tiene la línea f.» |
| `on`, `off` or `--take-edits` in a scheduled run (`NOT_IN_A_JOB`) | `Nothing was changed: this needs you, and a scheduled run has nobody to ask.` | «No se cambió nada: esto te necesita a ti, y en una tarea programada no hay a quién preguntar.» |
| A scheduled run's report, Needs you | `2 changes in your Notion wait for our next session.` | «2 cambios en tu Notion esperan nuestra próxima sesión.» |
| The question otherwise, above and below its lettered lines | `3 corrections from Notion (the brain can't tell who made them):` … `Accept all, all except some, or reject? What you accept goes into your brain; what you reject goes back, in your Notion, to what your brain has.` | «3 correcciones desde Notion (el cerebro no puede saber quién las hizo):» … «¿Las aceptas todas, todas menos alguna, o las rechazas? Lo que aceptes entra en tu cerebro; lo que rechaces vuelve, en tu Notion, a lo que tiene tu cerebro.» |
| A line | `a) Atlas · Budget: 80,000 → 95,000` | «a) Atlas · Presupuesto: 80,000 → 95,000» |
| A value that was new | `a) Atlas · Budget: (new) → 95,000` | «a) Atlas · Presupuesto: (nuevo) → 95,000» |
| Both changed | `a) Atlas · Budget: "90,000" in your brain, "95,000" in your Notion (both changed)` | «a) Atlas · Presupuesto: «90,000» en tu cerebro, «95,000» en tu Notion (cambiaron los dos)» |
| Both changed, one alone: its last line | `Which one stays: the one in your Notion, or the one in your brain?` | «¿Cuál se queda: el de tu Notion o el de tu cerebro?» |
| Emptied, and it can't stay empty | `a) Atlas · Summary: "The site." in your brain, empty in your Notion (it can't stay empty, so I put it back unless you give me another)` | «a) Atlas · Resumen: «The site.» en tu cerebro, vacío en tu Notion (no puede quedarse vacío, así que lo devuelvo, a no ser que me des otro)» |
| The same, with nothing else in the question: its last line | `Put it back in your Notion, or give me another?`; several: `Put them back in your Notion, or give me others?` | «¿Lo devuelvo a tu Notion, o me das otro?»; «¿Los devuelvo a tu Notion, o me das otros?» |
| The same, beside others: added to the question's last line | `What can't stay empty goes back either way, unless you give me another.` | «Lo que no puede quedarse vacío vuelve de todos modos, a no ser que me des otro.» |
| A yes to it (`CANT_STAY_EMPTY`) | `Atlas · Summary can't stay empty, so I haven't touched it. Put "The site." back in your Notion, or give me another?` | «Atlas · Resumen no puede quedarse vacío, así que no toqué nada. ¿Devuelvo «The site.» a tu Notion, o me das otro?» |
| Deleted, the words of CC-765 | `Deleted in Notion:` … `Remove them from the brain too, put them back in Notion, or say which?` | «Borrado en Notion:» … «¿Los quito también del cerebro, los devuelvo a Notion, o me dices cuáles?» |
| The answer came too late | `Your brain changed this after I asked you, so I haven't touched it: Atlas · Budget is "90,000" in your brain and "95,000" in your Notion. Which one stays: the one in your Notion, or the one in your brain?` | «Tu cerebro cambió esto después de que te pregunté, así que no toqué nada: Atlas · Presupuesto es «90,000» en tu cerebro y «95,000» en tu Notion. ¿Cuál se queda: el de tu Notion o el de tu cerebro?» |
| The same, for a deleted one | `Your brain changed this after I asked you, so I haven't touched it: Atlas · Budget is "90,000" in your brain, and you deleted it in Notion. Remove it from the brain too, or put it back?` | «Tu cerebro cambió esto después de que te pregunté, así que no toqué nada: Atlas · Presupuesto es «90,000» en tu cerebro, y en Notion lo borraste. ¿Lo quito también del cerebro o lo devuelvo a Notion?» |
| The same, for one emptied that can't stay empty | `Your brain changed this after I asked you, so I haven't touched it: Atlas · Summary is "The site." in your brain, and you emptied it in Notion. It can't stay empty: put it back, or give me another?` | «Tu cerebro cambió esto después de que te pregunté, así que no toqué nada: Atlas · Resumen es «The site.» en tu cerebro, y en Notion lo vaciaste. No puede quedarse vacío: ¿lo devuelvo, o me das otro?» |
| The list is another | `What changed in your Notion isn't what you saw any more, so I did nothing. This is what waits now:` | «Lo que cambió en tu Notion ya no es lo que viste, así que no hice nada. Esto es lo que espera ahora:» |
| More than ten | `And 2 more: say "show me all".` | «Y 2 más: di «muéstrame todo».» |
| One alone | `1 correction from Notion (the brain can't tell who made it):` … `Accept it, and your brain takes what is in your Notion, or reject it, and your Notion goes back to what your brain has?`; deleted: `Remove it from the brain too, or put it back in Notion?` | «1 corrección desde Notion (el cerebro no puede saber quién la hizo):» … «¿La aceptas, y tu cerebro toma lo que hay en tu Notion, o la rechazas, y tu Notion vuelve a lo que tiene tu cerebro?»; «¿Lo quito también del cerebro o lo devuelvo a Notion?» |
| Nothing | `Nothing you changed in Notion waits.` | «No espera ningún cambio tuyo en Notion.» |

An undo that doesn't exist, or was already done, has the words of §5.14.23.

##### Every path by which a typed value could be lost

| You typed it in Notion, and | Up to 0.25.0 | From 0.26.0 |
|---|---|---|
| nothing else changed | a question | the same |
| the brain changed the same value before the pull | a conflict known only to that plan; the answer was recorded nowhere | a waiting question with both values |
| the brain changed it while the question waited, and you said yes | **the question closed, and an agent's publication wrote over it** | asked again, with both values |
| the same, and you said no | your value was replaced by one you hadn't seen | asked again, with both values |
| you typed again after you were asked, a run read it, and you said yes to the first list | **the second value came in, which you hadn't been shown** | nothing is applied; the new list |
| you emptied a Name, a Summary or a Why | never asked: ignored, or a conflict at each pull | a question: put it back, or another value |
| you deleted a fact, the brain changed it, and Key Facts has a line that can't be read | every yes failed (`FACT_CHANGED`) | the question has the new value, and the yes holds |
| it was after the pull, and the program publishes | kept: the page is read first | the same |
| it was after the pull, and an agent publishes by hand | **overwritten, up to 3 hours after the pull** | kept: the agent reads the page just before, and compares it with `was` ([sync-render.md](sync-render.md) §5.14.4) |
| it was while the program waited on Notion (429) | **overwritten: the page had been read before the wait** | kept: read again after the wait ([sync-publish.md](sync-publish.md) §5.14.16) |
| the brain sends the same value | named as your edit at each publication, when it was an Area | counts as written |

**What stays:** a value typed in the moment between the last read of a page and the write, a second or less for the program and longer for an agent, can still be lost.

##### Every path of an edit

What each kind of change does, in a session with the switch off and on.

| You change in Notion | Switch off | Switch on |
|---|---|---|
| **Text:** a Name, a Summary, a Why | waits as a question (`sync plan`, `sync apply`) | comes in, listed |
| a Name, a Summary or a Why emptied | a question: put it back, or another value | the same |
| **Date:** a goal's Deadline | a question; emptied, a deleted fact | comes in; emptied, asked |
| a project's Dates, a Status, a Priority, an Email, a tick on Archived | Notion's own: refreshed, no question | the same |
| **Option:** a person's or a Document's Lifecycle | comes in with no word | comes in, listed, with its undo |
| an option the brain doesn't know | `ignored`, held | the same |
| **Link** (Area, Goal, Client, Org, Domain, People), changed or added | a question | comes in, listed |
| a link emptied, or a person out of the list | the same question | asked |
| a link to a row that isn't in the brain | held (`LINK_NOT_IN_BRAIN`, §5.14.23) | the same |
| Project or Area of a Document | `NOT_CORRECTABLE`: held, told | the same |
| **Key fact** changed or added | a question | comes in, listed |
| a key fact deleted | a question of its own | the same |
| Key Facts text that can't be read, or a name twice | held whole, told | the same |
| **A tick** in the week's row, Ready | applied by the catch-up; a fact in a shared space is asked (0181) | the same |
| a tick that asks for something (Document asked, Refresh asked, What to fix) | a request, carried out | the same |
| **A brief's line** | left alone, asked once (`sync brief`) | the same, whatever the switch |
| a line, a note or a tick typed on **the week's row** | stays (§5.14.20, "The week's row") | the same |
| **Text added to, changed or deleted in a Document** | never written over; comes in only on "take in this document" (§5.14.7) | the same, whatever the switch |
| text of a meeting or an Inbox row already taken in | not read again (0062) | the same |
| **A new row** | comes in as a draft; in a Notion filled before the brain, one list | the same |
| **A deleted row** | asked once (`orphan`) | the same; the links it leaves are asked too |
| a restored row | the question is withdrawn (`PAGE_BACK`) | the same |
| **The same value the brain changed** | a waiting question with both values | the same |
| a value typed between the pull and the publication | kept: the page is read just before the write | the same |

And by who is there and how the brain reaches Notion:

| | Somebody there | Scheduled run |
|---|---|---|
| **Token,** switch on | the program reads, takes in, lists; the program writes the undo | queued; taken in or asked at the next session |
| **Token,** switch off, no answer yet, shared, or no backup | the program reads; the question | a waiting question |
| **No token, local connection** | the agent reads by hand; the same plan, list and undo; the agent writes the undo | the same as with a token |
| **No token, hosted connection** | nothing is noticed; the reply says that Notion wasn't read | the same, one line in the report |

##### Its tests, the generated one first

**`tests/edits-world.ts`** plays a person, the brain and Notion against each other from a seed. It is written before the code it checks, and found items 10 and 11 of #951.
- **The world:** rows and properties in memory behind Notion's API, and a real brain in a temporary folder, run by the program's own commands.
- **Steps, picked at random:** the person types, sets back, deletes, adds a fact, types a line that can't be read; the brain writes, drops, or arrives at the same value; a run reads all or what changed, attended or not, and applies or only plans; the program or an agent publishes, and the person may type meanwhile; the switch goes on and off, also after an edit no run has read; an apply or an answer is cut after any of its writes; a source is excluded; one entry is undone, whole or by a letter, at once or after a later change; the person reads the question, and answers all, some, none or with another value, at once or late.
- **Every typed value is unique,** but for links, which are followed by when they were typed. A link typed back to what was published is an edit set back, whichever way the person got there.
- **After each step:** every entry of `taken-in.json` was listed by a reply; what an undo says about Notion is what Notion has; a render names what it keeps back; nothing asked about, and nothing typed before the switch, came in by itself; no typed value leaves Notion, and none enters the brain, but by a list or an answer that showed it; never more than five came in at once, none that takes something away, none with nobody there or the switch off, and none twice; an undo puts back what was there before the entry, and nothing over a later value; the question shows every value that waits; a question answered as it stands is answered; and no answer, a no included, holds for a value of the brain that the person hadn't seen.
- **At the end:** everything answered and published, Notion and the brain agree, the plan is empty and `lint` finds nothing.
- **A render never sends** another value over one that a run had read and nobody answered for.
- **It must be able to fail:** the test plants faults in the hands that use the program, and each is caught. Faults planted in the program itself, by hand before the review, are caught too: an undo that writes over a later value, an edit taken in and not listed, an edit applied twice.
- **A Document's text** is lines, not properties, so it has its own pages and steps (`tests/document-pages.ts`): the person types a line, the same words as another line or signs alone, changes or deletes one, or adds a picture; the brain writes another text; an answer is cut and given again, or given twice. Every line typed is on the page, was replaced by the person or was named to them, and comes into the brain once, only after a yes.
- **A failure prints its seed and the shortest sequence that still fails.** `UB_SEEDS=<n>` plays more, by hand.
