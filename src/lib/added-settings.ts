import { join } from "node:path";

import { isRecord } from "./input.ts";
import { loadSchemas } from "./schemas.ts";
import { readFileIfRegular } from "./tree-files.ts";

export interface AddedSetting { path: string; also?: Readonly<Record<string, unknown>> }
export interface SettingTakenOut { path: string; value: unknown; now?: unknown }
export interface TakenOut { config: Record<string, unknown>; settings: SettingTakenOut[] }

export const ADDED_SINCE_0_25_0: readonly AddedSetting[] = [];

export const KEPT_SETTINGS = "_back/settings.json";

interface Place { holder: Record<string, unknown>; key: string; path: string }

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const dotted = (parent: string, key: string): string => (parent === "" ? key : `${parent}.${key}`);

function placesOf(config: Record<string, unknown>, pattern: string): Place[] {
  const steps = pattern.split(/\.(?![^[]*\])/);
  let holders = [{ holder: config, path: "" }];
  for (const step of steps.slice(0, -1)) {
    const key = step.replace(/\[.*$/, "");
    const wanted = /\[(.*)\]$/.exec(step)?.[1];
    holders = holders.flatMap(({ holder, path }) => {
      const value = holder[key];
      if (wanted === undefined) return isRecord(value) ? [{ holder: value, path: dotted(path, key) }] : [];
      return (Array.isArray(value) ? value : []).filter(isRecord).filter((entry) => wanted === "" || entry.name === wanted)
        .map((entry) => ({ holder: entry, path: `${dotted(path, key)}[${String(entry.name)}]` }));
    });
  }
  const key = steps.at(-1)!;
  return holders.map(({ holder, path }) => ({ holder, key, path: dotted(path, key) }));
}

export function takeOutSettings(before: Readonly<Record<string, unknown>>, added: readonly AddedSetting[]): TakenOut {
  const config = structuredClone(before) as Record<string, unknown>;
  const settings: SettingTakenOut[] = [];
  for (const { path: declared, also } of added) {
    const [pattern, only] = declared.split("=") as [string, string?];
    for (const { holder, key, path } of placesOf(config, pattern)) {
      if (!Object.hasOwn(holder, key) || (only !== undefined && holder[key] !== only)) continue;
      settings.push({ path, value: holder[key] });
      delete holder[key];
      for (const [other, now] of Object.entries(also ?? {})) {
        if (same(holder[other], now)) continue;
        settings.push({ path: dotted(path.slice(0, -key.length - 1), other), value: holder[other] ?? null, now });
        holder[other] = now;
      }
    }
  }
  return { config, settings };
}

export function putSettingsBack(before: Readonly<Record<string, unknown>>, settings: readonly SettingTakenOut[]): Record<string, unknown> {
  let config = structuredClone(before) as Record<string, unknown>;
  for (const { path, value, now } of settings) {
    const next = structuredClone(config);
    const place = placesOf(next, path)[0];
    if (place === undefined || !same(place.holder[place.key], now)) continue;
    if (value === null) delete place.holder[place.key];
    else place.holder[place.key] = value;
    if (loadSchemas().brain(next)) config = next;
  }
  return config;
}

export function keptSettings(root: string): SettingTakenOut[] | null {
  const bytes = readFileIfRegular(join(root, KEPT_SETTINGS));
  if (bytes === null) return null;
  try {
    const kept = JSON.parse(bytes.toString("utf8")) as unknown;
    if (!isRecord(kept) || kept.format !== 1 || !Array.isArray(kept.settings)) return null;
    return kept.settings.every((entry) => isRecord(entry) && typeof entry.path === "string" && "value" in entry) ? kept.settings as SettingTakenOut[] : null;
  } catch {
    return null;
  }
}
