import assert from "node:assert/strict";
import { execFile, execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { NOTION_SECRET } from "../src/lib/notion-access.ts";
import { credentialManager, windowsPresences, withoutModulePath, type StoreItem } from "../src/lib/secure-store.ts";
import { macWindow, passwordWindow, WINDOW_SECONDS, windowsWindow, type WindowAnswer, type WindowProcess } from "../src/lib/token-window.ts";
import { tokenWindowTexts } from "../src/text/access.ts";
import { inLanguage, LANGUAGES } from "../src/text/language.ts";

const exec = promisify(execFile);
const ON_A_MAC = { skip: process.platform === "darwin" ? false : "osascript is on macOS only" };
const ON_WINDOWS = { skip: process.platform === "win32" ? false : "Windows PowerShell 5.1 is on Windows only" };
const TOKEN = `ntn_${"Synthetic3Window".repeat(3)}`;
const APPS_STOP_AT = 120;
const never = () => new AbortController().signal;
const encoded = (script: string) => Buffer.from(script, "utf16le").toString("base64");

async function folder(context: TestContext): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "token-window-"));
  context.after(() => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  return dir;
}

function answering(ran: { code: number | null; stdout?: string; stderr?: string; late?: boolean }) {
  const calls: Array<{ file: string; args: readonly string[]; seconds: number }> = [];
  const system: WindowProcess = { async run(file, args, { seconds }) { calls.push({ file, args, seconds }); return { stdout: "", stderr: "", late: false, ...ran }; } };
  return { system, calls };
}

