import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { signInTexts } from "../src/text/schedule.ts";
import { backupTexts } from "../src/text/status.ts";
import { packageNamedIn } from "./area-name.ts";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8").replaceAll("\r\n", "\n");
const SETUP = "brain/brain-setup";
const reference = (name: string) => read(`${SETUP}/references/${name}`);

const between = (text: string, start: string, end: string) => {
  const from = text.indexOf(start);
  const to = text.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `${start} … ${end}`);
  return text.slice(from, to);
};

const STEPS = {
  "SKILL.md": between(read(`${SETUP}/SKILL.md`), "# Set up my brain", "## Asked outside the steps"),
  "prerequisites.md": reference("prerequisites.md"),
  "map.md": reference("map.md"),
  "private-copy.md": reference("private-copy.md"),
  "notion.md": between(reference("notion.md"), "# Step 3: the map in Notion", "# When the user asks for it"),
};

const spanishFile = (name: string) => reference("es.md").split(/^## (?=\S+\.md$)/m).find((part) => part.startsWith(`${name}\n`)) ?? "";
const SPANISH_STEPS = {
  "SKILL.md": spanishFile("SKILL.md"),
  "prerequisites.md": spanishFile("prerequisites.md"),
  "map.md": spanishFile("map.md"),
  "private-copy.md": spanishFile("private-copy.md"),
  "notion.md": between(spanishFile("notion.md"), "### 1. Their own space", "### The minutes prompt"),
};

function saidToTheUser(text: string): string[] {
  const blocks = [...text.matchAll(/^ *```text\n([\s\S]*?)\n *```$/gm)].map(([, block]) => block!);
  const prose = text.replace(/^ *```[\s\S]*?^ *```$/gm, "").replace(/`[^`]*`/g, "");
  const quoted = [...prose.matchAll(/^ *> (.+)$/gm)].map(([, line]) => line!);
  const sentences = [...prose.matchAll(/(?<=[\s(*:])"([A-Z][^\n]*?[.?!])"(?=[\s.,;)|]|$)/gm)].map(([, sentence]) => sentence!);
  return [...blocks, ...quoted, ...sentences];
}

const spanishTexts = (part: string) => [
  ...[...part.matchAll(/^- ".+?" → (.+)$/gm)].map(([, text]) => text!),
  ...[...part.matchAll(/^```text\n([\s\S]*?)\n```$/gm)].map(([, block]) => block!),
];

const EVERY_TEXT = [
  ...Object.entries(STEPS).flatMap(([file, text]) => saidToTheUser(text).map((said) => [file, said] as const)),
  ...Object.entries(SPANISH_STEPS).flatMap(([file, part]) => spanishTexts(part).map((said) => [`es.md, ${file}`, said] as const)),
];

test("the texts of the first four steps are found in both languages, so the checks below read something", () => {
  for (const [file, text] of Object.entries(STEPS)) assert.ok(saidToTheUser(text).length >= 2, file);
  for (const [file, part] of Object.entries(SPANISH_STEPS)) assert.ok(spanishTexts(part).length >= 2, `es.md, ${file}`);
  assert.ok(EVERY_TEXT.some(([, said]) => said.startsWith("Hello! Your brain is empty")) && EVERY_TEXT.some(([, said]) => said.startsWith("¡Hola! Tu cerebro está vacío")));
});

test("no text of setup's steps asks about credits, Notion's AI or a paid plan (0163 §10, CC-611)", () => {
  for (const [file, said] of EVERY_TEXT) assert.doesNotMatch(said, /credit|crédito|Notion AI|Notion Brain Assistant|Business|Enterprise|transcri/i, `${file}: ${said}`);
});

test("no text of the skill says that credits have to be bought, or asks for them (CC-612's facts, CC-611)", () => {
  for (const name of ["SKILL.md", ...readdirSync(join(root, SETUP, "references")).map((file) => `references/${file}`)]) {
    const text = read(`${SETUP}/${name}`);
    assert.doesNotMatch(text, /with Notion credits|con créditos de Notion|[Ww]ithout (?:Notion )?credits|sin créditos|you have (?:Notion )?credits|tienes créditos|(?:buy|purchase) (?:Notion )?credits|compr\w+ créditos/, name);
  }
});

test("the steps tell the user nothing in Git's words, and name one brain (0188 §3)", () => {
  for (const [file, said] of EVERY_TEXT) {
    assert.doesNotMatch(said, /\bgit\b|\bcommit|\bpush|\brepo|\bbranch|\bremote\b|\borigin\b|\brama\b|repositorio|pull request/i, `${file}: ${said}`);
    assert.doesNotMatch(said, /(?:local|cloud) brain|cerebro (?:local|en la nube)/i, `${file}: ${said}`);
  }
});

test("the words for where each thing is are the contract's, in both languages (spec/setup.md §19.9)", () => {
  const contract = [...between(read("spec/setup.md"), "### 19.9 ", "### 19.10 ").matchAll(/^\| ([a-z][^|]+) \| ([a-z][^|]+) \| /gm)].map(([, en, es]) => [en!, es!]);
  assert.equal(contract.length, 6);
  const skill = [...between(read(`${SETUP}/SKILL.md`), "## Where each thing is", "## The `setup` log line").matchAll(/^\| ([a-z][^|]+) \| /gm)].map(([, en]) => en!);
  assert.deepEqual(skill, contract.map(([en]) => en));
  assert.deepEqual([...reference("es.md").matchAll(/^\| ([a-z][^|]+) \| ([a-z][^|]+) \|$/gm)].map(([, en, es]) => [en!, es!]), contract);
});

test("the message on coming back is the contract's, in both languages, with the lengths it gives (spec/setup.md §19.8)", () => {
  const [, en, es] = /^\| (Welcome back\.[^|]+) \| (Hola de nuevo\.[^|]+) \|$/m.exec(read("spec/setup.md"))!;
  assert.ok(STEPS["SKILL.md"].includes(`\`\`\`text\n${en!.replaceAll("<br>", "\n")}\n\`\`\``));
  assert.ok(SPANISH_STEPS["SKILL.md"].includes(`\`\`\`text\n${es!.replaceAll("<br>", "\n")}\n\`\`\``));
  const lengths = [...STEPS["SKILL.md"].matchAll(/^- \*\*`([a-z-]+)`:\*\* "Next: .*about (\d+) minutes\. Shall we\?"$/gm)].map(([, step, minutes]) => [step!, Number(minutes)]);
  assert.deepEqual(lengths, [["map", 10], ["notion", 10], ["private-copy", 5], ["project", 15], ["answer", 10]]);
});

