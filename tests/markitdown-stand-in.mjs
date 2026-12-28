import { readFileSync } from "node:fs";
import { basename } from "node:path";

if (/^markitdown(?:\.exe)?$/i.test(basename(process.argv0))) {
  const mode = process.env.UB_TEST_MARKITDOWN ?? "converts";
  if (mode === "talks") {
    const talk = setInterval(() => process.stdout.write("word\n"), 100);
    setTimeout(() => clearInterval(talk), 30_000);
    await new Promise((resolve) => setTimeout(resolve, 30_000));
  }
  if (mode === "fails") process.exit(1);
  if (process.env.CLAUDE_CODE_OAUTH_TOKEN) process.stdout.write("leaked\n");
  const text = mode === "blank" ? " \n" : `# Harbour quote\r\n\r\n${readFileSync(process.argv[1], "utf8")}`;
  await new Promise((resolve) => process.stdout.write(text, resolve));
  process.exit(0);
}
