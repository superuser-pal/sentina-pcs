import { readFileSync, writeFileSync } from "node:fs";

const file = process.env.FAKE_GH_STATE;
const state = JSON.parse(readFileSync(file, "utf8"));
const args = process.argv.slice(2);
state.calls.push(args.filter((arg) => !arg.includes("\n")).join(" "));
writeFileSync(file, JSON.stringify(state));

if (args[0] === "repo" && args[1] === "view") process.stdout.write(state.product);
else if (args[0] === "api" && args[1]?.startsWith(`repos/${state.product}/actions/runs`)) process.stdout.write(state.ci);
else {
  process.stderr.write("Only the product repository is reachable.\n");
  process.exitCode = 1;
}
