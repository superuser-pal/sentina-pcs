import { createHash } from "node:crypto";

import { linkOf } from "./brief-lines.ts";
import { isRecord } from "./input.ts";
import { plainId } from "./notion-file.ts";
import { inlineOf, keysPaired } from "./page-form.ts";
import { staysEnglish } from "../text/language.ts";
import { processTexts } from "../text/processes.ts";

type Json = Record<string, unknown>;
export interface ProcessPage { title: string; description: string; markdown: string }
export type BesideKind = "image" | "file" | "page" | "database" | "link";
export interface Beside { kind: BesideKind; name: string; address: string }
export type Mark = "added" | "taken_out" | "was" | "now" | "moved_away" | "moved_here";
export interface Change { kind: Mark; line: string }
type Part = "title" | "description" | "text";
interface Row { part: Part; depth: number; says: string; shown: string; heading: boolean }
interface Marked { mark: Mark | null; row: Row }
export interface ProcessText { rows: Row[]; beside: Beside[] }

export class NotWhole extends Error {}

const INDENT = "  ";
const MENTIONS_SHORTENED_AT = 25;
const ONLY_LAYOUT = /^<\/?(?:columns?|synced_block(?:_reference)?|table_of_contents|empty-block|details)(?:\s[^>]*)?\/?>$/;
const CALLOUT = /^<callout(\s[^>]*)?>$/;
const DIVIDER = /^([-*_])(?:\s*\1){2,}$/;
const BLOCK_ATTRIBUTES = /(^|[^\\])\{(?:[a-z-]+="[^"]*"\s*)+\}$/;
const TAG = /(<\/?[a-zA-Z][\w-]*(?:\s(?:"[^"]*"|[^<>"])*)?\/?>)/;
const SIGN = /^(?:(-)\s+(?:\[([ xX])\]\s+)?|(\d+)\.\s+|#{1,6}\s+)/;
const READS_AS_A_SIGN = /^\\*(?:[-*]\s|#{1,6}\s|\d+\.\s|\||`{3}|\[[ xX]\]\s)/;
const FILES = new Set(["file", "pdf", "audio", "video", "embed", "image"]);
const PLACES = new Set(["page", "database"]);
const NO_SHAPE = /((?<=\p{Emoji})[\ufe0e\ufe0f]|[\n\t])|[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{DI}\u2800]/gu;
const READS_AS_A_MENTION = /\\*@(?=\[[^\]]*\]\()/g;
const READS_AS_A_BREAK = /\\*<br>/g;
const JOINS_AN_EMOJI = /(?<=[\p{Extended_Pictographic}\p{Emoji_Modifier}])\u200d(?=\p{Extended_Pictographic})/gu;
const NOTHING_TO_SEE = /[\u200b\u2060\ufeff\u00ad\ufe0e\ufe0f]/g;
const HOST_OF_NOTION = /(?:^|\.)(?:notionusercontent\.com|file\.notion\.(?:so|com)|notion-static\.com)$|^prod-files-secure\.s3[.a-z0-9-]*\.amazonaws\.com$/;
const BUCKET_OF_NOTION = /^s3[.a-z0-9-]*\.amazonaws\.com\/(?:secure\.notion-static\.com|prod-files-secure)\//;
const A_PAGE = /^[0-9a-f]{32}$/;
const OPENS_IT_ANOTHER_WAY = "pvs";
const MARKS = /^(b?)((?:i(?!mage))?)(s?)((?:mention|image|hollow|tag|c|m)?)(?:\((.*)\))?$/s;
const ASCII_SIGNS = /[!-/:-@[-`{-~]/g;

const indentOf = (row: string): number => /^\s*/.exec(row)![0].replaceAll("\t", INDENT).length;
const clean = (text: string): string => text.replace(NOTHING_TO_SEE, "").normalize("NFC");
const attribute = (tag: string, name: string): string => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? "";

function addressOf(url: string): string {
  const parsed = URL.parse(url, "https://www.notion.so");
  if (parsed === null) return linkOf(url);
  if (HOST_OF_NOTION.test(parsed.hostname) || BUCKET_OF_NOTION.test(`${parsed.hostname}${parsed.pathname}`)) return `${parsed.origin}${parsed.pathname}`;
  const page = linkOf(url);
  if (!A_PAGE.test(page) || A_PAGE.test(url)) return page;
  parsed.searchParams.delete(OPENS_IT_ANOTHER_WAY);
  return `${page}${parsed.search}${parsed.hash}`;
}

export function visible(text: string): string {
  const kept = text.replace(JOINS_AN_EMOJI, "\u0001");
  return kept.replace(NO_SHAPE, (character, stays?: string) => stays ?? (character === "\u0001" ? "\u200d" : `[U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}]`));
}

interface Piece { says: string; shown: string; struck: boolean; link: string }

function tagPiece(tag: string, name: string, beside: Beside[], inside: string): { says: string; shown: string } {
  const url = attribute(tag, "url") || attribute(tag, "src");
  const address = url === "" ? "" : addressOf(url);
  const words = clean(inside).trim();
  if (PLACES.has(name)) {
    beside.push({ kind: name as BesideKind, name: words, address });
    return { says: `<${name} ${address}>`, shown: `@[${words}](${address})` };
  }
  if (FILES.has(name)) {
    beside.push({ kind: "file", name: words, address });
    return { says: `<${name} ${address}>${words}`, shown: `@[${processTexts().file(name)}: ${words}](${address})` };
  }
  const rest = [...tag.matchAll(/\s([a-zA-Z-]+)="([^"]*)"/g)].filter(([, key]) => key !== "color").map(([, key, value]) => `${key}=${value}`).join(" ");
  const date = name === "mention-date" ? [attribute(tag, "start"), attribute(tag, "startTime"), attribute(tag, "end"), attribute(tag, "endTime")].filter((part) => part !== "").join(" ") : "";
  return { says: `<${name} ${rest}>`, shown: date !== "" ? `@${date}` : address !== "" ? `@[${words}](${address})` : `<${name} ${rest}>${words}` };
}

function namesOf(source: string): Map<string, string> {
  return new Map([...source.matchAll(/<mention-(?:page|database)\s[^>]*?url="([^"]*)"[^>]*>(.*?)<\/mention-/g)].map(([, url, name]) => [linkOf(url!), name!]));
}

interface Token { marks: string; text: string }

function tokensOf(line: string): Token[] {
  const [first = "", ...marked] = line.split("\u0001");
  const parts = [{ marks: "", text: first }, ...marked.map((part) => { const end = part.indexOf("\u0002"); return { marks: part.slice(0, end), text: part.slice(end + 1) }; })];
  return parts.flatMap(({ marks, text }) => {
    if (MARKS.exec(marks)?.[4] !== "tag") return [{ marks, text }];
    return text.split(TAG).map((piece, at) => ({ marks: at % 2 === 1 ? marks : marks.replace("tag", ""), text: piece }));
  }).filter(({ text }) => text !== "");
}

const nameOf = (tag: string): string => /^<\/?([a-zA-Z][\w-]*)/.exec(tag)![1]!.toLowerCase();

function saidOf(source: string, beside: Beside[]): Array<{ says: string; shown: string }> {
  const names = namesOf(source);
  return inlineOf(source, "notion", addressOf).split("\u0003").map((line) => {
    const pieces: Piece[] = [];
    const tokens = tokensOf(line);
    for (let at = 0; at < tokens.length; at += 1) {
      const { marks, text } = tokens[at]!;
      const [, , , s = "", kind = "", link = ""] = MARKS.exec(marks) ?? [];
      const struck = s !== "";
      let [says, shown] = [clean(text), clean(text).replace(READS_AS_A_MENTION, "\\$&").replace(READS_AS_A_BREAK, "\\$&")];
      let address = link;
      if (kind === "tag") {
        const name = nameOf(text);
        if (name === "unknown") throw new NotWhole();
        if (name === "span") continue;
        const end = text.endsWith("/>") ? -1 : tokens.findIndex((token, index) => index > at && token.text.toLowerCase() === `</${name}>`);
        const within = end < 0 ? [] : tokens.slice(at + 1, end).filter((token) => !(token.text.startsWith("<") && MARKS.exec(token.marks)?.[4] === "tag" && nameOf(token.text) === "span"));
        const named = PLACES.has(name) || name.startsWith("mention-");
        const plain = within.every((token) => ["", "c"].includes(MARKS.exec(token.marks)?.[4] ?? "") && MARKS.exec(token.marks)?.[3] === "" && MARKS.exec(token.marks)?.[5] === undefined);
        if (text.startsWith("</") || (end < 0 && !text.endsWith("/>")) || (end > 0 && !named && !(FILES.has(name) && plain))) throw new NotWhole();
        const inside = end < 0 ? "" : tokens.slice(at + 1, end).filter((token) => !token.text.startsWith("<")).map((token) => token.text).join("");
        ({ says, shown } = tagPiece(text, name, beside, inside));
        if (end > 0) at = end;
      } else if (kind === "image") {
        const cut = text.lastIndexOf("](");
        address = addressOf(text.slice(cut + 2).trim());
        const name = clean(text.slice(0, cut));
        beside.push({ kind: "image", name, address });
        pieces.push({ says: `![${name}](${address})`, shown: `@[${processTexts().file("image")}: ${name}](${address})`, struck, link: "" });
        continue;
      } else if (kind === "mention") {
        const page = text.trim();
        const name = clean(names.get(page) ?? "").replace(/\\(.)/g, "$1");
        const space = text.endsWith(" ") ? " " : "";
        beside.push({ kind: "page", name, address: page });
        [says, shown] = [staysEnglish(`<mention ${page}>${space}`), `@[${name}](${page})${space}`];
      } else if (kind === "m") [says, shown] = [`$${says}$`, `$${shown}$`];
      const before = pieces.at(-1);
      if (before !== undefined && before.struck === struck && before.link === address) { before.says += says; before.shown += shown; } else pieces.push({ says, shown, struck, link: address });
    }
    for (const { link, shown } of pieces) if (link !== "") beside.push({ kind: "link", name: shown.trim(), address: link });
    const written = (key: "says" | "shown"): string => pieces.map((piece, at) => {
      const before = key === "shown" && (pieces[at + 1]?.link ?? "") !== "" ? piece[key].replace(/@$/, "\\@") : piece[key];
      const words = before.trimEnd();
      const after = before.slice(words.length);
      const linked = piece.link === "" ? words : `[${words}](${piece.link})`;
      return `${piece.struck && linked !== "" ? `~~${linked}~~` : linked}${after}`;
    }).join("").replace(/ {2,}/g, " ").trim();
    return { says: written("says"), shown: written("shown") };
  });
}

function rowsOf(source: string, part: Row["part"], beside: Beside[]): Row[] {
  const lines = source.replace(/[\u0001-\u0003]/g, "\ufffd").replaceAll("\r\n", "\n").split("\n");
  const rows: Row[] = [];
  let open: number[] = [];
  let icon = "";
  let steps: number[] = [];
  const closeTo = (indent: number): void => { open = open.filter((outer) => outer < indent); };
  const add = (indent: number, says: string, shown: string, heading = false): void => {
    closeTo(indent);
    const mark = icon === "" ? "" : `${icon} `;
    icon = "";
    rows.push({ part, depth: open.length, says: `${mark}${says}`, shown: `${mark}${shown}`, heading });
    open.push(indent);
  };
  for (let at = 0; at < lines.length; at += 1) {
    const line = lines[at]!;
    const trimmed = line.trim();
    const indent = indentOf(line);
    if (trimmed === "") continue;
    const fence = /^(`{3,})[^`]*$/.exec(trimmed)?.[1];
    if (fence !== undefined) {
      const margin = /^\s*/.exec(line)![0];
      let end = at + 1;
      while (end < lines.length && lines[end]!.trim() !== fence) end += 1;
      if (end === lines.length) throw new NotWhole();
      const code = lines.slice(at + 1, end).map((each) => each.startsWith(margin) ? each.slice(margin.length) : each.trimStart()).join("\n");
      add(indent, `\`\`\`${code}`, `\`\`\`\n${code}\n\`\`\``);
      steps = [];
      at = end;
      continue;
    }
    if (/^<table(?:\s[^>]*)?>$/.test(trimmed)) {
      closeTo(indent);
      let cells: Array<{ says: string; shown: string }> = [];
      for (at += 1; lines[at]?.trim() !== "</table>"; at += 1) {
        if (at >= lines.length) throw new NotWhole();
        const inside = lines[at]!.trim();
        const cell = /^<td(?:\s[^>]*)?>(.*)<\/td>$/.exec(inside)?.[1];
        if (cell !== undefined) {
          const said = saidOf(cell, beside);
          const joined = (key: "says" | "shown", between: string): string => said.map((each) => each[key].replaceAll("|", "\\|")).join(between);
          cells.push({ says: joined("says", "\n"), shown: joined("shown", "<br>") });
        } else if (inside === "</tr>") {
          while (cells.at(-1)?.says === "") cells.pop();
          if (cells.length > 0) add(indent, `|${cells.map(({ says }) => says).join("|")}|`, `| ${cells.map(({ shown }) => shown).join(" | ")} |`);
          cells = [];
        } else if (!/^(?:<tr(?:\s[^>]*)?>|<\/?colgroup>|<col(?:\s[^>]*)?>|)$/.test(inside)) throw new NotWhole();
      }
      steps = [];
      continue;
    }
    const callout = CALLOUT.exec(trimmed);
    if (callout !== null) { closeTo(indent); icon = clean(attribute(callout[1] ?? "", "icon")); continue; }
    if (trimmed === "</callout>") { if (icon !== "") { const alone = icon; icon = ""; add(indent, alone, alone); } closeTo(indent); continue; }
    if (ONLY_LAYOUT.test(trimmed) || DIVIDER.test(trimmed)) { closeTo(indent); continue; }
    let rest = (/^<summary(?:\s[^>]*)?>(.*)<\/summary>$/.exec(trimmed)?.[1] ?? trimmed).replace(BLOCK_ATTRIBUTES, "$1").trimEnd();
    const sign = SIGN.exec(rest);
    const number = sign?.[3] === undefined ? null : Number(sign[3]);
    closeTo(indent);
    const level = open.length;
    const next = number !== null && (number === 1 || number === (steps[level] ?? 0) + 1);
    steps = steps.slice(0, number === null ? level : level + 1);
    if (number !== null) { while (steps.length < level) steps.push(0); steps[level] = number; }
    const ticked = (sign?.[2] ?? " ").toLowerCase() === "x";
    if (sign !== null && (number === null || next)) rest = rest.slice(sign[0].length);
    const shownSign = sign === null || (number !== null && !next) ? "" : sign[2] !== undefined ? `- [${ticked ? "x" : " "}] ` : sign[1] !== undefined ? "- " : sign[0];
    const counts = sign?.[1] !== undefined && sign[2] === undefined && /^\d/.test(rest) ? "- " : "";
    const literal = (shown: string): string => part === "text" && (number === null || next) && READS_AS_A_SIGN.test(shown) ? `\\${shown}` : shown;
    const [first, ...more] = saidOf(rest, beside);
    if (first!.says !== "" || ticked) add(indent, `${ticked ? "[x] " : counts}${first!.says}`, `${shownSign}${literal(first!.shown)}`, sign?.[0]!.startsWith("#") === true);
    for (const each of more) if (each.says !== "") add(indent, each.says, literal(each.shown));
  }
  return rows;
}

