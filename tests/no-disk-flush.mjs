import { open } from "node:fs/promises";

const handle = await open(new URL(import.meta.url));
Object.getPrototypeOf(handle).sync = async () => undefined;
await handle.close();
