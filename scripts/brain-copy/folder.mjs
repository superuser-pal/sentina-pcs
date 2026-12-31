import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

import { AGREED_PATH, fieldHashes, readAgreed, serializeAgreed } from "../../src/lib/agreed.ts";
import { scanNotes } from "../../src/lib/notes.ts";
import { NOTION_SECRET } from "../../src/lib/notion-access.ts";
import { scheduledBrains } from "../../src/lib/schedule.ts";
import { secretItem, tokenItem } from "../../src/lib/secure-store.ts";
import { dropFolder } from "../../src/lib/setup.ts";
import { secretScanHook } from "../../src/lib/secret-scan.ts";
import { LANGUAGES } from "../../src/text/language.ts";
import { ADDRESSES } from "../../src/text/words.ts";
import { addressAnyhow, addressPattern, climbsInto, idAnyhow, isWithin, leadsOutside, linkAnyhow, pathAnyhow, pathsOf, Refused, SECRET, withIds, withPaths } from "./text.mjs";

const LEFT_OUT = [/^\.git$/i, /^_runs$/i, /^_back$/i, /^_weekly\/attempt\.json$/i, /^\.mcp\.json$/i, /^\.codex$/i, /^\.claude\/settings\.local\.json$/i, /^\.claude\/worktrees$/i, /^\.(?:vscode|idea)$/i, /(?:^|\/)(?:\.env(?:\..*)?|\.envrc|\.npmrc|\.netrc|\.DS_Store|node_modules|\..*\.tmp)$/i];
const NAMED_FILES = ["brain.json", "skills.lock.json", ".claude/settings.json", "AGENTS.md", "CLAUDE.md"];
const SKILL_FOLDERS = [".agents/skills", ".claude/skills"];
const KEPT_GIT = /^GIT_(?:CONFIG|AUTHOR|COMMITTER)_/;
const SHARED_GIT = ["objects/info/alternates", "objects/info/http-alternates", "commondir", "gitdir", "worktrees", "modules"];
const PLAIN_GIT = /^(?:core\.(?:repositoryformatversion|filemode|bare|logallrefupdates|ignorecase|precomposeunicode|symlinks|autocrlf|quotepath)|user\.(?:name|email)|gc\.auto|maintenance\.auto)$/i;
const OWN_HOOKS = LANGUAGES.map((each) => secretScanHook(each));
const bodyHash = (note) => `sha256:${createHash("sha256").update(note.body, "utf8").digest("hex")}`;
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

export const rootsOf = (path) => [...new Set([resolve(path), realpathSync.native(path)])];
export const homesOf = (home) => rootsOf(home).sort((a, b) => b.length - a.length);

export function withoutGitPlaces(env) {
  return Object.fromEntries(Object.entries(env).filter(([name]) => !/^GIT_/i.test(name) || KEPT_GIT.test(name.toUpperCase())));
}

export function requireNewPlace(given, original, home) {
  const target = resolve(given);
  if (lstatSync(target, { throwIfNoEntry: false }) !== undefined) throw new Refused(`${target} is already there. Name a new folder`);
  if (!existsSync(dirname(target))) throw new Refused(`the folder ${dirname(target)} isn't there`);
  const real = join(realpathSync.native(dirname(target)), basename(target));
  if (isWithin(original, real) || isWithin(real, original)) throw new Refused("the copy can't be inside the original, nor around it");
  if (pathAnyhow(real, pathsOf(rootsOf(original), homesOf(home))) !== null) throw new Refused(`${real} starts with the original's own path, so the two couldn't be told apart. Name another place`);
  for (let folder = dirname(real); ; folder = dirname(folder)) {
    if (existsSync(join(folder, "brain.json"))) throw new Refused(`${folder} is a brain: put the copy outside it`);
    if (existsSync(join(folder, ".git"))) throw new Refused(`${folder} is a Git repository: put the copy outside it`);
    if (dirname(folder) === folder) return real;
  }
}

