import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, realpathSync, rmSync, statSync } from "node:fs";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { isWithin, Refused } from "./text.mjs";

const SANDBOX = "/usr/bin/sandbox-exec";
const TOOL = realpathSync.native(fileURLToPath(new URL("../..", import.meta.url)));
const SERVICES = ["com.apple.system.opendirectoryd.libinfo", "com.apple.system.notification_center", "com.apple.system.logger", "com.apple.logd", "com.apple.trustd", "com.apple.trustd.agent", "com.apple.SystemConfiguration.configd"];
const quoted = (path) => JSON.stringify(path);
const real = (path) => existsSync(path) ? realpathSync.native(path) : resolve(path);
const above = (path) => { const all = []; for (let at = dirname(path); at !== dirname(at); at = dirname(at)) all.push(at); return [...all, "/"]; };

export const placesOf = (work) => Object.fromEntries(["brain", "home", "folders", "tmp", "schedule", "claude"].map((name) => [name, join(work, name)]));

export function programOf(command, path) {
  if (command.includes("/")) return existsSync(command) && statSync(command).isFile() ? resolve(command) : null;
  return path.split(delimiter).filter(Boolean).map((folder) => join(folder, command)).find((each) => existsSync(each) && statSync(each).isFile()) ?? null;
}

const identityOf = (path) => { const { ino, uid, birthtimeNs } = lstatSync(path, { bigint: true }); return [ino, uid, birthtimeNs].join(" "); };
export const identitiesOf = (work) => Object.fromEntries(Object.entries(placesOf(work)).map(([name, path]) => [name, identityOf(path)]));

export function requireOwnPlaces(work, identities) {
  const { dev } = lstatSync(work);
  const wrong = Object.entries(placesOf(work)).filter(([name, path]) => {
    const info = lstatSync(path, { throwIfNoEntry: false });
    return !info?.isDirectory() || info.dev !== dev || info.uid !== process.getuid?.() || realpathSync.native(path) !== path || identityOf(path) !== identities?.[name];
  });
  if (wrong.length > 0) throw new Refused("a folder of the copy isn't the one this tool made, so a command could write somewhere else. Make the copy again", wrong.map(([, path]) => path));
}

export function terminalOf() {
  for (const fd of [0, 1, 2]) {
    const { status, stdout } = spawnSync("/usr/bin/tty", { stdio: [fd, "pipe", "ignore"], encoding: "utf8" });
    if (status === 0 && /^\/dev\/ttys[0-9]+$/.test(stdout.trim())) return stdout.trim();
  }
  return null;
}

export function leavesBy(work, path) {
  const ahead = path.split("/").filter(Boolean);
  let at = "/";
  let inside = false;
  while (ahead.length > 0) {
    const next = join(at, ahead.shift());
    inside ||= isWithin(work, at);
    if (lstatSync(next).isSymbolicLink()) {
      const target = readlinkSync(next);
      if (target.startsWith("/")) at = "/";
      ahead.unshift(...target.split("/").filter(Boolean));
    } else at = realpathSync.native(next);
  }
  return inside && !isWithin(work, at);
}

function linksOf(program) {
  const all = [program];
  while (lstatSync(all.at(-1)).isSymbolicLink()) all.push(resolve(dirname(all.at(-1)), readlinkSync(all.at(-1))));
  return all;
}

function packageOf(path) {
  const own = path.match(/^.*\/node_modules\/(?:@[^/]+\/)?[^/]+(?=\/)/)?.[0];
  return own === undefined ? [] : [...withDependencies(own)];
}

function dependenciesOf(folder) {
  try {
    const { dependencies, optionalDependencies, peerDependencies } = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
    return Object.keys({ ...dependencies, ...optionalDependencies, ...peerDependencies }).filter((name) => /^(?:@[\w.-]+\/)?[\w-][\w.-]*$/.test(name));
  } catch { return []; }
}

function withDependencies(folder, found = new Set()) {
  if (found.has(folder)) return found;
  found.add(folder);
  for (const name of dependenciesOf(folder)) {
    const place = [folder, ...above(folder)].filter((each) => !each.endsWith("/node_modules")).map((each) => join(each, "node_modules", name)).find(existsSync);
    if (place === undefined) continue;
    withDependencies(realpathSync.native(place), found);
    found.add(place);
  }
  return found;
}

function readable(program, home) {
  const prefix = (file) => { const folder = dirname(dirname(file)); return isWithin(folder, home) ? file : folder; };
  return [TOOL, real(join(TOOL, "node_modules")), prefix(realpathSync.native(process.execPath)), ...linksOf(program), realpathSync.native(program), ...packageOf(realpathSync.native(program))];
}

export function profileOf({ work, denied, program, ports, home, terminal = null, writes = true }) {
  const own = Object.values(placesOf(work));
  const reads = [...own, join(work, "notion-mcp.json"), join(work, "gitconfig"), ...readable(program, home)];
  const rules = (kind, paths) => paths.map((path) => `(${kind} ${quoted(path)})`).join(" ");
  const terminals = terminal === null ? "" : `(literal ${quoted(terminal)})`;
  return `(version 1)
(deny default)
(allow process-exec* process-fork)
(allow process-info* signal (target same-sandbox))
(allow sysctl-read ipc-posix-sem ipc-posix-shm*)
(allow file-ioctl (literal "/dev/null") (literal "/dev/tty") ${terminals})
(allow mach-lookup ${rules("global-name", SERVICES)})
${ports.map((port) => `(allow network-outbound (remote ip "localhost:${port}"))`).join("\n")}
(allow system-socket)
(allow file-read*)
${["/Users", "/Volumes", "/private/tmp", "/private/var/folders", "/private/var/tmp", real(home), work].map((path) => `(deny file-read* (subpath ${quoted(path)}))`).join("\n")}
(deny file-read* (regex #"^/dev/(tty|cu\\.|pty)."))
(allow file-read-metadata ${rules("literal", [...new Set([...reads.flatMap(above), work])])})
(allow file-read* ${rules("subpath", [...new Set(reads)])})
(allow file-read* file-write* (literal "/dev/null") (literal "/dev/tty") ${terminals})
${writes ? `(allow file-write* ${rules("subpath", own)})` : ""}
${own.map((path) => `(deny file-write* (literal ${quoted(path)}))`).join("\n")}
${denied.map((path) => `(deny file-read* file-write* (subpath ${quoted(path)}))`).join("\n")}
`;
}

export const inSandbox = (profile, command) => [SANDBOX, ["-p", profile, ...command]];

export function requireMacOS(platform) {
  if (platform !== "darwin") throw new Refused("a safe copy of a brain works on macOS only: this system has no sandbox this tool can use to keep a command away from the original. Nothing was read, made or started");
}

export function requireSandbox({ profile, work, denied, env, sandbox = SANDBOX }) {
  if (!existsSync(sandbox)) throw new Refused("macOS's sandbox (sandbox-exec) isn't here, so nothing keeps a command away from the original");
  const tryIn = (script, ...args) => spawnSync(sandbox, ["-p", profile, "/bin/sh", "-c", `/bin/sh -c '${script}' sh "$@"`, "sh", ...args], { cwd: join(work, "brain"), env, encoding: "utf8" });
  const inside = join(work, "tmp", ".probe");
  const outside = join(work, ".probe");
  mkdirSync(outside, { recursive: true });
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
