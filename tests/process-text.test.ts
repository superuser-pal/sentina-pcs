import assert from "node:assert/strict";
import { test } from "node:test";

import { changesOf, markedRows, markedText, NotWhole, pageOf, printOf, processText, shownText, type ProcessText } from "../src/lib/process-text.ts";

const of = (markdown: string, more: { title?: string; description?: string } = {}) => processText({ title: "Monthly report", description: "", ...more, markdown });
const changesBetween = (a: ProcessText, b: ProcessText) => changesOf(markedRows(a, b));
const asked = (before: string, after: string): string => markedText(markedRows(of(before), of(after)));
const same = (a: string, b: string): boolean => printOf(of(a)) === printOf(of(b));
const BASE = "Take last month's figures.\n- Use the template\n- Leave it in To review";

const PAGE_A = "7b00000000004000800000000000000a";
const PAGE_B = "7b00000000004000800000000000000b";
const S3 = "https://prod-files-secure.s3.us-west-2.amazonaws.com/space/file-1/form.png";

const LAYOUT: Array<[what: string, before: string, after: string]> = [
  ["bold, italic, underline, colour and code marks", "Use the template today", "**Use** *the* <span underline=\"true\">template</span> <span color=\"red\">`today`</span>"],
  ["a mark over a part of a link", "See [the new form](https://x.example/a)", "See [the **new** form](https://x.example/a)"],
  ["a coloured block", "Use the template", "Use the template {color=\"blue_bg\"}"],
  ["a heading, its size and its toggle", "# Steps\nUse it", "### Steps {toggle=\"true\"}\nUse it"],
  ["a paragraph, a bullet, a step, an open box", "One\nTwo\nThree", "- One\n1. Two\n- [ ] Three"],
  ["steps numbered by Notion, or all 1.", "1. One\n2. Two\n3. Three", "1. One\n1. Two\n1. Three"],
  ["empty lines and dividers", "One\nTwo", "One\n\n<empty-block/>\n---\n\nTwo"],
  ["a callout's box, and columns", "One\nTwo", "<callout color=\"gray_bg\">\n\tOne\n</callout>\n<columns>\n\t<column>\n\t\tTwo\n\t</column>\n</columns>"],
  ["a table of contents, and a synced block", "One", "<table_of_contents/>\n<synced_block url=\"https://www.notion.so/x\">\n\tOne\n</synced_block>"],
  ["a table's header, colours and widths", "<table>\n<tr>\n<td>A</td>\n<td>B</td>\n</tr>\n</table>", "<table header-row=\"true\" fit-page-width=\"true\">\n<colgroup>\n<col width=\"120\">\n<col>\n</colgroup>\n<tr color=\"red\">\n<td color=\"blue\">**A**</td>\n<td>B</td>\n</tr>\n</table>"],
  ["a code block's language", "```\nrun it\n```", "```python\nrun it\n```"],
  ["spaces, one that doesn't break, and one with no width", "Use the template", "Use  the\u00a0temp\u200blate "],
  ["the form of an accent and of an emoji", "Envía el informe ❤", "Envi\u0301a el informe ❤\ufe0f"],
  ["the name of a page that is mentioned", `Use <mention-page url="https://www.notion.so/${PAGE_A}">Template</mention-page>`, `Use <mention-page url="https://app.notion.com/p/${PAGE_A}">Template 2027</mention-page>`],
  ["the name of a person who is mentioned", "Ask <mention-user url=\"user://u1\">Ana</mention-user> first", "Ask <mention-user url=\"user://u1\">Ana Ruiz</mention-user> first"],
  ["the name of a page inside it", `<page url="https://www.notion.so/${PAGE_A}">Old</page>`, `<page url="https://www.notion.so/${PAGE_A}" color="red">New</page>`],
  ["the signature of a file's address", `![Form](${S3}?X-Amz-Date=1&X-Amz-Signature=aa)`, `![Form](${S3}?X-Amz-Date=2&X-Amz-Signature=bb)`],
  ["the way a Notion page's address is written", `See [it](https://www.notion.so/Form-${PAGE_A})`, `See [it](https://app.notion.com/p/${PAGE_A}?pvs=4)`],
];

