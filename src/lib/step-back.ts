import { existsSync } from "node:fs";
import { join } from "node:path";

import { ADDED_SINCE_0_25_0, KEPT_SETTINGS, keptSettings, keptSettingsText, takeOutSettings, type AddedSetting, type SettingTakenOut } from "./added-settings.ts";
import type { Brain } from "./brain.ts";
import { BrainError } from "./errors.ts";
import { factoriesOf, factoriesOn } from "./factories.ts";
import { OVERVIEW, overviewLines } from "./factory-overview.ts";
import { isRecord } from "./input.ts";
import { commitJournaled } from "./journal.ts";
import { readMigration } from "./migration-record.ts";
import { pendingCorrections } from "./notion-corrections.ts";
import { isTaskWrite, openWriteRecord, type OpenWrite } from "./notion-write.ts";
import type { Note } from "./notes.ts";
import { label, manifestDatabase, normalName, notionManifest } from "./notion-manifest.ts";
import { contextFor, requireSuppressions } from "./suppressions.ts";
import { foldersNamed, ownNames, SKILL_FILE } from "./own-skills.ts";
import { holds } from "./own-skills-write.ts";
import { rulesBlock } from "./product-files.ts";
import { loggedTitle, nameOf } from "./proposal-read.ts";
import { assertPlainPath, PRODUCT_FILES, type InstalledProduct } from "./skills.ts";
import { guardPin, LOCK, parseLock, readLock, type Lock } from "./skills-pin.ts";
import { comparePrecedence } from "./skills-range.ts";
import { byteOrder, packageSnapshot, sha256, TREES } from "./skills-snapshot.ts";
import { readTakenIn, TAKEN_IN_PATH, withEdits } from "./taken-in.ts";
import { isNoise, listFiles, pruneEmpty, readFileIfRegular } from "./tree-files.ts";
import { committedFile, gitContext, lockCommits } from "./upgrade-git.ts";
import { needsLines, upgradeNeeds, type NeedItem } from "./upgrade-needs.ts";
import { baselineBefore026, heldWithNoPage, oldTextInNotion, rowToWrite, weeklyRowName } from "./sync.ts";
import { editsStillIn, type EditsReply } from "./taken-edits.ts";
import { isoWeek, localDate, readState } from "./weekly-state.ts";
import { Workspace } from "./workspace.ts";
import { staysEnglish } from "../text/language.ts";
import { backTexts, needsTexts } from "../text/upgrade.ts";

const EARLIEST = "0.25.0-0";
const FIRST_AFTER = "0.26.0-0";
const NOTION_MIGRATION = "0036";
const LINES = "@lines";
const CARRIED = "@carried";

