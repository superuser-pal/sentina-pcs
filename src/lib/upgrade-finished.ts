import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { KEPT_SETTINGS, keptSettingsIn, keptSettingsText, putSettingsBack, type SettingTakenOut } from "./added-settings.ts";
import { AGENT_SETTINGS, givenSignInRules, planAgentSettings, withGivenSignInRules } from "./agent-settings.ts";
import { AGREED_PATH } from "./agreed.ts";
import { isRecord } from "./input.ts";
import { LOG_HEADER, parseLogLine } from "./log.ts";
import { RUNS_IGNORE } from "./run-log.ts";
import { LOCK, parseLock, serializeLock } from "./skills-pin.ts";
import { PRODUCT_FILES } from "./skills.ts";
import { TREES, type Manifest } from "./skills-snapshot.ts";
import { readOptionalBuffer, type Change } from "./tree-files.ts";
import { headBytes, type GitContext, type Uncommitted } from "./upgrade-git.ts";
import { staysEnglish } from "../text/language.ts";

const WEEKLY_IGNORE = "_weekly/attempt.json";
const LF_ATTRIBUTE = staysEnglish("* text=auto eol=lf");
export const CLAUDE_MD = "@AGENTS.md\n";

const ending = (text: string): string => (text === "" || text.endsWith("\n") ? "" : "\n");
const holdsLine = (text: string, wanted: string): boolean => text.split(/\r?\n/).some((line) => line.trim() === wanted);

export function withIgnores(text: string | null): string {
  const before = text ?? "";
  const missing = [WEEKLY_IGNORE, RUNS_IGNORE].filter((entry) => !holdsLine(before, entry));
  return missing.length === 0 ? before : `${before}${ending(before)}${missing.map((entry) => `${entry}\n`).join("")}`;
}

export const withLineEndings = (text: string): string => (holdsLine(text, LF_ATTRIBUTE) ? text : `${LF_ATTRIBUTE}\n${text}${ending(text)}`);

function withoutRetiredKeys(databases: Record<string, unknown>): Record<string, unknown> {
  if (!("references" in databases) && !("concepts" in databases)) return databases;
  const documents = typeof databases.documents === "string" && databases.documents !== "" ? databases.documents : databases.references;
  return Object.fromEntries(Object.entries(databases).flatMap(([key, value]) => {
    if (key === "concepts" || (key === "documents" && "references" in databases)) return [];
    return [key === "references" ? ["documents", documents] : [key, value]];
  }));
}

export interface ConfigPlan { content?: string; kept?: Omit<Change, "path">; given: string[] | null; waiting: string[]; newer: string[] }

export function planConfig(text: string, setAside: readonly SettingTakenOut[] | null, settingsText: string | null, signInRules: readonly string[], version: string): ConfigPlan {
  let config = JSON.parse(text) as Record<string, unknown>;
  let changed = false;
  let kept: ConfigPlan["kept"];
  let waiting: string[] = [];
  let newer: string[] = [];
  const notion = config.notion;
  if (isRecord(notion) && isRecord(notion.databases)) {
    const databases = withoutRetiredKeys(notion.databases);
    if (databases !== notion.databases) {
      config = { ...config, notion: { ...notion, databases } };
      changed = true;
    }
  }
  if (setAside !== null) {
    const back = putSettingsBack(config, setAside);
    config = back.config;
    if (back.waiting.length === 0) kept = { action: "removed" };
    else if (back.waiting.length < setAside.length) kept = { action: "updated", content: keptSettingsText(version, "0.25.0", back.waiting) };
    if (back.waiting.length < setAside.length) changed = true;
    waiting = back.waiting.map(({ path }) => path);
    newer = back.newer;
  }
  const given = givenSignInRules(config);
  const fresh = planAgentSettings(settingsText, signInRules, given).given;
  if (fresh.length > 0) {
    config = withGivenSignInRules(config, fresh);
    changed = true;
  }
  const content = changed ? `${JSON.stringify(config, null, 2)}\n` : text;
  return { ...(content === text ? {} : { content }), ...(kept === undefined ? {} : { kept }), given, waiting, newer };
}

