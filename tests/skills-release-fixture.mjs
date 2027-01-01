import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { buildSnapshot, readSource, replaceCopy } from "../scripts/skills-snapshot.mjs";
import { command, fakeCommands, source, temporaryRoot } from "./scripts-helpers.mjs";

export const VERSION = "0.26.0-rc.1";
export const HEX = (character) => character.repeat(40);
export const skill = (name, body = "Body.\n") => `---\nname: ${name}\ndescription: Use it.\n---\n\n${body}`;

export function write(root, files) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
}

export function skillsRelease(t, { edit = () => {}, version = VERSION, range = ">=0.26.0-0 <0.27.0", npm } = {}) {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, {
    "package.json": '{\n  "name": "fixture",\n  "version": "0.22.0",\n  "files": [".agents/skills"],\n  "repository": { "type": "git", "url": "git+https://github.com/example/ultimate-brain.git" }\n}\n',
    "CHANGELOG.md": `## ${version} — unreleased\n`,
    "build/TASKS.md": `### CC-1 · One · \`done\` (#1)\n**Release:** ${version}\n**Changelog:** One\n`,
    ".gitattributes": ".agents/skills/** -text\nbrain/** -text\n",
    "snapshot.config.json": JSON.stringify({ cli: range, linked_repo: ["brain-query"] }),
    "skills-provenance/LICENSE": "MIT License\n",
    "skills-provenance/NOTICE.md": "# Notice\n",
    "skills-provenance/upstream.json": `{ "repository": "https://github.com/example/skills", "commit": "${HEX("a")}" }\n`,
    "skills-provenance/import.json": `{ "repository": "https://github.com/example/ultimate-brain-skills", "commit": "${HEX("b")}" }\n`,
    "brain/brain-query/SKILL.md": skill("brain-query"),
    "brain/brain-apply/SKILL.md": skill("brain-apply"),
  });
  const published = join(root, "..", `${root.split(/[\\/]/).pop()}-npm`);
  t.after(() => rmSync(published, { force: true }));
  const state = join(root, "..", `${root.split(/[\\/]/).pop()}-gh.json`);
  t.after(() => rmSync(state, { force: true }));
  writeFileSync(state, JSON.stringify({
    product: "example/sentina-pcs", ci: "CI\tpush\tmain\tcompleted\tsuccess\n", calls: [],
  }));
  const path = fakeCommands(root, {
    gh: `exec "${process.execPath}" "${join(source, "tests", "fixtures", "fake-gh.mjs")}" "$@"`,
    npm: npm?.(published) ?? `case "$1" in
      whoami) printf tester ;;
      owner) printf "tester <t@example.test>\\n" ;;
      view) [ -f '${published}' ] && printf ${version} || exit 1 ;;
      publish) touch '${published}' ;;
    esac`,
  });
  command(root, ["init", "-q", "-b", "main"]);
  command(root, ["config", "user.email", "tests@example.test"]);
  command(root, ["config", "user.name", "Tests"]);
  command(root, ["add", "-A"]);
  replaceCopy(root, buildSnapshot(readSource(root)).files);
  edit(root);
  command(root, ["add", "-A"]);
  command(root, ["commit", "-q", "-m", "fixture"]);
  const origin = `${root}-origin.git`;
  t.after(() => rmSync(origin, { recursive: true, force: true }));
  execFileSync("git", ["init", "-q", "--bare", origin]);
  command(root, ["remote", "add", "origin", origin]);
  command(root, ["push", "-q", "-u", "origin", "main"]);
  const env = { PATH: path, FAKE_GH_STATE: state, UB_SKILLS_REMOTE: join(root, "unreachable-fork.git") };
  const read = () => JSON.parse(readFileSync(state, "utf8"));
  return { root, env, gh: read, origin };
}
