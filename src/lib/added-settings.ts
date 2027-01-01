import { join } from "node:path";

import { isRecord } from "./input.ts";
import { loadSchemas } from "./schemas.ts";
import { readFileIfRegular } from "./tree-files.ts";

export interface AddedSetting { path: string; also?: Readonly<Record<string, unknown>> }
export interface ChangedNeighbour { path: string; value?: unknown; now?: unknown }
export interface SettingTakenOut { path: string; value: unknown; also?: ChangedNeighbour[] }
export interface TakenOut { config: Record<string, unknown>; settings: SettingTakenOut[] }
export interface PutBack { config: Record<string, unknown>; waiting: SettingTakenOut[]; newer: string[] }

export const ADDED_SINCE_0_25_0: readonly AddedSetting[] = [
  { path: "settings.notion_edits" },
  { path: "databases[].fields", also: { state: "known", map: null, never: null, check: null } },
];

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

function write(holder: Record<string, unknown>, key: string, value: unknown): void {
  if (value === undefined) delete holder[key];
  else holder[key] = value;
}

export function takeOutSettings(before: Readonly<Record<string, unknown>>, added: readonly AddedSetting[]): TakenOut {
  const config = structuredClone(before) as Record<string, unknown>;
  const settings: SettingTakenOut[] = [];
  for (const { path: declared, also } of added) {
    const [pattern, only] = declared.split("=") as [string, string?];
    for (const { holder, key, path } of placesOf(config, pattern)) {
      if (!Object.hasOwn(holder, key) || (only !== undefined && holder[key] !== only)) continue;
      const taken: SettingTakenOut = { path, value: holder[key] };
      const neighbours: ChangedNeighbour[] = [];
      delete holder[key];
      for (const [other, wanted] of Object.entries(also ?? {})) {
        const now = wanted === null ? undefined : wanted;
        const value = holder[other];
        if (same(value, now)) continue;
        neighbours.push({ path: `${path.slice(0, -key.length)}${other}`, ...(value === undefined ? {} : { value }), ...(now === undefined ? {} : { now }) });
        write(holder, other, now);
      }
      settings.push(neighbours.length === 0 ? taken : { ...taken, also: neighbours });
    }
  }
  return { config, settings };
}

function withSettings(before: Readonly<Record<string, unknown>>, settings: readonly SettingTakenOut[]): Record<string, unknown> {
  const config = structuredClone(before) as Record<string, unknown>;
  for (const { path, value, also = [] } of settings) {
    for (const change of [{ path, value }, ...also] as ChangedNeighbour[]) {
      const place = placesOf(config, change.path)[0]!;
      if (same(place.holder[place.key], change.now)) write(place.holder, place.key, change.value);
    }
  }
  return config;
}

function changedSince(config: Record<string, unknown>, { path, value, now }: ChangedNeighbour): boolean {
  const place = placesOf(config, path)[0]!;
  return !same(place.holder[place.key], now) && !same(place.holder[place.key], value);
}

export function putSettingsBack(before: Readonly<Record<string, unknown>>, settings: readonly SettingTakenOut[], accepts: (config: unknown) => boolean = (config) => loadSchemas().brain(config)): PutBack {
  const config = before as Record<string, unknown>;
  const newer = settings.filter(({ path }) => { const place = placesOf(config, path)[0]; return place !== undefined && place.holder[place.key] !== undefined; });
  const open = settings.filter((setting) => !newer.includes(setting));
  const placed = open.filter(({ path, also = [] }) => [path, ...also.map((neighbour) => neighbour.path)].every((one) => placesOf(config, one).length > 0));
  const fits = (chosen: readonly SettingTakenOut[]): boolean => accepts(withSettings(config, chosen));
  let chosen = placed;
  if (!fits(chosen)) {
    const without = placed.map((left) => placed.filter((setting) => setting !== left)).find(fits);
    chosen = without ?? placed.reduce<SettingTakenOut[]>((kept, setting) => (fits([...kept, setting]) ? [...kept, setting] : kept), []);
  }
  return { config: withSettings(config, chosen), waiting: open.filter((setting) => !chosen.includes(setting)), newer: [...newer.filter(({ path, value }) => { const place = placesOf(config, path)[0]!; return !same(place.holder[place.key], value); }).map(({ path }) => path), ...chosen.flatMap(({ also = [] }) => also.filter((one) => changedSince(config, one)).map(({ path }) => path))] };
}

export function keptSettings(root: string): SettingTakenOut[] | null {
  return keptSettingsIn(readFileIfRegular(join(root, KEPT_SETTINGS))?.toString("utf8") ?? null);
}

export function keptSettingsIn(text: string | null): SettingTakenOut[] | null {
  if (text === null) return null;
  try {
    const kept = JSON.parse(text) as unknown;
    if (!isRecord(kept) || kept.format !== 1 || !Array.isArray(kept.settings)) return null;
    const readable = (entry: unknown): boolean => isRecord(entry) && typeof entry.path === "string" && "value" in entry
      && (entry.also === undefined || (Array.isArray(entry.also) && entry.also.every((neighbour) => isRecord(neighbour) && typeof neighbour.path === "string")));
    return kept.settings.every(readable) ? kept.settings as SettingTakenOut[] : null;
  } catch {
    return null;
  }
}

export const keptSettingsText = (from: string, to: string, settings: readonly SettingTakenOut[]): string => `${JSON.stringify({ format: 1, from, to, settings }, null, 2)}\n`;
