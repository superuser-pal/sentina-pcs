# Prompt 1 — Pages

Paste into Notion AI on a new, empty teamspace page. Next: [Prompt 2](02-databases.md). First delete the lines of modules you didn't choose ([CHECKLIST](../CHECKLIST.md), "Choose your modules").

```text
Ignore the module names in square brackets at the start of lines.
Create a top-level page named "Sentina PCS". Inside it create these pages, in this order:
"First things first"
[Tasks] "Tasks"
"Projects"
"Meetings"
[Planning] "Plan"
"Knowledge"
"Skills"
"Guide"
"Brain Data"
"System"
Inside "System" create two pages: "Archive" and "How it works".
At the top of "Sentina PCS", above these pages, add a callout with Notion's info icon. Its text is "Start here:" in bold, then these sentences, in gray: "This is the Notion half of Sentina PCS. Next: install Sentina PCS, and in your brain folder tell your agent "set up my brain". Get started shows every step. Then open First things first: create your own Notion Brain Assistant and select it in its buttons." Inside the callout, below that text, a paragraph: "Notion Brain Assistant and its buttons need Notion's Business or Enterprise plan. They run on the credits included in your seat each month: you don't buy any."
Leave the pages empty for now. Do not add any databases yet.
```

There is no "Home" page: from 0.20.0 the top page "Sentina PCS" is Home, and [Prompt 7a](07a-home.md) lays it out there (decision 0136 §2). "Skills" and "Guide" are new in 0.26.0 (decision 0193 §2), and [Prompt 7j](07j-skills-and-guide.md) fills them. The page Skills isn't the database Skills, which [Prompt 9](09-assistant-and-guide.md) makes on System: the page shows it. There is no "Sort" page since 0.26.0.

**By hand:** link the words "Get started" in the callout to **Start here** in the Sentina PCS README on GitHub (its address ends in `#get-started`), the words "First things first" to the page "First things first", and the words "the credits included in your seat" to Notion's help page on them, https://www.notion.com/help/how-ai-credits-work-for-custom-agents (an agent you own runs on them, with none to buy; decision 0101 §7). Then fill **First things first** (decision 0103 §1): paste the checklist of [docs/notion-space-design.md](../../docs/notion-space-design.md) §10.1 into it as to-do blocks, with its three links, and add a link to it as the first line of the page "System".

The published template also has a line `Template version: NNNN`, in the System callout on its top page (docs/notion-space-design.md §10, decision 0085). Don't add it here: a space built from the prompts has no version line, so the brain records its version as unknown and never guesses one (spec/setup.md §9).

## Verify
- [ ] "Sentina PCS" starts with the "Start here:" callout, its "Get started", "First things first" and "the credits included in your seat" linked, then contains the pages above, in that order, with no "Home" page (ten with every module; eight with neither Tasks nor Planning), and "System" contains "Archive" and "How it works".
- [ ] "First things first" holds the eight to-dos of §10.1, unticked, with their links; "System" starts with a link to it.
