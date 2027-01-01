# No Notion token, on Notion's hosted connection

Read when `brain status`'s `notion_token.path` is `agent` and none of your Notion tools is named `API-…`. That connection can't read a database whole or change one line of a page, so nobody can pull, publish or write a brief here (decision 0199 §4, spec/cli/notion-token.md §5.57.7). With `API-…` tools, leave this file: you do the work by hand ([by-hand.md](by-hand.md)) and say none of its lines.

**For the whole request, don't** pull, read the Inbox, the meetings, Tasks, Projects, Areas or a connected Notion database's marked rows, write minutes on a page, make a meeting file a row, make a snapshot or a plan, render, ask whether to publish, write a page, a brief or a week's row, or record one. Try no other tool for it.

**Do the rest:** the drop folder, the linked repos, a file or text the user gives, a review of what the brain holds, the notes and their commits, the decisions waiting. With `settings.publish` `auto`, or the user's yes, also make the tasks `brain sync sends --start` gives out (brain-ingest references/notion.md, "Tasks"; one with `look` waits). Setup's first publication works there too (`brain sync render --first`).

## The one line

Say it once, at the end, whatever the request left out: the first row that fits, never two. A document kept in full on its own has its own words (brain-ingest references/notion.md, "\"Keep this in full\" with no token"), and so have a brief or a week's row ([writes.md](writes.md), "A brief or a week's row with no token").

| The request | Say |
|---|---|
| "catch up", "sync with Notion", "pull my Notion edits" | "I couldn't read your Notion or publish your notes there: that needs a Notion token, which this brain doesn't have. Your notes are safe on this computer. To add it, say "set up my Notion token"." · «No pude leer tu Notion ni publicar tus notas en él: para eso hace falta un token de Notion, y este cerebro no tiene ninguno. Tus notas están a salvo en este equipo. Para añadirlo, di «configura mi token de Notion».» |
| "weekly review" | "This review covers only what is in your brain, and it is there, at <path>. I couldn't read your Notion or update the week's row: that needs a Notion token, which this brain doesn't have. To add it, say "set up my Notion token"." · «Esta revisión solo cubre lo que hay en tu cerebro, y está ahí, en <ruta>. No pude leer tu Notion ni actualizar la fila de la semana: para eso hace falta un token de Notion, y este cerebro no tiene ninguno. Para añadirlo, di «configura mi token de Notion».» |
| Take in what is Ready or marked in Notion: the meetings, the Inbox, a connected database | "I couldn't read what you marked for the brain in your Notion: that needs a Notion token, which this brain doesn't have. I can take in a file you give me or text you paste here. To add the token, say "set up my Notion token"." · «No pude leer lo que marcaste para el cerebro en tu Notion: para eso hace falta un token de Notion, y este cerebro no tiene ninguno. Sí puedo procesar un archivo que me des o un texto que pegues aquí. Para añadir el token, di «configura mi token de Notion».» |
| "Write the minutes for …", or a meeting file | "I couldn't add the meeting or its minutes to your Notion: that needs a Notion token, which this brain doesn't have. Give me the file or paste the text here, and I can take it in as a document. To add the token, say "set up my Notion token"." · «No pude añadir la reunión ni sus notas a tu Notion: para eso hace falta un token de Notion, y este cerebro no tiene ninguno. Dame el archivo o pega el texto aquí, y lo proceso como documento. Para añadir el token, di «configura mi token de Notion».» |
| Keep a changed or shortened version of a document (brain-ingest references/checked.md), once you showed its text in the chat | "I couldn't put the changed version in your Inbox for you to check: that needs a Notion token, which this brain doesn't have. Paste it here as you want it, and I can take it in. To add the token, say "set up my Notion token"." · «No pude poner la versión cambiada en tu Bandeja de entrada para que la revises: para eso hace falta un token de Notion, y este cerebro no tiene ninguno. Pégala aquí como la quieras, y la proceso. Para añadir el token, di «configura mi token de Notion».» |
| Keep something for the brain: an idea, a note, a link, findings | the capture is made, then: "It is in your Inbox in Notion, not in your brain yet: reading it there needs a Notion token, which this brain doesn't have. Paste it here in a session with your brain, and I can take it in. To add the token, say "set up my Notion token"." · «Está en tu Bandeja de entrada de Notion, todavía no en tu cerebro: para leerlo ahí hace falta un token de Notion, y este cerebro no tiene ninguno. Pégalo aquí en una sesión con tu cerebro, y lo proceso. Para añadir el token, di «configura mi token de Notion».» |
| Show again what stayed in Notion (first-list.md), or a tick made there | the first row's line |
| A review of the user's work, "what has no place?", a question about one of the brain's own databases, a daily skill ("today", "prep my 3pm") | "I used only what is in your brain. I couldn't read your Notion: that needs a Notion token, which this brain doesn't have. To add it, say "set up my Notion token"." · «Solo usé lo que hay en tu cerebro. No pude leer tu Notion: para eso hace falta un token de Notion, y este cerebro no tiene ninguno. Para añadirlo, di «configura mi token de Notion».» |
| Anything else that ends in a publication | "Your pages in Notion weren't updated: that needs a Notion token, which this brain doesn't have. The text is in your brain. To add it, say "set up my Notion token"." · «Tus páginas de Notion no se actualizaron: para eso hace falta un token de Notion, y este cerebro no tiene ninguno. El texto está en tu cerebro. Para añadirlo, di «configura mi token de Notion».» |
| A scheduled run, in its report | "Notion wasn't read and no note was published there: this brain has no Notion token." · «No se leyó Notion ni se publicó ninguna nota allí: este cerebro no tiene un token de Notion.» With a token that is there and can't be used, "A scheduled run's reason" below in place of what follows the colon |

