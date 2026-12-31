import assert from "node:assert/strict";
import { test } from "node:test";

import { formOf, notSent, rowSays } from "../src/lib/page-form.ts";

const beyond = (page: string, sent: string): string[] => notSent(formOf(page, "notion"), formOf(sent, "brain"))!.map(rowSays);
const ID = "00000000000040008000000000000181";

const NOTIONS_OWN: Array<[string, string, string]> = [
  ["blank lines go, and an empty block says nothing", "One.\n\nTwo.\n\n<empty-block/>\n", "One.\nTwo."],
  ["a first heading goes when the page is made with its text", "# The page's name\n\nText.\n", "Text."],
  ["a divider of any sign", "One\n\n***\n\nTwo\n\n___\n\n- - -\n", "One\n---\nTwo\n---\n---"],
  ["a heading of six levels", "##### Five\n\n###### Six\n", "#### Five\n#### Six"],
  ["a list's signs, its numbers and its indent", "* a\n+ b\n\n5. c\n7. d\n   - e\n\n1) f\n", "- a\n- b\n1. c\n2. d\n\t- e\n1) f"],
  ["a number that isn't a list", "1\\. not a list\n", "1. not a list"],
  ["a tick box's letter", "- [X] done\n  - [ ] inside\n", "- [x] done\n\t- [ ] inside"],
  ["a backslash before a sign", "[x] a<b $5 a|b ^c ~d {e}\n", "\\[x\\] a\\<b \\$5 a\\|b \\^c \\~d \\{e\\}"],
  ["marks by underscore", "__bold__ and _it_ in snake_case_name\n", "**bold** and *it* in snake_case_name"],
  ["bold cut around code and a link", "**bold with `code` and [a link](https://example.com/b)**\n", "**bold with ****`code`**** and **[**a link**](https://example.com/b)"],
  ["a bare address and an address in angles", "https://example.com/a <https://example.com/b> me@example.com\n", "[https://example.com/a](https://example.com/a) \\<[https://example.com/b](https://example.com/b)\\> [me@example.com](mailto:me@example.com)"],
  ["a link's title, and its last slash", "[a](https://example.com \"Title\")\n", "[a](https://example.com/)"],
  ["the address of a page of Notion", `[a](https://www.notion.so/Name-${ID})\n`, `[a](https://app.notion.com/p/${ID})`],
  ["a page's mention gets its title", `See <mention-page url="https://www.notion.so/${ID}"/>.\n`, `See <mention-page url="https://app.notion.com/p/${ID}">Name</mention-page>.`],
  ["a link by its label stays as written", "[the guide][g]\n\n[g]: https://example.com/g\n", "\\[the guide\\]\\[g\\]\n\\[g\\]: [https://example.com/g](https://example.com/g)"],
  ["a footnote becomes a link", "Text.[^1]\n\n[^1]: Note.\n", "Text.[\\[1\\]](1)\n[\\[1\\]](1): Note."],
  ["a break in a line", "a<br>break and `<br>`\n", "a<br>break and `<br>`"],
  ["a tag Notion doesn't know", "A <b>bold</b> word <!-- note -->\n", "A \\<b\\>bold\\</b\\> word \\<!-- note --\\>"],
  ["a space of no width", "zero\u200bwidth\n", "zerowidth"],
  ["accents in two pieces", "Cafe\u0301\n", "Café"],
  ["maths", "Inline $a+b$.\n", "Inline $`a+b`$."],
  ["code in two backticks", "Run ``npm `x` 7`` now\n", "Run npm `x` 7 now"],
  ["a code block's language", "```\na\n```\n\n```sh\nb\n```\n\n```python\n    c\n\n\n```\n", "```javascript\na\n```\n```bash\nb\n```\n```python\n    c\n\n\n```"],
  ["a code block in an item", "1. a\n\n   ```sh\n   echo 1\n   ```\n", "1. a\n\t```bash\necho 1\n\t```"],
  ["a code block of tildes is text", "~~~\na\n~~~\n", "\\~\\~\\~\na\n\\~\\~\\~"],
  ["a table of pipes, with an empty column at its end", "| A | **B** |\n|---|---:|\n| 1 | |\n", "<table header-row=\"true\">\n<tr>\n<td>A</td>\n<td>**B**</td>\n<td></td>\n</tr>\n<tr>\n<td>1</td>\n<td></td>\n<td></td>\n</tr>\n</table>"],
  ["the text inside a toggle and a callout", "<details>\n<summary>Open</summary>\nInside.\n- a\n</details>\n\n<callout icon=\"💡\">\nA tip.\n</callout>\n", "<details>\n<summary>Open</summary>\n\tInside.\n\t- a\n</details>\n<callout icon=\"💡\">\n\tA tip.\n</callout>"],
];

test("each change Notion makes to a text by itself is known, and is nobody's", () => {
  for (const [what, sent, page] of NOTIONS_OWN) assert.deepEqual(beyond(page, sent), [], what);
});

test("on a page with all of Notion's own changes, one thing more on any line is seen", () => {
  for (const [what, sent, page] of NOTIONS_OWN) {
    const rows = page.split("\n");
    for (const more of ["✅", "---", "Mine.", "![](https://example.com/a.png)", "<file src=\"file://a\"></file>"]) assert.equal(beyond(`${page}\n${more}`, sent).length, 1, `${what}: ${more}`);
    rows.forEach((row, index) => {
      if (/^\t*(?:```|---|<\/?(?:table|tr|details|callout))/.test(row)) return;
      const put = (text: string): string => rows.map((other, at) => (at === index ? text : other)).join("\n");
      const inside = /<\/(?:td|summary)>$/.exec(row)?.[0] ?? "";
      const bare = row.slice(0, row.length - inside.length);
      for (const more of [" ✅", "!?", " x", "[x](https://example.com/mine)", "<span color=\"red\">x</span>", "`x`"]) assert.ok(beyond(put(`${bare}${more}${inside}`), sent).length > 0, `${what}: ${more} after ${row}`);
    });
  }
});

test("a line deleted from the page is nothing the person put there", () => {
  assert.deepEqual(beyond("One.", "One.\n\nTwo.\n"), []);
});

test("signs the person typed aren't marks, and marks aren't signs", () => {
  assert.equal(beyond("\\*it\\*", "*it*\n").length, 1);
  assert.equal(beyond("*it*", "\\*it\\*\n").length, 1);
  assert.equal(beyond("\\<br\\>", "<br>x\n").length, 1);
  assert.deepEqual(beyond("2*3*4 and 5 * 3", "2*3*4 and 5 * 3\n"), []);
});
