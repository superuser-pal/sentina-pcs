import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);

export async function commitAll(dir: string, message: string): Promise<void> {
  await exec("git", ["-C", dir, "add", "-A"]);
  await exec("git", ["-C", dir, "-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "--allow-empty", "-qm", message]);
}

export async function earlierWork(dir: string, { id = "wf-3k7m2p9q", folder, destination, repo, over = {} }: { id?: string; folder: string; destination: { project: string } | { area: string }; repo?: string; over?: Record<string, unknown> }): Promise<string> {
  const record = {
    id, rev: 1, state: "connected", opted_in: { at: "2026-11-03T10:00:00Z", statement: "Connect it" }, folder: { name: basename(folder), ...(repo === undefined ? {} : { repo }) }, destination,
    settings: { work_type: "general", logging: "tasks_only", custom: [], read_at: "2026-11-03T10:00:00Z" },
    status_map: { todo: "To Do", in_progress: "Doing", waiting: "Waiting On", review: "To review", done: "Done", dropped: "Won't Do" }, status_read: {}, modules_offered: [], outside: [], needs_you: [], summary: { written_at: null, sha256: null }, ...over,
  };
  await mkdir(join(dir, "_workflows", id), { recursive: true });
  await writeFile(join(dir, "_workflows", id, "workflow.json"), `${JSON.stringify(record, null, 2)}\n`);
  await writeFile(join(folder, ".brain-workflow.json"), `${JSON.stringify({ workflow: id }, null, 2)}\n`);
  await commitAll(dir, "Work connected before 0.26.0");
  return id;
}

export async function asBefore026(dir: string, id: string, over: Record<string, unknown> & { destination: { project: string } | { area: string } }): Promise<void> {
  const path = join(dir, "_workflows", id, "workflow.json");
  await writeFile(path, `${JSON.stringify({ ...JSON.parse(await readFile(path, "utf8")), ...over }, null, 2)}\n`);
  await commitAll(dir, "As it was before 0.26.0");
}
