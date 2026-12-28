import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { changedFiles } from "./macos-tests.mjs";

export const INSTALLER_FILES = [
  ".github/workflows/ci.yml",
  "bin/brain.js",
  "package-lock.json",
  "package.json",
  "scripts/build-installer.mjs",
  "scripts/common.mjs",
  "scripts/installer-needed.mjs",
  "scripts/shrinkwrap.mjs",
  "scripts/try-installer.mjs",
  "src/commands/init.ts",
  "src/lib/drop-folder.ts",
  "src/lib/secret-scan.ts",
];
const covered = (path) => path !== undefined && (path.startsWith("scripts/install/") || INSTALLER_FILES.includes(path));

export function installerNeed(repo, pr, head) {
  try {
    const touched = [...new Set(changedFiles(repo, pr, head).flatMap(({ filename, previous_filename: before }) => [filename, before]))].filter(covered);
    return { needed: touched.length > 0, reason: touched.length > 0 ? `the install is tried: ${touched.join(", ")}` : "the install is not tried: no changed file is on the list in scripts/installer-needed.mjs" };
  } catch (error) { return { needed: true, reason: `the install is tried: the changed files can't be read (${error.message})` }; }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [pr, head] = process.argv.slice(2);
  const { needed, reason } = installerNeed(process.env.GITHUB_REPOSITORY, pr, head);
  appendFileSync(process.env.GITHUB_OUTPUT, `needed=${needed}\n`);
  process.stdout.write(`${reason}\n`);
}