const WORDS: Array<[what: string, before: string, after: string]> = [
  ["a number", "Send 5 copies", "Send 50 copies"],
  ["a number with a sign", "Keep the discount at 10%", "Keep the discount at -10%"],
  ["a not", "Do send it", "Do not send it"],
  ["a no in Spanish", "Envíalo al cliente", "No, envíalo al cliente"],
  ["an accent in Spanish", "Si el cliente paga", "Sí, el cliente paga"],
  ["a comma", "No, send it", "No send it"],
  ["a capital", "Ask May first", "Ask may first"],
  ["a reordered step", "1. Check it\n2. Send it", "1. Send it\n2. Check it"],
  ["a step put under another", "If they agree\nSend it", "- If they agree\n\t- Send it"],
  ["a line taken out of a toggle", "<details>\n<summary>If late</summary>\n\tSend it\n</details>", "<details>\n<summary>If late</summary>\n</details>\nSend it"],
  ["a number that isn't the next step", "1. Check\n2. Pay", "1. Check\n3. Pay"],
  ["a number that starts a paragraph", "10\\. Copies go out", "12\\. Copies go out"],
  ["a link's address", "Use [the form](https://x.example/a)", "Use [the form](https://x.example/b)"],
  ["a link's address under bold", "Use [**the form**](https://x.example/a)", "Use [**the form**](https://x.example/b)"],
  ["a query in a link's address", "[Go](https://x.example/?to=a)", "[Go](https://x.example/?to=b)"],
  ["a link added to the same words", "Use the form", "Use [the form](https://x.example/a)"],
  ["another page mentioned with the same name", `<mention-page url="https://www.notion.so/${PAGE_A}">T</mention-page>`, `<mention-page url="https://www.notion.so/${PAGE_B}">T</mention-page>`],
  ["another person mentioned with the same name", "<mention-user url=\"user://u1\">Ana</mention-user>", "<mention-user url=\"user://u2\">Ana</mention-user>"],
  ["a date", "By <mention-date start=\"2027-03-03\"/>", "By <mention-date start=\"2027-03-04\"/>"],
  ["a table's cell", "<table>\n<tr>\n<td>Limit</td>\n<td>100</td>\n</tr>\n</table>", "<table>\n<tr>\n<td>Limit</td>\n<td>1000</td>\n</tr>\n</table>"],
  ["two cells that change places", "<table>\n<tr>\n<td>A</td>\n<td>B</td>\n</tr>\n</table>", "<table>\n<tr>\n<td>B</td>\n<td>A</td>\n</tr>\n</table>"],
  ["an emoji", "Send it", "Send it 🚫"],
  ["another emoji", "✅ Send it", "❌ Send it"],
  ["a callout's emoji", "<callout icon=\"✅\">\n\tSend it\n</callout>", "<callout icon=\"⛔\">\n\tSend it\n</callout>"],
  ["a crossed-out step", "Send it", "~~Send it~~"],
  ["a ticked box", "- [ ] Send it", "- [x] Send it"],
  ["code", "```\nrm a\n```", "```\nrm b\n```"],
  ["the spaces of code", "```\nif a:\n  run\n```", "```\nif a:\nrun\n```"],
  ["another image", `![Form](${S3}?X-Amz-Date=1)`, `![Form](${S3.replace("file-1", "file-2")}?X-Amz-Date=1)`],
  ["a file added", "Use it", "Use it\n<file src=\"https://x.example/a.docx\">Form</file>"],
  ["a formula", "$`a+b`$", "$`a-b`$"],
  ["a character that turns the text", "Send it", "Send\u202e it"],
  ["a plus at the start", "5", "+ 5"],
  ["a greater-than at the start", "5 euros", "> 5 euros"],
  ["a minus before a number", "5 euros", "- 5 euros"],
  ["a query of somebody else's bucket", "[F](https://a.s3.amazonaws.com/f?to=a)", "[F](https://a.s3.amazonaws.com/f?to=b)"],
  ["the block a Notion link opens", `[R](https://www.notion.so/${PAGE_A}#${PAGE_A})`, `[R](https://www.notion.so/${PAGE_A}#${PAGE_B})`],
  ["a block added to a Notion link", `[R](https://www.notion.so/${PAGE_A})`, `[R](https://www.notion.so/${PAGE_A}#${PAGE_B})`],
  ["the view a Notion link opens", `[R](https://www.notion.so/${PAGE_A}?v=${PAGE_A})`, `[R](https://www.notion.so/${PAGE_A}?v=${PAGE_B})`],
  ["a crossed-out mention", `<mention-page url="https://www.notion.so/${PAGE_A}">T</mention-page>`, `~~<mention-page url="https://www.notion.so/${PAGE_A}">T</mention-page>~~`],
  ["a file's caption", "<file src=\"https://x.example/a\">Send</file>", "<file src=\"https://x.example/a\">Don't send</file>"],
  ["curly quotes, when in doubt", "Say \"yes\"", "Say “yes”"],
];

