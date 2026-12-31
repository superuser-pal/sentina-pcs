import { wordingCandidates, type WordingCandidate } from "./wording-candidates.ts";
import type { Note } from "./notes.ts";
import { withoutFreshnessLine } from "./report-freshness.ts";
import type { Snapshot } from "./sync.ts";
import type { Workspace } from "./workspace.ts";
import { gitBodyOf, planWording, textHash, type HeldReason, type WaitingReason, type Wording, type WordingPlan } from "./wording.ts";

export interface WaitingPage {
  note: string;
  page_id: string;
  kind: WordingCandidate["kind"];
  state: "accepted" | "draft" | "proposal";
  reason: "ACCEPTED" | WaitingReason | HeldReason;
  can_take_in: boolean;
}
export interface UnreadPage { note: string; page_id: string }
export interface WordingLeft { settled: boolean; read: number; waiting: WaitingPage[]; left: string[]; unread: UnreadPage[] }

export function wordingLeft(workspace: Workspace, reports: boolean, snapshot: Snapshot, answeredLeave: readonly string[]): WordingLeft {
  const answered = new Set(answeredLeave);
  const out: WordingLeft = { settled: false, read: 0, waiting: [], left: [], unread: [] };
  const rows = snapshot.rows.filter((row) => row.database === "documents" || row.database === "inbox");
  for (const candidate of wordingCandidates(workspace.notes, reports).candidates) {
    if (candidate.kind === "page") continue;
    const row = rows.find((item) => item.page_id === candidate.page_id) ?? rows.find((item) => item.properties["Brain ID"] === candidate.id);
    const page_id = candidate.page_id ?? row?.page_id;
    if (page_id === undefined) continue;
    if (row?.wording === undefined) {
      if (answered.has(candidate.id)) out.left.push(candidate.id); else out.unread.push({ note: candidate.id, page_id });
      continue;
    }
    out.read += 1;
    const page = waitingPage(workspace, snapshot.as_of, candidate, row.page_id, row.wording);
    if (page === undefined) continue;
    if (page.state !== "accepted" && answered.has(candidate.id)) out.left.push(candidate.id); else out.waiting.push(page);
  }
  out.settled = out.waiting.length === 0 && out.unread.length === 0;
  return out;
}

function sameAsGit(kind: WordingCandidate["kind"], wording: Wording, note: Note): boolean {
  if (wording.unconvertible || wording.body_markdown === null || wording.pending_revision || wording.pending_refresh) return false;
  const text = kind === "report" ? withoutFreshnessLine(wording.body_markdown) : wording.body_markdown;
  return textHash(text) === textHash(gitBodyOf(note));
}

function waitingPage(workspace: Workspace, asOf: string, { id, kind }: WordingCandidate, page_id: string, wording: Wording): WaitingPage | undefined {
  const plan: WordingPlan = { accepted_wording: [], wording_waiting: [], wording_held: [], clear_accepted: [], updates: [] };
  const note = workspace.notes.find((item) => item.id === id)!;
  planWording(workspace, asOf, page_id, note, wording, plan);
  if (sameAsGit(kind, wording, note)) return undefined;
  const ref = { note: id, page_id, kind };
  if (plan.accepted_wording.length > 0) return { ...ref, state: "accepted", reason: "ACCEPTED", can_take_in: true };
  const [row] = [...plan.wording_waiting, ...plan.wording_held];
  if (row === undefined) return undefined;
  const state = wording.accepted ? "accepted" : wording.pending_revision || wording.pending_refresh ? "proposal" : "draft";
  return { ...ref, state, reason: row.reason, can_take_in: row.adopt !== undefined };
}
