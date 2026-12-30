# The product's name

The contract for the new name: what changes, what stays, and how an installed product moves. It writes down decision [0164](../decisions/0164-the-product-is-called-sentina-from-0-25-0.md) §2 to §4 from the trial in [eval/rename-0.25](../eval/rename-0.25/RESULTS.md). CC-620 to CC-622, CC-616 and CC-615 follow it.

**Settled by the author on 2026-12-27:** the exact name and the package (0188 §6, in CC-730's pull request), and the choices in §2, §3, §6.2 and §7. **Settled on 2026-12-28:** the repositories' new names, in the same account; U-59 in [build/TASKS.md](../build/TASKS.md) has them. The author renamed them on GitHub, by U-59's step 3. Both packages are on npm at 0.25.0 since 2026-12-30, published by the author. **Still theirs (U-59):** the notice on the old package's 0.25.0, which only its earlier versions have.

**The order:** the product's own words first (CC-731, from issue #887), then the name. Each text is then written again once, and CC-620 to CC-622 start from the new words.

## 1. The new name is one value

[scripts/product-name.json](../scripts/product-name.json) holds the four names: `product`, `package`, `repository` and `skills_repository`. The first two are the new ones. The other two are the repositories' addresses, `<owner>/<name>`. They took the new names once the author had renamed both on GitHub (§9), so that no link ever named a repository that wasn't there. In this text they are `{product}`, `{package}`, `{repository}` and `{skills_repository}`.

- No other text of the plan, the check or the trial repeats a new name.
- The program reads the product's name, the new package's name, the old names and the repository's address from one module, `src/lib/product-name.ts`. The address comes from `package.json`; the names are tested against `scripts/product-name.json`. Scripts and evals read the file through `scripts/product-name.mjs`.
- **When a repository gets its new name,** its value here changes, and `package.json`'s three links with it, which npm needs written out. A test holds the two together. The check (§8) then stops letting the old address stay, and names every text of a finished area that still has it.
- Texts written by hand (guides, skills, templates, Notion pages) hold the name itself. A test compares them with the file, so if the value changes, it fails until every text has the new one.

## 2. The new texts

| Where | Text |
|---|---|
| The first line people read (README, guides, npm) | `{product} is your personal context system. It keeps what you know in your brain.` |
| `description` in `package.json` | The same line |
| The local server's `title`, and the extension's `display_name` | `{product}` |
| What the package gives | The `brain` command only. The old package also gives a command with its own name; the new one doesn't |
| Said once, in `docs/setup.md` and in the release page's opening (`docs/github-page.md`), for people who already have a brain | `{product} (formerly Ultimate Brain)` |

Where the publisher and the product now have one name, the sentence is written again, not replaced: `PRIVACY.md`'s first lines and `docs/vision.md`.

## 3. What stays

The list, with the reason and the code that reads each one, is `STAYS` in [scripts/old-name-list.mjs](../scripts/old-name-list.mjs). [The inventory](../eval/rename-0.25/INVENTORY.md) shows it place by place. In short:

- **In a brain:** the `ultimate-brain:` markers, the hook's `ultimate_brain_hook` line and its log, the set of skills' name in `skills.lock.json`, and the subject of an upgrade's commit (`upgrade: ultimate brain <version>`), from which going back reads the version before.
- **On a computer:** `~/.config/ultimate-brain/`, `~/.ultimate-brain/`, the log folders (on Windows `logs` and `tasks` in `%LOCALAPPDATA%\ultimate-brain`, and nothing else in it: the program the install script puts on the computer is in another folder, §4), the `eu.ultimate-brain.` names of jobs and tokens, the mark in a job's entry, the title of a saved token, and the folder a scheduled run works in.
- **For programs:** the local server's `name`, the extension's `name` (§7), the schemas' ids and the retired plugin's ids.
- **The past:** decisions, `build/`, the published changelog, research, released migrations and dated results.
- **Names of other things:** Ultimate Brain for Notion is another author's template.

`ultimate-brain-skills` is two things. As the set's name it stays: in a brain, in the changelog's `Skills:` line, and in the file of each skills release (`ultimate-brain-skills-<version>.tar.gz`), which the skills' repository looks for by that name. As the repository's name it changes.

`Ultimate Assistant` stays, by the author's answer of 2026-12-27. It is a skill's name, which 0164 §3 keeps, and not the product's. The check doesn't look for it.

`UB_` variables and `ub-` worktrees are for development, aren't read by people who use the product, and stay.

## 4. What changes

`CHANGES` in the same file says what each place becomes. The install script's folder ([install.md](install.md) §4) is one of them: it is named after the package, `~/Library/Application Support/{package}` and `%LOCALAPPDATA%\{package}`. On Windows the logs and the tasks' copies then have a folder apart from it, with the old name.

- **Nothing has to be moved,** because no install has that folder with the old name: 0.25.0 is the first version with the scripts, and its first candidate comes after the rename. No earlier tag has them, and no earlier release has one attached.
- **An update by the script stays in its folder,** `{package}`, so the program, the PATH and the scheduled run's entry, which names `brain` in that folder's `bin`, go on as they are.
- **A trial install made from a checkout of before the rename** isn't updated: the new script would make the new folder beside it, and the PATH and the schedule would go on using the old one. It is taken out first, with its own script's `--uninstall` (`-Uninstall` on Windows).

Four other places need more than a replacement:

1. **The package's own check.** `src/lib/skills.ts` finds the installed package by its name in `package.json`. The two change together, or no command works.
2. **The heading `## Ultimate Brain` in a linked repo's block.** The program writes the new heading, and an upgrade changes the old one between the markers. A repo that isn't upgraded yet keeps the old heading, so the skills accept both.
3. **The title of a problem report.** The program compares it with a text in the `brain-setup` skill. It accepts both titles, because the two arrive in different pull requests.
4. **The names Notion pages have.** A space that said no to the migration keeps the old page name. Whatever looks for a page by its name accepts both, and a text that sends a person to the top page gives both names.

## 5. The package's name depends on the version

Each line that says what to install comes from one function. It takes the version, and looks at how the copy that is running was installed:

| Version | A copy installed with npm | A copy the install script made |
|---|---|---|
| 0.25.0 or later | `npm install -g {package}@<version>` | The script's own line, with `--update <version>` ([install.md](install.md) §8) |
| Before 0.25.0 | `npm install -g ultimate-brain@<version>` | The script's own line too: it takes that version from npm by itself ([install.md](install.md) §8) |

If the package that npm installed isn't the one in the line, the line that uninstalls it comes first, on its own line. The script replaces its own copy, so it needs no such line. The function is `installLine` in `src/lib/install-line.ts`, and `packageOf` in `src/lib/product-name.ts` says which package holds a version, its candidates included.

- **For Notion migration 0027,** which only 0.16.x can apply, the message gives both ways: npm's lines to 0.16.x, whatever installed this copy, and the lines back to the version that is running.
- **To undo an upgrade,** `brain status` gives the lines whole, as `product.go_back` ([cli/status.md](cli/status.md)). `product.install` leaves the version to the reader, so it can't know the package: it is the line for going forward, and the rules of a brain never send anyone back with it.
- **The range a brain needs** is named with the package that holds it: `need ultimate-brain >=0.24.0-0 <0.25.0`.

`src/lib/skills-pin.ts` (SKILLS_INCOMPATIBLE), `src/lib/version-check.ts` and the texts in `src/text/` use this function. With only the name replaced, the line for going back would name a version that doesn't exist.

## 6. The move

### 6.1 What a person does

```
npm uninstall -g ultimate-brain
npm install -g {package}
brain upgrade --brain .
```

**With npm, as the old package was installed.** The install script isn't a way to make this move: its `brain` comes after npm's in the PATH, so the old program would still be the one that starts, and the scheduled run's entry names npm's folder.

**The last line runs in the brain's folder, and names it with `--brain .`:** a bare `brain upgrade` takes the computer's default brain, and stops with `BRAIN_NOT_CONFIGURED` where there is none, such as a second computer with a copy made by hand.

One line at a time: Windows PowerShell 5.1 has no `&&`. The guides never give `--force`: with it, the second line works, but removing the old package afterwards takes the `brain` command away, with no error.

- Stopped after the first line, there is no `brain` command. A scheduled run fails and a commit in the brain is stopped, with the hook's message. The second line, given again, repairs it.
- Installed over the old one, npm refuses with `EEXIST` and changes nothing.
- Going back: undo the upgrade in the brain with `git revert`, then run the lines of `brain status`'s `product.go_back` (§5).

### 6.2 The old package, afterwards

- It stays on npm and is never removed, with a notice (`npm deprecate`) that gives the lines of §6.1.
- **It gets one last version, 0.25.0,** and none after it: few computers have the old package, since the beta hasn't opened. Publishing it, and the notice, need the author's yes, after `{package}` 0.25.0 is on npm.
- The last version has no program and no dependency. Its two commands, `brain` and `ultimate-brain`, answer every command with one message, in English and in Spanish: the new name, that the brain, its settings and its schedule stay as they are, and the three lines of §6.1, one per line, the last in the brain's folder. The exit code is 3. With `--json` it is an error in the usual form, `PACKAGE_MOVED`, so an agent reads it too.
- Its source is in `scripts/old-package/`, and takes the new names from the one value (§1). `node scripts/old-package/build.mjs --out <new folder>` writes the folder to publish and prints the notice for `npm deprecate`. It publishes nothing.
- `npm update -g`, or an old guide's `npm install -g ultimate-brain`, brings it. From then on that computer has no program until the three lines are run, and the message is the only help. So the message is tested on the packed package.

### 6.3 A second computer left on the old version

The brain is upgraded on one computer, and another still has `ultimate-brain` 0.24.0 or older. Its program can't be changed any more. What a person sees there, once Git has brought the upgraded brain:

| They do | They see |
|---|---|
| Any command that reads the skills, or a session's skill that runs one | SKILLS_INCOMPATIBLE: `This brain's skills … need ultimate-brain >=0.25.0-0 <0.26.0; this CLI is 0.24.0. Install the version that pinned them: npm install -g ultimate-brain@<version>.` |
| That line, when the brain was upgraded by 0.25.0 | The last version is installed, and every command gives its message (§6.2) |
| That line, when it was upgraded by a later version | npm stops with `ETARGET`, "No matching version found". Nothing changes, and nothing there says where to go |
| That line, when it was upgraded by a candidate of 0.25.0, such as 0.25.0-rc.1 | The same `ETARGET`: the old package never has candidates |
| `npm install -g ultimate-brain@latest`, or without a version | The last version, and its message |
| A commit in the brain | With the old version it goes through as before. With the last version it is stopped: its message first, then the hook's own |
| A scheduled run | With the last version it does nothing, exits with 3, and the message is in its log |

**The repair is always the same,** from whichever row, one line at a time:

```
npm uninstall -g ultimate-brain
npm install -g {package}
brain upgrade --brain .
```

**After a candidate,** the second line names it: `npm install -g {package}@0.25.0-rc.1`. Without a version, npm gives `latest`, which a candidate isn't published as. Nothing the program does can change this: 0.24.0 writes its own message, from the version the brain records, and that has to be the real one, since going back and the later upgrades read it. Only the author's computers run candidates ([releasing.md](../docs/releasing.md#each-release)), so the release steps say it.

`brain upgrade` changes no file in a brain that is already on that version; it brings this computer's hook up to date. `npm install -g {package}` alone stops with `EEXIST` while the old package is there, so the hook's own "Fix it" line isn't enough on such a computer.

Because of the `ETARGET` row, the lines are also where that person looks next: the notice npm shows for the old package, [the setup page](../docs/setup.md#the-new-name), which names SKILLS_INCOMPATIBLE and `ETARGET`, and each release's page from 0.25.0 to 1.0.0.

### 6.4 What the program must do

1. **Know the old hook.** The hook's text names the package. Before it changes, the digests of the last old text, in English and Spanish, go into `EARLIER_HOOKS` (`src/lib/secret-scan.ts`). Without them the upgrade takes the hook for the user's own and leaves it.
2. **Leave the schedule's entry as it is.** It names `<npm's folder>/bin/brain`, which the new package gives too.
3. **Leave the saved tokens as they are,** with their names and titles.
4. **Change nothing the second time:** the move and `brain upgrade` given again leave the brain's files as they are.

`scripts/package-move.mjs` tries all of §6 with packed files, from `ultimate-brain` 0.24.0 as npm has it. It is part of `npm run test:package`, which CI runs on Linux, macOS and Windows. It runs twice, whatever version the checkout has:

| The move to | A brain with 0.24.0's skills, before `brain upgrade` |
|---|---|
| 0.25.0-rc.1, a candidate | opens. The skills take programs below 0.25.0, and a candidate counts as lower than its version |
| 0.25.0 | is refused with `SKILLS_INCOMPATIBLE` and the lines that go back |

So `release.mjs`, which runs `test:package` before it sets the version, meets both before it publishes either.

## 7. The Claude Desktop extension

Claude Desktop builds an extension's id from the manifest's `author.name` and `name`. The same id replaces the old one and keeps its settings. Another id adds a second extension, which asks for the brain's folder and isn't turned on. This was read in the app's code (20.3155.1); Claude's documentation doesn't say it, and nobody has tried it. The author, the only one with the old extension, sees it when updating to 0.25.0 (U-66), and no merge waits for that (the author's decision of 2026-12-29). If the app asks for the brain's folder again, the person chooses it again.

