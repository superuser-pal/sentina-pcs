import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";

import { addGithubCopy } from "./github-copy.mjs";

export const SETUP_STEPS = ["install", "configure", "map", "connect", "copy", "capture", "answer", "report", "schedule"];
export const NEEDS_NOTION = new Set(["connect"]);
export const NOT_IN_CI = "not run: it needs Notion, so only the end-to-end run proves it, against the kept test space";

export const IDENTITY = { name: "Setup Tester", email: "setup-tester@setup.example" };
export const LANGUAGE = "English";
export const CAPTURE_DATE = "2026-12-20";
export const CAPTURE = {
  source: "src-k7n5pen8", note: "dec-k7n5pen8", key: "agent:claude-code/e2e-setup-first-capture",
  fact: "The kiln room opens at 07:15 on Saturdays, from January.",
  question: "When does the kiln room open on Saturdays?",
};
export const MAP = {
  source: "src-m4p8t2wy", owner: "per-m4p8t2wy", area: "area-m4p8t2wy", project: "prj-m4p8t2wy",
  key: "agent:claude-code/2026-12-20-setup-seeding", said: "I run a pottery studio, and this month I open Saturday classes.",
};
export const NEXT_AFTER = { configure: "map", map: "notion", answer: null };

const check = (name, ok, read) => ({ name, ok: Boolean(ok), read });
const same = (a, b) => String(a ?? "").replace(/-/g, "") === String(b ?? "").replace(/-/g, "");
const real = (path) => { try { return realpathSync(path); } catch { return path; } };
const fileText = (path) => { try { return readFileSync(path, "utf8"); } catch { return null; } };

export function setupFolders(root) {
  const home = join(root, "home");
  return { root, home, brain: join(root, "brain"), drop: join(root, "drop"), origin: join(root, "origin.git"), launchAgents: join(home, "launch-agents"), windowsTasks: join(home, "windows-tasks"), gitconfig: join(home, ".gitconfig") };
}

export function identityEnv(folders) {
  return { GIT_CONFIG_GLOBAL: folders.gitconfig, GIT_CONFIG_NOSYSTEM: "1" };
}

export function captureInput() {
  const { source, note, key, fact } = CAPTURE;
  return {
    notes: [
      { type: "source", id: source, title: "Kiln room hours", file_date: CAPTURE_DATE, frontmatter: { source_key: key, kind: "chat", summary: fact }, body: `${fact}\n` },
      { type: "decision", id: note, title: "Open the kiln room at 07:15 on Saturdays", file_date: CAPTURE_DATE, frontmatter: { summary: fact, date: CAPTURE_DATE, assessment: "provisional", sources: [key] }, body: `## Decision\n${fact}\n` },
    ],
  };
}

export function mapInput() {
  const { source, owner, area, project, key, said } = MAP;
  const sources = [key];
  return {
    notes: [
      { type: "source", id: source, title: "Setup: my work (owner ruling)", file_date: CAPTURE_DATE, frontmatter: { source_key: key, kind: "note" }, body: `${said}\n` },
      { type: "area", id: area, title: "Studio", file_date: CAPTURE_DATE, frontmatter: { summary: "The pottery studio.", sources }, body: "The pottery studio.\n" },
      { type: "project", id: project, title: "Saturday classes", file_date: CAPTURE_DATE, frontmatter: { summary: "Open classes on Saturdays.", area, sources }, body: "Open classes on Saturdays.\n" },
      { type: "person", id: owner, title: IDENTITY.name, file_date: CAPTURE_DATE, frontmatter: { summary: "The owner of this brain.", sources }, body: "The owner of this brain.\n" },
    ],
  };
}