function listed(root, leaveOut) {
  const files = [];
  const left = [];
  const refused = [];
  const orRefused = (path, look) => { try { return look(); } catch (error) { refused.push(`${path} can't be read (${error.code ?? error.message})`); return null; } };
  const visit = (folder) => {
    for (const name of (orRefused(folder || "its folder", () => readdirSync(join(root, folder))) ?? []).sort()) {
      const path = folder === "" ? name : `${folder}/${name}`;
      if (leaveOut.some((rule) => rule.test(path))) { left.push(path); continue; }
      const info = orRefused(path, () => lstatSync(join(root, path)));
      if (info === null) continue;
      const usual = NAMED_FILES.find((each) => each.toLowerCase() === path.toLowerCase());
      if (usual !== undefined && usual !== path) refused.push(`${path} is ${usual} with other capitals`);
      if (info.isSymbolicLink()) refused.push(`${path} is a link to another place`);
      else if (/^\.git$/i.test(name)) refused.push(`${path}: another Git repository inside the brain`);
      else if (/^\.gitmodules$/i.test(name)) refused.push(`${path}: the brain has Git submodules`);
      else if (info.isDirectory()) visit(path);
      else if (!info.isFile()) refused.push(`${path} is not a plain file`);
      else files.push({ path, size: info.size, changed: info.mtimeMs, links: info.nlink, mode: info.mode & 0o777 });
    }
  };
  visit("");
  return { files, left, refused };
}

export function readBrain(root) {
  const before = listed(root, LEFT_OUT);
  if (before.refused.length > 0) throw new Refused("the brain holds something that can lead back to the original", before.refused);
  const files = before.files.map(({ path, mode }) => ({ path, mode, bytes: readFileSync(join(root, path)) }));
  const after = listed(root, LEFT_OUT);
  if (JSON.stringify(after) !== JSON.stringify(before)) throw new Refused("the brain changed while it was being read. Start again when nothing is writing in it");
  return { files, left: before.left };
}

function textOf(bytes) {
  try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return null; }
}

function shippedFiles(files) {
  const lock = files.find(({ path }) => path === "skills.lock.json");
  const skills = lock === undefined ? [] : JSON.parse(lock.bytes.toString("utf8")).snapshot?.skills ?? [];
  const hashes = new Map(skills.flatMap(({ name, files: own }) => own.map(({ path, sha256 }) => [`${name}/${path}`, sha256.replace(/^sha256:/, "")])));
  return new Set(files.filter(({ path, bytes }) => {
    const folder = SKILL_FOLDERS.find((each) => path.startsWith(`${each}/`));
    return folder !== undefined && hashes.get(path.slice(folder.length + 1)) === createHash("sha256").update(bytes).digest("hex");
  }).map(({ path }) => path));
}

function settingsForACopy(config, folders, fieldOf) {
  const { schedule: _schedule, switches: _switches, status_line: _line, ...settings } = config.settings ?? {};
  if (isObject(settings.weekly)) delete settings.weekly.schedule;
  const notion = { ...config.notion };
  delete notion.token;
  const lost = [];
  const field = (database, id, where) => fieldOf(database, id) ?? (lost.push(`${where}: the field ${id} has no pair in the copy`), id);
  if (isObject(notion.properties)) {
    notion.properties = Object.fromEntries(Object.entries(notion.properties).map(([key, fields]) => {
      const database = key === "tasks" ? notion.tasks.database : notion.databases[key] ?? "";
      return [key, Object.fromEntries(Object.entries(fields).map(([name, id]) => [name, field(database, id, `notion.properties.${key}.${name}`)]))];
    }));
  }
  const moved = (name) => join(folders, name.normalize("NFKD").replace(/[^A-Za-z0-9-]+/g, "-"));
  const databases = (config.databases ?? []).map((each) => {
    if (each.app !== "notion") return { ...each, ...(each.write === undefined ? {} : { write: "no" }) };
    if (!isObject(each.map)) return each;
    return { ...each, map: Object.fromEntries(Object.entries(each.map).map(([role, held]) => [role, { ...held, id: field(each.id, held.id, `databases.${each.name}.map.${role}`) }])) };
  });
  return {
    lost,
    config: {
      ...config, settings: { ...settings, push: "remind" }, notion,
      ...(config.databases === undefined ? {} : { databases }),
      ...(config.repos === undefined ? {} : { repos: config.repos.map((repo) => ({ ...repo, path: moved(repo.name) })) }),
      ...(config.factories === undefined ? {} : { factories: config.factories.map((each) => each.path === undefined ? each : { ...each, path: moved(each.id) }) }),
    },
  };
}