export function processText({ title, description, markdown }: ProcessPage): ProcessText {
  const beside: Beside[] = [];
  const rows = [...rowsOf(escaped(title.replace(/\s+/g, " ")), "title", beside), ...rowsOf(description, "description", beside), ...rowsOf(markdown, "text", beside)];
  const once = beside.filter((each, at) => beside.findIndex((other) => other.kind === each.kind && other.address === each.address) === at);
  return { rows, beside: once.map((each) => ({ ...each, name: visible(each.name) })) };
}

const keyOf = ({ part, depth, says }: Row): string => `${part} ${depth} ${says}`;
const lineOf = ({ depth, shown }: Row): string => visible(shown).split("\n").map((line) => `${INDENT.repeat(depth)}${line}`).join("\n");
const saidRows = ({ rows }: ProcessText): Row[] => rows.filter(({ part }) => part !== "title");

export const printOf = ({ rows }: ProcessText): string => `sha256:${createHash("sha256").update(JSON.stringify(rows.map(keyOf))).digest("hex")}`;
export const saysNothing = (text: ProcessText): boolean => saidRows(text).length === 0;
export function shownText({ rows }: ProcessText): string {
  const parts = (["description", "text"] as const).map((part) => [processTexts().part[part], rows.filter((row) => row.part === part).map(lineOf)] as const).filter(([, lines]) => lines.length > 0);
  return parts.flatMap(([name, lines]) => parts.length === 1 ? lines : [name, ...lines]).join("\n");
}

