# The product's name

The contract for the new name: what changes, what stays, and how an installed product moves. It writes down decision [0164](../decisions/0164-the-product-is-called-sentina-from-0-25-0.md) §2 to §4 from the trial in [eval/rename-0.25](../eval/rename-0.25/RESULTS.md). CC-620 to CC-622, CC-616 and CC-615 follow it.

## 1. The new name is one value

[scripts/product-name.json](../scripts/product-name.json) holds the four names: `product`, `package`, `repository` and `skills_repository`. A name that isn't settled is `null`. In this text they are `{product}`, `{package}`, `{repository}` and `{skills_repository}`.

- No other text of the plan, the check or the trial repeats a new name.
- The program reads the product's name, the new package's name, the old package's name and the repository's address from one module (CC-620). That module's values come from `package.json` or are tested against `scripts/product-name.json`.
- Texts written by hand (guides, skills, templates, Notion pages) hold the name itself. A test compares them with the file, so a qualifier added later fails until every text has it.

## 2. The new texts

| Where | Text |
|---|---|
| The first line people read (README, guides, npm) | `{product} is your personal context system. It keeps what you know in your brain.` |
| `description` in `package.json` | The same line |
| The local server's `title`, and the extension's `display_name` | `{product}` |
| What the package gives | The `brain` command only. The old package also gives a command with its own name; the new one doesn't |
| Said once, in `docs/setup.md`, for people who already have a brain | `{product} (formerly Ultimate Brain)` |

Where the publisher and the product now have one name, the sentence is written again, not replaced: `PRIVACY.md`'s first lines and `docs/vision.md`.

## 3. What stays

The list, with the reason and the code that reads each one, is `STAYS` in [scripts/old-name-list.mjs](../scripts/old-name-list.mjs). [The inventory](../eval/rename-0.25/INVENTORY.md) shows it place by place. In short:

- **In a brain:** the `ultimate-brain:` markers, the hook's `ultimate_brain_hook` line and its log, the set of skills' name in `skills.lock.json`, and the subject of an upgrade's commit (`upgrade: ultimate brain <version>`), from which going back reads the version before.
- **On a computer:** `~/.config/ultimate-brain/`, `~/.ultimate-brain/`, the log folders, the `eu.ultimate-brain.` names of jobs and tokens, the mark in a job's entry, the title of a saved token, and the folder a scheduled run works in.
- **For programs:** the local server's `name`, the extension's `name` (§7), the schemas' ids and the retired plugin's ids.
- **The past:** decisions, `build/`, the published changelog, research, released migrations and dated results.
- **Names of other things:** Ultimate Brain for Notion is another author's template.

`ultimate-brain-skills` is two things. As the set's name in a brain it stays; as the repository's name it changes.

`Ultimate Assistant` stays. It is a skill's name, which 0164 §3 keeps, and not the product's. The check doesn't look for it.

`UB_` variables and `ub-` worktrees are for development, aren't read by people who use the product, and stay.

## 4. What changes

`CHANGES` in the same file says what each place becomes. Four need more than a replacement:

1. **The package's own check.** `src/lib/skills.ts` finds the installed package by its name in `package.json`. The two change together, or no command works.
2. **The heading `## Ultimate Brain` in a linked repo's block.** The program writes the new heading, and an upgrade changes the old one between the markers. A repo that isn't upgraded yet keeps the old heading, so the skills accept both.
3. **The title of a problem report.** The program compares it with a text in the `brain-setup` skill. It accepts both titles, because the two arrive in different pull requests.
4. **The names Notion pages have.** A space that said no to the migration keeps the old page name. Whatever looks for a page by its name accepts both.

## 5. The package's name depends on the version

Each line that says what to install comes from one function, which takes the version:

| Version | Line |
|---|---|
| 0.25.0 or later | `npm install -g {package}@<version>` |
| Before 0.25.0 | `npm install -g ultimate-brain@<version>` |

If the package that is installed now isn't the one in the line, the line that uninstalls it comes first, on its own line. "Installed now" is what npm installed: a program inside the bridge (§6) names `ultimate-brain`.

`src/lib/skills-pin.ts` (SKILLS_INCOMPATIBLE), `src/lib/version-check.ts` and the texts in `src/text/` use this function. With only the name replaced, the line for going back would name a version that doesn't exist.

## 6. The move

### 6.1 What a person does

```
npm uninstall -g ultimate-brain
npm install -g {package}
brain upgrade
```

One line at a time: Windows PowerShell 5.1 has no `&&`. The guides never give `--force`: with it, the second line works, but removing the old package afterwards takes the `brain` command away, with no error.

- Stopped after the first line, there is no `brain` command. A scheduled run fails and a commit in the brain is stopped, with the hook's message. The second line, given again, repairs it.
- Installed over the old one, npm refuses with `EEXIST` and changes nothing.
- Going back: undo the upgrade in the brain, `npm uninstall -g {package}`, then install the old version (§5).

### 6.2 What the old package does afterwards

- It stays on npm, with a notice (`npm deprecate`) that gives the lines of §6.1.
- **The bridge (for the author's yes):** at each release from 0.25.0 to 1.0.0, `ultimate-brain` gets the same version. It holds no program, only the `brain` command and an exact dependency on `{package}`. Released programs tell a second computer to run `npm install -g ultimate-brain@<version>`; without the bridge that version doesn't exist, and those programs can't be changed any more.
- A person on the bridge who installs `{package}` gets `EEXIST`. The three lines of §6.1 solve it.

### 6.3 What the program must do

1. **Know the old hook.** The hook's text names the package. Before it changes, the digests of the last old text, in English and Spanish, go into `EARLIER_HOOKS` (`src/lib/secret-scan.ts`). Without them the upgrade takes the hook for the user's own and leaves it.
2. **Leave the schedule's entry as it is.** It names `<npm's folder>/bin/brain`, which the new package gives too.
3. **Leave the saved tokens as they are,** with their names and titles.
4. **Change nothing the second time:** the move and `brain upgrade` given again leave the brain's files as they are.

## 7. The Claude Desktop extension

Claude Desktop builds an extension's id from the manifest's `author.name` and `name`. The same id replaces the old one and keeps its settings. Another id adds a second extension, which asks for the brain's folder and isn't turned on. This was read in the app's code (20.3155.1); Claude's documentation doesn't say it, so a person checks it by hand ([steps](../eval/rename-0.25/README.md#the-extension-by-hand)).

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
- something on the "stays" list is nowhere any more.

`node scripts/old-name.mjs list [area]` prints the places. The area is the first argument after `list`:

| Area | What it holds | Finished by |
|---|---|---|
| `program` | `src/`, `scripts/`, `.github/`, `eval/`, the package's files | CC-620 |
| `guides` | `docs/`, `PRIVACY.md`, `spec/`, `templates/`, `AGENTS.md`, `.claude/` | CC-621 |
| `notion` | `notion/`, `docs/notion-space-design.md` | CC-622 |
| `skills` | `brain/`, `.agents/skills/`, `skills-provenance/` | CC-616 |
| `readme` | `README.md` | CC-615 |
| `tests` | `tests/`: each task changes the tests of its own files | the last of them |

A task that finishes an area adds its name to `FINISHED` in `scripts/old-name-list.mjs`, in the same pull request. From then on the old name can't come back there. When all six are in it, the check covers the repo.
