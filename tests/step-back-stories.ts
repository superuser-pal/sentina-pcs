import { play, type Step, type StepKind } from "./edits-world.ts";
import type { TripHands } from "./step-back-trip.ts";

const [SUMMARY, BUDGET, LAUNCH, ROLE, WHY] = [0, 1, 2, 5, 8];
const TAKE_IT = 0;
const told = (...steps: ReadonlyArray<readonly [kind: StepKind, cell: number, pick?: number]>): Step[] => steps.map(([kind, cell, pick = 1], id) => ({ id, kind, cell, pick }));
const ON = [["pull", SUMMARY, 4], ["switch", SUMMARY, 0], ["pull", SUMMARY, 4]] as const;
const BACK = 0;
const BACK_AFTER_AN_UNDO = 1;

export const USED_BOTH_WAYS = told(...ON, ["type", SUMMARY], ["type", BUDGET], ["pull", SUMMARY], ["lifecycle", ROLE, 2], ["line", SUMMARY, 1], ["clear", LAUNCH], ["pull", SUMMARY], ["type", WHY], ["brain_writes", ROLE], ["trip", SUMMARY, BACK], ["pull", SUMMARY], ["read_list", SUMMARY], ["answer", SUMMARY, TAKE_IT], ["publish", SUMMARY]);
export const TWICE = told(...ON, ["type", SUMMARY], ["type", WHY], ["pull", SUMMARY], ["trip", SUMMARY, BACK_AFTER_AN_UNDO], ["type", BUDGET], ["pull", SUMMARY], ["trip", SUMMARY, BACK]);
export const SHARED = told(...ON, ["type", SUMMARY], ["pull", SUMMARY], ["share", SUMMARY], ["type", BUDGET], ["pull", SUMMARY], ["trip", SUMMARY, BACK], ["share", SUMMARY], ["pull", SUMMARY]);
export const EXCLUDED = told(...ON, ["type", BUDGET], ["pull", SUMMARY], ["trip", SUMMARY, BACK], ["exclude", SUMMARY]);
const tasks = (...picks: number[]) => picks.map((pick) => ["task", SUMMARY, pick] as const);
export const WITH_TASKS = told(...ON, ...tasks(58049, 188255, 175220, 176583, 181424), ["type", SUMMARY], ["pull", SUMMARY], ["trip", SUMMARY, BACK], ...tasks(15883, 100493, 31398, 136622, 70800), ["pull", SUMMARY]);
const SHORT = told(...ON, ["type", SUMMARY], ["pull", SUMMARY], ["trip", SUMMARY, BACK]);

export const goes = async (steps: readonly Step[], trip: TripHands): Promise<string | null> => {
  const failed = await play(steps, { skill: "as_told", trip });
  return failed === null ? null : `${failed.message}\n${failed.said.join("\n")}`;
};
export const goesWrong = async (trip: TripHands): Promise<string> => (await play(SHORT, { skill: "as_told", trip }, false))?.message ?? "nothing was noticed";
