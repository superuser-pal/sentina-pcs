import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { satisfies } from "../src/lib/skills-range.ts";
import { validateSnapshot } from "../src/lib/skills-snapshot.ts";
import { buildSnapshot, checkCopy, readSource, releaseMeta, Refusal, writeFolder } from "./skills-snapshot.mjs";

export function releaseSkillsVersion(productVersion) {
  return productVersion.replace(/^\d+/, (major) => String(Number(major) + 1));
}

export function prepareSkills({ root, productVersion, head }) {
  const copy = checkCopy(root, { commit: head });
  if (copy.reason !== null) return { problems: [`skills copy: ${copy.reason}`] };
  const source = readSource(root, { commit: head });
  if (!satisfies(productVersion, source.config.cli)) {
    return { problems: [`skills range ${source.config.cli} excludes ${productVersion}: set snapshot.config.json`] };
  }

  let built;
  try {
    built = buildSnapshot(source, releaseMeta(source, { version: releaseSkillsVersion(productVersion), commit: head }));
  } catch (error) {
    if (error instanceof Refusal) return { problems: [error.message] };
    throw error;
  }

  const folder = mkdtempSync(join(tmpdir(), "pcs-skills-release-"));
  try {
    writeFolder(folder, built.files);
    const invalid = validateSnapshot(folder).reason;
    if (invalid !== null) return { problems: [`the release copy is invalid (${invalid})`] };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  const { name, version, integrity } = built.manifest;
  return { problems: [], files: built.files, line: `Skills: ${name} ${version} (${integrity})` };
}
