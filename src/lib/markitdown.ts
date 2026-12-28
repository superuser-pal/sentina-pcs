import { access, constants } from "node:fs/promises";
import { homedir } from "node:os";
import { posix, win32 } from "node:path";

import { answerWait, NoAnswer, runBounded, TooMuch } from "./bounded.ts";
import { staysEnglish } from "../text/language.ts";

export type NoConversion = "no-converter" | "cannot-read" | "no-answer" | "too-large";

export interface ConversionLimits { waitMs: number; mostCharacters?: number }

const SECRET_NAME = /TOKEN|SECRET|PASSWORD|API_?KEY/i;

export function markitdownPlaces(env: NodeJS.ProcessEnv, home: string, platform: string = process.platform): string[] {
  const windows = platform === "win32";
  const { delimiter, dirname, isAbsolute, join } = windows ? win32 : posix;
  const program = windows ? "markitdown.exe" : "markitdown";
  const path = Object.entries(env).find(([name, value]) => value !== undefined && (windows ? name.toUpperCase() : name) === "PATH")?.[1] ?? "";
  const script = env.BRAIN_INSTALL_SCRIPT ?? "";
  const folders = [
    ...path.split(delimiter),
    script === "" ? "" : join(dirname(script), "markitdown", windows ? "Scripts" : "bin"),
    (env.PIPX_BIN_DIR ?? "") === "" ? join(home, ".local", "bin") : env.PIPX_BIN_DIR!,
    ...(platform === "darwin" ? ["/opt/homebrew/bin", "/usr/local/bin"] : []),
  ];
  return [...new Set(folders.filter((folder) => isAbsolute(folder)).map((folder) => join(folder, program)))];
}

export async function findMarkitdown(env: NodeJS.ProcessEnv, home: string = homedir()): Promise<string | null> {
  for (const program of markitdownPlaces(env, home)) if (await access(program, constants.X_OK).then(() => true, () => false)) return program;
  return null;
}

function converterEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const kept = Object.entries({ ...process.env, ...env }).filter(([name]) => !SECRET_NAME.test(name));
  return { ...Object.fromEntries(kept), PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" };
}

export async function convert(path: string, program: string | null, env: NodeJS.ProcessEnv, limits: ConversionLimits = { waitMs: answerWait(env) }): Promise<{ text: string } | NoConversion> {
  if (program === null) return "no-converter";
  try {
    const { code, stdout } = await runBounded(program, [path], limits.waitMs, converterEnv(env), undefined, { totalMs: limits.waitMs, mostCharacters: limits.mostCharacters });
    return code === 0 ? { text: stdout.replaceAll("\r\n", "\n") } : "cannot-read";
  } catch (error) {
    if (error instanceof NoAnswer) return "no-answer";
    return error instanceof TooMuch ? "too-large" : "cannot-read";
  }
}

export async function converterLine(program: string, env: NodeJS.ProcessEnv): Promise<string> {
  const said = await runBounded(program, ["--version"], answerWait(env), converterEnv(env)).then(({ stdout }) => stdout, () => "");
  const version = /\d+\.\d+\S*/.exec(said)?.[0];
  return version === undefined ? "markitdown" : staysEnglish(`markitdown ${version}`);
}
