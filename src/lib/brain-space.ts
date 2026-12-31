import { isRecord } from "./input.ts";
import { databaseId } from "./modules.ts";
import { ok, ReadStopped, statusOf, type NotionAnswer, type Reader } from "./notion-read.ts";
import { pageKey } from "./weekly-additions.ts";

type Kind = "pages" | "databases" | "data_sources" | "blocks";
interface Place { kind: Kind; id: string }
export interface Listed { source: string; id: string; parent: unknown }

export const PLACES_ASKED = 20;
const PARENTS = [["database_id", "databases"], ["data_source_id", "data_sources"], ["page_id", "pages"], ["block_id", "blocks"]] as const;
const CANT_BE_OPENED = new Set([403, 404]);

function placeIn(parent: unknown): Place | null {
  if (!isRecord(parent)) return null;
  for (const [field, kind] of PARENTS) {
    const id = parent[field];
    if (typeof id === "string") return { kind, id };
  }
  return null;
}

export class BrainSpace {
  private readonly reader: Reader;
  private readonly inside = new Set<string>();
  private readonly answers = new Map<string, NotionAnswer | null>();
  private readonly over = new Map<string, Place | null>();
  private readonly areas: string;

  constructor(reader: Reader, config: Record<string, unknown>, pages: readonly string[]) {
    this.reader = reader;
    this.areas = databaseId(config, "areas");
    const notion = isRecord(config.notion) ? config.notion : {};
    for (const id of [...(isRecord(notion.databases) ? Object.values(notion.databases) : []), ...pages]) if (pageKey(id) !== "") this.inside.add(pageKey(id));
  }

  async ask({ kind, id }: Place): Promise<NotionAnswer | null> {
    const key = pageKey(id);
    if (!this.answers.has(key)) this.answers.set(key, await this.reader.request("GET", `/${kind}/${id}`));
    return this.answers.get(key)!;
  }

  async holding(listed: readonly Listed[], asked: readonly Listed[]): Promise<{ held: Set<string>; whole: boolean }> {
    if (asked.length === 0) return { held: new Set(), whole: true };
    for (const { source, id, parent } of listed) {
      this.over.set(pageKey(source), { kind: "databases", id });
      this.over.set(pageKey(id), placeIn(parent));
    }
    await this.findTop();
    for (let room = PLACES_ASKED; ;) {
      const found = asked.map(({ id }) => ({ id, at: this.climb(id) }));
      const next = [...new Map(found.flatMap(({ at }) => typeof at === "boolean" ? [] : [[pageKey(at.id), at] as const])).values()];
      if (next.length === 0 || room === 0) return { held: new Set(found.filter(({ at }) => at === true).map(({ id }) => id)), whole: next.length === 0 };
      const now = next.slice(0, room);
      room -= now.length;
      let stopped: unknown = null;
      for (const place of now) await this.above(place).catch((error: unknown) => { stopped = error; });
      if (stopped !== null) throw stopped;
    }
  }

  private async findTop(): Promise<void> {
    const brainData = await this.pageRightAbove({ kind: "databases", id: this.areas });
    if (brainData === null) return;
    this.inside.add(pageKey(await this.pageRightAbove({ kind: "pages", id: brainData }) ?? brainData));
  }

  private climb(database: string): boolean | Place {
    const passed = new Set<string>();
    for (let key = pageKey(database); ;) {
      if (this.inside.has(key)) return true;
      passed.add(key);
      const place = this.over.get(key);
      if (place === null || place === undefined || passed.has(pageKey(place.id))) return false;
      key = pageKey(place.id);
      if (!this.inside.has(key) && !this.over.has(key)) return place;
    }
  }

  private async pageRightAbove(from: Place): Promise<string | null> {
    const climbed = new Set<string>();
    for (let place = await this.above(from); place !== null && !climbed.has(pageKey(place.id)); place = await this.above(place)) {
      if (place.kind === "pages") return place.id;
      if (place.kind !== "blocks") return null;
      climbed.add(pageKey(place.id));
    }
    return null;
  }

  private async above(place: Place): Promise<Place | null> {
    const key = pageKey(place.id);
    const known = this.over.get(key);
    if (known !== undefined) return known;
    const answer = await this.ask(place);
    const closed = answer !== null && CANT_BE_OPENED.has(answer.status);
    if (!closed && !ok(answer)) throw new ReadStopped("answer", statusOf(answer));
    const parent = closed ? null : placeIn((answer?.body as { parent?: unknown }).parent);
    this.over.set(key, parent);
    return parent;
  }
}
