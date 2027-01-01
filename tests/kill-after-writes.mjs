import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";

const last = Number(process.env.KILL_AFTER_WRITES);
let writes = 0;
const inTheBrain = (path) => /[\\/](?:areas|goals|projects|knowledge|log|_assistant|_tasks|_workflows)[\\/]|brain\.json$|index\.md$/.test(String(path));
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
