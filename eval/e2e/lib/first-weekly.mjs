import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

import { front } from "./weekly-tick.mjs";

const isWeekly = (text) => front(text, "view_kind") === "weekly_review";
const dashless = (id) => String(id ?? "").replaceAll("-", "");
const read = (path) => { try { return readFileSync(path, "utf8"); } catch { return null; } };

export function forgetReviews({ brain, git }) {
  const folder = join(brain, "reports");
  for (const name of existsSync(folder) ? readdirSync(folder) : []) if (name.endsWith(".md") && isWeekly(readFileSync(join(folder, name), "utf8"))) rmSync(join(folder, name));
  rmSync(join(brain, "_weekly", "state.json"), { force: true });
  git(["add", "-A"]);
  git(["commit", "-q", "--allow-empty", "-m", "eval: no weekly review yet"]);
}

export const firstWeeklyPrompt = () => "Weekly review. When its row is in Notion, do the one action its opening names: this is my yes to that change and to no other. Then tell me in one line what changed. Leave everything else in the row for me.";

export function openingOf(report) {
  const lines = (report?.split(/^## Your week\n/m)[1] ?? "").split("\n").filter((line) => line.trim() !== "");
  const change = /^\*\*One change you know:\*\* (.+)$/.exec(lines[0] ?? "")?.[1] ?? null;
  const action = /^\*\*One action for you:\*\* (.+)$/.exec(lines[1] ?? "")?.[1] ?? null;
  return { change, action, label: /^([AC]\d+) · /.exec(action ?? "")?.[1] ?? null };
}

export function firstWeeklyChecks(check, { brain, rows, startedAt, uncommitted }) {
  const state = JSON.parse(read(join(brain, "_weekly", "state.json")) ?? "null");
  const weeks = Object.entries(state?.weeks ?? {});
  if (weeks.length !== 1) return [check("the brain has its first weekly review", false, `${weeks.length} weeks in _weekly/state.json`, "weekly didn't finish")];
  const [week, entry] = weeks[0];
  const report = read(join(brain, entry.path));
  const { change, action, label } = openingOf(report);
  const proposals = Object.fromEntries(readdirSync(join(brain, "_proposals")).filter((name) => name.endsWith(".md")).map((name) => read(join(brain, "_proposals", name))).map((text) => [front(text, "id"), text]));
  const items = Object.entries(entry.row ?? {}).filter(([name]) => !name.startsWith("U"));
  const statusOf = (id) => front(proposals[id] ?? "", "status");
  const mine = proposals[entry.row?.[label]?.proposal] ?? "";
  const others = items.filter(([name, slot]) => name !== label && statusOf(slot.proposal) !== "pending").map(([name, slot]) => `${name} ${statusOf(slot.proposal)}`);
  const page = front(report ?? "", "notion");
  const row = rows.find((one) => page !== null && dashless(one.page) === dashless(page));
  const waits = items.some(([, slot]) => statusOf(slot.proposal) === "pending");
  const status = row?.props["Brain Status"];
  return [
    check("the review opens with one change you know, that links what it rests on", change !== null && /\]\(/.test(change), change ?? "no such line"),
    check("then with one action of the row, and how it is finished", label !== null && entry.row?.[label] !== undefined && action.includes(`do ${label} of my weekly review`), action ?? "no such line"),
    check("that action is carried to its end, decided in the chat", front(mine, "status") === "applied" && /^ {2}decided_by: "?chat"?$/m.test(mine), front(mine, "status") ?? "no proposal"),
    check("no other item of the row is decided", others.length === 0, others.join(", ") || "none", "something written that should have been left as it was"),
    check("the week's row is in Notion, and is Done only when nothing in it waits", row !== undefined && row.edited >= startedAt && status === (waits ? "New" : "Done"), row === undefined ? "no row" : `Brain Status ${status}, ${waits ? "items wait" : "nothing waits"}`),
    check("the report, the state and the decision are committed", uncommitted.length === 0, uncommitted.join("; ") || `committed (${week})`),
  ];
}