function agentSettings(text) {
  const { autoMemoryEnabled, permissions } = JSON.parse(text);
  return { ...(autoMemoryEnabled === undefined ? {} : { autoMemoryEnabled }), permissions: { deny: permissions?.deny ?? [] } };
}

function outsideIn(value, work, at = "") {
  if (typeof value === "string") return leadsOutside(value) && !isWithin(work, value) ? [`brain.json ${at}: ${value}`] : [];
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, each]) => outsideIn(each, work, at === "" ? key : `${at}.${key}`));
}

export function copiedFiles({ files, work, roots, backups, home, copyOf, retired, keep, fieldOf, originalIds }) {
  const brain = join(work, "brain");
  const paths = pathsOf(roots, homesOf(home));
  const backupPaths = pathsOf(backups.folders, homesOf(home));
  const noBackup = join(work, "folders", "backup");
  const apart = (text) => backups.addresses.reduce((held, address) => held.replace(addressPattern(address), () => noBackup), withPaths(withPaths(text, backupPaths, noBackup), paths, brain));
  const shipped = shippedFiles(files);
  const unpaired = new Map();
  const counts = { ids: 0, retired: 0 };
  const lost = [];
  const replacement = (path) => (id) => {
    if (retired.has(id) && !shipped.has(path)) { counts.retired += 1; return retired.get(id); }
    const pair = copyOf.get(id);
    if (pair !== undefined) { counts.ids += 1; return pair; }
    if (!keep.has(id) && !shipped.has(path)) unpaired.set(id, new Set([...unpaired.get(id) ?? [], path]));
    return undefined;
  };
  const drop = new RegExp(`^(\\s*(?:[-*] )?${ADDRESSES.drop_folder.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}).*$`, "gm");
  const written = files.map(({ path, mode, bytes }) => {
    let text = textOf(bytes);
    if (path === "brain.json") {
      const made = settingsForACopy(JSON.parse(text), join(work, "folders"), fieldOf);
      lost.push(...made.lost);
      text = `${JSON.stringify(made.config, null, 2)}\n`;
    }
    if (path === ".claude/settings.json") text = `${JSON.stringify(agentSettings(text), null, 2)}\n`;
    if (path === "AGENTS.md" || path === "CLAUDE.md") text = text.replace(drop, (_, address) => `${address} ${join(work, "folders", "drop-folder")}`);
    const changed = text === null ? bytes : Buffer.from(shipped.has(path) ? withIds(text, replacement(path)) : apart(withIds(text, replacement(path))));
    return { path: withIds(path, replacement(path)), mode, bytes: changed, shipped: shipped.has(path) };
  });
  if (unpaired.size > 0) return { unpaired, lost };
  if (lost.length > 0) throw new Refused("the brain names a field with no pair in the copy", lost);
  const twice = written.filter(({ path }, at) => written.findIndex((other) => other.path === path) !== at);
  if (twice.length > 0) throw new Refused("two files of the copy would have one name", twice.map(({ path }) => path));
  const met = new Map();
  const still = written.flatMap((file) => waysBackIn(file, { brain, roots, backups, home, originalIds, met }));
  if (still.length > 0) throw new Refused("something of the original is left, in a form this tool doesn't change", still);
  return { unpaired, written, counts };
}

