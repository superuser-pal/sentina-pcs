# The Domains and Factories modules, and Document asked on a mapped Tasks database

Detail for [connect.md](connect.md) step 5 and "Turning a module on or off". Decisions 0113 and 0114; spec/setup.md §6.2.3, spec/linked-repos.md §1.1.

## Domain on Tasks (Tasks and Domains on)

**Domain** on Tasks is a read-only rollup (Area → Domain, Show original): the Tasks views of a Domain's home filter on it. The brain never reads or writes it, and `brain.json` maps nothing for it. Look at it in step 5 when Domains is on already, else when Domains is turned on.
- **The default Tasks database** must have it. Missing: name the 0.18.0 Notion migration that adds it ([migrate.md](migrate.md)). Nothing is held back.
- **The user's own tasks database,** when its mapped `area` is a relation to the brain's Areas database and it has no such rollup yet. Ask once: "Add a Domain to your tasks database, so each Domain page can list its tasks? a) yes, add it (recommended) b) no". On a), add the rollup through the MCP and read it back. On b), or when the write fails, add nothing: the Tasks views are left off the Domain homes, and everything else works. Ask again only when the user asks to change the mapping.
- With no such `area` relation, don't offer it: say in one line that Domain pages won't list tasks.

## Factory on Tasks (Tasks and Factories on)

- **The default Tasks database** has **Factory**, a relation to Factories: found, `brain config set notion.tasks.properties.factory '"Factory"'`; missing, step 2 of `<product.path>/notion/modules/factories.md` adds it.
- **The user's own:** a relation to Factories already there is mapped under its own name, without asking. Otherwise ask once: "Add a Factory property to your tasks database?" On a yes, add the two-way relation through the MCP (or the user by hand), read it back and map it. On a no, leave `factory` as `""`: rows and overviews work, and no work can be connected to a Factory.

## Document asked on the user's own tasks database (step 5)

**Document asked and Keep as document** (decision 0100; spec/setup.md §6.2.2), once, in the same questions. A checkbox named Document asked already there: map it without asking (`brain config set notion.tasks.properties.document_asked '"Document asked"'`), and ask only about the button. Otherwise ask: "Add a Keep as document button to your tasks, so the brain keeps a task's page as a document at the next catch-up? a) yes, add it (recommended) b) no: ask me in the session instead". On a), add the checkbox through the MCP with the user's yes, read it back, then map it. The button is added by hand (an API can't create one): give the steps: "open the database, add a property of type Button named **Keep**, label it **Keep as document**, and set its action to edit Document asked on this page to checked". On b), or when the write fails, leave `document_asked` as `""`: the user keeps a task as a document by asking in the session. Ask again only when the user asks to change the mapping.

## Who does it, To review and Process on the user's own tasks database (step 5)

Three questions, each with its own yes (spec/setup.md §6.2.5). Everything works on a no, or when a write fails. Read the properties again just before each write. A property already there under one of these names, of another type or with other options, is the user's: change nothing in it, say so, and add none. Ask again only when the user asks to change the mapping.

- **Who does it** (tasks for the brain, decision 0133 §7). When the database already has a select named Who does it with the option AI, or Agent with the option Brain, map it without asking. Otherwise ask: "Add a Who does it property to your tasks database, so you can give a task to your AI and the next session in the brain does it with you? a) yes, add it (recommended) b) no: tasks for the brain stay off". On a), add the select with the one option AI through the MCP and read it back, then `brain config set notion.tasks.properties.agent '"Who does it"'`, and give the steps for the template For the brain and the tab For AI from `<product.path>/notion/migrations/0034-documents-origin-session-and-tasks-for-the-brain.md` B2 and B3, with the user's names, Who does it for Agent, AI for Brain and For AI for the tab's name. On b), `agent` stays `""`.
- **Its names,** only for an Agent with Brain, with no Who does it nor option AI: "Rename Agent to Who does it, and its option Brain to AI? Every value stays. a) yes b) no: they work as they are". On a), migration 0036's B1, in its order.
- **To review,** when the mapped status has no such option: "Add the status To review, for work that is finished and waits for you to look at it? a) yes (recommended) b) no: finished work waits in <the status mapped for work in progress>". On a), as migration 0036's A2 says: read every option first, send them all back with their ids (and groups, on a Status property), the new one in the group of the status for work in progress, and read it back. An option left out is deleted. On a Status property, do A2's steps on tasks with no status and on the default too: the write can move the default, and only the user can set it back. Then say which of their views to change: a task in To review shows only in views whose filter names it.
- **Process,** only when the space has a Skills database: "Add a Process relation to your tasks database, to say which of your ways of working a task follows? a) yes b) no". On a), add a one-way relation to Skills and read it back.

## Domains turned on

In "turn on domains", and after the publish of setup's map, once the module is on:
1. "Domain on Tasks", above.
2. Read Quick access on their Home: New Home (Inicio nuevo) when there is one, else the top page. The version doesn't tell, since migration 0036 leaves an earlier Home as it was. **It holds a list of Areas:** say "Quick access on Home lists your Areas. For a shortcut to a Domain, type @ below the list and pick its page." **It holds only shortcuts, or you can't read it,** in a space duplicated from the template: say this line, and change nothing (the brain never writes Home): "On Home, add a shortcut to each of your Domains or Areas in the Quick access callout (Domains in a space made earlier): type @ and pick its page." With `notion.template_version` below `"0033"`, the callout still links the Example Domain: end the line with ", in place of the Example one." In any other space, the module's Home step (`notion/modules/domains.md`, step 4) adds the callout.

## The Factories module

Off in a new space, and never in the module checklist of step 0 or in setup: linking a repo (brain-repos) or connecting a folder (brain-tasks) turns it on, with the yes to the connection. "Turn on factories" does the same without a link.

1. **Say what it does, and ask** (a link's or a connection's message is that yes): "Turn on Factories in Notion: each linked folder gets a row with your tasks for it and an overview of what is being built. A repo's Repo tasks list on its Project or Area page goes: the overview holds its counts. Yes or no?" A no from a link's or a connection's message writes nothing.
2. `brain modules on factories`, committed (`modules: factories on`). Every linked repo gets its Factory (`data.factories`); run again, only the missing ones.
3. **Its Notion steps:** `<product.path>/notion/modules/factories.md`, from its first step that isn't done, each by whom it says (agent, by hand). A space duplicated from a template that has them needs none. Then `brain config set notion.databases.factories '"<id>"'` and "Factory on Tasks", and `brain modules` (its `factories` item's `missing` is empty). Commit (`connect: Factories`).
4. **The rows,** behind a current pull (brain-sync references/publishing.md): `brain sync render --ids <fac id>,… --plan <plan.json>` gives each Factory its `create`; write them as brain-sync's references/writes.md says (Brain ID looked up first, the trash too), `brain sync record`, commit (`publish: factories`). With a page of the row's Area or Project not in Notion yet, publish that first (`pending_relations`).
5. **The first overviews:** each Factory, by brain-tasks' references/overview.md. Each repo's `Repo tasks · <name>` toggle goes with its first overview.

The steps that stay by hand (the limits, the template, the layouts, the tab) may wait: the rows and overviews work without them. Stopped halfway, "turn on factories" goes on from the first thing missing.

**Off:** `brain modules off factories`, committed. Nothing is deleted: entries, rows, tasks and the last overviews stay, and nothing of them is read or written. A workflow on a Factory isn't ended: its sessions work locally until it is on again. The `Repo tasks · <name>` toggles come back at the next catch-up.
