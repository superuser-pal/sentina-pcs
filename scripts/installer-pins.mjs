import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { command, fail, ROOT } from "./common.mjs";
import { installerSource, readLocks, readPins, readTable, SYSTEMS } from "./build-installer.mjs";
import { readLock } from "./shrinkwrap.mjs";

const USAGE = `Usage: node --experimental-strip-types scripts/installer-pins.mjs <command>
  check   compare each pin of the install with its vendor: its hash, the newest version and known faults; fails on a wrong or unread one, and on a fault scripts/install/accepted.tsv doesn't accept
  locks   write scripts/install/locks/ again: MarkItDown's newest packages for each system, each with its hash (needs uv)`;

export const MARKITDOWN_PARTS = ["pdf", "docx", "pptx", "xlsx", "xls", "outlook"];
const PLATFORMS = {
  "macos-arm64": { uv: "aarch64-apple-darwin", wheel: /^macosx_\d+_\d+_(?:arm64|universal2)$/ },
  "macos-x64": { uv: "x86_64-apple-darwin", wheel: /^macosx_\d+_\d+_(?:x86_64|universal2|intel)$/ },
  "windows-x64": { uv: "x86_64-pc-windows-msvc", wheel: /^win_amd64$/ },
  "windows-arm64": { uv: "aarch64-pc-windows-msvc", wheel: /^win_arm64$/ },
};
const sameName = (name) => name.toLowerCase().replace(/[-_.]+/g, "-");
const majorOf = (version) => version.split(".")[0];
const FAILS = ["wrong", "unsafe", "changed", "unread"];
const ORDER = [...FAILS, "accepted", "old", "unused", "current"];
export const failing = (rows) => rows.filter(({ state }) => FAILS.includes(state));

export function readAccepted(text = installerSource("accepted.tsv")) {
  const rows = readTable(text);
  for (const row of rows) if (Object.keys(row).length !== 6 || Object.values(row).some((value) => !value) || !/^\d{4}-\d{2}-\d{2}$/.test(row.read)) throw new Error(`accepted.tsv: a line without its id, package, version, system, reason or date: ${Object.values(row).join(" ")}`);
  return rows;
}

export function lockLines(text) {
  return text.trim().split("\n").filter((line) => line !== "").map((line) => {
    const [, name, version, hashes] = /^([^=\s]+)==(\S+)((?: --hash=sha256:[0-9a-f]{64})+)$/.exec(line) ?? [];
    if (name === undefined) throw new Error(`not a pinned package: ${line}`);
    return { name, version, hashes: hashes.match(/[0-9a-f]{64}/g) };
  });
}

export function fits(filename, system) {
  const tags = /-([^-]+)-([^-]+)-([^-]+)\.whl$/.exec(filename);
  if (tags === null) return false;
  const [, python, abi, platform] = tags;
  const pythonFits = python.split(".").some((tag) => tag === "py3" || tag === "cp313" || (abi === "abi3" && /^cp3\d+$/.test(tag) && Number(tag.slice(3)) <= 13));
  return pythonFits && abi !== "cp313t" && platform.split(".").some((tag) => tag === "any" || PLATFORMS[system].wheel.test(tag));
}

const outside = {
  async text(address) {
    const answer = await fetch(address);
    if (!answer.ok) throw new Error(`${address} answered ${answer.status}`);
    return answer.text();
  },
  github: (path) => JSON.parse(command("gh", ["api", path])),
  npm(args) {
    try { return JSON.parse(command("npm", [...args, "--json"], { cwd: ROOT }) || "{}"); }
    catch (error) { if (!error.stdout) throw error; return JSON.parse(error.stdout); }
  },
  resolved(system) {
    const folder = mkdtempSync(join(tmpdir(), "installer-locks-"));
    try {
      writeFileSync(join(folder, "wanted.txt"), `markitdown[${MARKITDOWN_PARTS.join(",")}]\n`);
      return command("uv", ["pip", "compile", "wanted.txt", "--quiet", "--no-config", "--no-annotate", "--no-header", "--only-binary", ":all:", "--python-version", "3.13", "--python-platform", PLATFORMS[system].uv], { cwd: folder })
        .split("\n").filter((line) => line.includes("==")).map((line) => { const [name, version] = line.trim().split("=="); return { name, version }; });
    } finally { rmSync(folder, { recursive: true, force: true }); }
  },
};
const json = async (from, address) => JSON.parse(await from.text(address));
const pypi = (from, { name, version }) => json(from, `https://pypi.org/pypi/${name}/${version}/json`);
const idsOf = ({ id, aliases = [] }) => [id, ...aliases];
const shownId = (advisory) => idsOf(advisory).find((id) => id.startsWith("GHSA-")) ?? advisory.id;

async function advisoriesOf(from, wanted) {
  const { vulnerabilities } = await pypi(from, wanted);
  if (!Array.isArray(vulnerabilities)) throw new Error("PyPI gave no list of advisories");
  return vulnerabilities;
}

