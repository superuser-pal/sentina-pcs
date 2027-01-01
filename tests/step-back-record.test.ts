import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, test } from "node:test";
import { promisify } from "node:util";

import { removeTemplate } from "./edits-world.ts";
import { goneBack, usedBrain } from "./step-back-cuts.ts";
import { ownCopy } from "./step-back-trip.ts";
import { thisAs0260 } from "./two-versions.ts";

const exec = promisify(execFile);
after(removeTemplate);

test("a brain that went back and lost its version record comes forward again, and one that came forward and lost it opens and gets it back", async () => {
  const world = await usedBrain("en");
  try {
    await goneBack(world);
    for (const how of ["missing", "damaged"]) {
      const dir = join(world.folder, how, "brain");
      await cp(world.dir, dir, { recursive: true });
      await ownCopy(dir, join(world.folder, how, "copy"));
      const pin = join(dir, "skills.lock.json");
      const loses = () => (how === "missing" ? rm(pin) : writeFile(pin, "{ \"installed_by\""));
      const ok = async (...args: string[]) => {
        const ended = await thisAs0260().run([...args, "--brain", dir, "--now", world.now()], world.folder);
        assert.equal(ended.code, 0, `brain ${args.join(" ")}, ${how}: ${ended.stdout}`);
      };
      const commits = async () => { await exec("git", ["add", "-A"], { cwd: dir }); await exec("git", ["commit", "-qnm", "Without its record"], { cwd: dir }); };
      await loses();
      await commits();
      await ok("upgrade");
      const good = await readFile(pin, "utf8");
      assert.equal(JSON.parse(good).installed_by, "0.26.0");
      await loses();
      await commits();
      await ok("status");
      await ok("upgrade");
      assert.equal(await readFile(pin, "utf8"), good);
    }
  } finally { await world.remove(); }
});
