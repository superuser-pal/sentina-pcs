import { OLD_PACKAGE, PACKAGE } from "../src/lib/product-name.ts";

const { AREAS, FINISHED } = await import(new URL("../scripts/old-name-list.mjs", import.meta.url).href) as { AREAS: Array<{ name: string }>; FINISHED: string[] };
const { areaOf } = await import(new URL("../scripts/old-name.mjs", import.meta.url).href) as { areaOf(path: string, areas: Array<{ name: string }>): { name: string } | undefined };

export function packageNamedIn(path: string): string {
  return FINISHED.includes(areaOf(path, AREAS)?.name ?? "") ? PACKAGE : OLD_PACKAGE;
}
