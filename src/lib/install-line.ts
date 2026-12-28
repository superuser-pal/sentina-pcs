import { posix, win32 } from "node:path";

import { staysEnglish } from "../text/language.ts";
import { PACKAGE, packageOf } from "./product-name.ts";

function shownFrom(script: string, folder: string | undefined, variable: string, separator: string): string {
  const start = `${folder ?? ""}${separator}`;
  return folder && script.toLowerCase().startsWith(start.toLowerCase()) ? `${variable}${separator}${script.slice(start.length)}` : script;
}

function installOf(version: string, env: NodeJS.ProcessEnv): string {
  const script = env.BRAIN_INSTALL_SCRIPT ?? "";
  const name = packageOf(version);
  if (script === "" || name !== PACKAGE) return staysEnglish(`npm install -g ${name}@${version}`);
  const exact = version === "latest" ? "" : version;
  if (script.endsWith(".ps1")) return staysEnglish(`powershell -NoProfile -ExecutionPolicy Bypass -File "${shownFrom(win32.normalize(script), env.LOCALAPPDATA, "$env:LOCALAPPDATA", "\\")}" -Update${exact && ` -Version ${exact}`}`);
  return staysEnglish(`/bin/bash "${shownFrom(posix.normalize(script), env.HOME, "$HOME", "/")}" --update${exact && ` ${exact}`}`);
}

export function installLine(version: string, env: NodeJS.ProcessEnv = process.env, installed: string = PACKAGE): string {
  const install = installOf(version, env);
  return packageOf(version) === installed ? install : staysEnglish(`npm uninstall -g ${installed}\n${install}`);
}

export function lineToKeep(version: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const byScript = (env.BRAIN_INSTALL_SCRIPT ?? "") !== "";
  return byScript && packageOf(version) !== PACKAGE ? null : installLine(version, env);
}
