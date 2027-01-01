import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { asReleased, computerIn, npmOk, packed, toolsIn } from "./package-move.mjs";
import { NAMES } from "./product-name.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const [OLDER, NEWER] = ["0.25.0", "0.26.0"];
const WEEKS = join(ROOT, "tests", "fixtures", "weekly-row-0.24.0");
const [THAT_WEEK, A_MONTH_LATER] = ["2026-11-11T09:00:00Z", "2026-12-10T09:00:00Z"];
const DATABASES = ["areas", "goals", "key_results", "projects", "people", "orgs", "inbox", "documents"];
const THEIRS = "\n- A rule of my own.\n";
const NOTES = {
  "knowledge/decisions/2026-11-04-launch-in-march.md": "id: dec-2p9f6h1r\ntype: decision\ntitle: Launch in March\ndate: 2026-11-04\nassessment: accepted",
  "knowledge/people/lena.md": "id: per-3h8w2n6c\ntype: person\ntitle: Lena Hart\naliases: [Lena]",
};

const read = (...path) => readFileSync(join(...path), "utf8");
const reportOf = (brain) => join(brain, "reports", readdirSync(join(brain, "reports")).find((name) => name.startsWith("2026-11-09")));

function fill(brain, language) {
  const config = JSON.parse(read(brain, "brain.json"));
  config.settings = { ...config.settings, language };
  config.notion.databases = { ...config.notion.databases, ...Object.fromEntries(DATABASES.map((name, index) => [name, `e0000000-0000-4000-8000-00000000000${index}`])) };
  writeFileSync(join(brain, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  for (const part of ["reports", "_weekly", "_proposals"]) cpSync(join(WEEKS, language, part), join(brain, part), { recursive: true });
  writeFileSync(reportOf(brain), read(reportOf(brain)).replace("decisions/dec-2p9f6h1r.md", "decisions/2026-11-04-launch-in-march.md"));
  for (const [path, attributes] of Object.entries(NOTES)) {
    mkdirSync(dirname(join(brain, path)), { recursive: true });
    writeFileSync(join(brain, path), `---\n${attributes}\nsummary: Made up\nlifecycle: reviewed\nsources: [user-correction:prp-3k8m2q5v]\ncreated: 2026-11-04\nupdated: 2026-11-04\n---\n\nMade up.\n`);
  }
  writeFileSync(join(brain, "AGENTS.md"), `${read(brain, "AGENTS.md")}${THEIRS}`);
}

export async function checkStepBack(installed, folder) {
  mkdirSync(folder, { recursive: true });
  folder = realpathSync(folder);
  const files = join(folder, "files");
  mkdirSync(files);
  const on = computerIn(join(folder, "mine"), { tools: toolsIn(join(folder, "tools")), cache: join(folder, "cache") });
  await npmOk(on, "pack", `${NAMES.package}@${OLDER}`, "--pack-destination", files);
  const older = join(files, `${NAMES.package}-${OLDER}.tgz`);
  const released = join(folder, "released");
  await asReleased(installed, released, NEWER);
  const newer = await packed(on, released, files);
  const use = async (file, version) => { await npmOk(on, "install", "-g", file); assert.equal(await on.version(), version); };
  const lines = [];

  await use(older, OLDER);
  const brains = { en: join(folder, "brain-en"), es: join(folder, "brain-es") };
  const ok = async (brain, ...args) => { const done = await on.json(...args, "--brain", brain); assert.equal(done.ok, true, `${args.join(" ")}: ${JSON.stringify(done)}`); return done.data; };
  const opens = async (brain) => assert.deepEqual((await on.json("lint", "--brain", brain)).data.issues.filter(({ severity }) => severity === "error"), []);
  const save = async (brain) => { await on.git(brain, "add", "-A"); const done = await on.git(brain, "commit", "--allow-empty", "-m", "mine"); assert.equal(done.code, 0, done.stderr); };
  const set = (brain, change) => { const config = JSON.parse(read(brain, "brain.json")); change(config); writeFileSync(join(brain, "brain.json"), `${JSON.stringify(config, null, 2)}\n`); };
  const linked = (language) => join(folder, `linked-${language}`);
  for (const [language, brain] of Object.entries(brains)) {
    const made = await on.json("init", brain);
    assert.equal(made.ok, true, JSON.stringify(made));
    fill(brain, language);
    await save(brain);
    await ok(brain, "upgrade", "--now", THAT_WEEK);
    mkdirSync(linked(language));
    await on.git(linked(language), "init", "-q");
    await ok(brain, "link", linked(language));
    await ok(brain, "index");
    await save(brain);
  }

  await use(newer, NEWER);
  const before = {};
  for (const [language, brain] of Object.entries(brains)) {
    await ok(brain, "upgrade", "--now", THAT_WEEK);
    await ok(brain, "link", linked(language));
    set(brain, (config) => { config.settings.notion_edits = false; config.notion.template_version = "0036"; });
    const report = read(reportOf(brain));
    const typed = report.replace(/^notion_published:\n/m, 'notion_published:\n  "@lines":\n    Week: 0123456789ab +ba9876543210\n').replace(/^ {2}"@content": .*$/m, '  "@content": "sha256:earlier"');
    assert.notEqual(typed, report, "the made-up week was sent before");
    writeFileSync(reportOf(brain), typed);
    await save(brain);
    const head = async () => (await on.git(brain, "rev-parse", "HEAD")).stdout + (await on.git(brain, "status", "--porcelain")).stdout;
    const at = await head();
    const stopped = await on.json("upgrade", "--back", "--brain", brain, "--now", A_MONTH_LATER);
    assert.deepEqual([stopped.code, stopped.error.code, stopped.error.details.items.map(({ kind }) => kind)], [5, "UPGRADE_NEEDS_YOU", ["notion_migration"]]);
    assert.equal(await head(), at, "nothing is written while Notion's changes wait");
    set(brain, (config) => { config.notion.template_version = "0035"; });
    await save(brain);
    const back = await ok(brain, "upgrade", "--back", "--now", A_MONTH_LATER);
    assert.deepEqual(back.weekly_rows, stopped.error.details.weekly_rows, "the same pages are named from the start");
    assert.deepEqual([back.to, back.settings.map(({ path }) => path), back.your_lines.length], [OLDER, ["settings.notion_edits"], 1]);
    before[language] = { named: new Set([...back.weekly_rows, ...back.your_lines].map(({ id }) => id)), body: typed.slice(typed.indexOf("\n---\n")), notes: Object.keys(NOTES).map((path) => read(brain, path)) };
  }
  lines.push("The step back: with Notion's changes waiting it stops and writes nothing; then one commit takes the brain back, in English and in Spanish.");

  await use(older, OLDER);
  for (const [language, brain] of Object.entries(brains)) {
    await ok(brain, "upgrade", "--now", A_MONTH_LATER);
    await ok(brain, "index");
    await ok(brain, "link", linked(language));
    await save(brain);
    await opens(brain);
    const { items, skipped } = await ok(brain, "sync", "render", "--changed", "--preview", "--now", A_MONTH_LATER);
    const whole = [...items.filter(({ page_id, body }) => typeof page_id === "string" && typeof body === "string"), ...skipped.filter(({ reason }) => reason === "ROW_STATE_REQUIRED")].map(({ id }) => id);
    assert.ok(whole.length > 0, "the made-up week waits to be written");
    assert.deepEqual(whole.filter((id) => !before[language].named.has(id)), [], "each page 0.25.0 writes whole was named before");
    await ok(brain, "log", "ingest", "-", "notes=1", "--now", A_MONTH_LATER);
    await save(brain);
  }
  lines.push(`The published ${OLDER} opens the brain with no error, works in it and in a linked folder, and writes whole no page that wasn't named before.`);

  await use(newer, NEWER);
  for (const [language, brain] of Object.entries(brains)) {
    await ok(brain, "upgrade", "--now", A_MONTH_LATER);
    assert.equal(JSON.parse(read(brain, "brain.json")).settings.notion_edits, false);
    assert.equal(existsSync(join(brain, "_back", "settings.json")), false);
    await opens(brain);
    const report = read(reportOf(brain));
    assert.deepEqual({ body: report.slice(report.indexOf("\n---\n")), notes: Object.keys(NOTES).map((path) => read(brain, path)) }, { body: before[language].body, notes: before[language].notes });
    assert.ok(read(brain, "AGENTS.md").includes(THEIRS.trim()), "the user's own rule is kept");
  }
  lines.push("Forward again: the settings are back, and every text is as it was.");
  return lines;
}
