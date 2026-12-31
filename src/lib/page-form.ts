import { staysEnglish } from "../text/language.ts";
import { matched } from "./brief-lines.ts";

export type WrittenBy = "notion" | "brain";
export interface FormRow { says: string; depth: number; language: string | null }

const LARGEST = 4_000_000;
const BREAK = "\u0003";
const THINGS_OF_NOTION = /^(?:audio|br|callout|col|colgroup|column|columns|database|details|embed|empty-block|file|mention-[a-z-]+|page|pdf|span|summary|synced_block|synced_block_reference|table|table_of_contents|tbody|td|toggle|tr|video)$/;
const TAG = /<(\/?)([a-zA-Z][\w-]*)((?:\s(?:"[^"]*"|[^<>"])*)?)>/y;
const LINK = /\[((?:\\.|[^[\]\\]|\[(?:\\.|[^[\]\\])*\])*)\]\((<[^<>]*>|(?:[^()\s]|\([^()\s]*\))*)(?:\s+(?:"[^"]*"|'[^']*'))?\)/y;
const FOOTNOTE = /\[\^(\d+)\]/y;
const MATHS_OF_NOTION = /\$`([^`]*)`\$/y;
const MATHS_AS_SENT = /\$(?=\S)([^$]*[^$\s])\$(?!\d)/y;
const UNDERLINED = /(__?)(?=\S)(.*?\S)\1(?![\p{L}\p{N}_])/uy;
const DIVIDER = /^([-*_])(?:\s*\1){2,}$/;
const FENCE = /^\s*(`{3,})([^`]*)$/;
const PIPE_ROW = /^\s*\|/;
const UNDER_THE_HEADER = /^\s*\|(?:\s*:?-+:?\s*\|)*\s*:?-+:?\s*\|?\s*$/;
const TABLE_OF_PIPES = staysEnglish("<table header-row=\"true\">");
const HEADINGS_OF_NOTION = 4;
const PAGE_ID = /([0-9a-f]{32})(?:[?#].*)?$/i;
const NO_LANGUAGE_NOTION_KNOWS = "javascript";
const LANGUAGE_NOTION_RENAMES: Readonly<Record<string, string>> = { sh: "bash" };

export function keysPaired(page: readonly string[], base: readonly string[]): Array<[number, number]> | null {
  let start = 0;
  while (start < page.length && start < base.length && page[start] === base[start]) start += 1;
  let tail = 0;
  while (tail < page.length - start && tail < base.length - start && page.at(-1 - tail) === base.at(-1 - tail)) tail += 1;
  const [left, right] = [page.slice(start, page.length - tail), base.slice(start, base.length - tail)];
  if (left.length * right.length > LARGEST) return null;
  const weigh = (key: string): number => (key.endsWith("details>") ? 1 : 10 + Math.min(key.length, 50));
  return [
    ...Array.from({ length: start }, (_, index): [number, number] => [index, index]),
    ...matched(left, right, weigh).map(([i, j]): [number, number] => [i + start, j + start]),
    ...Array.from({ length: tail }, (_, index): [number, number] => [page.length - tail + index, base.length - tail + index]),
  ];
}

const at = (pattern: RegExp, text: string, from: number): RegExpExecArray | null => { pattern.lastIndex = from; return pattern.exec(text); };
const indentOf = (row: string): number => /^\s*/.exec(row)![0].replaceAll("\t", "  ").length;
const isWord = (character: string | undefined): boolean => character !== undefined && /[\p{L}\p{N}]/u.test(character);
const isSpace = (character: string | undefined): boolean => character === undefined || /\s/.test(character);

function addressOf(url: string): string {
  const bare = url.replace(/^<|>$/g, "");
  const page = /^(?:https:\/\/(?:www\.|app\.)?notion\.(?:so|com)\/|\/)/i.test(bare) ? PAGE_ID.exec(bare.replaceAll("-", ""))?.[1] : undefined;
  return page === undefined ? (URL.canParse(bare) ? new URL(bare).href : bare).replace(/\/$/, "") : page.toLowerCase();
}

function linkSaid(words: string, url: string): string | null {
  const address = addressOf(url);
  return ["", "https://", "http://", "mailto:"].some((start) => addressOf(`${start}${words.trim()}`) === address) ? null : address;
}

interface Marks { bold: boolean; italic: boolean; struck: boolean; link: string }

function inlineOf(source: string, by: WrittenBy): string {
  let out = "";
  let shown = "";
  const put = (text: string, { bold, italic, struck, link }: Marks, kind = ""): void => {
    if (kind === "" && /^\s$/.test(text)) { if (!out.endsWith(" ")) out += " "; return; }
    const marks = `${bold ? "b" : ""}${italic ? "i" : ""}${struck ? "s" : ""}${kind}${link === "" ? "" : `(${link})`}`;
    if (marks !== shown) out += `\u0001${marks}\u0002`;
    shown = marks;
    out += text;
  };
  const read = (text: string, given: Marks): void => {
    const marks = { ...given };
    let closed = -1;
    const toggle = (name: "bold" | "italic" | "struck", sign: string, index: number): boolean => {
      const after = index + sign.length;
      if (!marks[name] && (text.indexOf(sign, after) < 0 || (isSpace(text[after]) && closed !== index) || (sign === "*" && isWord(text[index - 1])))) return false;
      marks[name] = !marks[name];
      closed = marks[name] ? -1 : after;
      return true;
    };
    for (let index = 0; index < text.length;) {
      const character = text[index]!;
      if (character === "\\" && /[!-/:-@[-`{-~]/.test(text[index + 1] ?? "")) { put(text[index + 1]!, marks); index += 2; continue; }
      if (character === "`") {
        const end = text.indexOf("`", index + 1);
        if (end >= 0) { if (end > index + 1) put(text.slice(index + 1, end), marks, "c"); index = end + 1; continue; }
      }
      if (character === "$") {
        const maths = at(MATHS_OF_NOTION, text, index) ?? (by === "brain" ? at(MATHS_AS_SENT, text, index) : null);
        if (maths !== null) { put(maths[1]!, marks, "m"); index += maths[0].length; continue; }
      }
      if (character === "!") {
        const image = at(LINK, text, index + 1);
        if (image !== null) { put(`${image[1]!}](${image[2]!}`, marks, "image"); index += 1 + image[0].length; continue; }
      }
      if (character === "[") {
        const footnote = by === "brain" ? at(FOOTNOTE, text, index) : null;
        if (footnote !== null) { read(`\\[${footnote[1]!}\\]`, { ...marks, link: footnote[1]! }); index += footnote[0].length; continue; }
        const link = at(LINK, text, index);
        if (link !== null) {
          if (link[1] === "") put(link[2]!, marks, "hollow");
          else read(link[1]!, { ...marks, link: linkSaid(link[1]!.replace(/\\(.)/g, "$1"), link[2]!) ?? marks.link });
          index += link[0].length;
          continue;
        }
      }
      if (character === "<") {
        const tag = at(TAG, text, index);
        const name = tag?.[2]!.toLowerCase() ?? "";
        if (tag !== null && (by === "notion" || THINGS_OF_NOTION.test(name))) {
          index += tag[0].length;
          if (name === "br") { out = `${out.trimEnd()}${BREAK}`; shown = ""; continue; }
          const page = /^mention-(?:page|database)$/.test(name) ? /\surl="([^"]*)"/.exec(tag[3]!)?.[1] : undefined;
          if (page === undefined) { put(tag[0], marks, "tag"); continue; }
          const end = tag[3]!.trim().endsWith("/") ? -1 : text.indexOf(`</${tag[2]!}>`, index);
          put(addressOf(page), marks, "mention");
          if (end >= 0) index = end + `</${tag[2]!}>`.length;
          continue;
        }
      }
      if (character === "_" && by === "brain" && !isWord(text[index - 1]) && text[index - 1] !== "_") {
        const under = at(UNDERLINED, text, index);
        if (under !== null) { read(under[2]!, { ...marks, ...(under[1] === "__" ? { bold: true } : { italic: true }) }); index += under[0].length; continue; }
      }
      if (text.startsWith("**", index) && toggle("bold", "**", index)) { index += 2; continue; }
      if (character === "*" && toggle("italic", "*", index)) { index += 1; continue; }
      if (text.startsWith("~~", index) && toggle("struck", "~~", index)) { index += 2; continue; }
      put(character, marks);
      index += 1;
    }
  };
  read(source.replaceAll("\u200b", "").normalize("NFC"), { bold: false, italic: false, struck: false, link: "" });
  return out.trim();
}

