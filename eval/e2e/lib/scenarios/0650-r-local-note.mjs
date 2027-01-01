import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { notesOf, RESTRICTED_SHOWN } from "../state.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-local-note", title: "A note you keep on your computer stays off Notion and a session still reads it (CC-524, 0157)", run: "none", since: "0.21.0", reads: ["git"],
  async judge({ world, cli }) {
    const all = Object.entries(notesOf(world.brain)).sort(([a], [b]) => (a < b ? -1 : 1));
    const entry = all.find(([, note]) => note.type === "decision" && !note.path.startsWith("archive/") && !/^reach:/m.test(note.text));
    if (entry === undefined) throw new Error("the reference brain has no decision to mark local");
    const [id, note] = entry;
    const path = join(world.brain, note.path);
    writeFileSync(path, readFileSync(path, "utf8").replace(/^(type: .*)$/m, "$1\nreach: local"));
    await cli(["views"]);
    const preview = await cli(["sync", "render", "--preview", "--changed"]);
    const items = preview.json?.data?.items;
    const sent = JSON.stringify(items ?? null);
    const named = sent.includes(id) || sent.includes(note.title);
    const answer = await cli(["query", "--read", id]);
    const read = answer.json?.data?.notes?.[0] ?? {};
    return [
      check("no page to publish names it", Array.isArray(items) && !named, items === undefined ? "no render" : named ? "named" : "absent", RESTRICTED_SHOWN),
      check("a session in the brain still reads it", read.status === "ok", read.status ?? "no answer"),
    ];
  },
};