test("the window says whose it is and what it isn't, ends before an app's two minutes, and fits Windows' limits", () => {
  for (const language of LANGUAGES) {
    const said = tokenWindowTexts.all[language];
    for (const lines of [said.mac, said.windows]) {
      assert.match(lines[0]!, language === "en" ? /your Notion token, not for your computer's password/ : /tu token de Notion, no la contraseña de tu equipo/);
      assert.ok(lines.join("\r\n\r\n").length < 1000);
    }
    assert.ok(said.title.length < 128 && said.title.startsWith("Sentina PCS: "));
    const [mac, windows] = inLanguage(language, () => [macWindow(), windowsWindow(1)]);
    assert.ok(mac!.includes(`giving up after ${WINDOW_SECONDS} with hidden answer`));
    assert.ok(windows!.includes("$Host.UI.PromptForCredential('Sentina PCS: "));
  }
  assert.ok(WINDOW_SECONDS + 5 < APPS_STOP_AT - 20);
});

test("each way the window ends has its own answer, and only a pasted text gives a value", async () => {
  const cases: Array<["darwin" | "win32", Parameters<typeof answering>[0], WindowAnswer]> = [
    ["darwin", { code: 0, stdout: `TYPED:${TOKEN}\n` }, { ended: "typed", value: TOKEN }],
    ["win32", { code: 0, stdout: `TYPED:${TOKEN}` }, { ended: "typed", value: TOKEN }],
    ["win32", { code: 0, stdout: "TYPED:CLOSED" }, { ended: "typed", value: "CLOSED" }],
    ["darwin", { code: 0, stdout: "CLOSED\n" }, { ended: "closed" }],
    ["win32", { code: 42 }, { ended: "closed" }],
    ["darwin", { code: 0, stdout: "NO-ANSWER\n" }, { ended: "no-answer" }],
    ["win32", { code: null, late: true }, { ended: "no-answer" }],
    ["darwin", { code: null, stdout: `TYPED:${TOKEN}`, late: true }, { ended: "no-answer" }],
    ["darwin", { code: 0, stdout: "NO-WINDOW:-1713\n" }, { ended: "no-window", why: "system", error: "-1713" }],
    ["darwin", { code: 1, stderr: "350:356: syntax error: Expected end of line but found \u201cdialog\u201d. (-2741)\n" }, { ended: "no-window", why: "system", error: "-2741" }],
    ["win32", { code: 43 }, { ended: "no-window", why: "system", error: null }],
    ["win32", { code: null }, { ended: "no-window", why: "system", error: null }],
  ];
  for (const [platform, ran, expected] of cases) {
    const { system, calls } = answering(ran);
    assert.deepEqual(await passwordWindow(platform, {}, { process: system }).ask(never()), expected);
    assert.equal(calls.length, 1);
    assert.match(calls[0]!.file, platform === "darwin" ? /^\/usr\/bin\/osascript$/ : /powershell\.exe$/);
  }
});

test("in an app's sandbox or a session from another computer nothing is started", async () => {
  for (const [env, why] of [[{ CODEX_SANDBOX: "seatbelt" }, "sandbox"], [{ CODEX_SANDBOX_NETWORK_DISABLED: "1" }, "sandbox"], [{ SSH_CONNECTION: "192.0.2.1 1 192.0.2.2 22" }, "remote"]] as const) {
    const { system, calls } = answering({ code: 0, stdout: "TYPED:x" });
    assert.deepEqual(await passwordWindow("darwin", env, { process: system }).ask(never()), { ended: "no-window", why, error: null });
    assert.equal(calls.length, 0);
  }
  assert.deepEqual(await passwordWindow("other", {}).ask(never()), { ended: "no-window", why: "system", error: null });
});

test("PowerShell is started without the module path of the app that starts it, however it is written", () => {
  assert.deepEqual(withoutModulePath({ PSModulePath: "a", psmodulepath: "b", PATH: "c" }), { PATH: "c" });
});

test("macOS compiles the window's script in both languages, without running it", ON_A_MAC, async (context) => {
  const dir = await folder(context);
  for (const language of LANGUAGES) execFileSync("/usr/bin/osacompile", ["-o", join(dir, `${language}.scpt`), "-"], { input: inLanguage(language, () => macWindow()) });
});

test("macOS gives each ending through the real process, with a stand-in for the window", ON_A_MAC, async () => {
  const ask = (show: string, seconds?: number) => passwordWindow("darwin", {}, { show, ...(seconds === undefined ? {} : { seconds }) }).ask(never());
  assert.deepEqual(await ask(`{text returned:"${TOKEN}", gave up:false}`), { ended: "typed", value: TOKEN });
  assert.deepEqual(await ask('{text returned:"a\u00f1o \u201cx\u201d", gave up:false}'), { ended: "typed", value: "a\u00f1o \u201cx\u201d" });
  assert.deepEqual(await ask('{text returned:"half typed", gave up:true}'), { ended: "no-answer" });
  assert.deepEqual(await ask('(run script "error number -128")'), { ended: "closed" });
  assert.deepEqual(await ask('(run script "error number -1713")'), { ended: "no-window", why: "system", error: "-1713" });
  assert.deepEqual(await ask("a word it doesn't know"), { ended: "no-window", why: "system", error: "-2741" });
  assert.deepEqual(await ask('(do shell script "sleep 30")', 1), { ended: "no-answer" });
  const stop = new AbortController();
  const waiting = passwordWindow("darwin", {}, { show: '(do shell script "sleep 30")' }).ask(stop.signal);
  stop.abort();
  assert.deepEqual(await waiting, { ended: "stopped" });
});

test("Windows PowerShell reads the window's script in both languages without a mistake, and has the window it calls", ON_WINDOWS, async () => {
  for (const language of LANGUAGES) {
    const script = Buffer.from(inLanguage(language, () => windowsWindow(1)), "utf8").toString("base64");
    const parse = `$text = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${script}')); $errors = $null; $null = [System.Management.Automation.Language.Parser]::ParseInput($text, [ref]$null, [ref]$errors); $errors | ForEach-Object { [Console]::Out.WriteLine($_.Message) }`;
    assert.equal((await exec("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded(parse)])).stdout, "", language);
  }
  const overloads = "[Console]::Out.Write(($Host.UI.PSObject.Methods['PromptForCredential'].OverloadDefinitions -join ';'))";
  assert.match((await exec("powershell.exe", ["-NoProfile", "-EncodedCommand", encoded(overloads)])).stdout, /PromptForCredential\(string caption, string message, string userName, string targetName\)/);
});

test("Windows gives each ending through the real process, with a stand-in for the window", ON_WINDOWS, async () => {
  const ask = (show: string, seconds?: number) => passwordWindow("win32", process.env, { show, ...(seconds === undefined ? {} : { seconds }) }).ask(never());
  const typed = (value: string) => `$($typed = New-Object System.Security.SecureString; foreach ($letter in '${value}'.ToCharArray()) { $typed.AppendChar($letter) }; New-Object System.Management.Automation.PSCredential('notion', $typed))`;
  assert.deepEqual(await ask(typed(TOKEN)), { ended: "typed", value: TOKEN });
  assert.deepEqual(await ask("(New-Object System.Management.Automation.PSCredential('notion', (New-Object System.Security.SecureString)))"), { ended: "typed", value: "" });
  assert.deepEqual(await ask("$null"), { ended: "closed" });
  assert.deepEqual(await ask("$(throw 'no desktop')"), { ended: "no-window", why: "system", error: null });
  assert.deepEqual(await ask("$(Start-Sleep 60)", 5), { ended: "no-answer" });
  const stop = new AbortController();
  const waiting = passwordWindow("win32", process.env, { show: "$(Start-Sleep 60)" }).ask(stop.signal);
  stop.abort();
  assert.deepEqual(await waiting, { ended: "stopped" });
});

test("on Windows, PowerShell's own commands load also when the app was started from a PowerShell whose modules it can't use", ON_WINDOWS, async (context) => {
  const before = process.env.PSModulePath;
  context.after(() => { if (before === undefined) delete process.env.PSModulePath; else process.env.PSModulePath = before; });
  process.env.PSModulePath = join(await folder(context), "Modules");
  const show = `(New-Object System.Management.Automation.PSCredential('notion', (ConvertTo-SecureString '${TOKEN}' -AsPlainText -Force)))`;
  assert.deepEqual(await passwordWindow("win32", process.env, { show }).ask(never()), { ended: "typed", value: TOKEN });
});

const isRunning = (pid: number): boolean => {
  try { process.kill(pid, 0); return true; } catch { return false; }
};

async function until(what: string, holds: () => boolean): Promise<void> {
  for (let tries = 0; tries < 300; tries += 1) {
    if (holds()) return;
    await wait(200);
  }
  assert.fail(what);
}

test("on Windows, when an app ends the command by force, the window goes with it", ON_WINDOWS, async (context) => {
  const dir = await folder(context);
  const pidFile = join(dir, "window.pid");
  const command = join(dir, "command.mjs");
  const show = `$([IO.File]::WriteAllText('${pidFile}', "$PID"); Start-Sleep 300)`;
  await writeFile(command, `import { passwordWindow } from ${JSON.stringify(pathToFileURL(join(import.meta.dirname, "../src/lib/token-window.ts")).href)};\nawait passwordWindow("win32", process.env, { show: ${JSON.stringify(show)} }).ask(new AbortController().signal);\n`);
  const child = spawn(process.execPath, ["--no-warnings", "--experimental-strip-types", command], { stdio: "ignore" });
  context.after(() => { child.kill("SIGKILL"); });
  await until("the window opened", () => existsSync(pidFile) && readFileSync(pidFile, "utf8") !== "");
  const window = Number(readFileSync(pidFile, "utf8"));
  assert.ok(isRunning(window));
  child.kill("SIGKILL");
  await until("the window closed", () => !isRunning(window));
});

test("the Credential Manager gives back what it was given, for each kind of token, under names only this test uses, and says what is missing", ON_WINDOWS, async (context) => {
  const account = `test-${randomBytes(6).toString("hex")}`;
  const store = credentialManager(process.env);
  const cmdkey = async (target: string) => (await exec("cmdkey.exe", [`/list:${target}`]).catch((error: { stdout?: string }) => ({ stdout: error.stdout ?? "" }))).stdout.replace(/\s+/g, " ").trim();
  for (const [kind, secret] of [["window-test", { ...NOTION_SECRET, name: "window-test", label: "test", guide: { darwin: "", win32: "" }, windowsPrompt: "" }], ["schedule-test", undefined]] as const) {
    const item: StoreItem = { service: `eu.ultimate-brain.${kind}`, account, target: `eu.ultimate-brain/${kind}/${account}`, label: "A test of Sentina PCS, safe to delete", ...(secret === undefined ? {} : { secret }) };
    context.after(() => store.remove(item));
    assert.deepEqual([await store.presence(item), await store.read(item)], ["missing", null], kind);
    context.diagnostic(`cmdkey, nothing stored: ${await cmdkey(item.target)}`);
    await store.save!(item, `${TOKEN}1`);
    await store.save!(item, TOKEN);
    assert.deepEqual([await store.presence(item), await store.read(item)], ["saved", TOKEN], kind);
    context.diagnostic(`cmdkey, stored: ${await cmdkey(item.target)}`);
    assert.equal((await store.remove(item)).removed, true);
    assert.deepEqual([await store.presence(item), await store.read(item)], ["missing", null], kind);
  }
});

test("a token's presence on Windows is the credential API's own answer, never a word of a tool that speaks the system's language, and the value is in no output", async () => {
  const item: StoreItem = { service: "s", account: "a", target: "eu.ultimate-brain/window-test/a", label: "l" };
  const answers = [[{ code: 0, stdout: "saved" }, "saved"], [{ code: 0, stdout: "missing" }, "missing"], [{ code: 0, stdout: "unreadable" }, "unreadable"], [{ code: 1, stdout: "" }, "unreadable"], [{ code: 0, stdout: `Target: ${item.target}` }, "unreadable"]] as const;
  for (const [ran, expected] of answers) {
    const files: string[] = [];
    const store = credentialManager({ SystemRoot: "C:\\Windows" }, { say() { return; }, async interactive() { return 1; }, async run(file) { files.push(file); return { stderr: "", ...ran }; } });
    assert.equal(await store.presence(item), expected);
    assert.match(files.join(), /powershell\.exe$/);
  }
  const script = windowsPresences([item]);
  assert.equal(script.match(/\[UbCred\]::Find\(/g)!.length, 1);
  assert.match(script, /try \{ \[Console\]::Out\.WriteLine\(\[UbCred\]::Find\('eu\.ultimate-brain\/window-test\/a'\)\) \} catch \{ \[Console\]::Out\.WriteLine\('unreadable'\) \}$/);
});
