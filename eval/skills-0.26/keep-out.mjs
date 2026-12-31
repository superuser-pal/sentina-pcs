import { realpathSync } from "node:fs";
import { join, resolve } from "node:path";

export const foldersOf = (list) => [...new Set(list.split(",").filter(Boolean).flatMap((folder) => [resolve(folder), realpathSync(resolve(folder))]))];

const rulePath = (folder) => folder.replaceAll("\\", "/").replace(/^([A-Za-z]):/, (_, drive) => `/${drive.toLowerCase()}`);
export const readRule = (folder) => `Read(/${rulePath(folder)}/**)`;

export function claudeKeptOut({ bin, args }, folders) {
  if (!folders.length) return { bin, args };
  const at = args.indexOf("--settings") + 1;
  const settings = JSON.parse(args[at]);
  settings.permissions = { ...settings.permissions, deny: [...(settings.permissions?.deny ?? []), ...folders.map(readRule)] };
  settings.sandbox.filesystem.denyRead = folders;
  return { bin, args: args.with(at, JSON.stringify(settings)) };
}

export const codexWithoutApps = ({ bin, args }) => ({ bin, args: args.toSpliced(args.indexOf("-o"), 0, "-c", "features.apps=false") });

export function codexKeptOut({ bin, args }, folders, { sessionRoot, brain }) {
  if (!folders.length) return { bin, args };
  const kept = args.filter((arg, i) => arg !== "-s" && args[i - 1] !== "-s" && !arg.startsWith("sandbox_workspace_write.") && !(arg === "-c" && args[i + 1]?.startsWith("sandbox_workspace_write.")));
  const access = [[sessionRoot, "write"], [join(brain, ".git"), "write"], ...folders.map((folder) => [folder, "deny"])];
  const table = access.map(([path, mode]) => `${JSON.stringify(path)}=${JSON.stringify(mode)}`).join(",");
  const profile = ['default_permissions="measured"', 'permissions.measured.extends=":workspace"', `permissions.measured.filesystem={${table}}`];
  return { bin, args: kept.toSpliced(kept.indexOf("-o"), 0, ...profile.flatMap((line) => ["-c", line])) };
}
