import { isRecord } from "./input.ts";
import { databaseId } from "./modules.ts";
import { ok, ReadStopped, statusOf, type Reader } from "./notion-read.ts";
import { pageKey } from "./weekly-additions.ts";

type Kind = "pages" | "databases" | "data_sources" | "blocks";
interface Place { kind: Kind; id: string }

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
  private readonly inside = new Map<string, boolean>();
  private readonly areas: string;

  constructor(reader: Reader, config: Record<string, unknown>) {
    this.reader = reader;
    this.areas = databaseId(config, "areas");
    const notion = isRecord(config.notion) ? config.notion : {};
    for (const id of isRecord(notion.databases) ? Object.values(notion.databases) : []) if (pageKey(id) !== "") this.inside.set(pageKey(id), true);
  }

  async findTop(): Promise<void> {
    if (this.areas === "") return;
    const brainData = await this.pageRightAbove({ kind: "databases", id: this.areas });
    if (brainData === null) return;
    const top = await this.pageRightAbove({ kind: "pages", id: brainData }) ?? brainData;
    this.inside.set(pageKey(top), true);
  }

  async holds(database: string, parent: unknown): Promise<boolean> {
    const climbed = [pageKey(database)];
    let answer = this.inside.get(climbed[0]!);
    for (let place = placeIn(parent); answer === undefined; place = await this.above(place)) {
      if (place === null || climbed.includes(pageKey(place.id))) { answer = false; break; }
      answer = this.inside.get(pageKey(place.id));
      climbed.push(pageKey(place.id));
      if (answer !== undefined) break;
    }
    for (const key of climbed) this.inside.set(key, answer);
    return answer;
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

  private async above({ kind, id }: Place): Promise<Place | null> {
    const answer = await this.reader.request("GET", `/${kind}/${id}`);
    if (answer !== null && CANT_BE_OPENED.has(answer.status)) return null;
    if (!ok(answer)) throw new ReadStopped("answer", statusOf(answer));
    return placeIn((answer.body as { parent?: unknown }).parent);
  }
}