- `name` is `ultimate-brain`, fixed in `scripts/build-extension.mjs` as `EXTENSION_NAME`, and no longer comes from `package.json`.
- `author.name` stays as it is.
- `display_name`, the description and the file's name change.
- The old extension on an upgraded brain says which version to install and links the release.

## 8. The check

`node scripts/old-name.mjs` looks for the old name, in any spelling, in every file Git has or would add, and in the files' names. It runs with `npm run guards` and in the tests. It fails when:

- the old name is in a place the list doesn't have, whether the area is finished or not;
- a place marked "changes" is in an area that is finished;
- a file is in no area;
- a file named as the reader of something that stays no longer holds it, for example after a replace-all;
- something on the "stays" list is nowhere any more;
- a task the list names for the `tests` area has no row in `build/TASKS.md` or `build/HISTORY.md`. Where `build/TASKS.md` isn't there, as in CI's suites, this isn't checked, so `npm run guards` is what holds it.

`node scripts/old-name.mjs list [area]` prints the places. The area is the first argument after `list`:

| Area | What it holds | Finished by |
|---|---|---|
| `program` | `src/`, `scripts/`, `.github/`, `eval/`, the package's files | CC-620 |
| `guides` | `docs/`, `PRIVACY.md`, `spec/`, `templates/`, `AGENTS.md`, `.claude/` | CC-621 |
| `notion` | `notion/`, `docs/notion-space-design.md` | CC-622 |
| `skills` | `brain/`, `.agents/skills/`, `skills-provenance/` | CC-616 |
| `readme` | `README.md`, `docs/es/README.md`, `docs/github-page.md` | CC-615 |
| `tests` | `tests/`: each task changes the tests of its own files, and `list` ends each line that changes with its task | the last of them |

