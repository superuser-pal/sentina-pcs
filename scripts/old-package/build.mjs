import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { LAST_VERSION, NAMES, OLD_PACKAGE } from "../product-name.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
const USAGE = `Usage: node scripts/old-package/build.mjs --out <new folder>
  Write the last version of ${OLD_PACKAGE}, ${LAST_VERSION}, ready for npm. It publishes nothing.
  Its README and its message say where to go. The notice for npm deprecate is printed.`;

const filled = (name) => readFileSync(join(HERE, name), "utf8")
  .replaceAll("@PRODUCT@", NAMES.product).replaceAll("@PACKAGE@", NAMES.package).replaceAll("@REPOSITORY@", NAMES.repository);

export const notice = () => filled("notice.txt").trim();

export function buildOldPackage(out) {
  const { license, author, repository } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  mkdirSync(join(out, "bin"), { recursive: true });
  const manifest = { name: OLD_PACKAGE, version: LAST_VERSION, description: notice(), license, author, repository, bin: { [OLD_PACKAGE]: "bin/brain.js", brain: "bin/brain.js" }, files: ["bin"] };
  writeFileSync(join(out, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(join(out, "bin", "brain.js"), filled("brain.js"), { mode: 0o755 });
  writeFileSync(join(out, "README.md"), filled("README.md"));
  copyFileSync(join(ROOT, "LICENSE"), join(out, "LICENSE"));
  return out;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { values } = parseArgs({ options: { out: { type: "string" } } });
    if (values.out === undefined) throw new Error("--out is missing");
    process.stdout.write(`${buildOldPackage(resolve(values.out))}\n${notice()}\n`);
  } catch (error) {
    process.stderr.write(`${error.message}\n${USAGE}\n`);
    process.exitCode = 1;
  }
}
