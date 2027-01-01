import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { WINDOW_SECONDS } from "../src/lib/token-window.ts";
import { notionTokenTexts, tokenWindowTexts } from "../src/text/access.ts";
import { attentionTexts } from "../src/text/status.ts";

const root = join(import.meta.dirname, "..");
const setup = (name: string) => readFileSync(join(root, "brain/brain-setup", name), "utf8");
const TOKEN = setup("references/notion-token.md");
const SPANISH = setup("references/es.md").split("\n## notion-token.md\n")[1]!.split("\n## ")[0]!;
const MAIN = setup("SKILL.md");
const part = (from: string, to: string) => TOKEN.slice(TOKEN.indexOf(from), TOKEN.indexOf(to));

test("the token is asked about once, after the map was seen in Notion and before the private copy, whatever the schedule (0199 §1)", () => {
  assert.match(MAIN, /\*\*Between 3 and 4, the Notion token,\*\* once/);
  const notion = setup("references/notion.md");
  assert.ok(notion.indexOf("map-shown") < notion.indexOf("Then the Notion token, asked once"));
  assert.match(TOKEN, /Skip it in silence when `notion_token\.name` is set, or when `brain log find setup` has a line with `step=notion-token`, whatever its result\./);
  assert.doesNotMatch(setup("references/the-end.md"), /notion-token\.md|\*\*The Notion token/, "the end offers no token");
  assert.doesNotMatch(TOKEN, /\bschedule\b/i, "the schedule plays no part");
  assert.match(TOKEN, /Never in a scheduled run\./);
});

test("later and no both let setup go on, and only a no is recorded as one", () => {
  for (const answer of ["`step=notion-token result=failed reason=later`", "`step=notion-token result=declined reason=no`", "`step=notion-token result=declined reason=not-owner`"]) assert.ok(TOKEN.includes(answer), answer);
  assert.match(TOKEN, /and go on with setup/);
  assert.match(setup("references/report.md"), /^\| `later` \|/m);
});

test("someone who doesn't own the space reads both warnings before any step, and the owner isn't offered that kind", () => {
  for (const text of [TOKEN, SPANISH]) {
    const steps = text.indexOf("www.notion.so/developers/tokens");
    const warnings = text === TOKEN ? ["It reaches everything you can see in that Notion", "It lasts one year at most"] : ["Llega a todo lo que tú puedes ver en ese Notion", "Dura un año como máximo"];
    for (const warning of warnings) assert.ok(text.indexOf(warning) !== -1 && text.indexOf(warning) < steps, warning);
  }
  assert.match(TOKEN, /\*\*The owner,\*\* on "now"\. Never offer them the other kind\./);
  assert.doesNotMatch(part("**The owner,**", "**Someone whose Notion"), /personal access token/);
  assert.match(TOKEN, /Notion doesn't let them: .*Log it as "later"\./);
});

test("no text says that the window opens on Windows, and the line for PowerShell is given with the try (0199 §2)", () => {
  const windows = part("**On Windows,**", "**Read the answer");
  assert.match(windows, /never say that it opens/);
  assert.match(windows, /I'll try to open a password window\. If one appears/);
  assert.match(windows, /& "<launcher>" notion token set --brain "<brain folder>"/);
  assert.match(SPANISH, /Voy a intentar abrir una ventana de contraseña\. Si aparece una/);
  for (const file of ["spec/setup.md", "spec/cli/notion-token.md"]) assert.match(readFileSync(join(root, file), "utf8"), /On Windows(?:\*\*)? nobody has seen (?:it|the window) open yet/, file);
});

test("each way the window can end has its own next step, and only the brain's status says that a token is saved", () => {
  for (const reason of [...Object.keys(tokenWindowTexts.all.en.ended), "sandbox", "INPUT_INVALID", "NOTION_UNREACHABLE", "SECRET_STORE_UNAVAILABLE"]) assert.ok(part("| The command answers |", "**The line for a terminal**").includes(`\`${reason}\``), reason);
  assert.match(TOKEN, /The token is saved when the command says `saved` and `notion_token` has `state` `saved` and `path` `program`\..*For one that replaces another it can't/);
  assert.ok(WINDOW_SECONDS < 120, "it closes before an app stops the command at two minutes");
});

test("in the ChatGPT app the permission is asked for with its reason before the command first runs, and its no lets setup go on", () => {
  const paste = part("## 3. Paste it", "**On a Mac,**");
  assert.match(paste, /first ask for permission to run the command outside it, .* with no try inside\. The reason: "Open a window for your Notion token, and check it with Notion"/);
  assert.match(setup("references/permission.md"), /^\| the window for the Notion token \(log it as "later".*Setup goes on without it/m);
  assert.match(TOKEN, /Again after their yes: the line for a terminal, or "later"/);
});

test("a token pasted in the chat isn't used or repeated, and the user is told to replace it", () => {
  const pasted = TOKEN.slice(TOKEN.indexOf("## A token pasted in the chat"));
  assert.match(pasted, /Don't use it, repeat it or save it anywhere, not even a part of it/);
  assert.match(pasted, /it needs replacing/);
  assert.match(pasted, /refresh its API token/);
  assert.match(pasted, /revoke it and make a new one/);
});

test("no message says that the agent does what the program couldn't, and one that ran out is named with how to make another", () => {
  for (const said of [attentionTexts.all.en, attentionTexts.all.es]) {
    for (const text of [said.token_refused, said.token_missing]) assert.doesNotMatch(text, /your agent|tu agente/);
    assert.match(said.token_refused, /runs out within a year.*a new one|caduca como mucho al año.*uno nuevo/);
  }
  for (const said of [notionTokenTexts.all.en, notionTokenTexts.all.es]) assert.doesNotMatch(said.through("x"), /your agent|tu agente/);
  assert.match(part("## A new token in place of the old one", "## A token pasted in the chat"), /it lasts one year at most, so it may have run out/);
});

test("with no token on the hosted connection nothing is taken in, setup says once what stays only in Notion, and a no gets no offer (0199 §4)", () => {
  const before = part("## What was in Notion before", "## 2. Make it in Notion");
  assert.match(before, /\*\*No token, on the hosted connection:\*\* take in nothing, and never read the rows one by one yourself\./);
  assert.match(before, /after "later": "The <n> other things in your Notion are still only there, not in your brain\. Once your token is saved, I'll show you one list/);
  assert.match(before, /after a no: "[^"]*stay only there, not in your brain: bringing them in needs the token\." Nothing more, and no offer\./);
  assert.match(before, /\*\*The token is saved:\*\* `brain sync pull [^`]*`, then the list, by brain-sync references\/first-list\.md\./);
  assert.match(SPANISH, /Las otras <n> cosas de tu Notion se quedan solo ahí, no en tu cerebro/);
});
