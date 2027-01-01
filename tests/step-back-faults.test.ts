import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, test } from "node:test";

import { removeTemplate } from "./edits-world.ts";
import { goesWrong } from "./step-back-stories.ts";

after(removeTemplate);

const PROJECT = "projects/acme-website/project.md";
const change = (path: string, how: (text: string) => string) => async (dir: string): Promise<void> => {
  const text = await readFile(join(dir, path), "utf8");
  assert.notEqual(how(text), text, path);
  await writeFile(join(dir, path), how(text));
};

test("a planted fault is caught: the step back loses a value of a note", async () => {
  assert.match(await goesWrong({ language: "en", breaks: { after: "back", how: change(PROJECT, (text) => text.replace(/^client: .*\n/m, "")) } }), /^going back changed projects\/acme-website\/project\.md/);
});

test("a planted fault is caught: the step back leaves a note as if nothing of it had been sent", async () => {
  assert.match(await goesWrong({ language: "en", breaks: { after: "back", how: change(PROJECT, (text) => text.replace(/^ {2}Client: .*\n(?: {4}.*\n)*/m, "")) } }), /^(?:going back changed|0\.25\.0 would send)/);
});

test("a planted fault is caught: coming forward again forgets the user's answer on edits in Notion", async () => {
  assert.match(await goesWrong({ language: "en", uses: [], breaks: { after: "forward", how: change("brain.json", (text) => text.replace(/,?\s*"notion_edits": true/, "")) } }), /^the settings came back as/);
});
