import { copyFileSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { fail, ROOT } from "./common.mjs";

export const SHRINKWRAP = "npm-shrinkwrap.json";
const USAGE = `Usage: node scripts/shrinkwrap.mjs <command>
  write    copy package-lock.json to ${SHRINKWRAP}, which npm obeys when someone installs the package (npm runs this before it packs)
  remove   delete the copy (npm runs this after it packed)`;

export const readLock = () => JSON.parse(readFileSync(resolve(ROOT, "package-lock.json"), "utf8"));

export function unpinned(lock) {
  return Object.entries(lock.packages).filter(([path, { version, resolved, integrity }]) => path !== "" && !(version && resolved && /^sha512-/.test(integrity ?? ""))).map(([path]) => path);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [asked, ...more] = process.argv.slice(2);
  const copy = resolve(ROOT, SHRINKWRAP);
  if (more.length > 0 || !["write", "remove"].includes(asked)) fail(USAGE);
  else if (asked === "remove") rmSync(copy, { force: true });
  else {
    const loose = unpinned(readLock());
    if (loose.length > 0) fail(`package-lock.json has no version, address or hash for ${loose.join(", ")}`);
    else copyFileSync(resolve(ROOT, "package-lock.json"), copy);
  }
}
