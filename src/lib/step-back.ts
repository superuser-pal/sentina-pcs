import { existsSync } from "node:fs";
import { join } from "node:path";

import { ADDED_SINCE_0_25_0, KEPT_SETTINGS, takeOutSettings, type AddedSetting, type SettingTakenOut } from "./added-settings.ts";
import type { Brain } from "./brain.ts";
import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { commitJournaled } from "./journal.ts";
import { readMigration } from "./migration-record.ts";
import { label, manifestDatabase, normalName, notionManifest } from "./notion-manifest.ts";
import { ownNames } from "./own-skills.ts";
import { rulesBlock } from "./product-files.ts";
import { assertPlainPath, PRODUCT_FILES, type InstalledProduct } from "./skills.ts";
import { guardPin, LOCK, parseLock, readLock, type Lock } from "./skills-pin.ts";
import { comparePrecedence } from "./skills-range.ts";
import { packageSnapshot, sha256, TREES } from "./skills-snapshot.ts";
import { listFiles, pruneEmpty, readFileIfRegular } from "./tree-files.ts";
import { gitUnreadable } from "./unreadable.ts";
import { git, gitContext } from "./upgrade-git.ts";
import { needsLines, upgradeNeeds, type NeedItem } from "./upgrade-needs.ts";
import { Workspace } from "./workspace.ts";
import { staysEnglish } from "../text/language.ts";
import { backTexts, needsTexts } from "../text/upgrade.ts";

const EARLIEST = "0.25.0-0";
const FIRST_AFTER = "0.26.0-0";
const NOTION_MIGRATION = "0036";
const LINES = "@lines";

export interface BackWait { kind: "notion_migration" | "agent_field"; what: string; do: string }
export interface StepBack {
  from: string;
  to: string;
  already: boolean;
  files: Array<{ path: string; action: "created" | "updated" | "removed" }>;
  settings: SettingTakenOut[];
  your_lines: Array<{ id: string; title: string; notion: string | null }>;
}
export interface BackInput { brain: Brain; product: InstalledProduct; home: string | undefined; now: Date; dryRun: boolean; added?: readonly AddedSetting[] }

const isBackVersion = (version: string): boolean => comparePrecedence(version, EARLIEST) >= 0 && comparePrecedence(version, FIRST_AFTER) < 0;

function notPossible(reason: "not_git" | "not_after" | "no_lock" | "never_there" | "no_rules_block", message: string): BrainError {
  return new BrainError("BACK_NOT_POSSIBLE", message, { reason });
}

interface Earlier { lock: Lock; read: (path: string) => Promise<Buffer | null> }

async function earlierVersion(root: string): Promise<Earlier | null> {
  const blob = (commit: string, path: string): Promise<Buffer | null> => git(root, ["cat-file", "blob", `${commit}:./${path}`]).then((run) => run.stdout, () => null);
  let commits: string[];
  try {
    commits = (await git(root, ["log", "--format=%H", "--diff-filter=AM", "--", LOCK])).stdout.toString("utf8").split("\n").filter(Boolean);
  } catch (error) {
    throw gitUnreadable(root, error);
  }
  for (const [index, commit] of commits.entries()) {
    const past = parseLock((await blob(commit, LOCK))?.toString("utf8") ?? "");
    if (past.kind !== "valid" || !isBackVersion(past.lock.installed_by)) continue;
    const trees = index === 0 ? [commit] : [`${commits[index - 1]!}^`, commit];
    return { lock: past.lock, read: async (path) => {
      for (const tree of trees) { const bytes = await blob(tree, path); if (bytes !== null) return bytes; }
      return null;
    } };
  }
  return null;
}

function agentFieldRenamed(config: Readonly<Record<string, unknown>>): string | null {
  const notion = isRecord(config.notion) ? config.notion : {};
  const tasks = isRecord(notion.tasks) && isRecord(notion.tasks.properties) ? notion.tasks.properties : {};
  if (typeof tasks.agent !== "string") return null;
  const field = manifestDatabase("tasks")!.properties.find((property) => property.key === "agent")!;
  const renamed = notionManifest().languages.some((language) => normalName(label(field, language)) === normalName(tasks.agent as string));
  return renamed ? tasks.agent : null;
}

