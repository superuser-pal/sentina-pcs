import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, test } from "node:test";

import { EXCLUDED, removeTemplate, World, type Step, type StepKind } from "./edits-world.ts";
import { goneBack } from "./step-back-cuts.ts";
import { published0250 } from "./two-versions.ts";

const [SUMMARY, BUDGET] = [0, 1];
const UNDONE: ReadonlyArray<readonly [StepKind, number, number]> = [["pull", SUMMARY, 4], ["switch", SUMMARY, 0], ["pull", SUMMARY, 4], ["type", BUDGET, 1], ["pull", SUMMARY, 1], ["undo", SUMMARY, 1]];
const sha = (digit: string): string => `sha256:${digit.repeat(64)}`;
const OVERVIEW = { as_of: "2026-12-09T09:30:00Z", by: "session", sha256: sha("a"), folder: sha("b"), tasks: sha("c") };

after(removeTemplate);

test("0.25.0 hides an undone value once its source is excluded, and reads the record of an Overview that the program wrote", async () => {
  const world = await World.make({ skill: "as_told", trip: { language: "en" } });
  try {
    for (const [id, [kind, cell, pick]] of UNDONE.entries()) await world.take({ id, kind, cell, pick } satisfies Step);
    await mkdir(join(world.folder, "acme-api"));
    const path = join(world.dir, "brain.json");
    const config = JSON.parse(await readFile(path, "utf8"));
    const factory = { id: "fac-4h7k2m9q", name: "acme-api", path: join(world.folder, "acme-api"), area: "area-2m7c4h8n", notion: "39d00000-0000-4000-8000-0000000000f1", published: { Name: "acme-api", "@lines": { Overview: "0123456789ab -ba9876543210" }, "@content": OVERVIEW.sha256 }, overview: OVERVIEW };
    await writeFile(path, JSON.stringify({ ...config, modules: { ...config.modules, factories: true }, factories: [factory] }, null, 2));
    await world.trip!.saves();
    await goneBack(world);
    const older = await published0250();
    const ok = async (...args: string[]) => {
      const ended = await older.run([...args, "--brain", world.dir, "--now", world.now()], world.folder);
      assert.equal(ended.code, 0, ended.stdout);
      return ended.json.data;
    };
    const project = /^id: (\S+)/m.exec(await readFile(join(world.dir, "projects/acme-website/project.md"), "utf8"))![1]!;
    const sends = async () => JSON.stringify((await ok("sync", "render", "--ids", project, "--preview")).items);
    assert.equal((await ok("factory", "list")).factories[0].overview.as_of, OVERVIEW.as_of);
    assert.match(await sends(), /80000 EUR/);
    await mkdir(join(world.dir, "_suppressions"), { recursive: true });
    await writeFile(join(world.dir, "_suppressions", `${EXCLUDED}.json`), JSON.stringify({ input: EXCLUDED, records: [{ version: 2, passages: [{ extract_of: EXCLUDED, transcript_hash: "a".repeat(64), n: 2 }], full_copies: [], status: "active" }] }));
    assert.doesNotMatch(await sends(), /80000 EUR/);
  } finally { await world.remove(); }
});
