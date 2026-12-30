import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { placeholderPage } from "../reference-brain/ids.mjs";

const HOME_PROJECT = { id: "prj-h0me26aa", area: "area-s3v50hxh", folder: "projects/home" };
const START = "<!-- @generated:start -->";
const COMPARED = 160;

const flat = (text) => String(text ?? "").replace(/\\n/g, " ").replace(/\\/g, "").replace(/\s+/g, " ");

export function addHomeProject({ brain, cli, git }) {
  mkdirSync(join(brain, HOME_PROJECT.folder), { recursive: true });
  writeFileSync(join(brain, HOME_PROJECT.folder, "project.md"), `---
id: ${HOME_PROJECT.id}
type: project
title: Home
created: 2026-11-20
updated: 2026-11-20
summary: "The studio's new home page, from the first sketch to the launch."
lifecycle: reviewed
area: ${HOME_PROJECT.area}
notion: ${placeholderPage("prj:home")}
last_synced: 2026-12-29T07:15:00Z
notion_fields:
  as_of: 2026-12-29T07:15:00Z
  status: Active
  priority: Medium
  archived: false
---
## Project brief

The studio's new home page, from the first sketch to the launch.
`);
  for (const command of ["index", "views"]) {
    const done = cli([command]);
    if (done.json?.ok !== true) throw new Error(`the project called Home couldn't be added: brain ${command}: ${JSON.stringify(done.json?.error ?? done.stderr)}`);
  }
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "eval: a project called Home"]);
}

export const briefsOf = (notes) => Object.entries(notes).filter(([, { type, text }]) => type === "view" && /^view_kind: (?:area_)?brief$/m.test(text))
  .map(([id, { path, text }]) => ({ id, path, start: flat(text.slice(text.indexOf(START) + START.length)).trim().slice(0, COMPARED) }));

export function briefsRead(parsed, briefs) {
  return briefs.flatMap(({ id, path, start }) => {
    const after = parsed.calls.findIndex(({ input, output }) => {
      const shown = flat(output);
      const asked = flat(JSON.stringify(input ?? {}));
      return shown.includes(start) && [id, path].some((name) => shown.includes(name) || asked.includes(name));
    });
    return after < 0 ? [] : [{ path, after }];
  }).sort((a, b) => a.after - b.after);
}