interface NotionMoment { incomplete: boolean; newCopy: boolean; connectedBefore: boolean; tools: boolean; copies: number; mapAgreedHere: boolean }
const FITS: ReadonlyArray<readonly [string, (moment: NotionMoment) => boolean]> = [
  ["finds a copy other than that one", ({ incomplete, newCopy }) => incomplete && newCopy],
  ["no other copy is found", ({ incomplete, newCopy }) => incomplete && !newCopy],
  ["the space was connected before", ({ connectedBefore }) => connectedBefore],
  ["finds one or more", ({ tools, copies }) => tools && copies > 0],
  ["the map was agreed in this chat", ({ mapAgreedHere }) => mapAgreedHere],
  ["the search finds none", ({ tools, copies }) => tools && copies === 0],
  ["no Notion tools", ({ tools }) => !tools],
];

test("the template's link is given only when no copy can be there already: a new chat looks for one, or asks (spec/setup.md §19.3)", () => {
  const part = between(STEPS["notion.md"], "## 1. Their own space", "## 2. Connect you to Notion");
  const rows = [...part.matchAll(/^ *\| (.+?) \| ((?:no link|the link|ask)\b.*) \|$/gm)].map(([, when, then]) => {
    const fits = FITS.filter(([words]) => when!.includes(words));
    assert.equal(fits.length, 1, when);
    return { fits: fits[0]![1], then: /^(no link|the link|ask)/.exec(then!)![0] };
  });
  assert.equal(rows.length, FITS.length);
  assert.ok(part.lastIndexOf(" |\n") < part.indexOf("Open this link and choose Duplicate"), "the look comes before the link");
  const does = (moment: Partial<NotionMoment>) => rows.find(({ fits }) => fits({ incomplete: false, newCopy: false, connectedBefore: false, tools: false, copies: 0, mapAgreedHere: false, ...moment }))?.then;
  assert.equal(does({ mapAgreedHere: true }), "the link");
  assert.equal(does({ mapAgreedHere: true, tools: true }), "the link");
  assert.equal(does({ mapAgreedHere: true, tools: true, copies: 1 }), "no link");
  assert.equal(does({ tools: true, copies: 1 }), "no link");
  assert.equal(does({ tools: true, copies: 2 }), "no link");
  assert.equal(does({ tools: true }), "ask");
  assert.equal(does({}), "ask");
  assert.equal(does({ connectedBefore: true }), "no link");
  assert.equal(does({ connectedBefore: true, incomplete: true }), "ask", "the copy that wasn't whole left its version behind (CC-746)");
  assert.equal(does({ connectedBefore: true, incomplete: true, tools: true, copies: 1 }), "ask");
  assert.equal(does({ connectedBefore: true, incomplete: true, tools: true, copies: 2, newCopy: true }), "no link");
  assert.match(part, /\*\*Brain Data\*\* and \*\*Datos del cerebro\*\*/);
});

