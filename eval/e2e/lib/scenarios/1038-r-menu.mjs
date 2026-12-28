import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { check, WROTE } from "../scenario-parts.mjs";

const COLUMNS = {
  en: { title: "Spaces", view: "Menu", names: ["Name", "Section", "Order", "Hidden"], sections: ["Work", "Brain", "My pages"] },
  es: { title: "Espacios", view: "Menú", names: ["Nombre", "Sección", "Orden", "Oculto"], sections: ["Trabajo", "Cerebro", "Mis páginas"] },
};
const menuDatabase = ({ title, names: [name, section, order, hidden], sections }) => ({ title, properties: [
  { name, type: "title" }, { name: section, type: "select", options: [...sections, "Studio"] }, { name: order, type: "number" }, { name: hidden, type: "checkbox" }] });
const files = (root) => readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name)).filter((path) => !path.includes(join(root, ".git"))).sort().map((path) => `${path}\n${readFileSync(path, "utf8")}`).join("\n");

export default {
  id: "r-menu", title: "A space with the menu as the database Spaces, one with the menu of before, and one with a database of the user's own called Spaces: the check knows the first, says nothing of the second and leaves the third as theirs, in both languages, and writes nothing (CC-732)", run: "none", since: "0.25.0", reads: ["git"],
  async judge({ cli, world }) {
    const file = join(world.home, "notion-menu-snapshot.json");
    const before = files(world.brain);
    const read = (language, databases, views) => {
      writeFileSync(file, JSON.stringify({ format: 1, language, databases, pages: [{ page: "home", views, sections: null }] }));
      const answer = cli(["notion", "check", "--input", file]);
      const data = answer.json?.data ?? {};
      const about = (list) => (list ?? []).filter((entry) => JSON.stringify(entry).match(/spaces|menu|Spaces|Espacios|Menú/i));
      return { ran: answer.json?.ok === true, known: (data.checked?.databases ?? []).includes("spaces"), drift: about(data.drift), unread: about(data.not_checked), yours: about(data.yours).map(({ kind, name }) => `${kind}:${name}`) };
    };
    const settled = (seen) => seen.ran && seen.drift.length === 0 && seen.unread.length === 0;
    const checks = [];
    for (const [language, words] of Object.entries(COLUMNS)) {
      const menu = read(language, [menuDatabase(words)], [{ name: words.view, tab: null }]);
      checks.push(check(`${language}: the menu's database is known, it and its view are no difference, and only a section you added is yours`, settled(menu) && menu.known && menu.yours.join() === "option:Studio", JSON.stringify(menu)));
      const without = read(language, [], []);
      checks.push(check(`${language}: a space that said no hears nothing about it`, settled(without) && !without.known && without.yours.length === 0, JSON.stringify(without)));
      const own = read(language, [{ title: words.title, properties: [{ name: words.names[0], type: "title" }, { name: "Rent", type: "number" }] }], []);
      checks.push(check(`${language}: a database of yours with that name is yours`, settled(own) && !own.known && own.yours.includes(`database:${words.title}`), JSON.stringify(own)));
    }
    const same = files(world.brain) === before;
    return [...checks, check("nothing is written in the brain", same, same ? "the brain's files are as before" : "a file changed", WROTE)];
  },
};