export function brainRunner({ bin, folders, env = {} }) {
  const base = { ...process.env, HOME: folders.home, USERPROFILE: folders.home, UB_LAUNCH_AGENTS_DIR: folders.launchAgents, UB_WINDOWS_TASKS_DIR: folders.windowsTasks, NO_COLOR: "1", ...identityEnv(folders), ...env };
  for (const key of ["BRAIN_DIR", "NOTION_TOKEN", "UB_TEST_NOTION_API"]) delete base[key];
  return (args, { input } = {}) => {
    const r = spawnSync(process.execPath, [bin, ...args, "--brain", folders.brain, "--json"], { encoding: "utf8", env: base, input: input ?? "", maxBuffer: 1 << 26 });
    let json = null;
    try { json = JSON.parse(r.stdout); } catch {}
    return { status: r.status, json, stdout: r.stdout, stderr: r.stderr };
  };
}

export function gitIn(folder, args, env = {}) {
  return execFileSync("git", args, { cwd: folder, encoding: "utf8", env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1", ...env } }).trim();
}

export function brainOnPathFor(folders, command) {
  const bin = join(folders.root, "bin");
  mkdirSync(bin, { recursive: true });
  const words = command.map((word) => `"${word.replaceAll("\\", "/")}"`).join(" ");
  writeFileSync(join(bin, "brain"), `#!/bin/sh\nexec ${words} "$@"\n`, { mode: 0o755 });
  return { PATH: `${bin}${delimiter}${process.env.PATH ?? ""}` };
}

const must = async (call, what) => {
  const r = await call;
  if (!r.json?.ok) throw new Error(`${what}: ${r.json?.error?.code ?? `exit ${r.status}`} ${r.json?.error?.message ?? r.stderr.slice(-300)}`);
  return r.json.data;
};
const addRule = (folders, line) => {
  const path = join(folders.brain, "AGENTS.md");
  if (!readFileSync(path, "utf8").split("\n").includes(line)) appendFileSync(path, `\n${line}\n`);
};
const commit = (folders, message, brainCommand) => {
  gitIn(folders.brain, ["add", "-A"]);
  if (gitIn(folders.brain, ["status", "--porcelain"]) !== "") gitIn(folders.brain, ["commit", "-q", "-m", message], brainOnPathFor(folders, brainCommand));
  if (hasOrigin(folders)) gitIn(folders.brain, ["push", "-q", "-u", "origin", "HEAD"]);
};
const hasOrigin = (folders) => gitIn(folders.brain, ["remote"]).split("\n").includes("origin");
const setupLines = (brain) => {
  const dir = join(brain, "log");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => /^\d{4}-\d{2}\.md$/.test(f)).sort().flatMap((f) => readFileSync(join(dir, f), "utf8").split("\n")).filter((l) => / setup - "" step=/.test(l));
};
const linesOf = (brain, step) => setupLines(brain).filter((l) => l.includes(` step=${step} `) || l.endsWith(` step=${step}`));
const notesWithId = (brain, id) => {
  const found = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if ([".git", ".agents", ".claude", "node_modules"].includes(e.name)) continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".md") && new RegExp(`^id: ${id}$`, "m").test(readFileSync(p, "utf8"))) found.push(p);
    }
  };
  if (existsSync(brain)) walk(brain);
  return found;
};
const entriesIn = (folder) => (existsSync(folder) ? readdirSync(folder) : []);

