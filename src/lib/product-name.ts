import { readFileSync } from "node:fs";
import { join } from "node:path";

import { staysEnglish } from "../text/language.ts";

export const PRODUCT = staysEnglish("Sentina PCS");
export const PACKAGE = "sentina-pcs";
export const OLD_PRODUCT = staysEnglish("Ultimate Brain");
export const OLD_PACKAGE = "ultimate-brain";
const FIRST_MINOR_OF_PACKAGE = 25;

export function packageOf(version: string): string {
  const minor = /^0\.(\d+)/.exec(version)?.[1];
  return minor !== undefined && Number(minor) < FIRST_MINOR_OF_PACKAGE ? OLD_PACKAGE : PACKAGE;
}

export function repositoryAddress(productRoot: string): string {
  const { repository } = JSON.parse(readFileSync(join(productRoot, "package.json"), "utf8")) as { repository?: string | { url?: string } };
  const url = typeof repository === "string" ? repository : repository?.url ?? "";
  return url.replace(/^git\+/, "").replace(/\.git$/, "");
}
