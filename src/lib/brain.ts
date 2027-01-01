import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { resolveBrainDirectory, type ResolveBrainDirectoryOptions } from "./brain-path.ts";
import { BrainError } from "./errors.ts";
import { installedProduct } from "./skills.ts";
import { parseLock, readLock } from "./skills-pin.ts";
import { comparePrecedence } from "./skills-range.ts";
import { committedFile, lockCommits } from "./upgrade-git.ts";
import { inLanguage, languageOf } from "../text/language.ts";
import { openTexts } from "../text/upgrade.ts";

export interface Brain {
  root: string;
  config: Record<string, unknown>;
}

export async function openBrain(options: ResolveBrainDirectoryOptions = {}, allowInvalidConfig = false, needsKnownVersion = false): Promise<Brain> {
  const root = await resolveBrainDirectory(options);
  const configPath = join(root, "brain.json");

  let raw: string;
  try {
    raw = await readFile(configPath, "utf8");
  } catch {
    throw new BrainError("BRAIN_NOT_FOUND", openTexts().not_a_brain(root));
  }

  let config: unknown;
  try {
    config = JSON.parse(raw);
  } catch (error) {
    if (allowInvalidConfig) {
      await requireSupportedVersion(root, {}, needsKnownVersion);
      return { root, config: {} };
    }
    const detail = error instanceof Error ? error.message : String(error);
    throw new BrainError("BRAIN_CONFIG_INVALID", `brain.json is not valid JSON: ${detail}`);
  }
  if (typeof config !== "object" || config === null || Array.isArray(config)) {
    throw new BrainError("BRAIN_CONFIG_INVALID", "brain.json must be a JSON object");
  }

  const version = (config as Record<string, unknown>).schema_version;
  if (version !== 1) {
    throw new BrainError(
      "SCHEMA_VERSION_UNSUPPORTED",
      openTexts().schema_version(JSON.stringify(version)),
    );
  }

  const record = config as Record<string, unknown>;
  await requireSupportedVersion(root, record, needsKnownVersion);

  return { root, config: record };
}

async function requireSupportedVersion(root: string, config: Record<string, unknown>, needsKnownVersion: boolean): Promise<void> {
  if (comparePrecedence(installedProduct().version, "0.26.0-0") < 0) return;
  const installed = await recordedVersion(root);
  if (installed === null ? !needsKnownVersion : comparePrecedence(installed, "0.25.0") >= 0) return;
  const message = inLanguage(languageOf(config), () => installed === null ? openTexts().unknown_brain : openTexts().old_brain(installed));
  throw new BrainError("BRAIN_VERSION_UNSUPPORTED", message, { installed_by: installed, first_supported: "0.25.0" });
}

async function recordedVersion(root: string): Promise<string | null> {
  const pin = readLock(root);
  if (pin.kind === "valid") return pin.lock.installed_by;
  for (const commit of await lockCommits(root).catch(() => [])) {
    const past = parseLock((await committedFile(root, commit, "skills.lock.json"))?.toString("utf8") ?? "");
    if (past.kind === "valid") return past.lock.installed_by;
  }
  return null;
}