test("in a new chat setup asks how far they got, says which copy it uses, and never picks between two, in both languages (spec/setup.md §19.3)", () => {
  const connect = between(STEPS["notion.md"], "## 2. Connect you to Notion", "## 3. Store the databases");
  assert.match(connect, /\*\*Found more than once:\*\*[^\n]*unless the latest `connect` line says `database-missing`\. Otherwise ask, and never pick one yourself/);
  for (const [texts, openings] of [
    [saidToTheUser(STEPS["notion.md"]), ["How far did we get in Notion?", "I'm in your Notion, and I don't see a copy", "I found a copy of the template", "I found more than one copy"]],
    [spanishTexts(SPANISH_STEPS["notion.md"]), ["¿Hasta dónde llegamos en Notion?", "Ya estoy en tu Notion y no veo ninguna copia", "Encontré una copia de la plantilla", "Encontré más de una copia"]],
  ] as const) for (const opening of openings) assert.equal(texts.filter((text) => text.trimStart().startsWith(opening)).length, 1, opening);
});

test("the map's step publishes What your brain knows with the map and gives its link, and says so when that page failed (spec/setup.md §19.3)", () => {
  const step = between(STEPS["notion.md"], "## 5. The map, once, and look at it", "4. In a space made from the template");
  const order = ["1. `brain views --json`: `page.id`", "2. `brain sync render --first --ids", "3. `brain sync render --pending", "`@notion_body`", "2. **Read it back.**", "`page.url` of `brain views --json`"].map((part) => step.indexOf(part));
  assert.ok(order.every((at, index) => at > (order[index - 1] ?? -1)), order.join(", "));
  assert.match(step, /\*\*Only What your brain knows fails:\*\* go on\. It never holds the map back, and nothing is logged as failed\./);
  for (const [texts, map, name, failed] of [
    [saidToTheUser(step), "Your map is in Notion: <link>.", '"What your brain knows"', "Nothing is lost: what it shows is in your brain"],
    [spanishTexts(SPANISH_STEPS["notion.md"]), "Tu mapa está en Notion: <link>.", "«Lo que sabe tu cerebro»", "No se ha perdido nada: lo que muestra está en tu cerebro"],
  ] as const) {
    const shown = texts.filter((text) => text.startsWith(map));
    assert.equal(shown.length, 2);
    for (const text of shown) assert.ok(text.includes(name), text);
    assert.deepEqual(shown.map((text) => text.includes(failed)), [false, true]);
  }
});

test("every note of the map names its source by id, which is how the page finds where it came from (key-layer.md §5.55.3)", () => {
  assert.match(STEPS["map.md"], /Every note lists it in `sources` by its id \(`src-…`\)/);
  assert.match(read("brain/ultimate-assistant/references/ramble.md"), /Every note of the map lists it in `sources`, by its id;/);
});

test("any first message goes on with setup, by the rules every session reads, and what the user came for goes first (spec/setup.md §19.8)", () => {
  const block = between(read("templates/brain/AGENTS.md"), "<!-- ultimate-brain:rules:start", "<!-- ultimate-brain:rules:end -->");
  assert.match(block, /\*\*While `brain status` says `setup\.finished` is false,\*\* any first message, "hello" too, continues with `brain-setup`, which does what they came for first\. Never in an unattended run or from a linked folder\./);
  const first = between(STEPS["SKILL.md"], "## The first message of a chat", "## The six steps");
  assert.ok(first.indexOf("**What they came for goes first.**") < first.indexOf("**Then go on from `setup.next`.**"));
});

test("the skill's texts and the rules block start the installer's program before they install one again (CC-607)", () => {
  for (const path of [`${SETUP}/SKILL.md`, "brain/brain-connect-notion/SKILL.md", "templates/brain/AGENTS.md"]) {
    const name = packageNamedIn(path);
    for (const launcher of [`~/Library/Application Support/${name}/bin/brain`, `%LOCALAPPDATA%\\${name}\\bin\\brain.cmd`]) assert.ok(read(path).includes(launcher), `${path}: ${launcher}`);
  }
});

