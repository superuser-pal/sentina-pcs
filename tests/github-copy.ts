import { execFile } from "node:child_process";
import { promisify } from "node:util";

const exec = promisify(execFile);
export const GITHUB_ADDRESS = "https://github.com/example/brain.git";

export async function addGithubCopy(dir: string, folder: string): Promise<void> {
  await exec("git", ["init", "-q", "--bare", "--initial-branch=main", folder]);
  await exec("git", ["config", `url.${folder}.insteadOf`, GITHUB_ADDRESS], { cwd: dir });
  await exec("git", ["remote", "add", "origin", GITHUB_ADDRESS], { cwd: dir });
}
