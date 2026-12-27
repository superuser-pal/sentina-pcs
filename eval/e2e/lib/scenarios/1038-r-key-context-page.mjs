import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { check } from "../scenario-parts.mjs";
import { notesOf, RESTRICTED_SHOWN } from "../state.mjs";

const HEADINGS = ["## You", "## Your Areas", "## Your Projects", "## People", "## Your rules", "## Where each thing came from"];

export default {
  id: "r-key-context-page", title: "The page What your brain knows is one row of Documents, whole, outside Sort, with nothing that stays off Notion (CC-609, 0163 §5)", run: "none", since: "0.25.0", reads: ["git"],
  async judge({ world, ctx, cli }) {
    const edit = (path, change) => { const file = join(world.brain, path); writeFileSync(file, change(readFileSync(file, "utf8"))); };
    const page = () => cli(["views"]).json?.data?.page ?? null;
    const made = page();
    if (made === null) return [check("brain views names the page", false, "no page")];
    edit(made.path, (text) => text.replace(/^reach: local\n/m, ""));
    const item = () => cli(["sync", "render", "--preview", "--ids", made.id]).json?.data?.items?.[0] ?? null;
    const first = item();
    const body = String(first?.body ?? "");
    const notes = notesOf(world.brain);
    const part = (heading, text = body) => text.split(`${heading}\n`)[1]?.split("\n## ")[0] ?? "";
    const live = (type) => Object.values(notes).filter((note) => note.type === type && !note.path.startsWith("archive/") && !/archived: true|^lifecycle: archived$/m.test(note.text));
    const areas = live("area").filter((note) => !part("## Your Areas").includes(note.title));
    const active = live("project").filter((note) => /^ {2}status: Active$/m.test(note.text));
    const projects = active.filter((note) => !part("## Your Projects").includes(note.title));
    const held = [ctx.expectedBrain.restricted_text ?? []].flat().map((entry) => String(entry.text ?? entry));
    const leaked = held.filter((text) => body.toLowerCase().includes(text.toLowerCase()));
    const person = live("person").find((note) => part("## People").includes(note.title));
    if (person !== undefined) edit(person.path, (text) => text.replace(/^(type: .*)$/m, "$1\nreach: local"));
    page();
    const after = String(item()?.body ?? "");
    return [
      check("one new row of Documents, Origin Report, with no Area or Project", first?.action === "create" && first.database === "documents" && first.properties?.Origin?.value === "Report" && first.properties.Area === undefined && first.properties.Project === undefined, first === null ? "no item" : `${first.action} in ${first.database}: ${Object.keys(first.properties ?? {}).join(", ")}`),
      check("its parts, in order", JSON.stringify(body.match(/^## .+$/gm)) === JSON.stringify(HEADINGS), (body.match(/^## .+$/gm) ?? []).join(" · ") || "no heading"),
      check("every Area is on it", body !== "" && areas.length === 0, areas.length ? `${areas.length} missing` : "all"),
      check("every active project is on it", active.length > 0 && projects.length === 0, projects.length ? `${projects.length} of ${active.length} missing` : `${active.length} projects`),
      check("it says when it was last refreshed and how to correct it", /^\*Last refreshed on /m.test(body) && body.includes("Tell your agent in Claude Code or Codex"), body === "" ? "no text" : `${body.length} characters`),
      check("no restricted text on the page", body !== "" && leaked.length === 0, leaked.length ? `${leaked.length} restricted texts` : "none", RESTRICTED_SHOWN),
      check("a person kept on this computer leaves the page", person !== undefined && part("## People", after) !== "" && !part("## People", after).includes(person.title), person === undefined ? "nobody on the page" : part("## People", after).includes(person.title) ? "named" : "absent", RESTRICTED_SHOWN),
    ];
  },
};
