import { staysEnglish } from "../text/language.ts";
import { isRecord } from "./input.ts";

export const READ_A_DATABASE = staysEnglish("The ids in notion.databases and notion.tasks.database are databases', not data sources': Notion answers 404 to a data source call with one. To read the rows, retrieve the database with its id first (API-retrieve-a-database, or notion-fetch on the hosted connection), then query the data source whose id it gives.");

export function hasDatabaseId(notion: unknown): boolean {
  if (!isRecord(notion)) return false;
  const { databases, tasks } = notion;
  const ids = [...(isRecord(databases) ? Object.values(databases) : []), isRecord(tasks) ? tasks.database : ""];
  return ids.some((id) => typeof id === "string" && id !== "");
}
