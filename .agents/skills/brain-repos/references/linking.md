# The link's message and its parts

spec/linked-repos.md §1.2. One message, below the kit's whole content; each part names what the setup found (the level, the work type, the statuses, the plan). Ask it once per link.

**In a Spanish space** (`notion.language` is `es`), the names here are the English ones: every query and write takes the space's own, from `names` in `brain sync properties` (for Tasks, the mapped ones).

## Its two parts

The message has both, always. Read `modules.factories` in `brain status`:
- **Not `true`** (never asked about, declined once or turned off): part 2 says that it turns Factories on, as in SKILL.md.
- **On:** part 1 ends "and its row in Notion", and part 2 begins "Connect it: it becomes a Factory in the Area Clients. Sessions in acme-api start…".

- **1 alone** links the repo and writes nothing about Factories: the module stays as it was, and nothing records the no.
- **A no to all** writes nothing.
- **A part that fails** stops the rest and keeps what is done. The report names the missing part and the words that do it later ("connect acme-api").

Without Notion (Markdown-only), only part 1 is asked.

## Part 2: connect it

This message is the yes of brain-workflow's references/factory.md, "Connect a folder", and the Area, the Projects and the plan come from the kit. With Factories off, first:
1. `brain modules on factories`, committed (`modules: factories on`). It gives every linked repo its Factory (`data.factories`).
2. The Notion steps of `<product.path>/notion/modules/factories.md`, the ids and the mapping, then every Factory's row and first overview: brain-connect-notion references/modules.md, "The Factories module", steps 2 to 5. The rollup toggle of each repo goes with its first overview: the message's yes covers it.

Then that section from "It needs". Its last steps are the link back and the overview. The kit's `tasks` doesn't change. A `DESTINATION_TAKEN` or `POINTER_EXISTS`: the folder has work not moved yet (the same file says what to do).

## Publishing a Factory's row

Whenever a link, a change or an unlink moves what the row shows (Name, Area, Projects, Archived):
1. For a Factory with no page yet, look its `fac-` id up in the Factories database's Brain ID, the trash too. A hit is the page: record it, never a second one.
2. Publish behind a current pull (brain-sync references/publishing.md): `brain sync render --ids <fac id> --plan <plan.json>`, the MCP (a `create` from the default template: brain-sync's references/writes.md), `brain sync record`, and commit (`publish: factory <name>`).

**The yes to the row is the yes to its pull.** With no current pull in this session, pull now (publishing.md step 2), by hand through the MCP when the brain has no program token (`notion_token.path` in `brain status` isn't `program`) and your tools are named `API-…`, however many databases that reads. Its size is no reason to stop or to leave the row for later: only a pull that fails (Notion can't be reached, a database can't be read to its end) does, and then the report names the row under Needs you and the words that publish it later ("sync with Notion"). With no token and no `API-…` tool, nobody can publish it: say the line of brain-sync's references/no-token.md instead.

Never write its Workflow, Domain or Tasks, and never take a row made by hand in. With Factories off, publish nothing.
