# Writing render's items through the MCP (SKILL.md Push step 10)

The cases of step 10 beyond a plain `create` or `update`: what to do with each item that has one of these keys or states. Step 10's other rules in SKILL.md (parallel writes, the one read-back, final content, `pending_relations`) apply to all of them.

**In a Spanish space** (`notion.language` is `es`), the names here are the English ones: every query and write takes the space's own, from `names` in `brain sync properties` (for Tasks, the mapped ones).

- **`template` on a project `create`** (decision 0068): the page comes from the space's default Projects template: its tabs, then its Project brief and Decision log toggles, and no My notes (a template from before 0.19.0 has views, a Brief toggle and My notes). List the Projects data source's templates once per run (`GET /v1/data_sources/{id}/templates`). With a default template, create the page with `"template": { "type": "default" }` and the item's `properties`, and no children: the template supplies the page. Then re-read its blocks a few times, over about 30 seconds, until the "Project brief" (or, from a template before 0.19.0, "Brief") and "Decision log" toggle headings are there, then write `sections`. Never append toggles to a page you just created from the template; if they don't appear, see `sections` below. With **no default template**, create nothing for that project, record nothing for it, and ask the user to create it with **New project** in Notion and put the note's id in its Brain ID; notes that relate to it are written without that relation this run. Status is the user's: the report names each new project so they can set it.
- **A Factory's `create`** (decision 0113; `type: factory`, `database: factories`): first look its Brain ID up in the Factories database, the trash too. A hit is its page: record it and write its properties there. Otherwise, as a project, list the Factories data source's templates, create with `"template": { "type": "default" }` and the item's `properties`, and re-read the blocks until the **Overview** toggle heading is there. With **no default template**, create the page with the properties and append an empty **Overview** toggle heading, and say in the report that the Factories template isn't the default yet (`<product.path>/notion/modules/factories.md`). Its `body` and `sections` are `null`: the overview is brain-workflow's references/overview.md. Never write a Factory's Workflow (but at setup and at the end, after the user's yes), Domain or Tasks. A write that fails because its page is in the trash is reported, and nothing is created in its place.
- **`action: trash`** (a draft page from before 0.9.1, `--unpublish-drafts` only, decision 0071): move `page_id` to Notion's trash (update the page with `in_trash: true`; `archived: true` on API versions before 2025-09). Nothing else. Record it like any other write.
- **Documents · Origin missing** (decision 0071): when the Documents data source has no **Origin** property, leave Origin out of the write and out of the `published` you pass to `sync record`, and say in the report: "Documents has no Origin yet: run notion/migrations/0018-concepts-become-documents.md or 0019-reports-move-to-documents.md (either adds it)". Write the rest of the item as usual; the first render after the migration sends Origin (spec/cli.md §5.14.4).
- **Inbox · Date missing** (before migration 0036): leave Date out of the write; nothing else changes, and nothing is said. It is on a `create` only: never write it later.
- **`body` on Inbox items** (a source's digest): the brain-ingest skill's references/notion.md, "Inbox bodies". **A report's `body`** (on its Documents row, also on a refreshed report's `update`): the same file, "Report bodies". Never write a capture's or an Ask row's page body; render never gives one.
- **`sections` (projects and Areas):** record the page's properties without the item's `@content` (`sync publish` has done so when it wrote them), then "How to write a section" below. The command finds the toggles by the space's names, or "Brief" (their name before 0.19.0), adds them where a page may have them, and never renames one. On a page you just created from the template, wait for its toggles first (above); if they don't come, `brain sync brief <id> --failed TEMPLATE_NOT_APPLIED`.
- **A section that can't be written** (spec/cli.md §5.14.4): the command records it, and the next renders don't send it until the brief changes; `brain status` names the page with its fix. **"Write the brief again"**, once the user fixed the page: `brain sync brief <note id>`.
- **`"mode"` on a property:** `"add"` adds pages and keeps the existing ones. `"if_empty"` writes only to an empty property: read the property first, and leave it as it is when it holds anything. It is on Meeting and Inbox relations, and on an Inbox row's **Kind**, so a Kind the user chose stands (decision 0048). Never write a meeting's Name, Date or body (0007).
- **`"expect"` on a property** (an Area that replaces another, a relation of a map that stopped halfway): read the property first, just before you write it, and write only when it holds exactly those pages, in any order (`[]`: only when it is empty). It holds the new value already: record it, with nothing to write. Otherwise the user changed it: leave it, take it out of the `published` you record, and name it in the report as their edit.

## After the program made a page

`sync publish` writes the page and its record, and nothing else. For each new page (`action` `create`) of a Document or report it answers `written`, do what follows a page you write yourself (a Weekly row's page needs none of it):

- **A report that answers an Ask row** (the pages of **Asked in** in its item of the render file, by the space's name for it): set each of those rows' Brain Status to Done through the MCP, by the space's own names (`names` in `brain sync properties`). An Ask row left open is taken for a new question, and gets a second report.
- **A request to keep something as a document:** untick Document asked on its row or task, as the step that sent you here says.
- **A file that belongs on the page** (a workflow's binary artifact): attach it to `page_id`. The page then no longer is as the program read it, so read it back once and record it with the new `@notion_body` (accepted-wording.md step 6), else the next pull takes the file for an edit of the user's.
- **`kept` names Origin as `ABSENT`:** say "Documents has no Origin yet", with its fix ("Documents · Origin missing", above).
- **`marks_differ`** (on an item, or on an entry of `settled`, a pull's too): say "All the text of <title> is in Notion; its look may differ a little."
- **The link** you give the user is `https://www.notion.so/<page_id without dashes>`. Then the log line, the commit and the report of the step that sent you here, as for a page you write.

## A new page the program didn't make

With a token, `sync publish` makes the page of a new Document or report, and a week's new row, with its whole text, and reads it back. When it doesn't, the text is whole in the brain. Never make or complete that page by hand: that would be the second page, or half a text. Do what its `reason` says, and tell the user in one line, with the title (`new_texts` gives no `code` or `fields`: leave those words out):

| `reason` | Do | Say |
|---|---|---|
| `RENDER_AGAIN` | render again (`sync render --changed --plan plan.json`) and publish that render, once | nothing, when it is then made |
| `WITHHELD` | nothing | "<title> isn't in Notion: it rests on something you left out, or keep on this computer." |
| `PUBLISH_ASK` (a scheduled run) | nothing: the next session publishes it | the pages that wait, counted |
| `TEXT_TOO_LONG` | nothing | "<title> isn't in Notion: it is too long to send. It is whole in your brain." |
| `TEXT_REFUSED` | nothing | "<title> isn't in Notion: Notion didn't take it. It is whole in your brain." |
| `BODY_NOT_WHOLE` | nothing on the page | "I couldn't find the whole text of <title> on its page in Notion. The page may be whole, or part may be missing: have a look. All of the text is in your brain. If part is missing, copy anything you typed on that page, delete it in Notion and say "publish <title> again". The new page has only the brain's text." |
| `FOUND` (`fields`: what is different) | nothing on the page | "<title> already has a page in Notion, but its <fields> there isn't what your brain has: it may have been renamed. I changed nothing and made no second page. Put it back as <the brain's value> and the next publish takes that page, or delete it and say "publish <title> again"." |
| `DUPLICATE_PAGES` | nothing | "There are two pages or more for <title> in Notion, so I wrote nothing. Delete the ones you don't want, and the next publish takes the one that stays." |
| `REFUSED` (`code`) | nothing: the next publish tries again | "<title> isn't in Notion: Notion refused it (<code>). It is whole in your brain." |
| `GONE` | nothing | "The page <title> is in Notion's trash, so I didn't make another. Restore it there, or say "publish <title> again" for a new one. The new page has only the brain's text, not what you typed on the old one." |
| `UNSETTLED`, `NO_ANSWER`, `SERVER_ERROR`, `CONFLICT`, `NOT_READ_BACK`, `NOT_READ` | nothing: the next publish looks for the page before it sends anything | "I don't know yet whether <title> reached Notion. The next catch-up looks." |

**A week's row** has the same table, with "your review of <week>" for the title, and one difference: on `BODY_NOT_WHOLE`, don't ask for the row to be deleted. The next pull links it (`LINK_WAITING` until its `sync apply`), then `brain sync brief <the report's id>` adds the lines that are missing and keeps the user's. Until it answers `written`, the review isn't published: "Your review of <week> is in Notion with part of its text. The next catch-up completes it; all of it is in your brain, at <path>."

**"Publish <title> again"**, «publica otra vez <título>», once the page is in the trash: publish a new render with `brain sync publish --render <file> --again <note id>`. Only at the user's words, never by yourself. A page still in Notion isn't made again: say so.

## How to write a section

(0191 §4) What the user wrote in a brief stays: the page is read first, and only the brain's own changed lines are written, by `brain sync brief <id>`, one note at a time. A Weekly row whose item has `by_line` is written the same way, with its report's id. Never list, delete or append a section's blocks by your own reckoning, never use the Markdown page update, and never record a brief's `@content` yourself: the command does.

**With `notion_token.path` `program` that one command does it all,** in a session and in a scheduled run: it reads the page, makes the edits, reads it again and records it. Use none of your Notion tools on that page. **With `agent` and the local connection** (tools named `API-…`) you make the edits it gives. **With `agent` and the hosted connection** nobody can: "A brief or a week's row with no token", below.

1. **Run** `brain sync brief <id>`. It answers with a `state`:
   - `read` (`agent` only): `API-get-block-children` of each `block` it names (`page_size` 100, with its `start_cursor` when given), side by side. Save each reply as it came as `blocks.<block>.<n>.json` in one new folder, then run it again, with the same options, and `--page <folder>`. In a scheduled Claude Code run the product saves them: `--page <run_folder>/notion/replies`, and copy none. Again until it says something else.
   - `write` (`agent` only): make its `edits` in their order, exactly as given. `append`: `API-patch-block-children` on `block` with `children` and, when `after` isn't `null`, `after` (a connection on API version 2026-03-11 takes `position: { "type": "after_block", "after_block": { "id": <after> } }` instead). `update`: "Writing a block" below; with no way to update, append a block of that `type` and `rich_text` right after it, then delete it, never when `holds_blocks` is true. `delete`: `API-delete-a-block`. Then run the command again, on a new read.
   - `written`: done. `failed`: it recorded why; write nothing more on that page.
   - `stopped` (`program` only): its message says why. Nothing of the user's changed, the text isn't recorded as written, and the same command goes on from there. Never finish it by hand. `BUSY`, `CHANGING` or `NO_ANSWER`: in a session, run it once more at the end of the publish. Still `stopped`, or `RECENT` or `REFUSED`: name the page in one line, "The brief of <title> isn't up to date in Notion yet: <why>. The next publish goes on with it."
   - `waits`: a scheduled run with `publish: ask`. Nothing was written: count it.
   - `asks`: the brain's lines are done and the user changed the brief. **In a session, ask once,** at the end, showing every line of its `question` (`yours`, `removed`, `instead`): `You changed the brief of <title>: you wrote "…", took out "…"; for the line you changed, the brain now says "…". 1. Keep yours (recommended). 2. Put the brain's text back. 3. Take it into the brain, and keep yours.` Then `brain sync brief <id> --answer yours|brain --question <asked>`, with the `asked` it gave (with `program` that call writes the answer too); when it asks again, the page changed since: show the new question. For 3, take their text in as a note first (brain-ingest), then `yours`. **Unattended,** ask nothing and answer nothing: count it under Needs you.
2. **When it doesn't move on** (`agent` only; the program records it itself): an edit Notion refused, or the same edits given twice: `brain sync brief <id> --failed WRITE_REFUSED --code <Notion's code>`. The same block asked for twice after you read it: leave the page and name it.
   A Weekly row takes no `--failed` and has no `asks`: leave it and name it; it comes back at the next publish.
3. **"Put my brief back"**, «devuelve mi resumen» (undo what the brain wrote there): `brain sync brief <id> --back`, then with `agent` as above, with `--back`, until `put_back`; give its message whole, with what was left out and what isn't back.

## A brief or a week's row with no token

When `notion_token.path` is `agent` and your Notion tools are the hosted connection's (not named `API-…`), a brief, and the new text of a week's row that is already in Notion, can't be written: that connection has no tool for one line, and replacing the page would take out what the user typed. Don't start `brain sync brief`, don't try another tool, and never record the item's `@content`: the text stays due. Say once for the whole request, whatever the number of pages:

- **Briefs:** "The briefs in Notion weren't updated: that needs a Notion token, which this brain doesn't have. The new text is in your brain. To add a token, say "set up my Notion token"."
  «Los resúmenes de Notion no se actualizaron: para eso hace falta un token de Notion, y este cerebro no tiene ninguno. El texto nuevo está en tu cerebro. Para añadirlo, di «configura mi token de Notion».»
- **A week's row that is there** (the report has a `notion`): "The row Week of <D Mon YYYY> in Notion wasn't changed: that needs a Notion token, which this brain doesn't have. The new report is in your brain, at <path>. To add a token, say "set up my Notion token"."
  «La fila de esa semana (Semana del <día y mes>) en Notion no cambió: para eso hace falta un token de Notion, y este cerebro no tiene ninguno. El reporte nuevo está en tu cerebro, en <ruta>. Para añadirlo, di «configura mi token de Notion».»

- **A week's row that isn't there yet:** "Your review is in your brain, at <path>. It isn't in Notion: that needs a Notion token, which this brain doesn't have. To add one, say "set up my Notion token"."
  «Tu revisión está en tu cerebro, en <ruta>. No está en Notion: para eso hace falta un token de Notion, y este cerebro no tiene ninguno. Para añadirlo, di «configura mi token de Notion».»

Leave out the last sentence after a no, and give another reason for a token that can't be used, as [no-token.md](no-token.md) says. When the request left out more than this, say its one line in place of these.

## Writing a block

Every write of a page body, a template's block or a heading that is left to you. With a token the program writes the briefs, the text of a week's row, and the page of a new Document, report or week's row (0199).
- **The update tool's body shape.** The local MCP's `API-update-a-block` nests the body under a `type` field, and Notion answers 400. Rename a heading or rewrite a block's text with a direct `PATCH /v1/blocks/{id}` whose body names the block's type (`{ "heading_2": { "rich_text": [ … ] } }`), with the `annotations` you read sent back.
- **Its `archived` defaults to true.** A call through that tool without `archived: false` moves the block to the trash. Send `archived: false`, or use the direct `PATCH`, and read the block back: a trashed block reads `in_trash: true`.
- **Two databases of one name** (a test space, a template copy): take the one under the top page that holds Brain Data; with two there, stop and ask.