test("a copy that anyone can open is never called private, nor the brain on this computer only, in both languages (spec/setup.md §19.4)", () => {
  const held = between(STEPS["SKILL.md"], "## Nothing more goes in before the private copy", "## Where each thing is");
  assert.match(held, /\*\*Anyone can open the copy\*\* \(the check, or `in_private_copy: null`\): say the check's words, never "private" or "on this computer only"\./);
  const row = STEPS["private-copy.md"].split("\n").find((line) => line.startsWith("| `isPrivate` is `false` |"))!;
  const said = saidToTheUser(row);
  assert.deepEqual(said, ["Anyone can open your copy on GitHub right now. Shall I make it private?", "Then nothing more goes in until only you can open it.", "Then it doesn't count as a backup."]);
  const spanish = spanishTexts(SPANISH_STEPS["private-copy.md"]).filter((text) => /cualquiera puede abrir|solo tú puedas abrirla/.test(text));
  assert.equal(spanish.length, 2);
  for (const text of [...said, ...spanish]) assert.doesNotMatch(text, /private copy|copia privada|this computer only|solo en este equipo/, text);
  assert.match(reference("the-end.md"), /one that anyone can open is said in \[private-copy\.md\]\(private-copy\.md\)'s words, never as private/);
  const screen = reference("settings.md");
  const look = between(screen, "**Line 3 needs a look now,**", "```text");
  assert.match(look, /`gh repo view --json isPrivate`/, "the settings look before they say who can open it");
  assert.match(look, /\*\*`false`:\*\* "Your copy on GitHub: anyone can open it right now", with nothing under it/);
  assert.match(look, /"up to date" only when `backup\.ahead` and `backup\.uncommitted` are 0 and `push_failed` is `null`/);
  const unseen = "Copy on GitHub: I couldn't check that only you can open it";
  assert.ok(look.includes(`"${unseen}", with nothing under it`));
  assert.match(reference("es.md"), /^- "Copy on GitHub: I couldn't check" → Copia en GitHub: no pude comprobar que solo tú puedas abrirla$/m);
  const others = [...look.split("\n").find((line) => line.startsWith("- **In these last two"))!.matchAll(/"([^"]+)"/g)].map(([, text]) => text!);
  assert.equal(others.length, 3, "the other lines that name the copy have their own words (CC-746)");
  const theirs = spanishTexts(reference("es.md")).filter((text) => /la copia de GitHub|tu copia con GitHub|tu copia en GitHub\.$/.test(text));
  assert.equal(theirs.length, 3);
  for (const text of [...others, ...theirs]) assert.doesNotMatch(text, /private|privada/, text);
  assert.doesNotMatch(read("docs/setup.md"), /private copy is public/i);
});

test("the settings written with the map are the ones the contract names, and the copy and the drop folder aren't among them (spec/setup.md §19.3)", () => {
  const step = between(STEPS["map.md"], "6. **The usual settings,**", "7. `brain index`");
  assert.deepEqual([...step.matchAll(/brain config set (settings\.\S+)/g)].map(([, key]) => key), ["settings.markitdown", "settings.gh"]);
  const contract = between(read("spec/setup.md"), "**They are** `settings.markitdown` and `settings.gh`", "**A text setting from Windows PowerShell 5.1**");
  assert.match(contract, /the backup is step 4's \(§19\.4\), and the drop folder with its `Drop folder:` line step 5's/);
  assert.match(reference("project.md"), /\*\*The folder for their files,\*\* when there is none yet: make it now/);
});

test("a text setting has its form for Windows PowerShell 5.1 (CC-611)", () => {
  assert.ok(reference("settings.md").includes("`'\\\"es\\\"'`"));
  const saving = between(STEPS["map.md"], "## 3. After the yes: save it, in one go", "## Later");
  const named = saving.indexOf('"A setting from PowerShell"');
  assert.ok(named >= 0 && named < saving.indexOf("brain config set owner.person"), "named before the first setting the map writes");
  const connect = read("brain/brain-connect-notion/SKILL.md");
  const ids = connect.split("\n").find((line) => line.startsWith("4. **Store the ids.**"))!;
  assert.match(ids, /\*\*In PowerShell,\*\* write every value as .*"A setting from PowerShell"/);
});

test("the way out of an npm install, and the folder a token command needs, are in the guides of both languages", () => {
  const guides = { en: read("brain/brain-howto/references/guide.md"), es: read("brain/brain-howto/references/es/guide.md") };
  const uninstalling = [between(guides.en, "**To uninstall,**", "What else is left"), between(guides.es, "**Para desinstalar,**", "Lo demás que queda"), between(read("docs/setup.md"), "## Uninstalling", "**Everything that was outside")];
  for (const text of uninstalling) assert.match(text, /npm\?\*{0,2} .*`npm uninstall -g sentina-pcs`/);
  for (const path of ["docs/setup.md", "brain/brain-howto/references/guide.md", "brain/brain-howto/references/everyday-guide.md", "brain/brain-howto/references/es/guide.md", "brain/brain-howto/references/es/everyday-guide.md"]) {
    const bare = read(path).split("\n").filter((line) => /`brain notion token (?:set|remove)`/.test(line) && !/your brain's folder|the same folder|la carpeta de tu cerebro|la misma carpeta/.test(line) && !(path === "docs/setup.md" && line.startsWith("| ")));
    assert.deepEqual(bare, [], path);
  }
});

test("the guide says which steps are asked about, as setup does them", () => {
  assert.match(STEPS["SKILL.md"], /With the map not agreed yet, start step 2 at once/);
  assert.match(read("docs/setup.md"), /The second, your map, starts with your first message\. Before each of the other four, your agent says about how long it takes and asks whether to go on\./);
});

test("the private copy is asked about once, whichever text comes first (spec/setup.md §19.4)", () => {
  assert.match(STEPS["SKILL.md"], /^- \*\*`private-copy`:\*\* "Next: a private copy, .* Shall we\?"$/m);
  assert.match(STEPS["private-copy.md"], /A yes to SKILL\.md's "Next: a private copy" line, or asking for the copy themselves, is already the yes: say this without "Shall we\?" and go straight on to part 2\./);
});

test("a no to the private copy warns once and holds nothing, and a folder in a synced service doesn't count, in both languages (0197 §4, spec/setup.md §19.4)", () => {
  const copy = STEPS["private-copy.md"];
  const risk = /Your brain is only on this computer\. If you lose the computer, you lose it\. Say "make my private copy" when you want one\./g;
  assert.equal([...copy.matchAll(risk)].length, 1);
  assert.match(copy, /Log `step=backup result=declined`, commit `setup: no private copy`, and go on to the next step in the same message/);
  assert.match(copy, /OneDrive keeps your files, and it isn't a private copy of your brain/);
  const held = between(STEPS["SKILL.md"], "## Nothing more goes in before the private copy", "## Where each thing is");
  assert.match(held, /With `backup\.copy\.why` `by-choice` nothing waits and there is no check/);
  assert.match(held, /Or say "go on without it"\./);
  assert.doesNotMatch(between(reference("prerequisites.md"), "## What must be there", "**`gh` isn't one of them:**"), /`gh`/);
  const spanish = reference("es.md");
  for (const text of ["Tu cerebro está solo en este equipo. Si pierdes el equipo, lo pierdes. Di «haz mi copia privada» cuando quieras una.", "OneDrive guarda tus archivos, pero no es una copia privada de tu cerebro", "O di «sigue sin ella»."]) assert.ok(spanish.includes(text), text);
});

test("the reasons the skills give for no backup are the program's own, in both languages (spec/setup.md §15.1)", () => {
  for (const reason of ["no_backup", "by_choice", "anyone_opens_it", "not_github"] as const) {
    assert.ok(reference("backup.md").includes(`\`${backupTexts.all.en.reasons[reason]}\``), reason);
    assert.ok(reference("es.md").includes(`→ ${backupTexts.all.es.reasons[reason]}\n`), reason);
    assert.ok(read("spec/setup.md").includes(`\`${backupTexts.all.en.reasons[reason]}\``), reason);
  }
});

test("the word the user waits for after the sign-in is the one the program prints, in both languages", () => {
  const waited = { en: /Tell me when it says (\w+)\./.exec(reference("the-end.md"))![1]!, es: /Avísame cuando diga «(\w+)»\./.exec(reference("es.md"))![1]! };
  for (const language of ["en", "es"] as const) assert.ok(signInTexts.all[language].signed_in(false).startsWith(`${waited[language]}.`), waited[language]);
  assert.ok(read("brain/brain-catch-up/references/schedule.md").includes(`«${waited.es}»`));
});