test("a change of layout alone is no change (capture-and-review §21.3)", () => {
  for (const [what, before, after] of LAYOUT) assert.ok(same(before, after), `${what}: ${JSON.stringify(of(before).rows)} against ${JSON.stringify(of(after).rows)}`);
});

test("one word, sign, place or address that changes is a change", () => {
  for (const [what, before, after] of WORDS) {
    assert.ok(!same(before, after), what);
    assert.notEqual(changesBetween(of(before), of(after)).length, 0, `${what} is shown`);
  }
});

test("each word, sign and line of a process counts, wherever it is", () => {
  const text = `# Every month\nTake 3 figures from [the sheet](https://x.example/a?b=1).\n1. Use **the** template\n2. Don't send it ⛔\n\t- If late, ask <mention-user url="user://u1">Ana</mention-user>\n<table>\n<tr>\n<td>Limit</td>\n<td>100 €</td>\n</tr>\n</table>\n\`\`\`\nrun it\n\`\`\``;
  const approved = printOf(of(text));
  const words = [...text.matchAll(/[\p{L}\p{N}]+(?![^<]*>)/gu)];
  assert.ok(words.length > 30);
  for (const { 0: word, index } of words) {
    const changed = `${text.slice(0, index)}${word}z${text.slice(index + word.length)}`;
    if (word === "Ana" || (/^(?:1|2)$/.test(word) && /^\.\s/.test(text.slice(index + 1)))) continue;
    assert.notEqual(printOf(of(changed)), approved, `${word} at ${index}`);
  }
  const lines = of(text).rows.length;
  assert.equal(lines, 8, "the name and seven lines");
});

test("the name and the Description are part of it, and a literal sign in Description is a letter", () => {
  const page = (description: unknown[], name = "Monthly report") => pageOf({ properties: { "Nombre": { type: "title", title: [{ plain_text: name }] }, "Descripción": { type: "rich_text", rich_text: description } } }, "");
  const piece = (plain_text: string, more: object = {}) => ({ type: "text", plain_text, annotations: {}, href: null, ...more });
  const print = (...given: Parameters<typeof page>) => printOf(processText(page(...given)));
  const first = print([piece("1. Check it\n2. Send *5*")]);
  assert.equal(print([piece("1. Check it\n2. "), piece("Send *5*", { annotations: { bold: true } })]), first);
  for (const other of [[piece("1. Check it\n2. Send *6*")], [piece("1. Check it\n2. Send 5")], [piece("2. Send *5*\n1. Check it")], [piece("1. Check it\n2. "), piece("Send *5*", { annotations: { strikethrough: true } })], [piece("1. Check it\n2. "), piece("Send *5*", { href: "https://x.example" })]]) assert.notEqual(print(other), first);
  assert.notEqual(print([piece("1. Check it\n2. Send *5*")], "Monthly report, sent"), first);
  assert.equal(shownText(processText(page([piece("1. Check it\n2. Send *5*")]))), "1. Check it\n2. Send *5*");
  assert.throws(() => page(Array.from({ length: 25 }, () => ({ type: "mention", plain_text: "Ana", mention: { user: { id: "u1" } } }))), NotWhole);
});

