import { NAMES } from "./product-name.mjs";

export const AREAS = [
  { name: "program", task: "CC-620", paths: ["src/", "bin/", "scripts/", "package.json", "package-lock.json", "snapshot.config.json", "tsconfig.json", "tsconfig.build.json", ".github/", ".githooks/", ".gitattributes", ".gitignore", "LICENSE", "SECURITY.md", "eval/"] },
  { name: "guides", task: "CC-621", paths: ["docs/", "PRIVACY.md", "spec/", "templates/", "AGENTS.md", "CLAUDE.md", ".claude/"] },
  { name: "notion", task: "CC-622", paths: ["notion/", "docs/notion-space-design.md"] },
  { name: "skills", task: "CC-616", paths: ["brain/", ".agents/skills/", "skills-provenance/"] },
  { name: "readme", task: "CC-615", paths: ["README.md", "docs/es/README.md", "docs/github-page.md"] },
  { name: "tests", task: "the task of the file each one tests", paths: ["tests/"], tasks: [
    { task: "CC-621", paths: ["tests/factory-starter.test.ts", "tests/guides-0-20-0.test.ts", "tests/guides-0-25-0.test.ts", "tests/repo-kit.test.ts"] },
    { task: "CC-622", paths: ["tests/notion-brain-assistant-es.test.ts", "tests/notion-brain-assistant-name.test.ts", "tests/notion-es-template.test.ts", "tests/notion-migration-0033.test.ts"] },
    { task: "CC-616", paths: ["tests/guides-es.test.ts", "tests/setup-spanish.test.ts", "tests/setup-steps.test.ts", "tests/setup-told.test.ts"] },
    { task: "CC-620", paths: ["tests/"] },
  ] },
  { name: "record", task: "none", paths: ["decisions/", "build/", "synthesis/", "reviews/", "sources/", "CHANGELOG.md"] },
];

export const FINISHED = ["program", "guides", "skills", "notion", "readme"];

const ADDRESSES = [
  { id: "repository-link", value: "repository", text: /(?:github(?:\\)?\.com(?:\\)?[/:](?:[^\s/]+|\[\^\/(?:\\s)?\]\+)\/|(?:superuser-pal|<owner>|example)\/)ultimate-brain(?!-skills)/g, reason: "the product's repository; GitHub sends an old link on while nobody takes the old name" },
  { id: "skills-repository", value: "skills_repository", text: /ultimate-brain-skills/g, reason: "the skills' public repository, its files and its releases" },
];
const hasOldName = (names, value) => names[value].includes("ultimate-brain");
export const addressesThatStay = (names) => ADDRESSES.filter(({ value }) => hasOldName(names, value))
  .map(({ id, text, reason }) => ({ id, text, reason: `${reason}. It stays until the author renames it (U-59): scripts/product-name.json holds today's address, and with another one there this rule ends` }));
export const addressesThatChange = (names) => ADDRESSES.filter(({ value }) => !hasOldName(names, value)).map(({ id, value, text, reason }) => ({ id, text, reason, becomes: value }));

const LIVE_EVAL = ["eval/e2e/", "eval/notion-trial/", "eval/memory-0.12/"];

