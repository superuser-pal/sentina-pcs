import assert from "node:assert/strict";
import { rmSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { parse } from "yaml";

import { addressOf, FILES, installerSource, installerText, LEFT_BY_SYSTEMS, productNames, promptFor, readLocks, readPins, readTexts, SYSTEMS } from "../scripts/build-installer.mjs";
import { INSTALLER_FILES } from "../scripts/installer-needed.mjs";
import { checkPins, fits, lockLines, report, saysHash } from "../scripts/installer-pins.mjs";
import { readLock, unpinned } from "../scripts/shrinkwrap.mjs";
import { installLine } from "../src/lib/install-line.ts";
import { fakeCommands, run, source, temporaryRoot, test } from "./scripts-helpers.mjs";

const ALL = Object.values(SYSTEMS).flat();
const brain = { version: "1.0.0", url: "https://registry.example/brain.tgz", sha256: "a".repeat(64) };
const built = Object.fromEntries(Object.keys(FILES).map((family) => [family, installerText(family, { brain })]));

test("every tool has one pin for each system, with an exact address and a hash (0188 §13)", () => {
  const pins = readPins();
  assert.deepEqual(pins.map(({ tool, system }) => `${tool} ${system}`).sort(), ["node", "git", "gh", "python"].flatMap((tool) => ALL.map((system) => `${tool} ${system}`)).sort());
  for (const { tool, system, version, url, sha256 } of pins) {
    assert.match(sha256, /^[0-9a-f]{64}$/, `${tool} ${system}`);
    assert.match(url, /^https:\/\/(?:nodejs\.org\/dist|github\.com\/(?:desktop\/dugite-native|git-for-windows\/git|cli\/cli|astral-sh\/python-build-standalone)\/releases\/download)\//);
    assert.ok(url.includes(version.replace(".windows.", ".")) || url.includes(version), url);
  }
  assert.ok(pins.filter(({ tool }) => tool === "python").every(({ version }) => version.startsWith("3.13.")));
});

test("MarkItDown comes with the parts for files only, and every package has its hash (0188 §13)", () => {
  for (const [system, text] of Object.entries(readLocks())) {
    const names = lockLines(text).map(({ name }) => name);
    for (const wanted of ["markitdown", "pdfminer-six", "mammoth", "python-pptx", "openpyxl", "xlrd", "olefile"]) assert.ok(names.includes(wanted), `${system}: ${wanted}`);
    assert.deepEqual(names.filter((name) => /azure|youtube|speech|pydub/i.test(name)), [], system);
  }
  assert.throws(() => lockLines("pillow==1.0.0"), /not a pinned package/);
});

test("the packages brain uses are pinned, and one without a hash is named", () => {
  assert.deepEqual(unpinned(readLock()), []);
  assert.deepEqual(unpinned({ packages: { "": {}, "node_modules/a": { version: "1.0.0", resolved: "https://x.example/a.tgz", integrity: "sha512-x" }, "node_modules/b": { version: "1.0.0" } } }), ["node_modules/b"]);
});

test("English and Spanish say the same things, with the same values in them (0163 §1)", () => {
  const { en, es } = readTexts();
  assert.deepEqual(Object.keys(es), Object.keys(en));
  const values = (text) => [...text.matchAll(/\{[a-z]+\}/g)].map(([value]) => value).sort();
  for (const key of Object.keys(en)) {
    assert.deepEqual(values(es[key]), values(en[key]), key);
    assert.doesNotMatch(en[key] + es[key], /[\t\n]/, key);
  }
  const sources = ["macos.sh", "windows.ps1"].map((file) => installerSource(file));
  const used = new Set(sources.flatMap((text) => [...text.matchAll(/\b(?:say|Get-Text) '?([a-z_]+)'?/g)].map(([, key]) => key)));
  assert.ok(used.size > 20);
  assert.deepEqual([...used].filter((key) => !(key in en) && key !== "place_"), []);
  assert.deepEqual(Object.keys(en).filter((key) => !key.startsWith("place_") && !sources.some((text) => new RegExp(`\\b${key}\\b`).test(text))), [], "a text nothing says");
});

test("no text promises that there is no password before the candidate's run has shown it (0188 §11, §13)", () => {
  for (const text of [...Object.values(built), promptFor("en"), promptFor("es")]) assert.doesNotMatch(text, /no password|sin contraseña|ninguna contraseña/i);
});

test("the prompt saves the script and then runs it, for both systems, and never pipes it into a shell (setup.md §19.2)", () => {
  const { releases } = productNames();
  for (const language of ["en", "es"]) {
    const prompt = promptFor(language);
    const lines = prompt.split("\n");
    const mac = lines.indexOf(`curl -fsSL -o "\${TMPDIR:-/tmp}/install-macos.sh" ${releases}/latest/download/install-macos.sh`);
    const windows = lines.indexOf(`curl.exe -fsSL -o "$env:TEMP\\install-windows.ps1" ${releases}/latest/download/install-windows.ps1`);
    assert.ok(mac > 0 && windows > mac, prompt);
    assert.equal(lines[mac + 1], `/bin/bash "\${TMPDIR:-/tmp}/install-macos.sh" --brain "$PWD"${language === "es" ? " --language es" : ""}`);
    assert.equal(lines[windows + 1], `powershell -NoProfile -ExecutionPolicy Bypass -File "$env:TEMP\\install-windows.ps1" -Brain "$PWD"${language === "es" ? " -Language es" : ""}`);
    assert.doesNotMatch(prompt, /\|\s*(?:ba|z)?sh\b|iex|Invoke-Expression|@[A-Z]+@/i);
  }
  assert.match(promptFor("en", "1.2.0-rc.1"), /releases\/download\/v1\.2\.0-rc\.1\/install-macos\.sh/);
  assert.equal(addressOf("x", "1.2.0"), `${releases}/latest/download/x`);
});

test("the name and the address have one home, package.json, and a rename there reaches both scripts (0188 §6)", () => {
  const names = productNames({ name: "new-name", repository: { url: "git+https://github.com/someone/new-name.git" } });
  assert.deepEqual(names, { name: "new-name", releases: "https://github.com/someone/new-name/releases" });
  const { name, releases } = productNames();
  for (const family of Object.keys(FILES)) {
    const text = installerText(family, { brain, names });
    assert.ok(text.includes("https://github.com/someone/new-name/releases"));
    assert.ok(!text.includes(name) && !text.includes(releases), family);
    assert.doesNotMatch(readFileSync(join(source, "scripts/install", family === "macos" ? "macos.sh" : "windows.ps1"), "utf8"), new RegExp(name));
  }
});

test("each script holds its own systems' pins and nothing left to fill in, and Windows can read its file", () => {
  assert.doesNotMatch(built.macos, /@DATA@|@NAME@|windows-x64/);
  assert.doesNotMatch(built.windows, /@DATA@|@NAME@|macos-arm64/);
  assert.ok(built.windows.startsWith("\uFEFF") && !/[^\r]\n/.test(built.windows), "PowerShell 5.1 reads accents only with this mark");
  for (const text of Object.values(built)) for (const name of LEFT_BY_SYSTEMS) assert.ok(text.includes(name), name);
  assert.throws(() => installerText("macos", { brain, locks: { ...readLocks(), "macos-x64": "END_OF_DATA" } }), /lock-macos-x64: a line would end the data early/);
});

const HASH = "b".repeat(64);
const node = { tool: "node", system: "macos-arm64", version: "24.1.0", url: "https://nodejs.org/dist/v24.1.0/node.tar.gz", sha256: HASH };
const git = { tool: "git", system: "windows-x64", version: "2.1.0.windows.1", url: "https://github.com/git-for-windows/git/releases/download/v2.1.0.windows.1/MinGit.zip", sha256: HASH };
const wheel = (name) => `${name}-1.0.0-py3-none-any.whl`;
const vendors = ({ published = HASH, index = "24.1.0", tag = "v2.1.0.windows.1", pypi = {}, newest = {}, outdated = {}, vulnerabilities = {} } = {}) => ({
  async text(address) {
    if (address.endsWith("index.json")) return JSON.stringify([{ version: "v26.0.0" }, { version: `v${index}` }, { version: "v24.0.0" }]);
    if (address.endsWith("SHASUMS256.txt")) return `${published}  node.tar.gz\n${"c".repeat(64)}  other.tar.gz\n`;
    const name = address.split("/")[4];
    const { yanked = false, vulnerabilities: known = [], sha256 = HASH } = pypi[name] ?? {};
    return JSON.stringify({ urls: [{ filename: wheel(name), yanked, digests: { sha256 } }], vulnerabilities: known });
  },
  github: (path) => (path.endsWith("latest") ? { tag_name: tag } : { body: `| MinGit.zip | ${published} |` }),
  npm: ([asked]) => (asked === "outdated" ? outdated : { vulnerabilities }),
  resolved: () => ["pillow", "mammoth"].map((name) => ({ name, version: newest[name] ?? "1.0.0" })),
});
const locks = { "macos-arm64": ["pillow", "mammoth"].map((name) => `${name}==1.0.0 --hash=sha256:${HASH}`).join("\n") };
const lock = { packages: { "": {}, "node_modules/yaml": { version: "2.0.0" }, "node_modules/only-for-us": { version: "1.0.0", dev: true } } };
const checked = async (from) => report(await checkPins({ from: vendors(from), pins: [node, git], locks, lock })).trim().split("\n");

test("the command that lists the pins names an old, a wrong, a withdrawn and an unsafe one, and one it can't read (CC-607)", async () => {
  assert.equal((await checked()).at(-1), "5 current, 0 to look at");
  assert.equal((await checked({ index: "24.2.0" }))[0], "old      node macos-arm64: 24.1.0, newest 24.2.0");
  assert.equal((await checked({ tag: "v2.2.0.windows.1" }))[0], "old      git windows-x64: v2.1.0.windows.1, newest v2.2.0.windows.1");
  assert.deepEqual((await checked({ published: "d".repeat(64) })).slice(0, 2).map((line) => line.replace(/:.*\(/, " (")), ["wrong    node macos-arm64 (its vendor publishes another hash)", "wrong    git windows-x64 (its vendor publishes another hash)"]);
  assert.equal((await checked({ newest: { pillow: "1.1.0" } }))[0], "old      pillow macos-arm64: 1.0.0, newest 1.1.0");
  assert.match((await checked({ pypi: { pillow: { sha256: "e".repeat(64) } } }))[0], /^wrong {4}pillow .*PyPI has no file with this hash/);
  assert.match((await checked({ pypi: { mammoth: { yanked: true } } }))[0], /^wrong {4}mammoth .*its author took this version back/);
  assert.match((await checked({ pypi: { pillow: { vulnerabilities: [{ id: "GHSA-made-up" }] } } }))[0], /^unsafe {3}pillow .*GHSA-made-up/);
  assert.equal((await checked({ outdated: { yaml: { wanted: "2.0.1" } } }))[0], "old      yaml (npm): 2.0.0, newest 2.0.1");
  assert.match((await checked({ vulnerabilities: { yaml: { severity: "high" } } }))[0], /^unsafe {3}yaml \(npm\).*npm audit: high/);
  const unread = report(await checkPins({ from: { ...vendors(), text: () => { throw new Error("no network"); } }, pins: [node], locks: {}, lock }));
  assert.match(unread, /^unread {3}node macos-arm64: 24\.1\.0 \(no network\)/);
});

test("a package fits a system only with a file made for it, and a vendor's hash counts only beside that file's name", () => {
  assert.ok(fits("a-1-py3-none-any.whl", "windows-arm64") && fits("a-1-cp311-abi3-macosx_11_0_arm64.whl", "macos-arm64") && fits("a-1-cp313-cp313-macosx_10_13_universal2.whl", "macos-x64"));
  assert.ok(!fits("a-1-cp312-cp312-win_amd64.whl", "windows-x64") && !fits("a-1-cp313-cp313t-win_amd64.whl", "windows-x64") && !fits("a-1-cp313-cp313-win_amd64.whl", "windows-arm64") && !fits("a-1.tar.gz", "macos-x64"));
  assert.ok(saysHash(`${HASH}  a.zip\n`, "https://x.example/a.zip", HASH) && saysHash(`${HASH}\n`, "https://x.example/a.zip", HASH));
  assert.ok(!saysHash(`${HASH}  b.zip\n${"c".repeat(64)}  a.zip\n`, "https://x.example/a.zip", HASH));
});

test("a copy the script installed is updated by the script, and the line holds no path of the computer (install.md §8)", () => {
  assert.equal(installLine("1.2.0", {}), "npm install -g ultimate-brain@1.2.0");
  const mac = { HOME: "/Users/ada", BRAIN_INSTALL_SCRIPT: "/Users/ada/Library/Application Support/x/install.sh" };
  assert.equal(installLine("1.2.0", mac), '/bin/bash "$HOME/Library/Application Support/x/install.sh" --update 1.2.0');
  assert.equal(installLine("latest", mac), '/bin/bash "$HOME/Library/Application Support/x/install.sh" --update');
  const windows = { LOCALAPPDATA: "C:\\Users\\Ada\\AppData\\Local", BRAIN_INSTALL_SCRIPT: "c:\\Users\\Ada\\AppData\\Local\\x\\bin\\..\\install.ps1" };
  assert.equal(installLine("1.2.0", windows), 'powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\\x\\install.ps1" -Update -Version 1.2.0');
  assert.equal(installLine("latest", windows), 'powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\\x\\install.ps1" -Update');
});

test("CI tries the install on both systems and both chips, on main always and on a PR when its files change (install.md §10)", (t) => {
  const { jobs } = parse(readFileSync(join(source, ".github/workflows/ci.yml"), "utf8"));
  assert.deepEqual(jobs.installer.strategy, { "fail-fast": false, matrix: { system: ["macos-15", "macos-15-intel", "windows-latest", "windows-11-arm"] } });
  assert.equal(jobs.installer.if, "${{ !cancelled() && (github.event_name != 'pull_request' || needs.installer-needed.outputs.needed != 'false') }}");
  assert.ok(jobs.installer.steps.some(({ run: line }) => line === "node --experimental-strip-types scripts/try-installer.mjs"));
  assert.deepEqual(INSTALLER_FILES, [...new Set(INSTALLER_FILES)].sort());
  for (const file of INSTALLER_FILES) assert.ok(readFileSync(join(source, file)).length > 0, file);

  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const output = join(root, "output");
  const step = (files, count = files.length) => {
    rmSync(output, { force: true });
    const gh = `case "$2" in *files*) printf '%s' '${JSON.stringify([files.map((filename) => ({ filename }))])}' ;; *) printf '%s' '{"changed_files":${count},"head":{"sha":"abcdef0"}}' ;; esac`;
    const result = run("installer-needed.mjs", ["12", "abcdef0"], { root, env: { PATH: fakeCommands(root, { gh }), UB_READ_RETRY_MS: "1", GITHUB_REPOSITORY: "owner/repo", GITHUB_OUTPUT: output } });
    assert.equal(result.status, 0, result.stderr);
    return readFileSync(output, "utf8");
  };
  assert.equal(step(["docs/setup.md", "src/lib/query.ts"]), "needed=false\n");
  assert.equal(step(["scripts/install/pins.tsv"]), "needed=true\n");
  assert.equal(step(["package-lock.json"]), "needed=true\n");
  assert.equal(step(["docs/setup.md"], 9), "needed=true\n", "a list that is cut off");
});
