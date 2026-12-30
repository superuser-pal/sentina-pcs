# A file of your Notion, proven on Notion itself (CC-770)

`brain notion save` and `brain notion compare` ([spec](../../spec/cli/notion-save.md)) are tested on a made-up Notion in `tests/notion-save.test.mjs`. This script is the proof the made-up one can't give: that a page, a database and a deleted field come back and match the file.

```sh
NOTION_TOKEN=… node eval/notion-save/prove.mjs [--state <folder>]
```

- **Who runs it:** the author, with the test space's token, the one the reset takes. About five minutes, with one step by hand: restoring a field in Notion's settings, which no program can do.
- **What it touches:** one page of its own under the test space's Scratch page, made at the start and moved to Notion's trash at the end. Every call goes through [the guard](../guard/README.md).
- **What it does:** makes a page and two databases, saves them, deletes the page, one database and a field of the other; makes the first two again from the file alone; asks you to restore the field; and compares.
- **It ends** with `Proven: 8 of 8 checks`, or names what failed. It is 7 of 7 when Notion doesn't let the program archive a row.

It also shows what Notion's pages don't say for sure: that this API version takes `archive_status`, and how a page's Markdown reads back.
