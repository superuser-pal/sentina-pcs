import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, rmSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

import { parse } from "yaml";

import { addressOf, BEFORE_THE_SCRIPTS, FILES, installerSource, installerText, LEFT_BY_SYSTEMS, productNames, PROMPT_KINDS, promptFor, readLocks, readPins, readTexts, SYSTEMS } from "../scripts/build-installer.mjs";
import { INSTALLER_FILES } from "../scripts/installer-needed.mjs";
import { checkPins, failing, fits, lockLines, readAccepted, report, saysHash } from "../scripts/installer-pins.mjs";
import { readLock, unpinned } from "../scripts/shrinkwrap.mjs";
import { installLine } from "../src/lib/install-line.ts";
import { SCAN_CALL } from "../src/lib/scan-call.ts";
import { windowsTasksDir } from "../src/lib/schedule.ts";
import { SECRET_SCAN_HOOK } from "../src/lib/secret-scan.ts";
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
  for (const text of [...Object.values(built), ...PROMPT_KINDS.flatMap((kind) => ["en", "es"].map((language) => promptFor(language, undefined, kind)))]) assert.doesNotMatch(text, /no password|sin contraseña|ninguna contraseña/i);
});

test("the prompt says what to download and how to run it, for both systems, and holds no command (0197 §3, install.md §11.1)", () => {
  const { releases } = productNames();
  const options = {
    en: { new: ["--brain followed by this folder's full path.", "-Brain followed by this folder's full path."], github: ["--brain followed by this folder's full path and --from github.", "-Brain followed by this folder's full path and -From github."] },
    es: { new: ["--brain seguido de la ruta completa de esta carpeta y --language es.", "-Brain seguido de la ruta completa de esta carpeta y -Language es."], github: ["--brain seguido de la ruta completa de esta carpeta, --from github y --language es.", "-Brain seguido de la ruta completa de esta carpeta, -From github y -Language es."] },
  };
  for (const [language, kind] of ["en", "es"].flatMap((one) => PROMPT_KINDS.map((other) => [one, other]))) {
    const prompt = promptFor(language, undefined, kind);
    const lines = prompt.split("\n");
    for (const file of Object.values(FILES)) assert.ok(lines.some((line) => line.endsWith(`: ${releases}/latest/download/${file}`)), `${language} ${kind}: ${file}`);
    const [mac, windows] = options[language][kind];
    assert.ok(lines.some((line) => line.includes("/bin/bash") && line.endsWith(mac)), `${language} ${kind}: ${mac}`);
    assert.ok(lines.some((line) => line.includes("-NoProfile") && line.includes("-ExecutionPolicy Bypass") && line.endsWith(windows)), `${language} ${kind}: ${windows}`);
    for (const line of lines) assert.doesNotMatch(line, /^\s*(?:curl|\/bin\/bash|bash|sh|powershell|pwsh|brain|npm|gh|git)\b/i);
    assert.doesNotMatch(prompt, /\$(?:PWD|env:|\{|HOME)|`|curl(?:\.exe)? -|\|\s*(?:ba|z)?sh\b|iex|Invoke-Expression|@[A-Z]+@/i);
  }
  assert.match(promptFor("en", "1.2.0-rc.1"), /releases\/download\/v1\.2\.0-rc\.1\/install-macos\.sh/);
  assert.equal(addressOf("x", "1.2.0"), `${releases}/latest/download/x`);
});

const everyPrompt = ["en", "es"].flatMap((language) => PROMPT_KINDS.map((kind) => ({ language, name: `${language} ${kind}`, prompt: promptFor(language, undefined, kind) })));

test("the prompt keeps what the apps and the user need: both steps allowed, one time only, and no command anywhere in a line (install.md §11.1, §11.3)", () => {
  const needed = {
    en: ["Then do these two steps yourself. I allow both:", "ask at once to run both steps outside it, for this time only.", "don't ask for a permanent permission."],
    es: ["Después haz tú estos dos pasos. Te permito los dos:", "pide desde el principio permiso para hacer los dos pasos fuera de él, solo por esta vez.", "ni pidas un permiso permanente."],
  };
  for (const { language, name, prompt } of everyPrompt) {
    for (const said of needed[language]) assert.ok(prompt.includes(said), `${name}: ${said}`);
    for (const file of Object.values(FILES)) assert.equal(prompt.split(file).length, 2, `${name}: ${file} is only in its address`);
    assert.equal(prompt.match(/\bbash\b/g).length, 2, `${name}: /bin/bash to run it, and #!/bin/bash to know it`);
    assert.doesNotMatch(prompt, /\b(?:bash|sh|powershell|curl(?:\.exe)?) +(?:-|["'/~.]|\S+\.(?:sh|ps1)\b)/i, name);
  }
});

test("a missing release file is an error and leaves nothing to run, with the options the prompt gives curl (install.md §11.1)", async (context) => {
  const folder = temporaryRoot();
  context.after(() => rmSync(folder, { recursive: true, force: true }));
  const server = createServer((_, response) => { response.writeHead(404); response.end("Not Found"); });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  context.after(() => server.close());
  for (const { language, name, prompt } of everyPrompt) {
    const download = prompt.split("\n").find((line) => line.startsWith("1. "));
    const file = join(folder, `${name}.sh`);
    const code = await new Promise((done) => { execFile("curl", ["-sS", ...download.match(/--[a-z]+/g), "-o", file, `http://127.0.0.1:${server.address().port}/no-such-file.sh`], (error) => done(error?.code ?? 0)); });
    assert.notEqual(code, 0, name);
    assert.ok(!existsSync(file), name);
    assert.ok(prompt.includes({ en: "If the download ended with an error, or the first line doesn't hold that, as in a web page, tell me that the download failed, and run nothing.", es: "Si la descarga terminó con un error, o la primera línea no contiene eso, como en una página web, dime que la descarga falló y no ejecutes nada." }[language]), name);
  }
});

test("the prompt's check takes both scripts by their raw bytes, the Windows mark included, and refuses an error page or a web page (install.md §11.1)", () => {
  const only = {
    en: /only if the download ended with no error and the file's first line holds (\S+) \(Mac\) or (\S+) \(Windows\)\. Marks you can't read before or after it are normal\.$/,
    es: /solo si la descarga terminó sin errores y la primera línea del archivo contiene (\S+) \(Mac\) o (\S+) \(Windows\)\. Es normal que antes o después haya marcas que no se leen\.$/,
  };
  const windows = Buffer.from(built.windows, "utf8");
  assert.deepEqual([...windows.subarray(0, 3)], [0xef, 0xbb, 0xbf], "the script is published with its mark");
  const firstLine = (bytes) => bytes.toString("latin1").split("\n")[0];
  const refused = ["Not Found", "", "<!DOCTYPE html>\n<html><body>param( #!/bin/bash</body></html>", '\n\n<html lang="en">'].map((text) => Buffer.from(text));
  for (const { language, name, prompt } of everyPrompt) {
    const [, mac, win] = only[language].exec(prompt.split("\n").find((line) => line.startsWith("2. ")));
    assert.ok(firstLine(Buffer.from(built.macos, "utf8")).includes(mac) && firstLine(windows).includes(win), name);
    for (const page of refused) for (const held of [mac, win]) assert.ok(!firstLine(page).includes(held), name);
  }
});

test("the prompt never says that the app will ask, and each no is one line with what goes on without it (install.md §11.2, §11.4)", () => {
  const said = {
    en: { asks: "may ask you to allow this", goes: "Nothing was installed, and you can go on using everything you already have.", again: "paste the text again in a new one", promise: /will ask you/ },
    es: { asks: "Puede que tu app te pida permiso", goes: "No se instaló nada, y puedes seguir usando todo lo que ya tienes.", again: "pega el texto otra vez en uno nuevo", promise: /te pedirá permiso/ },
  };
  for (const { language, name, prompt } of everyPrompt) {
    const { asks, goes, again, promise } = said[language];
    assert.ok(prompt.includes(asks) && prompt.includes(again), name);
    assert.equal(prompt.split("\n").filter((line) => line.startsWith("- ") && line.includes(goes)).length, 2, `${name}: the user's no and the app's`);
    assert.doesNotMatch(prompt, promise);
    assert.doesNotMatch(prompt, /Notion/, "a person who installs first may have no space yet");
  }
});

test("the agent is told how to ask for each later save, and its words for a no are in both languages (install.md §11.3, §11.4)", () => {
  const read = (path) => readFileSync(join(source, path), "utf8").replaceAll("\r\n", "\n");
  assert.ok(read("templates/brain/.agents/write-path.md").split("\n## ")[0].includes("`.agents/skills/brain-setup/references/permission.md`"), "before any write, with or without a skill");
  const permission = read("brain/brain-setup/references/permission.md");
  const refused = permission.slice(permission.indexOf("| What was refused | Say |")).split("\n").filter((line) => /^\| .*"/.test(line)).map((line) => /"([^:"]+):/.exec(line)[1]);
  assert.equal(refused.length, 6);
  const spanish = read("brain/brain-setup/references/es.md");
  for (const start of refused) assert.ok(spanish.includes(`"${start}`), start);
  assert.match(permission, /`git commit`, `git push`, `gh`, `brain upgrade`, the install script/);
  assert.match(permission, /Never ask for a permanent permission or for full access/);
  const reason = "the permission was refused; what I saved stays on this computer";
  for (const path of ["brain/brain-setup/references/backup.md", "spec/setup.md"]) assert.ok(read(path).includes(`\`${reason}\``), path);
});

test("the name and the address have one home, package.json, and a rename there reaches both scripts (0188 §6)", () => {
  const names = productNames({ name: "new-name", repository: { url: "git+https://github.com/someone/new-name.git" } });
  assert.deepEqual(names, { name: "new-name", releases: "https://github.com/someone/new-name/releases" });
  const { name, releases } = productNames();
  for (const family of Object.keys(FILES)) {
    const text = installerText(family, { brain, names });
    assert.ok(text.includes("https://github.com/someone/new-name/releases"));
    const before = `${BEFORE_THE_SCRIPTS.first}\t${BEFORE_THE_SCRIPTS.name}`;
    assert.ok(text.includes(before), "the versions from before the scripts keep the name they were published with");
    assert.ok(!text.replace(before, "").includes(name) && !text.includes(releases), family);
    assert.doesNotMatch(readFileSync(join(source, "scripts/install", family === "macos" ? "macos.sh" : "windows.ps1"), "utf8"), new RegExp(name));
  }
});

test("the scripts' program has the package's folder, and Windows' scheduled runs keep theirs apart (product-name.md §3, §4)", () => {
  const { name } = productNames();
  assert.ok(built.macos.includes(`\nNAME="${name}"\n`) && built.macos.includes('root="$HOME/Library/Application Support/$NAME"'));
  assert.ok(built.windows.includes(`$Name = '${name}'`) && built.windows.includes("$Root = Join-Path $env:LOCALAPPDATA $Name"));
  const local = join("somewhere", "Local");
  const tasks = windowsTasksDir({ LOCALAPPDATA: local }, "home");
  assert.equal(tasks, join(local, "ultimate-brain", "tasks"));
  assert.ok(!tasks.startsWith(join(local, name)));
});

test("each script holds its own systems' pins and nothing left to fill in, and Windows can read its file", () => {
  assert.doesNotMatch(built.macos, /@DATA@|@NAME@|windows-x64/);
  assert.doesNotMatch(built.windows, /@DATA@|@NAME@|macos-arm64/);
  assert.ok(built.windows.startsWith("\uFEFF") && !/[^\r]\n/.test(built.windows), "PowerShell 5.1 reads accents only with this mark");
  for (const text of Object.values(built)) for (const name of LEFT_BY_SYSTEMS) assert.ok(text.includes(name), name);
  assert.throws(() => installerText("macos", { brain, locks: { ...readLocks(), "macos-x64": "END_OF_DATA" } }), /lock-macos-x64: a line would end the data early/);
});

test("both scripts read a hook with the program's own rule, and take their turn before they touch what another run keeps (install.md §6.2, §8)", () => {
  assert.ok(built.macos.includes(`scan) cat <<'END_OF_DATA'\n${SCAN_CALL}\n`));
  assert.ok(built.windows.includes(`'scan' = @'\r\n${SCAN_CALL}\r\n'@`));
  assert.ok(built.windows.includes(`[regex]::IsMatch([IO.File]::ReadAllText($hook), "(?m)$($Data['scan'])")`));
  const calls = (hook) => new RegExp(SCAN_CALL, "m").test(hook);
  for (const hook of [SECRET_SCAN_HOOK, "npm test\r\nbrain secrets scan --brain .\r\n", 'cd "$PWD" && brain secrets scan --brain . || exit 1']) assert.ok(calls(hook), hook);
  for (const hook of ["#brain secrets scan", "npm test # brain secrets scan", 'cause="brain secrets scan failed"', "echo mine"]) assert.ok(!calls(`#!/bin/sh\n${hook}\n`), hook);
  const windows = (name) => new RegExp(`function ${name} \\{[\\s\\S]*?\\r\\n\\}\\r\\n`).exec(built.windows)[0];
  const [older, update] = [windows("Install-OlderBrain"), windows("Update-All")];
  assert.ok(older.indexOf("Enter-Turn") > 0 && older.indexOf("Enter-Turn") < older.indexOf("Remove-Folder $Downloads"));
  assert.ok(update.indexOf("Enter-Turn") > 0 && update.indexOf("Enter-Turn") < update.indexOf("curl.exe") && update.indexOf("$script:Turn.Close()") < update.indexOf("$PowerShellExe"));
});

const HASH = "b".repeat(64);
const node = { tool: "node", system: "macos-arm64", version: "24.1.0", url: "https://nodejs.org/dist/v24.1.0/node.tar.gz", sha256: HASH };
const git = { tool: "git", system: "windows-x64", version: "2.1.0.windows.1", url: "https://github.com/git-for-windows/git/releases/download/v2.1.0.windows.1/MinGit.zip", sha256: HASH };
const wheel = (name) => `${name}-1.0.0-py3-none-any.whl`;
const vendors = ({ published = HASH, index = "24.1.0", tag = "v2.1.0.windows.1", pypi = {}, newest = {}, outdated = {}, audit = { vulnerabilities: {} } } = {}) => ({
  async text(address) {
    if (address.endsWith("index.json")) return JSON.stringify([{ version: "v26.0.0" }, { version: `v${index}` }, { version: "v24.0.0" }]);
    if (address.endsWith("SHASUMS256.txt")) return `${published}  node.tar.gz\n${"c".repeat(64)}  other.tar.gz\n`;
    const [, , , , name, version] = address.split("/");
    const { yanked = false, advisories = {}, sha256 = HASH, releases = {} } = pypi[name] ?? {};
    if (version === "json") return JSON.stringify({ releases: Object.fromEntries(Object.entries({ "1.0.0": wheel(name), ...releases }).map(([one, filename]) => [one, [{ filename, yanked: false }]])) });
    return JSON.stringify({ urls: [{ filename: wheel(name), yanked, digests: { sha256 } }], vulnerabilities: advisories === null ? undefined : advisories[version] ?? [] });
  },
  github: (path) => (path.endsWith("latest") ? { tag_name: tag } : { body: `| MinGit.zip | ${published} |` }),
  npm: ([asked]) => (asked === "outdated" ? outdated : audit),
  resolved: () => ["pillow", "mammoth"].map((name) => ({ name, version: newest[name] ?? "1.0.0" })),
});
const locks = { "macos-arm64": ["pillow", "mammoth"].map((name) => `${name}==1.0.0 --hash=sha256:${HASH}`).join("\n") };
const lock = { packages: { "": {}, "node_modules/yaml": { version: "2.0.0" }, "node_modules/only-for-us": { version: "1.0.0", dev: true } } };
const checked = async (from, { accepted = [], ...more } = {}) => {
  const rows = await checkPins({ from: vendors(from), pins: [node, git], locks, lock, accepted, ...more });
  return { lines: report(rows).trim().split("\n"), fails: failing(rows).length > 0 };
};

test("the command that lists the pins names an old, a wrong, a withdrawn and an unsafe one, and one it can't read (CC-607)", async () => {
  const says = async (from, fails, ...expected) => {
    const answer = await checked(from);
    expected.forEach((line, index) => assert.match(answer.lines[index], line));
    assert.equal(answer.fails, fails, answer.lines[0]);
  };
  const { lines, fails } = await checked();
  assert.deepEqual([lines.at(-1), fails], ["5 current, 0 old, 0 accepted, 0 to repair", false]);
  await says({ index: "24.2.0" }, false, /^old {6}node macos-arm64: 24\.1\.0, newest 24\.2\.0$/);
  await says({ tag: "v2.2.0.windows.1" }, false, /^old {6}git windows-x64: v2\.1\.0\.windows\.1, newest v2\.2\.0\.windows\.1$/);
  await says({ newest: { pillow: "1.1.0" } }, false, /^old {6}pillow macos-arm64: 1\.0\.0, newest 1\.1\.0$/);
  await says({ outdated: { yaml: { wanted: "2.0.1" } } }, false, /^old {6}yaml \(npm\): 2\.0\.0, newest 2\.0\.1$/);
  await says({ published: "d".repeat(64) }, true, /^wrong {4}node .*its vendor publishes another hash/, /^wrong {4}git .*its vendor publishes another hash/);
  await says({ pypi: { pillow: { sha256: "e".repeat(64) } } }, true, /^wrong {4}pillow .*PyPI has no file with this hash/);
  await says({ pypi: { mammoth: { yanked: true } } }, true, /^wrong {4}mammoth .*its author took this version back/);
  await says({ audit: { vulnerabilities: { yaml: { severity: "high" } } } }, true, /^unsafe {3}yaml \(npm\).*npm audit: high/);
  await says({ audit: { error: { code: "ENOTFOUND" } } }, true, /^unread {3}the packages brain uses.*npm gave no list/);
  await says({ pypi: { pillow: { advisories: null } } }, true, /^unread {3}pillow .*PyPI gave no list of advisories/);
  const unread = await checkPins({ from: { ...vendors(), text: () => { throw new Error("no network"); } }, pins: [node], locks: {}, lock, accepted: [] });
  assert.match(report(unread), /^unread {3}node macos-arm64: 24\.1\.0 \(no network\)/);
  assert.equal(failing(unread).length, 1);
});

test("an accepted advisory is still printed and doesn't fail, until something about it changes (install.md §7)", async () => {
  const fault = { id: "PYSEC-1", aliases: ["CVE-1", "GHSA-one"] };
  const other = { id: "GHSA-two", aliases: [] };
  const line = { advisory: "GHSA-one", package: "Pillow", version: "1.0.0", system: "macos-arm64", reason: "nothing calls it", read: "2026-01-02" };
  const pillow = (advisories, releases) => ({ pypi: { pillow: { advisories: { "1.0.0": advisories, "1.1.0": [fault], "2.0.0": [] }, releases } } });
  const first = async (from, accepted = [line], more = {}) => { const { lines, fails } = await checked(from, { accepted, ...more }); return [lines[0], fails]; };
  const good = ["accepted pillow macos-arm64: 1.0.0 (GHSA-one, read 2026-01-02: nothing calls it)", false];
  assert.deepEqual(await first(pillow([fault])), good);
  assert.deepEqual(await first(pillow([{ id: "GHSA-one" }, fault])), good, "the same fault under two ids");
  assert.deepEqual(await first(pillow([fault], { "1.1.0": wheel("pillow") })), good, "a newer build that still has it");
  assert.deepEqual(await first(pillow([fault], { "2.0.0": "pillow-2.0.0-cp313-cp313-win_amd64.whl", "2.0.0rc1": wheel("pillow") })), good, "a fixed build, but not for this system");
  assert.deepEqual(await first(pillow([fault], { "2.0.0": wheel("pillow") })), ["unsafe   pillow macos-arm64: 1.0.0 (accepted, but 2.0.0 is out without it)", true]);
  assert.deepEqual(await first(pillow([fault, other])), ["unsafe   pillow macos-arm64: 1.0.0 (GHSA-two)", true]);
  assert.deepEqual(await first(pillow([fault]), []), ["unsafe   pillow macos-arm64: 1.0.0 (GHSA-one)", true]);
  assert.deepEqual(await first(pillow([fault]), [{ ...line, system: "macos-x64" }], { locks: { ...locks, "macos-x64": locks["macos-arm64"] } }), ["unsafe   pillow macos-arm64: 1.0.0 (GHSA-one)", true], "accepted on another system only");
  const moved = await checked(pillow([]), { accepted: [{ ...line, version: "0.9.0" }] });
  assert.deepEqual([moved.lines[0], moved.fails], ["changed  GHSA-one for Pillow macos-arm64: 0.9.0 (accepted for this version, and the pinned one is 1.0.0: read it again)", true]);
  const gone = await checked(pillow([]));
  assert.ok(gone.fails === false);
  const unused = await checked(pillow([]), { accepted: [line] });
  assert.match(unused.lines[0], /^unused {3}GHSA-one for Pillow macos-arm64: 1\.0\.0/);
  assert.equal(unused.fails, false);
});

test("each accepted advisory has its reason and its date, and is for a version that is pinned", () => {
  const rows = readAccepted();
  const pinned = readLocks();
  for (const { advisory, package: name, version, system, reason } of rows) {
    assert.match(advisory, /^(?:GHSA|CVE|PYSEC)-/);
    assert.ok(reason.length > 20, advisory);
    assert.ok(lockLines(pinned[system]).some((line) => line.name === name && line.version === version), `${name} ${version} ${system}`);
  }
  assert.throws(() => readAccepted("advisory\tpackage\tversion\tsystem\treason\tread\nGHSA-one\tpillow\t1.0.0\tmacos-x64\t\t2026-01-02"), /a line without its id/);
});

test("a package fits a system only with a file made for it, and a vendor's hash counts only beside that file's name", () => {
  assert.ok(fits("a-1-py3-none-any.whl", "windows-arm64") && fits("a-1-cp311-abi3-macosx_11_0_arm64.whl", "macos-arm64") && fits("a-1-cp313-cp313-macosx_10_13_universal2.whl", "macos-x64"));
  assert.ok(!fits("a-1-cp312-cp312-win_amd64.whl", "windows-x64") && !fits("a-1-cp313-cp313t-win_amd64.whl", "windows-x64") && !fits("a-1-cp313-cp313-win_amd64.whl", "windows-arm64") && !fits("a-1.tar.gz", "macos-x64"));
  assert.ok(saysHash(`${HASH}  a.zip\n`, "https://x.example/a.zip", HASH) && saysHash(`${HASH}\n`, "https://x.example/a.zip", HASH));
  assert.ok(!saysHash(`${HASH}  b.zip\n${"c".repeat(64)}  a.zip\n`, "https://x.example/a.zip", HASH));
});

test("a copy the script installed is updated by the script, and the line holds no path of the computer (install.md §8)", () => {
  assert.equal(installLine("1.2.0", {}), "npm install -g sentina-pcs@1.2.0");
  const mac = { HOME: "/Users/ada", BRAIN_INSTALL_SCRIPT: "/Users/ada/Library/Application Support/x/install.sh" };
  assert.equal(installLine("1.2.0", mac), '/bin/bash "$HOME/Library/Application Support/x/install.sh" --update 1.2.0');
  assert.equal(installLine("latest", mac), '/bin/bash "$HOME/Library/Application Support/x/install.sh" --update');
  const windows = { LOCALAPPDATA: "C:\\Users\\Ada\\AppData\\Local", BRAIN_INSTALL_SCRIPT: "c:\\Users\\Ada\\AppData\\Local\\x\\bin\\..\\install.ps1" };
  assert.equal(installLine("1.2.0", windows), 'powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\\x\\install.ps1" -Update -Version 1.2.0');
  assert.equal(installLine("latest", windows), 'powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\\x\\install.ps1" -Update');
  assert.match(installLine("0.24.0", mac), /--update 0\.24\.0$/, "the script also goes back to a version of before it");
  assert.match(installLine("0.24.0", windows), /-Update -Version 0\.24\.0$/);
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