export function setupPath({ folders, run, installed, version, space = null, brainCommand }) {
  const status = async () => (await run(["status"])).json?.data ?? null;
  const stepOf = (s, step) => s?.setup?.steps?.find((entry) => entry.step === step);
  const stepRead = (s, step) => { const found = stepOf(s, step); return found ? (found.done ? "done" : `open: ${found.open.join(", ")}`) : "?"; };
  const writeNotes = async (name, notes) => {
    const input = join(folders.root, name);
    mkdirSync(folders.root, { recursive: true });
    writeFileSync(input, JSON.stringify(notes));
    const r = await run(["note", "new", "--input", input]);
    if (r.json?.error?.code !== "ID_IN_USE") await must(r, "brain note new");
  };
  const acts = {
    install() {},
    async configure() {
      mkdirSync(folders.home, { recursive: true });
      writeFileSync(folders.gitconfig, `[user]\n\tname = ${IDENTITY.name}\n\temail = ${IDENTITY.email}\n[commit]\n\tgpgsign = false\n`);
      await must(run(["init", folders.brain]), "brain init");
      gitIn(folders.brain, ["config", "user.name", IDENTITY.name]);
      gitIn(folders.brain, ["config", "user.email", IDENTITY.email]);
      gitIn(folders.brain, ["config", "commit.gpgsign", "false"]);
      if (!setupLines(folders.brain).length) await must(run(["log", "setup", "-", "step=started", "result=done"]), "brain log setup started");
      await must(run(["log", "setup", "-", "step=prerequisites", "result=done"]), "brain log setup prerequisites");
      commit(folders, "setup: ready", brainCommand);
    },
    async map() {
      await writeNotes("map.json", mapInput());
      await must(run(["config", "set", "owner.person", JSON.stringify(MAP.owner)]), "brain config set owner.person");
      addRule(folders, `Language: ${LANGUAGE}`);
      for (const [path, value] of [["settings.markitdown", "on"], ["settings.gh", "on"], ["settings.publish", "ask"], ["settings.push", "auto"]]) await must(run(["config", "set", path, JSON.stringify(value)]), `brain config set ${path}`);
      await must(run(["log", "setup", "-", "step=map", "result=done", "from=told", "areas=1", "projects=1", "domains=0"]), "brain log setup map");
      await must(run(["log", "setup", "-", "step=identities", "result=done"]), "brain log setup identities");
      commit(folders, "setup: my map", brainCommand);
    },
    async connect() {
      if (!space) throw new Error(NOT_IN_CI);
      for (const [key, id] of Object.entries(space.databases)) await must(run(["config", "set", key === "tasks" ? "notion.tasks.database" : `notion.databases.${key}`, JSON.stringify(id)]), `brain config set ${key}`);
      if (space.templateVersion) await must(run(["config", "set", "notion.template_version", JSON.stringify(space.templateVersion)]), "brain config set notion.template_version");
      await must(run(["log", "setup", "-", "step=notion-mcp", "result=done"]), "brain log setup notion-mcp");
      await must(run(["log", "setup", "-", "step=connect", "result=done", "examples=0"]), "brain log setup connect");
      commit(folders, "setup: connect the brain to Notion", brainCommand);
    },
    async copy() {
      if (!existsSync(folders.origin)) execFileSync("git", ["init", "-q", "--bare", folders.origin]);
      if (!hasOrigin(folders)) addGithubCopy((args) => gitIn(folders.brain, args), folders.origin);
      gitIn(folders.brain, ["push", "-q", "-u", "origin", "HEAD"]);
      await must(run(["log", "setup", "-", "step=backup", "result=done"]), "brain log setup backup");
      commit(folders, "setup: the private copy", brainCommand);
    },
    async capture() {
      mkdirSync(folders.drop, { recursive: true });
      addRule(folders, `Drop folder: ${folders.drop}`);
      await writeNotes("capture.json", captureInput());
      if (!linesOf(folders.brain, "project").length) await must(run(["log", "setup", "-", "step=project", "result=done", "taken=1", "left_out=0", "unsure=0"]), "brain log setup project");
      commit(folders, "setup: one project", brainCommand);
    },
    async answer() {
      const found = await must(run(["query", "--candidates", CAPTURE.question]), "brain query --candidates");
      await must(run(["log", "setup", "-", "step=answer", "result=done", "cited=pass", "used=said"]), "brain log setup answer");
      await must(run(["log", "setup", "-", "step=finished", "result=done"]), "brain log setup finished");
      commit(folders, "setup: an answer used, finished", brainCommand);
      return found;
    },
    async schedule() {
      await must(run(["config", "set", "settings.schedule", JSON.stringify("off")]), "brain config set settings.schedule");
      await must(run(["log", "setup", "-", "step=schedule", "result=declined"]), "brain log setup schedule");
      commit(folders, "setup: no schedule", brainCommand);
    },
    async report() {
      await must(run(["log", "setup", "-", "step=finished", "result=done", "report=declined"]), "brain log setup finished, with the report's answer");
      commit(folders, "setup: the report not sent", brainCommand);
    },
  };

  const checks = {
    async install() {
      const said = await run(["--version"]);
      const printed = said.json?.data?.version ?? null;
      const s = existsSync(folders.brain) ? await status() : null;
      const out = [
        check("the installed program answers with the package's version", printed === version, printed ?? `exit ${said.status}`),
        check("its files are the installed package's", existsSync(join(installed, "package.json")) && JSON.parse(readFileSync(join(installed, "package.json"), "utf8")).version === version, existsSync(installed) ? "installed" : "not installed"),
      ];
      if (s) out.push(check("the brain runs on the installed package, not a source checkout", same(real(s.product?.path), real(installed)) && s.version_check?.running === version, s.version_check?.running ?? "unknown"));
      return out;
    },
    async configure() {
      const s = await status();
      const line = linesOf(folders.brain, "prerequisites").at(-1) ?? "";
      return [
        check("brain init made a brain", Boolean(s), s ? "a brain" : "no brain"),
        check("the first step is done, with the Git identity", stepOf(s, "ready")?.done && s.setup.checks.git_identity, stepRead(s, "ready")),
        check("setup asked nothing about Notion AI or meetings", line !== "" && !/ (credits|meetings|notion_ai)=/.test(line), line ? line.replace(/^- \S+ /, "") : "no prerequisites line"),
        check("everything setup wrote is committed", s && gitIn(folders.brain, ["status", "--porcelain"]) === "", s ? "clean" : "no brain"),
      ];
    },
    async map() {
      const s = await status();
      const json = JSON.parse(fileText(join(folders.brain, "brain.json")) ?? "{}");
      const parts = s?.setup?.map ?? [];
      const has = (part, id) => parts.some((entry) => entry.part === part && entry.id === id);
      return [
        check("the map's step is done", stepOf(s, "map")?.done, stepRead(s, "map")),
        check("the map names the owner, the Area and the Project", has("you", MAP.owner) && has("area", MAP.area) && has("project", MAP.project), `${parts.length} parts`),
        check("the usual settings are written: MarkItDown and gh on", json.settings?.markitdown === "on" && json.settings?.gh === "on", `markitdown ${json.settings?.markitdown ?? "absent"}, gh ${json.settings?.gh ?? "absent"}`),
      ];
    },
    async connect() {
      const s = await status();
      const json = JSON.parse(fileText(join(folders.brain, "brain.json")) ?? "{}");
      const n = json.notion ?? {};
      const stored = (key) => (key === "tasks" ? n.tasks?.database : n.databases?.[key]);
      const keys = Object.keys(space?.databases ?? {});
      const wrong = keys.filter((k) => !same(stored(k), space.databases[k]));
      const out = [
        check("every database of Core and of the modules on is stored", s?.setup?.checks?.databases === true, `databases ${s?.setup?.checks?.databases ?? "?"}`),
        check("each stored database is the space's own", keys.length > 0 && wrong.length === 0, keys.length ? (wrong.length ? `another id for ${wrong.join(", ")}` : `${keys.length} databases`) : "no space"),
        check("the Notion connection is recorded done", Boolean(s?.setup?.recorded?.["notion-mcp"]), s?.setup?.recorded?.["notion-mcp"] ? "recorded" : "not recorded"),
      ];
      if (space?.keptAmong) {
        const shared = space.keptAmong({ ...n.databases, tasks: n.tasks?.database });
        out.unshift(check("no stored database is the kept test space's", shared.length === 0, shared.join(", ") || "none"));
      }
      if (space?.templateVersion !== undefined) out.push(check("the template version is stored", space.templateVersion !== null && n.template_version === space.templateVersion, `${n.template_version ?? "absent"}, the space shows ${space.templateVersion ?? "no Template version line"}`));
      if (space?.reach) {
        const reached = [];
        for (const k of keys) if (stored(k) && (await space.reach(stored(k)))) reached.push(k);
        out.push(check("the existing connection reaches each stored database", keys.length > 0 && reached.length === keys.length, `${reached.length} of ${keys.length}`));
      }
      return out;
    },
    async copy() {
      const s = existsSync(folders.brain) ? await status() : null;
      const sent = s?.backup?.upstream != null && s.backup.ahead === 0;
      return [
        check("the private copy's step is done", stepOf(s, "private-copy")?.done, stepRead(s, "private-copy")),
        check("the copy holds every commit", sent, s?.backup?.upstream ? `${s.backup.ahead} commits behind` : "nothing sent"),
        check("loading isn't held", s?.setup?.loading?.held === false, `why ${s?.setup?.loading?.why ?? "none"}`),
      ];
    },
    async capture() {
      const s = existsSync(folders.brain) ? await status() : null;
      const brought = s?.setup?.brought ?? [];
      const note = notesWithId(folders.brain, CAPTURE.note);
      const source = notesWithId(folders.brain, CAPTURE.source);
      const committed = existsSync(folders.brain) && gitIn(folders.brain, ["status", "--porcelain"]) === "";
      return [
        check("the capture is one note and one source", note.length === 1 && source.length === 1, `${note.length} notes, ${source.length} sources`),
        check("the note holds what was said", note.length === 1 && readFileSync(note[0], "utf8").includes(CAPTURE.fact), note.length ? "held" : "no note"),
        check("the capture is committed", note.length === 1 && committed, committed ? "committed" : "uncommitted"),
        check("the project's step is done, with the drop folder", stepOf(s, "project")?.done, stepRead(s, "project")),
        check("until setup ends, what was brought in is named and never said to be in Notion", s?.setup?.finished || (brought.length === 1 && brought[0].id === CAPTURE.source && brought[0].notion_read === null), s?.setup?.finished ? "setup is over" : `${brought.length} brought in`),
      ];
    },
    async answer(found) {
      const s = existsSync(folders.brain) ? await status() : null;
      const top = found?.candidates?.[0];
      return [
        check("the first answer finds the capture first", top?.id === CAPTURE.note, top?.id ?? (found ? "nothing found" : "not asked")),
        check("it quotes the captured fact", (top?.snippets ?? []).some((x) => x.text.includes(CAPTURE.fact)), top ? `${top.snippets?.length ?? 0} snippets` : "nothing found"),
        check("the answer's step is done and setup is finished", stepOf(s, "answer")?.done && s.setup.finished, `${stepRead(s, "answer")}, finished ${s?.setup?.finished ?? "?"}`),
      ];
    },
    async schedule() {
      const s = existsSync(folders.brain) ? await status() : null;
      const json = JSON.parse(fileText(join(folders.brain, "brain.json")) ?? "{}");
      const lines = linesOf(folders.brain, "schedule");
      const entries = [...entriesIn(folders.launchAgents), ...entriesIn(folders.windowsTasks)];
      return [
        check("the declined schedule is recorded once", lines.length === 1 && / result=declined/.test(lines[0]) && Boolean(s?.setup?.recorded?.schedule), `${lines.length} schedule lines`),
        check("the schedule is off and nothing is scheduled", json.settings?.schedule === "off" && entries.length === 0, `settings.schedule ${JSON.stringify(json.settings?.schedule ?? null)}, ${entries.length} entries`),
        check("a resumed setup doesn't offer the schedule again", s && !s.attention.warnings.some(({ key }) => key === "schedule-offer"), s ? "no offer waits" : "no brain"),
      ];
    },
  };

  checks.report = async () => {
    const s = existsSync(folders.brain) ? await status() : null;
    const lines = linesOf(folders.brain, "finished").filter((line) => / report=/.test(line));
    return [
      check("the declined setup report is recorded once, on the finished line", lines.length === 1 && / report=declined/.test(lines[0]), `${lines.length} finished lines with an answer`),
      check("a resumed setup doesn't offer the setup report again", s?.setup?.report === "declined" && s?.setup?.finished === true, `report ${s?.setup?.report ?? "?"}, finished ${s?.setup?.finished ?? "?"}`),
    ];
  };
  const passes = async (step, given) => (await checks[step](given)).every((c) => c.ok);
  return { acts, checks, passes, status };
}

