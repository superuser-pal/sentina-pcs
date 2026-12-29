import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, posix } from "node:path";
import { test } from "node:test";

import { readOutcome } from "../src/lib/agent-start.ts";
import { installLine } from "../src/lib/install-line.ts";
import { OLD_PRODUCT, PACKAGE, PRODUCT } from "../src/lib/product-name.ts";
import { secureStoreTexts } from "../src/text/access.ts";

const root = join(import.meta.dirname, "..");
const read = async (path: string) => (await readFile(join(root, path), "utf8")).replaceAll("\r\n", "\n");
const { promptFor, readTexts } = await import(new URL("../scripts/build-installer.mjs", import.meta.url).href) as {
  promptFor: (language: "en" | "es", version: string, kind?: "new" | "github") => string;
  readTexts: () => Record<"en" | "es", Record<string, string>>;
};

const ENGLISH = "docs/setup.md";
const SPANISH = "docs/es/setup.md";
const INSTALL = readTexts().es;

const section = (text: string, title: string) => {
  const start = text.indexOf(`\n${title}\n`);
  assert.ok(start >= 0, title);
  const rest = text.slice(start + title.length + 1);
  const next = rest.search(new RegExp(`\\n#{1,${/^#+/.exec(title)![0].length}} `));
  return next < 0 ? rest : rest.slice(0, next);
};
const slug = (heading: string) => heading.trim().toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, "").replace(/ /g, "-");
const headings = (text: string) => [...text.replace(/```[\s\S]*?```/g, "").matchAll(/^(#{1,6}) (.+)$/gm)].map((match) => ({ level: match[1]!.length, title: match[2]! }));
const blocks = (text: string) => [...text.matchAll(/^( *)```(\w*)\n([\s\S]*?)\n\1```$/gm)].map((match) => ({ kind: match[2]!, body: match[3]! }));
const firstCells = (part: string) => part.split("\n").filter((line) => line.startsWith("| ")).map((line) => line.split("|")[1]!);
const quoted = (cells: string[]) => cells.flatMap((cell) => [...cell.matchAll(/«([^»]+)»/g)].map((match) => match[1]!));

test("the setup page has the same headings in the same order in both languages, each with the code its problem has", async () => {
  const [en, es] = (await Promise.all([ENGLISH, SPANISH].map(read))).map(headings);
  const mark = ({ level, title }: { level: number; title: string }) => `${level} ${[...title.matchAll(/`([^`]+)`/g)].map((match) => match[1]).join(" ")}`;
  assert.ok(en!.length > 90, `${en!.length} headings`);
  assert.deepEqual(es!.map(mark), en!.map(mark));
  assert.equal(new Set(es!.map(({ title }) => slug(title))).size, es!.length);
});

test("each command and setting in a block of the Spanish setup page is the English page's: only a comment and what you fill in are translated", async () => {
  const [en, es] = (await Promise.all([ENGLISH, SPANISH].map(read))).map(blocks);
  const same = (body: string) => body.replace(/ {2,}# .+$/gm, "").replace(/<[^>\n]*>/g, "<>");
  assert.ok(en!.length > 25, `${en!.length} blocks`);
  assert.deepEqual(es!.map(({ kind }) => kind), en!.map(({ kind }) => kind));
  es!.forEach(({ kind, body }, i) => {
    if (kind !== "text") assert.equal(same(body), same(en![i]!.body));
  });
  assert.equal(es!.filter(({ kind }) => kind === "text").length, 3, "the two texts to paste and the backup's message");
});

test("the Spanish setup page gives both texts to paste whole, as the install builds them, and says how each ends", async () => {
  const page = await read(SPANISH);
  assert.ok(page.indexOf("\n## Empieza aquí\n") > 0 && page.indexOf("\n## Empieza aquí\n") < 1_500, "the first thing on the page");
  for (const [title, kind] of [["## Empieza aquí", "new"], ["## Tu cerebro en otro equipo", "github"]] as const) {
    const part = section(page, title);
    assert.ok(part.includes(`\n\`\`\`text\n${promptFor("es", "0.25.0", kind).trim()}\n\`\`\`\n`), title);
    assert.ok(part.includes(INSTALL.ready!), title);
  }
  for (const line of ["ready_here", "ready_restart"]) assert.ok(section(page, "## Empieza aquí").includes(INSTALL[line]!), line);
});

test("each message the Spanish setup page explains is one the install says in Spanish", async () => {
  const page = await read(SPANISH);
  const said = Object.values(INSTALL).map((text) => text.replace("{place}", INSTALL.place_documents!).replace("{needed}", text.includes("GB") ? "1.2" : "macOS 13.5"));
  const all = [...said, promptFor("es", "0.25.0")];
  const stops = quoted(firstCells(section(page, "### Si la instalación se detiene")));
  const other = quoted(firstCells(section(page, "## Tu cerebro en otro equipo")));
  assert.equal(stops.length, 12);
  assert.equal(other.length, 5);
  for (const message of [...stops, ...other]) assert.ok(all.some((text) => text.includes(message)), message);
  assert.ok(section(page, "## Desinstalar").includes(INSTALL.uninstalled!.split(". ")[0]!), "how uninstalling ends");
});

