import { NOTION_TEXT, spellings } from "../text/words.ts";

interface Unit { text: string; list: boolean; toggle: boolean; children: Unit[] }

class NotInTheTable extends Error {}

const ESCAPABLE = new Set([..."\\*~`$[]<>{}|^"]);
const PROPOSAL_TOGGLES = new Set([NOTION_TEXT.proposed_revision, NOTION_TEXT.proposed_refresh].flatMap((title) => spellings(title)));
export const holdsProposal = (markdown: string): boolean => [...markdown.matchAll(/^<summary>(.*)<\/summary>$/gm)].some((match) => { try { return PROPOSAL_TOGGLES.has(inline(match[1]!)); } catch { return false; } });
const OWN_LINE_TAG = /^<(?!(?:mention-[a-z]+|span|date|br)[ />])[a-z]/;

const dashed = (hex: string): string => `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;

function offsetOf(zone: string | undefined): string {
  if (zone === "UTC") return "+00:00";
  const fixed = /^Etc\/GMT([+-])(\d{1,2})$/.exec(zone ?? "");
  if (fixed === null) throw new NotInTheTable();
  return `${fixed[1] === "-" ? "+" : "-"}${fixed[2]!.padStart(2, "0")}:00`;
}

function dateText(attributes: string): string {
  const { start, startTime, end, endTime, timeZone, ...other } = Object.fromEntries([...attributes.matchAll(/([A-Za-z-]+)="([^"]*)"/g)].map((match) => [match[1]!, match[2]!]));
  if (start === undefined || Object.keys(other).length > 0) throw new NotInTheTable();
  const side = (date: string, time: string | undefined): string => time === undefined ? date : `${date}T${time}:00.000${offsetOf(timeZone)}`;
  return end === undefined ? side(start, startTime) : `${side(start, startTime)} → ${side(end, endTime)}`;
}

function inline(source: string): string {
  let out = "";
  for (let index = 0; index < source.length;) {
    const character = source[index]!;
    if (character === "\\" && ESCAPABLE.has(source[index + 1] ?? "")) { out += source[index + 1]; index += 2; continue; }
    if (character === "`") {
      const end = source.indexOf("`", index + 1);
      if (end < 0) throw new NotInTheTable();
      out += source.slice(index, end + 1);
      index = end + 1;
      continue;
    }
    if (character === "$" || source.startsWith("[^", index)) throw new NotInTheTable();
    if (character !== "<") { out += character; index += 1; continue; }
    const tag = /^<(\/?)([a-z-]+)((?:\s[^>]*?)?)\s*(\/?)>/.exec(source.slice(index));
    if (tag === null) throw new NotInTheTable();
    const [whole, close, name, attributes] = tag as unknown as [string, string, string, string];
    index += whole.length;
    if (name === "span" && (close !== "" || /^\s+(?:color="[a-z_]+"|underline="true")$/.test(attributes))) continue;
    if (name === "br") { out += "\n"; continue; }
    if (name === "mention-date") { out += dateText(attributes); continue; }
    const end = source.indexOf(`</${name}>`, index);
    const id = /^\s+url="https:\/\/[^"]*?([0-9a-f]{32})(?:[?#][^"]*)?"$/.exec(attributes)?.[1];
    if ((name !== "mention-page" && name !== "mention-database") || end < 0 || id === undefined) throw new NotInTheTable();
    out += `[${inline(source.slice(index, end))}](notion-page:${dashed(id)})`;
    index = end + `</${name}>`.length;
  }
  return out;
}

function closing(lines: readonly string[], from: number, line: string): number {
  const end = lines.indexOf(line, from + 1);
  if (end < 0) throw new NotInTheTable();
  return end;
}

function unindented(lines: readonly string[]): string[] {
  if (lines.some((line) => !line.startsWith("\t"))) throw new NotInTheTable();
  return lines.map((line) => line.slice(1));
}

const leaf = (text: string, list = false): Unit => ({ text, list, toggle: false, children: [] });