export interface BackWait { kind: "notion_migration" | "agent_field" | "fact_deletion" | "kept_settings" | "name_taken" | "added_file"; what: string; do: string; skill?: string; paths?: string[] }
export interface Named {
  weekly_rows: Array<{ id: string; week: string; title: string; notion: string; at: "next_publish" | "next_change" }>;
  edits_in: EditsReply[];
  held_links: Array<{ id: string; title: string; notion: string | null; property: string; waits_for: Array<{ id: string; title: string }> }>;
  unsure_pages: Array<{ id: string; title: string }>;
  overviews: Array<{ id: string; name: string; notion: string; typed: "yes" | "maybe" }>;
}
export interface StepBack extends Named {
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
  const commits = await lockCommits(root);
  for (const [index, commit] of commits.entries()) {
    const past = parseLock((await committedFile(root, commit, LOCK))?.toString("utf8") ?? "");
    if (past.kind !== "valid" || !isBackVersion(past.lock.installed_by)) continue;
    const trees = index === 0 ? [commit] : [`${commits[index - 1]!}^`, commit];
    return { lock: past.lock, read: async (path) => {
      for (const tree of trees) { const bytes = await committedFile(root, tree, path); if (bytes !== null) return bytes; }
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
    waits.push({ kind: "notion_migration", what: say.notion_migration(NOTION_MIGRATION), do: (record === null ? say.notion_no_record_do : say.notion_migration_do)(join(productRoot, "notion", "migrations"), NOTION_MIGRATION) });
  }
  const field = agentFieldRenamed(config);
  const before = JSON.parse((await earlier.read("brain.json"))?.toString("utf8") ?? "{}") as Record<string, unknown>;
  if (field !== null && agentFieldRenamed(before) !== field) waits.push({ kind: "agent_field", what: say.agent_field(field), do: say.agent_field_do });
  return waits;
}

function deletionsWaiting(workspace: Workspace): BackWait[] {
  const say = backTexts();
  const agreed = workspace.notes.filter(({ type, attributes }) => type === "proposal" && attributes.kind === "notion_correction" && attributes.status === "approved");
  const deletes = ({ attributes }: Note): boolean => attributes.after === null && String(attributes.field).startsWith("facts.");
  return [
    ...[...pendingCorrections(workspace).values()].filter(deletes).map((proposal): BackWait => ({ kind: "fact_deletion", what: say.fact_deletion(loggedTitle(proposal, workspace)), do: say.fact_deletion_do })),
    ...agreed.filter(deletes).map((proposal): BackWait => ({ kind: "fact_deletion", what: say.fact_deletion_agreed(loggedTitle(proposal, workspace)), do: say.fact_deletion_agreed_do })),
  ];
}

async function underOldNames(root: string, earlier: Earlier, current: Lock): Promise<BackWait[]> {
  const say = backTexts();
  const own = ownNames(root);
  const pinned = new Set(current.snapshot.skills.map((skill) => skill.name));
  const waits: BackWait[] = [];
  for (const { name, files } of earlier.lock.snapshot.skills) {
    if (own.has(name) || pinned.has(name)) continue;
    const skills: string[] = [];
    const added: string[] = [];
    for (const tree of TREES) {
      await assertPlainPath(root, `${tree}/${name}`, "folder");
      for (const folder of foldersNamed(root, tree, name)) if (folder !== name && !pinned.has(folder)) skills.push(`${tree}/${folder}/${SKILL_FILE}`);
      const yours = (await listFiles(join(root, tree, name))).filter((path) => {
        const bytes = readFileIfRegular(join(root, tree, name, path));
        return !isNoise(path) && !files.some((file) => file.path === path && bytes !== null && holds(bytes, file.sha256));
      });
      (yours.includes(SKILL_FILE) ? skills : added).push(...yours.map((path) => `${tree}/${name}/${path}`));
    }
    if (skills.length > 0) waits.push({ kind: "name_taken", skill: name, paths: skills.sort(byteOrder), what: say.old_name(name, skills.join(", ")), do: say.old_name_do });
    if (added.length > 0) waits.push({ kind: "added_file", skill: name, paths: added.sort(byteOrder), what: say.old_folder(name, added.join(", ")), do: say.old_folder_do });
  }
  return waits;
}

export function namedLines({ weekly_rows: rows, edits_in: edits, held_links: held, unsure_pages: unsure, overviews }: Named): string[] {
  const say = backTexts();
  const named = (typed: "yes" | "maybe"): string => overviews.filter((one) => one.typed === typed).map(({ name }) => name).join(", ");
  return [
    ...(edits.length === 0 ? [] : [say.edits_in(edits.map(({ text }) => text).join("\n"))]),
    ...(held.length === 0 ? [] : [say.held_links(held.map(({ title, property, waits_for }) => say.held_link(title, property, waits_for.map((one) => one.title).join(", "))).join("\n"))]),
    ...(unsure.length === 0 ? [] : [say.unsure_pages(unsure.map(({ title }) => title).join(", "))]),
    ...(named("yes") === "" ? [] : [say.overviews(named("yes"))]),
    ...(named("maybe") === "" ? [] : [say.overviews_maybe(named("maybe"))]),
    ...(rows.length === 0 ? [] : [say.weekly_rows(rows.map(({ title }) => title).join(", "))]),
  ];
}

function refuseWaiting(waits: readonly BackWait[], items: readonly NeedItem[], lines: readonly string[], named: Named): void {
  if (waits.length + items.length === 0) return;
  const say = backTexts();
  const head = `${say.stopped} ${needsTexts().count(waits.length + items.length)}.`;
  throw new BrainError("UPGRADE_NEEDS_YOU", head, { items: [...waits, ...items], ...named }, [head, ...waits.flatMap((wait) => [`  ${wait.what}`, `    ${wait.do}`]), ...lines, ...namedLines(named), say.then_again].join("\n"));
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
      for (const file of await listFiles(join(root, tree, name))) if (!isNoise(file) && !kept.has(`${tree}/${name}/${file}`)) removed.push(`${tree}/${name}/${file}`);
    }
  }
  return removed.sort();
}

