import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = async (path: string) => (await readFile(join(root, path), "utf8")).replaceAll("\r\n", "\n");
const GUIDES = [
  "brain/brain-howto/references/guide.md", "brain/brain-howto/references/es/guide.md", "brain/brain-howto/references/everyday-guide.md", "brain/brain-howto/references/es/everyday-guide.md",
  "docs/setup.md", "docs/es/setup.md", "README.md", "docs/es/README.md", "docs/chatgpt.md", "docs/meetings-from-other-tools.md", "PRIVACY.md",
];
const LEFT = /Notion Brain Assistant|[Cc]ontext pack|[Pp]aquetes? de contexto|Claude Desktop|`packs\/`|brain (?:pack|mcp)\b|Fix this\b|\bAccepted at\b/;
const SAYS_IT_LEFT = /0\.26\.0|no longer|ya no (?:son|forman|es)|earlier version|versiones anteriores|[Ii]f you made a|[Ss]i (?:creaste|hiciste) (?:un|tu)|uploaded|subiste|subido|makes no new|no crea|no hace (?:más|paquetes)/;

function leftAndNotSaid(text: string): string[] {
  let heading = "";
  return text.split("\n").filter((line) => {
    if (/^#+ /.test(line)) heading = line;
    return LEFT.test(line) && !SAYS_IT_LEFT.test(line) && !SAYS_IT_LEFT.test(heading);
  });
}

test("no guide names what left in 0.26.0 as something there is, in either language (0194, 0195)", async () => {
  for (const path of GUIDES) {
    const text = await read(path);
    assert.deepEqual(leftAndNotSaid(text), [], path);
  }
  for (const planted of ["Click the button of your Notion Brain Assistant.", "Say \"make a context pack\" for ChatGPT.", "Pide un paquete de contexto."]) assert.equal(leftAndNotSaid(`## The daily phrases\n${planted}`).length, 1, planted);
});

const WITHOUT: Array<[path: string, heading: string, says: RegExp[]]> = [
  ["brain/brain-howto/references/guide.md", "## Your Notion token", [/\*\*Without it, on Notion's hosted connection\*\*/, /what you write in Notion doesn't come in/, /adds the tasks a catch-up makes/]],
  ["brain/brain-howto/references/es/guide.md", "## Tu token de Notion", [/\*\*Sin él, con la conexión alojada de Notion\*\*/, /lo que escribes en Notion no entra/, /añade a tu Notion las tareas que salen de un Ponte al día/]],
  ["docs/setup.md", "## Your Notion token", [/On Notion's hosted connection the brain can't catch up/, /A scheduled run doesn't read Notion/]],
  ["docs/es/setup.md", "## Tu token de Notion", [/Con la conexión alojada de Notion, el cerebro no puede ponerse al día/, /Una ejecución programada no lee Notion/]],
];
const DOES_IT_ANYWAY = /reads and writes Notion (?:for the brain |itself )?through your agent|your agent keeps doing (?:this|the work) as before|lee y escribe en Notion (?:para el cerebro |a través de tu agente)|tu agente lo sigue haciendo como antes/;

test("each guide says what a brain with no token can't do on the hosted connection, and none says the agent does it all the same (0199)", async () => {
  for (const [path, heading, says] of WITHOUT) {
    const text = await read(path);
    const part = text.slice(text.indexOf(`\n${heading}\n`) + 1).split(/\n## /)[0]!;
    for (const words of says) assert.match(part, words, path);
  }
  for (const path of GUIDES) assert.doesNotMatch(await read(path), DOES_IT_ANYWAY, path);
});

test("only a private copy on GitHub is called a backup, and going on without it is offered (0199)", async () => {
  for (const [path, counts, without] of [
    ["brain/brain-howto/references/guide.md", "Only a private copy on GitHub counts as your backup", "go on without it"],
    ["brain/brain-howto/references/es/guide.md", "Solo una copia privada en GitHub cuenta como copia de seguridad", "sigue sin ella"],
    ["docs/setup.md", "It is the only copy that counts as a backup", "go on without it"],
    ["docs/es/setup.md", "Es la única copia que cuenta como copia de seguridad", "sigue sin ella"],
  ] as const) {
    const text = await read(path);
    assert.ok(text.includes(counts) && text.includes(without), path);
  }
});

test("no guide says that a folder's plan or issues become Notion tasks, and both say what a yes to a link does in two parts (0203)", async () => {
  for (const path of GUIDES) {
    assert.doesNotMatch(await read(path), /plan can become (?:separate )?tasks|plan acordado puede convertirse|"1, 2"|“1, 2”|«1, 2»/, path);
  }
});
