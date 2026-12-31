import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { command, fail, isPrerelease, ROOT } from "./common.mjs";
import { OTHER_DISKS, PROTECTED_IN_HOME } from "../src/lib/drop-folder.ts";
import { SCAN_CALL } from "../src/lib/scan-call.ts";

const USAGE = `Usage: node --experimental-strip-types scripts/build-installer.mjs [--out <folder>] [--published <version> | --package <file.tgz>]
       node --experimental-strip-types scripts/build-installer.mjs prompt [--published <version>]
  Without prompt, it writes install-macos.sh and install-windows.ps1, which install that package.
  --published <version>   the version on npm, checked against npm's hash; without it, package.json's
  --package <file.tgz>    a packed file on this computer, for a trial
  prompt                  print the texts to paste, in English and in Spanish: for a new brain, and for one that is already on GitHub`;

export const FILES = { macos: "install-macos.sh", windows: "install-windows.ps1" };
export const SYSTEMS = { macos: ["macos-arm64", "macos-x64"], windows: ["windows-x64", "windows-arm64"] };
export const LEFT_BY_SYSTEMS = [".DS_Store", ".localized", "Thumbs.db", "desktop.ini"];
export const BEFORE_THE_SCRIPTS = { first: "0.25.0", name: "ultimate-brain" };
const UTF8_MARK = "\uFEFF";

const read = (path) => readFileSync(resolve(ROOT, path), "utf8");
export const installerSource = (path) => read(`scripts/install/${path}`);
export const readTable = (text) => {
  const [head, ...rows] = text.trim().split("\n").map((line) => line.split("\t"));
  return rows.map((row) => Object.fromEntries(head.map((field, index) => [field, row[index]])));
};
export const readPins = (text = installerSource("pins.tsv")) => readTable(text);
export const readTexts = () => JSON.parse(installerSource("texts.json"));
export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

export function productNames(manifest = JSON.parse(read("package.json"))) {
  return { name: manifest.name, releases: `${manifest.repository.url.replace(/^git\+/, "").replace(/\.git$/, "")}/releases` };
}

export function addressOf(file, version, { releases } = productNames()) {
  return version === undefined || !isPrerelease(version) ? `${releases}/latest/download/${file}` : `${releases}/download/v${version}/${file}`;
}

export function packagePin(file, version) {
  return { version, url: pathToFileURL(resolve(file)).href, sha256: sha256(readFileSync(file)) };
}

export function publishedPin(version, { name } = productNames()) {
  const { tarball, integrity } = JSON.parse(command("npm", ["view", `${name}@${version}`, "dist", "--json"]));
  const folder = mkdtempSync(join(tmpdir(), "installer-package-"));
  try {
    const [packed] = JSON.parse(command("npm", ["pack", `${name}@${version}`, "--json", "--pack-destination", folder], { cwd: folder }));
    const bytes = readFileSync(join(folder, packed.filename));
    const got = `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
    if (got !== integrity) throw new Error(`${name}@${version}: the file has the hash ${got}, and npm says ${integrity}`);
    return { version, url: tarball, sha256: sha256(bytes) };
  } finally { rmSync(folder, { recursive: true, force: true }); }
}

function dataFor(family, { brain, pins, locks, names }) {
  const systems = SYSTEMS[family];
  const rows = [...pins.filter(({ system }) => systems.includes(system)), ...systems.map((system) => ({ tool: "brain", system, ...brain }))];
  const texts = readTexts();
  return {
    address: names.releases,
    before: `${BEFORE_THE_SCRIPTS.first}\t${BEFORE_THE_SCRIPTS.name}`,
    pins: rows.map(({ tool, system, version, url, sha256: hash }) => [tool, system, version, url, hash].join("\t")).join("\n"),
    ...Object.fromEntries(systems.map((system) => [`lock-${system}`, locks[system]])),
    ...Object.fromEntries(Object.entries(texts).map(([language, said]) => [`texts-${language}`, Object.entries(said).map(([key, text]) => `${key}\t${text}`).join("\n")])),
    scan: SCAN_CALL,
    ignored: LEFT_BY_SYSTEMS.join("\n"),
    ...(family === "macos" ? { protected: [...PROTECTED_IN_HOME, ["other-disk", OTHER_DISKS]].map((row) => row.join("\t")).join("\n") } : {}),
    sample: installerSource("sample.pdf"),
  };
}

const END = "END_OF_DATA";
const shellData = (data) => ["data() {", '  case "$1" in', ...Object.entries(data).flatMap(([key, text]) => [`    ${key}) cat <<'${END}'`, text.trimEnd(), END, "      ;;"]), "  esac", "}"].join("\n");
const powershellData = (data) => ["$Data = @{", ...Object.entries(data).flatMap(([key, text]) => [`  '${key}' = @'`, text.trimEnd(), "'@"]), "}"].join("\n");

