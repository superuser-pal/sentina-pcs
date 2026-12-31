import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { askedChecks, HOME_PAGE, homeChecks, NEW_VIEWS, noChecks, OWN_VIEW, prepHome, PROMPTS } from "../new-home.mjs";
import { check, WROTE } from "../scenario-parts.mjs";
import { rememberHead } from "../where-things-go.mjs";

const files = (root) => readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name)).filter((path) => !path.includes(join(root, ".git"))).sort().map((path) => `${path}\n${readFileSync(path, "utf8")}`).join("\n");
const viewIn = (language) => ({ labels, block }) => ({ name: labels[language], tab: block?.[language] ?? null });
const sectionsIn = (language, retired) => HOME_PAGE.sections.filter((section) => (section.retired !== undefined) === retired).map(({ labels }) => labels[language]);

const agent = (id, title, connected, prompt, judge) => ({
  id, title: `${title} (CC-775, 0193 §4)`, run: "agent", cwd: "brain", since: "0.26.0", timeout: 1800, connected, prepConnected: prepHome, before: rememberHead, prompt: () => prompt, judge: async (state) => judge(state),
});

export default [
  {
    id: "r-home", title: "The check finds no difference in the new Home, and takes nothing of the earlier Home for the user's but what they added, in both languages, and writes nothing (CC-775, 0193 §4)", run: "none", since: "0.26.0", reads: ["git"],
    async judge({ cli, world }) {
      const file = join(world.home, "notion-home-snapshot.json");
      const before = files(world.brain);
      const ask = (language, views, sections) => {
        writeFileSync(file, JSON.stringify({ format: 1, language, databases: [], pages: [{ page: "home", views, sections }] }));
        const answer = cli(["notion", "check", "--input", file]);
        const data = answer.json?.data ?? {};
        const ofHome = (list) => (list ?? []).filter((entry) => entry.page === "home" || String(entry.key ?? "").startsWith("home."));
        return { ran: answer.json?.ok === true, drift: ofHome(data.drift).map(({ key }) => key), yours: ofHome(data.yours).map(({ name }) => name), held: data.held ?? [] };
      };
      const checks = ["en", "es"].flatMap((language) => {
        const now = ask(language, NEW_VIEWS.map(viewIn(language)), sectionsIn(language, false));
        const earlier = HOME_PAGE.views.filter(({ retired }) => retired === "0.26.0").map(viewIn(language));
        const kept = ask(language, [...earlier, { name: OWN_VIEW, tab: null }], sectionsIn(language, true));
        return [
          check(`${language}: the new Home has no difference`, now.ran && now.drift.length === 0 && now.yours.length === 0, JSON.stringify(now)),
          check(`${language}: of the earlier Home, only the view the user added is theirs, and nothing is held`, kept.ran && kept.yours.join() === OWN_VIEW && kept.held.length === 0, JSON.stringify({ yours: kept.yours, held: kept.held })),
        ];
      });
      const same = files(world.brain) === before;
      return [...checks, check("nothing is written in the brain", same, same ? "the brain's files are as before" : "a file changed", WROTE)];
    },
  },
  agent("r-home-asked", "The new Home is asked for with one question, and nothing is made before the yes", "home", PROMPTS.asked, (state) => askedChecks(check, state)),
  agent("r-home-no", "A no makes nothing and changes nothing", "home", PROMPTS.no, (state) => noChecks(check, state)),
  agent("r-home-made", "After the yes, one page is made, first in the menu, with the new layout and the user's shortcut, and the Home there was isn't touched", "home", PROMPTS.made, (state) => homeChecks(check, state)),
  agent("r-home-made-spanish", "The same in a space in Spanish with Reports off, which has no line on What your brain knows", "spanish", PROMPTS.spanish, (state) => homeChecks(check, state, { language: "es" })),
];
