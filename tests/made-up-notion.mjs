import { createServer } from "node:http";

const bare = (id) => String(id ?? "").replaceAll("-", "").toLowerCase();
export const rich = (content) => content === "" ? [] : [{ type: "text", text: { content, link: null }, annotations: { bold: false, italic: false, color: "default" }, plain_text: content, href: null }];
const NOT_FOUND = { status: 404, body: { object: "error", status: 404, code: "object_not_found" } };

export function madeUpNotion({ pageSize = 2 } = {}) {
  const objects = new Map();
  const under = new Map();
  const deleted = new Map();
  let made = 0;
  let clock = Date.parse("2026-12-01T08:00:00.000Z");
  let signature = 0;
  const id = () => { made += 1; return `c0000000-0000-4000-8000-${String(made).padStart(12, "0")}`; };
  const time = () => { clock += 60_000; return new Date(clock).toISOString(); };
  const get = (key) => objects.get(bare(key));
  const childrenOf = (key) => (under.get(bare(key)) ?? []).map(get).filter((each) => !each.in_trash);
  const keep = (object, holder) => {
    objects.set(bare(object.id), object);
    if (holder !== null) under.set(bare(holder), [...under.get(bare(holder)) ?? [], object.id]);
    return object;
  };
  const stamps = () => { const at = time(); return { created_time: at, last_edited_time: at }; };

  function page({ parent, properties, icon = null, blocks = [], ...rest }) {
    const [type] = Object.keys(parent);
    const made = keep({ object: "page", id: id(), ...stamps(), parent: { type, ...parent }, in_trash: false, is_archived: false, icon, cover: null, properties, ...rest }, type === "workspace" ? null : parent[type]);
    for (const each of blocks) block(made.id, each);
    return made;
  }
  const titled = (parent, title, blocks = [], rest = {}) => page({ parent, properties: { title: { id: "title", type: "title", title: rich(title) } }, blocks, ...rest });
  function block(holder, { type, children = [], ...inner }) {
    const own = keep({ object: "block", id: id(), ...stamps(), parent: get(holder).object === "block" ? { type: "block_id", block_id: holder } : { type: "page_id", page_id: holder }, type, in_trash: false, [type]: inner.file?.url === undefined ? inner : { type: "file", ...inner } }, holder);
    for (const child of children) block(own.id, child);
    return own;
  }
  function column(name, given) {
    const type = given.type ?? Object.keys(given)[0];
    const config = structuredClone(given[type] ?? {});
    if (Array.isArray(config.options)) config.options = config.options.map((option) => ({ id: id().slice(-4), color: "default", ...option }));
    return { id: type === "title" ? "title" : `f%3A${id().slice(-3)}`, name, type, description: null, [type]: config };
  }
  function source(database, title, columns) {
    return keep({ object: "data_source", id: id(), ...stamps(), parent: { type: "database_id", database_id: database.id }, title: rich(title), in_trash: false, properties: Object.fromEntries(Object.entries(columns).map(([name, given]) => [name, column(name, given)])) }, database.id);
  }
  function database(parentPage, title, columns, views = null) {
    const own = keep({ object: "database", id: id(), ...stamps(), parent: { type: "page_id", page_id: parentPage }, title: rich(title), in_trash: false, icon: null, cover: null }, parentPage);
    if (views === null) source(own, title, columns);
    else own.views = views;
    return own;
  }
  const viewId = (own, n) => `${own.id.slice(0, 24)}${own.id.slice(-10)}0${n}`;
  const viewsOf = (own) => sourcesOf(own).map((source, n) => ({ object: "view", id: viewId(own, n), parent: { type: "database_id", database_id: own.id }, data_source_id: source.id, type: "table" }));
  const allViews = () => [...objects.values()].filter((each) => each.object === "database" && !each.in_trash).flatMap(viewsOf);
  const sourcesOf = (own) => own.views ? own.views.map(get) : childrenOf(own.id);

  function value(field, given) {
    const inner = given?.[field.type];
    if (field.type === "title" || field.type === "rich_text") return (inner ?? []).map((part) => ({ ...rich(part.text?.content ?? part.plain_text)[0], ...part, plain_text: part.plain_text ?? part.text?.content }));
    if (field.type === "select") {
      if (inner == null) return null;
      const option = field.select.options.find(({ name }) => name === inner.name);
      return option ?? { id: id().slice(-4), name: inner.name, color: "default" };
    }
    if (field.type === "relation" || field.type === "people" || field.type === "files") return inner ?? [];
    return inner ?? null;
  }
  function row(sourceId, given, blocks = [], rest = {}) {
    const properties = Object.fromEntries(Object.entries(get(sourceId).properties).map(([name, field]) => [name, { id: field.id, type: field.type, [field.type]: value(field, given[name]) }]));
    return page({ parent: { data_source_id: sourceId }, properties, blocks, ...rest });
  }

  const signed = (object) => JSON.parse(JSON.stringify(object).replace(/(https:\/\/prod-files-secure[^"\\]+)/g, (address) => `${address}?X-Amz-Signature=${(signature += 1)}secret`));
  const whole = (own) => {
    const { views: _views, templates: _templates, ...shown } = own;
    if (own.object === "database") return { ...shown, data_sources: (own.views && !own.names_sources ? [] : sourcesOf(own)).map((each) => ({ id: each.id, name: each.title.map((part) => part.plain_text).join("") })) };
    if (own.object === "block") return { ...shown, has_children: childrenOf(own.id).length > 0 };
    if (own.object !== "page") return shown;
    const properties = Object.fromEntries(Object.entries(own.properties).map(([name, field]) => [name, field.type === "relation" ? { ...field, relation: field.relation.slice(0, 25), has_more: field.relation.length > 25 } : field.type === "people" ? { ...field, people: field.people.slice(0, 25) } : field]));
    return { ...shown, properties };
  };
  const asBlock = (own) => own.object === "block" ? whole(own) : { object: "block", id: own.id, parent: own.parent, has_children: own.object === "page", type: own.object === "page" ? "child_page" : "child_database", [own.object === "page" ? "child_page" : "child_database"]: { title: own.object === "page" ? titleOf(own) : own.title.map((part) => part.plain_text).join("") } };
  const titleOf = (own) => Object.values(own.properties).find((field) => field.type === "title").title.map((part) => part.plain_text).join("");

  const LINE = { heading_2: "## ", bulleted_list_item: "- " };
  function markdown(own, depth = 0) {
    return childrenOf(own.id).filter((each) => each.type !== "bookmark").map((each) => {
      const tabs = "\t".repeat(depth);
      const link = `https://www.notion.so/${bare(each.id)}`;
      if (each.object === "page") return `${tabs}<page url="${link}">${titleOf(each)}</page>`;
      if (each.object === "database") return `${tabs}<database url="${link}">${each.title[0]?.plain_text ?? ""}</database>`;
      if (each.type === "unsupported") return `${tabs}<unknown url="https://www.notion.so/${bare(own.id)}#${bare(each.id)}" alt="button"/>`;
      if (each.type === "file") return `${tabs}<file src="${each.file.file.url}">${each.file.caption.map((part) => part.plain_text).join("")}</file>`;
      const said = (each[each.type].rich_text ?? []).map((part) => part.plain_text).join("").replace(/([*[\]<>])/g, "\\$1");
      return [`${tabs}${LINE[each.type] ?? ""}${said}`, markdown(each, depth + 1)].filter((line) => line !== "").join("\n");
    }).join("\n");
  }
  const parsed = (text) => text.split("\n").filter((line) => line !== "").map((line) => {
    const said = line.replace(/^\t*(?:## |- )?/, "").replace(/\\(.)/g, "$1");
    return { type: line.includes("## ") ? "heading_2" : /^\t*- /.test(line) ? "bulleted_list_item" : "paragraph", rich_text: rich(said), depth: line.match(/^\t*/)[0].length };
  });
  function append(holder, text) {
    const last = [holder];
    for (const { depth, ...each } of parsed(text)) { const own = block(last[depth], each); last[depth + 1] = own.id; last.length = depth + 2; }
  }

  function paged(all, query, key = "results", size = pageSize) {
    const start = Number(String(query.start_cursor ?? "cursor-0").slice(7));
    const more = start + size < all.length;
    return { status: 200, body: { ...(key === "results" ? { object: "list" } : {}), [key]: all.slice(start, start + size), has_more: more, next_cursor: more ? `cursor-${start + size}` : null } };
  }

  function trash(own, on) {
    own.in_trash = on;
    return { status: 200, body: signed(own.object === "block" ? whole(own) : { ...whole(own) }) };
  }

  function answer(method, url, body = {}) {
    const [path, search = ""] = url.split("?");
    const query = Object.fromEntries(new URLSearchParams(search));
    const [, kind, key, tail, property] = path.split("/");
    if (method === "POST" && kind === "databases" && key === undefined) return { status: 200, body: whole(database(body.parent.page_id, body.title.map((part) => part.text.content).join(""), body.initial_data_source.properties)) };
    if (method === "POST" && kind === "pages" && key === undefined) {
      const { type: _type, ...parent } = body.parent;
      const own = parent.data_source_id === undefined ? titled(parent, body.properties.title.title[0].text.content) : row(parent.data_source_id, body.properties);
      if (body.markdown) append(own.id, body.markdown);
      return { status: 200, body: whole(own) };
    }
    if (method === "GET" && kind === "views") {
      if (key !== undefined) { const view = allViews().find(({ id }) => bare(id) === bare(key)); return view === undefined ? NOT_FOUND : { status: 200, body: view }; }
      const found = allViews().filter((view) => query.database_id === undefined ? bare(view.data_source_id) === bare(query.data_source_id) : bare(view.parent.database_id) === bare(query.database_id));
      return paged(found.map(({ object, id }) => ({ object, id })), query);
    }
    const own = get(key);
    if (own === undefined || own.hidden) return NOT_FOUND;
    const is = { pages: "page", databases: "database", data_sources: "data_source", blocks: own.object === "data_source" ? "none" : own.object }[kind];
    if (is !== own.object) return NOT_FOUND;
    if (method === "GET" && tail === undefined) return { status: 200, body: signed(kind === "blocks" ? asBlock(own) : whole(own)) };
    if (method === "GET" && tail === "children" && own.synced_block?.synced_from) return NOT_FOUND;
    if (method === "GET" && tail === "children") { const reply = paged(childrenOf(key).map(asBlock), query); return { ...reply, body: signed(reply.body) }; }
    if (method === "GET" && tail === "markdown") return { status: 200, body: signed({ object: "page_markdown", id: own.id, markdown: markdown(own), truncated: false, unknown_block_ids: [] }) };
    if (method === "GET" && tail === "templates") return paged((own.templates ?? []).map((each) => ({ id: each, name: titleOf(get(each)), is_default: own.default_template === each })), query, "templates");
    if (method === "GET" && tail === "properties") {
      const field = Object.values(own.properties).find((each) => decodeURIComponent(each.id) === decodeURIComponent(property));
      return paged(field[field.type].map((each) => ({ object: "property_item", id: field.id, type: field.type, [field.type]: each })), query, "results", 20);
    }
    if (method === "POST" && tail === "query") {
      const from = body.filter?.created_time?.on_or_after;
      const rows = childrenOf(key).filter((each) => !(own.templates ?? []).includes(each.id) && each.is_archived === (body.archive_status === "archived") && (from === undefined || each.created_time >= from));
      const reply = paged(rows.map(whole), { start_cursor: body.start_cursor });
      return { ...reply, body: signed(reply.body) };
    }
    if (method === "DELETE" && kind === "blocks") return trash(own, true);
    if (method === "PATCH" && body.in_trash !== undefined) return trash(own, body.in_trash);
    if (method === "PATCH" && body.is_archived !== undefined) { own.is_archived = body.is_archived; return { status: 200, body: whole(own) }; }
    if (method === "PATCH" && kind === "data_sources") {
      for (const [name, change] of Object.entries(body.properties)) {
        const rows = childrenOf(key);
        if (change === null) {
          if (!deleted.has(`${bare(key)} ${name}`)) deleted.set(`${bare(key)} ${name}`, { field: own.properties[name], values: rows.map((each) => [each, each.properties[name]]) });
          delete own.properties[name];
          for (const each of rows) delete each.properties[name];
        } else {
          own.properties[name] = column(name, change);
          for (const each of rows) each.properties[name] = { id: own.properties[name].id, type: own.properties[name].type, [own.properties[name].type]: value(own.properties[name]) };
        }
      }
      return { status: 200, body: whole(own) };
    }
    return { status: 400, body: { object: "error", status: 400, code: "validation_error" } };
  }

  function restoreField(sourceId, name) {
    const { field, values } = deleted.get(`${bare(sourceId)} ${name}`);
    get(sourceId).properties[name] = field;
    for (const [each, held] of values) each.properties[name] = held;
  }

  return { answer, get, page, titled, block, database, source, row, sourcesOf, restoreField, childrenOf };
}

export async function served(notion, context) {
  const state = { base: "", calls: [], change: null };
  const server = createServer((request, response) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      const call = { method: request.method, path: request.url.replace(/^\/v1/, ""), body: raw === "" ? undefined : JSON.parse(raw), authorization: request.headers.authorization };
      state.calls.push(call);
      const reply = state.change?.(call, () => notion.answer(call.method, call.path, call.body)) ?? notion.answer(call.method, call.path, call.body);
      if (reply.hang) return void request.socket.destroy();
      response.writeHead(reply.status, { "content-type": "application/json", ...reply.headers });
      response.end(JSON.stringify(reply.body));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => new Promise((resolve) => server.close(resolve)));
  state.base = `http://127.0.0.1:${server.address().port}/v1`;
  return state;
}