test("the Spanish setup page updates and uninstalls with the install script's own lines", async () => {
  const page = await read(SPANISH);
  const mac = installLine("latest", { BRAIN_INSTALL_SCRIPT: `/Users/sam/Library/Application Support/${PACKAGE}/install.sh`, HOME: "/Users/sam" });
  const windows = installLine("latest", { BRAIN_INSTALL_SCRIPT: `C:\\Users\\sam\\AppData\\Local\\${PACKAGE}\\install.ps1`, LOCALAPPDATA: "C:\\Users\\sam\\AppData\\Local" });
  for (const line of [mac, windows]) assert.ok(section(page, "## Actualizar más adelante").includes(line), line);
  for (const line of [mac.replace("--update", "--uninstall"), windows.replace("-Update", "-Uninstall")]) assert.ok(section(page, "## Desinstalar").includes(line), line);
});

test("a scheduled run off its working branch ends in Spanish with a line the program reads as not run", async () => {
  const lines = (await Promise.all([SPANISH, "brain/brain-setup/references/es.md"].map(read))).map((text) => /(?:`|→ )([^`→\n]+: off-working-branch\. El cerebro[^`\n]+)/.exec(text)?.[1]);
  assert.ok(lines[0]);
  assert.equal(lines[1], lines[0]);
  assert.deepEqual(readOutcome({ code: 0, stdout: `${lines[0]}\n`, stderr: "", timedOut: false, signIn: false }, "catch-up"), { outcome: "not-run", reason: "off-working-branch" });
});

test("each saved token has both its names wherever the Spanish setup page names it, since the brain's language then chose one", async () => {
  const [english, spanish] = await Promise.all([ENGLISH, SPANISH].map(read));
  const { en, es } = secureStoreTexts.all;
  for (const label of ["claudeLabel", "notionLabel"] as const) {
    const named = english!.split(`\`${en[label]}\``).length;
    assert.ok(named > 1, en[label]);
    const both = `\`${es[label]}\` (o \`${en[label]}\`, si lo guardaste cuando tu cerebro hablaba inglés)`;
    assert.equal(spanish!.split(both).length, named, both);
    assert.equal(spanish!.split(`\`${es[label]}\``).length, named, es[label]);
  }
});

test("where each thing is has setup's six Spanish words in the Spanish setup page", async () => {
  const words = [...(await read("brain/brain-setup/references/es.md")).matchAll(/^\| (saved in your brain|not in Notion yet|in Notion|on this computer only|waiting for your yes|left out) \| ([^|]+) \|$/gm)].map((match) => match[2]!);
  assert.equal(words.length, 6);
  const page = section(await read(SPANISH), "## Los seis pasos");
  for (const each of words) assert.ok(page.includes(`| «${each}» |`), each);
});

test("every link of the Spanish setup page to a heading or a file reaches it, and a page that is only in English says so", async () => {
  const page = await read(SPANISH);
  const links = [...page.matchAll(/\]\((?!https?:)([^)#\s]*)(?:#([^)]+))?\)([^\n]{0,20})/g)];
  assert.ok(links.length > 60, `${links.length} links`);
  for (const [, file, anchor, after] of links) {
    const target = file ? await read(posix.join(posix.dirname(SPANISH), file)) : page;
    if (anchor !== undefined) assert.ok(headings(target).some(({ title }) => slug(title) === anchor), `${file || SPANISH}#${anchor}`);
    if (file) assert.match(after!, /en inglés/, file);
  }
});

test("the Spanish setup page names the old product once as its name, and promises nothing the English doesn't", async () => {
  const page = await read(SPANISH);
  assert.equal(page.split(`${PRODUCT} (antes ${OLD_PRODUCT})`).length, 2);
  assert.doesNotMatch(page, /sin contraseña|--force/i);
  assert.match(page, /ni cuánto duran 5,000 bloques con un cerebro, que no se ha medido/);
});

test("no link to the setup page says it is in English, where the reader's language is Spanish", async () => {
  const LINKED = /\]\([^)]*setup\.md[^)]*\)[^.;\n]{0,60}en inglés/;
  for (const path of ["docs/es/README.md", "brain/brain-howto/references/es/guide.md", "brain/brain-howto/references/es/everyday-guide.md"]) {
    const text = await read(path);
    assert.doesNotMatch(text, LINKED, path);
    assert.doesNotMatch(text, /\]\((?:\.\.\/|https:[^)]*\/docs\/)setup\.md/, `${path}: the Spanish page, not the English one`);
  }
  for (const path of ["notion/es/template.md", "notion/migrations/0035-what-your-brain-knows-and-the-plan-sentences.md"]) {
    const now = (await read(path)).split("\n").filter((line) => !line.startsWith("- **Before:**"));
    assert.deepEqual(now.filter((line) => /guía de instalación muestra todos los pasos \(en inglés\)/.test(line)), [], path);
    assert.ok(now.some((line) => line.includes("docs/es/setup.md")), path);
  }
});
