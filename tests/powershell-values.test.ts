import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const skip = process.platform === "win32" ? false : "Windows PowerShell 5.1 is on Windows only";

test("in Windows PowerShell 5.1 an inner quote with a backslash reaches the program whole, and a bare one is lost (spec/setup.md §19.3)", { skip }, (context) => {
  const folder = mkdtempSync(join(tmpdir(), "powershell-"));
  context.after(() => rmSync(folder, { recursive: true, force: true }));
  const program = join(folder, "said.mjs");
  writeFileSync(program, "console.log(JSON.stringify(process.argv[2]));\n");
  const launcher = join(folder, "said.cmd");
  writeFileSync(launcher, `@"${process.execPath}" "${program}" %*\r\n`);
  const shim = join(folder, "shim.ps1");
  writeFileSync(shim, `& '${process.execPath}' '${program}' $args\r\n`);
  const values = [`'\\"es\\"'`, `'{ \\"preset\\": \\"simple\\" }'`, `'"es"'`];
  const calls = [`& '${process.execPath}' '${program}'`, `& '${launcher}'`, `& '${shim}'`];
  const script = join(folder, "ask.ps1");
  writeFileSync(script, ["$PSVersionTable.PSVersion.Major", ...calls.flatMap((call) => values.map((value) => `${call} ${value}`)), ""].join("\r\n"));
  const [version, ...answers] = execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script], { encoding: "utf8" }).trim().split(/\r?\n/);
  assert.equal(version, "5");
  const expected = ['"es"', '{ "preset": "simple" }', "es"];
  assert.deepEqual(answers.map((answer) => JSON.parse(answer)), calls.flatMap(() => expected));
});
