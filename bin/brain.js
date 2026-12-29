#!/usr/bin/env node
const args = process.argv.slice(2);
const search = (args[0] === "query" || args[0] === "recall") && !args.includes("--version");

process.exitCode = search
  ? await (await import("../dist/searches.js")).runSearch(args)
  : await (await import("../dist/cli.js")).runCli(args);