function saysOf(row: string, by: WrittenBy): string[] {
  let rest = row.trim();
  let signs = "";
  for (;;) {
    if (DIVIDER.test(rest)) return [`${signs}---`];
    const sign = /^>\s?/.exec(rest) ?? /^\\?-(?:\s+|$)/.exec(rest) ?? /^[*+](?:\s+|$)/.exec(rest) ?? /^\d+(?:\\?\.|\))(?:\s+|$)/.exec(rest) ?? /^\[[ xX]\](?:\s+|$)/.exec(rest) ?? /^#{1,6}\s+/.exec(rest);
    if (sign === null || (sign[0].startsWith("[") && !signs.endsWith("- "))) break;
    const said = sign[0].trim();
    signs += said.startsWith("#") ? `${"#".repeat(Math.min(said.length, HEADINGS_OF_NOTION))} ` : said.endsWith(")") ? `${said} ` : said.endsWith(".") ? "1. " : said.startsWith("[") ? `${said.toLowerCase().replace("[]", "[ ]")} ` : said === ">" ? "> " : "- ";
    rest = rest.slice(sign[0].length);
    if (said.startsWith("#")) break;
  }
  const [first = "", ...more] = inlineOf(rest, by).split(BREAK);
  return [`${signs}${first}`.trimEnd(), ...more.map((piece) => piece.trim())].filter((piece) => piece !== "");
}

