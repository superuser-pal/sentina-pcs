import { repositoryAddress } from "../lib/product-name.ts";

export function releasePage(productRoot: string, version: string): string {
  return `${repositoryAddress(productRoot)}/releases/tag/v${version}`;
}
