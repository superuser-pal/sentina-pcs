---
name: brain-connect-notion
description: Set up, change or check the user's Notion space. "connect the brain to Notion", "which modules do I have?", "turn on documents", "make a database for …", "connect my Reading list database", "others can edit my Notion space", "give me the text for ChatGPT" (or Claude), "can I use my brain from my phone?" (or the app's ordinary chat); "add a property to Projects", "add an option to Kind", "change the Notion space", "make me a Space for my courses" («hazme un espacio para mis cursos»), "undo the Space Courses", "finish the Space Courses", "hide Plan from my menu" («oculta Plan del menú»), "put Projects first in the menu"; "check my Notion space", "is my Notion set up right"; "apply the Notion migrations" («aplica las actualizaciones de Notion»), "run migration 0006", "continue Notion migration 0034" or "undo" one; "take my brain back to 0.25.0" («lleva mi cerebro de vuelta a la 0.25.0»).
---

# The brain and the user's Notion space

Pick the reference from the request and follow it. Read only that one, and the ones it names.

| The request | Read |
|---|---|
| anything here, and this session has no Notion tools | [agent-access.md](references/agent-access.md), for the agent they use; then stop |
| connect the brain, a database that isn't configured, a module on, off or listed, who can edit the space | [connect.md](references/connect.md); [modules.md](references/modules.md) where it says so; in a Spanish space also [spanish-space.md](references/spanish-space.md) |
| a database, a tracker or a "space" of the user's own, or a row in one | [databases.md](references/databases.md) |
| the text for Claude or ChatGPT, the brain from a phone or an ordinary chat, or Tasks changed once a guide exists | [apps.md](references/apps.md); in Spanish with [apps-es.md](references/apps-es.md) |
| apply, run, continue or undo a Notion migration | [migrate.md](references/migrate.md) |
| "take my brain back to 0.25.0" («lleva mi cerebro de vuelta a la 0.25.0») | [migration-record.md](references/migration-record.md), "Back to 0.25.0" |
| is the space set up right, or an edit of its structure made in Notion | [check.md](references/check.md) |
| hide, show, move or add a Space in the menu | [menu.md](references/menu.md). Never delete one: the row is the page |
| a new Space: a page of views of what they already have; finish or undo one | [new-space.md](references/new-space.md) |
| add a property, an option or a view | below |

Run CLI commands as `brain <command> --brain <brain> --json`. If `brain` isn't found by its name, run its launcher by its full path: `~/Library/Application Support/sentina-pcs/bin/brain` on macOS, `%LOCALAPPDATA%\sentina-pcs\bin\brain.cmd` on Windows. Before writing, read `.agents/write-path.md`.

**Where the Notion files are.** The checklist, the build prompts, each module's steps, the migrations and the space design install with the CLI, under the folder that `brain status --json` reports as `product.path`. Every `notion/…` and `docs/notion-space-design.md` path in this skill is under it. Read them there, and give the user the full path (`<product.path>/notion/modules/documents.md`), never a bare `notion/…` they can't find. A newer release's migration isn't there until it is installed.

## A property, an option or a view they want

The product's own structure is never edited in Notion first: only a release of the product changes it. What the user adds to their own space (a database, a view, a property) is theirs: the brain neither reads nor writes it, and it is not drift.

1. **A view, or a template:** by [databases.md](references/databases.md), "The smallest structure first", after their yes.
2. **A property:** you add one only to a database of theirs whose line says that the brain may write, by the same table. To one of the product's, you add none: tell them how (+ at the end of the table's header). It stays theirs.
3. **An option:** by hand, always theirs to add: property → Edit property → Add an option. Never delete and make one again: two can share an internal id, and deleting one deletes both.
4. **They want the brain to use it,** or to retype or remove one that the product has (`docs/notion-space-design.md` §3): only a release does that. Say so, and change nothing. They may rename a property of the product in Notion: [check.md](references/check.md) then stores its new name.
