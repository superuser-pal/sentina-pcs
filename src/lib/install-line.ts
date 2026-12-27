import { posix, win32 } from "node:path";

import { staysEnglish } from "../text/language.ts";

function shownFrom(script: string, folder: string | undefined, variable: string, separator: string): string {
  const start = `${folder ?? ""}${separator}`;
  return folder && script.toLowerCase().startsWith(start.toLowerCase()) ? `${variable}${separator}${script.slice(start.length)}` : script;
}

export function installLine(version: string, env: NodeJS.ProcessEnv = process.env): string {
  const script = env.BRAIN_INSTALL_SCRIPT ?? "";
  if (script === "") return staysEnglish(`npm install -g ultimate-brain@${version}`);
  const exact = version === "latest" ? "" : version;
  if (script.endsWith(".ps1")) return staysEnglish(`powershell -NoProfile -ExecutionPolicy Bypass -File "${shownFrom(win32.normalize(script), env.LOCALAPPDATA, "$env:LOCALAPPDATA", "\\")}" -Update${exact && ` -Version ${exact}`}`);
  return staysEnglish(`/bin/bash "${shownFrom(posix.normalize(script), env.HOME, "$HOME", "/")}" --update${exact && ` ${exact}`}`);
}
