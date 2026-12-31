Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.25 `brain sync added`: text you add to a document the brain already took in

*(0.26.0; the author's answer of 2026-12-31, "yes, ask me once at the next catch-up", which amends [0062](../../decisions/0062-changes-reach-the-brain-only-when-you-say-so.md). Contract written before the code. **(O5)** waits for the author's answer.)*

```text
brain sync added --input <snapshot>
brain sync added --input <snapshot> --answers <file|->
```

At an attended catch-up the brain notices text the user added to a page of Documents and asks once, for all of them. **Whatever the switch of §5.14.24 says:** nothing comes in before the yes. It has nothing to do with `sync plan`: every hold of §5.14.7 stays as it is, so the text is never written over, asked about or not.

**Which pages (O5).** A Document with `origin` `promoted`, `workflow`, `whole`, `part` or `learned` whose page the brain published. Not a report (What to fix is there for it), not What your brain knows, not a `session` Document, which the brain never reads for an answer, and not a meeting or an Inbox row (0062).
- `sync wording` (§5.14.11) lists them in `watched`, each with its own `since` (its `last_synced`, minus 2 minutes). The agent reads the text only of a page edited after that, once a run, with its `wording` object as in §5.14.7.
- A page with a block that can't be read as text (a table, an image) isn't compared: `unread` names it, and the report does under Check.
- **A page whose text still has the hash of `@notion_body` is unchanged** and gives nothing. With no `@notion_body` there is nothing to compare from: §5.14.7's `NO_BASELINE` stays the only question.

**What counts as added.** The page's lines are compared with the brain's body, both read as §5.14.20 reads lines: by their words and their links, so a list's sign or a bold word is no difference. A run of lines that are only in Notion, where nothing of the brain's is missing, is **added**. Where a line of the brain's is missing at that same place, the text was **changed**: it isn't asked about, since taking it in would mean dropping the brain's line, and deleting isn't a request (0062). `changed` names those pages, and the text says how to bring the whole page in.
- What is inside a "Proposed revision" toggle is no line of the page. A page with one, or with Accepted ticked, follows §5.14.7 alone.
- A note whose text is withheld is left out: the user can't be shown what it would join.

**Asked once.** `notion_published["@asked_text"]` holds one word per line that was answered, yes or no: the first 12 hex digits of the hash of its words and links. **It holds no text.** An added line whose word is there isn't asked about again; one added later is, alone. 0.25.0 keeps the key and never reads it. An unanswered question marks nothing, so it waits for the next session. A run with nobody there reads no page for this and marks nothing. **Limit:** a line typed again with the same words as one refused before isn't asked about.

**The reply:** `{ "list", "text", "items": [ { "letter", "note", "title", "lines", "words" } ], "changed", "unread" }`; `lines` are the added lines and `words` their marks. **`--answers`** is `{ "list": "<id>", "take": ["a"], "leave": ["b"] }`. `list` is the id of what was shown, a hash of the notes and their marks: for another one nothing is written, and the new text is given (`other_list`, exit 1), as `sync take` does. What is in neither list waits. In a scheduled run `--answers` is `NOT_IN_A_JOB`.

**What a yes does,** by whose text the body is (schema §4 reference):

| `origin` | The added text |
|---|---|
| `promoted`, `workflow`: the text is the user's | goes into the brain's body, at the place it has on the page. Every line the brain had stays, also one the user changed or deleted in Notion. `@git_body` becomes the new body's hash. `@notion_body` stays as it was, so while the two texts differ the page is still held and "take in this document" still finds it; once they are equal, §5.14.7's row 8 records both |
| `whole`, `part`, `learned`: the text is a source's, or the brain's | the body stays as it is, byte for byte. `items` has `"as": "input"`: the catch-up takes the lines in as an input of its own, the user's note on that Document (`kind: note`, linked to it), with its parts asked as any input's |

Its log line is `text-added <ref-id> lines=<n>`, or `text-left`. "Take in this document" stays, for the whole page.

**What a person sees:**

| When | English | Spanish |
|---|---|---|
| The question | `You added text to 2 documents that are already in your brain:` | «Agregaste texto a 2 documentos que ya están en tu cerebro:» |
| One line for each | `a) Atlas brief, 3 lines: "The launch moves to March…"` | «a) Resumen de Atlas, 3 líneas: «El lanzamiento pasa a marzo…»» |
| Its last line | `Shall I take it in? (yes / no / which ones) With "no" it stays in your Notion and I won't ask about it again.` | «¿Lo tomo? (sí / no / cuáles) Con «no» se queda en tu Notion y no te vuelvo a preguntar por él.» |
| Text changed or deleted there too | `In Atlas brief you also changed or deleted text. That stays only in your Notion. To bring in the whole page as it is, say "take in this document".` | «En Resumen de Atlas también cambiaste o borraste texto. Eso se queda solo en tu Notion. Para traer la página entera como está, di «guarda este documento en el cerebro».» |
| After a yes | `Taken in: the text you added to Atlas brief.` | «Entró el texto que agregaste a Resumen de Atlas.» |
| After a no | `It stays only in your Notion: Hiring plan.` | «Se queda solo en tu Notion: Plan de contratación.» |
| The list is another | `Those documents have changed since you saw the list, so I took nothing in. This is the list now:` | «Esos documentos cambiaron desde que viste la lista, así que no tomé nada. Esta es la lista ahora:» |
| A page that can't be read | `I can't compare Atlas brief: it holds a table or an image.` | «No puedo comparar Resumen de Atlas: tiene una tabla o una imagen.» |

**Its tests.** The `Person` of `tests/notion-page.ts` types, retypes, moves, copies and deletes lines on a Document's page from a seed. After each catch-up: every line of the person's is on the page; a line is in the brain only after a yes to a list that showed it; no line of the brain's is gone from its body; a line answered no isn't shown again; every other added line was shown once and waits. Named cases: three documents in one question, a no and then a later addition, each `origin`, a page with a table, nobody there, and a list that changed before the yes.
