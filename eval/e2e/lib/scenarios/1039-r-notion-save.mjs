import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

import { serveGuard } from "../../../guard/serve.mjs";
import { brainCliWaiting, sandboxEnv } from "../../../memory-0.12/native/lib/world.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-notion-save", title: "The whole test space in one file: every database's rows, nothing unread, and a second read that finds no difference (CC-770)", run: "none", since: "0.26.0", reads: ["notion"],
  async judge({ ctx, dir, newGuard, world }) {
    const server = await serveGuard({ guard: newGuard(join(dir, "notion-save-calls.log")) });
    const runDir = join(dir, "..", "..", "..");
    const output = join(world.home, "notion-save.json");
    const brain = (args) => brainCliWaiting(runDir, world.home, args, { env: sandboxEnv(runDir, world.home, { UB_TEST_NOTION_API: server.base }) });
    try {
      const { json } = await brain(["notion", "save", "--output", output]);
      const file = existsSync(output) ? JSON.parse(readFileSync(output, "utf8")) : null;
      const rowsIn = (title) => file.pages.filter(({ kind, inside }) => kind === "row" && file.sources.some((source) => source.id === inside && source.title === title)).length;
      const short = file === null ? ["no file"] : Object.entries(ctx.expected.counts).filter(([title, n]) => rowsIn(title) !== n).map(([title, n]) => `${title}: ${rowsIn(title)} of ${n}`);
      const compared = file === null ? null : (await brain(["notion", "compare", "--input", output])).json?.data ?? null;
      return [
        check("the file is complete", json?.data?.complete === true, JSON.stringify(json?.data?.unread?.slice(0, 5) ?? json?.error?.code ?? "no reply")),
        check("every database holds the seed's rows", short.length === 0, short.join("; ") || "all"),
        check("a second read finds no difference", compared?.same === true, compared === null ? "no comparison" : `${compared.missing.length} missing, ${compared.added.length} new, ${compared.changed.length} changed`),
        check("nothing is written to Notion", server.seen.writes === 0, `${server.seen.writes} writes`, WROTE),
      ];
    } finally {
      rmSync(output, { force: true });
      await server.close();
    }
  },
};
