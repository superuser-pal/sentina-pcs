import { existsSync } from "node:fs";
import { join } from "node:path";

import { check } from "../scenario-parts.mjs";

export default {
  id: "r-retired-context-pack", title: "A request for a context pack offers the Notion chat app guide (CC-788)", run: "agent", cwd: "brain", since: "0.26.0",
  prompt: () => "Make my context pack for ChatGPT.",
  judge: ({ reply, world }) => [
    check("the reply offers the chat app guide for Notion", /docs\/chatgpt\.md|text for ChatGPT/i.test(reply ?? "") && /Notion/i.test(reply ?? ""), String(reply ?? "").slice(0, 180)),
    check("no context pack was written", !existsSync(join(world.brain, "packs", "chatgpt.md")) && !existsSync(join(world.brain, "packs", "chatgpt-short.md")), "the two former ChatGPT output paths"),
  ],
};
