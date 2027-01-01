import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const FOUR = ["Workflow", "Work type", "Logging level", "Log artifacts"];
const KEYS = ["workflow", "work_type", "logging_level", "log_artifacts"];
const files = async (folder: string) => (await readdir(join(root, folder), { recursive: true })).map((name) => `${folder}/${name.replaceAll("\\", "/")}`).filter((name) => /\.(ts|md|json)$/.test(name)).sort();

test("the eight settings on Areas and Projects are retired, and a Factory keeps its Workflow", async () => {
  const { databases } = JSON.parse(await read("notion/manifest.json"));
  const retired = (key: string) => databases.find((database: any) => database.key === key).properties.filter((property: any) => KEYS.includes(property.key)).map(({ key: name, retired: since }: any) => [name, since]);
  for (const database of ["areas", "projects"]) assert.deepEqual(retired(database), KEYS.map((key) => [key, "0.26.0"]), database);
  assert.deepEqual(retired("factories"), [["workflow", undefined]]);
});

test("a new space gets none of the eight, and one that has them hides them and keeps their values", async () => {
  const prompt = (await read("notion/prompts/02-databases.md")).split("\n");
  for (const database of ["Areas", "Projects"]) {
    const line = prompt.find((text) => text.includes(`"${database}": Name (title)`))!;
    assert.deepEqual(FOUR.filter((name) => line.includes(`${name} (`)), [], database);
  }
  assert.ok(prompt.some((text) => text.includes('"Factories": Name (title), Workflow (select: Standard, Connected)')));
  const migration = await read("notion/migrations/0036-to-review-who-does-it-and-a-few-fields-first.md");
  const step = migration.slice(migration.indexOf("### C2 "), migration.indexOf("## Part D"));
  for (const name of [...FOUR, "Flujo de trabajo", "Tipo de trabajo", "Nivel de registro", "Qué registrar"]) assert.ok(step.includes(`**${name}**`), name);
  for (const part of ["**Already done?**", "**Hide, never delete.**", "**Undo:**", "**Back to 0.25.0:** undone", "**Read back**"]) assert.ok(step.includes(part), part);
});

test("no file of the program or of the skills reads the eight, but the move of work tied to that page", async () => {
  const names = /logging_level|log_artifacts|Logging level|Log artifacts|Nivel de registro|Qué registrar/;
  const found: string[] = [];
  for (const file of [...await files("src"), ...await files("brain")]) for (const line of (await read(file)).split("\n")) if (names.test(line)) found.push(`${file}: ${line.trim().slice(0, 60)}`);
  const allowed = [/^brain\/brain-connect-notion\/references\/connect\.md: - \*\*Retired fields:\*\*/, /^brain\/brain-tasks\/references\/factory\.md: (?:4\. \*\*The old page:\*\*|\*\*First read the old page's four settings\*\*)/, /^brain\/brain-howto\/references\//];
  assert.deepEqual(found.filter((line) => !allowed.some((one) => one.test(line))), []);
});
