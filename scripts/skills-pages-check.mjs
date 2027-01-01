import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";

const USAGE = `Usage: node scripts/skills-pages-check.mjs <pages.json>

<pages.json> is what an agent read from one Skills database, one entry per page, and is never committed:
  [{"name": "Today", "description": "Goal: ...", "body": ""}, ...]
name is the page's title, its capitals not compared, whatever its property is called (Skill name in the template, Name in a space built by
Prompt 9); description is the Description property; body is the page's text. description and body are the plain_text
of their rich text, joined: an empty one is "". In a body, each block is a line with its Markdown marker, and a code
block is its text. A block that isn't text (an image, a table, an embed) is a line "[<its type>]", never left out.
The pages are compared with the product's English skills or with its Spanish ones: the set that holds most of their names.
Each page that isn't today's text is then looked up in every text the product ever put on that page:
  earlier  the product's words of an earlier version, whole: today's may replace it
  retired  the product's words for a skill that has no page any more, whole
  yours    a page you changed: it is named, and nothing writes on it`;

const NOTION = join(import.meta.dirname, "..", "notion");
const ENGLISH = { folder: "", file: "notion/brain-assistant.md" };
const SPANISH = { folder: "es", file: "notion/es/brain-assistant.md" };
const SKILLS_HEADING = /^## Skills\s*$/;
const EVERY_TEXT = "skill-texts.json";
const DESCRIPTION = /^\*\*(?:Description|Descripción):\*\* /;

function textBlocks(lines) {
  const blocks = [];
  let block = null;
  for (const line of lines) {
    if (block === null && line === "```text") block = [];
    else if (block !== null && line === "```") {
      blocks.push(block.join("\n"));
      block = null;
    } else block?.push(line);
  }
  return blocks;
}

export function parseSkills(assistant, readSource) {
  const sections = [];
  let inSkills = false;
  let fenced = false;
  for (const line of assistant.split(/\r?\n/)) {
    if (line.startsWith("```")) fenced = !fenced;
    if (!fenced && line.startsWith("## ")) inSkills = SKILLS_HEADING.test(line);
    else if (inSkills && !fenced && line.startsWith("### ")) sections.push({ name: line.slice(4).trim(), lines: [] });
    else if (inSkills) sections.at(-1)?.lines.push(line);
  }
  if (sections.length === 0) throw new Error('no skill found under "## Skills"');
  return sections.map(({ name, lines }) => {
    const line = lines.find((text) => DESCRIPTION.test(text))?.replace(DESCRIPTION, "");
    let text = textBlocks(lines)[0];
    const inBody = text === undefined;
    if (inBody) {
      const link = /^\*\*(?:Text|Texto):\*\* .*?\]\(([^)]+\.md)\)/m.exec(lines.join("\n"))?.[1];
      text = link && textBlocks(readSource(link).split(/\r?\n/))[0];
    }
    if (!line || !text) throw new Error(`${name} has no Description line or no text block`);
    return { name, line, text, inBody };
  });
}

function comparable(text) {
  const lines = text.split(/\r?\n/).map((raw, index) => ({
    number: index + 1,
    text: raw.normalize("NFC").replace(/\[@([^\]]+)\]/g, "$1").replace(/@(?=Brain Data|How it works|Datos del cerebro|Cómo funciona)/g, "").replace(/\s+/g, " ").trim(),
  })).filter((line) => line.text !== "");
  return lines.length > 1 && lines[0].text.startsWith("```") && lines.at(-1).text === "```" ? lines.slice(1, -1) : lines;
}

const sameProduct = (text) => text.replace(/Ultimate Brain|Segundo Cerebro/g, "Sentina PCS");

export function fingerprint(text) {
  return createHash("sha256").update(sameProduct(comparable(text).map((line) => line.text).join("\n"))).digest("hex");
}

export function whoseText(everyText, page) {
  const known = Object.entries(everyText).find(([name]) => titled(name) === titled(page.name))?.[1];
  if (known === undefined) return "yours";
  const described = fingerprint(page.description);
  const noBody = comparable(page.body).length === 0;
  const whole = noBody ? known.texts.includes(described) : known.lines.includes(described) && known.texts.includes(fingerprint(page.body));
  return whole ? "product" : "yours";
}

function firstDifference(product, page) {
  const left = comparable(product);
  const right = comparable(page);
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const a = left[index]?.text;
    const b = right[index]?.text;
    if (a !== b) return { line: left[index]?.number, product: a, page: b };
  }
  return null;
}

const normal = (name) => name.normalize("NFC").replace(/\s+/g, " ").trim();
const titled = (name) => normal(name).toLowerCase();
const pageOf = (pages, name) => pages.find((page) => normal(page.name) === name) ?? pages.find((page) => titled(page.name) === titled(name));

export function setOf(sets, pages) {
  const names = new Set(pages.map((page) => titled(page.name)));
  const held = (set) => set.skills.filter((skill) => names.has(titled(skill.name))).length;
  return sets.reduce((best, set) => held(set) > held(best) ? set : best);
}

