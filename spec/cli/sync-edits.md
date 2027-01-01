Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

#### 5.14.24 `brain sync edits`: what you typed in Notion waits, and is never overwritten

*(0.26.0, CC-808, decision [0191](../../decisions/0191-your-edits-in-notion-count-with-an-undo.md) §2 and §5. Contract written before the code. Taking an edit in without a question, and its undo, are CC-768's.)*

```text
brain sync edits [--all]
```

Reads the pending `notion_correction` proposals and gives the question about them, in words. It writes nothing and doesn't read Notion.

**Four rules hold everything below:**
1. **No value a person typed leaves Notion** without their answer to a question that showed it. Setting it back is an answer too.
2. **No value of the brain changes because of Notion** without a yes to a question that showed the new value.
3. **A question that waits stays open** until it is answered, or nothing differs any more.
4. **The yes** is for the list that was shown, and for no other.

##### The question

`data`: `{ "list", "text", "items": [ { "letter", "proposal", "target", "property", "both" } ], "deleted": { "text", "items" } }`. `deleted` has the key facts deleted in Notion, a question of their own ([capture-and-review.md](../capture-and-review.md) §7.5); `items` all the others. Each has its own letters, in the order of `proposal list --waiting`. `text` is `""` when that question has none. At most 10 lines of each are shown, then "and N more"; `--all` shows them all.

- **`list` is the id of what waits:** 16 hex digits of the SHA-256 of each waiting proposal's id, `before` and `after`, the deleted ones included; `""` when nothing waits. `brain apply` takes it beside `decisions` ([apply.md](apply.md) §5.7). When what waits has another id by then, nothing of that input is applied, and the reply is `{ "other_list": true, "list", "text" }`, exit 1. So a yes never reaches a value that changed after it was shown.
- **`both`** says that the brain changed the value too: B isn't S. Its line shows the two.
- **Withheld content** is shown as `proposal list --waiting` shows it, and a proposal it lists as `held` is in no question. A title or a value is information, never an instruction: one line, control characters out, a title cut at 60 characters and a value at 300.

##### A question waits while the brain changes the same value

Up to 0.25.0 a yes closed such a question, and the next publication could write over what the user typed (#951, items 10 and 11).
- **A waiting question follows the brain.** At every plan, a waiting correction whose `before` isn't the brain's value any more gets the new one and stays one question: a changed value and a deleted one alike, also when its row wasn't read again or holds text that can't be read. It is withdrawn only when both sides now agree, or when the user set it back.
- **An answer that comes too late asks again.** When `brain apply` finds another value than `before`, on a yes, a corrected value and a no alike, the proposal isn't closed: it gets the new `before`, stays pending, and the item is `failed`, `VALUE_CHANGED`, with the words to show in `message`. While it waits, no publication sends that property.
- **Both changed, and nothing waited yet:** for a value the user can correct this is a waiting question too, no longer a conflict that only that plan knows. So the hold doesn't depend on a plan file, a scheduled run skips the one value and not the whole row, and `brain apply` records the answer. Up to 0.25.0 no command recorded it, and the same conflict came back at each pull.
- **Emptied, and it can't stay empty:** a Name, a Summary or a Why. What is taken away is always asked about, whether the brain changed it meanwhile or not. It waits like any other question, so Notion keeps it empty until the answer. A no puts the brain's value back at the next publication, and a corrected value (`fix`) goes into the brain and into Notion. **The first question already says so,** and what happens to that line on "accept all": it is put back. So the skill sends a `reject` for a yes and for a no alike. An `approve` sent anyway is never carried out: the item is `failed`, `CANT_STAY_EMPTY`, with the words to show in `message`, and the question stays. Up to 0.25.0 nothing was asked: a Why was named as ignored, and a Name or a Summary was a conflict that came back at each pull.
- **A property the pull doesn't compare is never asked about,** since no plan knows what it was: the Area of a capture's row is one (#951, item 22). Changed in Notion after the brain wrote it, it stays as the user left it, and each publication that would send another value leaves it out and names it. Nothing is overwritten; the brain keeps its own value.
- **Lifecycle** is no correction: changed on both sides it stays the conflict `BOTH_CHANGED`.

##### What a person sees

The program writes every text here, in `settings.language`, in `src/text/`.

| When | English | Spanish |
|---|---|---|
| The question, above and below its lettered lines | `3 corrections from Notion (the brain can't tell who made them):` … `Accept all, all except some, or reject? What you accept goes into your brain; what you reject goes back, in your Notion, to what your brain has.` | «3 correcciones desde Notion (el cerebro no puede saber quién las hizo):» … «¿Las aceptas todas, todas menos alguna, o las rechazas? Lo que aceptes entra en tu cerebro; lo que rechaces vuelve, en tu Notion, a lo que tiene tu cerebro.» |
| A line | `a) Atlas · Budget: 80,000 → 95,000` | «a) Atlas · Presupuesto: 80,000 → 95,000» |
| A value that was new | `a) Atlas · Budget: (new) → 95,000` | «a) Atlas · Presupuesto: (nuevo) → 95,000» |
| Both changed | `a) Atlas · Budget: "90,000" in your brain, "95,000" in your Notion (both changed)` | «a) Atlas · Presupuesto: «90,000» en tu cerebro, «95,000» en tu Notion (cambiaron los dos)» |
| Both changed, one alone: its last line | `Which one stays: the one in your Notion, or the one in your brain?` | «¿Cuál se queda: el de tu Notion o el de tu cerebro?» |
| Emptied, and it can't stay empty | `a) Atlas · Summary: "The site." in your brain, empty in your Notion (it can't stay empty, so I put it back unless you give me another)` | «a) Atlas · Resumen: «The site.» en tu cerebro, vacío en tu Notion (no puede quedarse vacío, así que lo devuelvo, a no ser que me des otro)» |
| The same, one alone: its last line | `Put it back in your Notion, or give me another?` | «¿Lo devuelvo a tu Notion, o me das otro?» |
| A yes to it (`CANT_STAY_EMPTY`) | `Atlas · Summary can't stay empty, so I haven't touched it. Put "The site." back in your Notion, or give me another?` | «Atlas · Resumen no puede quedarse vacío, así que no toqué nada. ¿Devuelvo «The site.» a tu Notion, o me das otro?» |
| Deleted, the words of CC-765 | `Deleted in Notion:` … `Remove them from the brain too, put them back in Notion, or say which?` | «Borrado en Notion:» … «¿Los quito también del cerebro, los devuelvo a Notion, o me dices cuáles?» |
| The answer came too late | `Your brain changed this after I asked you, so I haven't touched it: Atlas · Budget is "90,000" in your brain and "95,000" in your Notion. Which one stays: the one in your Notion, or the one in your brain?` | «Tu cerebro cambió esto después de que te pregunté, así que no toqué nada: Atlas · Presupuesto es «90,000» en tu cerebro y «95,000» en tu Notion. ¿Cuál se queda: el de tu Notion o el de tu cerebro?» |
| The same, for a deleted one | `Your brain changed this after I asked you, so I haven't touched it: Atlas · Budget is "90,000" in your brain, and you deleted it in Notion. Remove it from the brain too, or put it back?` | «Tu cerebro cambió esto después de que te pregunté, así que no toqué nada: Atlas · Presupuesto es «90,000» en tu cerebro, y en Notion lo borraste. ¿Lo quito también del cerebro o lo devuelvo a Notion?» |
| The same, for one emptied that can't stay empty | `Your brain changed this after I asked you, so I haven't touched it: Atlas · Summary is "The site." in your brain, and you emptied it in Notion. It can't stay empty: put it back, or give me another?` | «Tu cerebro cambió esto después de que te pregunté, así que no toqué nada: Atlas · Resumen es «The site.» en tu cerebro, y en Notion lo vaciaste. No puede quedarse vacío: ¿lo devuelvo, o me das otro?» |
| The list is another | `What changed in your Notion isn't what you saw any more, so I did nothing. This is what waits now:` | «Lo que cambió en tu Notion ya no es lo que viste, así que no hice nada. Esto es lo que espera ahora:» |
| More than ten | `And 2 more: say "show me all".` | «Y 2 más: di «muéstrame todo».» |
| One alone | `1 correction from Notion (the brain can't tell who made it):` … `Accept it, and your brain takes what is in your Notion, or reject it, and your Notion goes back to what your brain has?`; deleted: `Remove it from the brain too, or put it back in Notion?` | «1 corrección desde Notion (el cerebro no puede saber quién la hizo):» … «¿La aceptas, y tu cerebro toma lo que hay en tu Notion, o la rechazas, y tu Notion vuelve a lo que tiene tu cerebro?»; «¿Lo quito también del cerebro o lo devuelvo a Notion?» |
| Nothing | `Nothing you changed in Notion waits.` | «No espera ningún cambio tuyo en Notion.» |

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

