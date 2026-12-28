import { posix, win32 } from "node:path";

import { staysEnglish } from "../text/language.ts";
import { PACKAGE, packageOf } from "./product-name.ts";

function shownFrom(script: string, folder: string | undefined, variable: string, separator: string): string {
  const start = `${folder ?? ""}${separator}`;
  return folder && script.toLowerCase().startsWith(start.toLowerCase()) ? `${variable}${separator}${script.slice(start.length)}` : script;
}

function installOf(version: string, env: NodeJS.ProcessEnv): string {
  const script = env.BRAIN_INSTALL_SCRIPT ?? "";
  if (script === "") return staysEnglish(`npm install -g ${packageOf(version)}@${version}`);
  const exact = version === "latest" ? "" : version;
  if (script.endsWith(".ps1")) return staysEnglish(`powershell -NoProfile -ExecutionPolicy Bypass -File "${shownFrom(win32.normalize(script), env.LOCALAPPDATA, "$env:LOCALAPPDATA", "\\")}" -Update${exact && ` -Version ${exact}`}`);
  return staysEnglish(`/bin/bash "${shownFrom(posix.normalize(script), env.HOME, "$HOME", "/")}" --update${exact && ` ${exact}`}`);
}

export function installLine(version: string, env: NodeJS.ProcessEnv = process.env, installed: string = PACKAGE): string {
  const install = installOf(version, env);
  const replacesItself = (env.BRAIN_INSTALL_SCRIPT ?? "") !== "" && installed === PACKAGE;
  return replacesItself || packageOf(version) === installed ? install : staysEnglish(`npm uninstall -g ${installed}\n${install}`);
}
