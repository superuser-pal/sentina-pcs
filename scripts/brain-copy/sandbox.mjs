import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readlinkSync, realpathSync, rmSync, statSync } from "node:fs";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { isWithin, Refused } from "./text.mjs";

const SANDBOX = "/usr/bin/sandbox-exec";
const TOOL = realpathSync.native(fileURLToPath(new URL("../..", import.meta.url)));
const SERVICES = ["com.apple.system.opendirectoryd.libinfo", "com.apple.system.notification_center", "com.apple.system.logger", "com.apple.logd", "com.apple.trustd", "com.apple.trustd.agent", "com.apple.SystemConfiguration.configd"];
const quoted = (path) => JSON.stringify(path);
const real = (path) => existsSync(path) ? realpathSync.native(path) : resolve(path);
const above = (path) => { const all = []; for (let at = dirname(path); at !== dirname(at); at = dirname(at)) all.push(at); return [...all, "/"]; };

export const placesOf = (work) => Object.fromEntries(["brain", "home", "folders", "tmp", "schedule"].map((name) => [name, join(work, name)]));

export function programOf(command, path) {
  if (command.includes("/")) return existsSync(command) ? resolve(command) : null;
  return path.split(delimiter).filter(Boolean).map((folder) => join(folder, command)).find((each) => existsSync(each) && statSync(each).isFile()) ?? null;
}

function linksOf(program) {
  const all = [program];
  while (lstatSync(all.at(-1)).isSymbolicLink()) all.push(resolve(dirname(all.at(-1)), readlinkSync(all.at(-1))));
  return all;
}

function readable(program, home) {
  const prefix = (file) => { const folder = dirname(dirname(file)); return isWithin(folder, home) ? file : folder; };
  return [TOOL, real(join(TOOL, "node_modules")), prefix(realpathSync.native(process.execPath)), ...linksOf(program), realpathSync.native(program)];
}

export function profileOf({ work, denied, program, claudeConfig, ports, home }) {
  const places = Object.values(placesOf(work));
  const own = [...places, ...(claudeConfig === undefined ? [] : [claudeConfig])];
  const reads = [...own, join(work, "notion-mcp.json"), join(work, "gitconfig"), ...readable(program, home)];
  const rules = (kind, paths) => paths.map((path) => `(${kind} ${quoted(path)})`).join(" ");
  return `(version 1)
(deny default)
(allow process-exec* process-fork)
(allow process-info* signal (target same-sandbox))
(allow sysctl-read pseudo-tty ipc-posix-sem ipc-posix-shm*)
(allow file-ioctl (subpath "/dev"))
(allow mach-lookup ${rules("global-name", SERVICES)})
${ports.map((port) => `(allow network-outbound (remote ip "localhost:${port}"))`).join("\n")}
(allow system-socket)
(allow file-read*)
(deny file-read* (subpath "/Users") (subpath "/Volumes") (subpath "/private/tmp") (subpath "/private/var/folders") (subpath "/private/var/tmp") (subpath ${quoted(real(home))}) (subpath ${quoted(work)}))
(allow file-read-metadata ${rules("literal", [...new Set([...reads.flatMap(above), work])])})
(allow file-read* ${rules("subpath", [...new Set(reads)])})
(allow file-write* ${rules("subpath", own)} (literal "/dev/null") (literal "/dev/tty") (regex #"^/dev/ttys[0-9]+$"))
(deny file-read* file-write* ${rules("subpath", denied)})
`;
}

export const inSandbox = (profile, command) => [SANDBOX, ["-p", profile, ...command]];

export function requireSandbox({ profile, work, denied, env, platform = process.platform, sandbox = SANDBOX }) {
  if (platform !== "darwin") throw new Refused("run works on macOS only: this tool has no system sandbox here to keep a command away from the original");
  if (!existsSync(sandbox)) throw new Refused("macOS's sandbox (sandbox-exec) isn't here, so nothing keeps a command away from the original");
  const tryIn = (script, ...args) => spawnSync(sandbox, ["-p", profile, "/bin/sh", "-c", `/bin/sh -c '${script}' sh "$@"`, "sh", ...args], { cwd: join(work, "brain"), env, encoding: "utf8" });
  const inside = join(work, "tmp", ".probe");
  const outside = join(work, ".probe");
  mkdirSync(outside);
  try {
    if (tryIn('echo in > "$1" && /bin/cat "$1"', inside).stdout !== "in\n") throw new Refused("macOS's sandbox didn't start, so nothing keeps a command away from the original");
    if (tryIn('echo out > "$1/x" && echo wrote', outside).stdout !== "" || existsSync(join(outside, "x"))) throw new Refused("macOS's sandbox let a command write outside the copy");
    for (const folder of denied.filter((each) => existsSync(each))) if (tryIn('/bin/ls "$1" >/dev/null 2>&1 && echo read', folder).stdout !== "") throw new Refused(`macOS's sandbox let a command read ${folder}`);
  } finally {
    rmSync(outside, { recursive: true, force: true });
    rmSync(inside, { force: true });
  }
}

const gitOf = (folder, args) => execFileSync("git", ["-C", folder, ...args], { env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], windowsHide: true }).split(/[\n\0]/).filter(Boolean);
const optional = (folder, args) => { try { return gitOf(folder, args); } catch (error) { if (error.status === 1) return []; throw error; } };

export function backupsOf(root) {
  if (!existsSync(join(root, ".git"))) return { folders: [], addresses: [] };
  let urls, folders;
  try {
    urls = optional(root, ["config", "-z", "--get-regexp", "^remote\\..*\\.(url|pushurl)$"]).filter((_, at) => at % 2 === 1);
    for (const name of gitOf(root, ["remote"])) for (const push of [[], ["--push"]]) urls.push(...gitOf(root, ["remote", "get-url", "--all", ...push, name]));
    folders = gitOf(root, ["rev-parse", "--path-format=absolute", "--git-dir", "--git-common-dir"]);
  } catch { throw new Refused("the original's Git couldn't be read, so it isn't known where its backup is"); }
  const addresses = [];
  for (const url of new Set(urls)) {
    if (/^file:/i.test(url)) folders.push(decodeURIComponent(new URL(url).pathname));
    else if (!/^[^/\\]*:/.test(url) || /^[A-Za-z]:[\\/]/.test(url)) folders.push(resolve(root, url));
    else addresses.push(url);
  }
  return { folders: [...new Set(folders.flatMap((folder) => [folder, real(folder)]))].filter((folder) => !isWithin(root, folder)), addresses };
}
