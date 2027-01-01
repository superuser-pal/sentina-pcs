import { execFile } from "node:child_process";
import { promisify } from "node:util";

const exec = promisify(execFile);
export const GITHUB_ADDRESS = "https://github.com/example/brain.git";

export async function addGithubCopy(dir: string, folder: string): Promise<void> {
  await exec("git", ["init", "-q", "--bare", "--initial-branch=main", folder]);
  await exec("git", ["config", `url.${folder}.insteadOf`, GITHUB_ADDRESS], { cwd: dir });
  await exec("git", ["remote", "add", "origin", GITHUB_ADDRESS], { cwd: dir });
}

export async function moveGithubCopy(dir: string, to: string): Promise<void> {
  const { stdout } = await exec("git", ["config", "--name-only", "--get-regexp", "^url\\..*\\.insteadof$"], { cwd: dir, encoding: "utf8" });
  for (const name of stdout.trim().split("\n")) await exec("git", ["config", "--unset", name], { cwd: dir });
  await exec("git", ["config", `url.${to}.insteadOf`, GITHUB_ADDRESS], { cwd: dir });
}
