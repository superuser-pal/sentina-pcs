import { createGuard, Refused as OutsideTheCopy } from "../../eval/guard/guard.mjs";
import { NOTION_PACE, Reader } from "../../src/lib/notion-read.ts";
import { NOTION_API, notionRequest } from "../../src/lib/notion-token.ts";
import { idIn, readRoots, titleOf } from "../../src/lib/space-read.ts";
import { plain, Refused } from "./text.mjs";

const PATHS = { page: "pages", row: "pages", template: "pages", database: "databases", data_source: "data_sources" };
const REAL = { base: NOTION_API, pace: NOTION_PACE };

export function connect({ token, copyRoot, notion = REAL, log = () => {} }) {
  if (!token) throw new Refused("NOTION_TOKEN isn't set. It is the token of the connection that has only the copy");
  const reader = new Reader((method, path, body) => notionRequest(notion.base, token, method, path, body), notion.pace);
  const guard = createGuard({ root: copyRoot, token, base: notion.base, pause: notion.pace.interval, log });
  return { reader, guard };
}

export function pageIn(given) {
  const id = idIn(given);
  if (id === null) throw new Refused(`${given} is not a link to a Notion page, nor its id`);
  return id;
}

const statusSaid = (answer) => answer === null ? "Notion gave no answer" : `Notion answered ${answer.status}`;

export async function requireTheCopy({ reader }, copyRoot) {
  const answer = await reader.request("GET", `/pages/${copyRoot}`);
  if (answer?.status !== 200) throw new Refused(`the connection can't open the copy's top page (${statusSaid(answer)})`);
  if (answer.body.in_trash === true) throw new Refused("the copy's top page is in the trash");
  return answer.body;
}

export async function requireOnlyTheCopy({ reader, guard }, { top, originals, known = new Set() }) {
  const parent = top.parent ?? {};
  const above = parent.type === "page_id" || parent.type === "block_id" || parent.type === "database_id" || parent.type === "data_source_id" ? plain(parent[parent.type]) : null;
  if (above !== null && originals.some(({ id }) => id === above)) throw new Refused("the copy is inside the original. Move it out in Notion, then start again");
  if (above === null && parent.type !== "workspace") throw new Refused("Notion doesn't say what the copy's top page is in, so it can't be shown to be outside the original");
  if (above !== null) {
    const kind = { page_id: "pages", block_id: "blocks", database_id: "databases", data_source_id: "data_sources" }[parent.type];
    const answer = await reader.request("GET", `/${kind}/${above}`);
    if (answer?.status !== 404) throw new Refused(`the connection isn't shown to stop at the copy: asked for what is above it, ${statusSaid(answer)}, not 404`);
  }
  for (const { id, kind, title } of originals) {
    const answer = await reader.request("GET", `/${PATHS[kind]}/${id}`);
    if (answer?.status === 200) throw new Refused(`this connection can open the original: "${title}" (${kind}). In Notion, take the original away from it and leave it only the copy`);
    if (answer?.status !== 404) throw new Refused(`it isn't sure that this connection can't open the original: for "${title}" (${kind}) ${statusSaid(answer)}, not 404`);
  }
  for (let cursor; ;) {
    const answer = await reader.request("POST", "/search", { page_size: 100, ...(cursor === undefined ? {} : { start_cursor: cursor }) });
    const { results, has_more: more, next_cursor: next } = answer?.status === 200 ? answer.body : {};
    if (!Array.isArray(results) || typeof more !== "boolean" || (more && (typeof next !== "string" || next === cursor))) throw new Refused(`the list of what this connection can see couldn't be read whole (${statusSaid(answer)})`);
    for (const each of results) {
      if (known.has(plain(each.id ?? ""))) continue;
      const kind = PATHS[each.object];
      if (kind === undefined) throw new Refused(`this connection sees something that isn't a page or a database (${each.object})`);
      await guard.requireInside(`/${kind}/${each.id}`).catch((error) => {
        if (error instanceof OutsideTheCopy) throw new Refused(`this connection can also see "${titleOf(each) || "something with no title"}", outside the copy. Leave it only the copy`);
        throw new Refused(`"${titleOf(each) || each.id}" can't be shown to be inside the copy (${error.message.slice(0, 120)})`);
      });
    }
    if (!more) return;
    cursor = next;
  }
}

export async function readCopy({ reader }, copyRoot) {
  const copy = await readRoots(reader, [{ id: copyRoot, kind: "page", above: "not_asked" }]);
  if (!copy.complete) throw new Refused("the copy couldn't be read whole, so a way back to the original could be in what is missing", copy.unread.map(({ what, title, why }) => `${what} "${title}": ${why}`));
  return copy;
}