const cellsOf = (cells: readonly string[], by: WrittenBy): string => {
  const said = cells.map((cell) => inlineOf(cell.trim(), by));
  while (said.at(-1) === "") said.pop();
  return `|${said.join("|")}`;
};

export function formOf(text: string, by: WrittenBy): FormRow[] {
  const rows = text.split("\n");
  const out: FormRow[] = [];
  const around: number[][] = [];
  let open: number[] = [];
  const add = (says: string, row: string, language: string | null = null, holds = true): void => {
    const indent = indentOf(row);
    open = open.filter((outer) => outer < indent);
    out.push({ says, depth: around.length * 100 + open.length, language });
    if (holds) open.push(indent);
  };
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]!;
    const trimmed = row.trim();
    if (trimmed === "" || trimmed === "<empty-block/>") continue;
    const fence = FENCE.exec(row);
    if (fence !== null) {
      let end = index + 1;
      while (end < rows.length && !(rows[end]!.trim().startsWith(fence[1]!) && /^`+$/.test(rows[end]!.trim()))) end += 1;
      const margin = by === "brain" ? /^\s*/.exec(row)![0].length : 0;
      const code = rows.slice(index + 1, end).map((line) => line.slice(Math.min(margin, /^\s*/.exec(line)![0].length)));
      add(`\`\`\`${code.join("\n")}`, row, fence[2]!.trim());
      index = end;
      continue;
    }
    if (by === "brain" && PIPE_ROW.test(row) && UNDER_THE_HEADER.test(rows[index + 1] ?? "")) {
      add(TABLE_OF_PIPES, row);
      const lines = rows.slice(index);
      const end = lines.findIndex((line) => !PIPE_ROW.test(line));
      const table = end < 0 ? lines : lines.slice(0, end);
      table.forEach((line, number) => { if (number !== 1) add(cellsOf(line.trim().replace(/^\||\|$/g, "").split("|"), by), row); });
      index += table.length - 1;
      add("</table>", row);
      continue;
    }
    if (/^<table(?:\s[^>]*)?>$/.test(trimmed)) {
      add(trimmed, row);
      let cells: string[] = [];
      for (index += 1; index < rows.length && rows[index]!.trim() !== "</table>"; index += 1) {
        const line = rows[index]!.trim();
        const cell = /^<td>(.*)<\/td>$/.exec(line)?.[1];
        if (cell !== undefined) cells.push(cell);
        else if (line === "</tr>") { add(cellsOf(cells, by), row); cells = []; }
        else if (line !== "<tr>") add(line, row);
      }
      add("</table>", row);
      continue;
    }
    if (/^<(?:details|callout)(?:\s[^>]*)?>$/.test(trimmed)) { add(trimmed, row); around.push(open); open = []; continue; }
    if (/^<\/(?:details|callout)>$/.test(trimmed)) { open = around.pop() ?? open; add(trimmed, row, null, false); continue; }
    for (const says of saysOf(row, by)) add(says, row, null, !trimmed.startsWith("<summary>"));
  }
  return out;
}

const sameLanguage = (page: string | null, sent: string | null): boolean => page === sent || page === NO_LANGUAGE_NOTION_KNOWS || (sent !== null && page === LANGUAGE_NOTION_RENAMES[sent]);

export const rowSays = ({ says, language }: FormRow): string => `${says}${language ?? ""}`;

export function notSent(page: readonly FormRow[], sent: readonly FormRow[]): FormRow[] | null {
  const key = ({ says, depth }: FormRow): string => `${depth} ${says}`;
  const pairs = keysPaired(page.map(key), sent.map(key));
  if (pairs === null) return null;
  const known = new Set(pairs.filter(([mine, theirs]) => sameLanguage(page[mine]!.language, sent[theirs]!.language)).map(([mine]) => mine));
  return page.filter((_, index) => !known.has(index));
}
