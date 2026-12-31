# Step 3: the map in Notion

The map is saved; now the user sees it. They make their own copy of the template, connect you to Notion, and find their Areas and Projects there. Every Notion read and write goes through the Notion MCP (decision 0015); this skill builds nothing in Notion's structure (decision 0022). Do only what `open` names: `notion-mcp` is parts 1 and 2, `databases` and `connect` part 3, `map-shown` parts 4 and 5.

**In a Spanish space** (`notion.language` is `es`): every name below is the space's Spanish one, by brain-connect-notion's references/spanish-space.md, and the texts to paste come from `<product.path>/notion/es/`, under the same file names. In an English space they are the English ones, also when you speak Spanish to the user.

## 1. Their own space

With the link, say what they get; then one thing at a time. "Notion is where you'll see your brain: your map now, and what it learns later. You need a Notion account. The free plan works to start, and holds up to 5,000 blocks (its lines and paragraphs)." The rest on each plan, only when asked, is in `<product.path>/docs/setup.md`, "Your Notion plan".

**Look before you give the link.** The template is copied once: a second copy makes two Brain Data pages, and nothing in the log says that one was made. The first row that fits:

| In this chat | Then |
|---|---|
| the latest `connect` line says `database-missing`, and a search for both names finds a copy other than that one | no link: part 2, item 3 |
| the latest `connect` line says `database-missing`, and no other copy is found | ask "Your copy of the template wasn't whole. Did you already make a new one?" Yes: part 2. No: the link |
| the space was connected before (a `connect` line done, `checks.databases` passing or a `template_version`) | no link: part 2 |
| you have Notion tools, and a search for both names, **Brain Data** and **Datos del cerebro**, finds one or more | no link: part 2, item 3 |
| the map was agreed in this chat | the link |
| you have Notion tools, and the search finds none | ask "I'm in your Notion, and I don't see a copy of the template there. Did you already make one?" Yes: part 2, "Not found". No: the link |
| you have no Notion tools | ask how far they got, below. 1: the link. 2: part 2. 3: part 2, "Back and still none" |

```text
How far did we get in Notion?
1. I haven't started
2. I made my copy of the template
3. I made my copy, and I connected you too
```

1. **The template,** only on a row that gives the link. Read `<product.path>/notion/TEMPLATE.md` and give the user its link (the row **Link**; with `settings.language` `es`, the row **Link in Spanish**): "Open this link and choose Duplicate, at the top right: <link>. Notion makes your own copy. Tell me when you see it."
   - **`es`, and no row Link in Spanish:** give **Link**, and say: "The Spanish template isn't out in this version, so this one is in English. I still speak to you in Spanish; the names in Notion are in English and stay so."
   - `TEMPLATE.md` missing or without a link: say so, and give the checklist's text (`<product.path>/notion/CHECKLIST.md`), one part at a time in the chat, as for a user who prefers to build the space.

## 2. Connect you to Notion

1. **This chat has Notion tools already:** skip to 3. Otherwise say "Now let me into your Notion, so I can put your map there." and give the steps for the agent and the way they use it (the app, or a terminal) from the brain-connect-notion skill, "Connect your agent to Notion", hosted way first. End with "Then come back here and say "done"."
2. **On "done", and still no Notion tools here:** "Open a new chat in this same folder and write anything: I'll go on from here." Log nothing: it isn't checked until they are back. Back and still none: log `step=notion-mcp result=failed reason=notion-unreachable`, commit, and give the steps again, asking what they saw.
3. **Check:** search for the page **Brain Data** or **Datos del cerebro**, both names.
   - **Found once:** log `step=notion-mcp result=done`, commit `setup: notion`, and go on. When they didn't tell you in this chat that they made it, say which one it is, by its topmost page: "I found a copy of the template in your Notion, in "<top page>", so I'll use that one. If it isn't yours, tell me." It isn't theirs: the link (part 1).
   - **Not found:** log `result=failed reason=brain-data-not-found`, and say "I'm in your Notion, but I can't see your copy of the template. Is it in the same Notion account you signed in with? If it is still being made, wait until it opens and say "check again"."
   - **Found more than once:** the one whose databases `brain.json` already holds, unless the latest `connect` line says `database-missing`. Otherwise ask, and never pick one yourself. The others stay untouched.

     ```text
     I found more than one copy of the template in your Notion:
     1. <top page>, made on <day>: <link>
     2. <top page>, made on <day>: <link>
     Which one shall I use? I won't touch the others.
     ```