function calloutOf(opening: string, inside: readonly string[]): Unit {
  const icon = /\sicon="([^"]*)"/.exec(opening)?.[1];
  const [only, ...more] = unindented(inside);
  if (only === undefined || more.length > 0 || only.startsWith("\t") || (icon !== undefined && !/^\p{Extended_Pictographic}\uFE0F?$/u.test(icon))) throw new NotInTheTable();
  return leaf(`> ${icon === undefined ? "" : `${icon} `}${inline(only)}`);
}

function lineUnit(source: string): Unit {
  if (OWN_LINE_TAG.test(source) || /^(?: |!\[|\$\$|````|#### )/.test(source)) throw new NotInTheTable();
  const line = source.replace(/ \{color="[a-z_]+"\}$/, "");
  if (/ \{[a-z]+="[^"]*"(?: [a-z]+="[^"]*")*\}$/.test(line)) throw new NotInTheTable();
  const heading = /^(#{1,3}) (.*)$/.exec(line);
  if (heading !== null) return leaf(`${heading[1]} ${inline(heading[2]!)}`);
  const todo = /^- \[( |x)\] (.*)$/.exec(line);
  if (todo !== null) return leaf(`- [${todo[1]}] ${inline(todo[2]!)}`, true);
  const item = /^(?:[-*+]|(\d+)\.) (.*)$/.exec(line);
  if (item !== null) return leaf(`${item[1] === undefined ? "-" : "1."} ${inline(item[2]!)}`, true);
  if (line.startsWith("> ")) return leaf(`> ${inline(line.slice(2))}`);
  return leaf(line === "---" ? line : inline(line));
}

function unitsOf(lines: readonly string[]): Unit[] {
  const units: Unit[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (line.trim() === "") continue;
    if (line.startsWith("\t")) {
      const parent = units.at(-1);
      if (parent === undefined || !parent.list || parent.toggle) throw new NotInTheTable();
      let end = index;
      while (end < lines.length && lines[end]!.startsWith("\t")) end += 1;
      parent.children.push(...unitsOf(unindented(lines.slice(index, end))));
      index = end - 1;
    } else if (/^```[^`]*$/.test(line)) {
      const end = closing(lines, index, "```");
      units.push(leaf(lines.slice(index, end + 1).join("\n")));
      index = end;
    } else if (/^<details(?: color="[a-z_]+")?>$/.test(line)) {
      const end = closing(lines, index, "</details>");
      const title = /^<summary>(.*)<\/summary>$/.exec(lines[index + 1] ?? "")?.[1];
      if (title === undefined || PROPOSAL_TOGGLES.has(inline(title))) throw new NotInTheTable();
      units.push({ text: inline(title), list: true, toggle: true, children: unitsOf(unindented(lines.slice(index + 2, end))) });
      index = end;
    } else if (/^<callout(?:\s[^>]*)?>$/.test(line)) {
      const end = closing(lines, index, "</callout>");
      units.push(calloutOf(line, lines.slice(index + 1, end)));
      index = end;
    } else if (line === "<empty-block/>") units.push(leaf(""));
    else units.push(lineUnit(line));
  }
  return units;
}

const deeper = (text: string): string => text.split("\n").map((line) => line === "" ? line : `  ${line}`).join("\n");

function layout(units: readonly Unit[], inToggle = false): string {
  const kept = units.filter((unit) => unit.text !== "" || unit.list || unit.children.length > 0);
  return kept.map((unit, index) => {
    const join = index === 0 ? "" : inToggle || (kept[index - 1]!.list && unit.list) ? "\n" : "\n\n";
    if (unit.toggle) return join + ["<details>", `<summary>${unit.text}</summary>`, layout(unit.children, true), "</details>"].join("\n");
    if (unit.children.length === 0) return join + unit.text;
    return `${join}${unit.text}${unit.children[0]!.list ? "\n" : "\n\n"}${deeper(layout(unit.children))}`;
  }).join("");
}

export function textOfReply(markdown: string): string | null {
  try {
    const text = layout(unitsOf(markdown.split("\n")));
    return text === "" ? "" : `${text}\n`;
  } catch (error) {
    if (error instanceof NotInTheTable) return null;
    throw error;
  }
}
