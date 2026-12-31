import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

const script = resolve(import.meta.dirname, "..", "scripts", "test-package.mjs");
const CLEAN_UP_FAILS = `
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
fs.rm = async (path, options) => { throw new Error("made-up ENOTEMPTY, " + options.maxRetries + " retries"); };
syncBuiltinESMExports();
`;

test("a clean-up that fails is told beside the package check's own error, never instead of it (CC-807)", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "ub-test-package-"));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const noPrograms = join(folder, "no programs");
  mkdirSync(noPrograms);
  const preload = join(folder, "clean-up-fails.mjs");
  writeFileSync(preload, CLEAN_UP_FAILS);
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^PATH$/i.test(name)));
  const env = { ...inherited, PATH: noPrograms, TMPDIR: folder, TEMP: folder, TMP: folder };
  const { status, stderr } = spawnSync(process.execPath, ["--import", pathToFileURL(preload).href, script, "0.0.1"], { env, encoding: "utf8" });
  assert.equal(status, 1, stderr);
  assert.match(stderr, /spawn npm ENOENT|Command failed: npm pack/);
  assert.match(stderr, /^The clean-up left .*ultimate-brain-package-\w+: made-up ENOTEMPTY, 10 retries$/m);
});
