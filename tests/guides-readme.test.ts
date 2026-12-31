import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";

import * as words from "../src/text/words.ts";

const root = join(import.meta.dirname, "..");
const read = async (path: string) => (await readFile(join(root, path), "utf8")).replaceAll("\r\n", "\n");
const { productNames, promptFor, readTexts } = await import(new URL("../scripts/build-installer.mjs", import.meta.url).href) as {
  productNames: () => { name: string; releases: string };
  promptFor: (language: "en" | "es", version: string) => string;
  readTexts: () => Record<"en" | "es", Record<string, string>>;
};

const { noticeVersion, READMES: NOTICED } = await import(new URL("../scripts/readme-notice.mjs", import.meta.url).href) as { noticeVersion: (text: string) => string | undefined; READMES: string[] };

const PAGE = "docs/github-page.md";
const READMES = [
  { language: "en", path: "README.md", start: "## Start here", data: "## What happens to your data", technical: "## For technical people" },
  { language: "es", path: "docs/es/README.md", start: "## Empieza aquí", data: "## Qué pasa con tus datos", technical: "## Para personas técnicas" },
] as const;
const OLD_NAME = /ultimate brain/i;

const slug = (heading: string) => heading.trim().toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, "").replace(/ /g, "-");
const withoutBlocks = (text: string) => text.replace(/```[\s\S]*?```/g, "");
const headings = (text: string) => [...withoutBlocks(text).matchAll(/^(#{1,6}) (.+)$/gm)].map((match) => ({ level: match[1]!.length, slug: slug(match[2]!) }));
const section = (text: string, title: string) => {
  const start = text.indexOf(`\n${title}\n`);
  assert.ok(start >= 0, title);
  const rest = text.slice(start + title.length + 1);
  const next = rest.search(/\n## /);
  return next < 0 ? rest : rest.slice(0, next);
};
const pasted = (language: "en" | "es") => promptFor(language, "0.25.0").trim();
const ownWords = (text: string, language: "en" | "es") => text.replace(pasted(language), "").replace(/<!--.*?-->/g, "");
const places = (text: string) => [...text.matchAll(/^<!-- place: ([a-z-]+) -->$/gm)].map((match) => match[1]!);
const linksOf = (path: string, text: string) => [...withoutBlocks(text).matchAll(/\]\(([^)\s]+)\)/g)].map(([, target]) => {
  if (/^https?:/.test(target!)) return target!;
  const [file, anchor] = target!.split("#") as [string, string?];
  const reached = file === "" ? path : relative(root, join(root, dirname(path), file)).replaceAll("\\", "/");
  return `${reached}${file.endsWith("/") ? "/" : ""}${anchor === undefined ? "" : `#${anchor}`}`;
});
const product = async () => (JSON.parse(await read("scripts/product-name.json")) as { product: string; package: string });

test("each README opens with the product's name and its first line, and says the old name nowhere", async () => {
  const { product: name } = await product();
  const [en, es] = await Promise.all(READMES.map(({ path }) => read(path))) as [string, string];
  assert.ok(en.startsWith(`# ${name}\n`) && es.startsWith(`# ${name}\n`));
  assert.ok(en.includes(`\n${name} is your personal context system. It keeps what you know in your brain.\n`));
  assert.ok(es.includes(`\n${name} es tu sistema de contexto personal. `));
  for (const text of [en, es]) assert.doesNotMatch(text.replaceAll(/ultimate-brain/g, ""), OLD_NAME);
});

test("a notice of a version that isn't published is in both READMEs or in none, and goes when the version is out (CC-747)", async () => {
  assert.deepEqual(NOTICED, READMES.map(({ path }) => path));
  const texts = await Promise.all(NOTICED.map(read));
  const [named, other] = texts.map(noticeVersion);
  assert.equal(named, other);
  if (named === undefined) return texts.forEach((text) => assert.doesNotMatch(text, /isn't published yet|todavía no está publicada/));
  const numbers = (version: string) => version.split("-")[0]!.split(".").map(Number) as [number, number, number];
  const held = (JSON.parse(await read("package.json")) as { version: string }).version;
  const [a, b] = [numbers(held), numbers(named)];
  const distance = a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  assert.ok(distance < 0 || (distance === 0 && held.includes("-")), `${held} is published: take the notice of ${named} out of both READMEs`);
});

test("the text to paste is whole, as the install builds it for a released version, and the ready message is the script's", async () => {
  for (const { language, path, start } of READMES) {
    const steps = section(await read(path), start);
    assert.ok(steps.includes(`\n\`\`\`text\n${pasted(language)}\n\`\`\`\n`), path);
    assert.ok(steps.includes(readTexts()[language].ready!), path);
    assert.deepEqual([...steps.matchAll(/^### (\d)\. /gm)].map((match) => match[1]), ["1", "2", "3"], path);
  }
});

test("a person meets no command before the technical section, but those inside the install's text to paste", async () => {
  for (const { language, path, technical } of READMES) {
    const text = ownWords(await read(path), language);
    const before = text.slice(0, text.indexOf(`\n${technical}\n`));
    assert.equal([...before.matchAll(/^```(.*)$/gm)].map((match) => match[1]).join(), "text,,text,", `${path}: the text for a chat and the text for the install`);
    assert.deepEqual([...before.matchAll(/`([^`\n]+)`/g)].map((match) => match[1]), ["Brain", "%USERPROFILE%"], path);
    assert.doesNotMatch(before, /terminal|PowerShell|npm|Homebrew|winget/i, path);
  }
});

test("neither README says how long it takes, or promises what no run has shown", async () => {
  for (const { language, path } of READMES) {
    const text = ownWords(await read(path), language);
    assert.doesNotMatch(text, /password|contraseña|(?:no|without a|sin) terminal/i, path);
    assert.doesNotMatch(text, /\b(?:minutes?|hours?|minutos?|horas?)\b/i, path);
    assert.doesNotMatch(text, /5[,.]000|\b(?:lasts|dura)\b/i, path);
  }
});

test("the example is the one setup gives, with its answer and its source", async () => {
  const [en, es] = await Promise.all(READMES.map(({ path }) => read(path))) as [string, string];
  const answer = await read("brain/brain-setup/references/answer.md");
  for (const said of ["When does the client need the final plan?", "The client needs the final plan by 8 May.", 'It\'s in Launch plan.docx: "Final plan to the client by 8 May."']) {
    assert.ok(en.includes(said) && answer.includes(said), said);
  }
  const question = "¿Cuándo necesita el cliente el plan final?";
  assert.ok(es.includes(question) && (await read("brain/brain-setup/references/es.md")).includes(question));
  assert.match(es, /> Está en [^\n]+\.docx: «[^\n»]+»/);
});

test("what it needs is what the install script asks for", async () => {
  const setup = await read("docs/setup.md");
  for (const { path } of READMES) {
    const text = await read(path);
    for (const need of ["macOS 13.5", "Windows 10", "1.2 GB"]) assert.ok(text.includes(need) && setup.includes(need), `${path}: ${need}`);
  }
});

test("what happens to your data is four lines, and links the whole of it", async () => {
  for (const { path, data } of READMES) {
    const part = section(await read(path), data);
    assert.equal((part.match(/^- /gm) ?? []).length, 4, path);
    assert.ok(part.includes("PRIVACY.md)"), path);
  }
});

test("both languages have the same parts, places, commands and links, in the same order", async () => {
  const [en, es] = await Promise.all(READMES.map(({ path }) => read(path))) as [string, string];
  assert.deepEqual(headings(es).map(({ level }) => level), headings(en).map(({ level }) => level));
  assert.deepEqual(places(es), places(en));
  const commands = (text: string) => [...text.matchAll(/```sh\n[\s\S]*?```/g)].map(([block]) => block);
  assert.deepEqual(commands(es), commands(en));
  const [linksEn, linksEs] = [linksOf(READMES[0].path, en), linksOf(READMES[1].path, es)];
  assert.equal(linksEn[0], READMES[1].path);
  assert.equal(linksEs[0], READMES[0].path);
  const reached = async (link: string, setup: string) => {
    const [file, anchor] = link.split("#") as [string, string?];
    if (!/^docs\/(?:es\/)?setup\.md$/.test(file)) return link;
    assert.equal(file, setup, link);
    return anchor === undefined ? "the setup page" : `the setup page, heading ${headings(await read(file)).findIndex((heading) => heading.slug === anchor)}`;
  };
  assert.deepEqual(await Promise.all(linksEs.slice(1).map((link) => reached(link, "docs/es/setup.md"))), await Promise.all(linksEn.slice(1).map((link) => reached(link, "docs/setup.md"))));
  const count = (text: string, mark: RegExp) => (text.match(mark) ?? []).length;
  for (const mark of [/^- /gm, /^\| /gm, /^> \S/gm]) assert.equal(count(es, mark), count(en, mark), String(mark));
});

const ABSENT_WHILE_THE_SUITE_RUNS = ["build/TASKS.md", "build/HISTORY.md"];

test("every link of the two READMEs and of the page's file reaches a file and its heading", async () => {
  for (const path of [...READMES.map((each) => each.path), PAGE]) {
    const links = linksOf(path, await read(path)).filter((link) => !link.startsWith("http"));
    assert.ok(links.length > 2, path);
    for (const link of links) {
      const [file, anchor] = link.split("#") as [string, string?];
      assert.ok(existsSync(join(root, file)) || ABSENT_WHILE_THE_SUITE_RUNS.includes(file), `${path}: ${link}`);
      if (anchor !== undefined) assert.ok(headings(await read(file)).some((heading) => heading.slug === anchor), `${path}: ${link}`);
    }
  }
});

test("the address the Notion templates link, #get-started, still opens Start here", async () => {
  assert.match(await read("README.md"), /\n<a id="get-started"><\/a>\n\n## Start here\n/);
});

test("the links to the repository and the package to install are the ones package.json has", async () => {
  const { name, releases } = productNames();
  const repository = releases.replace(/\/releases$/, "");
  const owner = repository.slice(0, repository.lastIndexOf("/") + 1);
  for (const path of [...READMES.map((each) => each.path), PAGE]) {
    const text = await read(path);
    const linked = [...text.matchAll(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+/g)].map(([link]) => link).filter((link) => link.startsWith(owner));
    assert.ok(linked.length > 0, path);
    for (const link of linked) assert.equal(link, repository, path);
    if (path !== PAGE) assert.deepEqual([...text.matchAll(/npm install -g (\S+)/g)].map((match) => match[1]), [name], path);
  }
});

test("what to say to the agent is what the product understands", async () => {
  const [en, es] = await Promise.all(READMES.map(({ path }) => read(path))) as [string, string];
  for (const phrase of [words.PHRASES.report_this_problem, words.PHRASES.upgrade_my_brain]) assert.ok(en.includes(`"${phrase.en}"`) && es.includes(`«${phrase.es}»`), phrase.en);
});

test("each place left for a picture, the demo or a measured sentence is in the page's table, and no picture is linked before it exists", async () => {
  const table = [...(await read(PAGE)).matchAll(/^\| `([a-z-]+)` \| .+ \| (?:U-57|CC-738) \|$/gm)].map((match) => match[1]!);
  for (const { path } of READMES) {
    const text = await read(path);
    assert.deepEqual(places(text).sort(), [...table].sort(), path);
    assert.equal((text.match(/<!--/g) ?? []).length, places(text).length, path);
    for (const [, image] of text.matchAll(/(?:!\[[^\]]*\]\(|<img [^>]*src=")([^)"\s]+)/g)) if (!image!.startsWith("https://")) assert.ok(existsSync(join(root, dirname(path), image!)), `${path}: ${image}`);
  }
});

test("GitHub's description and topics fit its limits, and the release page's opening moves an old brain with the new names", async () => {
  const { product: name, package: newPackage } = await product();
  const page = await read(PAGE);
  const field = (title: string) => new RegExp(`^\\| ${title} \\| (.+) \\|$`, "m").exec(page)![1]!;
  assert.ok(field("Description").startsWith(`${name} is your personal context system.`) && field("Description").length <= 350);
  const topics = [...field("Topics").matchAll(/`([^`]+)`/g)].map((match) => match[1]!);
  assert.ok(topics.length > 5 && topics.length <= 20 && new Set(topics).size === topics.length);
  for (const topic of topics) assert.match(topic, /^[a-z0-9][a-z0-9-]{0,49}$/);
  const opening = /````md\n([\s\S]*?)\n````/.exec(page)![1]!;
  assert.ok(opening.startsWith(`${name} (formerly Ultimate Brain) is your personal context system. It keeps what you know in your brain.`));
  assert.ok(opening.includes(`npm uninstall -g ultimate-brain\nnpm install -g ${newPackage}\nbrain upgrade --brain .\n`));
  assert.ok(/```text\n([\s\S]*?)```/.exec(page)![1]!.startsWith(`${name}\n`));
});

test("a first answer is counted from the line the setup report has for it", async () => {
  const page = await read(PAGE);
  const line = new RegExp(/and any\(test\("([^"]+)"\)\)/.exec(page)![1]!);
  const first = new RegExp(/split\("\\n"\) \| any\(test\("([^"]+)"\)\) and/.exec(page)![1]!);
  const report = await read("brain/brain-setup/references/report.md");
  assert.ok(report.split("\n").some((each) => line.test(each)), "the skill's own example");
  assert.ok(report.split("\n").some((each) => first.test(each)), "the report's own first line");
  for (const text of [report, page, await read("spec/setup.md")]) assert.doesNotMatch(text, /--label|labels=/, "GitHub drops the label of a person without write access (CC-747)");
  assert.ok(line.test("6 an answer you use: failed once (answer-not-used), then done (cited pass · used said)"));
  for (const no of ["6 an answer you use: failed (no-cited-answer)", "6 an answer you use: not reached", "5 one project: done (taken 3)"]) assert.ok(!line.test(no), no);
});