function waysBackIn({ path, bytes, shipped = false }, { brain, roots, backups, home, originalIds, met }) {
  const found = [];
  const paths = pathsOf(roots, homesOf(home));
  const backupPaths = pathsOf(backups.folders, homesOf(home));
  const texts = [path, bytes.toString("latin1"), bytes.toString("utf8")];
  const link = shipped ? null : linkAnyhow(texts[2], { roots: [...roots, ...backups.folders], home, met });
  if (link !== null) found.push(`${path} leads to the original, by ${link}`);
  for (const text of texts) {
    const id = idAnyhow(text, originalIds);
    if (id !== null) found.push(`${path} has the id ${id}`);
    if (SECRET.test(text)) found.push(`${path} holds a Notion token`);
    if (shipped) continue;
    const place = pathAnyhow(text, paths);
    if (place !== null) found.push(`${path} names the original's folder, ${place}`);
    if (pathAnyhow(text, backupPaths) !== null || addressAnyhow(text, backups.addresses) !== null) found.push(`${path} names the original's backup`);
    const climb = climbsInto(text, [brain, dirname(join(brain, path))], roots);
    if (climb !== null) found.push(`${path} leads to the original's folder, by ${climb}`);
  }
  return [...new Set(found)];
}

export async function mendHashes(original, brain) {
  const before = new Map((await scanNotes(original)).notes.map((note) => [note.id, note]));
  const agreed = readAgreed(brain);
  const entries = agreed.kind === "ready" ? agreed.notes : {};
  for (const note of (await scanNotes(brain)).notes) {
    const old = before.get(note.id);
    if (old === undefined) continue;
    const [was, is] = [bodyHash(old), bodyHash(note)];
    if (was !== is && old.attributes.content_hash === was) {
      const file = join(brain, note.path);
      writeFileSync(file, readFileSync(file, "utf8").replace(was, is));
    }
    const [held, holds] = [fieldHashes(old), fieldHashes(note)];
    const entry = entries[note.id];
    for (const [field, hash] of Object.entries(entry?.agreed ?? {})) if (hash === held[field]) entry.agreed[field] = holds[field] ?? hash;
    for (const [field, reported] of Object.entries(entry?.reported ?? {})) if (reported.hash === held[field]) reported.hash = holds[field] ?? reported.hash;
  }
  if (agreed.kind === "ready") writeFileSync(join(brain, AGREED_PATH), serializeAgreed(entries));
}

const gitIn = (brain, env) => (args) => execFileSync("git", ["--no-pager", "-c", "core.fsmonitor=false", ...args], { cwd: brain, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], windowsHide: true }).trim();

export function startHistory(brain, emptySettings) {
  const env = { ...withoutGitPlaces(process.env), GIT_CONFIG_GLOBAL: emptySettings, GIT_CONFIG_NOSYSTEM: "1" };
  const git = gitIn(brain, env);
  git(["init", "-q", "-b", "main", "--template="]);
  git(["add", "-A"]);
  git(["-c", "user.name=Copy of a brain", "-c", "user.email=copy@brain.example", "-c", "gc.auto=0", "-c", "maintenance.auto=false", "commit", "-q", "--no-verify", "-m", "A copy of a brain, to rehearse on"]);
}

function programsIn(brain, git) {
  const own = join(brain, ".git");
  const infoOf = (name) => lstatSync(join(own, name), { throwIfNoEntry: false });
  if (!infoOf("")?.isDirectory()) return ["the copy has no Git folder of its own"];
  const found = [];
  const look = (name, check) => { try { check(); } catch (error) { found.push(`.git/${name} can't be read (${error.code ?? "Git refuses it"})`); } };
  for (const name of SHARED_GIT) look(name, () => {
    const info = infoOf(name);
    if (info !== undefined && !(info.isDirectory() && readdirSync(join(own, name)).length === 0)) found.push(`.git/${name}: its Git leans on another repository`);
  });
  look("config", () => {
    if (!infoOf("config")?.isFile()) return void found.push("the copy's Git has no settings file of its own");
    const names = git(["config", "--file", join(own, "config"), "--no-includes", "--name-only", "--list"]).split("\n").filter(Boolean);
    found.push(...names.filter((name) => !PLAIN_GIT.test(name)).map((name) => `the copy's Git has the setting ${name}`));
  });
  look("hooks", () => {
    const hooks = infoOf("hooks");
    if (hooks === undefined) return;
    if (!hooks.isDirectory()) return void found.push(".git/hooks isn't a folder");
    for (const name of readdirSync(join(own, "hooks"))) look(`hooks/${name}`, () => {
      if (name !== "pre-commit" || !infoOf(`hooks/${name}`).isFile() || !OWN_HOOKS.includes(readFileSync(join(own, "hooks", name), "utf8"))) found.push(`.git/hooks/${name}: Git would start it`);
    });
  });
  return found;
}

