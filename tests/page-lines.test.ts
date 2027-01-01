import assert from "node:assert/strict";
import { test } from "node:test";

import { compareLines, unitsOf, withLines, wordOf } from "../src/lib/page-lines.ts";
import { textOfReply } from "../src/lib/page-text.ts";
import { seeded, type Random } from "./notion-page.ts";

const compare = (page: string, sent: string) => compareLines(unitsOf(page), unitsOf(sent))!;
const added = (page: string, sent: string): string[] => compare(page, sent).gaps.filter((gap) => !gap.reworded).flatMap((gap) => gap.units.filter((unit) => unit.says).map((unit) => unit.rows.join("\n").trim()));
const putIn = (page: string, sent: string, target = sent): string => {
  const [pageUnits, sentUnits] = [unitsOf(page), unitsOf(sent)];
  const compared = compareLines(pageUnits, sentUnits)!;
  return withLines(target, unitsOf(target), sentUnits, pageUnits, compared, compared.gaps, "Yours");
};

const SENT = "# Kiln plan\n\nThe kiln is shared.\n\n## Steps\n\n- Book it\n  - Ask Lena\n- Fire it\n\nThe end.\n";
const SHOWN = SENT.replace("# Kiln plan\n\n", "");

test("a line added at the start, in the middle, at the end, in a list and in a toggle is found, and comes in at its place", () => {
  const cases: Array<[string, string, string]> = [
    ["Mine first.", SHOWN.replace("The kiln is shared.", "Mine first.\n\nThe kiln is shared."), SENT.replace("The kiln", "Mine first.\n\nThe kiln")],
    ["Mine too.", SHOWN.replace("\n\n## Steps", "\n\nMine too.\n\n## Steps"), SENT.replace("\n\n## Steps", "\n\nMine too.\n\n## Steps")],
    ["Mine last.", `${SHOWN}\nMine last.\n`, `${SENT}\nMine last.\n`],
    ["- Cool it", SHOWN.replace("- Fire it", "- Fire it\n- Cool it"), SENT.replace("- Fire it", "- Fire it\n- Cool it")],
    ["- Ask Tom", SHOWN.replace("  - Ask Lena", "  - Ask Lena\n  - Ask Tom"), SENT.replace("  - Ask Lena", "  - Ask Lena\n  - Ask Tom")],
  ];
  for (const [line, page, body] of cases) {
    assert.deepEqual(added(page, SENT), [line]);
    assert.equal(putIn(page, SENT), body);
  }
  const toggle = "Before.\n\n<details>\n<summary>Open me</summary>\nInside.\n</details>\n\nAfter.\n";
  const more = toggle.replace("Inside.", "Inside.\nMine inside.");
  assert.deepEqual(added(more, toggle), ["Mine inside."]);
  assert.equal(putIn(more, toggle), more);
  const another = toggle.replace("After.", "<details>\n<summary>Mine</summary>\nHere.\n</details>\n\nAfter.");
  assert.deepEqual(added(another, toggle), ["<summary>Mine</summary>", "Here."]);
  assert.equal(putIn(another, toggle), another);
});

test("what Notion writes in its own way is never the user's", () => {
  const sent = [
    "# The page's name", "", "a<br>break and `<br>` in code", "", "See [the guide][g].", "", "[g]: https://example.com/guide", "", "<callout icon=\"💡\">", "A tip.", "</callout>", "", "***", "", "__bold__ and *it*", "",
    "Before <!-- a comment --> after", "", "3. three", "4. four", "", "<empty-block/>", "", "```", "npm run x", "```", "", "* star", "", "Less &lt; 5 &amp; more", "",
  ].join("\n");
  const reply = [
    "a<br>break and `<br>` in code", "See \\[the guide\\]\\[g\\].", "\\[g\\]: [https://example.com/guide](https://example.com/guide)", "<callout icon=\"💡\">", "\tA tip.", "</callout>", "---", "**bold** and *it*",
    "Before \\<!-- a comment --\\> after", "1. three", "1. four", "```javascript", "npm run x", "```", "- star", "Less \\< 5 & more",
  ].join("\n");
  const page = textOfReply(reply);
  assert.notEqual(page, null);
  const compared = compare(page!, sent);
  assert.deepEqual(compared.gaps.map((gap) => gap.units.map((unit) => unit.key)), []);
});

test("a changed line, a deleted one and a moved one are no addition", () => {
  assert.deepEqual(added(SHOWN.replace("The kiln is shared.", "The kiln is mine."), SENT), []);
  assert.deepEqual(added(SHOWN.replace("- Fire it\n", ""), SENT), []);
  assert.deepEqual(added(SHOWN.replace("The kiln is shared.\n\n", "").replace("The end.", "The end.\n\nThe kiln is shared."), SENT), []);
  assert.equal(compare(SHOWN.replace("The kiln is shared.", "One.\n\nTwo."), SENT).unclear, true);
});