## 3. Store the databases

Nothing to ask. Run the brain-connect-notion skill's procedure, steps 1 to 5, 7 and 8, with these differences: in its step 1, part 2's item 3 says which copy; its step 0 (the usual modules are on), step 6 (the map said who they are) and step 6a (part 4) are skipped, and its report stays out of the chat. A space with no template version line leaves it unknown; that is not a failure.

A database still missing: log `step=connect result=failed reason=database-missing`, and say "Your copy of the template isn't whole: I can't find <names>. Delete that copy in Notion and make a new one from the link."

Once `checks.databases` passes, remove the Example rows (below), then log `step=connect result=done examples=<n>` and commit `setup: connect`.

### The Example rows (decisions 0084, 0087)

A template published from 0.20.0 carries no Example rows: the search below finds none, and this goes on with `examples=0`. A duplicate of an earlier one carries invented rows that show a filled space, at least one in every database on Brain Data (a Domain, an Area, a Project, a Person, an Org, a Meeting, Tasks, one of them a question followed up, an Inbox row, a Document, a Goal and a Key Result), each titled with the prefix **`Example · `**: the word `Example`, a space, the middle dot `·` (U+00B7), a space, matched exactly, case included. Nothing in the brain may ever be made from one, so they go now, before the map, a sync or an ingest reads Notion.