export async function walkSetup({ path, steps = SETUP_STEPS, skip = new Set() }) {
  const results = [];
  for (const step of steps) {
    if (skip.has(step)) { results.push({ step, ran: false, why: NOT_IN_CI, help: null, checks: [] }); continue; }
    const given = await path.acts[step]();
    results.push({ step, ran: true, help: null, checks: await path.checks[step](given) });
  }
  return results;
}

export async function stopAndResume({ make, stopAfter, steps = SETUP_STEPS, skip = new Set() }) {
  const { path, folders, run } = make();
  const done = steps.slice(0, steps.indexOf(stopAfter) + 1).filter((s) => !skip.has(s));
  const given = {};
  for (const step of done) given[step] = await path.acts[step]();
  const stopped = existsSync(folders.brain) ? (await path.status())?.setup?.next ?? null : null;
  const again = existsSync(folders.brain) ? await run(["init", folders.brain]) : null;
  if (done.includes("capture")) await path.acts.capture();
  for (const step of steps) if (!skip.has(step) && !(await path.passes(step, given[step]))) given[step] = await path.acts[step]();
  const out = [];
  const expected = NEXT_AFTER[[...done].reverse().find((s) => s in NEXT_AFTER)];
  if (expected !== undefined) out.push(check(`stopped after ${stopAfter}, setup resumes at the step after the last one done, or is over`, stopped === expected, `next ${stopped ?? "none"}`));
  if (again) out.push(check(`stopped after ${stopAfter}, a second brain init leaves the brain as it is`, again.json?.ok === false, again.json?.error?.code ?? "made again"));
  for (const step of steps.filter((s) => !skip.has(s))) for (const c of await path.checks[step](given[step])) out.push({ ...c, name: `stopped after ${stopAfter}, then resumed: ${c.name}` });
  return out;
}

