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

const PROMISE_EN = /next (?:\*\*)?[“"]?catch[- ]up|next (?:publish|sync)\b|catch-up (?:then )?(?:takes|took|applies|writes|fills|reads|offers|asks)|[Ss]ync with Notion|weekly review (?:writes|is written)|what you(?:'ve| have) marked ready|[“"*]Catch up/i;
const PROMISE_ES = /pr[óo]xim[oa] (?:«)?(?:ponte al día|sincronización|vez que se publi)|ponte al día (?:lo |la |las |los |te )?(?:procesa|aplica|escribe|lee|rellena|ofrece|toma|pregunta)|sincroniza con Notion|«Ponte al día»|publica (?:tu|el) cerebro|lo que marcaste como Listo/i;
const TOKEN_CONDITION = /needs (?:\[)?(?:your|a) Notion token|hace falta (?:\[)?tu token de Notion|necesita un token de Notion/;
const NOT_ABOUT_READING_NOTION: Record<string, RegExp> = {
  "brain/brain-howto/references/guide.md": /^#+ (?:Setting up your brain|Mail you label in Gmail|Your brain on another computer|Updating, and uninstalling)$/,
  "brain/brain-howto/references/es/guide.md": /^#+ (?:Configurar tu cerebro|Correo que etiquetas en Gmail|Tu cerebro en otro equipo|Actualizar y desinstalar)$/,
  "brain/brain-howto/references/everyday-guide.md": /^$/,
  "brain/brain-howto/references/es/everyday-guide.md": /^#+ Los nombres de las skills/,
  "docs/setup.md": /^#+ (?:Your brain is in a folder your Mac protects|What a scheduled run may not change|A missed run|Mail you label in Gmail|The Free plan's limit|What each version changed|Going back to an earlier version)/,
  "docs/es/setup.md": /^#+ (?:Tu cerebro está en una carpeta que tu Mac protege|Qué no puede cambiar una ejecución|Una ejecución que faltó|Correo que etiquetas en Gmail|El límite del plan gratuito|Qué cambió en cada versión|Volver a una versión anterior)/,
  "docs/chatgpt.md": /^$/,
  "docs/meetings-from-other-tools.md": /^$/,
  "notion/pasting-the-minutes-prompt.md": /^$/,
};

function promisesWithNoCondition(text: string, promise: RegExp, exempt: RegExp): string[] {
  const parts: Array<{ heading: string; lines: string[] }> = [{ heading: "", lines: [] }];
  let fenced = false;
  for (const line of text.split("\n")) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (!fenced && /^#+ /.test(line)) parts.push({ heading: line, lines: [] });
    else parts.at(-1)!.lines.push(line);
  }
  return parts.filter(({ heading, lines }) => !exempt.test(heading) && !TOKEN_CONDITION.test(lines.join("\n")) && lines.some((line) => promise.test(line))).map(({ heading }) => heading);
}

test("each part of a guide that says what a catch-up reads in Notion, or what is published, says that it needs the token (0199)", async () => {
  for (const [path, exempt] of Object.entries(NOT_ABOUT_READING_NOTION)) {
    assert.deepEqual(promisesWithNoCondition(await read(path), path.includes("/es/") ? PROMISE_ES : PROMISE_EN, exempt), [], path);
  }
  assert.deepEqual(promisesWithNoCondition("## Your review\nThen set it Ready. The next catch-up takes it in.", PROMISE_EN, /^$/), ["## Your review"]);
  assert.deepEqual(promisesWithNoCondition("## Tu revisión\nEl próximo Ponte al día la procesa.", PROMISE_ES, /^$/), ["## Tu revisión"]);
});

test("the lines on the schedule and on sharing a note again each say it themselves", async () => {
  for (const [path, lines] of [["docs/setup.md", [/^12\. \*\*The schedule\./, /^    - \*\*What runs\./, /^- \*\*To share it again:/]], ["docs/es/setup.md", [/^12\. \*\*El horario\./, /^    - \*\*Qué se ejecuta\./, /^- \*\*Para compartirla otra vez:/]], ["docs/meetings-from-other-tools.md", [/^Open the meeting, read the minutes/]]] as const) {
    const all = (await read(path)).split("\n");
    for (const start of lines) assert.match(all.find((line) => start.test(line)) ?? "", TOKEN_CONDITION, `${path}: ${start}`);
  }
});

test("every computer moves with 0.25.0 first, and leaves it out only for a brain that needs 0.26.0 or later", async () => {
  assert.match(await read("docs/setup.md"), /Leave `@0\.25\.0` out of the second line only when a message says that this brain's skills need 0\.26\.0 or later/);
  assert.match(await read("docs/es/setup.md"), /Quita `@0\.25\.0` de la segunda línea solo cuando un mensaje dice que las skills de este cerebro necesitan la 0\.26\.0 o una versión posterior/);
});

test("with the brain on more than one computer, the pull comes before both upgrades, and a refusal stops there without a promise", async () => {
  for (const [path, one, skip, move, refuses] of [
    ["docs/setup.md", "### The same brain on more than one computer", /^Skip this if your brain is on one computer\./m, /run `git pull --ff-only` in your brain's folder before the three lines/, /^\*\*If Git refuses,\*\*.*Stop there, don't upgrade this computer yet/m],
    ["docs/es/setup.md", "### El mismo cerebro en más de un equipo", /^Sáltate esto si tu cerebro está en un solo equipo\./m, /ejecuta `git pull --ff-only` en la carpeta de tu cerebro antes de las tres líneas/, /^\*\*Si Git no lo acepta,\*\*.*Para ahí, no actualices todavía este equipo/m],
  ] as const) {
    const text = await read(path);
    const part = (text.split(`${one}\n`)[1] ?? "").split("\n### ")[0]!;
    assert.match(part, skip, path);
    assert.match(part, /```sh\ngit pull --ff-only\n```/, path);
    assert.match(part, refuses, path);
    assert.doesNotMatch(part, /fix my backup|arregla mi copia/i, path);
    assert.match(text, move, path);
  }
});
