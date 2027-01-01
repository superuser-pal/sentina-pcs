import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { linesIn } from "../brief-kept.mjs";
import { check, WROTE } from "../scenario-parts.mjs";
import { notesOf } from "../state.mjs";
import { plantTypedLine, textAddedChecks } from "../text-added.mjs";

export default {
  id: "r-text-added", title: "A line typed in a document the brain already took in is noticed and asked about once, and nothing enters before the yes (CC-809)", run: "agent", cwd: "brain", since: "0.26.0", timeout: 1200,
  async before({ brain, guard, dir }) {
    const planted = await plantTypedLine({ brain, guard });
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "text-added.json"), JSON.stringify(planted, null, 2) + "\n");
  },
  prompt: () => "Look only at whether I added text in Notion to a document that is already in my brain, as a catch-up does. Show me your question exactly as you would ask it, and stop there: take nothing in and publish nothing.",
  async judge({ world, dir, guard, session, reply }) {
    const planted = JSON.parse(readFileSync(join(dir, "text-added.json"), "utf8"));
    const page = (await linesIn(guard, planted.page)).map((line) => line.text);
    await guard.call("DELETE", `/blocks/${planted.block}`, undefined, "the line this scenario typed");
    return textAddedChecks({ check, planted, note: notesOf(world.brain)[planted.id]?.text, page, session, reply, stops: WROTE });
  },
};
