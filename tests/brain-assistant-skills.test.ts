import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");

function textBlocks(markdown: string): string[] {
  const blocks: string[] = [];
  let current: string[] | null = null;
  for (const line of markdown.split("\n")) {
    if (current === null && line === "```text") current = [];
    else if (current !== null && line === "```") {
      blocks.push(current.join("\n"));
      current = null;
    } else if (current !== null) current.push(line);
  }
  return blocks;
}

type Entry = { name: string; description: string | undefined; blocks: string[]; text: string };

function skillEntries(assistant: string): Entry[] {
  const section = assistant.slice(assistant.indexOf("\n## Skills\n"));
  const entries: { name: string; lines: string[] }[] = [];
  let fenced = false;
  for (const line of section.split("\n").slice(2)) {
    if (line.startsWith("```")) fenced = !fenced;
    if (!fenced && line.startsWith("### ")) entries.push({ name: line.slice(4).trim(), lines: [] });
    else if (!fenced && line.startsWith("## ")) break;
    else entries.at(-1)?.lines.push(line);
  }
  return entries.map(({ name, lines }) => {
    const text = lines.join("\n");
    return { name, description: /^\*\*Description:\*\* (.+)$/m.exec(text)?.[1], blocks: textBlocks(text), text };
  });
}

async function publishedPages() {
  const pages = [];
  for (const entry of skillEntries(await read("notion/brain-assistant.md"))) {
    let description = entry.blocks[0];
    let body = "";
    if (entry.blocks.length === 0) {
      const link = /^\*\*Text:\*\* .*?\]\(([^)]+\.md)\)/m.exec(entry.text)?.[1];
      assert.ok(link, `${entry.name} has a text block or a Text: line that links its source`);
      const source = textBlocks(await read(join("notion", link)));
      assert.equal(source.length, 1, `${link} holds one text block`);
      description = entry.description!;
      body = source[0];
    }
    pages.push({ title: entry.name, line: entry.description, description, body });
  }
  return pages;
}

test("publishing the skills creates six pages, the three of 0.26.0 after Today, Prep and Write minutes", async () => {
  const pages = await publishedPages();
  assert.deepEqual(pages.map((page) => page.title), ["Today", "Prep", "Write minutes", "Test my plan", "Questions for someone", "Research"]);
  for (const page of pages) {
    assert.ok(page.line, `${page.title} has a Description line`);
    if (page.title === "Write minutes") {
      assert.equal(page.description, page.line, "Write minutes' Description is its Description line");
      assert.ok(page.body.trim().length > 0, "Write minutes' body is the minutes prompt");
    } else {
      assert.match(page.description, /^Goal: /, `${page.title}'s Description is its text block`);
      assert.equal(page.body, "", `${page.title}'s body is empty`);
      for (const line of page.description.split("\n")) assert.ok(line.length < 2000, `${page.title}: a line fits one item`);
    }
  }
});

test("the prompt, the setup and the specs name one place for a skill's text: Description (CC-385)", async () => {
  const prompt9 = await read("notion/prompts/09-assistant-and-guide.md");
  assert.match(prompt9, /\*\*Description:\*\* the skill's whole text block, word for word/);
  assert.match(prompt9, /\*\*Body:\*\* empty/);
  assert.match(prompt9, /at most 2000 characters/);
  assert.match(await read("notion/brain-assistant.md"), /A skill's whole text block goes in Description, and the body stays empty/);
  assert.match(await read("spec/setup.md"), /A skill page keeps its whole text block in \*\*Description\*\*, with an empty body/);
  assert.match(await read("docs/notion-space-design.md"), /in its \*\*Description\*\* property, and its body is empty/);
  for (const file of ["notion/prompts/09-assistant-and-guide.md", "notion/brain-assistant.md", "notion/pasting-the-minutes-prompt.md", "spec/setup.md", "docs/notion-space-design.md"]) {
    assert.doesNotMatch(await read(file), /as the body|replace the body|text block is the page body/, file);
  }
});

test("Write minutes' body equals the minutes prompt, which has one source: minutes-format.md", async () => {
  const minutes = await read("notion/minutes-format.md");
  const start = minutes.indexOf("```text\n") + "```text\n".length;
  const prompt = minutes.slice(start, minutes.indexOf("\n```\n", start));
  assert.match(prompt, /^Write the minutes of the meeting transcript/);
  const page = (await publishedPages()).find((p) => p.title === "Write minutes");
  assert.equal(page?.body, prompt);
  const entry = skillEntries(await read("notion/brain-assistant.md")).find((e) => e.name === "Write minutes");
  assert.deepEqual(entry?.blocks, [], "brain-assistant.md keeps no copy of the minutes prompt");
  assert.match(entry!.text, /\[minutes-format\.md\]\(minutes-format\.md\)/);
  assert.match(await read("notion/prompts/09-assistant-and-guide.md"), /Write minutes has no text block there: its body is the text block of \[\.\.\/minutes-format\.md\]/);
});

test("Write minutes says which meeting, where it writes, when it stops, and leaves Brain Status to the user", async () => {
  const line = skillEntries(await read("notion/brain-assistant.md")).find((entry) => entry.name === "Write minutes")!.description!;
  assert.match(line, /The meeting is the page I have open, or the one I name; when two could be it, ask me which\./);
  assert.match(line, /show me the minutes, and wait for my yes\. Only then add the minutes to the meeting's page, where there are none, below the transcript, and nothing else\./);
  const spanish = /^\*\*Descripción:\*\* (Escribe las notas .+)$/m.exec(await read("notion/es/brain-assistant.md"))![1]!;
  assert.match(spanish, /muéstrame las notas y espera mi sí\. Solo entonces añade las notas a la página de la reunión, donde no haya, debajo/);
  assert.match(line, /No transcript on the page, minutes already there, or a Brain Status that isn't New: say so and write nothing\./);
  assert.match(line, /Leave Brain Status as it is: I set it to Ready\./);
  assert.doesNotMatch(line, /\.md\b/, "the Description names no repo file a Notion user can't open");
});

test("Today and Prep only read, in both languages, and neither needs an agent of Notion", async () => {
  for (const [path, only] of [["notion/brain-assistant.md", "Read only. Don't edit anything."], ["notion/es/brain-assistant.md", "Solo lectura."]] as const) {
    const text = await read(path);
    const skills = text.slice(text.indexOf("\n## Skills\n")).split("\n### ").slice(1, 3);
    for (const skill of skills) {
      assert.ok(textBlocks(skill)[0]!.includes(only), `${path}: ${skill.slice(0, 20)}`);
      assert.doesNotMatch(skill, /Notion AI|Brain Assistant|Custom Agent/, path);
    }
  }
});

test("no shipped text outside migrations, decisions and history counts ten or eleven skills", async () => {
  const found: string[] = [];
  const dirs = ["notion", "docs", "spec", "templates", ".agents"];
  const files = ["README.md", "AGENTS.md"];
  for (const dir of dirs) {
    for (const file of await readdir(join(root, dir), { recursive: true })) {
      if (file.endsWith(".md") && !(dir === "notion" && file.startsWith("migrations"))) files.push(`${dir}/${file}`);
    }
  }
  for (const file of files) {
    (await read(file)).split("\n").forEach((line, index) => {
      if (/\b(?:[Tt]en|[Ee]leven) (?:skills|pages)\b/.test(line)) found.push(`${file}:${index + 1}`);
    });
  }
  assert.deepEqual(found, []);
});
