import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";

import { ROOT } from "./common.mjs";

const TEST = "node --experimental-strip-types --test";
const SHOWN_LINES = 40;

export const CHECKS = [
  { name: "types", run: "npm run --silent typecheck", repair: "fix the type errors" },
  { name: "comments", run: "npm run --silent lint:comments", repair: "take the new comments out, or lower the baseline with node scripts/comments.mjs update" },
  { name: "private text", run: "node --no-warnings --experimental-strip-types scripts/leak-check.mjs", repair: "replace the text on each line named with a made-up one" },
  { name: "old name", run: "node scripts/old-name.mjs", repair: "write the product's new name, or give the place a rule in scripts/old-name-list.mjs (spec/product-name.md §8)" },
  { name: "skills copy and style", run: "npm run --silent pretest", repair: "fix brain/<name>/, stage it, then npm run skills" },
  { name: "language", run: "npm run --silent language", repair: "follow spec/language.md §8; npm run words rebuilds the word list" },
  { name: "task rows", run: "node scripts/task.mjs check", repair: "fix the task's row in build/TASKS.md and commit it (this check reads the last commit)" },
  { name: "macOS list", run: `${TEST} tests/scripts-macos-tests.test.mjs`, repair: "add each file named to MACOS_FILES in scripts/macos-tests.mjs, in order" },
  { name: "word budget", run: `${TEST} tests/scripts-word-budget.test.mjs`, repair: "shorten the skill, or node scripts/word-budget.mjs update with the reason in the PR" },
  { name: "test files", run: `${TEST} tests/scripts-ci-parts.test.mjs`, repair: "put each test file in tests/, named *.test.ts or *.test.mjs" },
  { name: "Git in tests", run: `${TEST} tests/test-git-env.test.ts`, repair: "import tests/git-env.ts in each test file that runs Git" },
  { name: "command index", run: `${TEST} tests/cli-contract-index.test.ts`, repair: "list each command section of spec/cli/ in the index of spec/cli.md" },
  { name: "public names", run: `${TEST} tests/surface.test.ts`, repair: "make spec/surface.md and the code hold the same names" },
  { name: "settings commands", run: `${TEST} tests/config-commands.test.ts`, repair: "print a brain config command as the program takes it: a key of spec/schemas/brain.schema.json, and a JSON value ('\"es\"')" },
  { name: "skill commands", run: `${TEST} tests/skills-commands.test.ts`, repair: "write in brain/<name>/ what the test asks for: a command as the CLI takes it, or a link from the skill to its reference" },
  { name: "guides", run: `${TEST} "tests/guides-*.test.ts"`, repair: "make the README and the setup page, in both languages, say what the product says" },
  { name: "installer", run: `${TEST} tests/installer.test.mjs`, repair: "make the install prompt, both scripts, their pins and the skill's words for a no agree, in both languages" },
  { name: "product name", run: `${TEST} tests/product-name.test.ts`, repair: "write the product's names, old and new, where the test looks for them (spec/product-name.md)" },
  { name: "command lists", run: `${TEST} tests/made-up-language.test.ts tests/text-space-rows.test.ts`, repair: "put a new command, or a new input of one, on the list the test names, with its reason" },
  { name: "scheduled runs", run: `${TEST} --test-name-pattern "has its line in cli.md|exactly one of the two lists|holds the same two lists" tests/unattended-guard.test.ts tests/wrong-brain.test.ts`, repair: "put each writing command in one list of spec/cli.md §4.2, and in GOVERNING_COMMANDS when a scheduled run is refused it" },
  { name: "product files", run: `${TEST} --test-name-pattern="is known by its hash" tests/skill-commits.test.ts`, repair: "add the hash it prints to RELEASED_PRODUCT_FILES in src/lib/product-files.ts, and keep the earlier ones: without it, an upgrade or a step back takes the file for one the user edited" },
  { name: "going back", run: `${TEST} tests/rollback-before-0-22-0.test.ts`, repair: "name a new setting of brain.json in the test's list and where going back is explained: spec/skills-delivery.md §8.1, docs/setup.md, docs/releasing.md" },
  { name: "setup texts", run: `${TEST} tests/setup-spanish.test.ts tests/setup-used.test.ts`, repair: "make brain/brain-setup/ and its references/es.md say the same, or change the test with the text it quotes" },
];

function outcomeOf(status, output) {
  if (status !== 0) return "FAILED";
  const plain = stripVTControlCharacters(output);
  const count = (word) => Number(new RegExp(`^(?:ℹ|#) ${word} (\\d+)$`, "m").exec(plain)?.[1] ?? 0);
  return count("tests") > 0 && count("tests") === count("skipped") ? "not run on this system" : "ok";
}

function runCheck({ name, run, repair }) {
  const started = performance.now();
  return new Promise((done) => {
    const child = spawn(run, { cwd: ROOT, shell: true, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding("utf8").on("data", (text) => { output += text; });
    child.on("error", (error) => { output += error.message; });
    child.on("close", (status) => done({ name, run, repair, output, outcome: outcomeOf(status, output), seconds: (performance.now() - started) / 1000 }));
  });
}

export async function runGuards(checks = CHECKS, write = (text) => process.stdout.write(text)) {
  const started = performance.now();
  const results = await Promise.all(checks.map(async (check) => {
    const result = await runCheck(check);
    const repair = result.outcome === "FAILED" ? `: ${result.repair}` : "";
    write(`${result.outcome}  ${result.name} (${result.seconds.toFixed(1)} s)${repair}\n`);
    return result;
  }));
  const failed = results.filter(({ outcome }) => outcome === "FAILED");
  for (const { name, run, output } of failed) write(`\n--- ${name}: ${run}\n${output.trimEnd().split("\n").slice(-SHOWN_LINES).join("\n")}\n`);
  write(`\n${failed.length === 0 ? "Guards passed" : `Guards failed: ${failed.map(({ name }) => name).join(", ")}`} in ${((performance.now() - started) / 1000).toFixed(1)} s\n`);
  return failed.length === 0;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (!(await runGuards())) process.exitCode = 1;
}