export function requireNoPrograms(brain, git, when) {
  const { files, refused } = listed(brain, [/^\.git$/]);
  const bare = files.filter(({ path }) => /\/HEAD$/i.test(path) && files.some((other) => other.path.toLowerCase() === `${dirname(path)}/config`.toLowerCase())).map(({ path }) => `${dirname(path)}: another Git repository`);
  const found = [...programsIn(brain, git), ...refused, ...bare];
  if (found.length > 0) throw new Refused(`${when}, the copy holds what can start a program, reach another place or not be checked. Never open it or run Git in it outside this tool`, found);
}

export async function requireApart({ work, record, home, env, store, git = gitIn(join(work, "brain"), withoutGitPlaces(env)) }) {
  const brain = join(work, "brain");
  if (lstatSync(work).isSymbolicLink() || !lstatSync(brain, { throwIfNoEntry: false })?.isDirectory()) throw new Refused(`${work} isn't a copy this tool made`);
  const { files, refused } = listed(brain, [/^\.git$/]);
  const inGit = existsSync(join(brain, ".git")) && lstatSync(join(brain, ".git")).isDirectory() ? listed(join(brain, ".git"), []) : { files: [], refused: [] };
  const found = [...refused, ...inGit.refused.map((each) => `.git/${each}`), ...files.filter(({ links }) => links !== 1).map(({ path }) => `${path} is one file with another name elsewhere`), ...inGit.files.filter(({ links }) => links !== 1).map(({ path }) => `.git/${path} is one file with another name elsewhere`)];
  if (found.length > 0) throw new Refused("the copy isn't apart from the rest of this computer", found);
  found.push(...programsIn(brain, git));
  const against = { brain, roots: record.roots, backups: record.backups, home, met: new Map(), originalIds: new Set(record.originals.ids) };
  const read = [...files.map(({ path }) => path), ...inGit.files.filter(({ path }) => !path.startsWith("objects/")).map(({ path }) => `.git/${path}`)].flatMap((path) => { try { return [{ path, bytes: readFileSync(join(brain, path)) }]; } catch (error) { found.push(`${path} can't be read (${error.code})`); return []; } });
  const shipped = shippedFiles(read);
  for (const file of read) found.push(...waysBackIn({ ...file, shipped: shipped.has(file.path) }, against));
  if (!read.some(({ path }) => path === "brain.json")) throw new Refused("the copy isn't apart from the original", [...found, "brain.json isn't there to check"]);
  const config = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8"));
  found.push(...outsideIn(config, work));
  if (config.notion?.token !== undefined || config.settings?.schedule?.token !== undefined) found.push("brain.json names a token of this computer's password store");
  const folder = await dropFolder(brain, home);
  if (folder !== null && !isWithin(work, folder)) found.push(`its drop folder is ${folder}, outside the copy`);
  for (const scheduled of await scheduledBrains(env, home)) if (isWithin(work, scheduled)) found.push(`this computer's schedule runs on it: ${scheduled}`);
  for (const item of [tokenItem(brain), secretItem(brain, NOTION_SECRET)]) if (await store.presence(item) === "saved") found.push(`this computer's password store has a token for it: ${item.service}, ${item.account}`);
  if (found.length > 0) throw new Refused("the copy isn't apart from the original", found);
}