function sendNothingOver(workspace: Workspace): void {
  const baselines = workspace.notes.map((note) => [note, baselineBefore026(workspace, note)] as const);
  for (const [note, baseline] of baselines) if (baseline !== null) {
    const document = workspace.edit(note);
    document.attributes.notion_published = baseline;
    workspace.save(note.path, document);
  }
}

function titlesIn(workspace: Workspace): (note: Note) => string {
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  return (note) => nameOf(note, context);
}

function linksHeldWithNoPage(workspace: Workspace): Named["held_links"] {
  const title = titlesIn(workspace);
  return workspace.notes.flatMap((note) => {
    const waiting = heldWithNoPage(workspace, note);
    return [...new Set(waiting.map(({ property }) => property))].map((property) => ({
      id: note.id, title: title(note), notion: typeof note.attributes.notion === "string" ? note.attributes.notion : null, property,
      waits_for: waiting.filter((link) => link.property === property).map(({ id }) => ({ id, title: title(workspace.get(id)!) })),
    }));
  });
}

async function unlinkedTexts(workspace: Workspace, now: Date): Promise<Array<{ note: Note; made: OpenWrite }>> {
  const creates = (await openWriteRecord(workspace.root, () => now)).all().filter((entry) => !isTaskWrite(entry) && (entry.sending ?? entry.last).action === "create" && (entry.sending ?? entry.last).database === "documents" && entry.event !== "not-made");
  const lastOf = new Map(creates.map((made) => [made.note, made]));
  return [...lastOf].flatMap(([id, made]) => { const note = workspace.get(id); return note === undefined || typeof note.attributes.notion === "string" || made.event === "refused" ? [] : [{ note, made }]; });
}

function linkMadePages(workspace: Workspace, unlinked: ReadonlyArray<{ note: Note; made: OpenWrite }>): void {
  for (const { note, made } of unlinked) if (made.page_id !== null) {
    const document = workspace.edit(note);
    document.attributes.notion = made.page_id;
    workspace.save(note.path, document);
  }
}

const stillOut = ({ made }: { made: OpenWrite }): boolean => made.page_id === null && (made.event === "sending" || made.event === "unknown");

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
    document.attributes.notion_published = note.attributes.view_kind === "weekly_review" ? { ...rest, [CARRIED]: rest[CARRIED] ?? "" } : rest;
    workspace.save(note.path, document);
  }
  return yours;
}

function overviewsWithYours(config: Record<string, unknown>): Named["overviews"] {
  if (!factoriesOn(config)) return [];
  return factoriesOf(config).flatMap((entry): Named["overviews"] => {
    if (entry.archived === true || entry.notion === undefined || entry.overview === undefined) return [];
    const lines = overviewLines(entry)[OVERVIEW];
    if (lines !== undefined && !lines.split(" ").some((word) => word.startsWith("+"))) return [];
    return [{ id: entry.id, name: entry.name, notion: entry.notion, typed: lines === undefined ? "maybe" : "yes" }];
  });
}

