import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const neutralFolder = (id) => `s-${createHash("sha256").update(id).digest("hex").slice(0, 8)}`;

export const foldersFor = (scenarios) => Object.fromEntries(scenarios.map(({ id }) => [id, neutralFolder(id)]));

export function foldersIn(run) {
  const results = existsSync(run) ? readdirSync(run).filter((name) => /^results-[0-9a-f]+\.json$/.test(name)) : [];
  return Object.assign({}, ...results.map((name) => JSON.parse(readFileSync(join(run, name), "utf8")).folders ?? {}));
}
