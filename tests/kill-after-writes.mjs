import fs from "node:fs/promises";
import { writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";

import "./no-disk-flush.mjs";

const last = Number(process.env.KILL_AFTER_WRITES);
let writes = 0;
const everyFile = process.env.KILL_COUNTS === "every-file" ? /[\\/](?:_proposals|_runs)[\\/]/ : null;
const whole = process.env.KILL_COUNTS === "the-whole-brain" ? process.env.KILL_IN : null;
const inTheBrain = (path) => whole !== null ? String(path).startsWith(whole) : everyFile?.test(String(path)) === true || /[\\/](?:areas|goals|projects|knowledge|log|_assistant|_tasks|_workflows)[\\/]|brain\.json$|index\.md$/.test(String(path));
for (const [name, at] of [["rename", 1], ["link", 1], ["unlink", 0], ["rm", 0], ["appendFile", 0]]) {
  const real = fs[name];
  fs[name] = async (...args) => {
    const done = await real(...args);
    const path = String(args[at]);
    if (inTheBrain(path) && !path.endsWith(".tmp") && (writes += 1) === last) process.kill(process.pid, "SIGKILL");
    return done;
  };
}
syncBuiltinESMExports();
if (process.env.KILL_COUNT_TO) process.on("exit", () => writeFileSync(process.env.KILL_COUNT_TO, String(writes)));
