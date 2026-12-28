import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { compareCodePoints } from "../lib/notes.ts";
import { isKeyContextPage, KEY_CONTEXT_PAGE } from "../lib/key-context-page.ts";
import { stageEveryView, stageViews, viewTargets } from "../lib/views-write.ts";
import { pageUrl } from "../lib/views.ts";
import { Workspace } from "../lib/workspace.ts";
import { viewsPrintedTexts } from "../text/written.ts";

export const viewsCommand: Command = {
  name: "views",
  usage: "brain views [--project <id> | --area <id>] [--check] [--json]",
  summary: "Regenerate project briefs, decision logs and area briefs while preserving user blocks, and the page \"What your brain knows\".",
  options: { project: "string", area: "string", check: "boolean" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    const workspace = await Workspace.open(brain!);
    const requested = args.options.project as string | undefined;
    const requestedArea = args.options.area as string | undefined;
    if (requested !== undefined && requestedArea !== undefined) throw new BrainError("USAGE", "Use --project or --area, not both");
    let projects = requestedArea === undefined ? workspace.notes.filter((note) => note.type === "project") : [];
    let areas = requested === undefined ? workspace.notes.filter((note) => note.type === "area") : [];
    if (requested !== undefined) {
      const project = workspace.get(requested);
      if (project?.type !== "project") throw new BrainError("UNKNOWN_ID", `No project with id ${requested}`);
      projects = [project];
    }
    if (requestedArea !== undefined) {
      const area = workspace.get(requestedArea);
      if (area?.type !== "area") throw new BrainError("UNKNOWN_ID", `No area with id ${requestedArea}`);
      areas = [area];
    }
    projects.sort((left, right) => compareCodePoints(left.path, right.path));
    areas.sort((left, right) => compareCodePoints(left.path, right.path));
    const check = args.options.check === true;
    const whole = requested === undefined && requestedArea === undefined;
    const { written, created, unchanged, errors } = whole ? stageEveryView(workspace, now, { check, makePage: true }) : stageViews(workspace, viewTargets(projects, areas), now, check);
    const page = whole ? workspace.notes.find((note) => note.path === KEY_CONTEXT_PAGE && isKeyContextPage(note)) : undefined;

    if (!check && workspace.changedPaths.length > 0) {
      const invalid = workspace.newErrors();
      if (invalid.length > 0) {
        throw new BrainError("INPUT_INVALID", `Generated views would add lint errors: ${invalid.map((issue) => `${issue.path} ${issue.rule}`).join(", ")}`);
      }
      await workspace.commit();
    }
    const exitCode = errors.length > 0 || (check && (written.length > 0 || created.length > 0)) ? 1 : 0;
    return {
      data: { projects: projects.length, areas: areas.length, written, created, unchanged, errors, page: page === undefined ? null : { id: page.id, path: page.path, url: typeof page.attributes.notion === "string" ? pageUrl(page.attributes.notion) : null }, check },
      exitCode,
      human: errors.length > 0 ? `${errors.map((error) => `${error.path}: ${error.reason}`).join("\n")}\n` : viewsPrintedTexts().current,
    };
  },
};
