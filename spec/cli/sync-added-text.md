Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.25 `brain sync added`: text you add to a document the brain already took in

*(0.26.0, CC-809; the author's answers of 2026-12-31, "yes, ask me once at the next catch-up" and which text it covers, which amend [0062](../../decisions/0062-changes-reach-the-brain-only-when-you-say-so.md). Contract written before the code.)*

*(Corrected 2026-12-31, before the code. The first text said that what you type is never written over. That was true only for a Document whose text is yours. The page of a `whole`, `part` or `learned` one was replaced when the brain's text changed. "Before a page is replaced" below is the repair. The marks, the lines Notion writes in its own way and the pages that can't be compared are settled in the same correction.)*

*(Corrected 2026-12-31 a second time, after the first review. A page was replaced when the program saw no line of the user's on it, and it didn't see all: a line of emoji, an image alone, a link or a colour on a line of the brain's, a line equal to one of the brain's. The rule is turned round: a page is replaced only when it is proven to hold nothing but what the brain sent. Comments are asked for before every replace, not only when a line was typed. And a line typed before the brain publishes the page again no longer waits for the next edit.)*

*(Corrected 2026-12-31 a third time, after the second review. The agent read every published Document once, and each again after a publication: some 600,000 tokens for 200 Documents. Only a page edited after the brain's last write is read, by the program when there is a token. "Which pages are read" below replaces that rule.)*

```text
brain sync added --input <snapshot> [--gone <page id>]…
brain sync added --input <snapshot> --answers <file|->
brain sync added --page <file|->
```

At an attended catch-up the brain notices text the user added to a page of Documents and asks once, for all of them. Nothing comes in before the yes, whatever a setting says. No hold of §5.14.7 changes.

**Which pages.** A Document with `origin` `promoted`, `workflow`, `whole`, `part` or `learned`, or with none, whose page the brain published. Not a report (What to fix is there for it), not What your brain knows, not a `session` Document, which the brain never reads for an answer, and not a meeting or an Inbox row (0062). A note with anything withheld is left out: the user can't be shown what the text would join. With Documents off it is `MODULE_OFF`.

`sync wording` (§5.14.11) lists them in `watched`, each with its own `since`. "Which pages are read" says what is done with it.

**What counts as added.** The page's text is compared with what the brain sent, line by line, by the letters and digits of each line (`lettersOf` and `linesOf` of `src/lib/row-body.ts`): a list's sign, a bold word or an escaped character is no difference. A line without any is compared by its signs. A code block is one line.
- Lines only in Notion, where no line of the brain's is missing, are **added**.
- Where a line of the brain's is missing at that place, the text was **changed**. It isn't asked about: taking it in would drop the brain's line, and deleting isn't a request (0062). A line that only moved is no addition.
- **Notion's own changes are never the user's:** a line Notion splits at a `<br>`, a tag that has a line of its own, a first `#` heading that Notion doesn't show because it repeats the page's name. A link by its label is compared as it is written, since Notion shows it so.
- **`promoted`, `workflow`:** a page whose text has the hash of `@notion_body` is unchanged. With no `@notion_body` nothing is offered: §5.14.7's `NO_BASELINE` stays the only question.
- **The others** have no such hash. They are compared with the text that `@content` names. When no version of the note has that hash, a page that holds an earlier text whole and nothing else is settled. Any other is named once, and "Before a page is replaced" keeps the lines.
- A page with a "Proposed revision" or "Proposed refresh" toggle follows §5.14.7 alone.

**A page that can't be compared** is in `unread`. It holds a table, an image, a file, a bookmark or another block that isn't text (`reason: "block"`), or parts of its text differ and nobody can say which lines are new (`reason: "text"`: more lines than the brain's stand where some of the brain's are missing, and no other line is clearly new). It is said once, and again only when the page is edited later. A page with such a block says nothing while its last edit is the brain's own publish.

**Asked once.** Three keys of `notion_published`, none with any text:

| Key | What it holds |
|---|---|
| `@asked_text` | one word per line answered, yes or no: 12 hex digits of the hash of its words and links |
| `@text_seen` | from when an edit of the page is new: set when the page was compared and nothing waits |
| `@text_waits` | from when the page is read again whatever its time: set while its question waits, or when nobody was there |

An added line whose word is in `@asked_text` isn't asked about again. One added later is, alone. `--input` writes `@text_seen` and `@text_waits`, so an unanswered question survives a later publish of the page. **Run it right after the snapshot and before `sync plan`.** In a scheduled run it compares nothing and shows nothing: each edited page gets `@text_waits`, and the next session asks. 0.25.0 keeps the three keys and never reads them. **Limits:** a line typed again with the same words as one answered for before, yes or no, isn't asked about.

**Which pages are read.** Only one whose last edit is at or after its `since`: the minute after its `last_synced`, or `@text_seen` when that is later. So a page the brain wrote last isn't read, not at the first catch-up with 0.26.0 either. Two more are read whatever their time: one with `waits: true`, and one with no `last_synced`.
- **With the brain's Notion token** (§5.57), in a session, `--input` reads these pages itself, those that aren't in the snapshot too, and none goes through the agent. When the pull read Documents only since a cut-off that is later than a page's `since`, it asks Notion once which pages were edited since. `--answers` reads them again, so a page that changed gives another list.
- **On the hosted connection with no token** (§5.57.7) there is no snapshot, so the command isn't run: no page is read or replaced, and the one line of that section covers it. The next catch-up that can read Notion finds what was added.
- **Without a token, on the local connection,** and for a page the program couldn't read, the reply's `to_read` names each: `{ "note", "page_id" }`. The agent reads those and no other, puts each row with the `wording` object of §5.14.7 in the snapshot, and runs the command again.
- **No page is read at every catch-up.** A page nobody can compare (no version of the note is the text that was sent, or a `promoted` or `workflow` page with no `@notion_body` whose text isn't the one sent) is named once in `unread`, and marked for that version of the page. Each page's mark is written on its own, whatever `to_read` still holds. So a run after the reading of `to_read` doesn't say the sentence again: the agent shows it from the `text` of that page in the earlier reply's `unread`.
- **A page that is gone** (in the trash, deleted, or no longer shared) and isn't in the snapshot stops being asked for: its `@text_waits` goes, and `@text_seen` says when. With a token the program sees it itself and ignores `--gone`. Without one the agent names it with `--gone`, and the program takes the agent's word: a page named by mistake is read again only when it is edited. For a page the snapshot has, or one that isn't to be read, `--gone` does nothing. An answer that isn't clear (Notion can't be reached, a server error) changes nothing. A page put back is read when it is edited.

**A publish by 0.26.0 hides no line typed before its minute.** Whoever writes to a page looks at it first. When its last edit is at or after its `since`, the record of the write gets `@text_waits`, and the next catch-up reads that page: `sync publish` does it, `--page` does it when the page stays or holds lines nobody was asked about, and the agent does it for properties it writes by hand. When a publication lasts longer than the minute of its `last_synced`, `sync publish` records `@text_seen` too, so that its own writes aren't read. **Limits,** each noticed at the page's next edit, or when the page is replaced: a line typed in the same minute as the brain's write; and on a brain from 0.25.0, text typed before the last publish 0.25.0 made of that page, since 0.25.0 left no mark.

**The reply:** `{ "list", "text", "items": [ { "letter", "note", "title", "as", "lines", "changed" } ], "unread": [ { "note", "title", "reason", "text" } ], "to_read", "waits", "to_take_in" }`. `as` is `body` or `input`, `lines` are the added lines, `changed` says that the brain's lines differ there too, and `waits` counts the pages for the next session. `text` is empty when there is nothing to say.

**`--answers`** is `{ "list": "<id>", "take": ["a"], "leave": ["b"] }`. `list` is the id of what was shown: for another one nothing is written, and the new text is given (`other_list`, exit 1). What is in neither list waits. In a scheduled run it is `NOT_IN_A_JOB`. **It runs after `sync apply`,** since it changes notes the plan compared. The reply is `{ "taken": [ { "note", "title", "as", "source" } ], "left", "to_take_in", "text" }`, and `other_list` has `to_take_in` too.

**What a yes does,** by whose text the body is (schema §4 reference):

| `origin` | The added text |
|---|---|
| `promoted`, `workflow`: the text is the user's | goes into the brain's body, at the place it has on the page. Every line the brain had stays, also one the user changed or deleted in Notion. `@git_body` becomes the new body's hash when it was the old one's; when the brain's text had changed since it was sent, it stays, so the lines the page still has from before aren't taken for the user's. `@notion_body` stays, so while the two texts differ the page is still held and "take in this document" still finds it; once they are equal, §5.14.7's row 8 records both |
| `whole`, `part`, `learned`, none: the text is a source's, or the brain's | the body stays as it is, byte for byte. The program writes the lines as a source of their own (`kind: note`, the Document's Projects, and its Area unless that is archived: then the source has none, and its place is asked, capture-and-review.md §20.1). `source` is its id, and the agent takes its parts in as any input's, asked as always |

**`to_take_in`** (CC-814) is `[ { "source", "title" } ]`: the sources this command made whose parts the user was never asked, because the run that made them was cut once the lines were in the brain. Nothing else would say so: the lines wait no more, and the source is there. A source is in it when its key is this command's (`agent:brain-catch-up/<date>-added-<hash>`), no note cites it in `sources`, and the log has no `ingest <source id>` line, which is how the taking in of any input ends. Left out: one whose lines are asked about in the same reply (the cut came before the mark, and a yes gives it back in `taken`), one that this very answer put in `taken`, and one that rests on something the user took out. A "no" to lines whose source an earlier, cut yes had made writes that `ingest` line with no note, so it ends there. In a scheduled run it is empty: nobody can be asked.

**The mark is written only once the text is in the brain.** The lines and the mark of a `promoted` or `workflow` Document are one file, written at once. For the others the source is written first, and the mark after it. A run cut between the two asks again, and a second yes finds the source it made instead of making another. An answer given again after a cut that came once the work was done is for a list that waits no more: its `text` says that this answer took nothing in, and that what an earlier one took in is in the brain. No line is ever marked as answered and not in the brain. The log line is `text-added <ref-id> lines=<n>`, or `text-left`. "Take in this document" stays, for the whole page.

**Before a page is replaced.** The agent replaces the page of a Document with the `body` of its item by hand (§5.14.4, and `waiting: ["body"]` of §5.14.18). First it reads the page, and gives `--page` this file:

```json
{ "note": "ref-8x9b5jgx", "page_edited_at": "2026-12-31T10:05:00Z", "markdown": "<the page's Markdown, as Notion gave it>", "whole": true, "comments": "none" }
```

`whole` is `false` when the reply was cut or left blocks out. `comments` is `none`, `some` or `unread`, and is left out in the first call. The command finds what the brain sent last among the note's text now and its versions in Git, puts it in the form Notion gives it back, and compares it with the page as Notion gave it, not converted. It answers with one `do`:

| `do` | When | What the agent does |
|---|---|---|
| `comments` | the page can be replaced or written, and nobody has looked for comments | asks Notion for the comments, and runs it again |
| `replace` | every line of the page is one the brain sent, and there is no comment | writes the item's `body` |
| `write` | the other lines are all the user's and can all be kept, and there is no comment | writes the `body` of this reply: the brain's new text with the user's lines in it |
| `stays` | something there wouldn't survive | leaves the page's text, writes only the properties, and records without `@content` |

- **What makes a line the brain's:** the same words and signs, in the same order and at the same depth, with the same links, marks, heading, list and tick. Lines are counted: a second `Done.` is the user's when the brain sent one. A line with no letter counts like any other. An empty line, a space more and a line that is missing are nothing the user put there. **Whatever the program doesn't know counts as the user's.**
- **Notion's own changes are a closed list** (`src/lib/page-form.ts`, each with its test in `tests/page-form.test.ts`): blank lines and empty blocks; the first `#` heading; the signs of dividers, lists and marks; list numbers; headings below the fourth level; the letter of a tick; backslashes; bold cut in pieces; an address that became a link to itself; a link's title; the address of a page of Notion, and the name in its mention; footnotes; the sign of maths; spaces of no width; two backticks; a code block's language that Notion renames or doesn't know, shown as `javascript`; a table of pipes, given back in Notion's form, with an empty column at times.
- **`write` only when all the rest is the brain's:** each other line is a whole line of the user's whose text, written back, reads the same. A line of the brain's with something put on it isn't one.
- **The page holds the brain's new text already** (a run cut before its record): `replace`, since nothing would be lost.
- **When nobody can tell which text was sent last,** any version the page holds whole will do.
- **A line keeps its place by its neighbours:** after the line of the brain's it followed, else before the one it preceded, when that line is in the new text. When both are gone, it goes to the end, under a plain heading that says these lines are the user's. It is never dropped, and never put in another section by a guess.
- **`stays`** when a text written back would lose something: a table, an image, a file, a bookmark or another block that isn't text, unless the brain sent it; a link, a colour, bold, an emoji, a sign or anything else put on a line of the brain's; one of its lines moved; a mention; a box whose tick changed; the user's line in a toggle; a comment, or comments that couldn't be read; or a page whose earlier text nobody can tell. It is said once for that version of the page, by `@text_kept` (the page's `page_edited_at`): the reply has `said: true` when it was said before, and an empty `text`.
- **A reworded line stays beside the brain's**, and `text` names it.
- **Comments aren't in the page's Markdown,** so the agent asks Notion for them before every replace, also when nobody typed a line. The hosted connection gives every comment of a page in one request. The local one gives those of one block at a time: the agent asks for the page and for each of its blocks. When it can't ask, `comments` is `unread` and the page stays.
- **The page is read just before the write.** When its `last_edited_time` or its text is another one than in the file, the command runs again on the new read.
- **Limits:** a code block's language changed to `javascript` isn't seen. A table whose cell holds an escaped `|` comes back from Notion with other cells, so its page stays though nobody touched it.
- It asks nothing, so it runs in a scheduled run too. It writes only `@text_waits`, so that lines nobody was asked about are asked about at the next attended catch-up, and `@text_kept`.

**What a person sees:**

| When | English | Spanish |
|---|---|---|
| The question | `You added text to 2 documents that are already in your brain:` | «Agregaste texto a 2 documentos que ya están en tu cerebro:» |
| One line for each | `a) Atlas brief, 3 lines: "The launch moves to March…"` | «a) Resumen de Atlas, 3 líneas: «El lanzamiento pasa a marzo…»» |
| Its last line | `Shall I take it in? (yes / no / which ones) With "no" it stays in your Notion and I won't ask about it again.` | «¿Lo tomo? (sí / no / cuáles) Con «no» se queda en tu Notion y no te vuelvo a preguntar por él.» |
| Other lines differ too, only under a question about that page | `Atlas brief also differs from your brain in other lines. To bring in the whole page as it is, say "take in this document".` | «Resumen de Atlas también es distinto de tu cerebro en otras líneas. Para traer la página entera como está, di «guarda este documento en el cerebro».» |
| After a yes | `Taken in: the text you added to Atlas brief.` | «Entró el texto que agregaste a Resumen de Atlas.» |
| After a no | `It stays only in your Notion: Hiring plan.` | «Se queda solo en tu Notion: Plan de contratación.» |
| The list is another | `I took nothing in this time: that list isn't the one that waits now. What an earlier answer took in is already in your brain. This is the list now:` | «Esta vez no tomé nada: esa lista ya no es la que espera. Lo que tomó una respuesta anterior ya está en tu cerebro. Esta es la lista ahora:» |
| The same, and nothing waits | `I took nothing in this time: nothing of that list waits any more. What an earlier answer took in is already in your brain.` | «Esta vez no tomé nada: de esa lista ya no espera nada. Lo que tomó una respuesta anterior ya está en tu cerebro.» |
| A page that isn't text | `I can't compare Atlas brief: it holds a table, an image, a file, a bookmark or another block that isn't text.` | «No puedo comparar Resumen de Atlas: tiene una tabla, una imagen, un archivo, un marcador u otro bloque que no es texto.» |
| A page with parts that differ | `I can't tell what is new in Atlas brief: parts of its text are different there.` | «No puedo saber qué hay de nuevo en Resumen de Atlas: partes de su texto son distintas ahí.» |
| A page written with the user's lines | `I updated Atlas brief in Notion, and the lines you wrote there stayed.` | «Actualicé Resumen de Atlas en Notion, y las líneas que escribiste ahí se quedaron.» |
| One of them reworded a line of the brain's | `You had reworded this one, so it now stands beside the brain's: "The launch is in May"` | «Esta la habías cambiado, así que ahora está junto a la del cerebro: «El lanzamiento es en mayo»» |
| The heading at the end of a page | `Lines you wrote here` | «Líneas que escribiste aquí» |
| A page that stays | `I didn't update the text of Atlas brief in Notion: something you put there would be lost. The new text is in your brain.` | «No actualicé el texto de Resumen de Atlas en Notion: se perdería algo que pusiste ahí. El texto nuevo está en tu cerebro.» |

A heading `Lines you wrote here` on a page is the program's, never an added line.

The sentence about the whole page is given only for a `promoted` or `workflow` Document: "take in this document" does nothing for the others.

**Its tests.** Random pages and random edits, with Notion's own changes on top: every line typed in a place where the brain's lines are whole is offered once, and nothing else is. After any order of edits, answers and new texts of the brain, every line a person typed is still on the page, or the person replaced it. No line of the brain's leaves its body. On a page with random lines, blocks and marks, `replace` comes only when nothing was put there, and a text written back holds each typed line as often as it was typed. Named cases: three documents in one question, a no and then a later addition, each `origin`, a page with a table, nobody there, a list that changed before the yes, a cut at every write, and each reason to stay.