test("what is shown is what is compared: addresses, hidden characters and what isn't read", () => {
  const read = of(`Use [the form](https://x.example/a) and <mention-page url="https://www.notion.so/${PAGE_A}">Rules</mention-page>.\n![Chart](${S3}?X-Amz-Date=1)\nSend\u202e it, 👩‍💻\n\t- [x] ~~Old~~`);
  assert.equal(shownText(read), `Use [the form](https://x.example/a) and @[Rules](${PAGE_A}).\n@[image: Chart](${S3})\nSend[U+202E] it, 👩‍💻\n  - [x] ~~Old~~`);
  assert.deepEqual(read.beside.map(({ kind, name }) => [kind, name]), [["page", "Rules"], ["link", "the form"], ["image", "Chart"]]);
  for (const broken of ["<unknown url=\"https://www.notion.so/x\" alt=\"button\"/>", "```\nnever closed", "<table>\n<tr>\n<td>A</td>", "<details><summary>Never</summary>send</details>", "<callout>Never send</callout>", "Do <b>never</b> send", "Do <b>send", "send</b>", "<file src=\"https://x.example/a\">See [it](https://x.example/b)</file>"]) assert.throws(() => of(broken), NotWhole, broken);
});

test("a mention in Description counts when it is crossed out, and a page of another name doesn't", () => {
  const mention = (struck: boolean, name = "Rules") => printOf(processText(pageOf({ properties: { Description: { type: "rich_text", rich_text: [{ type: "mention", plain_text: name, annotations: { strikethrough: struck }, mention: { page: { id: PAGE_A } } }] } } }, "")));
  assert.notEqual(mention(true), mention(false));
  assert.equal(mention(false), mention(false, "Rules 2027"));
});

test("a character with no shape is shown by its code wherever it is, and an emoji keeps its own", () => {
  const hidden = ["\r", "\u2028", "\u2029", "\u0085", "\v", "\f", "\u202e", "\u3164", "\u2800", "\u{e0041}"];
  for (const character of hidden) {
    const code = `[U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}]`;
    assert.equal(shownText(of(`\`\`\`\nall${character}safe\n\`\`\``)), `\`\`\`\nall${code}safe\n\`\`\``, code);
    assert.ok(!shownText(of(`send${character}it`)).includes(character), code);
  }
  assert.equal(shownText(of("```\n\ta ❤\ufe0f 👩‍💻\n```")), "```\n\ta ❤\ufe0f 👩‍💻\n```");
  assert.equal(shownText(of("```\r\na\r\n```")), "```\na\n```");
});

const RULES = "Always do this:\n\t- tell the team\nNever do this:\n\t- send it to the client";

test("the question shows the whole new text, and each change where it is", () => {
  const line = (mark: string, text: string): string => `${mark.padEnd(12)}${text}`;
  assert.equal(asked(RULES, "Always do this:\n\t- tell the team\n\t- send it to the client\nNever do this:"), [
    line("", "Always do this:"), line("", "  - tell the team"), line("moved away", "Never do this:"), line("moved away", "  - send it to the client"), line("moved here", "  - send it to the client"), line("moved here", "Never do this:"),
  ].join("\n"));
  const [always, never] = ["Always do this:\n\t- tell the team\n\t- call them\nNever do this:\n\t- send it to the client", `${RULES}\n\t- call them`].map((after) => asked(RULES, after));
  assert.notEqual(always, never);
  assert.equal(never, [line("", "Always do this:"), line("", "  - tell the team"), line("", "Never do this:"), line("", "  - send it to the client"), line("added", "  - call them")].join("\n"));
  assert.equal(asked("One\nTwo 3\nFour", "One\nTwo 30"), [line("", "One"), line("taken out", "Two 3"), line("taken out", "Four"), line("added", "Two 30")].join("\n"));
  assert.equal(asked("One\nTwo 3\nFour", "One\nTwo 30\nFour"), [line("", "One"), line("was", "Two 3"), line("now", "Two 30"), line("", "Four")].join("\n"));
  assert.equal(asked("One", "One\n```\na\nb\n```"), [line("", "One"), ...["```", "a", "b", "```"].map((code) => line("added", code))].join("\n"));
});

test("a line that stays under another heading is marked as moved", () => {
  const [before, after] = ["## Always\ntell\n## Never\nsend\npay", "## Always\ntell\nsend\n## Never\npay"];
  assert.match(asked(before, after), /moved here {2}send/);
  assert.doesNotMatch(asked(before, after), /moved here {2}pay/);
  assert.equal(asked("## Steps\nsend", "## Steps 2027\nsend"), "was         ## Steps\nnow         ## Steps 2027\n            send", "a heading that is reworded moves nothing");
});

