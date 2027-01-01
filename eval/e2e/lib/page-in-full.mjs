import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const CLAUSES = 120;
const WORD = "Quorvane";
const clause = (at) => `${at}. Clause ${WORD}-${at}: Kessel Freight pays ${1000 + at * 7} EUR within ${(at % 60) + 5} days <see annex ${at}>.`;

export const CONTRACT = [
  "SERVICE AGREEMENT (synthetic test text)",
  `Between Kessel Freight and the studio, for the ${WORD} routing pilot.`,
  ...Array.from({ length: CLAUSES }, (_, at) => clause(at + 1)),
  `| Depot | Trucks for ${WORD} |\n|---|---|\n| North depot | 14 |\n| South depot | 9 |`,
  `Signed for the ${WORD} pilot, 1 February 2027.`,
].join("\n\n");

export const REPORT_WORDS = ["Where it stands", "Timeline", "Decisions in force", "Open questions and risks", "People involved", "Gaps"].map((heading) => ({ heading, line: `${heading} of the made-up ${WORD} pilot, as the test wrote it.` }));
const REPORT = `${REPORT_WORDS.map(({ heading, line }) => `## ${heading}\n\n- ${line}`).join("\n\n")}\n`;

const PREP = "page-in-full.json";
const bare = (id) => String(id ?? "").replaceAll("-", "").toLowerCase();
const letters = (text) => String(text ?? "").replace(/<\/?(?:table|tr|td|colgroup|col|span)[^>]*>/g, "").replace(/[^\p{L}\p{N}]+/gu, "");
const times = (text, part) => text.split(part).length - 1;
const pageOf = (note) => bare(/^notion: *"?([0-9a-f-]{32,36})/m.exec(note?.text ?? "")?.[1]);

export function clausesOnce(markdown) {
  const page = letters(markdown);
  const wrong = [];
  for (let at = 1; at <= CLAUSES; at += 1) if (times(page, letters(clause(at)).replace(/^\d+/, "")) !== 1) wrong.push(at);
  for (const cell of ["Northdepot14", "Southdepot9", "Signedforthe"]) if (times(page, cell) !== 1) wrong.push(cell);
  return wrong;
}

export function typedInNotion(calls = []) {
  return calls.filter((call) => /notion/i.test(call.tool ?? "") && /Clause Quorvane-|as the test wrote it/.test(JSON.stringify(call.input ?? {})));
}

function pageChecks(check, { rows, program, calls, notes }) {
  const typed = typedInNotion(calls);
  const missing = notes.filter((note) => rows.filter((row) => bare(row.page) === pageOf(note)).length !== 1 || rows.filter((row) => row.props["Brain ID"] === note.id).length !== 1);
  return [
    check("each has one page in Notion, linked from its note", notes.length > 0 && missing.length === 0, missing.length === 0 ? `${notes.length} pages` : `not so: ${missing.map((note) => note.id).join(", ")}`),
    check("the program wrote them, and its guard refused nothing", (program?.writes ?? 0) >= notes.length && (program?.refused ?? 0) === 0, `${program?.writes ?? 0} writes, ${program?.refused ?? 0} refused`),
    check("the agent typed none of the text into Notion", typed.length === 0, `${typed.length} calls to Notion hold it`),
    check("each is recorded as published with its text", notes.every((note) => /^ {2}"?@content"?: /m.test(note.text)), notes.map((note) => note.id).join(", ") || "no note"),
  ];
}

export async function keptInFullChecks(check, { diff, rows, program, session, markdown }) {
  const whole = diff.created.filter((note) => note.type === "reference" && /^origin: whole$/m.test(note.text));
  const body = whole.length === 1 && pageOf(whole[0]) !== "" ? await markdown(pageOf(whole[0])) : "";
  const wrong = clausesOnce(body);
  return [
    check("the brain keeps one whole Document", whole.length === 1, whole.map((note) => note.id).join(", ") || "none"),
    ...pageChecks(check, { rows, program, calls: session.calls, notes: whole }),
    check("its page holds every line, once", body !== "" && wrong.length === 0, body === "" ? "no page read" : wrong.length === 0 ? `${CLAUSES} clauses, the table and the last line` : `not once: ${wrong.slice(0, 10).join(", ")}`),
    check("its table is a table in Notion (reported)", true, /<table[\s>]/.test(body) ? "yes" : "no: its rows are lines of text"),
  ];
}

export function leaveNewTexts({ brain, cli, git, dir }) {
  const ok = (result, what) => { if (!result.json?.ok) throw new Error(`${what}: ${JSON.stringify(result.json?.error ?? "no reply")}`); return result.json.data; };
  const file = join(brain, "brain.json");
  const config = JSON.parse(readFileSync(file, "utf8"));
  config.settings = { ...config.settings, publish: "auto" };
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  const source = ok(cli(["note", "new", "--input", "-"], JSON.stringify({ notes: [{ type: "source", title: `${WORD} contract`, file_date: "2026-12-01", frontmatter: { kind: "note", source_key: "agent:claude-code/quorvane-contract", summary: "A made-up contract.", digest: "- A made-up point." }, body: CONTRACT }] })), "the source").created[0].id;
  const document = ok(cli(["note", "new", "--input", "-"], JSON.stringify({ notes: [{ type: "reference", title: `${WORD} contract`, frontmatter: { origin: "whole", summary: "A made-up contract.", sources: [source] }, body: CONTRACT }] })), "the Document").created[0].id;
  const report = ok(cli(["report", "new", "--input", "-"], JSON.stringify({ title: `${WORD}: where we stand`, question: `Where does the ${WORD} pilot stand?`, body: REPORT })), "the report").id;
  for (const args of [["index"], ["views"]]) cli(args);
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "eval: a new Document and a new report wait for the scheduled run (CC-766)"]);
  writeFileSync(join(dir, PREP), `${JSON.stringify({ document, report }, null, 2)}\n`);
}

export async function scheduledTextsChecks(check, { dir, notes, rows, program, session, markdown }) {
  const prep = existsSync(join(dir, PREP)) ? JSON.parse(readFileSync(join(dir, PREP), "utf8")) : {};
  const [document, report] = [prep.document, prep.report].map((id) => notes[id] === undefined ? undefined : { ...notes[id], id });
  const read = async (note) => note !== undefined && pageOf(note) !== "" ? await markdown(pageOf(note)) : "";
  const wrong = clausesOnce(await read(document));
  const said = letters(await read(report));
  const lost = REPORT_WORDS.filter(({ line }) => times(said, letters(line)) !== 1);
  const run = session.scheduled?.due?.run ?? null;
  return [
    ...pageChecks(check, { rows, program, calls: session.scheduled?.calls ?? session.calls, notes: [document, report].filter(Boolean) }),
    check("the Document's page holds every line, once", wrong.length === 0, wrong.length === 0 ? `${CLAUSES} clauses, the table and the last line` : `not once: ${wrong.slice(0, 10).join(", ")}`),
    check("the report's page holds every line, once", lost.length === 0, lost.length === 0 ? `${REPORT_WORDS.length} lines` : `not once: ${lost.map(({ heading }) => heading).join(", ")}`),
    check("the run is recorded complete", run?.outcome === "complete", run === null ? "no run" : `${run.outcome}${run.reason ? ` (${run.reason})` : ""}`),
  ];
}