async function notionWaits(root: string, config: Readonly<Record<string, unknown>>, earlier: Earlier, productRoot: string): Promise<BackWait[]> {
  const say = backTexts();
  const notion = isRecord(config.notion) ? config.notion : {};
  const record = readMigration(root, NOTION_MIGRATION);
  const version = typeof notion.template_version === "string" ? Number(notion.template_version) : 0;
  const waits: BackWait[] = [];
  if (version >= Number(NOTION_MIGRATION) || (record !== null && record.outcome !== "undone")) {
    waits.push({ kind: "notion_migration", what: say.notion_migration(NOTION_MIGRATION), do: say.notion_migration_do(join(productRoot, "notion", "migrations"), NOTION_MIGRATION) });
  }
  const field = agentFieldRenamed(config);
  const before = JSON.parse((await earlier.read("brain.json"))?.toString("utf8") ?? "{}") as Record<string, unknown>;
  if (field !== null && agentFieldRenamed(before) !== field) waits.push({ kind: "agent_field", what: say.agent_field(field), do: say.agent_field_do });
  return waits;
}

function refuseWaiting(waits: readonly BackWait[], items: readonly NeedItem[], lines: readonly string[]): void {
  if (waits.length + items.length === 0) return;
  const say = backTexts();
  const head = `${say.stopped} ${needsTexts().count(waits.length + items.length)}.`;
  throw new BrainError("UPGRADE_NEEDS_YOU", head, { items: [...waits, ...items] }, [head, ...waits.flatMap((wait) => [`  ${wait.what}`, `    ${wait.do}`]), ...lines, say.then_again].join("\n"));
}

async function restoreProductFiles(workspace: Workspace, earlier: Earlier, current: Lock): Promise<string[]> {
  const { root } = workspace;
  const say = backTexts();
  const own = ownNames(root);
  const back = earlier.lock.snapshot;
  const kept = new Set<string>();
  for (const skill of back.skills) {
    if (own.has(skill.name)) continue;
    const found = new Map<string, Buffer>();
    for (const file of skill.files) {
      const paths = TREES.map((tree) => `${tree}/${skill.name}/${file.path}`);
      for (const read of [async () => readFileIfRegular(join(root, paths[0]!)), ...paths.map((path) => () => earlier.read(path))]) {
        const bytes = await read();
        if (bytes === null || sha256(bytes) !== file.sha256) continue;
        found.set(file.path, bytes);
        break;
      }
    }
    if (found.size < skill.files.length) continue;
    for (const tree of TREES) for (const [file, bytes] of found) {
      const path = `${tree}/${skill.name}/${file}`;
      await assertPlainPath(root, path);
      kept.add(path);
      workspace.writeText(path, bytes.toString("utf8"));
    }
  }
  const removed: string[] = [];
  for (const path of PRODUCT_FILES) {
    await assertPlainPath(root, path);
    const bytes = await earlier.read(path);
    if (bytes !== null) workspace.writeText(path, bytes.toString("utf8"));
    else if (existsSync(join(root, path))) removed.push(path);
  }
  const rules = rulesBlock((await earlier.read("AGENTS.md"))?.toString("utf8") ?? "");
  const agents = readFileIfRegular(join(root, "AGENTS.md"))?.toString("utf8") ?? "";
  const now = rulesBlock(agents);
  if (rules === undefined || now === undefined) throw notPossible("no_rules_block", say.no_rules_block);
  workspace.writeText("AGENTS.md", agents.replace(now, () => rules));
  workspace.writeText(LOCK, (await earlier.read(LOCK))!.toString("utf8"));

  for (const name of new Set([...current.snapshot.skills, ...back.skills].map((skill) => skill.name))) {
    if (own.has(name)) continue;
    for (const tree of TREES) {
      await assertPlainPath(root, `${tree}/${name}`, "folder");
      for (const file of await listFiles(join(root, tree, name))) if (!kept.has(`${tree}/${name}/${file}`)) removed.push(`${tree}/${name}/${file}`);
    }
  }
  return removed.sort();
}

