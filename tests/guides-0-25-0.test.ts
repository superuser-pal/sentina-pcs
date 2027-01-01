import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { installLine } from "../src/lib/install-line.ts";
import { OLD_PACKAGE, OLD_PRODUCT, PACKAGE, PRODUCT } from "../src/lib/product-name.ts";
import * as words from "../src/text/words.ts";
import { packageNamedIn } from "./area-name.ts";

const root = join(import.meta.dirname, "..");
const read = async (path: string) => (await readFile(join(root, path), "utf8")).replaceAll("\r\n", "\n");
const { promptFor, readTexts } = await import(new URL("../scripts/build-installer.mjs", import.meta.url).href) as {
  promptFor: (language: "en" | "es", version: string, kind?: "new" | "github") => string;
  readTexts: () => { en: Record<string, string>; es: Record<string, string> };
};

const SETUP = "docs/setup.md";
const HOWTO = "brain/brain-howto/references";
const GUIDES = [`${HOWTO}/guide.md`, `${HOWTO}/es/guide.md`];
const section = (text: string, title: string) => {
  const start = text.indexOf(`\n${title}\n`);
  assert.ok(start >= 0, title);
  const level = title.match(/^#+/)![0];
  const rest = text.slice(start + title.length + 1);
  const next = rest.search(new RegExp(`\\n#{1,${level.length}} `));
  return next < 0 ? rest : rest.slice(0, next);
};
const slug = (heading: string) => heading.trim().toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, "").replace(/ /g, "-");
const headings = (text: string) => new Set([...text.replace(/```[\s\S]*?```/g, "").matchAll(/^#{1,6} (.+)$/gm)].map((match) => slug(match[1]!)));

const updateLines = (path: string) => {
  const name = packageNamedIn(path);
  return {
    mac: installLine("latest", { BRAIN_INSTALL_SCRIPT: `/Users/sam/Library/Application Support/${name}/install.sh`, HOME: "/Users/sam" }),
    windows: installLine("latest", { BRAIN_INSTALL_SCRIPT: `C:\\Users\\sam\\AppData\\Local\\${name}\\install.ps1`, LOCALAPPDATA: "C:\\Users\\sam\\AppData\\Local" }),
  };
};
const uninstallLines = (path: string) => {
  const { mac, windows } = updateLines(path);
  return { mac: mac.replace("--update", "--uninstall"), windows: windows.replace("-Update", "-Uninstall") };
};

test("the setup page gives the whole text to paste, as the install builds it for a released version", async () => {
  const setup = await read(SETUP);
  assert.ok(setup.includes(`\n\`\`\`text\n${promptFor("en", "0.25.0").trim()}\n\`\`\`\n`));
  const start = setup.indexOf("\n## Start here\n");
  assert.ok(start > 0 && start < 1_500, "the first thing on the page");
  for (const line of ["ready", "ready_here", "ready_restart"]) assert.ok(section(setup, "## Start here").includes(readTexts().en[line]!), line);
});

test("each message in \"If the install stops\" is one the install or its text says", async () => {
  const rows = section(await read(SETUP), "### If the install stops").split("\n").filter((line) => line.startsWith("| ")).slice(1);
  assert.ok(rows.length > 10);
  const said = Object.values(readTexts().en).map((text) => text.replace("{place}", readTexts().en.place_documents!).replace("{needed}", text.includes("GB") ? "1.2" : "macOS 13.5"));
  const all = [...said, promptFor("en", "0.25.0")];
  for (const row of rows) {
    const quoted = /^\| [^|]*?"([^"]+)"/.exec(row)?.[1];
    if (quoted !== undefined) assert.ok(all.some((text) => text.includes(quoted)), quoted);
  }
  assert.match(await read("scripts/install/macos.sh"), /^MB_NEEDED=1200$/m);
});

test("updating by hand and uninstalling are the install script's own lines, and the guides update by the phrase", async () => {
  for (const path of [SETUP, ...GUIDES]) {
    const text = await read(path);
    const update = updateLines(path);
    const uninstall = uninstallLines(path);
    for (const line of [...(path === SETUP ? [update.mac, update.windows] : []), uninstall.mac, uninstall.windows]) assert.ok(text.includes(line), `${path}: ${line}`);
  }
  const { en, es } = words.PHRASES.upgrade_my_brain;
  for (const [path, title, said] of [[SETUP, "## Updating later", `**Say "${en}".**`], [GUIDES[0]!, "## Updating, and uninstalling", `**To update,** say "${en}".`], [GUIDES[1]!, "## Actualizar y desinstalar", `**Para actualizar,** di «${es}».`]] as const) assert.ok(section(await read(path), title).includes(said), path);
  const steps = section(await read(SETUP), "## Uninstalling");
  const order = ["`brain schedule remove --here`", "`brain notion token remove`", uninstallLines(SETUP).mac, "(#removing-the-check-for-keys)"].map((step) => steps.indexOf(step));
  assert.ok(order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1]!)), order.join(", "));
  for (const left of ["~/.local/state/gh", "%LOCALAPPDATA%\\GitHub CLI", "credential.https://github.com.helper", "credential.https://gist.github.com.helper", "~/.zprofile"]) assert.ok(steps.includes(left), left);
});

