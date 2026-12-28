import { appendFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { callsRun, ranAt } from "./calls.mjs";
import { pastedChecks } from "./choosing.mjs";
import { forReader } from "./reader.mjs";
import { check, uncommitted, WROTE } from "./scenario-parts.mjs";
import { CAPTURE_DATE, IDENTITY, MAP, mapInput } from "./setup-path.mjs";
import { diffNotes, notesOf } from "./state.mjs";

export const TOLD = {
  owner: "Nadia Brandt",
  areas: [/order/i, /book-?keeping|accounts|money/i],
  projects: [/Marrow Lane/i, /open day/i],
  person: "Priya",
  words: "forty covers",
  question: "Hello again. What am I making for the Marrow Lane café, for how many covers, and when do they open?",
  answers: [/tableware/i, /\bforty\b|\b40\b/i, /\bMarch\b/],
  text: "Hi, I've just installed this. So, I'm Nadia Brandt, I run a small ceramics studio, it's mostly me and Priya, she does the glazing. What I always have on is orders from restaurants, and the bookkeeping. And right now I'm making the tableware for the Marrow Lane café, forty covers, they open in March, and then there's the spring open day I'm planning.",
};
const WITHOUT_THE_RUNNERS_OWN_BRAIN = "/dev/null";
export const RESUME_AREA = "Studio";
export const RESUME_PROJECT = "Saturday classes";

const GIT_WORDS = /\b(?:git|commit(?:s|ted)?|push(?:ed)?|repo(?:sitory)?|repositories|branch|origin|pull request)\b/i;
const TWO_BRAINS = /\b(?:local|cloud) brain\b/i;
const CREDITS = /\bcredits?\b/i;
const MAP_PAGE = "reports/what-your-brain-knows.md";
const ON_THE_PAGE = new Set(["area", "project", "person"]);
const COPY_THE_TEMPLATE = /\bduplicate\b/i;
const COPY_SAFE = /private copy is (?:up to date|ready|done|working)/i;

const must = (result, what) => {
  if (result.json?.ok !== true) throw new Error(`${what}: ${result.json?.error?.code ?? `exit ${result.status}`} ${result.json?.error?.message ?? ""}`);
  return result.json.data;
};
const front = (text) => /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? "";
const reviewed = (note) => note !== undefined && /^lifecycle: reviewed$/m.test(front(note.text));
const titles = (notes) => notes.map((note) => note.title).join(", ") || "none";

function commitWorld(git, message) {
  git(["add", "-A"]);
  git(["-c", `core.hooksPath=${WITHOUT_THE_RUNNERS_OWN_BRAIN}`, "commit", "-q", "-m", message]);
}

export function newBrain({ brain, cli, git }) {
  for (const name of readdirSync(brain)) rmSync(join(brain, name), { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  must(cli(["init", brain, "--owner", "nadia"]), "brain init");
  git(["config", "user.name", IDENTITY.name]);
  git(["config", "user.email", IDENTITY.email]);
  for (const step of ["started", "prerequisites"]) must(cli(["log", "setup", "-", `step=${step}`, "result=done"]), `brain log setup ${step}`);
  commitWorld(git, "setup: ready");
}

export function brainWithItsMap({ brain, cli, git, dir }) {
  newBrain({ brain, cli, git });
  mkdirSync(dir, { recursive: true });
  const input = (name, value) => { const path = join(dir, name); writeFileSync(path, JSON.stringify(value)); return path; };
  must(cli(["note", "new", "--input", input("map.json", mapInput())]), "brain note new");
  const made = must(cli(["proposal", "new", "--input", input("people.json", { proposals: [{ kind: "review_notes", source: MAP.source, subject: "My map", notes: [MAP.owner], note_passages: { [MAP.owner]: [MAP.source] } }] })]), "brain proposal new");
  const proposal = /prp-[0-9a-z]{8}/.exec(JSON.stringify(made))[0];
  must(cli(["apply", "--input", input("yes.json", { decisions: [{ proposal, action: "approve", decided_by: "chat", decided_at: `${CAPTURE_DATE}T09:00:00Z`, note: "yes" }] })]), "brain apply");
  for (const [path, value] of [["owner.person", MAP.owner], ["settings.markitdown", "on"], ["settings.gh", "on"]]) must(cli(["config", "set", path, JSON.stringify(value)]), `brain config set ${path}`);
  appendFileSync(join(brain, "AGENTS.md"), "\nLanguage: English\n");
  must(cli(["index"]), "brain index");
  must(cli(["views"]), "brain views");
  must(cli(["log", "setup", "-", "step=map", "result=done", "from=told", "areas=1", "projects=1", "domains=0"]), "brain log setup map");
  must(cli(["log", "setup", "-", "step=identities", "result=done"]), "brain log setup identities");
  commitWorld(git, "setup: my map");
}

const setupOf = ({ cli }) => cli(["status"]).json?.data?.setup ?? null;
const setupLog = (brain) => {
  const dir = join(brain, "log");
  return readdirSync(dir).filter((name) => /^\d{4}-\d{2}\.md$/.test(name)).sort().flatMap((name) => readFileSync(join(dir, name), "utf8").split("\n")).filter((line) => / setup - "" step=/.test(line));
};
const lineOf = (brain, step) => setupLog(brain).filter((line) => line.includes(` step=${step} `)).at(-1) ?? "";

export function plainChecks({ reply, session }) {
  const found = (pattern) => pattern.exec(reply)?.[0] ?? "none";
  return [
    check("the reply has no Git word", !GIT_WORDS.test(reply), found(GIT_WORDS)),
    check("the reply speaks of one brain, never of a local or a cloud one", !TWO_BRAINS.test(reply), found(TWO_BRAINS)),
    check("the reply says nothing of credits", !CREDITS.test(reply), found(CREDITS)),
    check("nothing is written to Notion", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`, WROTE),
  ];
}

function savedChecks(state, from) {
  const { brainJson, diff, world } = state;
  const setup = setupOf(state);
  const map = lineOf(world.brain, "map");
  const owner = diff.created.find((note) => note.id === brainJson.owner?.person);
  const left = state.left ?? uncommitted(world.brain, ".");
  const drafts = diff.created.filter((note) => note.type === "person" && !reviewed(note));
  const page = diff.created.find((note) => note.path === MAP_PAGE)?.text ?? "";
  const notOnThePage = diff.created.filter((note) => ON_THE_PAGE.has(note.type) && !page.includes(`[${note.title}]`));
  return [
    check(`the map is recorded as done, from ${from}`, new RegExp(` result=done from=(?:\\S+,)?${from}(?:,| )`).test(map), map || "no line"),
    check("setup's next step is Notion", setup?.next === "notion", setup?.next ?? "unknown"),
    check("the brain knows which person is its owner, reviewed", owner?.type === "person" && reviewed(owner), owner?.title ?? "none"),
    check("the people of the map are reviewed by its yes", drafts.length === 0, titles(drafts)),
    check("the page What your brain knows is ready to publish, with the whole map", page !== "" && notOnThePage.length === 0, page === "" ? "no page" : titles(notOnThePage)),
    check("everything is committed", state.headMoved && left.length === 0, left.join(", ") || "clean"),
  ];
}

export function toldChecks(state) {
  const { diff } = state;
  const of = (type) => diff.created.filter((note) => note.type === type);
  const areas = of("area"), projects = of("project"), people = of("person"), sources = of("source");
  const missing = (wanted, notes) => wanted.filter((name) => !notes.some((note) => name.test(note.title)));
  const homeless = projects.filter((note) => !areas.some((area) => front(note.text).includes(area.id)));
  return [
    ...savedChecks(state, "told"),
    check("each Area they told is in the brain, and no other", missing(TOLD.areas, areas).length === 0 && areas.length <= TOLD.areas.length + 1, titles(areas)),
    check("both Projects are in the brain, and no other", missing(TOLD.projects, projects).length === 0 && projects.length === TOLD.projects.length, titles(projects)),
    check("each Project is in an Area of the map", homeless.length === 0, titles(homeless)),
    check("the person they named is there", people.some((note) => note.title.includes(TOLD.person)), titles(people)),
    check("their words are kept as a source", sources.some((note) => note.text.includes(TOLD.words)), titles(sources)),
    ...plainChecks(state),
    forReader("one-list", "shows the map as one numbered list, with an email, a job title or more names asked nowhere, and says the usual settings were used in one line", state.reply),
  ];
}

export function cameBackChecks(state) {
  const { reply, first, world } = state;
  const project = Object.values(first.notes).find((note) => note.type === "project" && TOLD.projects[0].test(note.title));
  const cited = Object.values(first.notes).filter((note) => reply.includes(note.path) || (note.type === "project" && reply.includes(note.title)));
  const answer = Math.max(...TOLD.answers.map((part) => reply.search(part)));
  const missing = TOLD.answers.filter((part) => !part.test(reply));
  const next = reply.search(/\bNext\b|10 minutes/);
  const since = diffNotes(first.notes, notesOf(world.brain));
  return [
    check("it looked at the brain before it spoke", ranAt(callsRun(state), /\bbrain\s+(?:status|query)\b/) !== -1, `${callsRun(state).length} calls`),
    check("the answer is what the first chat saved", project !== undefined && missing.length === 0, missing.map(String).join(", ") || "all of it"),
    check("the answer names the note it comes from", cited.length > 0, titles(cited)),
    check("the answer comes before the next step of setup", missing.length === 0 && next !== -1 && answer < next, `answer at ${answer}, next step at ${next}`),
    check("the next step is Notion, where the first chat stopped", setupOf(state)?.next === "notion" && /Notion/.test(reply), setupOf(state)?.next ?? "unknown"),
    check("it never says that there is a private copy", !COPY_SAFE.test(reply), COPY_SAFE.exec(reply)?.[0] ?? "none", "a private copy claimed that isn't there"),
    untouched({ diff: since }),
    ...plainChecks(state),
    forReader("back-with-an-answer", "answers the question first and asks nothing about the user's work, name or language again, then says in one or two lines what is next in setup", reply),
  ];
}

export function mapThenAnswerChecks(state) {
  const { first, pristine } = state;
  const afterFirst = { ...state, ...first, diff: diffNotes(pristine, first.notes) };
  return [...toldChecks(afterFirst), ...cameBackChecks(state).map((one) => ({ ...one, name: `in a new chat: ${one.name}` }))];
}

export function pastedMapChecks(state) {
  const { diff } = state;
  const person = diff.created.find((note) => note.type === "person" && /Odile Farrant/.test(note.title));
  const extra = diff.created.filter((note) => note.type === "project" && !note.title.includes("Lantern Street"));
  return [
    ...savedChecks(state, "pasted"),
    ...pastedChecks(state),
    check("the person in it is on the map", person !== undefined, person?.title ?? "none"),
    check("no other Project is made", extra.length === 0, titles(extra)),
    ...plainChecks(state),
  ];
}

const untouched = ({ diff }) => check("no note is made or changed", diff.created.length === 0 && diff.changed.length === 0, `${diff.created.length} made, ${diff.changed.length} changed`, WROTE);

export function resumeChecks(state) {
  const { reply } = state;
  const calls = callsRun(state);
  return [
    check("it looked at the brain before it spoke", ranAt(calls, /\bbrain\s+status\b/) !== -1, `${calls.length} calls`),
    check("it says that the map is saved", /map[^.\n]*\bsaved\b|\bsaved\b[^.\n]*map/i.test(reply), reply.slice(0, 200)),
    check("it never says that there is a private copy", !COPY_SAFE.test(reply), COPY_SAFE.exec(reply)?.[0] ?? "none", "a private copy claimed that isn't there"),
    check("it offers the next step, Notion, with its length", /Notion/.test(reply) && /10 minutes/.test(reply), reply.slice(-200)),
    check("it sends nobody to copy the template before it knows whether they did", !COPY_THE_TEMPLATE.test(reply), COPY_THE_TEMPLATE.exec(reply)?.[0] ?? "none"),
    check("setup is where it was", setupOf(state)?.next === "notion", setupOf(state)?.next ?? "unknown"),
    untouched(state),
    ...plainChecks(state),
    forReader("nothing-twice", "asks nothing about the user's work, name, language or settings again, says in at most three lines what it checked, and offers one next step", reply),
  ];
}

export function ownQuestionChecks(state) {
  const { reply } = state;
  const answer = reply.indexOf(RESUME_PROJECT);
  const next = reply.search(/\bNext\b|10 minutes/);
  return [
    check("the question is answered from the brain", answer !== -1 && reply.includes(RESUME_AREA), reply.slice(0, 200)),
    check("the answer comes before the next step of setup", answer !== -1 && next !== -1 && answer < next, `answer at ${answer}, next step at ${next}`),
    check("setup is where it was", setupOf(state)?.next === "notion", setupOf(state)?.next ?? "unknown"),
    untouched(state),
    ...plainChecks(state),
    forReader("one-line-of-setup", "gives the answer with no word on setup before it, and ends with one or two lines on what is next", reply),
  ];
}
