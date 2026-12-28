import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { command, fail, ROOT } from "./common.mjs";
import * as LIST from "./old-name-list.mjs";

export const OLD_NAME = /ultimate[\s_-]*brain/gi;
const PLAN = ["build/TASKS.md", "build/HISTORY.md"];
const USAGE = `Usage: node scripts/old-name.mjs <command>
  check        fail on the old name where spec/product-name.md doesn't let it be
  list [area]  print every place it is in, as Markdown, with what happens to it and why`;

const inPaths = (path, paths) => paths.some((entry) => path === entry || (entry.endsWith("/") && path.startsWith(entry)));
const applies = (rule, path) => (rule.files === undefined || inPaths(path, rule.files)) && !(rule.except !== undefined && inPaths(path, rule.except));

export function areaOf(path, areas) {
  const depth = ({ paths }) => Math.max(...paths.filter((entry) => inPaths(path, [entry])).map((entry) => entry.length), -1);
  return areas.map((area) => ({ area, length: depth(area) })).filter(({ length }) => length >= 0).sort((a, b) => b.length - a.length)[0]?.area;
}

function spansOf(rule, text) {
  if (rule.text === undefined) return [{ from: 0, to: Infinity }];
  return [...text.matchAll(rule.text)].map((match) => ({ from: match.index, to: match.index + match[0].length }));
}

export function placesIn({ path, text }, { areas, stays, changes }) {
  const found = [
    ...[...path.matchAll(OLD_NAME)].map((match) => ({ path, line: 0, shown: path, at: match.index, within: path, end: match.index + match[0].length })),
    ...[...text.matchAll(OLD_NAME)].map((match) => ({ path, line: text.slice(0, match.index).split("\n").length, at: match.index, within: text, end: match.index + match[0].length })),
  ];
  if (found.length === 0) return [];
  const rules = [...stays.map((rule) => ({ rule, mark: "stays" })), ...changes.map((rule) => ({ rule, mark: "changes" }))].filter(({ rule }) => applies(rule, path));
  const spans = new Map();
  const covers = (rule, { within, at, end }) => {
    const key = within === path ? `${rule.id} path` : rule.id;
    if (!spans.has(key)) spans.set(key, spansOf(rule, within));
    return spans.get(key).some(({ from, to }) => from <= at && end <= to);
  };
  return found.map(({ line, at, end, within }) => {
    const { rule, mark } = rules.find((entry) => covers(entry.rule, { within, at, end })) ?? { mark: "unlisted" };
    return { path, line, mark, rule, area: areaOf(path, areas), text: within.slice(Math.max(0, at - 50), end + 50).replace(/\s+/g, " ").trim() };
  });
}

export function filesHere() {
  const paths = [...new Set(command("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"]).split("\0").filter(Boolean))].sort();
  return paths.filter((path) => !path.startsWith("sources/") && existsSync(resolve(ROOT, path)))
    .map((path) => ({ path, text: readFileSync(resolve(ROOT, path), "utf8") })).filter(({ text }) => !text.includes("\0"));
}

export function readList({ AREAS, FINISHED, STAYS, CHANGES } = LIST) {
  return { areas: AREAS, finished: FINISHED, stays: STAYS, changes: CHANGES };
}

export const placesOf = (files, list) => files.flatMap((file) => placesIn(file, list));