function forgetLines(workspace: Workspace): StepBack["your_lines"] {
  const yours: StepBack["your_lines"] = [];
  for (const note of workspace.notes) {
    const published = note.attributes.notion_published;
    if (!isRecord(published) || !Object.hasOwn(published, LINES)) continue;
    const { [LINES]: lines, ...rest } = published;
    if (isRecord(lines) && Object.values(lines).some((words) => String(words).split(" ").some((word) => word.startsWith("+")))) {
      yours.push({ id: note.id, title: String(note.attributes.title), notion: typeof note.attributes.notion === "string" ? note.attributes.notion : null });
    }
    const document = workspace.edit(note);
    document.attributes.notion_published = rest;
    workspace.save(note.path, document);
  }
  return yours;
}

export async function stepBack({ brain, product, home, now, dryRun, added = ADDED_SINCE_0_25_0 }: BackInput): Promise<StepBack> {
  const { root, config } = brain;
  const say = backTexts();
  if (comparePrecedence(product.version, FIRST_AFTER) < 0) throw notPossible("not_after", say.not_after(product.version));
  const context = await gitContext(root);
  if (context === null || context.head === null) throw notPossible("not_git", say.not_git);
  const lock = readLock(root);
  if (lock.kind !== "valid") throw notPossible("no_lock", say.no_lock(LOCK));
  const current = lock.lock;
  if (isBackVersion(current.installed_by)) return { from: product.version, to: current.installed_by, already: true, files: [], settings: [], your_lines: [] };
  guardPin(root, () => product.version);
  const earlier = await earlierVersion(root);
  if (earlier === null) throw notPossible("never_there", say.never_there);

  const pkg = packageSnapshot(product.root, product.version);
  const needs = await upgradeNeeds({ root, config, old: current, pinned: true, manifest: current.snapshot, folder: pkg.folder, templates: join(product.root, "templates/brain"), running: current.installed_by, home });
  refuseWaiting(await notionWaits(root, config, earlier, product.root), needs.items, needsLines(needs));

  const workspace = await Workspace.open(brain);
  const yourLines = forgetLines(workspace);
  const taken = takeOutSettings(config, added);
  if (taken.settings.length > 0) {
    workspace.writeText("brain.json", `${JSON.stringify(taken.config, null, 2)}\n`);
    workspace.writeText(KEPT_SETTINGS, `${JSON.stringify({ format: 1, from: product.version, to: earlier.lock.installed_by, settings: taken.settings }, null, 2)}\n`);
  }
  const remove = await restoreProductFiles(workspace, earlier, current);
  const files = [
    ...workspace.changedPaths.map((path) => ({ path, action: workspace.isNew(path) ? "created" as const : "updated" as const })),
    ...remove.map((path) => ({ path, action: "removed" as const })),
  ].sort((a, b) => (a.path < b.path ? -1 : 1));
  const { installed_by: to, snapshot } = earlier.lock;
  if (!dryRun) {
    const log = [{ op: "upgrade", id: "-", title: to, pairs: [["files", files.length], ["back_from", product.version]] as const }];
    await commitJournaled(root, workspace, log, now, staysEnglish(`upgrade: ultimate brain ${to}, skills ${snapshot.name} ${snapshot.version}`), { remove });
    const left = new Set(snapshot.skills.map((skill) => skill.name));
    for (const { name } of current.snapshot.skills) if (!left.has(name)) for (const tree of TREES) await pruneEmpty(join(root, tree, name), true);
  }
  return { from: product.version, to, already: false, files, settings: taken.settings, your_lines: yourLines };
}
