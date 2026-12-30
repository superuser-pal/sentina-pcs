import { isRecord } from "./input.ts";
import { settingsTexts } from "../text/upgrade.ts";

export const AGENT_SETTINGS = ".claude/settings.json";

const RETIRED_PLUGIN = [["enabledPlugins", "ultimate-brain@ultimate-brain"], ["extraKnownMarketplaces", "ultimate-brain"]] as const;

type Json = Record<string, unknown>;

export interface SettingsPlan {
  action: "created" | "updated" | "removed" | "skipped" | "unchanged";
  content?: string;
  given: string[];
  problem?: string;
  memoryUnset: boolean;
}

const MEMORY_KEY = "autoMemoryEnabled";

export function shippedSignInRules(template: string): string[] {
  return (JSON.parse(template) as { permissions: { deny: string[] } }).permissions.deny;
}

export function givenSignInRules(config: unknown): string[] | null {
  if (!isRecord(config)) return null;
  const settings = config.settings === undefined ? {} : config.settings;
  if (!isRecord(settings)) return null;
  return Array.isArray(settings.sign_in_rules) ? settings.sign_in_rules.filter((rule): rule is string => typeof rule === "string") : [];
}

export function withGivenSignInRules(config: Json, rules: readonly string[]): Json {
  const settings = isRecord(config.settings) ? config.settings : {};
  return { ...config, settings: { ...settings, sign_in_rules: [...(givenSignInRules(config) ?? []), ...rules] } };
}

export function planAgentSettings(before: string | null, shipped: readonly string[], given: readonly string[] | null, turnMemoryOff = false): SettingsPlan {
  const say = settingsTexts().problem;
  const fresh = given === null ? [] : shipped.filter((rule) => !given.includes(rule));
  let value: unknown = {};
  if (before !== null) {
    try {
      value = JSON.parse(before);
    } catch {
      return { action: "skipped", given: [], problem: say.not_json, memoryUnset: false };
    }
  }
  if (!isRecord(value)) return fresh.length === 0 && !turnMemoryOff ? { action: "unchanged", given: [], memoryUnset: false } : { action: "skipped", given: [], problem: say.not_an_object, memoryUnset: false };
  const memoryUnset = !(MEMORY_KEY in value);
  const cleared = withoutRetiredPlugin(value);
  const permissions = cleared.permissions ?? {};
  if (fresh.length > 0 && !isRecord(permissions)) return { action: "skipped", given: [], problem: say.permissions, memoryUnset };
  const deny = isRecord(permissions) ? permissions.deny ?? [] : [];
  if (fresh.length > 0 && !Array.isArray(deny)) return { action: "skipped", given: [], problem: say.deny, memoryUnset };
  const added = Array.isArray(deny) ? fresh.filter((rule) => !deny.includes(rule)) : [];
  const ruled = added.length === 0 ? cleared : { ...cleared, permissions: { ...permissions, deny: [...deny as unknown[], ...added] } };
  const next = !turnMemoryOff || ruled[MEMORY_KEY] === false ? ruled : { ...ruled, [MEMORY_KEY]: false };
  if (next === value) return { action: "unchanged", given: fresh, memoryUnset };
  if (Object.keys(next).length === 0) return { action: "removed", given: fresh, memoryUnset };
  return { action: before === null ? "created" : "updated", content: `${JSON.stringify(next, null, 2)}\n`, given: fresh, memoryUnset };
}

export function settingsProblem(problem: string, given: readonly string[] | null, shipped: readonly string[]): string {
  const waiting = given !== null && shipped.some((rule) => !given.includes(rule));
  return settingsTexts().unchanged(AGENT_SETTINGS, problem, waiting);
}

function withoutRetiredPlugin(value: Json): Json {
  let next = value;
  for (const [key, retired] of RETIRED_PLUGIN) {
    const entries = next[key];
    if (!isRecord(entries) || !(retired in entries)) continue;
    const kept = Object.fromEntries(Object.entries(entries).filter(([name]) => name !== retired));
    next = Object.keys(kept).length > 0
      ? { ...next, [key]: kept }
      : Object.fromEntries(Object.entries(next).filter(([name]) => name !== key));
  }
  return next;
}
