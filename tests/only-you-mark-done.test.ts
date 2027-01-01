import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

const ROOT = join(import.meta.dirname, "..");
const DONE = "(?<![\\w-])(?:Done(?! when| line)|Completado)(?![\\w-])";
const VERB = "(?<![\\w-])(?:[Ss]ets?|[Ss]etting|[Mm]arks?|[Mm]oves?|[Tt]akes?|shows|[Pp]on|pone|pones|pongas|[Mm]arcar?|marcas|marco)(?![\\w-])";
const SETS = new RegExp(`${VERB}[^|]{0,90}?${DONE}|"status": ?"done"|→ (?:Status )?${DONE}|(?<![\\w-])Done (?:only )?when (?:the user|you|it)|^\`?[Dd]one\`? (?:only )?when`);
const A_TASK = /(?<![\w-])(?:tasks?|tareas?|work|trabajo|accepted|merged|evidence)(?![\w-])/i;
const NOT_A_TASKS_STATUS = /Brain Status (?:set )?to Done|Inbox row to Done|a project (?:such as|set to)|such as a project|(?:→.*){6}/;
const PLACES = ["brain", "templates/brain", "notion/guide-pages.md", "notion/es/guide-pages.md", "notion/brain-assistant.md"];

const ON_THEIR_YES = "the user's yes to that change, asked in the session";
const THEIR_WORDS = "the user's words, recorded with it";
const THEIR_OWN = "the user, in Notion";
const FORBIDS = "nobody: it says not to";
const CC_790 = "untrue since CC-779, and CC-790 rewrites it";

const WHO_SAID_SO: Record<string, Array<[sentence: string, who: string]>> = {
  "brain/brain-apply/SKILL.md": [["Status To Do → Done", ON_THEIR_YES], ["Record the answer and set its task Done?", ON_THEIR_YES], ["The brain sets the task Done this once.", ON_THEIR_YES]],
  "brain/brain-apply/references/expectation.md": [["its (a) also sets the task Done", ON_THEIR_YES]],
  "brain/brain-catch-up/SKILL.md": [["the tasks set to Done or Won't Do since the last look", THEIR_OWN]],
  "brain/brain-connect-notion/references/apps-es.md": [["Solo yo marco una tarea como Completado: nunca lo hagas.", FORBIDS]],
  "brain/brain-connect-notion/references/apps.md": [["Only I mark a task Done: never do it.", FORBIDS]],
  "brain/brain-howto/references/es/guide.md": [["el agente pregunta si anota la respuesta y pone la tarea en Completado", ON_THEIR_YES], ["cuando la pones en Completado o Descartada", THEIR_OWN], ["Cuando pones una tarea en Completado o Descartada", THEIR_OWN], ["el cerebro no pone ninguno", FORBIDS]],
  "brain/brain-howto/references/guide.md": [["the agent asks whether to record the answer and set the task Done", ON_THEIR_YES], ["when you set it Done or Won't Do", THEIR_OWN], ["When you set a task to Done or Won't Do", THEIR_OWN], ["the brain sets none of them", FORBIDS], ["then Done when you accept it, or when its PR is merged", CC_790], ["only you mark it Done", FORBIDS]],
  "brain/brain-ingest/references/extraction.md": [["A tracked question also asks to set its task Done", ON_THEIR_YES], ["is set Done only on that yes", ON_THEIR_YES]],
  "brain/brain-ingest/references/track.md": [["Record the answer and set its task Done?", ON_THEIR_YES], ["The brain sets the task Done once, on that yes.", ON_THEIR_YES]],
  "brain/brain-sync/SKILL.md": [["an approved `notion_change`, such as setting a tracked question's task Done", ON_THEIR_YES]],
  "brain/brain-weekly-review/SKILL.md": [["Set its new date, Done or Won't Do on the task in Notion.", THEIR_OWN]],
  "brain/brain-workflow/SKILL.md": [["Done only when the user says so; a merged PR doesn't", THEIR_WORDS], ["only the user's, whatever the work", THEIR_WORDS]],
  "brain/brain-workflow/references/factory.md": [["when the user accepts it as done", THEIR_WORDS]],
  "brain/brain-workflow/references/task-sections.md": [["the file's status: a Notion task of the same work stays in `review` until the user's words", "the agent, in the folder's own file and never in Notion"]],
  "brain/ultimate-assistant/SKILL.md": [["only they mark it Done", FORBIDS]],
  "brain/ultimate-assistant/references/ramble.md": [["\"Send the revised quote\" (task) → Status Done", ON_THEIR_YES]],
  "brain/ultimate-assistant/references/tasks-for-the-brain.md": [["On those words, and only on them", THEIR_WORDS]],
  "notion/es/guide-pages.md": [["Nunca pongas tu propio trabajo en Completado", FORBIDS], ["marcar su propio trabajo como Completado", FORBIDS]],
  "notion/guide-pages.md": [["Never set your own work to Done", FORBIDS], ["mark its own work Done", FORBIDS]],
};

