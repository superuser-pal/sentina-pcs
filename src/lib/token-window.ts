import { spawn } from "node:child_process";
import { join } from "node:path";

import { tokenWindowTexts } from "../text/access.ts";
import { staysEnglish } from "../text/language.ts";
import { withoutModulePath } from "./secure-store.ts";

export const WINDOW_SECONDS = 90;
const MAC_CLOSING_SECONDS = 5;
const OSASCRIPT = "/usr/bin/osascript";
const TYPED = "TYPED:";
const CLOSED_EXIT = 42;
const NO_WINDOW_EXIT = 43;
const PERSON = "notion";

export type NoWindow = "sandbox" | "remote" | "system";
export type WindowEnded = "closed" | "no-answer" | "stopped";
export type WindowAnswer =
  | { ended: "typed"; value: string }
  | { ended: WindowEnded }
  | { ended: "no-window"; why: NoWindow; error: string | null };

export interface PasswordWindow {
  ask(stopped: AbortSignal): Promise<WindowAnswer>;
}

interface WindowRan { code: number | null; stdout: string; stderr: string; late: boolean }

export interface WindowProcess {
  run(file: string, args: readonly string[], options: { input: string; seconds: number; stopped: AbortSignal }): Promise<WindowRan>;
}

const SYSTEM_PROCESS: WindowProcess = { run };

function run(file: string, args: readonly string[], { input, seconds, stopped }: { input: string; seconds: number; stopped: AbortSignal }): Promise<WindowRan> {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let late = false;
    const child = spawn(file, [...args], { stdio: ["pipe", "pipe", "pipe"], env: withoutModulePath(), windowsHide: false });
    const close = () => { child.kill("SIGKILL"); };
    const timer = setTimeout(() => { late = true; close(); }, seconds * 1000);
    const end = (code: number | null) => {
      clearTimeout(timer);
      stopped.removeEventListener("abort", close);
      resolve({ code, stdout, stderr, late });
    };
    stopped.addEventListener("abort", close, { once: true });
    if (stopped.aborted) close();
    child.stdout.setEncoding("utf8").on("data", (data: string) => { stdout += data; });
    child.stderr.setEncoding("utf8").on("data", (data: string) => { stderr += data; });
    child.stdin.on("error", () => undefined);
    child.on("error", () => end(null));
    child.on("close", end);
    child.stdin.end(input);
  });
}

export function whyNoWindow(env: NodeJS.ProcessEnv): NoWindow | null {
  const set = (name: string) => (env[name] ?? "") !== "";
  if (set("CODEX_SANDBOX") || set("CODEX_SANDBOX_NETWORK_DISABLED")) return "sandbox";
  return set("SSH_CONNECTION") || set("SSH_TTY") ? "remote" : null;
}

const appleText = (text: string) => `"${text.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
const psText = (text: string) => `'${text.replace(/['‘’‚‛]/g, "$&$&")}'`;

export function macWindow(show?: string): string {
  const said = tokenWindowTexts();
  const lines = said.mac.map(appleText).join(staysEnglish(" & return & return & "));
  const [later, save] = [appleText(said.later), appleText(said.save)];
  const dialog = staysEnglish(`display dialog ${lines} with title ${appleText(said.title)} default answer "" buttons {${later}, ${save}} default button ${save} cancel button ${later} giving up after ${WINDOW_SECONDS} with hidden answer`);
  return staysEnglish([
    ...(show === undefined ? ["try", "  activate", "end try"] : []),
    "try",
    `  set theAnswer to ${show ?? dialog}`,
    "  if gave up of theAnswer then return \"NO-ANSWER\"",
    `  return "${TYPED}" & text returned of theAnswer`,
    "on error number theNumber",
    "  if theNumber is -128 then return \"CLOSED\"",
    "  return \"NO-WINDOW:\" & theNumber",
    "end try",
    "",
  ].join("\n"));
}

const CLOSES_WITH_ITS_COMMAND = staysEnglish(`
Add-Type -TypeDefinition @"
using System;
using System.Diagnostics;
using System.Threading;
public static class UbWindow {
  public static void CloseWith(int command) {
    var watch = new Thread(() => {
      try { Process.GetProcessById(command).WaitForExit(); }
      catch (ArgumentException) { }
      catch (Exception) { return; }
      Process.GetCurrentProcess().Kill();
    });
    watch.IsBackground = true;
    watch.Start();
  }
}
"@
`);

export function windowsWindow(command: number, show?: string): string {
  const said = tokenWindowTexts();
  const asksInAConsole = staysEnglish("$asked = [Microsoft.Win32.Registry]::GetValue('HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\PowerShell\\1\\ShellIds', 'ConsolePrompting', $null)");
  return staysEnglish([
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    "try {",
    CLOSES_WITH_ITS_COMMAND,
    `[UbWindow]::CloseWith(${command})`,
    asksInAConsole,
    `if ("$asked" -eq 'True') { exit ${NO_WINDOW_EXIT} }`,
    ...(show === undefined ? [`if (-not [Environment]::UserInteractive) { exit ${NO_WINDOW_EXIT} }`] : []),
    `$answer = ${show ?? `$Host.UI.PromptForCredential(${psText(said.title)}, ${psText(said.windows.join("\r\n\r\n"))}, '${PERSON}', '')`}`,
    `} catch { exit ${NO_WINDOW_EXIT} }`,
    `if ($null -eq $answer) { exit ${CLOSED_EXIT} }`,
    `[Console]::Out.Write('${TYPED}' + $answer.GetNetworkCredential().Password)`,
  ].join("\n"));
}

function answerOf({ code, stdout, stderr, late }: WindowRan, stopped: AbortSignal): WindowAnswer {
  if (stopped.aborted) return { ended: "stopped" };
  if (late) return { ended: "no-answer" };
  const said = stdout.replace(/\r?\n$/, "");
  if (code === 0 && said.startsWith(TYPED)) return { ended: "typed", value: said.slice(TYPED.length) };
  if (code === CLOSED_EXIT || said === "CLOSED") return { ended: "closed" };
  if (said === "NO-ANSWER") return { ended: "no-answer" };
  const error = /^NO-WINDOW:(-?\d{1,6})$/.exec(said)?.[1] ?? /\((-\d{1,6})\)\s*$/.exec(stderr)?.[1] ?? null;
  return { ended: "no-window", why: "system", error };
}

export function passwordWindow(platform: "darwin" | "win32" | "other", env: NodeJS.ProcessEnv, options: { process?: WindowProcess; show?: string; seconds?: number } = {}): PasswordWindow {
  const { process: system = SYSTEM_PROCESS, show, seconds = WINDOW_SECONDS + (platform === "darwin" ? MAC_CLOSING_SECONDS : 0) } = options;
  return {
    async ask(stopped) {
      const why = whyNoWindow(env) ?? (platform === "other" ? "system" : null);
      if (why !== null) return { ended: "no-window", why, error: null };
      if (platform === "darwin") return answerOf(await system.run(OSASCRIPT, ["-"], { input: macWindow(show), seconds, stopped }), stopped);
      const powershell = join(env.SystemRoot ?? env.SYSTEMROOT ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
      const script = Buffer.from(windowsWindow(process.pid, show), "utf16le").toString("base64");
      return answerOf(await system.run(powershell, ["-NoProfile", "-EncodedCommand", script], { input: "", seconds, stopped }), stopped);
    },
  };
}
