import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import threads from "node:worker_threads";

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

class NoThread extends EventEmitter {
  constructor() {
    super();
    queueMicrotask(() => { this.emit("error", new Error("no thread")); this.emit("exit", 1); });
  }
}

class RefusedThread {
  constructor() {
    throw Object.assign(new Error("Access to this API has been restricted"), { code: "ERR_ACCESS_DENIED" });
  }
}

for (const [how, Failing] of [["ends before it reads", NoThread], ["is refused at once", RefusedThread]] as const) {
  test(`files are read all the same when a thread ${how}`, async (context) => {
    const { Worker } = threads;
    context.after(() => { threads.Worker = Worker; syncBuiltinESMExports(); });
    threads.Worker = Failing as unknown as typeof Worker;
    syncBuiltinESMExports();
    const own = import.meta.filename;
    const read = await readFiles(Array.from({ length: FILES_WORTH_READERS }, () => own));
    assert.equal(read.length, FILES_WORTH_READERS);
    assert.ok(read.every((file) => "text" in file && file.text.includes("class NoThread")));
  });
}
