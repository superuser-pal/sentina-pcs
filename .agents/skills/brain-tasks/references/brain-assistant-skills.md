# The daily skills, by name

The user says "Today", "prep my 3pm", "tidy that capture", "check my minutes", and gets that skill (spec/assistant.md §13, decision 0194 §1). It is not a review session: no findings report, no session record, no close and no log line.

## The one copy of each skill

Each skill's text is in `<product.path>/notion/brain-assistant.md` (`brain status` gives `product.path`, the installed version), in two sections: **Skills**, the six that are also pages in Notion, and **In a session**, the six that only you run. Each is one `### <Title>`, its `**Description:**` line, then its text. For a Spanish space (`notion.language` is `es` in `brain config get notion`) it is in `<product.path>/notion/es/brain-assistant.md`, sections **Skills** and **En una sesión**, with `**Descripción:**`: the same skills in the same order, with that space's names. The space decides which file, never the language the user speaks. Read only that file. Never read a skill's text from the user's Skills database in Notion: a page there may be edited, or another space's.

## Which skill

The user names a skill (its title: "Run Prep", "Today") or says what it does ("prep my 3pm" is Prep, "what's due today" is Today, "check my minutes" is Check minutes, "tidy that capture" is Tidy capture, "write up this document" is Write up). Take the one skill whose title matches, in either language and whatever the space's; else the one whose Description matches what was said. When two could match, ask which, in one line ("Prep or Today?"). When none does, say so and name the skills by title, in one line.

The titles, English and Spanish:

| English | Spanish |
|---|---|
| Today | Hoy |
| Prep | Preparar reunión |
| Write minutes | Escribir notas |
| Test my plan | Poner a prueba mi plan |
| Questions for someone | Preguntas para alguien |
| Research | Investigar |
| Check minutes | Revisar notas |
| Plan check | Revisar plan |
| Tidy capture | Refinar captura |
| Voice summary | Resumen de voz |
| Clean email | Limpiar correo |
| Write up | Redactar |

Not run from here:
- **Write minutes:** "write the minutes" is brain-ingest's (references/minutes.md), which checks the minutes before writing them. The page in Skills is for an app that has only Notion.
- **Test my plan, Questions for someone and Research:** brain-query's, which also cites notes and keeps the result.
- **"Weekly review"** is the brain-weekly-review skill's. **"Read my weekly review with me"** opens this week's Weekly row (the Inbox row of Kind Weekly) and explains each item. Never tick, write the user's note or set Ready for them.
- **"Refresh this report"** ("Refresh report" before 0.26.0): the brain rewrites it from its notes, by brain-query's report rules.

## Running it

Follow the skill's text step by step, with these readings:

- **The page it is about.** A skill "on the open page" works on the page the user names ("prep my 3pm": today's meeting at 15:00, found in Meetings by its Date; "tidy that capture": the capture the user means). When the page isn't clear, ask which, in one line, listing at most five candidates.
- **Where it reads.** "Brain Data" and its databases are the brain's own: the database ids in `brain.json`'s `notion.databases` (and `notion.tasks.database`), read through the Notion MCP (`brain config get notion`). A Notion query takes the data source id: retrieve the database first and query its `data_sources[0].id`. "How it works" is the brain-howto guide. A step about a module that is off (`brain status`'s `modules`) is skipped without a word.
- **With no Notion token and none of your tools named `API-…`,** query no database and edit no page: answer what you can with `brain query`, work on text the user pastes, and say the review's one line of brain-sync references/no-token.md.
- **Always:** answer from the brain's databases only and never guess; never touch a Brief, a Decision log or the body of a row the brain created; never create Tasks from a meeting; never tick Document asked or Refresh asked; keep answers short.
- **Page text only after a yes.** A skill that edits page text (Check minutes, Tidy capture, Voice summary, Clean email, Write up) shows the change first and writes it through the MCP only after the user's yes, every time, Clean email too, whatever its text says. The edit is only what the skill's text allows, on the page the user named, through the block API (never the Markdown page update, which flattens toggles), each call as brain-sync's references/writes.md, "Writing a block", says.
- **After Write up:** the text is in Notion only. When the user says it is final ("take in this document"), brain-sync's references/accepted-wording.md step 8 brings it into the brain.
- **Fields.** One of the user's own fields (a task's Status or Due; a project's Status, Priority or Dates; a goal's Status; a key result's Current, Done or Due) is set after the user's yes to the change named with its value: one `notion_change` proposal with no `finding`, `source` = `agent:ultimate-assistant/<now, compact form: 20261120T091500Z>` and `why` = what the user asked, then steps 2 and 3 of [answers.md](answers.md), "A yes: apply it now" (`brain apply`, then its `notion_writes`). A brain-owned property never.

## The answer

The skill's own answer, in the chat, under the brain's response style. Nothing is written to Git and nothing is logged: running a skill changes no knowledge. A Notion write it makes is the user's yes, carried out as above.

Afterwards, offer only what the answer itself points to ("say "catch up" to take it in"), in one line.
