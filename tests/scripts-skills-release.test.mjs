import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { prepareSkills } from "../scripts/skills-release.mjs";
import { checkCopy } from "../scripts/skills-snapshot.mjs";
import { command, runAsync, test } from "./scripts-helpers.mjs";
import { HEX, skillsRelease, VERSION } from "./skills-release-fixture.mjs";

const release = (fixture, args) => runAsync("release.mjs", args, { root: fixture.root, env: fixture.env });
const headOf = (fixture) => command(fixture.root, ["rev-parse", "HEAD"]).trim();
const snapshot = ".agents/skills/snapshot.json";

function onlyProductWasAsked(fixture) {
  const calls = fixture.gh().calls;
  assert.ok(calls.some((call) => call.startsWith("api repos/example/sentina-pcs/actions/runs")));
  assert.ok(calls.every((call) => call.startsWith("repo view") || call.startsWith("api repos/example/sentina-pcs/actions/runs")), calls.join("\n"));
}

test("a candidate dry run passes with only the product repository reachable (skills-delivery §9.16)", async (t) => {
  const fixture = skillsRelease(t);
  const head = headOf(fixture);
  const result = await release(fixture, [VERSION, "--dry-run"]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /\n\nSkills: ultimate-brain-skills 1\.26\.0-rc\.1 \(sha256-[0-9a-f]{64}\)\n/);
  assert.equal(headOf(fixture), head);
  assert.equal(command(fixture.root, ["status", "--porcelain"]), "");
  assert.equal(command(fixture.root, ["tag"]), "");
  onlyProductWasAsked(fixture);
});

test("rehearsed publication ships the tag's skills, version, provenance and licences in npm (skills-delivery §9.16)", async (t) => {
  const fixture = skillsRelease(t);
  const source = headOf(fixture);
  const result = await release(fixture, [VERSION]);
  assert.equal(result.status, 0, result.stderr);
  const tagged = command(fixture.root, ["show", `v${VERSION}:${snapshot}`]);
  const manifest = JSON.parse(tagged);
  assert.deepEqual([manifest.version, manifest.cli, manifest.source], ["1.26.0-rc.1", ">=0.26.0-0 <0.27.0", { repository: "https://github.com/example/ultimate-brain", commit: source }]);
  assert.deepEqual(manifest.upstream, { repository: "https://github.com/example/skills", commit: HEX("a") });
  assert.equal(command(fixture.root, ["rev-parse", "HEAD^"]).trim(), source);
  assert.equal(command(fixture.root, ["rev-parse", "HEAD"]).trim(), execFileSync("git", ["--git-dir", fixture.origin, "rev-parse", `v${VERSION}^{commit}`], { encoding: "utf8" }).trim());
  assert.equal(checkCopy(fixture.root, { commit: "HEAD" }).reason, null);
  assert.ok(readFileSync(join(fixture.root, "CHANGELOG.md"), "utf8").includes(`Skills: ${manifest.name} ${manifest.version} (${manifest.integrity})`));
  const [packed] = JSON.parse(execFileSync("npm", ["pack", "--ignore-scripts", "--json"], { cwd: fixture.root, encoding: "utf8" }));
  const files = command(fixture.root, ["ls-tree", "-r", "--name-only", "HEAD", ".agents/skills"]).trim().split("\n");
  for (const path of files) {
    const bytes = execFileSync("tar", ["-xOf", join(fixture.root, packed.filename), `package/${path}`]);
    assert.deepEqual(bytes, readFileSync(join(fixture.root, path)), path);
  }
  for (const name of ["LICENSE", "NOTICE.md"]) {
    assert.deepEqual(readFileSync(join(fixture.root, ".agents", "skills", name)), readFileSync(join(fixture.root, "skills-provenance", name)));
  }
  onlyProductWasAsked(fixture);
});

test("the release refuses a hand-edited copy or an incompatible CLI range before writing", async (t) => {
  for (const [options, message] of [
    [{ edit: (root) => writeFileSync(join(root, ".agents", "skills", "brain-apply", "SKILL.md"), "edited\n") }, /Release refused: skills copy: file-mismatch: brain-apply\/SKILL\.md/],
    [{ range: ">=0.25.0-0 <0.26.0-0" }, /Release refused: skills range .* excludes 0\.26\.0-rc\.1/],
  ]) {
    const fixture = skillsRelease(t, options);
    const head = headOf(fixture);
    const result = await release(fixture, [VERSION]);
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, message);
    assert.equal(headOf(fixture), head);
    assert.equal(command(fixture.root, ["tag"]), "");
  }
});

test("the stable release snapshot uses a stable version above the last fork snapshot", (t) => {
  const fixture = skillsRelease(t);
  const prepared = prepareSkills({ root: fixture.root, productVersion: "0.26.0", head: headOf(fixture) });
  assert.deepEqual(prepared.problems, []);
  assert.equal(JSON.parse(prepared.files.get("snapshot.json")).version, "1.26.0");
});