**The repositories' old addresses fail** in a finished area, since `scripts/product-name.json` holds the new ones. The record of the skills' import keeps the old one.

A task that finishes an area adds its name to `FINISHED` in `scripts/old-name-list.mjs`, in the same pull request. From then on the old name can't come back there. When all six are in it, the check covers the repo.

## 9. Renaming the repositories

GitHub sends an old address on to the new one, for reading and for `git push`, while nobody makes a repository with the old name ([its page](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository)). A new address doesn't exist before the rename. So **the rename comes first and the texts after it,** and no link is broken at any moment:

1. **Before:** everything is built, joined and green with the old addresses. No release and no CI run is under way.
2. **The author renames** the product's repository and then the skills' one, by U-59's steps. Every old address goes on working.
3. **Right after,** the two local clones get the new address, and what GitHub keeps is read back ([docs/releasing.md](../docs/releasing.md#after-the-repositories-are-renamed)).
4. **Then the new names go in,** in one commit: the two values of §1, `package.json`'s three links, and every text the check names (§8).
5. **0.25.0's first candidate comes after that commit,** because npm and each brain keep the links of the version they were given.
6. **The skills' repository's own pages come after that candidate,** because they name the npm package ([docs/releasing.md](../docs/releasing.md#the-first-publish)).

What was read or tried on 2026-12-28, with a public repository that was renamed long ago (`facebook/jest`):

| What uses the address | After the rename, with the old address |
|---|---|
| Web pages: the README, a release, a file, a new issue with its title and text in the link | Works: 301 to the same page, the rest of the link kept |
| `releases/latest/download/…`, which the install lines use with `curl -L` | Works: 301, then the file |
| `raw.githubusercontent.com` and `codeload.github.com` | Work, with no redirect. Only `eval/install-0.25` uses the second |
| `git ls-remote`, `fetch` and `push`, over HTTPS and SSH | Read: tried, works. Push: GitHub's page says it works |
| `gh` with `--repo <old>`, `gh repo view`, and reads with `gh api` | Work, and answer with the new name |
| Writing with `gh` to the old address (`gh issue create`, a release) | Not tried. GitHub's API sends a write on too (307), and `gh issue create` finds the repository the same way as the reads |
| A workflow that uses an action of the renamed repository | **Breaks,** says GitHub's page. No workflow here or in the skills' repository does |
| A workflow's own run | Takes the name from GitHub (`github.repository`) or from `gh repo view`; none writes it out |
| npm: the published versions' links | Never change, and are sent on. Publishing is by hand with `npm login`: there is no trusted publisher and no provenance, the two things that npm ties to a repository's address |
| An installed 0.24.0: the problem report, `gh issue create --repo` in a brain's rules, the guide's links, the extension's release page | They hold the old address and are sent on, for as long as nobody takes the old name |
| `release.mjs` | Asks GitHub for the product's name. The skills' name comes from §1, and the old one is sent on |
| The skills' repository: its release check | Works: it takes its name from GitHub and doesn't compare the `source` of a snapshot |
| The skills' repository: the check of a PR that says `Brain impact: coordinated` | Works: it takes both addresses of a product issue or PR, since that repository's PR #91 (merged on 2026-12-28) |

**What would break the old addresses for good:** a new repository, or a fork, in the author's account with an old name.
