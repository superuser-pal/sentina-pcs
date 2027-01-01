import { isDeepStrictEqual } from "node:util";

import { applyAll, parseApplyInput } from "../lib/apply.ts";
import type { Command } from "../lib/command.ts";
import { readJsonInput } from "../lib/input.ts";
import { asksAbout, editsQuestion, questionText } from "../lib/notion-edits.ts";
import { readPull } from "../lib/sync-pull.ts";
import { brainFieldValue } from "../lib/notion-corrections.ts";
import { editsSwitch } from "../lib/edits-switch.ts";
import { withRecordsLock } from "../lib/records-lock.ts";
import { wereAsked, writeEntry } from "../lib/taken-edits.ts";
import { TAKEN_IN_PATH } from "../lib/taken-in.ts";
import { Workspace } from "../lib/workspace.ts";
import { lintWarnings } from "../lib/warnings.ts";
import { decisionLine, writePrintedTexts } from "../text/findings.ts";
import { notionEditsTexts } from "../text/notion-edits.ts";

function correctedValue(workspace: Workspace, proposal: string): Array<{ proposal: string; value: unknown }> {
  const a = workspace.get(proposal)?.attributes;
  const target = a?.kind === "notion_correction" ? workspace.get(String(a.target)) : undefined;
  return target === undefined ? [] : [{ proposal, value: brainFieldValue(target, String(a!.field)) }];
}

export const applyCommand: Command = {
  name: "apply",
  usage: "brain apply [--input <file|->] [--record-only] [--dry-run] [--json]",
  summary: "Apply decided proposals, your corrections from Notion among them. Atomic per item; exits 1 if any item failed.",
  options: { input: "string", "record-only": "boolean", "dry-run": "boolean" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    const path = args.options.input as string | undefined;
    const input = path === undefined ? { decisions: null } : parseApplyInput(await readJsonInput(path, "apply"));
    const dryRun = args.options["dry-run"] === true;
    const workspace = await Workspace.open(brain!);
    const edits = await editsSwitch(brain!);
    if (input.list !== undefined) {
      const question = editsQuestion(workspace, false, edits);
      if (!dryRun) await wereAsked(brain!.root, asksAbout(question));
      if (question.list !== input.list) {
        const text = notionEditsTexts().other_list(questionText(question));
        return { data: { other_list: true, list: question.list, text }, exitCode: 1, human: `${text}\n` };
      }
    }
    if (!dryRun) await wereAsked(brain!.root, (input.decisions ?? []).map(({ proposal }) => proposal));
    const pulled = await readPull(brain!.root);
    const latestReadApplied = pulled.state === "read" && pulled.pull.plans.some((run) => run.finished !== null);
    const corrections = edits.on ? (input.decisions ?? []).flatMap(({ proposal }) => correctedValue(workspace, proposal)) : [];
    const result = applyAll(workspace, input, { now, recordOnly: args.options["record-only"] === true, latestReadApplied });
    workspace.refuseUnreadableAgreed();
    const warnings = lintWarnings(workspace.warnings());

    const cameIn = corrections.filter(({ proposal, value }) => result.decisions.some((item) => item.proposal === proposal && item.result === "applied") && !isDeepStrictEqual(correctedValue(workspace, proposal)[0]?.value, value)).map(({ proposal }) => proposal);
    const reply = cameIn.length === 0 ? null : await withRecordsLock(brain!.root, TAKEN_IN_PATH, () => writeEntry(workspace, { edits: cameIn, lifecycle: [] }, { now, dryRun, log: result.log }));
    if (!dryRun && reply === null) await workspace.commit(result.log, now);
    return {
      data: { dry_run: dryRun, decisions: result.decisions, notion_writes: result.notion_writes, summary: result.summary, ...(reply === null ? {} : { edits: reply }) },
      warnings,
      exitCode: result.summary.failed > 0 ? 1 : 0,
      human: result.decisions.map(decisionLine).join("") + (reply === null ? "" : `${reply.text}\n`) || writePrintedTexts().nothing_to_apply,
    };
  },
};