test("a line keeps its place by its neighbours when the brain's text changed, and goes to the end when both are gone", () => {
  const page = SHOWN.replace("- Fire it", "- Fire it\n- Cool it").replace("The kiln is shared.", "The kiln is shared.\n\nMine.");
  assert.equal(putIn(page, SENT, SENT.replace("- Fire it", "- Fire it twice")), "# Kiln plan\n\nThe kiln is shared.\n\nMine.\n\n## Steps\n\n- Book it\n  - Ask Lena\n- Fire it twice\n\n- Cool it\n\nThe end.\n".replace("twice\n\n- Cool it", "twice\n- Cool it"));
  assert.equal(putIn(page, SENT, "# Kiln plan\n\nAll new.\n"), "# Kiln plan\n\nAll new.\n\n## Yours\n\nMine.\n\n- Cool it\n");
  assert.equal(putIn(SHOWN.replace("  - Ask Lena", "  - Ask Lena\n  - Ask Tom"), SENT, SENT.replace("- Book it\n  - Ask Lena\n", "")), `${SENT.replace("- Book it\n  - Ask Lena\n", "")}\n## Yours\n\n- Ask Tom\n`);
});

test("a list with another indent keeps a line inside its item", () => {
  const sent = "1. One\n   - deep\n2. Two\n";
  assert.equal(putIn("1. One\n  - deep\n  - mine\n1. Two\n", sent), "1. One\n   - deep\n   - mine\n2. Two\n");
});

const KINDS = ["", "- ", "## ", "1. ", "> ", "- [ ] "];
function randomPage(random: Random, name: string): string[] { return Array.from({ length: random(9) }, (_, at) => `${KINDS[random(KINDS.length)]}${name} says ${at} ${["alpha", "beta", "gamma"][random(3)]}`); }
const laid = (lines: readonly string[]): string => `${lines.join("\n\n")}\n`;

test("random pages: every added line is offered, nothing else is, and each keeps its order", () => {
  for (let seed = 1; seed <= 1500; seed += 1) {
    const random = seeded(seed);
    const sent = randomPage(random, "brain");
    const page = [...sent];
    const typed: string[] = [];
    for (let edits = random(5); edits > 0; edits -= 1) {
      const line = `${KINDS[random(KINDS.length)]}mine ${seed} ${typed.length}`;
      typed.push(line);
      page.splice(random(page.length + 1), 0, line);
    }
    assert.deepEqual(added(laid(page), laid(sent)).sort(), [...typed].sort(), `seed ${seed}`);
    assert.deepEqual(putIn(laid(page), laid(sent)).split("\n").filter(Boolean), page.length === typed.length && page.length > 0 ? ["## Yours", ...page] : page, `seed ${seed}`);
  }
});

test("random texts of the brain: every line a person typed or reworded is still there, once, and no line of the brain's is lost", () => {
  for (let seed = 1; seed <= 1500; seed += 1) {
    const random = seeded(seed);
    const sent = randomPage(random, "brain");
    const page = [...sent];
    const typed: string[] = [];
    for (let edits = 1 + random(5); edits > 0; edits -= 1) {
      const line = `${KINDS[random(KINDS.length)]}mine ${seed} ${typed.length}`;
      const at = random(page.length + 1);
      const reword = random(3) === 0 && at < page.length && !typed.includes(page[at]!);
      typed.push(line);
      page.splice(at, reword ? 1 : 0, line);
    }
    const target = sent.filter(() => random(4) > 0);
    for (let more = random(4); more > 0; more -= 1) target.splice(random(target.length + 1), 0, `brain new ${more}`);
    const rows = putIn(laid(page), laid(sent), laid(target)).split("\n").filter(Boolean).filter((row) => row !== "## Yours");
    assert.deepEqual([...rows].sort(), [...target, ...typed].sort(), `seed ${seed}`);
    assert.deepEqual(rows.filter((row) => target.includes(row)), target, `seed ${seed}`);
  }
});

test("a word holds no text, and changes with the line's words or its link", () => {
  const word = (text: string): string => wordOf(unitsOf(text)[0]!);
  assert.match(word("The kiln"), /^[0-9a-f]{12}$/);
  assert.equal(word("- **The kiln**"), word("The kiln"));
  assert.notEqual(word("[The kiln](https://example.com/a)"), word("[The kiln](https://example.com/b)"));
});
