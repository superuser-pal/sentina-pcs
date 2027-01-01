import { fileURLToPath } from "node:url";

import { WEB_TOOLS } from "../e2e/lib/connectors.mjs";
import { listed, serve, TOOLS } from "../e2e/lib/notion-mcp.mjs";

const SERVERS = { notion: listed(TOOLS, (tool) => `Notion | ${tool.description}`), web: listed(WEB_TOOLS, (tool) => tool.description) };
const nothingFound = async () => ({ object: "list", results: [], has_more: false });

export const madeUpServers = () => Object.fromEntries(Object.keys(SERVERS).map((name) => [name, { command: process.execPath, args: [fileURLToPath(import.meta.url), name], env: {} }]));

if (process.argv[1] === fileURLToPath(import.meta.url)) serve({ name: process.argv[2], list: SERVERS[process.argv[2]], tools: { call: nothingFound } });
