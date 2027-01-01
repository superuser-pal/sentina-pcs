import { createHash } from "node:crypto";

import type { EditsSwitch } from "./edits-switch.ts";
import type { Context } from "./eligibility.ts";
import { shownTitle } from "./first-list.ts";
import { factLabel, KEY_FACTS } from "./key-facts.ts";
import type { Note } from "./notes.ts";
import { emptiedText, namedTitle, renderedValue } from "./notion-corrections.ts";
import { shownProposal } from "./proposal-read.ts";
import { waitingProposals } from "./proposals.ts";
import { propertyName, propertyValue, spaceLanguage } from "./space-names.ts";
import { contextFor, requireSuppressions } from "./suppressions.ts";
import { brainChangedToo, DATABASE_FOR_TYPE, labelOf } from "./sync.ts";
import type { Workspace } from "./workspace.ts";
import { notionEditsTexts } from "../text/notion-edits.ts";

export const TAKEN_AT_MOST = 5;
const LINES_SHOWN = 10;
const VALUE_CAP = 300;
const LETTERS = "abcdefghijklmnopqrstuvwxyz";

export interface EditLine { letter: string; proposal: string; target: string; property: string; both: boolean; emptied: boolean }
export interface EditsQuestion { list: string; text: string; items: EditLine[]; deleted: { text: string; items: EditLine[] } }

type Item = Record<string, unknown>;

export const deletedFact = (item: Item): boolean => String(item.field).startsWith("facts.") && item.after === null;

export function letterOf(index: number): string {
  return index < LETTERS.length ? LETTERS[index]! : `${letterOf(Math.floor(index / LETTERS.length) - 1)}${LETTERS[index % LETTERS.length]}`;
}

const emptied = (item: Item): boolean => emptiedText(item.field, item.after);

export interface Shown { title: string; property: string; brain: string; notion: string; quoted: { brain: string; notion: string }; fresh: boolean }

function inQuotes(brain: string, notion: string): Shown["quoted"] {
  const say = notionEditsTexts();
  const quoted = (shown: string): string => shown === say.empty ? shown : say.quoted(shown);
  return { brain: quoted(brain), notion: quoted(notion) };
}

export function shownEdit(workspace: Workspace, item: Item, context: Context): Shown {
  const target = workspace.get(String(item.target));
  const property = String(item.property);
  const name = property.startsWith(`${KEY_FACTS}/`) ? factLabel(property.slice(KEY_FACTS.length + 1)) : propertyName(spaceLanguage(workspace.config), String(item.database), property);
  const value = (given: unknown): string => {
    if (given === null || given === undefined || (Array.isArray(given) && given.length === 0)) return notionEditsTexts().empty;
    return shownTitle(renderedValue(workspace, given, context), VALUE_CAP);
  };
  const [brain, notion] = [value(item.before), value(item.after)];
  return { title: shownTitle(target === undefined ? String(item.target) : namedTitle(target, context)), property: name, brain, notion, quoted: inQuotes(brain, notion), fresh: item.before === undefined };
}

export function shownLifecycle(workspace: Workspace, note: Note, was: string, now: string, context: Context): Shown {
  const language = spaceLanguage(workspace.config);
  const database = DATABASE_FOR_TYPE[note.type]!;
  const option = (value: string): string => String(propertyValue(language, database, "Lifecycle", labelOf(value)));
  return { title: shownTitle(namedTitle(note, context)), property: propertyName(language, database, "Lifecycle"), brain: option(was), notion: option(now), quoted: inQuotes(option(was), option(now)), fresh: false };
}

function question(items: readonly Item[], all: boolean, line: (item: Item) => string, heading: string, asks: string): string {
  if (items.length === 0) return "";
  const say = notionEditsTexts();
  const shown = all ? items : items.slice(0, LINES_SHOWN);
  return [heading, ...shown.map((item, index) => say.lettered(letterOf(index), line(item))), ...(shown.length < items.length ? [say.more(items.length - shown.length)] : []), asks].join("\n");
}

function headings(edits: EditsSwitch, count: number): { first: string; last: string } {
  const say = notionEditsTexts();
  const why = edits.on && count > TAKEN_AT_MOST ? "MANY" : edits.why;
  if (why === null || why === "OFF" || why === "NOT_ANSWERED") return { first: say.corrections(count), last: say.accept(count) };
  return { first: say.asks_first[why](count), last: say.take_all(count) };
}

export function editsQuestion(workspace: Workspace, all = false, edits: EditsSwitch = { on: false, why: "OFF" }): EditsQuestion {
  const waiting = waitingProposals(workspace, undefined).waiting.filter((item) => item.kind === "notion_correction");
  if (waiting.length === 0) return { list: "", text: "", items: [], deleted: { text: "", items: [] } };
  const say = notionEditsTexts();
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const both = new Set(waiting.filter((item) => { const note = workspace.get(String(item.target)); return note !== undefined && brainChangedToo(workspace, note, String(item.property)); }));
  const deleted = waiting.filter(deletedFact);
  const changed = waiting.filter((item) => !deletedFact(item));
  const lines = (items: readonly Item[]): EditLine[] => items.map((item, index) => ({ letter: letterOf(index), proposal: String(item.id), target: String(item.target), property: String(item.property), both: both.has(item), emptied: emptied(item) }));
  const line = (item: Item): string => {
    const { title, property, brain, notion, quoted, fresh } = shownEdit(workspace, item, context);
    if (emptied(item)) return say.emptied(title, property, quoted.brain);
    return both.has(item) ? say.both(title, property, quoted.brain, quoted.notion) : say.changed(title, property, fresh ? say.fresh : brain, notion);
  };
  const gone = (item: Item): string => { const { title, property, brain } = shownEdit(workspace, item, context); return say.gone(title, property, brain); };
  const { first, last } = headings(edits, changed.length);
  const one = changed.length === 1 ? changed[0] : undefined;
  const cantStay = changed.filter(emptied).length;
  const closing = cantStay === 0 ? last : cantStay === changed.length ? say.put_back(cantStay) : say.some_emptied(last);
  const asks = one !== undefined && !emptied(one) && both.has(one) ? say.which : closing;
  const whole = waiting.map((item) => workspace.get(String(item.id))!.attributes).map(({ id, before, after }) => [id, before ?? null, after ?? null]);
  return {
    list: createHash("sha256").update(JSON.stringify(whole)).digest("hex").slice(0, 16),
    text: question(changed, all, line, first, asks), items: lines(changed),
    deleted: { text: question(deleted, all, gone, say.deleted, say.remove(deleted.length)), items: lines(deleted) },
  };
}

export const asksAbout = ({ items, deleted }: EditsQuestion): string[] => [...items, ...deleted.items].map(({ proposal }) => proposal);

export const questionText = ({ text, deleted }: EditsQuestion): string => [text, deleted.text].filter((part) => part !== "").join("\n\n");

export function changedMeanwhile(workspace: Workspace, proposal: Note): string {
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const item = shownProposal(proposal, workspace, context).attributes;
  const { title, property, quoted } = shownEdit(workspace, item, context);
  const say = notionEditsTexts();
  if (emptied(item)) return say.late_emptied(title, property, quoted.brain);
  return deletedFact(item) ? say.late_gone(title, property, quoted.brain) : say.late(title, property, quoted.brain, quoted.notion);
}

export function cantStayEmpty(workspace: Workspace, proposal: Note): string {
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const { title, property, quoted } = shownEdit(workspace, shownProposal(proposal, workspace, context).attributes, context);
  return notionEditsTexts().cant_stay_empty(title, property, quoted.brain);
}
