import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { RETIRED_SKILLS } from "../src/lib/own-skills.ts";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();
const ROOT = join(import.meta.dirname, "..");
const OLD = [...RETIRED_SKILLS.keys()];
const NAMED = new RegExp(`(?<![\\w-])(?:${[...OLD].sort((a, b) => b.length - a.length).join("|")})(?![\\w-])`, "g");

const RECORDS = [
  [/^(?:decisions|build|reviews|synthesis)\/|^CHANGELOG\.md$/, "decisions, plans and finished releases"],
  [/^docs\/(?:acceptance-[\w.]+|skills-inventory|skills-migration-plan)\.md$/, "a finished check or study"],
  [/^eval\/(?!e2e\/)/, "a recorded run, and the phrases it asked"],
  [/^notion\/migrations\/00(?:[0-2]\d|3[0-5])-/, "a migration of an earlier release"],
  [/^tests\/fixtures\//, "what an earlier release wrote"],
];
const SAY_WHAT_BECAME_OF_THEM = {
  "notion/migrations/README.md": "says what each name is now",
  "src/lib/own-skills.ts": "the one list, RETIRED_SKILLS",
  "spec/skills-delivery.md": "sections 9.7 to 9.15 and the releases' tables",
  "spec/surface.md": "section 2, the changes of each release",
  "spec/cli/link.md": "the names of the paragraph before 0.26.0",
  "spec/cli/upgrade.md": "the lines the upgrade prints about them",
  "spec/assistant.md": "the skill's name before 0.26.0",
  "eval/e2e/lib/scenarios/0760-r-review-propose.mjs": "the source of its proposals",
};
const TESTS = ["old-skill-names.test.mjs", "twelve-skills.test.mjs", "twelve-skills-upgrade.test.ts", "assistant-subagent.test.ts", "surface.test.ts", "skills-phrases.test.mjs"].map((name) => `tests/${name}`);
const KEPT = [
  /\.claude[\\/]agents[\\/]ultimate-assistant\.md|"agents", "ultimate-assistant\.md"|`ultimate-assistant\.md`|agents\/ultimate-assistant(?:\.md)?/g,
  /^name: ultimate-assistant$/gm,
  /--agent ultimate-assistant/g,
  /agent:ultimate-assistant\//g,
  /\.brain-workflow\.json|brain-workflow\.lock/g,
  /decisions\/0072-ultimate-assistant/g,
];
const SUB_AGENT = {
  "spec/capture-and-review.md": /^\| `ultimate-assistant` \(\[assistant\.md\]/gm,
  "spec/memory.md": /the template's `ultimate-assistant` doesn't/g,
};

const textOf = (path) => readFileSync(join(ROOT, path), "utf8").replaceAll("\r\n", "\n");
export const oldNamesIn = (path, text) => {
  let rest = KEPT.reduce((left, kept) => left.replace(kept, "·"), text);
  if (SUB_AGENT[path]) rest = rest.replace(SUB_AGENT[path], "·");
  return rest.split("\n").flatMap((line, at) => [...line.matchAll(NAMED)].map(([name]) => `${path}:${at + 1}: ${name}`));
};
const allowed = (path) => RECORDS.some(([where]) => where.test(path)) || path in SAY_WHAT_BECAME_OF_THEM || TESTS.includes(path);
const files = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0")
  .filter((path) => path && existsSync(join(ROOT, path)) && statSync(join(ROOT, path)).isFile() && /\.(?:md|ts|mjs|js|json|txt|yml|yaml|sh|html|toml)$/.test(path));

test("no old skill name is left where a person or an agent would meet it (skills-delivery §9.15)", () => {
  assert.ok(files.length > 1000 && OLD.length === 8, `${files.length} files, ${OLD.length} names`);
  assert.deepEqual(files.filter((path) => !allowed(path)).flatMap((path) => oldNamesIn(path, textOf(path))), []);
});

test("each file allowed to name one still does, and no folder of an old skill is left in any tree", () => {
  for (const path of [...Object.keys(SAY_WHAT_BECAME_OF_THEM), ...TESTS.slice(3)]) assert.notDeepEqual(textOf(path).match(NAMED), null, path);
  for (const tree of ["brain", ".agents/skills"]) assert.deepEqual(readdirSync(join(ROOT, tree)).filter((name) => OLD.includes(name)), [], tree);
});

test("the guard sees an old name in a sentence, a path, a folder's block and a list, and leaves what keeps its name", () => {
  const say = (text) => oldNamesIn("brain/brain-howto/SKILL.md", text).length;
  for (const text of ["Use the `brain-workflow` skill.", "(brain-workflow-adopt)", "../ultimate-assistant/references/ramble.md", "[\"brain-query\", \"brain-grilling\"]", "brain-wait-what's"]) assert.equal(say(text), 1, text);
  for (const text of [".claude/agents/ultimate-assistant.md", "claude --agent ultimate-assistant", "agent:ultimate-assistant/20270101T090000Z", ".brain-workflow.json", "brain workflow show", "brain-workflows"]) assert.equal(say(text), 0, text);
});