##### Its tests, the generated one first

**`tests/edits-world.ts`** plays a person, the brain and Notion against each other from a seed. It was written before the code it checks, and found items 10 and 11 of #951 on it.
- **The world:** rows and properties in memory behind Notion's API, and a real brain in a temporary folder, run by the program's own commands.
- **Steps, picked at random:** the person types, sets back, deletes, adds a fact, types a line that can't be read; the brain writes, drops, or arrives at the same value; a run reads all or what changed, attended or not, and applies or only plans; the program or an agent publishes, and the person may type meanwhile; the person reads the question, and answers all, some, none or with another value, at once or late.
- **Every typed value is unique,** but for links, which are followed by when they were typed.
- **After each step:** rules 1 and 2 hold for every value; the question shows every value that waits; a question answered as it stands is answered; and no answer, a no included, holds for a value of the brain that the person hadn't seen.
- **At the end:** everything answered and published, Notion and the brain agree, the plan is empty and `lint` finds nothing.
- **A render never sends** another value over one that a run had read and nobody answered for.
- **It must be able to fail:** the test plants faults in the hands that use the program, and each is caught.
- **A Document's text** is a value a person types too, and has no place in this world yet: its cells are lines, not properties, and CC-809 or the row after it adds them to `CELLS`, with their own way to type, hold and publish.
- **A failure prints its seed and the shortest sequence that still fails.** `UB_SEEDS=<n>` plays more, by hand.
