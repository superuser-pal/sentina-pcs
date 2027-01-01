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
export interface Change { kind: "added" | "taken_out" | "moved"; line: string }
interface Row { part: "title" | "description" | "text"; depth: number; says: string; shown: string }
export interface ProcessText { rows: Row[]; beside: Beside[] }

export class NotWhole extends Error {}

const INDENT = "  ";
const MENTIONS_SHORTENED_AT = 25;
const ONLY_LAYOUT = /^<\/?(?:columns?|synced_block(?:_reference)?|table_of_contents|empty-block|details)(?:\s[^>]*)?\/?>$/;
const CALLOUT = /^<callout(\s[^>]*)?>$/;
const DIVIDER = /^([-*_])(?:\s*\1){2,}$/;
const BLOCK_ATTRIBUTES = /(^|[^\\])\{(?:[a-z-]+="[^"]*"\s*)+\}$/;
const TAG = /(<\/?[a-zA-Z][\w-]*(?:\s(?:"[^"]*"|[^<>"])*)?\/?>)/;
const SIGN = /^(?:([-*+])\s+(?:\[([ xX])\]\s+)?|(\d+)\.\s+|#{1,6}\s+)/;
const FILES = new Set(["file", "pdf", "audio", "video", "embed", "image"]);
const PLACES = new Set(["page", "database"]);
const NO_SHAPE = /\p{Cf}/gu;
const JOINS_AN_EMOJI = /(?<=[\p{Extended_Pictographic}\p{Emoji_Modifier}])\u200d(?=\p{Extended_Pictographic})/gu;
const NOTHING_TO_SEE = /[\u200b\u2060\ufeff\u00ad\ufe0e\ufe0f]/g;
const SIGNED_BY_NOTION = /(?:^|\.)(?:notionusercontent\.com|file\.notion\.(?:so|com)|notion-static\.com|amazonaws\.com)$/;
const MARKS = /^(b?)((?:i(?!mage))?)(s?)((?:mention|image|hollow|tag|c|m)?)(?:\((.*)\))?$/s;
const ASCII_SIGNS = /[!-/:-@[-`{-~]/g;

const indentOf = (row: string): number => /^\s*/.exec(row)![0].replaceAll("\t", INDENT).length;
const clean = (text: string): string => text.replace(NOTHING_TO_SEE, "").normalize("NFC");
const attribute = (tag: string, name: string): string => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? "";

function addressOf(url: string): string {
  const parsed = URL.parse(url);
  if (parsed === null || !SIGNED_BY_NOTION.test(parsed.hostname)) return linkOf(url);
  return `${parsed.origin}${parsed.pathname}`;
}

export function visible(text: string): string {
  const kept = text.replace(JOINS_AN_EMOJI, "\u0001");
  return kept.replace(NO_SHAPE, (character) => `[U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}]`).replaceAll("\u0001", "\u200d");
}

interface Piece { says: string; shown: string; struck: boolean; link: string }

function tagPiece(tag: string, name: string, beside: Beside[], inside: string): { says: string; shown: string } {
  const url = attribute(tag, "url") || attribute(tag, "src");
  const address = url === "" ? "" : addressOf(url);
  const words = clean(inside).trim();
  if (PLACES.has(name)) {
    beside.push({ kind: name as BesideKind, name: words, address });
    return { says: `<${name} ${address}>`, shown: `[${words}](${address})` };
  }
  if (FILES.has(name)) {
    beside.push({ kind: "file", name: words, address });
    return { says: `<${name} ${address}>${words}`, shown: `[${processTexts().file(name)}: ${words}](${address})` };
  }
  const rest = [...tag.matchAll(/\s([a-zA-Z-]+)="([^"]*)"/g)].filter(([, key]) => key !== "color").map(([, key, value]) => `${key}=${value}`).join(" ");
  const date = name === "mention-date" ? [attribute(tag, "start"), attribute(tag, "startTime"), attribute(tag, "end"), attribute(tag, "endTime")].filter((part) => part !== "").join(" ") : "";
  return { says: `<${name} ${rest}>`, shown: date || words || `<${name} ${rest}>` };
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
  return inlineOf(source, "notion").split("\u0003").map((line) => {
    const pieces: Piece[] = [];
    const tokens = tokensOf(line);
    for (let at = 0; at < tokens.length; at += 1) {
      const { marks, text } = tokens[at]!;
      const [, , , s = "", kind = "", link = ""] = MARKS.exec(marks) ?? [];
      const struck = s !== "";
      let [says, shown] = [clean(text), clean(text)];
      let address = link === "" ? "" : addressOf(link);
      if (kind === "tag") {
        const name = nameOf(text);
        if (name === "unknown") throw new NotWhole();
        if (name === "span" || text.startsWith("</")) continue;
        const end = text.endsWith("/>") ? -1 : tokens.findIndex((token, index) => index > at && token.text.toLowerCase() === `</${name}>`);
        const inside = end < 0 ? "" : tokens.slice(at + 1, end).filter((token) => !token.text.startsWith("<")).map((token) => token.text).join("");
        ({ says, shown } = tagPiece(text, name, beside, inside));
        if (end > 0) at = end;
      } else if (kind === "image") {
        const cut = text.lastIndexOf("](");
        address = addressOf(text.slice(cut + 2).trim());
        const name = clean(text.slice(0, cut));
        beside.push({ kind: "image", name, address });
        pieces.push({ says: `![${name}](${address})`, shown: `[${processTexts().file("image")}: ${name}](${address})`, struck, link: "" });
        continue;
      } else if (kind === "mention") {
        const page = text.trim();
        const name = clean(names.get(page) ?? "").replace(/\\(.)/g, "$1");
        const space = text.endsWith(" ") ? " " : "";
        beside.push({ kind: "page", name, address: page });
        [says, shown] = [staysEnglish(`<mention ${page}>${space}`), `[${name}](${page})${space}`];
      } else if (kind === "m") [says, shown] = [`$${says}$`, `$${shown}$`];
      const before = pieces.at(-1);
      if (before !== undefined && before.struck === struck && before.link === address) { before.says += says; before.shown += shown; } else pieces.push({ says, shown, struck, link: address });
    }
    for (const { link, shown } of pieces) if (link !== "") beside.push({ kind: "link", name: shown.trim(), address: link });
    const written = (key: "says" | "shown"): string => pieces.map((piece) => {
      const words = piece[key].trimEnd();
      const after = piece[key].slice(words.length);
      const linked = piece.link === "" ? words : `[${words}](${piece.link})`;
      return `${piece.struck && linked !== "" ? `~~${linked}~~` : linked}${after}`;
    }).join("").replace(/ {2,}/g, " ").trim();
    return { says: written("says"), shown: written("shown") };
  });
}

function rowsOf(source: string, part: Row["part"], beside: Beside[]): Row[] {
  const lines = source.replace(/[\u0001-\u0003]/g, "\ufffd").split("\n");
  const rows: Row[] = [];
  let open: number[] = [];
  let icon = "";
  let steps: number[] = [];
  const closeTo = (indent: number): void => { open = open.filter((outer) => outer < indent); };
  const add = (indent: number, says: string, shown: string): void => {
    closeTo(indent);
    const mark = icon === "" ? "" : `${icon} `;
    icon = "";
    rows.push({ part, depth: open.length, says: `${mark}${says}`, shown: `${mark}${shown}` });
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
          cells.push({ says: joined("says", "\n"), shown: joined("shown", " / ") });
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
    while (/^>(?:\s|$)/.test(rest)) rest = rest.slice(1).trimStart();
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
    const [first, ...more] = saidOf(rest, beside);
    if (first!.says !== "" || ticked) add(indent, `${ticked ? "[x] " : ""}${first!.says}`, `${shownSign}${first!.shown}`);
    for (const each of more) if (each.says !== "") add(indent, each.says, each.shown);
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
export const shownText = (text: ProcessText): string => saidRows(text).map(lineOf).join("\n");

export function changesBetween(approved: ProcessText, now: ProcessText): Change[] {
  const [before, after] = [approved.rows, now.rows];
  const pairs = keysPaired(after.map(keyOf), before.map(keyOf)) ?? [];
  const stayed = { before: new Set(pairs.map(([, old]) => old)), after: new Set(pairs.map(([own]) => own)) };
  const gone = before.filter((_, at) => !stayed.before.has(at));
  const added = after.filter((_, at) => !stayed.after.has(at));
  const moved = new Set<Row>();
  for (const row of added) {
    const twin = gone.findIndex((old) => old.says === row.says);
    if (twin >= 0) { gone.splice(twin, 1); moved.add(row); }
  }
  const said = (kind: Change["kind"], row: Row): Change => ({ kind, line: visible(row.shown) });
  return [...gone.map((row) => said("taken_out", row)), ...added.map((row) => said(moved.has(row) ? "moved" : "added", row))];
}

function escaped(text: string): string { return text.replace(ASCII_SIGNS, "\\$&"); }

function richMarkdown(items: readonly unknown[]): string {
  return items.filter(isRecord).map((item) => {
    const words = typeof item.plain_text === "string" ? item.plain_text : "";
    const mention = isRecord(item.mention) ? item.mention : null;
    const target = (kind: string): string => isRecord(mention?.[kind]) && typeof (mention![kind] as Json).id === "string" ? (mention![kind] as Json).id as string : "";
    if (target("page") !== "" || target("database") !== "") return staysEnglish(`<mention-page url="https://www.notion.so/${plainId(target("page") || target("database"))}">${words.replace(/[<>\n]/g, " ")}</mention-page>`);
    if (target("user") !== "") return staysEnglish(`<mention-user url="user://${target("user")}">${words.replace(/[<>\n]/g, " ")}</mention-user>`);
    const struck = isRecord(item.annotations) && item.annotations.strikethrough === true;
    const href = typeof item.href === "string" && item.href !== "" ? item.href : null;
    return words.split("\n").map((line) => {
      if (line.trim() === "") return line;
      const [, before, said, after] = /^(\s*)(.*?)(\s*)$/.exec(line)!;
      const linked = href === null ? escaped(said!) : `[${escaped(said!)}](<${href}>)`;
      return `${before}${struck ? `~~${linked}~~` : linked}${after}`;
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