export function removeSetupFolders(folders) {
  rmSync(folders.root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
}

export function writeSetupRecord(file, results) {
  writeFileSync(file, `${JSON.stringify(results.map(({ step, ran, why, help, checks }) => ({ step, ran, ...(why ? { why } : {}), help, passed: checks.filter((c) => c.ok).length, of: checks.length })), null, 2)}\n`);
}

export function installedOf(server) {
  return resolve(server, "..", "..", "..");
}

export async function endToEndSetup({ installed, dir, space }) {
  const version = JSON.parse(readFileSync(join(installed, "package.json"), "utf8")).version;
  const bin = join(installed, "bin", "brain.js");
  const make = (name) => () => {
    const folders = setupFolders(join(dir, name));
    removeSetupFolders(folders);
    const run = brainRunner({ bin, folders });
    return { folders, run, path: setupPath({ folders, run, installed, version, space, brainCommand: [process.execPath, bin] }) };
  };
  const whole = make("setup")();
  const results = await walkSetup({ path: whole.path });
  const out = results.flatMap(({ step, checks }) => checks.map((c) => ({ ...c, name: `${step}: ${c.name}` })));
  removeSetupFolders(whole.folders);
  for (const stopAfter of SETUP_STEPS) {
    const make1 = make(`stop-${stopAfter}`);
    let made;
    out.push(...(await stopAndResume({ make: () => (made = make1()), stopAfter })));
    removeSetupFolders(made.folders);
  }
  return out;
}