export function pagesToChange(skills, everyText, pages, file, inUse = skills.map((skill) => skill.name)) {
  const named = pages.map((page) => normal(page.name));
  return comparePages(skills, pages, file).map((result) => {
    if (result.status === "same" || result.status === "missing") return result;
    const page = result.status === "extra" ? pages[result.at] : pageOf(pages, result.name);
    const exact = normal(page.name) === result.name;
    const twice = named.filter((name) => exact ? name === result.name : titled(name) === titled(result.name)).length > 1;
    const otherLanguage = result.status === "extra" && inUse.some((name) => titled(name) === titled(result.name));
    if (twice || otherLanguage || whoseText(everyText, page) === "yours") return { ...result, status: "yours", was: result.status };
    return { ...result, status: result.status === "extra" ? "retired" : "earlier" };
  });
}

export function comparePages(skills, pages, file = ENGLISH.file) {
  const left = new Set(pages);
  const results = skills.map((skill) => {
    const page = pageOf(pages, skill.name);
    if (page === undefined) return { name: skill.name, status: "missing" };
    left.delete(page);
    const noBody = comparable(page.body).length === 0;
    const textInDescription = firstDifference(skill.text, page.description);
    if (!skill.inBody && (noBody || textInDescription === null)) {
      const layout = "the text in Description";
      if (textInDescription) return { name: skill.name, status: "differs", layout, where: "Description", ...textInDescription };
      if (noBody) return { name: skill.name, status: "same", layout };
      return { name: skill.name, status: "differs", layout, where: "the body", product: undefined, page: comparable(page.body)[0].text };
    }
    const layout = skill.inBody ? "its own places, the text in the body" : "the text in the body";
    for (const [where, product, text] of [["Description", skill.line, page.description], ["the body", skill.text, page.body]]) {
      const difference = firstDifference(product, text);
      if (difference) return { name: skill.name, status: "differs", layout, where, ...difference };
    }
    return { name: skill.name, status: "same", layout };
  });
  for (const page of left) {
    const again = skills.some((skill) => titled(skill.name) === titled(page.name));
    results.push({ name: normal(page.name) || "(no name)", status: "extra", at: pages.indexOf(page), why: again ? "a second page of this name" : `no skill of ${file}` });
  }
  return results;
}

function excerpt(line, other) {
  if (line === undefined) return "(nothing)";
  let at = 0;
  while (at < line.length && line[at] === other?.[at]) at++;
  const from = Math.max(0, at - 50);
  return `${from > 0 ? "…" : ""}${line.slice(from, at + 70)}${line.length > at + 70 ? "…" : ""}`;
}

function report(result) {
  const head = `${result.status.padEnd(7)}  ${result.name}`;
  if (result.status === "missing") return head;
  if (result.status === "earlier") return `${head}: the product's own text of an earlier version`;
  if (result.status === "retired") return `${head}: the product's own text, for a skill with no page any more`;
  if (result.was === "extra") return `${head}: ${result.why}, or not the product's text: leave it`;
  if (result.status === "same") return `${head} (${result.layout})`;
  return `${head} (${result.layout}): ${result.where}${result.line ? `, line ${result.line} of the product's text` : ""}
           product: ${excerpt(result.product, result.page)}
           page:    ${excerpt(result.page, result.product)}`;
}

function readPages(path) {
  const pages = JSON.parse(readFileSync(path, "utf8").replace(/^﻿/, ""));
  const valid = Array.isArray(pages) && pages.every((page) => ["name", "description", "body"].every((key) => typeof page?.[key] === "string"));
  if (!valid) throw new Error("it must be a list of pages, each with the texts name, description and body");
  return pages;
}

function main(args) {
  if (args.length !== 1) throw new Error("give one file");
  let pages;
  try { pages = readPages(args[0]); }
  catch (error) { throw new Error(`can't read ${args[0]}: ${error.message}`); }
  const sets = [ENGLISH, SPANISH].map((set) => {
    const read = (file) => readFileSync(join(NOTION, set.folder, file), "utf8");
    return { ...set, skills: parseSkills(read("brain-assistant.md"), read) };
  });
  const { file, skills } = setOf(sets, pages);
  if (file === SPANISH.file) process.stdout.write(`Compared with the Spanish skills, ${file}\n`);
  const everyText = JSON.parse(readFileSync(join(NOTION, EVERY_TEXT), "utf8"));
  const results = pagesToChange(skills, everyText, pages, file, sets.flatMap((set) => set.skills.map((skill) => skill.name)));
  for (const result of results) process.stdout.write(`${report(result)}\n`);
  const counts = ["same", "earlier", "retired", "yours", "missing"].map((status) => `${results.filter((result) => result.status === status).length} ${status}`);
  process.stdout.write(`${counts.join(" · ")}\n`);
  if (results.some((result) => result.status !== "same")) process.exitCode = 1;
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(import.meta.filename)) {
  try { main(process.argv.slice(2)); }
  catch (error) {
    process.stderr.write(`${error.message}\n\n${USAGE}\n`);
    process.exitCode = 1;
  }
}