export function installerText(family, { brain, pins = readPins(), locks = readLocks(), names = productNames() }) {
  const data = dataFor(family, { brain, pins, locks, names });
  const bad = Object.entries(data).filter(([, text]) => text.split("\n").some((line) => line === END || line.startsWith("'@"))).map(([key]) => key);
  if (bad.length > 0) throw new Error(`${bad.join(", ")}: a line would end the data early`);
  const written = installerSource(family === "macos" ? "macos.sh" : "windows.ps1").replaceAll("@NAME@", () => names.name).replace("@DATA@", () => (family === "macos" ? shellData(data) : powershellData(data)));
  return family === "macos" ? written : UTF8_MARK + written.replace(/\r?\n/g, "\r\n");
}

export const readLocks = () => Object.fromEntries(Object.values(SYSTEMS).flat().map((system) => [system, installerSource(`locks/markitdown-${system}.txt`)]));

export function buildInstallers(outFolder, options) {
  mkdirSync(outFolder, { recursive: true });
  return Object.entries(FILES).map(([family, name]) => {
    const file = join(outFolder, name);
    writeFileSync(file, installerText(family, options), { mode: 0o755 });
    return file;
  });
}

export const PROMPT_KINDS = ["new", "github"];
const OPTION_WORDS = {
  en: { folder: "followed by this folder's full path", and: " and " },
  es: { folder: "seguido de la ruta completa de esta carpeta", and: " y " },
};
function optionsFor(language, kind, [brain, from, chosen]) {
  const { folder, and } = OPTION_WORDS[language];
  const more = [...(kind === "github" ? [`${from} github`] : []), ...(language === "en" ? [] : [`${chosen} ${language}`])];
  const given = [`${brain} ${folder}`, ...more];
  return given.length === 1 ? given[0] : `${given.slice(0, -1).join(", ")}${and}${given.at(-1)}`;
}
export function promptFor(language, version, kind = "new") {
  const said = {
    ...JSON.parse(installerSource("prompt-kinds.json"))[language][kind],
    MACOS: addressOf(FILES.macos, version),
    WINDOWS: addressOf(FILES.windows, version),
    MACOPTIONS: optionsFor(language, kind, ["--brain", "--from", "--language"]),
    WINDOWSOPTIONS: optionsFor(language, kind, ["-Brain", "-From", "-Language"]),
  };
  return Object.entries(said).reduce((text, [key, words]) => text.replace(`@${key}@`, () => words), installerSource(`prompt-${language}.txt`).trimEnd());
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { values, positionals: [asked, ...more] } = parseArgs({ allowPositionals: true, options: { out: { type: "string" }, published: { type: "string" }, package: { type: "string" } } });
    const version = values.published ?? JSON.parse(read("package.json")).version;
    if (more.length > 0 || (asked !== undefined && asked !== "prompt") || (values.published !== undefined && values.package !== undefined)) throw new Error("");
    if (asked === "prompt") process.stdout.write(`${PROMPT_KINDS.flatMap((kind) => ["en", "es"].map((language) => promptFor(language, version, kind))).join("\n\n----\n\n")}\n`);
    else process.stdout.write(`${buildInstallers(resolve(values.out ?? "."), { brain: values.package === undefined ? publishedPin(version) : packagePin(values.package, version) }).join("\n")}\n`);
  } catch (error) { fail(`${error.message}\n${USAGE}`.trim()); }
}
