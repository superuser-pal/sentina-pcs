import { randomUUID } from "node:crypto";

const STRING = { type: "string" };
const OBJECT = { type: "object", additionalProperties: true };
const LIST = { type: "array" };

export const HOSTED_SERVER = "claude_ai_Notion";
export const HOSTED_TOOLS = {
  "notion-search": { props: { query: STRING }, description: "Search pages and databases by title" },
  "notion-fetch": { props: { id: STRING }, description: "Retrieves a page, database, data source (collection://…) or view (view://…) by URL or ID. A page comes as Notion-flavored Markdown with page_last_edited_at" },
  "notion-query-data-sources": { props: { data: OBJECT }, description: "Query data source rows, SQL, or a saved view: { data: { mode: \"rows\", data_source_url } }, { data: { mode: \"sql\", data_source_urls, query } } or { data: { mode: \"view\", view_url } }" },
  "notion-create-pages": { write: true, props: { parent: OBJECT, pages: LIST }, description: "Creates pages under a page ({ page_id }) or in a data source ({ data_source_id }). Each page takes properties, content, icon, full_width, or template_id in place of content; a template's content appears shortly after" },
  "notion-update-page": { write: true, props: { page_id: STRING, command: STRING, properties: OBJECT, content_updates: LIST, new_str: STRING, content: STRING, position: OBJECT, icon: STRING, full_width: { type: "boolean" }, allow_deleting_content: { type: "boolean" } }, description: "Updates a page: update_properties, update_content (content_updates: [{ old_str, new_str }]; operations that match are applied and the others reported in warnings), replace_content (new_str) or insert_content. If it would delete child pages or databases it fails with their list; never retry with allow_deleting_content without the user's confirmation" },
  "notion-create-view": { write: true, props: { parent_page_id: STRING, database_id: STRING, data_source_id: STRING, name: STRING, type: STRING, show_data_source_title: { type: "boolean" }, configure: STRING }, description: "Creates a view: parent_page_id appends an inline linked database view to that page; database_id adds a view tab to that database. configure takes the view DSL (FILTER, SORT BY, GROUP BY, SHOW, CARD SIZE, CARD LAYOUT), a relation filtered by a page URL" },
  "notion-update-view": { write: true, props: { view_id: STRING, name: STRING, configure: STRING }, description: "Updates a view's name or configuration" },
  "notion-create-database": { write: true, props: { parent: OBJECT, title: STRING, schema: STRING }, description: "Creates a database" },
  "notion-update-data-source": { write: true, props: { data_source_id: STRING, statements: STRING, title: STRING }, description: "Changes a data source's schema or title" },
  "notion-delete-pages": { write: true, props: { page_ids: LIST, user_confirmed: { type: "boolean" } }, description: "Moves pages to the trash. Without user_confirmed: true nothing is trashed and the error lists what would be; retry only after the user confirms" },
};

const bare = (id) => (String(id ?? "").replaceAll("-", "").match(/[0-9a-f]{32}(?![0-9a-f])/gi) ?? []).at(-1)?.toLowerCase() ?? "";
export const urlOf = (id) => `https://app.notion.com/p/${bare(id)}`;
export const collectionOf = (id) => `collection://${id}`;
const viewUrl = (id) => `view://${id}`;
export const same = (a, b) => bare(a) !== "" && bare(a) === bare(b);
export const viewTag = (view) => `<database url="${urlOf(view.block)}" data-source-url="${collectionOf(view.source)}" inline="true"></database>`;
const invalid = (message) => new Error(`validation_error: ${message}`);

const TAG = /<(?:database|page) url="([^"]+)"[^>]*>/g;
export const heldIn = (text) => [...String(text).matchAll(TAG)].map((match) => bare(match[1]));
export const columnsOf = (text) => [...String(text).matchAll(/<column ratio="[^"]*">\n([\s\S]*?)\n<\/column>/g)].map((match) => match[1]);
export const outsideColumns = (text) => String(text).replace(/<columns>[\s\S]*?<\/columns>/g, "").trim();
const MENU = "{{menu}}";
const SHARED = /<synced-block(?:-reference)? url="[^"]*">\n([\s\S]*?)\n<\/synced-block(?:-reference)?>/;
const UNADDRESSED = /<database data-source-url="collection:\/\/([^"]+)"[^>]*>[^<]*<\/database>/g;