async function markdown(place: string): Promise<string[]> {
  if (place.endsWith(".md")) return [place];
  return (await readdir(join(ROOT, place), { recursive: true })).filter((file) => file.endsWith(".md")).map((file) => `${place}/${file.replaceAll("\\", "/")}`);
}

function setsATaskDone(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\r?\n/).map((sentence) => sentence.trim()).filter((sentence) => SETS.test(sentence) && A_TASK.test(sentence) && !NOT_A_TASKS_STATUS.test(sentence));
}

test("each sentence of a skill or a guide that sets a task Done is here with who said so, and a new one is asked about (CC-779, connected-workflows.md §14.1)", async () => {
  const files = (await Promise.all(PLACES.map(markdown))).flat();
  const unlisted: string[] = [];
  const found = new Set<string>();
  for (const file of files) for (const sentence of setsATaskDone(await readFile(join(ROOT, file), "utf8"))) {
    const listed = (WHO_SAID_SO[file] ?? []).filter(([part]) => sentence.includes(part));
    if (listed.length === 0) unlisted.push(`${file}: ${sentence}`);
    for (const [part] of listed) found.add(`${file}: ${part}`);
  }
  assert.deepEqual(unlisted, [], "say here who decides it: only the user marks a task Done");
  assert.deepEqual(Object.entries(WHO_SAID_SO).flatMap(([file, parts]) => parts.map(([part]) => `${file}: ${part}`)).filter((part) => !found.has(part)), [], "a line here that no file has now");
});

test("the sentences the skills had before CC-779 are seen", () => {
  for (const before of [
    "Otherwise set Done (the mapped done status) on the task, read it back.",
    "Set the task's Status to Done through the MCP.",
    "Done only when the user accepts it, or its PR is merged and every point is met.",
    "`item put` with `\"status\": \"done\"` once the PR is merged.",
    "Cuando termines, pon la tarea en Completado.",
  ]) assert.equal(setsATaskDone(before).length, 1, before);
});

const SETS_AN_ITEM = /setStatus\(|(?:item!?|i)\.status = |\.accepted = |\baccepted: (?!null)/;
const ITEM_WRITES: Record<string, number> = { "src/commands/workflow.ts": 3, "src/lib/workflow-adopt.ts": 1, "src/lib/workflow-model.ts": 10 };

test("the program sets a task's item in the places the spec's table names, and no other file does", async () => {
  const counts: Record<string, number> = {};
  for (const folder of ["src/commands", "src/lib"]) for (const name of await readdir(join(ROOT, folder))) {
    if (!/^(?:workflow|factor|task|closed|overview)/.test(name)) continue;
    const writes = (await readFile(join(ROOT, folder, name), "utf8")).split("\n").filter((line) => SETS_AN_ITEM.test(line));
    if (writes.length > 0) counts[`${folder}/${name}`] = writes.length;
  }
  assert.deepEqual(counts, ITEM_WRITES, "connected-workflows.md §8.6 says who sets each status: add the new place there first");
});