const isNewer = (one, other) => {
  const [a, b] = [one, other].map((version) => version.split(".").map(Number));
  const at = [...Array(Math.max(a.length, b.length)).keys()].find((index) => (a[index] ?? 0) !== (b[index] ?? 0));
  return at !== undefined && (a[at] ?? 0) > (b[at] ?? 0);
};

async function fixedBuild(from, { name, version, system }, ids) {
  const { releases } = await json(from, `https://pypi.org/pypi/${name}/json`);
  const newer = Object.entries(releases).filter(([other, files]) => /^\d+(?:\.\d+)*$/.test(other) && isNewer(other, version) && files.some(({ filename, yanked }) => !yanked && fits(filename, system))).map(([other]) => other);
  for (const other of newer) {
    const left = (await advisoriesOf(from, { name, version: other })).flatMap(idsOf);
    if (ids.some((id) => !left.includes(id))) return other;
  }
  return undefined;
}

async function checkAdvisories(from, pin, accepted) {
  const advisories = await advisoriesOf(from, pin);
  if (advisories.length === 0) return { state: "current" };
  const lines = accepted.filter((line) => sameName(line.package) === sameName(pin.name) && line.system === pin.system && line.version === pin.version);
  const fresh = advisories.filter((advisory) => !lines.some((line) => idsOf(advisory).includes(line.advisory)));
  if (fresh.length > 0) return { state: "unsafe", why: [...new Set(fresh.map(shownId))].join(", ") };
  const used = lines.filter((line) => advisories.some((advisory) => idsOf(advisory).includes(line.advisory)));
  const fixed = await fixedBuild(from, pin, used.map(({ advisory }) => advisory));
  if (fixed !== undefined) return { state: "unsafe", why: `accepted, but ${fixed} is out without it` };
  return { state: "accepted", why: used.map(({ advisory, reason, read }) => `${advisory}, read ${read}: ${reason}`).join("; ") };
}

const releaseOf = (url) => { const [, repo, tag, file] = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/download\/([^/]+)\/([^/]+)$/.exec(url); return { repo, tag, file: decodeURIComponent(file) }; };
const onGithub = (published, newestFrom = (tag) => tag) => ({
  published: (from, pin) => published(from, pin, releaseOf(pin.url)),
  used: (pin) => releaseOf(pin.url).tag,
  newest: async (from, pin) => newestFrom((await from.github(`repos/${releaseOf(pin.url).repo}/releases/latest`)).tag_name),
});
const beside = (file) => (from, pin) => from.text(new URL(file(pin), pin.url).href);

const VENDORS = {
  node: {
    published: beside(() => "SHASUMS256.txt"),
    used: ({ version }) => version,
    newest: async (from, { version }) => (await json(from, "https://nodejs.org/dist/index.json")).map((entry) => entry.version.slice(1)).find((entry) => majorOf(entry) === majorOf(version)),
  },
  gh: onGithub(beside(({ version }) => `gh_${version}_checksums.txt`)),
  python: onGithub(beside(() => "SHA256SUMS")),
  git: onGithub((from, pin, { repo, tag }) => (pin.system.startsWith("macos") ? from.text(`${pin.url}.sha256`) : from.github(`repos/${repo}/releases/tags/${tag}`).body)),
};

export function saysHash(published, url, hash) {
  const file = decodeURIComponent(url.split("/").at(-1));
  const lines = published.split("\n").filter((line) => line.includes(hash));
  return lines.length > 0 && (published.trim().split(/\s+/).length <= 2 || lines.some((line) => line.split(/[\s|*]+/).includes(file)));
}

async function tried(what, work) {
  try { return await work(); }
  catch (error) { return { ...what, state: "unread", why: String(error.message).split("\n")[0] }; }
}

async function checkTool(from, pin) {
  const { published, used, newest } = VENDORS[pin.tool];
  const what = { what: `${pin.tool} ${pin.system}`, pinned: used(pin) };
  return tried(what, async () => {
    if (!saysHash(await published(from, pin), pin.url, pin.sha256)) return { ...what, state: "wrong", why: "its vendor publishes another hash" };
    const latest = await newest(from, pin);
    return { ...what, newest: latest, state: latest === what.pinned ? "current" : "old" };
  });
}

async function checkPackage(from, { name, version, hashes, system }, accepted) {
  const what = { what: `${name} ${system}`, pinned: version };
  return tried(what, async () => {
    const { urls } = await pypi(from, { name, version });
    const files = urls.filter(({ digests }) => hashes.includes(digests.sha256));
    if (files.length !== hashes.length) return { ...what, state: "wrong", why: "PyPI has no file with this hash" };
    if (files.some(({ yanked }) => yanked)) return { ...what, state: "wrong", why: "its author took this version back" };
    if (!files.some(({ filename }) => fits(filename, system))) return { ...what, state: "wrong", why: "no file fits this system" };
    return { ...what, ...await checkAdvisories(from, { name, version, system }, accepted) };
  });
}