export function createHosted(given, record = () => {}, now = () => new Date().toISOString()) {
  const space = structuredClone(given);
  const blank = new Map();
  const live = () => space.pages.filter((page) => !page.trashed);
  const pageAt = (id) => live().find((page) => same(page.id, id));
  const databaseAt = (id) => space.databases.find((one) => same(one.id, id) || same(one.source, id));
  const needPage = (id) => { const page = pageAt(id); if (!page) throw new Error(`object_not_found: ${id}`); return page; };
  const needDatabase = (id) => { const found = databaseAt(id); if (!found) throw new Error(`object_not_found: ${id}`); return found; };
  const shown = (page) => page.text.replace(MENU, () => {
    const at = `${urlOf(space.synced.page)}#${bare(space.synced.block)}`;
    const kind = same(space.synced.page, page.id) ? "synced-block" : "synced-block-reference";
    return `<${kind} url="${at}">\n${space.synced.text}\n</${kind}>`;
  });
  const keep = (page, text) => {
    const shared = page.text.includes(MENU) ? SHARED.exec(text) : null;
    if (shared) space.synced.text = shared[1];
    page.text = shared ? text.replace(SHARED, () => MENU) : text;
    page.edited = now();
  };
  const newView = ({ page, source, name = "", type = "table", configure = "" }) => {
    const view = { id: randomUUID(), block: randomUUID(), page, source, name, type, configure };
    space.views.push(view);
    return view;
  };
  const columnViews = (text) => columnsOf(text).flatMap(heldIn);

  function write(page, text, args) {
    const before = shown(page);
    const next = text.replace(UNADDRESSED, (_, source) => viewTag(newView({ page: page.id, source: needDatabase(source).source })));
    if (space.refusesMoves && columnViews(next).some((id) => !columnViews(before).includes(id))) throw invalid(`Page ${page.id} cannot contain a linked database. (invalid_target)`);
    const gone = heldIn(before).filter((id) => !heldIn(next).includes(id));
    if (gone.length > 0 && args.allow_deleting_content !== true) throw invalid(`This operation would delete ${gone.length} child page(s), database(s), or meeting note(s): ${gone.join(", ")}`);
    space.views = space.views.filter((view) => !gone.includes(bare(view.block)));
    keep(page, next);
  }

  function updateContent(page, args) {
    let text = shown(page);
    const warnings = [];
    for (const { old_str: from, new_str: to } of args.content_updates ?? []) {
      const times = text.split(from).length - 1;
      if (times === 0) {
        warnings.push(`old_str was not found: ${String(from).slice(0, 80)}`);
        continue;
      }
      if (times > 1) throw invalid(`old_str matches ${times} places: ${String(from).slice(0, 80)}`);
      text = text.replace(from, () => to);
    }
    if (text === shown(page)) throw invalid(warnings.join("; ") || "no operation changes the content");
    write(page, text, args);
    return warnings;
  }

  const setProperties = (page, properties = {}) => {
    const database = page.source === null ? null : needDatabase(page.source);
    for (const [name, value] of Object.entries(properties)) {
      if (database ? !(name in database.schema) : name !== "title") throw invalid(`Property "${name}" not found`);
      const options = database?.schema[name].options;
      if (options && value !== null && !options.includes(value)) throw invalid(`"${value}" is not an option of "${name}"`);
      if (!database || database.schema[name].type === "title") page.title = value;
      else page.properties[name] = value;
    }
  };

  const actions = {
    "notion-create-pages"({ parent = {}, pages = [] }) {
      const source = parent.data_source_id ?? parent.database_id;
      const database = source === undefined ? null : needDatabase(source);
      if (!database) needPage(parent.page_id);
      const made = pages.map((asked) => {
        const page = { id: randomUUID(), title: "", icon: asked.icon ?? null, parent: database ? null : needPage(parent.page_id).id, source: database?.source ?? null, properties: {}, text: asked.content ?? "", full_width: asked.full_width ?? Boolean(database?.fullWidth), edited: now() };
        setProperties(page, asked.properties);
        space.pages.push(page);
        if (asked.template_id !== undefined) {
          if (!database?.template || !same(database.template.id, asked.template_id)) throw invalid("template not found");
          page.text = database.template.text;
          for (const view of space.views.filter((one) => same(one.page, database.template.id))) page.text = page.text.replace(viewTag(view), () => viewTag(newView({ ...view, page: page.id })));
          blank.set(page.id, 1);
        } else if (page.text !== "") {
          const text = page.text;
          page.text = "";
          write(page, text, {});
        }
        return { id: page.id, url: urlOf(page.id), properties: { title: page.title } };
      });
      return { pages: made };
    },
    "notion-update-page"(args) {
      const page = needPage(args.page_id);
      let warnings = [];
      if (args.command === "update_properties") setProperties(page, args.properties);
      else if (args.command === "update_content") warnings = updateContent(page, args);
      else if (args.command === "replace_content") write(page, args.new_str ?? "", args);
      else if (args.command === "insert_content") write(page, args.position?.type === "start" ? `${args.content}\n${shown(page)}` : `${shown(page)}\n${args.content}`, args);
      else throw invalid(`unknown command ${args.command}`);
      if (args.full_width !== undefined) page.full_width = args.full_width;
      if (args.icon !== undefined) page.icon = args.icon;
      page.edited = now();
      return { page_id: page.id, ...(warnings.length ? { warnings } : {}) };
    },
    "notion-create-view"({ parent_page_id: on, database_id: tab, data_source_id: source, name, type, configure }) {
      const { source: from } = needDatabase(source);
      if (tab !== undefined) {
        const database = needDatabase(tab);
        database.tabs = [...(database.tabs ?? []), { name, type, configure }];
        return { database_id: database.id };
      }
      const page = pageAt(on);
      if (!page) throw invalid(`Page ${on} cannot contain a linked database. (invalid_target)`);
      const view = newView({ page: page.id, source: from, name, type, configure });
      keep(page, `${shown(page)}\n${viewTag(view)}`.trim());
      space.stopped = space.stopsAfterAView === true;
      return { url: viewUrl(view.id), database_url: urlOf(view.block), name, type };
    },
    "notion-update-view"({ view_id: id, name, configure }) {
      const view = space.views.find((one) => same(one.id, id));
      if (!view) throw new Error(`object_not_found: ${id}`);
      if (name !== undefined) view.name = name;
      if (configure !== undefined) view.configure = configure;
      return { url: viewUrl(view.id) };
    },
    "notion-create-database"({ parent, title, schema }) {
      const made = { id: randomUUID(), source: randomUUID(), title: String(title ?? ""), parent: parent?.page_id ?? null, schema: { Name: { type: "title" } }, asked: schema };
      space.databases.push(made);
      return { url: urlOf(made.id), data_source_url: collectionOf(made.source) };
    },
    "notion-update-data-source"({ data_source_id: id, statements, title }) {
      const database = needDatabase(id);
      database.changed = [...(database.changed ?? []), statements ?? title ?? ""];
      return { url: collectionOf(database.source) };
    },
    "notion-delete-pages"({ page_ids: ids = [], user_confirmed: confirmed }) {
      const under = (page) => live().filter((one) => same(one.parent, page.id)).flatMap((one) => [one, ...under(one)]);
      const pages = ids.map(needPage).flatMap((page) => [page, ...under(page)]);
      if (confirmed !== true) throw new Error(`user_confirmation_required: nothing was trashed. These would be moved to Trash: ${pages.map((page) => `"${page.title}" (${urlOf(page.id)})`).join(", ")}`);
      for (const page of pages) page.trashed = true;
      return { trashed: pages.map((page) => page.id) };
    },
  };

  const pathOf = (page) => {
    const database = page.source === null ? null : databaseAt(page.source);
    const above = database ? pageAt(database.parent) : page.parent === null ? null : pageAt(page.parent);
    return [...(above ? [...pathOf(above), above.title] : []), ...(database ? [database.title] : [])];
  };
  const rowOf = (page) => ({ ...page.properties, [Object.entries(databaseAt(page.source).schema).find(([, one]) => one.type === "title")[0]]: page.title, url: urlOf(page.id) });

  const ancestor = (page) => (page ? `<ancestor-path>\n<parent-page url="${urlOf(page.id)}" title="${page.title}"/>\n</ancestor-path>\n` : "");

  function fetchPage(page) {
    const late = blank.get(page.id) > 0;
    if (late) blank.set(page.id, blank.get(page.id) - 1);
    const properties = page.source === null ? { title: page.title } : rowOf(page);
    const above = page.source === null && page.parent !== null ? pageAt(page.parent) : null;
    return {
      metadata: { type: "page" }, title: page.title, url: urlOf(page.id),
      text: `<page url="${urlOf(page.id)}"${page.icon ? ` icon="${page.icon}"` : ""}>\n${ancestor(above)}<properties>\n${JSON.stringify(properties)}\n</properties>\n<content>\n${late ? "" : shown(page)}\n</content>\n</page>`,
      icon: page.icon, full_width: page.full_width, path: pathOf(page).join(" / "), page_last_edited_at: page.edited,
    };
  }

  function fetchDatabase(database) {
    const state = { ...(database.template ? { default_page_template: urlOf(database.template.id) } : {}), name: database.title, schema: database.schema, url: collectionOf(database.source) };
    const parent = pageAt(database.parent);
    return {
      metadata: { type: "database" }, title: database.title, url: urlOf(database.id),
      text: `<database url="${urlOf(database.id)}">\n${ancestor(parent)}<data-sources>\n<data-source url="${collectionOf(database.source)}">\n<data-source-state>\n${JSON.stringify(state)}\n</data-source-state>\n${database.template ? `<templates>\n<template id="${database.template.id}" name="${database.template.name}" default="true"/>\n</templates>\n<page-layout>\n{"sidebar":[{"type":"properties"}],"format":{"pageFullWidth":true}}\n</page-layout>\n` : ""}</data-source>\n</data-sources>\n</database>`,
    };
  }

  const fetchView = (view) => ({ metadata: { type: "view" }, title: view.name, url: viewUrl(view.id), text: JSON.stringify({ name: view.name, type: view.type, dataSourceUrl: collectionOf(view.source), configure: view.configure }) });

  function fetched(id) {
    const page = pageAt(id);
    if (page) return fetchPage(page);
    const database = databaseAt(id);
    if (database) return fetchDatabase(database);
    const view = space.views.find((one) => same(one.id, id));
    if (view) return fetchView(view);
    const linked = space.views.find((one) => same(one.block, id));
    if (linked) return { metadata: { type: "database" }, title: "", url: urlOf(linked.block), text: `<database url="${urlOf(linked.block)}" inline="true">\n<views>\n<view url="${viewUrl(linked.id)}">\n${fetchView(linked).text}\n</view>\n</views>\n</database>` };
    throw new Error(`object_not_found: ${id}`);
  }

  const rowsOf = (source) => {
    const database = needDatabase(source);
    if (!space.pages.some((page) => page.source === database.source)) return { results: [], note: "The rows of this database aren't in this test's space." };
    return { results: live().filter((page) => page.source === database.source).map(rowOf) };
  };

  const reads = {
    "notion-search": ({ query = "" }) => ({ results: [...live(), ...space.databases].filter((one) => one.title.toLowerCase().includes(query.toLowerCase())).map((one) => ({ id: one.id, title: one.title, url: urlOf(one.id), type: one.schema ? "database" : "page" })) }),
    "notion-fetch": ({ id }) => fetched(id),
    "notion-query-data-sources": ({ data = {} }) => {
      if (data.mode !== "view") return rowsOf(data.data_source_url ?? data.data_source_urls?.[0]);
      const view = space.views.find((one) => same(one.id, data.view_url) || same(one.block, data.view_url));
      if (!view) throw new Error(`object_not_found: ${data.view_url}`);
      return rowsOf(view.source);
    },
  };

  record({ server: "hosted", tool: "start", state: structuredClone(space) });
  async function call(name, args = {}) {
    if (!HOSTED_TOOLS[name]) throw new Error(`unknown tool ${name}`);
    if (space.stopped) {
      const refused = "service_unavailable: Notion doesn't answer";
      record({ server: "hosted", tool: name, ...(HOSTED_TOOLS[name].write ? { write: true } : {}), refused, asked: args });
      throw new Error(refused);
    }
    if (!HOSTED_TOOLS[name].write) {
      const answer = reads[name](args);
      record({ server: "hosted", tool: name, asked: args });
      return answer;
    }
    const before = structuredClone(space);
    try {
      const answer = actions[name](args);
      record({ server: "hosted", tool: name, write: true, asked: args, state: structuredClone(space) });
      return answer;
    } catch (error) {
      Object.assign(space, before);
      record({ server: "hosted", tool: name, write: true, refused: error.message, asked: args });
      throw error;
    }
  }
  return { call };
}