function rowsWrittenWhole(workspace: Workspace, now: Date): StepBack["weekly_rows"] {
  const current = isoWeek(localDate(now));
  const excluded = new Set(oldTextInNotion(workspace).map(({ id }) => id));
  return Object.entries(readState(workspace.root)?.weeks ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([week, entry]) => {
    const report = workspace.get(entry.report);
    const page = report?.attributes.notion;
    if (report === undefined || typeof page !== "string") return [];
    const row = rowToWrite(workspace, report);
    if (row === "none") return [];
    const due = row === "whole" ? excluded.has(report.id) : !row.same;
    const waits = Object.entries(entry.row ?? {}).some(([label, { proposal }]) => !label.startsWith("U") && workspace.get(proposal)?.attributes.status === "pending");
    if (!due && week !== current && ((entry.carried_to ?? null) !== null || !waits)) return [];
    return [{ id: report.id, week, title: weeklyRowName(report), notion: page, at: due ? "next_publish" as const : "next_change" as const }];
  });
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
  const wasBack = isBackVersion(current.installed_by);
  if (!wasBack) guardPin(root, () => product.version);
  const earlier = await earlierVersion(root);
  if (earlier === null) throw notPossible("never_there", say.never_there);

  const waits = await notionWaits(root, config, earlier, product.root);
  const workspace = await Workspace.open(brain);
  waits.push(...deletionsWaiting(workspace));
  const stillKept = keptSettings(root);
  if (stillKept === null && existsSync(join(root, KEPT_SETTINGS))) waits.push({ kind: "kept_settings", what: say.kept_settings(KEPT_SETTINGS), do: say.kept_settings_do });
  const pkg = packageSnapshot(product.root, product.version);
  const needs = wasBack ? null : await upgradeNeeds({ root, config, old: current, pinned: true, manifest: current.snapshot, folder: pkg.folder, templates: join(product.root, "templates/brain"), running: current.installed_by, home });
  if (!wasBack) waits.push(...await underOldNames(root, earlier, current));
  const unlinked = await unlinkedTexts(workspace, now);
  const named: Named = { weekly_rows: rowsWrittenWhole(workspace, now), edits_in: editsStillIn(workspace), held_links: linksHeldWithNoPage(workspace), unsure_pages: unlinked.filter(stillOut).map(({ note }) => ({ id: note.id, title: titlesIn(workspace)(note) })), overviews: overviewsWithYours(config) };
  refuseWaiting(waits, needs?.items ?? [], needs === null ? [] : needsLines(needs), named);

  linkMadePages(workspace, unlinked);
  sendNothingOver(workspace);
  const yourLines = forgetLines(workspace);
  const taken = takeOutSettings(config, added);
  if (taken.settings.length > 0) {
    workspace.writeText("brain.json", `${JSON.stringify(taken.config, null, 2)}\n`);
    const asksAgain = withEdits(readTakenIn(root), [], undefined);
    if (asksAgain !== null) workspace.writeText(TAKEN_IN_PATH, asksAgain);
    const taking = new Set(taken.settings.map(({ path }) => path));
    workspace.writeText(KEPT_SETTINGS, keptSettingsText(product.version, earlier.lock.installed_by, [...(stillKept ?? []).filter(({ path }) => !taking.has(path)), ...taken.settings]));
  }
  const remove = wasBack ? [] : await restoreProductFiles(workspace, earlier, current);
  const files = [
    ...workspace.changedPaths.map((path) => ({ path, action: workspace.isNew(path) ? "created" as const : "updated" as const })),
    ...remove.map((path) => ({ path, action: "removed" as const })),
  ].sort((a, b) => (a.path < b.path ? -1 : 1));
  const { installed_by: to, snapshot } = earlier.lock;
  const already = wasBack && files.length === 0;
  if (!dryRun && !already) {
    const log = [{ op: "upgrade", id: "-", title: to, pairs: [["files", files.length], ["back_from", product.version]] as const }];
    await commitJournaled(root, workspace, log, now, staysEnglish(`upgrade: ultimate brain ${to}, skills ${snapshot.name} ${snapshot.version}`), { remove });
    const left = new Set(snapshot.skills.map((skill) => skill.name));
    for (const { name } of current.snapshot.skills) if (!left.has(name)) for (const tree of TREES) await pruneEmpty(join(root, tree, name), true);
  }
  return { from: product.version, to, already, files, settings: taken.settings, your_lines: yourLines, ...named };
}