async function checkLock(from, system, lines, accepted) {
  const rows = await Promise.all(lines.map((line) => checkPackage(from, { ...line, system }, accepted)));
  const newest = await tried({ what: `MarkItDown's packages ${system}`, pinned: "" }, async () => new Map((await from.resolved(system)).map(({ name, version }) => [sameName(name), version])));
  if (!(newest instanceof Map)) return [...rows, newest];
  const names = new Set(lines.map(({ name }) => sameName(name)));
  const missing = [...newest].filter(([name]) => !names.has(name)).map(([name, version]) => ({ what: `${name} ${system}`, pinned: "none", newest: version, state: "old" }));
  return [...missing, ...rows.map((row, index) => {
    const latest = newest.get(sameName(lines[index].name));
    if (row.state !== "current") return { ...row, newest: latest };
    return { ...row, newest: latest ?? "not needed", state: latest === row.pinned ? "current" : "old" };
  })];
}

async function checkNpm(from, lock) {
  const used = Object.entries(lock.packages).filter(([path, entry]) => path !== "" && entry.dev !== true).map(([path, { version }]) => ({ name: path.split("node_modules/").at(-1), version }));
  return tried({ what: "the packages brain uses", pinned: "" }, async () => {
    const outdated = from.npm(["outdated", "--all", "--package-lock-only", "--omit=dev"]);
    const { vulnerabilities } = from.npm(["audit", "--omit=dev", "--package-lock-only"]);
    if (outdated.error !== undefined || vulnerabilities === undefined) throw new Error("npm gave no list of versions or advisories");
    return used.map(({ name, version }) => {
      const wanted = [outdated[name] ?? []].flat()[0]?.wanted ?? version;
      const what = { what: `${name} (npm)`, pinned: version, newest: wanted };
      if (vulnerabilities[name] !== undefined) return { ...what, state: "unsafe", why: `npm audit: ${vulnerabilities[name].severity}` };
      return { ...what, state: wanted === version ? "current" : "old" };
    });
  });
}

function checkAccepted(accepted, locks, rows) {
  return accepted.flatMap(({ advisory, package: name, version, system }) => {
    const pinned = lockLines(locks[system] ?? "").find((line) => sameName(line.name) === sameName(name))?.version ?? "none";
    const what = { what: `${advisory} for ${name} ${system}`, pinned: version };
    if (pinned !== version) return [{ ...what, state: "changed", why: `accepted for this version, and the pinned one is ${pinned}: read it again` }];
    const found = rows.find((row) => sameName(row.what) === sameName(`${name} ${system}`));
    return found?.state === "current" || found?.state === "old" || (found?.state === "accepted" && !found.why.includes(advisory)) ? [{ ...what, state: "unused", why: "no longer names this version: take the line out" }] : [];
  });
}

export async function checkPins({ from = outside, pins = readPins(), locks = readLocks(), lock = readLock(), accepted = readAccepted() } = {}) {
  const rows = await Promise.all([
    ...pins.map((pin) => checkTool(from, pin)),
    ...Object.entries(locks).map(([system, text]) => checkLock(from, system, lockLines(text), accepted)),
    checkNpm(from, lock),
  ]);
  return [...rows.flat(), ...checkAccepted(accepted, locks, rows.flat())];
}

export async function lockFor(system, from = outside) {
  const lines = await Promise.all((await from.resolved(system)).map(async ({ name, version }) => {
    const { urls } = await pypi(from, { name, version });
    const hashes = urls.filter(({ filename, yanked }) => !yanked && fits(filename, system)).map(({ digests }) => ` --hash=sha256:${digests.sha256}`).sort();
    if (hashes.length === 0) throw new Error(`${name} ${version} has no ready file for ${system}`);
    return `${name}==${version}${hashes.join("")}\n`;
  }));
  return lines.sort().join("");
}

export function report(rows) {
  const line = ({ what, pinned, newest = "", state, why }) => `${state.padEnd(8)} ${what}: ${pinned}${newest === "" || newest === pinned ? "" : `, newest ${newest}`}${why === undefined ? "" : ` (${why})`}`;
  const sorted = ORDER.flatMap((state) => rows.filter((row) => row.state === state));
  const count = (state) => rows.filter((row) => row.state === state).length;
  return `${sorted.map(line).join("\n")}\n${count("current")} current, ${count("old")} old, ${count("accepted")} accepted, ${failing(rows).length} to repair\n`;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [asked, ...more] = process.argv.slice(2);
  if (more.length > 0 || !["check", "locks"].includes(asked)) fail(USAGE);
  else if (asked === "check") {
    const rows = await checkPins();
    process.stdout.write(report(rows));
    if (failing(rows).length > 0) process.exitCode = 1;
  } else {
    for (const system of Object.values(SYSTEMS).flat()) {
      const text = await lockFor(system);
      writeFileSync(resolve(ROOT, `scripts/install/locks/markitdown-${system}.txt`), text);
      process.stdout.write(`${system}: ${text.trim().split("\n").length} packages\n`);
    }
  }
}