- **After a no** (`setup.recorded["notion-token"]` in `brain status` is `declined`), leave out the sentence that says how to add a token. A scheduled run's line has none, so it stays whole. Offer nothing and ask nothing.
- **A token that is there and can't be used,** in a session: give its reason in place of "which this brain doesn't have". `notion_token.refused` is set: "and Notion stopped accepting this brain's" («y Notion dejó de aceptar el de este cerebro»). `state` `missing`: "and this brain's isn't saved on this computer" («y el de este cerebro no está guardado en este equipo»). `state` `unreadable`: "and this computer's password store didn't give this brain's" («y el almacén de contraseñas de este equipo no dio el de este cerebro»), with "Try again in a moment." («Vuelve a intentarlo en un momento.») as the last sentence.
- **A scheduled run's reason,** in its report line and in its outcome line, when a token is there and can't be used:

  | `notion_token` | In place of "this brain has no Notion token" |
  |---|---|
  | `refused` is set | "Notion stopped accepting this brain's token" · «Notion dejó de aceptar el token de este cerebro» |
  | `state` `missing` | "this brain's Notion token isn't saved on this computer" · «el token de Notion de este cerebro no está guardado en este equipo» |
  | `state` `unreadable` | "this computer's password store didn't give this brain's Notion token" · «el almacén de contraseñas de este equipo no dio el token de Notion de este cerebro» |
- **Never say** that nothing waits, that Notion is up to date, or that the next publication or catch-up sends it.

**A note the user keeps on this computer, still shown by a page** (brain-apply references/local-note.md): "<pages> show it, and I can't change them: that needs a Notion token, which this brain doesn't have. Clear it there yourself." · «<páginas> la muestran, y yo no puedo cambiarlas: para eso hace falta un token de Notion, y este cerebro no tiene ninguno. Bórrala tú allí.» It takes the place of "the next publish" and of "Shall I publish now?".

**Text the user excluded, still in Notion** (`old_text_in_notion`): add one line, after a no too, since only they can clear it: "These pages in Notion still show text you excluded, and I can't change them: <titles, as `brain query --read` gives them, or the page's link>. Clear that text there yourself." · «Estas páginas de Notion aún muestran texto que excluiste, y yo no puedo cambiarlas: <…>. Borra tú ese texto allí.»

## The outcome line of a scheduled run

The last line of a run that couldn't read Notion here, word for word: the program reads its first three words in English, in either language, and takes no other word for these runs. `<reason>` is "this brain has no Notion token" («este cerebro no tiene un token de Notion»), or the one of "A scheduled run's reason" above.

| The run | In English | In Spanish |
|---|---|---|
| catch-up, nothing else waited | `Run outcome: nothing. Notion wasn't read: <reason>. No file waited.` | `Run outcome: nothing. No se leyó Notion: <reason>. No había archivos en espera.` |
| catch-up, only meeting files waited | `Run outcome: nothing. Notion wasn't read: <reason>. Meeting files waiting: <n>. Say "catch up" to take them in.` | `Run outcome: nothing. No se leyó Notion: <reason>. Archivos de reuniones en espera: <n>. Di «ponte al día» para procesarlos.` |
| weekly review, nothing new | `Run outcome: nothing. Notion wasn't read: <reason>. Nothing new in the brain.` | `Run outcome: nothing. No se leyó Notion: <reason>. No hay nada nuevo en el cerebro.` |
| weekly review written, no token set up | `Run outcome: complete. <closing>; Notion wasn't read and the row isn't there: <reason>.` | `Run outcome: complete. <closing>; no se leyó Notion y la fila no está ahí: <reason>.` |
| weekly review written, a token that can't be used | `Run outcome: incomplete. <closing>; not published, and Notion wasn't read: <reason>.` | `Run outcome: incomplete. <closing>; no se publicó ni se leyó Notion: <reason>.` |

A catch-up that did anything else ends as brain-catch-up references/unattended.md, step 10, says. Never write `incomplete` in a catch-up: the program takes the word from a weekly review alone, and finds by itself that a catch-up didn't read Notion.

## What the program is told

- **The run's inputs:** `brain inputs list --notion-failed no-token`, in place of `--snapshot`.
- **The week's snapshot:** `brain weekly snapshot --notion-failed no-token`.

The program takes `no-token` only from a brain with no token set up. When the token is there and can't be used, give `login`: a scheduled run then counts it as a failure. Never give either while you have `API-…` tools.