function over(rows: readonly Row[], at: number): string | null {
  const { depth, heading } = rows[at]!;
  for (let above = at - 1; above >= 0; above -= 1) if (depth > 0 ? rows[above]!.depth < depth : rows[above]!.heading && !heading) return rows[above]!.says;
  return null;
}

function stayedOf(before: readonly Row[], after: readonly Row[]): Array<[own: number, old: number]> {
  const has = (rows: readonly Row[], says: string | null): boolean => says !== null && rows.some((row) => row.says === says);
  return (keysPaired(after.map(keyOf), before.map(keyOf)) ?? []).filter(([own, old]) => {
    const [now, was] = [over(after, own), over(before, old)];
    return now === was || (!has(after, was) && !has(before, now));
  }).sort(([a], [b]) => a - b);
}

export function markedRows(approved: ProcessText, now: ProcessText): Marked[] {
  const gaps = (["title", "description", "text"] as const).flatMap((part) => {
    const [before, after] = [approved.rows.filter((row) => row.part === part), now.rows.filter((row) => row.part === part)];
    let [ownAt, oldAt] = [0, 0];
    return [...stayedOf(before, after), [after.length, before.length] as const].map(([own, old]) => {
      const gap = { gone: before.slice(oldAt, old), come: after.slice(ownAt, own), stayed: after.slice(own, own + 1) };
      [ownAt, oldAt] = [own + 1, old + 1];
      return gap;
    });
  });
  const left = gaps.flatMap(({ gone }) => gone);
  const moved = new Set<Row>();
  for (const row of gaps.flatMap(({ come }) => come)) {
    const twin = left.findIndex((old) => old.says === row.says);
    if (twin >= 0) { moved.add(row); moved.add(left[twin]!); left.splice(twin, 1); }
  }
  return gaps.flatMap(({ gone, come, stayed }) => {
    const rewritten = gone.length === come.length && ![...gone, ...come].some((row) => moved.has(row));
    const marked: Marked[] = rewritten ? gone.flatMap((row, at): Marked[] => [{ mark: "was", row }, { mark: "now", row: come[at]! }])
      : [...gone.map((row): Marked => ({ mark: moved.has(row) ? "moved_away" : "taken_out", row })), ...come.map((row): Marked => ({ mark: moved.has(row) ? "moved_here" : "added", row }))];
    return [...marked, ...stayed.map((row): Marked => ({ mark: null, row }))];
  });
}

