import { readFileSync } from "node:fs";

export const NAMES = JSON.parse(readFileSync(new URL("./product-name.json", import.meta.url), "utf8"));
export const OLD_PACKAGE = "ultimate-brain";
export const LAST_OLD_VERSION = "0.24.0";
export const LAST_VERSION = "0.25.0";

export const packageOf = (version) => (/^0\.(?:1?\d|2[0-4])(?!\d)/.test(version) ? OLD_PACKAGE : NAMES.package);