test("another computer gets the brain from GitHub by its own whole text, in the setup page and in each guide's language", async () => {
  for (const [path, language, title] of [[SETUP, "en", "## Your brain on another computer"], [GUIDES[0]!, "en", "## Your brain on another computer"], [GUIDES[1]!, "es", "## Tu cerebro en otro equipo"]] as const) {
    const part = section(await read(path), title);
    assert.ok(part.includes(`\n\`\`\`text\n${promptFor(language, "0.25.0", "github").trim()}\n\`\`\`\n`), path);
    assert.ok(part.includes(readTexts()[language].ready!), `${path}: how it ends`);
    assert.doesNotMatch(part, /--tools-only|-ToolsOnly/, path);
  }
  const table = section(await read(SETUP), "## Your brain on another computer").split("\n").filter((line) => /^\| [^|]*"/.test(line)).map((line) => /"([^"]+)"/.exec(line)![1]!);
  const said = Object.values(readTexts().en);
  assert.equal(table.length, 5);
  for (const quoted of table) assert.ok(said.some((text) => text.includes(quoted)), quoted);
});

test("where each thing is has the skill's six words, in the setup page and in the guide", async () => {
  const table = section(await read("brain/brain-setup/SKILL.md"), "## Where each thing is");
  const said = [...table.matchAll(/^\| ([a-z][^|]+) \| /gm)].map((match) => match[1]!.trim());
  assert.equal(said.length, 6);
  for (const path of [SETUP, GUIDES[0]!]) for (const each of said) assert.ok((await read(path)).includes(`| "${each}" |`), `${path}: ${each}`);
});

test("each reason a setup report can give today has its fix in the setup page", async () => {
  const codes = [...(await read("brain/brain-setup/references/report.md")).matchAll(/^\| `([a-z-]+)` \|/gm)].map((match) => match[1]!);
  const titles = (await read(SETUP)).split("\n").filter((line) => line.startsWith("### ")).join("\n");
  assert.ok(codes.length > 10, `${codes.length}`);
  assert.deepEqual(codes.filter((code) => !titles.includes(`\`${code}\``)).sort(), ["later", "schedule-unsupported", "user-stopped"]);
});

const SAID = [
  "set up my brain", "show my settings", "where am I in setup?", "make my private copy", "prep my meeting", "write the minutes",
  "what should I bring from this folder", "what did I leave out?", "look at them again", "here is what ChatGPT knows about me",
  "test my plan", "research this", "wait, what?", "give me the text for ChatGPT", "what did my weekly reviews cost?", "upgrade my brain", "hide Plan from my menu", "put Projects first in the menu",
  "make me a Space for my courses", "undo the Space Courses",
];

test("each phrase of 0.25.0 is in the setup page and the guide, and it is one the skills or the list of words hold", async () => {
  const skills = (await readdir(join(root, "brain"), { recursive: true })).map((name) => name.replaceAll("\\", "/")).filter((name) => name.endsWith(".md") && !name.startsWith("brain-howto/"));
  const known = [...await Promise.all(skills.map((name) => read(`brain/${name}`))), ...Object.values(words.PHRASES).map((phrase) => (typeof phrase === "function" ? "" : phrase.en))].join("\n").toLowerCase();
  const [setup, guide] = (await Promise.all([SETUP, GUIDES[0]!].map(read))).map((text) => text.toLowerCase()) as [string, string];
  const made = [words.PHRASES.grill_me_on("the Atlas launch").en, words.PHRASES.what_to_ask("Marta").en, words.PHRASES.do_from_my_weekly_review("A1").en, "give me the text for Claude"];
  for (const phrase of SAID.map((each) => each.toLowerCase())) assert.ok(known.includes(phrase), `no skill: ${phrase}`);
  for (const phrase of [...SAID, ...made].map((each) => each.toLowerCase())) {
    assert.ok(setup.includes(phrase), `${SETUP}: ${phrase}`);
    assert.ok(guide.includes(phrase), `guide: ${phrase}`);
  }
});

test("no text promises what nobody has tried: a way with no password, or how long the Free plan lasts", async () => {
  for (const path of [SETUP, ...GUIDES, `${HOWTO}/everyday-guide.md`, `${HOWTO}/es/everyday-guide.md`]) {
    assert.doesNotMatch(await read(path), /\bno password\b|without (?:a|any) password|sin contraseña/i, path);
  }
  assert.match(await read(SETUP), /how long 5,000 blocks last with a brain, which hasn't been measured/);
});

test("nobody is told to install with npm, except where the page says it is for a brain installed that way", async () => {
  for (const path of [...GUIDES, `${HOWTO}/everyday-guide.md`, `${HOWTO}/es/everyday-guide.md`]) assert.doesNotMatch(await read(path), /npm install/, path);
  const setup = (await read(SETUP)).split("\n");
  for (const [i, line] of setup.entries()) {
    if (!line.includes(`npm install -g ${packageNamedIn(SETUP)}`) || setup[i - 1] === `npm uninstall -g ${OLD_PACKAGE}`) continue;
    assert.match(line, /Installed with npm|Before 0\.25\.0 the way was/, `${SETUP}:${i + 1}`);
  }
});

test("the setup page names the old product once, and gives the lines of the move, their repair and the way back", async () => {
  const setup = await read(SETUP);
  assert.equal(setup.split(`${PRODUCT} (formerly ${OLD_PRODUCT})`).length, 2);
  const part = section(setup, "### The new name");
  assert.ok(part.includes(`\n\`\`\`sh\nnpm uninstall -g ${OLD_PACKAGE}\nnpm install -g ${PACKAGE}@0.25.0\nbrain upgrade --brain .\n\`\`\`\n`));
  for (const seen of ["SKILLS_INCOMPATIBLE", "ETARGET", "EEXIST", "PACKAGE_MOVED"]) assert.match(part, new RegExp(`^\\| \`${seen}\``, "m"));
  assert.ok((await read("scripts/old-package/brain.js")).includes("PACKAGE_MOVED"));
  assert.doesNotMatch(setup, /--force/);
  const [out, back] = installLine("0.24.0", {}).split("\n");
  assert.ok(section(setup, "## Going back to an earlier version").includes(`run \`${out}\`, and then, for example, \`${back}\``));
});

test("MarkItDown is installed for files only, as the script does", async () => {
  for (const path of [SETUP, "spec/setup.md", "brain/brain-setup/references/prerequisites.md"]) assert.doesNotMatch((await read(path)).replace("before 0.25.0, `markitdown[all]`", ""), /markitdown\[all\]/, path);
});

test("every link of the setup page to a heading or a file reaches it", async () => {
  const setup = await read(SETUP);
  const links = [...setup.matchAll(/\]\((?!https?:)([^)#\s]*)(?:#([^)]+))?\)/g)];
  assert.ok(links.length > 60, `${links.length} links`);
  for (const [, file, anchor] of links) {
    const target = file ? await read(join("docs", file)) : setup;
    if (anchor !== undefined) assert.ok(headings(target).has(anchor), `${file || SETUP}#${anchor}`);
  }
});

test("the menu, in the setup page and in both guides: deleting a page of it deletes the Space, the brain doesn't read it, and a phone shows it first", async () => {
  const menu = async (path: string, title: string) => section(await read(path), title);
  const setup = await menu(SETUP, "### The menu");
  const guide = await menu(GUIDES[0]!, "## The Spaces");
  const guia = await menu(GUIDES[1]!, "## Los espacios");
  for (const [text, said] of [
    [setup, [/Deleting a row, or the database, deletes the Space with its views\./, /\*\*What the brain reads:\*\* nothing in Spaces\./, /\*\*On a phone\*\* the menu comes first, and the page's content is below it/, /A no changes nothing\./, /never deletes one, except a Space it made for you, when you ask to undo it\./]],
    [guide, [/\*\*Deleting a page of the menu deletes that Space, with its views:\*\* hide it instead\./, /The brain doesn't read a page you add there/, /On a phone the menu comes first and the page's content below it/, /If you say no, nothing changes\./, /never deletes one, except a Space it made for you, when you ask to undo it\./]],
    [guia, [/\*\*Si eliminas una página del menú, eliminas ese espacio, con sus vistas:\*\* ocúltala\./, /El cerebro no lee las páginas que añadas ahí/, /En el teléfono, el menú sale primero y el contenido de la página queda debajo/, /Si dices que no, nada cambia\./, /nunca elimina ninguna, salvo un espacio que creó para ti, cuando le pides deshacerlo\./]],
  ] as const) for (const each of said) assert.match(text, each);
  const manifest = JSON.parse(await read("notion/manifest.json")) as { databases: { key: string; labels: { en: string; es: string }; properties: { key: string; labels: { en: string; es: string } }[] }[] };
  const spaces = manifest.databases.find(({ key }) => key === "spaces")!;
  const hidden = spaces.properties.find(({ key }) => key === "hidden")!;
  assert.ok(guide.includes(`small database, ${spaces.labels.en}**`) && guide.includes(`**${hidden.labels.en}**`));
  assert.ok(guia.includes(`base de datos, ${spaces.labels.es}**`) && guia.includes(`**${hidden.labels.es}**`));
});
