import { staysEnglish } from "../text/language.ts";

export function installLine(version: string, env: NodeJS.ProcessEnv = process.env): string {
  const script = env.BRAIN_INSTALL_SCRIPT ?? "";
  if (script === "") return staysEnglish(`npm install -g ultimate-brain@${version}`);
  const exact = version === "latest" ? "" : version;
  if (script.endsWith(".ps1")) return staysEnglish(`powershell -NoProfile -ExecutionPolicy Bypass -File "${script}" -Update${exact && ` -Version ${exact}`}`);
  return staysEnglish(`/bin/bash "${script}" --update${exact && ` ${exact}`}`);
}
