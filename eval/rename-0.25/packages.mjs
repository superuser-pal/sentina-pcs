import { cpSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const OLD = "ultimate-brain";
export const NEW = "renamed-brain-trial";
export const OLD_VERSION = "0.24.0";
export const LAST_VERSION = "0.25.0";
const BEFORE = { skills: "1.20.0", range: ">=0.24.0-0 <0.25.0" };
const AFTER = { skills: "1.21.0", range: ">=0.25.0-0 <0.26.0" };
const INSTALL_OLD = `npm install -g ${OLD}`;
const INSTALL_NEW = `npm install -g ${NEW}`;
const MOVED = `${OLD} has a new name: ${NEW}. Your brain, settings and schedule stay as they are. Run these, one at a time: npm uninstall -g ${OLD}, then ${INSTALL_NEW}, then brain upgrade.`;
const LAST_PROGRAM = `#!/usr/bin/env node
const message = ${JSON.stringify(MOVED)};
if (process.argv.includes("--json")) process.stdout.write(JSON.stringify({ ok: false, error: { code: "PACKAGE_MOVED", message } }) + "\\n");
else process.stderr.write(message + "\\n");
process.exitCode = 3;
`;

const edit = (file, change) => {
  const before = readFileSync(file, "utf8");
  const after = change(before);
  if (after === before) throw new Error(`nothing changed in ${file}`);
  writeFileSync(file, after);
};
const editJson = (file, change) => edit(file, (text) => `${JSON.stringify(change(JSON.parse(text)), null, 2)}\n`);

function versioned(folder, version, { skills, range }, computeIntegrity) {
  editJson(join(folder, "package.json"), ({ scripts, ...rest }) => ({ ...rest, version }));
  editJson(join(folder, ".agents", "skills", "snapshot.json"), (manifest) => ({ ...manifest, version: skills, cli: range, integrity: computeIntegrity(manifest.skills) }));
}

function renamed(folder) {
  editJson(join(folder, "package.json"), (manifest) => ({ ...manifest, name: NEW, bin: { brain: "bin/brain.js" } }));
  edit(join(folder, "dist", "lib", "skills.js"), (text) => text.replace(`value.name === "${OLD}"`, `value.name === "${NEW}"`));
  edit(join(folder, "dist", "lib", "skills-pin.js"), (text) => text.replaceAll(INSTALL_OLD, INSTALL_NEW));
  edit(join(folder, "dist", "text", "access.js"), (text) => text.replaceAll(INSTALL_OLD, INSTALL_NEW));
  edit(join(folder, "templates", "brain", "AGENTS.md"), (text) => text.replaceAll(INSTALL_OLD, INSTALL_NEW));
}

export async function makePackages({ checkout, folder, npm }) {
  mkdirSync(join(folder, "base"), { recursive: true });
  const { stdout } = await npm(["pack", "--json", "--pack-destination", folder, checkout]);
  const packed = join(folder, JSON.parse(stdout.slice(stdout.indexOf("[")))[0].filename);
  await npm(["install", "--prefix", join(folder, "base"), "--ignore-scripts", packed]);
  const source = join(folder, "base", "node_modules", OLD);
  const built = (name) => import(pathToFileURL(join(source, "dist", "lib", `${name}.js`)).href);
  const { computeIntegrity } = await built("skills-snapshot");
  const { SECRET_SCAN_HOOK } = await built("secret-scan");
  const copy = (name, change) => {
    const target = join(folder, name);
    cpSync(source, target, { recursive: true });
    change(target);
    return target;
  };

  const old = copy("old", (at) => versioned(at, OLD_VERSION, BEFORE, computeIntegrity));
  const oldPatch = copy("old-patch", (at) => versioned(at, "0.24.1", BEFORE, computeIntegrity));
  const next = copy("new", (at) => { versioned(at, "0.25.0", AFTER, computeIntegrity); renamed(at); });
  const digest = `sha256:${createHash("sha256").update(SECRET_SCAN_HOOK).digest("hex")}`;
  const fixed = copy("new-knows-old-hook", (at) => {
    versioned(at, "0.25.1", AFTER, computeIntegrity);
    renamed(at);
    edit(join(at, "dist", "lib", "secret-scan.js"), (text) => text.replace("const EARLIER_HOOKS = new Set([", `const EARLIER_HOOKS = new Set([\n    "${digest}",`));
  });
  const last = join(folder, "last");
  mkdirSync(join(last, "bin"), { recursive: true });
  writeFileSync(join(last, "package.json"), `${JSON.stringify({ name: OLD, version: LAST_VERSION, type: "module", bin: { [OLD]: "bin/brain.js", brain: "bin/brain.js" } }, null, 2)}\n`);
  writeFileSync(join(last, "bin", "brain.js"), LAST_PROGRAM);

  const tarballs = [];
  for (const at of [old, oldPatch, last, next, fixed]) {
    const manifest = JSON.parse(readFileSync(join(at, "package.json"), "utf8"));
    const said = await npm(["pack", "--json", "--ignore-scripts", "--pack-destination", folder, at]);
    const file = join(folder, `${manifest.name}-${manifest.version}.tgz`);
    const made = join(folder, JSON.parse(said.stdout.slice(said.stdout.indexOf("[")))[0].filename);
    if (made !== file) renameSync(made, file);
    tarballs.push({ manifest, file });
  }
  return tarballs;
}