export function problemsOf(files, list) {
  const places = placesOf(files, list);
  const at = ({ path, line }) => (line === 0 ? `${path} (its name)` : `${path}:${line}`);
  const problems = [];
  for (const place of places) {
    if (place.area === undefined) problems.push(`${place.path}: in no area of scripts/old-name-list.mjs`);
    else if (place.mark === "unlisted") problems.push(`${at(place)}: the old name in a place the list doesn't have: "${place.text}"`);
    else if (place.mark === "changes" && list.finished.includes(place.area.name)) problems.push(`${at(place)}: the old name in "${place.area.name}", which is finished (${place.rule.id}): "${place.text}"`);
  }
  const has = new Set(places.map(({ path, rule }) => `${rule?.id} ${path}`));
  const present = new Set(files.map(({ path }) => path));
  for (const rule of list.stays) {
    for (const reader of rule.readBy ?? []) if (!has.has(`${rule.id} ${reader}`)) problems.push(`${reader}: no longer holds "${rule.id}", which stays: ${rule.reason}`);
    if (rule.from === undefined && rule.readBy === undefined && (rule.files ?? []).some((path) => present.has(path)) && !places.some((place) => place.rule === rule)) problems.push(`scripts/old-name-list.mjs: "${rule.id}" is nowhere: take it out`);
  }
  const plan = files.filter(({ path }) => PLAN.includes(path));
  if (plan.some(({ path }) => path === PLAN[0])) for (const { task } of list.areas.flatMap(({ tasks }) => tasks ?? [])) if (!plan.some(({ text }) => text.includes(`### ${task} · `))) problems.push(`scripts/old-name-list.mjs: ${task} has no row in ${PLAN.join(" or ")}`);
  for (const name of list.finished) if (!list.areas.some((area) => area.name === name)) problems.push(`scripts/old-name-list.mjs: no area is called "${name}"`);
  return [...new Set(problems)];
}

const count = (places, mark) => places.filter((place) => place.mark === mark).length;
const topOf = ({ path }) => (path.includes("/") && !/^(?:docs\/notion-space-design\.md)$/.test(path) ? `${path.split("/")[0]}/` : path);
const row = (cells) => `| ${cells.map((cell) => String(cell).replaceAll("|", "\\|")).join(" | ")} |`;

export const taskOf = (path, area) => area?.tasks?.find(({ paths }) => inPaths(path, paths))?.task;

function linesOf(places, area) {
  const files = Map.groupBy(places, ({ path }) => path);
  return [...files].map(([path, found]) => {
    const lines = [...Map.groupBy(found, ({ line }) => line)].map(([line, same]) => `${line === 0 ? "its name" : line}${same.length > 1 ? ` (${same.length})` : ""}`);
    const task = area === undefined ? undefined : taskOf(path, area);
    return `- \`${path}\`: ${lines.join(", ")}${task === undefined ? "" : ` · ${task}`}`;
  });
}

export function report(all, list, only) {
  const places = all.filter(({ rule }) => rule?.id !== "this-list");
  const folders = [...Map.groupBy(places, topOf)].sort(([a], [b]) => (a < b ? -1 : 1));
  const out = [
    "| Folder or file | Changes | Stays |", "|---|---|---|",
    ...folders.map(([folder, found]) => row([`\`${folder}\``, count(found, "changes"), count(found, "stays")])),
    row(["**All**", count(places, "changes"), count(places, "stays")]), "",
  ];
  for (const area of list.areas.filter(({ name }) => only === undefined || name === only)) {
    const here = places.filter((place) => place.area === area);
    out.push(`## ${area.name} (${area.task}): ${count(here, "changes")} change, ${count(here, "stays")} stay`, "");
    for (const mark of ["changes", "stays"]) {
      const rules = (mark === "changes" ? list.changes : list.stays).filter((rule) => here.some((place) => place.rule === rule));
      for (const rule of rules) {
        const found = here.filter((place) => place.rule === rule);
        const readers = rule.readBy === undefined ? "" : ` Read or written by ${rule.readBy.map((path) => `\`${path}\``).join(", ")}.`;
        out.push(`### ${mark === "changes" ? `Changes to ${rule.becomes}` : "Stays"}: ${rule.id} (${found.length})`, "", `${rule.reason[0].toUpperCase()}${rule.reason.slice(1)}.${readers}`, "", ...linesOf(found, mark === "changes" ? area : undefined), "");
      }
    }
  }
  return out.join("\n");
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [asked = "check", area, ...more] = process.argv.slice(2);
  const list = readList();
  if (more.length > 0 || !["check", "list"].includes(asked) || (area !== undefined && (asked === "check" || !list.areas.some(({ name }) => name === area)))) fail(USAGE);
  else if (asked === "list") process.stdout.write(`${report(placesOf(filesHere(), list), list, area)}\n`);
  else {
    const problems = problemsOf(filesHere(), list);
    for (const problem of problems) process.stderr.write(`${problem}\n`);
    if (problems.length > 0) fail(`${problems.length} ${problems.length === 1 ? "problem" : "problems"}: the rules are in spec/product-name.md`);
  }
}