export interface Finishing {
  root: string;
  context: GitContext;
  entries: readonly Uncommitted[];
  planned: (path: string) => boolean;
  product: { root: string; version: string };
  skills: string;
  manifest: Manifest;
  own: ReadonlySet<string>;
  signInRules: readonly string[];
  memoryOff: boolean;
  agents: (committed: string | null) => Promise<string | undefined>;
  agreed: () => Promise<string>;
}

type Wanted = Buffer | string | null | undefined;

const isOwnLog = (committed: Buffer | null, now: Buffer, version: string): boolean => {
  const before = committed === null || committed.length === 0 ? `${LOG_HEADER}\n\n` : committed.toString("utf8");
  const text = now.toString("utf8");
  const added = text.slice(before.length);
  const line = parseLogLine(added.trimEnd());
  return text.startsWith(before) && /^[^\n]+\n$/.test(added) && line?.op === "upgrade" && line.title === version && line.pairs.back_from === undefined;
};

export async function alreadyWritten(from: Finishing): Promise<string[]> {
  const { root, context, product, manifest, own, signInRules } = from;
  const head = async (path: string): Promise<string | null> => (await headBytes(root, context, path))?.toString("utf8") ?? null;
  const shipped = (path: string): Promise<Buffer> => readFile(join(product.root, "templates/brain", path));
  const config = async (): Promise<ConfigPlan | null> => {
    const text = await head("brain.json");
    try {
      return text === null ? null : planConfig(text, keptSettingsIn(await head(KEPT_SETTINGS)), await head(AGENT_SETTINGS), signInRules, product.version);
    } catch { return null; }
  };
  const inSkill = async (path: string): Promise<Wanted> => {
    const tree = TREES.find((one) => path.startsWith(`${one}/`));
    const [name, ...rest] = tree === undefined ? [] : path.slice(tree.length + 1).split("/");
    if (name === undefined || rest.length === 0 || own.has(name)) return undefined;
    const lists = (skills: Manifest["skills"]): boolean => skills.some((skill) => skill.name === name && skill.files.some((file) => file.path === rest.join("/")));
    if (lists(manifest.skills)) return readFile(join(from.skills, name, ...rest));
    const before = parseLock(await head(LOCK) ?? "");
    return before.kind === "valid" && lists(before.lock.snapshot.skills) ? null : undefined;
  };
  const wanted = async (path: string): Promise<Wanted> => {
    if ((PRODUCT_FILES as readonly string[]).includes(path)) return shipped(path);
    switch (path) {
      case "AGENTS.md": return from.agents(await head(path));
      case "CLAUDE.md": return (await head(path)) === null ? CLAUDE_MD : undefined;
      case ".gitignore": return withIgnores(await head(path));
      case ".gitattributes": {
        const before = await head(path);
        return before === null ? readFile(join(product.root, "templates/brain/gitattributes")) : withLineEndings(before);
      }
      case "brain.json": return (await config())?.content;
      case KEPT_SETTINGS: {
        const kept = (await config())?.kept;
        return kept?.action === "removed" ? null : kept?.content;
      }
      case AGENT_SETTINGS: {
        const plan = planAgentSettings(await head(path), signInRules, (await config())?.given ?? null, from.memoryOff);
        return plan.action === "removed" ? null : plan.content;
      }
      case AGREED_PATH: return (await head(path)) === null ? from.agreed() : undefined;
      case LOCK: return serializeLock(product.version, manifest);
      default: return inSkill(path);
    }
  };
  const written: string[] = [];
  for (const { path, state } of from.entries) {
    if (state === "partly_staged" || from.planned(path)) continue;
    const now = await readOptionalBuffer(join(root, path));
    if (/^log\/\d{4}-\d{2}\.md$/.test(path)) {
      if (now !== null && isOwnLog(await headBytes(root, context, path), now, product.version)) written.push(path);
      continue;
    }
    const expected = await wanted(path);
    if (expected === undefined) continue;
    if (expected === null ? now === null : now !== null && now.equals(Buffer.from(expected as string))) written.push(path);
  }
  return written;
}
