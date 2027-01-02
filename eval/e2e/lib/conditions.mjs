import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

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

export function conditionsIn(argv) {
  const opt = (name) => {
    if (!argv.includes(name)) return null;
    const value = argv[argv.indexOf(name) + 1];
    if (!value || value.startsWith("--")) throw new Error(`${name} needs a value`);
    return value;
  };
  return { keepOut: foldersOf(opt("--keep-out") ?? ""), withoutApps: argv.includes("--codex-without-apps"), models: { claude: opt("--claude-model"), codex: opt("--codex-model") } };
}

export const anyOf = ({ keepOut, withoutApps, models }) => Boolean(keepOut.length || withoutApps || models.claude || models.codex);

export function conditionsRecorded({ keepOut, withoutApps, models }) {
  return { closed_folders: keepOut.length, codex_apps: withoutApps ? "off" : "the login's own", models_asked: { claude: models.claude ?? "the login's default", codex: models.codex ?? "the login's default" } };
}

export function conditionsRefused(conditions, scenarios) {
  if (!conditions || !anyOf(conditions)) return null;
  const { keepOut, withoutApps, models } = conditions;
  const named = (wanted) => scenarios.filter(wanted).map((s) => s.id).join(", ");
  const others = keepOut.length || withoutApps ? named((s) => s.scheduled || s.programGuard || s.writesSkills) : "";
  if (others) return `--keep-out and --codex-without-apps don't reach the sessions of ${others}`;
  const scheduled = models.claude && !models.claude.startsWith("claude-") ? named((s) => s.scheduled) : "";
  return scheduled ? `--claude-model needs a full id that starts with claude- for the scheduled sessions of ${scheduled}: a schedule pins one (spec/cli/schedule.md)` : null;
}

export function underConditions(agent, command, conditions = null) {
  if (!conditions) return command;
  const { keepOut, withoutApps, models } = conditions;
  if (agent === "claude") {
    const kept = claudeKeptOut(command, keepOut);
    return models.claude ? { ...kept, args: ["--model", models.claude, ...kept.args] } : kept;
  }
  const roots = command.args.find((arg) => arg.startsWith("sandbox_workspace_write.writable_roots="));
  const [sessionRoot, git] = JSON.parse(roots.slice(roots.indexOf("=") + 1));
  const kept = codexKeptOut(withoutApps ? codexWithoutApps(command) : command, keepOut, { sessionRoot, brain: git ? dirname(git) : sessionRoot });
  return models.codex ? { ...kept, args: kept.args.toSpliced(kept.args.indexOf("-o"), 0, "-m", models.codex) } : kept;
}

export function runnerCommit(folder = import.meta.dirname) {
  const git = (...args) => spawnSync("git", ["-C", folder, ...args], { encoding: "utf8" }).stdout?.trim() ?? "";
  const commit = git("rev-parse", "HEAD");
  return commit ? `${commit}${git("status", "--porcelain") ? ", with changes not committed" : ""}` : "not known";
}