export const STAYS = [
  { id: "this-list", files: ["scripts/old-name-list.mjs", "scripts/old-name.mjs", "tests/scripts-old-name.test.mjs", "tests/guides-readme.test.ts", "spec/product-name.md", "eval/rename-0.25/"], reason: "the list, its checks, its contract and the trial of the move name what they are about" },
  { id: "record", files: ["decisions/", "build/", "synthesis/", "reviews/", "CHANGELOG.md"], reason: "the past, and the plan that names both: decisions, tasks, the published changelog, research" },
  { id: "old-studies", files: ["docs/acceptance-0.9.0.md", "docs/acceptance-0.10.0.md", "docs/skills-inventory.md", "docs/staged-publication.md", "docs/v2-ideas.md"], reason: "the past: each is dated and tells what was found or run then" },
  { id: "old-runs", files: ["eval/"], except: LIVE_EVAL, reason: "the past: results, and the scripts of the release they checked" },
  { id: "old-migrations", files: ["notion/migrations/0004-ai-prompts-and-guide.md", "notion/migrations/0027-one-place-to-decide.md", "notion/migrations/0030-your-fields-after-your-yes-the-path-without-notion-ai-and-the-weekly-row.md"], reason: "migrations already released: a space may still run them, and they quote the text a page holds" },
  { id: "text-to-replace", text: /(?<=\*\*Before:\*\* [^\n]*)Ultimate Brain|^Ultimate Brain is now called|"Ultimate Brain · Test"/gm, files: ["notion/migrations/0035-what-your-brain-knows-and-the-plan-sentences.md"], reason: "the migration that writes the new name: it finds each text of the product's by the old one" },
  { id: "earlier-title", text: /"Ultimate Brain" in one from before 0\.25\.0|\(Ultimate Brain before 0\.25\.0\)|Ultimate Brain became|"Ultimate Brain" or "Segundo Cerebro"/g, files: ["notion/brain-assistant.md", "notion/TEMPLATE.md", "docs/notion-space-design.md"], reason: "the title a top page has in a space from before 0.25.0, for a person who looks for it" },
  { id: "another-product", files: ["docs/ultimate-brain-for-notion-factual-architecture-appendix.md", "docs/notion-second-brain-template-comparison.md", "docs/easlo-second-brain-factual-architecture-appendix.md"], reason: "Ultimate Brain for Notion is Thomas Frank's template, another product; the studies of it are research" },
  { id: "another-product-named", text: /\| Ultimate Brain \| (?:Milestones|Focused|Low-friction|Cold)|Easlo vs Ultimate Brain comparison|\[Ultimate Brain appendix\]|ultimate-brain-for-notion-factual/g, files: ["docs/notion-space-design.md"], reason: "Thomas Frank's template again: the space's design says which idea came from it" },

  { id: "file-markers", text: /ultimate-brain:(?:rules|structure|style|start|end)\b/g, reason: "the marks around the product's blocks in a brain's and a linked repo's files: with another text, an upgrade finds no block and leaves the old rules", readBy: ["src/commands/upgrade.ts", "src/lib/lint.ts", "src/lib/managed-block.ts", "src/lib/my-rules.ts", "src/lib/setup.ts", "src/lib/structure.ts", "src/lib/style.ts", "scripts/word-budget.mjs"] },
  { id: "hook-marker", text: /ultimate_brain_hook/g, reason: "the line that says the pre-commit hook is the product's: without it an upgrade takes the hook for the user's own and never updates it", readBy: ["src/lib/secret-scan.ts"] },
  { id: "hook-log", text: /ultimate-brain-scan-passes/g, reason: "the file in a clone's Git folder where passed commits are written down; the hook appends to it", readBy: ["src/lib/secret-scan.ts"] },
  { id: "settings-folder", text: /\.config(?:\/|\\{1,2}|", ")ultimate-brain/g, reason: "where a computer keeps which brain is the default one; also the author's list of words the leak check stops", readBy: ["src/lib/brain-path.ts", "src/lib/setup.ts", "src/commands/init.ts", "scripts/leak-check.mjs", "scripts/task.mjs"] },
  { id: "state-folder", text: /(?<!\beu\\?)\.ultimate-brain\b/g, reason: "where the weekly review's files, a schedule test's request and Linux logs are; a scheduled run's allow rules and the skills name it", readBy: ["src/lib/weekly-state.ts", "src/lib/schedule-test.ts", "src/commands/schedule.ts"] },
  { id: "logs-folder", text: /\bLogs(?:\/|\\{1,4}|", "|, ")ultimate-brain|(?:LOCALAPPDATA[%!]|\bLocal|home\(context\)\)|env, home\))(?:\/|\\{1,4}|", "|, ")ultimate-brain(?:\/|\\{1,4}|", "|, ")(?:logs|tasks)\b/g, reason: "where a scheduled run's output and Windows' copies of the tasks are; an entry already installed holds the path. On Windows only these two folders: the rest of that folder is the install's", readBy: ["src/commands/schedule.ts", "src/lib/schedule.ts"] },
  { id: "job-and-token-ids", text: /\beu\\{0,2}\.ultimate-brain/g, reason: "the name of each scheduled job and of each saved token: another name would leave the old job running beside a new one, and the token not found", readBy: ["src/lib/schedule.ts", "src/lib/secure-store.ts", "src/lib/notion-access.ts"] },
  { id: "job-record", text: /<key>ultimate-brain<|\["ultimate-brain", string|Description>ultimate-brain:|"ultimate-brain:"|`ultimate-brain` key|`ultimate-brain:` and|key `ultimate-brain`|ultimate-brain:\$\{xml|>ultimate-brain:\{/g, reason: "the mark before what a scheduled job says about itself, in the entry's own file", readBy: ["src/lib/schedule.ts", "src/commands/schedule.ts"] },
  { id: "token-label", text: /Ultimate Brain: (?:scheduled Claude|your Notion token|ejecuciones programadas|tu token de Notion)/g, reason: "the title a saved token has in the system's password store (0164 §3). Nothing finds it by this text, but the guide tells people to look for it, and a saved one keeps the old title", readBy: ["src/text/access.ts"] },
  { id: "extension-id", text: /(?:EXTENSION_NAME =|manifest\.name,) "ultimate-brain"/g, reason: "the name inside the Claude Desktop extension, which with the author's name says which extension it is: with another, the app keeps the old one beside the new one, without its folder", readBy: ["scripts/build-extension.mjs"] },
  { id: "old-package", text: /OLD_PACKAGE = "ultimate-brain"/g, reason: "the package that versions before 0.25.0 are under, for the lines that say what to install", readBy: ["src/lib/product-name.ts", "scripts/product-name.mjs"] },
  { id: "old-product", text: /OLD_PRODUCT = staysEnglish\("Ultimate Brain"\)/g, reason: "the old name, for the two texts that still meet it: the top page of a space that kept its title, and a report's title in a skill of before 0.25.0", readBy: ["src/lib/product-name.ts"] },
  { id: "old-block", text: /"## Ultimate Brain"/g, files: ["eval/memory-0.12/make-brain.mjs"], reason: "the block that 0.12 wrote in a linked repo, which the skills still have to accept" },
  { id: "move-test", files: ["scripts/package-move.mjs"], reason: "the test of the move from the old package: it installs both, and keeps a line a user wrote with the old name" },
  { id: "before-the-scripts", text: /BEFORE_THE_SCRIPTS = \{ first: "0\.25\.0", name: "ultimate-brain"|the package `ultimate-brain`, checked/g, files: ["scripts/build-installer.mjs", "spec/install.md"], reason: "the package the install script takes a version before 0.25.0 from (spec/install.md §8)" },
  { id: "move-lines", text: /npm uninstall -g ultimate-brain(?=\s+npm install -g)/g, files: ["docs/setup.md", "docs/github-page.md"], reason: "the first of the lines that move an installed product: it takes the old package out" },
  { id: "last-version-steps", text: /npm (?:deprecate|view) ultimate-brain(?= )/g, files: ["docs/releasing.md"], reason: "the steps that publish the old package's last version and its notice" },
  { id: "old-top-page-in-a-guide", text: /"Ultimate Brain" (?:in one from before 0\.25\.0|or "Segundo Cerebro")/g, files: ["docs/setup.md", "spec/setup.md", "spec/cli/notion-token.md"], reason: "the title of a Notion space's top page that nobody changed: a person looks for the page by the name it has" },
  { id: "move-lines-of-a-skill", text: /npm uninstall -g ultimate-brain(?=`, then `npm install -g)|npm install -g ultimate-brain@<previous_cli>/g, files: ["brain/brain-setup/references/own-skills.md", ".agents/skills/brain-setup/references/own-skills.md"], reason: "the lines an agent gives a computer whose program is from before 0.25.0, or that goes back to one" },
  { id: "old-block-in-a-skill", text: /"Ultimate Brain"(?= before 0\.25\.0|\) block says)/g, files: ["brain/brain-query/", ".agents/skills/brain-query/"], reason: "the heading the block has in a linked repo that isn't upgraded: the skill takes both" },
  { id: "old-report-title", text: /`Ultimate Brain (?:problem|setup) report`/g, files: ["brain/brain-howto/references/problem-report.md", "brain/brain-setup/references/report.md", ".agents/skills/brain-howto/references/problem-report.md", ".agents/skills/brain-setup/references/report.md"], reason: "the title of a report from before 0.25.0, which is sent as it is" },
  { id: "old-top-page", text: /"Ultimate Brain"(?= or "Segundo Cerebro")|(?<=\| )Ultimate Brain(?= \(the top page of a duplicate from before 0\.25\.0\))/g, files: ["brain/brain-connect-notion/SKILL.md", "brain/brain-setup/references/notion.md", "brain/brain-setup/references/es.md", ".agents/skills/brain-connect-notion/SKILL.md", ".agents/skills/brain-setup/references/notion.md", ".agents/skills/brain-setup/references/es.md"], reason: "the title a space's top page keeps when the user said no to the migration" },
  { id: "last-old-version", files: ["scripts/old-package/"], reason: "the last version of the old package, which says where to go" },
  { id: "formerly", text: /(?:formerly|antes) Ultimate Brain/g, files: ["docs/setup.md", "docs/github-page.md"], reason: "said once in each, for a person who already has a brain" },
  { id: "retired-plugin", text: /ultimate-brain@ultimate-brain|"extraKnownMarketplaces", "ultimate-brain"|kind: "plugin", name: "ultimate-brain"|the key `ultimate-brain` from|name` `ultimate-brain` \| `skill-competing`|(?:the retired |el plugin )`?ultimate-brain`?(?: plugin|, ya)/g, reason: "the ids of the plugin of before 0.2.3, which an upgrade takes out of old settings", readBy: ["src/lib/agent-settings.ts", "src/lib/skills-competing.ts"] },
  { id: "snapshot-name", text: /ultimate-brain-skills(?= (?:\d|\{|<version>))|"name": ?"ultimate-brain(?:-skills)?"|name: "ultimate-brain-skills" \| "ultimate-brain"|name: "ultimate-brain(?:-skills)?"|name === "ultimate-brain-skills"|name, "ultimate-brain-skills"|SNAPSHOT_NAME = "ultimate-brain-skills"|"const": "ultimate-brain-skills"|"enum": \[\s*"ultimate-brain-skills",\s*"ultimate-brain"|"skills", "ultimate-brain-skills"/g, except: ["package.json", "package-lock.json", "src/mcp/protocol.ts"], reason: "the name of the set of skills, written in each brain's skills.lock.json and checked by the schema: the same words as the skills' repository, which changes", readBy: ["src/lib/skills-snapshot.ts", "src/lib/problem-report.ts", "scripts/skills-snapshot.mjs", "spec/schemas/skills-snapshot.schema.json"] },
  { id: "snapshot-file", text: /ultimate-brain-skills-(?:<(?:skills )?version>|\d[\w.-]*)\.tar\.gz/g, reason: "the file of a skills release, named after the set of skills and not after the repository: the skills' repository looks for it by this name and fails the release without it" },
  { id: "snapshot-name-in-its-contract", text: /`ultimate-brain(?:-skills)?`|snapshot name `ultimate-brain`|pinned to `ultimate-brain <version>|`ultimate-brain 0\.9|name ultimate-brain`|not ultimate-brain-skills|npmjs\.com\/package\/ultimate-brain/g, files: ["spec/skills-delivery.md"], reason: "the same name, in the contract of the skills and of how brains came to it" },
  { id: "skills-pr-link", text: /\(ultimate-brain(?=\|[a-z-]+\)\/\(issues\|pull\))/g, files: ["spec/skills-delivery.md"], reason: "the product repository's name before its rename, which a PR of the skills' repository may still link" },
  { id: "snapshot-name-switch", text: /`ultimate-brain` → `ultimate-brain-skills`/g, files: ["spec/cli/upgrade.md"], reason: "the same name: a brain of before 0.9.2 changes from the first to the second" },
  { id: "made-up-example", text: /github\.com\/example\/ultimate-brain(?:-skills)?/g, reason: "a made-up repository in an example" },
  { id: "private-package", text: /ultimate-brain-eval-[a-z0-9-]+/g, reason: "the name of a test folder's own package, which is never published" },
  { id: "commit-subject", text: /(?:upgrade|init): ultimate brain/g, reason: "the subject of an upgrade's commit: going back reads the version before from it, and the guide finds the commit by it", readBy: ["src/commands/upgrade.ts", "src/commands/init.ts"] },
  { id: "run-folder", text: /ultimate-brain-(?:run-|\$\{runId\}|<run id>)/g, reason: "the folder a scheduled run works in; the guard on what a run may write knows it by name", readBy: ["src/lib/run-folder.ts", "src/commands/run-reply.ts"] },
  { id: "schema-id", text: /https:\/\/ultimate-brain\.dev\/schemas/g, reason: "the id of each JSON schema: an identifier, no page is read from it", readBy: ["spec/schemas/brain.schema.json"] },
  { id: "old-version", text: /ultimate-brain@0\.(?:1?\d|2[0-4])(?!\d)/g, reason: "a version before 0.25.0 is only under the old package's name" },
  { id: "server-name", text: /name: "ultimate-brain", title/g, reason: "the local server's name for programs; people read its title, which changes", readBy: ["src/mcp/protocol.ts"] },
  { id: "scratch-folder", text: /mkdtemp(?:Sync)?\(join\(tmpdir\(\), "ultimate-brain-|"Claude Extensions", "ultimate brain"/g, reason: "a temporary folder of a script or a test; nobody reads its name" },
  { id: "own-checkout", text: /~\/GitHub\/ultimate-brain(?:-skills)?/g, reason: "the author's own folder: a repository renamed on GitHub leaves it as it is" },
  { id: "import-record", text: /"repository": "https:\/\/github\.com\/superuser-pal\/ultimate-brain-skills"/g, files: ["skills-provenance/import.json"], reason: "the record of where the skills were taken from, at that commit", readBy: ["skills-provenance/import.json"] },
  ...addressesThatStay(NAMES),
];

export const CHANGES = [
  { id: "notion-link", text: /sentina(?:\\)?\.notion(?:\\)?\.site\/Ultimate-Brain/g, becomes: "the published page's own link", reason: "Notion writes the page's title in its link; the author renames the page, and the id in the link stays" },
  ...addressesThatChange(NAMES),
  { id: "install-line", text: /npm (?:install|uninstall|i|ls|view|owner ls|pack)[^`"\n]{0,24}ultimate-brain|(?:Install|Instala) ultimate-brain@|ultimate-brain@(?:\$\{|<|\{|latest)/g, becomes: "package", reason: "what a person or an agent installs; with a version in it, the name depends on the version (spec/product-name.md §5)" },
  { id: "file-name", text: /ultimate-brain-(?:<version>|\$\{[^}]+\}|\*|\d[\d.]*)\.(?:mcpb|tgz)/g, becomes: "package", reason: "the name of a file that a release attaches or npm packs" },
  { id: "product-name", text: /Ultimate Brain/g, becomes: "product", reason: "the product's name, read by a person or an agent" },
  { id: "install-folder", text: /(?:Application Support|LOCALAPPDATA%?|\bLocal)(?:\/|\\{1,4}|", "|, ")ultimate-brain/g, becomes: "package", reason: "the folder the install script makes: it takes its name from the package (`productNames` in scripts/build-installer.mjs), and no release before 0.25.0 made one" },
  { id: "package-name", text: /ultimate-brain/g, becomes: "package", reason: "the npm package, as npm or the program calls it" },
];
