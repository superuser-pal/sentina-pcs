# Prompt 7j — The Skills and Guide pages

Paste into your agent **while you are on the top page**, after [Prompt 9](09-assistant-and-guide.md), which makes the Skills database. Other Spaces: [index](07-spaces-views.md). What each page is for: [../views-guide.md](../views-guide.md) §7b and §7c (decision 0193 §2). What the Guide pages say is in [../guide-pages.md](../guide-pages.md) (decision 0196 §3).

Neither page has tabs, and Guide holds one page: **Guide for any AI**, which an AI reads before it works in your Notion. The Skills database stays on System: a row of the menu is a page, so the page Skills shows it.

```text
On the page "Skills" (a page beside "Knowledge", not the database "Skills" on "System") add one linked view of the database "Skills" on "System", Table, named "Which skills do I have?": no filter; sort Name; show Name. Hide its database title.
Inside the page "Guide" create one page named "Guide for any AI", empty.
Rules: do not create any other page, and do not create, rename or move a database. If either page has a navigation column on the left, leave it as it is and put this in the right column. Do not add other content.
```

Then ask your agent: "write the two guide pages from notion/guide-pages.md". With your yes, it writes each block on its page, with every `[@…]` as a mention of the page or database of that name in this space, and without the lines that file says to leave out. In a space with Spanish names, the page is **Guía para cualquier IA** and the text is [../es/guide-pages.md](../es/guide-pages.md). Or paste the blocks by hand and put the mentions in.

## Verify
- [ ] The page Skills shows one line per skill, and a click opens that skill's page. The Skills database is still on System.
- [ ] Guide says what your AI does and won't do. Its links open Guide for any AI, First things first, How it works, Everyday guide (if you published it as a page), Brain Data and Archive.
- [ ] Guide for any AI has its whole text, without the lines that guide-pages.md leaves out for your space, and its links open this space's Brain Data, Inbox and Skills.
