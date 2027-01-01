import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { fingerprint, parseSkills } from "./skills-pages-check.mjs";

const ROOT = join(import.meta.dirname, "..");
const FILE = join(ROOT, "notion", "skill-texts.json");
const FOLDERS = ["", "es/"];

const git = (...args) => execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1e8 });

export function addSkills(known, skills) {
  for (const { name, line, text } of skills) {
    known[name] ??= { lines: [], texts: [] };
    for (const [key, value] of [["lines", line], ["texts", text]]) {
      const hash = fingerprint(value);
      if (!known[name][key].includes(hash)) known[name][key].push(hash);
    }
  }
  return known;
}

function atTag(tag, folder) {
  const read = (file) => git("show", `${tag}:notion/${folder}${file}`);
  let assistant;
  try { assistant = read("brain-assistant.md"); } catch { return []; }
  return parseSkills(assistant, read);
}

function main() {
  const tags = git("tag", "--list", "v*").trim().split("\n").sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  if (tags[0] === "") throw new Error("no v* tag here: run git fetch --tags first");
  const known = JSON.parse(readFileSync(FILE, "utf8"));
  for (const tag of tags) for (const folder of FOLDERS) addSkills(known, atTag(tag, folder));
  for (const folder of FOLDERS) {
    const read = (file) => readFileSync(join(ROOT, "notion", folder, file), "utf8");
    addSkills(known, parseSkills(read("brain-assistant.md"), read));
  }
  writeFileSync(FILE, `${JSON.stringify(known, null, 1)}\n`);
  process.stdout.write(`${Object.keys(known).length} skills, ${Object.values(known).reduce((sum, { texts }) => sum + texts.length, 0)} texts\n`);
}

if (process.argv[1] === import.meta.filename) main();