export const changesOf = (marked: readonly Marked[]): Change[] => marked.flatMap(({ mark, row }) => mark === null ? [] : [{ kind: mark, line: visible(row.shown) }]);

export function markedText(marked: readonly Marked[]): string {
  const { mark: names, part: parts } = processTexts();
  const width = Math.max(...Object.values(names).map((name) => name.length)) + 2;
  const named = marked.some(({ row }) => row.part === "description");
  return (["title", "description", "text"] as const).flatMap((part) => {
    const own = marked.filter(({ row }) => row.part === part);
    if (own.length === 0 || (part === "title" && own.every(({ mark }) => mark === null))) return [];
    return [...(named || part === "title" ? [parts[part]] : []), ...own.flatMap(({ mark, row }) => lineOf(row).split("\n").map((line) => `${(mark === null ? "" : names[mark]).padEnd(width)}${line}`))];
  }).join("\n");
}

function escaped(text: string): string { return text.replace(ASCII_SIGNS, "\\$&"); }

function richMarkdown(items: readonly unknown[]): string {
  return items.filter(isRecord).map((item) => {
    const words = typeof item.plain_text === "string" ? item.plain_text : "";
    const struck = isRecord(item.annotations) && item.annotations.strikethrough === true;
    const crossed = (said: string): string => struck ? `~~${said}~~` : said;
    const mention = isRecord(item.mention) ? item.mention : null;
    const target = (kind: string): string => isRecord(mention?.[kind]) && typeof (mention![kind] as Json).id === "string" ? (mention![kind] as Json).id as string : "";
    if (target("page") !== "" || target("database") !== "") return crossed(staysEnglish(`<mention-page url="https://www.notion.so/${plainId(target("page") || target("database"))}">${words.replace(/[<>\n]/g, " ")}</mention-page>`));
    if (target("user") !== "") return crossed(staysEnglish(`<mention-user url="user://${target("user")}">${words.replace(/[<>\n]/g, " ")}</mention-user>`));
    const href = typeof item.href === "string" && item.href !== "" ? item.href : null;
    return words.split("\n").map((line) => {
      if (line.trim() === "") return line;
      const [, before, said, after] = /^(\s*)(.*?)(\s*)$/.exec(line)!;
      const linked = href === null ? escaped(said!) : `[${escaped(said!)}](<${href}>)`;
      return `${before}${crossed(linked)}${after}`;
    }).join("\n");
  }).join("");
}

export function pageOf(page: Json, markdown: string): ProcessPage {
  const properties = Object.entries(isRecord(page.properties) ? page.properties : {}).filter((entry): entry is [string, Json] => isRecord(entry[1]));
  const title = properties.find(([, property]) => property.type === "title")?.[1].title;
  const about = properties.find(([name, property]) => property.type === "rich_text" && ["description", "descripción"].includes(name.normalize("NFC").toLowerCase()))?.[1].rich_text;
  const pieces = Array.isArray(about) ? about : [];
  if (pieces.filter((piece) => isRecord(piece) && piece.type === "mention").length >= MENTIONS_SHORTENED_AT) throw new NotWhole();
  return { title: (Array.isArray(title) ? title : []).filter(isRecord).map(({ plain_text }) => String(plain_text ?? "")).join(""), description: richMarkdown(pieces), markdown };
}
