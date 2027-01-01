import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { carriedText } from "../src/lib/carried-text.ts";

const MARK = `^[src-ex1a3b4c#¶1:${"0a".repeat(4)}]`;

test("carried text: a link to a file of the brain becomes its text, a bare path a note, a passage mark goes, and an id and a web link stay", () => {
  const root = join(import.meta.dirname, "no-such-brain");
  const carried = carriedText(root, ["knowledge/people/ana.md", "projects/acme/project.md"], ["knowledge/decisions/quokka.md", "projects/quokka/project.md"]);
  const cases: Array<[string, string]> = [
    ["Follow [the auth decision](../../knowledge/decisions/use-auth.md), see dec-7k2m9q4x", "Follow the auth decision, see dec-7k2m9q4x"],
    ['[Ana [the PM]](<knowledge/people/ana.md> "Ana") leads', "Ana [the PM] leads"],
    ["[Ana](./ana.md#role) and [gone](../gone/x.md)", "Ana and gone"],
    ["Not [The quokka](../decisions/quokka.md) or [Quokka [x]](knowledge/decisions/Quokka.md?a#b)", "Not a note or a note"],
    ["[Quokka](../../projects/quokka/) and [../decisions/use-auth.md](../decisions/use-auth.md)", "a note and a note"],
    ["Read knowledge/decisions/use-auth.md, `ana.md`. And **../decisions/gone.md**—now", "Read a note, `a note`. And **a note**—now"],
    ["See knowledge\\decisions\\use-auth.md:12, sources/files/plan.pdf and projects/acme", "See a note, a note and a note"],
    ["knowledge/decisions/salary-is-95k and knowledge/decisions/use%2Dauth.md", "a note and a note"],
    [`${join(root, "knowledge/decisions/use-auth.md")} is it`, "a note is it"],
    [`Launch in May. ${MARK} Then rest${MARK}`, "Launch in May. Then rest"],
    ["See [the docs](https://example.invalid/knowledge/ana.md) or https://example.invalid/a/b.md", "See [the docs](https://example.invalid/knowledge/ana.md) or https://example.invalid/a/b.md"],
    ["Design and/or build 24/7, CI/CD, 10/12/2026, areas/projects ^[inferred]", "Design and/or build 24/7, CI/CD, 10/12/2026, areas/projects ^[inferred]"],
    ["Start at src/index.ts on React/Node.js, see [the code](src/index.ts) and knowledge/decisions", "Start at src/index.ts on React/Node.js, see [the code](src/index.ts) and knowledge/decisions"],
    ["[The plan](../../sources/files/plan.pdf), ../files/plan.pdf, log/salary and src/salary.md", "The plan, a note, a note and a note"],
    ["~/notes/x.md, /srv/shared/x.md and x@example.md", "~/notes/x.md, /srv/shared/x.md and x@example.md"],
  ];
  for (const [text, expected] of cases) assert.equal(carried(text, "knowledge/people/maria.md"), expected);
});

test("a path in any folder of schema §2's tree is a file of the brain", async () => {
  const schema = await readFile(join(import.meta.dirname, "..", "spec", "schema.md"), "utf8");
  const tree = /^## 2\. Folder layout\n\n```text\n([\s\S]*?)```/m.exec(schema)![1]!;
  const folders = [...new Set([...tree.matchAll(/^├── ([\w.]+)\/|^└── ([\w.]+)\//gm)].map((match) => match[1] ?? match[2]!))];
  assert.ok(folders.includes("_agreed") && folders.includes("_connected") && folders.includes(".claude"), folders.join(", "));
  const carried = carriedText(join(import.meta.dirname, "no-such-brain"), [], []);
  assert.deepEqual(folders.filter((folder) => carried(`See ${folder}/quokka.json`, "AGENTS.md") !== "See a note"), []);
});