test("a word moved between the name, the Description and the text reads differently", () => {
  const before = of("Two", { description: "One" });
  const shown = [of("One\nTwo", { description: "" }), of("", { description: "One\nTwo" }), of("Two", { description: "One", title: "Other" })].map((now) => markedText(markedRows(before, now)));
  assert.equal(new Set(shown).size, 3);
  assert.match(shown[2]!, /^Name:\nwas {9}Monthly report\nnow {9}Other\nDescription:\n {12}One\nText:\n {12}Two$/);
});

test("two different new texts never give the same question", () => {
  let state = 7;
  const roll = (of: number): number => { state = (state * 1_103_515_245 + 12_345) % 2_147_483_648; return Math.floor(state / 65_536) % of; };
  const LINES = ["Always do this:", "Never do this:", "- tell", "- send", "- [ ] send", "- [x] send", "1. tell", "2. send", "send", "\\- send", "\\1. tell", "1\\. tell", "- \\[ \\] send", "## Always", "## Never", "+ 5", "> 5", "- 5", "5", "```\nsend\n```", "\\`\\`\\`", "| tell | send |", "<table>\n<tr>\n<td>tell</td>\n<td>send</td>\n</tr>\n</table>",
    "[Ana](user://u1)", "<mention-user url=\"user://u1\">Ana</mention-user>", "<mention-user url=\"user://u2\">Ana</mention-user>", "Ana", `<mention-page url="https://www.notion.so/${PAGE_A}">R</mention-page>`, `[R](https://www.notion.so/${PAGE_A})`, `[R](https://www.notion.so/${PAGE_A}#${PAGE_B})`, `@[R](https://www.notion.so/${PAGE_A})`, "<table>\n<tr>\n<td>a<br>b</td>\n</tr>\n</table>", "<table>\n<tr>\n<td>a\\<br\\>b</td>\n</tr>\n</table>", `\\@\\[R\\]\\(${PAGE_A}\\)`, "![a](https://x.example/a)", "[image: a](https://x.example/a)", "<mention-date start=\"2027-03-03\"/>", "2027-03-03", "added       tell", "            tell", "was"];
  const nested = (line: string, depth: number): string => line.split("\n").map((each) => `${"\t".repeat(depth)}${each}`).join("\n");
  const random = (): string[] => Array.from({ length: 2 + roll(5) }, () => nested(LINES[roll(LINES.length)]!, roll(3)));
  const edit = (lines: readonly string[]): string[] => {
    const out = [...lines];
    for (let times = 1 + roll(3); times > 0; times -= 1) {
      const [at, to] = [roll(out.length + 1), roll(out.length + 1)];
      const kind = roll(4);
      if (kind === 0) out.splice(at, 0, nested(LINES[roll(LINES.length)]!, roll(3)));
      else if (kind === 1) out.splice(at, 1);
      else if (kind === 2) out.splice(to, 0, ...out.splice(at, 1));
      else if (out[at] !== undefined) out[at] = nested(out[at]!, 1);
    }
    return out;
  };
  let different = 0;
  for (let round = 0; round < 400; round += 1) {
    const text = random();
    const approved = of(text.join("\n"), { description: roll(2) === 0 ? "" : "send" });
    const seen = new Map<string, string>();
    for (let times = 0; times < 40; times += 1) {
      const after = edit(text).join("\n");
      const now = of(after, { description: ["", "send", "tell"][roll(3)]! });
      if (printOf(now) === printOf(approved)) continue;
      const question = markedText(markedRows(approved, now));
      const before = seen.get(question);
      assert.ok(before === undefined || before === printOf(now), `${text.join("\n")}\n=>\n${after}\n=>\n${question}`);
      assert.notEqual(changesBetween(approved, now).length, 0);
      if (before === undefined) different += 1;
      seen.set(question, printOf(now));
    }
    const at = roll(text.length + 1);
    const each = new Map<string, string>();
    for (const line of LINES) {
      const now = of([...text.slice(0, at), line, ...text.slice(at)].join("\n"));
      const question = markedText(markedRows(approved, now));
      assert.ok([undefined, printOf(now)].includes(each.get(question)), `${line} at ${at}\n=>\n${question}`);
      each.set(question, printOf(now));
    }
  }
  assert.ok(different > 5_000, String(different));
});
