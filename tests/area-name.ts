import { OLD_PACKAGE, PACKAGE } from "../src/lib/product-name.ts";

const { AREAS, FINISHED } = await import(new URL("../scripts/old-name-list.mjs", import.meta.url).href) as { AREAS: Array<{ name: string }>; FINISHED: string[] };
const { NAMES } = await import(new URL("../scripts/product-name.mjs", import.meta.url).href) as { NAMES: { repository: string } };
const { areaOf } = await import(new URL("../scripts/old-name.mjs", import.meta.url).href) as { areaOf(path: string, areas: Array<{ name: string }>): { name: string } | undefined };

const finished = (path: string) => FINISHED.includes(areaOf(path, AREAS)?.name ?? "");
export const packageNamedIn = (path: string): string => finished(path) ? PACKAGE : OLD_PACKAGE;
export const REPOSITORY_LINK = `https://github.com/${NAMES.repository}`;