1. **Only in a duplicate of the template:** `notion.template_version` was stored by brain-connect-notion. Without it (a space built from the prompts, which has no Example rows, or a duplicate whose Template version line was deleted, which can't be told from one), search nothing: log `step=connect result=done examples=0`. The skills that read Notion still leave out any Example row (brain-sync, brain-ingest, brain-catch-up, brain-apply, ultimate-assistant).
2. **Find them.** Query **every database on the duplicate's Brain Data page** (each id stored in `notion.databases`, and `notion.tasks.database` only when it is the Tasks database on Brain Data), whether its module is on or off, for the rows whose title starts with `Example · `, all pages of each (a title `starts_with` filter, or read the titles and match them yourself). Never search a database outside Brain Data, such as the user's own tasks database (decision 0018).
3. **None found:** log `step=connect result=done examples=0`, and go on.
4. **Some found:** show them, one line each with its database ("Projects · Example · Website refresh"), and ask once: "Your template still has these <n> example rows. I'll move them to Notion's trash now, so nothing in your brain is made from them. OK?" On the yes, move each to the trash through the MCP (update the page with `in_trash: true`; `archived: true` on API versions before 2025-09). Query again: none left → log `step=connect result=done examples=<n moved>`.
5. **Declined, or some still there** (a write failed): log `step=connect result=failed reason=examples-left`, say they must go before anything reads the space and that the user may also delete them in Notion, and stop there.
6. **On a resume,** a duplicate whose latest `connect` line isn't `result=done` runs part 3 again: brain-connect-notion's re-run leaves correct ids alone, and the query finds only the rows still there. A row already gone is fine; none left passes at once.

A row the user renamed, so its title no longer starts with `Example · `, is the user's own: leave it, like every row without the prefix.

## 4. Before the map goes there

1. **Who else can edit the space,** when `brain config get notion` shows no `shared`: "Before I put anything there: can anyone besides you make changes in this Notion? (yes / no) If they can, a yes given there waits until you confirm it here with me." Then `brain config set notion.shared true` or `false`, commit `connect: who can edit the Notion space`. No clear answer stores nothing and stops nothing. Never guess it from Notion's members.
2. **What is there already.** Read the names in Areas, Projects, People and Orgs (Domains when the map has them). In a new copy they are empty: go on in silence. **A name that is in the map** is the same thing, never a second one: say "<name> is already in your Notion, so I use that one", and link its note to that row with `brain sync record` (`{ "records": [ { "id", "notion": "<page id>", "synced_at": "<now>" } ] }`). Two rows with one name: ask which. **A row that isn't in the map** stays as it is: say how many there are, and that they can bring them in later with "sync".

## 5. The map, once, and look at it

1. **Publish under the yes they already gave,** whatever `settings.publish` says, the map and the page **What your brain knows** together (brain-sync references/key-context-page.md):
   1. `brain views --json`: `page.id` is that page, written by the program from the map. With `page` `null`, or Documents off, publish without it.
   2. `brain sync render --first --ids <the ids of every note of the map and its sources>,<page.id> --output <first.json>`. The page comes back in `skipped` with `LINKS_WAITING`, since it links to the others: that is right (it comes whole at once when each of them has its page already). Create the others through the MCP, then `brain sync record`.
   3. `brain sync render --pending <first.json> --output <a new file>`, also when no relation was pending: it gives the relations left and the page whole. Write the relations. Create the page with its body as given, read its text back once, and record it with `@notion_body` (brain-sync references/accepted-wording.md, step 6) and `@read`. Again with each new file until no relation is left.
   4. The `publish` log line and the commit, as the brain-sync skill's Push says. Then set each Project's Status (Active, or what they said) on its new page. Never set a Type on a Domain.
   - **Refused `NOT_FIRST`** (a row was linked in part 4, or a publish stopped halfway): publish behind a pull (brain-sync references/publishing.md), with `--plan <plan.json>` in place of `--first` and the same ids. The rest is the same. A page that was made and not recorded is linked by the pull, never made twice. The pull's own new rows and corrections are the user's to decide later: apply none of them here.
   - **The map fails** (Notion doesn't answer, a command stops): log `step=map-shown result=failed reason=<code>`, commit, and say "Your map is saved in your brain, but it isn't in Notion yet: <what happened>. We can try again now or another day." On resume, publish only what has no page yet.
   - **Only What your brain knows fails:** go on. It never holds the map back, and nothing is logged as failed. Written and not read back, record it with `"@notion_body": null`; not written, the next publication has it.
2. **Read it back.** Fetch the pages just made, and look for every Area and Project of the map by its name. **Only this read** makes `step=map-shown result=done`: a page that was sent and not found isn't there. Record what it found by `@read` or `brain log notion-read <id>` (SKILL.md, "Where each thing is"). Log and commit `setup: map in Notion`.
3. **Show it,** with one link:
   - **What your brain knows was read back:** its link, the `page.url` of `brain views --json`.

     > Your map is in Notion: <link>. The page is called "What your brain knows", and it fills in as you work. Have a look: if something isn't right, tell me here and I'll fix it in both places.

   - **It wasn't made, or you couldn't read it back:** the link to **Projects**.

     > Your map is in Notion: <link>. That link goes to your projects: I couldn't finish the page that brings it all together, "What your brain knows". Nothing is lost, and I'll try again the next time I write in your Notion.

   - **Documents is off:** the link to **Projects**, with the first message and without its sentence on the page.

   Never give the link of a page you didn't find. A part with nothing in it yet is "not started", never missing or wrong.
4. In a space made from the template, read Quick access on New Home when there is one, else on the top page. A list of Areas in it: say nothing. The version doesn't tell, since a migrated space keeps its earlier Home. Only shortcuts, or not readable: one line, once: "On Home, add a shortcut to each of your Domains or Areas in the Quick access callout: type @ and pick its page." With `notion.template_version` below `"0033"`, the callout still links the Example Domain: end the line with ", in place of the Example one."

Then the private copy ([private-copy.md](private-copy.md)).

# When the user asks for it

Nothing below is a step of setup, and nothing in setup brings it up.

## The minutes prompt

Nothing is set up or checked ahead since 0.26.0 (spec/setup.md §6.3). For "check the minutes prompt again", or a question about minutes, say:

> There is nothing to set up for minutes now. When a meeting has its transcript on the page, say "write the minutes" here and I write them, or say it in your Claude or ChatGPT app. Say "check my minutes" to check the ones a page has.

- **"Write the minutes":** brain-ingest references/minutes.md. **"Check my minutes":** ultimate-assistant references/brain-assistant-skills.md.
- **"Give me the minutes prompt":** the text block of `<product.path>/notion/minutes-format.md` (`notion/es/` in a Spanish space), in the chat, ready to copy, for a tool of their own.
- **A notetaker** (Granola, Fireflies or another) that writes meetings into Notion: tell the user to turn off its own export of tasks to the brain's Tasks database. The ingest creates a meeting's Tasks, once; a notetaker's tasks would come in twice (decision 0101 §5).

## Notion Brain Assistant

An agent that a user could make in Notion until 0.25.0, with three buttons. It is no longer part of the product (spec/setup.md §6.4). For "check Notion Brain Assistant again", say:

> Notion Brain Assistant isn't part of Sentina PCS any more, so there is nothing to check. "Today", "prep my meeting" and "write the minutes" work here, and in your Claude or ChatGPT app. If you made that agent, it is yours: I can tell you how to delete it.

- **How to delete it:** `<product.path>/notion/migrations/0036-to-review-who-does-it-and-a-few-fields-first.md`, part E, step E4: give it as text in the chat. The user does it; never do it for them, and never press them to.
- **"Check the mentions in my Skills pages",** or an app that shows things from another space: read the pages **Today**, **Prep** and **Write minutes** of the Skills database under the space's top page through the MCP, and every page mention in them, in Description and in the body. Each must open a page under that top page (its parent chain reaches it). Name one that opens a page elsewhere, or that can't be opened, with the page it should open. Change it only after the user's yes. **Never change a page's other text.**
- **Two top pages with the same title** in the workspace: say so, and suggest another title for one of them, so an app doesn't take the wrong space. Nothing in the brain depends on the title.

## Your Notion token (spec/setup.md §17)

**When:** "set up my Notion token", at any time, and after a yes to the schedule. Setup never mentions it before.

Ask once: "Do you own your Notion workspace? If you do, the brain can read and update Notion itself, faster and without using your agent for it: one step in Notion, about five minutes, once. If you don't, or you'd rather not, everything works as it does now." When your Notion tools are the hosted connection's (not named `API-…`), end the question with: "In scheduled runs, your agent also needs that token to read files attached to your Notion pages. Without it, a row or meeting with an attached file waits, and the report says why."

- **No, or "not now":** say "Then your agent keeps reading and writing Notion for the brain, as it does now: only the workspace's owner can make the integration the brain would need." Log `step=notion-token result=declined reason=not-owner` (`reason=no` for "not now"), commit, and go on. Nothing more, ever: no setting, no warning, no second question.
- **Yes:** give the three steps, the same on macOS and Windows:
  1. In Notion's developer page, make one **internal integration** for this workspace, named for the brain ("My brain"), with read content, update content and insert content.
  2. Open the brain's **top page** (the page Brain Data is in: "Sentina PCS" in a fresh duplicate; "Ultimate Brain" or "Segundo Cerebro" in one from before 0.25.0), choose ••• › Connections, and add that integration. This shares every page under it, and nothing else.
  3. Copy the integration's **Internal Integration Secret**, then in a terminal of your own, not in this session, run `brain notion token set --brain <brain folder>` and paste it when asked.

  Wait for "done", then run `brain status`. `notion_token.state` `saved`: log `step=notion-token result=done`, commit, and say "Saved: the brain reads and updates Notion's properties with it from now on." Not saved: ask what the command said and give its fix (the top page not shared, a token that isn't Notion's); log nothing until it is saved or the user says no.
- **Your Notion tools are the local connection's** (named `API-…`): the owner already made a token for it. Offer once to move it: the user runs `brain notion token set` in their own terminal and pastes the same token. Then suggest the hosted connection for your own work (page bodies, templates, views), since Notion maintains it and the local one is no longer supported; removing the token from the local connection's configuration is the user's choice. A no: `declined reason=no`, and the local connection keeps working.

**Never** the token in the chat, the brain, a log line or the setup report, and never this question again to someone who said they aren't the owner.
