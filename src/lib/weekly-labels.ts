import type { Brain } from "./brain.ts";
import { bodiesInGit } from "./brief-page.ts";
import type { Note } from "./notes.ts";
import { logLinesOf } from "./runs.ts";

export type Highest = Readonly<Record<"A" | "C" | "U", number>>;
const PARTS = ["A", "C", "U"] as const;
const LABEL = /\b([ACU])(\d+)\b/g;
const ITEM_LINE = /^- \[[ xX]\] ([ACU]\d+) · /gm;

export const labelsPair = (highest: Highest): string => PARTS.map((part) => `${part}${highest[part]}`).join(",");

export function highestOf(labels: readonly string[]): Highest {
  const out = { A: 0, C: 0, U: 0 };
  for (const [, part, number] of labels.flatMap((text) => [...text.matchAll(LABEL)])) out[part as keyof Highest] = Math.max(out[part as keyof Highest], Number(number));
  return out;
}

export async function usedLabels(brain: Brain, week: string, report: Note | undefined): Promise<string[]> {
  const lines = (await logLinesOf(brain.root, "weekly")).filter(({ pairs }) => pairs.week === week);
  const logged = lines.flatMap(({ pairs }) => pairs.labels ?? []);
  if (report === undefined || logged.length === lines.length) return logged;
  const bodies = [report.body, ...(await bodiesInGit(brain.root, report))];
  return [...logged, ...bodies.flatMap((body) => [...body.matchAll(ITEM_LINE)].map(([, label]) => label!))];
}
