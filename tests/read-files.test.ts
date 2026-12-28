import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { FILES_WORTH_READERS, readFiles } from "../src/lib/read-files.ts";

test("many files are read as a few are: in order, with accents, and with the reason one can't be read", async (context) => {
  const folder = await mkdtemp(join(tmpdir(), "brain-read-files-"));
  context.after(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const files = [["a.md", "One\n"], ["b.md", "Reunión 東京 😀\r\n"], ["c.md", ""]] as const;
  for (const [name, text] of files) await writeFile(join(folder, name), text);
  const few = [...files.map(([name]) => join(folder, name)), join(folder, "gone.md")];
  const read = await readFiles(few);
  assert.deepEqual(read.slice(0, 3), files.map(([, text]) => ({ text })));
  assert.match((read[3] as { error: string }).error, /^ENOENT: no such file or directory/);

  const times = Math.ceil(FILES_WORTH_READERS / few.length) + 1;
  const many = await readFiles(Array.from({ length: times }, () => few).flat());
  assert.deepEqual(many, Array.from({ length: times }, () => read).flat());
});
