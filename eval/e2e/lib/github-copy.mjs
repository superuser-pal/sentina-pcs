const ADDRESS = "https://github.com/example/brain.git";

export function addGithubCopy(git, folder) {
  git(["config", `url.${folder}.insteadOf`, ADDRESS]);
  git(["remote", "add", "origin", ADDRESS]);
}

export function loseGithubCopy(git, folder, missing) {
  git(["config", "--unset", `url.${folder}.insteadOf`]);
  git(["config", `url.${missing}.insteadOf`, ADDRESS]);
}
