# Every place the old name is in

Written by `node scripts/old-name.mjs list` on 2026-12-28, with every task of the 0.25.0 stack below CC-745 merged in. The marks and reasons are rules in [scripts/old-name-list.mjs](../../scripts/old-name-list.mjs), and the contract is [spec/product-name.md](../../spec/product-name.md). Run the command again for today's list: line numbers move. The part on `tests/` was written again with CC-745, which gave each of its lines a task.

Each line is a file and the lines in it; a number in brackets is how many times on that line. The check's own files, its contract and the trial are left out.

`notion/TEMPLATE.md`, `notion/es/template.md` and `docs/releasing.md` are in it and were not edited.

| Folder or file | Changes | Stays |
|---|---|---|
| `.agents/` | 72 | 17 |
| `.claude/` | 4 | 0 |
| `.github/` | 2 | 0 |
| `AGENTS.md` | 2 | 0 |
| `CHANGELOG.md` | 0 | 55 |
| `PRIVACY.md` | 1 | 0 |
| `README.md` | 16 | 0 |
| `brain/` | 61 | 16 |
| `build/` | 0 | 96 |
| `decisions/` | 0 | 49 |
| `docs/` | 56 | 82 |
| `docs/notion-space-design.md` | 8 | 7 |
| `eval/` | 22 | 120 |
| `notion/` | 69 | 6 |
| `package-lock.json` | 3 | 0 |
| `package.json` | 5 | 0 |
| `reviews/` | 0 | 1 |
| `scripts/` | 30 | 13 |
| `skills-provenance/` | 10 | 1 |
| `spec/` | 74 | 239 |
| `src/` | 45 | 74 |
| `synthesis/` | 0 | 4 |
| `templates/` | 12 | 5 |
| `tests/` | 98 | 313 |
| **All** | 590 | 1098 |

## program (CC-620): 107 change, 207 stay

### Changes to the published page's own link: notion-link (2)

Notion writes the page's title in its link; the author renames the page, and the id in the link stays.

- `scripts/leak-allow.txt`: 90, 92

### Changes to repository: repository-link (4)

The product's repository; GitHub sends an old link on while nobody takes the old name.

- `package.json`: 7, 9, 13
- `scripts/test-extension.mjs`: 17

### Changes to skills_repository: skills-repository (3)

The skills' public repository, its files and its releases.

- `eval/e2e/lib/delivery.mjs`: 41, 44
- `scripts/skills-release.mjs`: 11

### Changes to package: install-line (8)

What a person or an agent installs; with a version in it, the name depends on the version (spec/product-name.md §5).

- `eval/e2e/lib/delivery.mjs`: 72
- `eval/memory-0.12/native/README.md`: 33
- `eval/memory-0.12/native/lib/world.mjs`: 65
- `scripts/test-package.mjs`: 47, 146
- `src/lib/install-line.ts`: 12
- `src/text/upgrade.ts`: 36, 63

### Changes to package: file-name (6)

The name of a file that a release attaches or npm packs.

- `eval/e2e/README.md`: 49
- `eval/memory-0.12/native/README.md`: 27
- `eval/notion-trial/README.md`: 61, 63
- `scripts/build-extension.mjs`: 32
- `scripts/test-extension.mjs`: 55

### Changes to product: product-name (36)

The product's name, read by a person or an agent.

- `eval/e2e/lib/scenarios/0060-connect.mjs`: 6
- `eval/e2e/lib/scenarios/0820-r-factory-new.mjs`: 24
- `eval/memory-0.12/make-brain.mjs`: 243
- `scripts/build-extension.mjs`: 41
- `scripts/skills-release.mjs`: 60
- `scripts/test-extension.mjs`: 76, 117, 118
- `src/cli.ts`: 163
- `src/commands/factory.ts`: 79
- `src/commands/init.ts`: 36
- `src/commands/repo.ts`: 227, 591
- `src/lib/managed-block.ts`: 159, 201, 211
- `src/lib/problem-report.ts`: 51 (2), 185
- `src/mcp/protocol.ts`: 51
- `src/mcp/refusals.ts`: 25, 29, 52
- `src/mcp/server.ts`: 17
- `src/text/access.ts`: 137, 165
- `src/text/upgrade.ts`: 230, 264, 301, 310, 463, 472, 499, 504, 507, 512

### Changes to package: package-name (48)

The npm package, as npm or the program calls it.

- `.github/ISSUE_TEMPLATE/beta-feedback.md`: 15
- `.github/ISSUE_TEMPLATE/dogfood.md`: 12
- `eval/e2e/lib/delivery.mjs`: 70, 74, 88, 92
- `eval/memory-0.12/native/lib/answer.mjs`: 59
- `eval/memory-0.12/native/lib/classify.mjs`: 424, 426
- `eval/memory-0.12/native/lib/world.mjs`: 76 (2), 80
- `package-lock.json`: 2, 8, 17
- `package.json`: 2, 26
- `scripts/skills-release.mjs`: 62, 160
- `scripts/test-package.mjs`: 63, 69, 76, 78, 83, 98, 100, 102, 108, 112, 116, 123, 132, 138, 140
- `src/lib/lint.ts`: 646
- `src/lib/skills-pin.ts`: 151
- `src/lib/skills.ts`: 26, 35
- `src/text/upgrade.ts`: 28, 30, 53, 55, 319, 325, 519, 521, 526, 528

### Stays: old-runs (102)

The past: results, and the scripts of the release they checked.

- `eval/acceptance-0.10.0/RESULTS.md`: 3, 5
- `eval/acceptance-0.10.0/harness/RULES.md`: 5
- `eval/acceptance-0.10.0/harness/build-fixture.mjs`: 175
- `eval/acceptance-0.10.0/harness/install.sh`: 8, 20
- `eval/acceptance-0.11.0/RESULTS.md`: 5
- `eval/acceptance-0.11.0/harness/RULES.md`: 5
- `eval/acceptance-0.11.0/harness/install.sh`: 7, 19
- `eval/acceptance-0.9.0/harness/RULES.md`: 5
- `eval/acceptance-0.9.0/harness/install.sh`: 5, 17
- `eval/acceptance-0.9.0/harness/rollback.mjs`: 8, 28, 42, 58, 73, 80 (2)
- `eval/acceptance-0.9.0/harness/shared-checks.mjs`: 54
- `eval/acceptance-0.9.0/reports/rollback.json`: 32, 77, 91 (2), 97, 105, 122 (2), 132
- `eval/acceptance-0.9.0/reports/shared-checks.json`: 52, 69, 74 (3)
- `eval/cc-258/RESULTS.md`: 3
- `eval/install-0.25/README.md`: 76 (2), 94, 134, 141
- `eval/install-0.25/RESULTS.md`: 39
- `eval/install-0.25/pins.tsv`: 18 (2), 19 (2), 20 (2), 21 (2)
- `eval/install-0.25/runs/prepared-macos-arm64.tsv`: 34
- `eval/install-0.25/runs/prepared-macos-x64-rosetta.tsv`: 34
- `eval/install-0.25/trial-macos.sh`: 5, 98
- `eval/install-0.25/trial-windows.ps1`: 2, 127
- `eval/minutes-agent-0.17/RESULTS.md`: 3
- `eval/retrieval-0.12/package-lock.json`: 2, 7
- `eval/retrieval-0.12/package.json`: 2
- `eval/setup-0.14/README.md`: 17
- `eval/setup-0.14/RESULTS.md`: 8 (2), 89, 90
- `eval/setup-skill-0.14/README.md`: 16
- `eval/setup-skill-0.14/RESULTS.md`: 3
- `eval/setup-skill-0.14/harness/make-sandbox.sh`: 8
- `eval/unattended-0.7.0/run.sh`: 47
- `eval/weekly-0.15/cc255-blind-runs.md`: 10, 23
- `eval/weekly-row-0.17/RESULTS.md`: 7
- `eval/weekly-row-0.17/RULES.md`: 5
- `eval/weekly-row-0.17/runs/s-mac-1.md`: 18 (2)
- `eval/weekly-row-0.17/runs/s-mac-2.md`: 10, 11
- `eval/weekly-row-0.17/runs/s-win-3.md`: 7, 10
- `eval/weekly-row-0.17/runs/setup-mac-catch-up.plist`: 6, 32 (2), 34 (2), 37
- `eval/weekly-row-0.17/runs/setup-mac-weekly-review.plist`: 6, 36 (2), 38 (2), 41
- `eval/weekly-row-0.17/runs/setup-mac.txt`: 31, 32
- `eval/weekly-row-0.17/runs/setup-win-catch-up.xml`: 4, 34 (2)
- `eval/weekly-row-0.17/runs/setup-win-weekly-review.xml`: 4, 37 (2)
- `eval/weekly-row-0.17/runs/setup-win.txt`: 31, 32
- `eval/workflow-0.9.0/harness/RULES.md`: 6

### Stays: file-markers (26)

The marks around the product's blocks in a brain's and a linked repo's files: with another text, an upgrade finds no block and leaves the old rules. Read or written by `src/commands/upgrade.ts`, `src/lib/lint.ts`, `src/lib/managed-block.ts`, `src/lib/my-rules.ts`, `src/lib/setup.ts`, `src/lib/structure.ts`, `src/lib/style.ts`, `scripts/word-budget.mjs`.

- `eval/e2e/lib/spanish.mjs`: 18
- `eval/e2e/run.mjs`: 409
- `eval/memory-0.12/make-brain.mjs`: 243, 255
- `eval/memory-0.12/native/lib/world.mjs`: 12, 13
- `scripts/word-budget.mjs`: 10 (2)
- `src/commands/upgrade.ts`: 46, 47
- `src/lib/lint.ts`: 650 (2), 652 (2)
- `src/lib/managed-block.ts`: 15, 16
- `src/lib/my-rules.ts`: 8
- `src/lib/setup.ts`: 23
- `src/lib/structure.ts`: 11, 12, 13, 14
- `src/lib/style.ts`: 34, 35, 36, 37

### Stays: hook-marker (1)

The line that says the pre-commit hook is the product's: without it an upgrade takes the hook for the user's own and never updates it. Read or written by `src/lib/secret-scan.ts`.

- `src/lib/secret-scan.ts`: 17

### Stays: hook-log (1)

The file in a clone's Git folder where passed commits are written down; the hook appends to it. Read or written by `src/lib/secret-scan.ts`.

- `src/lib/secret-scan.ts`: 44

### Stays: settings-folder (9)

Where a computer keeps which brain is the default one; also the author's list of words the leak check stops. Read or written by `src/lib/brain-path.ts`, `src/lib/setup.ts`, `src/commands/init.ts`, `scripts/leak-check.mjs`, `scripts/task.mjs`.

- `scripts/leak-check.mjs`: 68
- `scripts/task.mjs`: 115
- `src/cli.ts`: 166
- `src/commands/init.ts`: 272, 273
- `src/lib/brain-path.ts`: 67
- `src/lib/setup.ts`: 262
- `src/text/upgrade.ts`: 460, 469

### Stays: state-folder (14)

Where the weekly review's files, a schedule test's request and Linux logs are; a scheduled run's allow rules and the skills name it. Read or written by `src/lib/weekly-state.ts`, `src/lib/schedule-test.ts`, `src/commands/schedule.ts`.

- `eval/e2e/README.md`: 117
- `eval/e2e/lib/scheduled-claude.mjs`: 17
- `eval/e2e/lib/scheduled.mjs`: 10 (2), 144, 172
- `src/commands/schedule.ts`: 898, 900
- `src/lib/schedule-test.ts`: 75
- `src/lib/weekly-state.ts`: 145
- `src/text/schedule.ts`: 175, 213
- `src/text/status.ts`: 21, 117

### Stays: logs-folder (3)

Where a scheduled run's output and Windows' copies of the tasks are; an entry already installed holds the path. On Windows only these two folders: the rest of that folder is the install's. Read or written by `src/commands/schedule.ts`, `src/lib/schedule.ts`.

- `src/commands/schedule.ts`: 761, 812
- `src/lib/schedule.ts`: 131

### Stays: job-and-token-ids (6)

The name of each scheduled job and of each saved token: another name would leave the old job running beside a new one, and the token not found. Read or written by `src/lib/schedule.ts`, `src/lib/secure-store.ts`, `src/lib/notion-access.ts`.

- `src/lib/notion-access.ts`: 18
- `src/lib/schedule.ts`: 119, 200, 201
- `src/lib/secure-store.ts`: 9, 63

### Stays: job-record (6)

The mark before what a scheduled job says about itself, in the entry's own file. Read or written by `src/lib/schedule.ts`, `src/commands/schedule.ts`.

- `src/commands/schedule.ts`: 884, 885, 922, 941
- `src/lib/schedule.ts`: 135 (2)

### Stays: token-label (4)

The title a saved token has in the system's password store (0164 §3). Nothing finds it by this text, but the guide tells people to look for it, and a saved one keeps the old title. Read or written by `src/text/access.ts`.

- `src/text/access.ts`: 67, 68, 89, 90

### Stays: before-the-scripts (1)

The package the install script takes a version before 0.25.0 from (spec/install.md §8).

- `scripts/build-installer.mjs`: 22

### Stays: retired-plugin (9)

The ids of the plugin of before 0.2.3, which an upgrade takes out of old settings. Read or written by `src/lib/agent-settings.ts`, `src/lib/skills-competing.ts`.

- `src/lib/agent-settings.ts`: 6 (3)
- `src/lib/skills-competing.ts`: 12 (2), 44, 47
- `src/text/status.ts`: 453, 457

### Stays: snapshot-name (9)

The name of the set of skills, written in each brain's skills.lock.json and checked by the schema: the same words as the skills' repository, which changes. Read or written by `src/lib/skills-snapshot.ts`, `src/lib/problem-report.ts`, `scripts/skills-snapshot.mjs`, `spec/schemas/skills-snapshot.schema.json`.

- `eval/e2e/lib/delivery.mjs`: 47, 88, 89
- `scripts/skills-snapshot.mjs`: 10
- `scripts/test-package.mjs`: 73, 82
- `src/lib/problem-report.ts`: 51
- `src/lib/skills-snapshot.ts`: 12 (2)

### Stays: private-package (3)

The name of a test folder's own package, which is never published.

- `eval/memory-0.12/adapters/package-lock.json`: 2, 7
- `eval/memory-0.12/adapters/package.json`: 2

### Stays: commit-subject (4)

The subject of an upgrade's commit: going back reads the version before from it, and the guide finds the commit by it. Read or written by `src/commands/upgrade.ts`, `src/commands/init.ts`.

- `scripts/package-upgrade-git.mjs`: 108
- `src/commands/init.ts`: 257
- `src/commands/upgrade.ts`: 397, 608

### Stays: run-folder (2)

The folder a scheduled run works in; the guard on what a run may write knows it by name. Read or written by `src/lib/run-folder.ts`, `src/commands/run-reply.ts`.

- `src/commands/run-reply.ts`: 14
- `src/lib/run-folder.ts`: 123

### Stays: old-version (2)

A version before 0.25.0 is only under the old package's name. Read or written by `src/text/upgrade.ts`.

- `src/text/upgrade.ts`: 333, 346

### Stays: server-name (1)

The local server's name for programs; people read its title, which changes. Read or written by `src/mcp/protocol.ts`.

- `src/mcp/protocol.ts`: 51

### Stays: scratch-folder (4)

A temporary folder of a script or a test; nobody reads its name.

- `scripts/test-extension.mjs`: 13, 59
- `scripts/test-package.mjs`: 22
- `scripts/touched.mjs`: 75

## guides (CC-621): 149 change, 326 stay

### Changes to repository: repository-link (10)

The product's repository; GitHub sends an old link on while nobody takes the old name.

- `docs/chatgpt.md`: 70
- `docs/releasing.md`: 273
- `docs/setup.md`: 32, 36, 722, 923, 927
- `templates/brain/.agents/write-path.md`: 25
- `templates/brain/AGENTS.md`: 9, 100

### Changes to skills_repository: skills-repository (24)

The skills' public repository, its files and its releases.

- `docs/releasing.md`: 300, 311, 444
- `docs/roadmap.md`: 11
- `spec/connected-workflows.md`: 8, 873
- `spec/linked-repos.md`: 511
- `spec/skills-delivery.md`: 433, 439, 441, 443, 460, 463 (2), 483, 501, 626, 656, 705, 721, 784, 794, 797 (2)

### Changes to package: install-line (24)

What a person or an agent installs; with a version in it, the name depends on the version (spec/product-name.md §5).

- `AGENTS.md`: 3
- `docs/releasing.md`: 56, 311, 490 (2)
- `docs/setup.md`: 155, 265, 1083, 1138, 1244
- `spec/cli/pinned-skills.md`: 25, 30, 31, 35, 36
- `spec/cli/status.md`: 31, 188, 191, 197
- `spec/install.md`: 137
- `spec/setup.md`: 176, 794
- `spec/skills-delivery.md`: 319 (2)

### Changes to package: file-name (4)

The name of a file that a release attaches or npm packs.

- `docs/releasing.md`: 317, 318
- `docs/setup.md`: 722
- `spec/cli/mcp.md`: 186

### Changes to product: product-name (57)

The product's name, read by a person or an agent.

- `.claude/agents/builder.md`: 3, 7
- `.claude/agents/pr-reviewer.md`: 3, 8
- `AGENTS.md`: 1
- `PRIVACY.md`: 3
- `docs/chatgpt.md`: 71, 75, 78
- `docs/design-principles.md`: 3
- `docs/roadmap.md`: 1, 7
- `docs/setup.md`: 1, 12, 219, 337, 414, 780, 820, 1104, 1203 (2), 1266
- `docs/vision.md`: 1
- `spec/cli/init.md`: 61
- `spec/cli/link.md`: 24
- `spec/cli/mcp.md`: 196, 197
- `spec/cli/notion-token.md`: 12, 67
- `spec/cli/problem-report.md`: 17
- `spec/cli/repo-link-kits.md`: 76 (2)
- `spec/cli/skills.md`: 72, 79 (2)
- `spec/linked-repos.md`: 354, 455
- `spec/setup.md`: 264, 265 (2), 276, 455, 456, 509, 516, 532, 657
- `spec/skills-delivery.md`: 441 (2)
- `templates/brain/.agents/write-path.md`: 1, 23
- `templates/brain/AGENTS.md`: 2, 9, 98
- `templates/repo/factory/AGENTS.md`: 7
- `templates/repo/generic/AGENTS.md`: 8

### Changes to package: install-folder (15)

The folder the install script makes: it takes its name from the package (`productNames` in scripts/build-installer.mjs), and no release before 0.25.0 made one.

- `docs/setup.md`: 73 (2), 254, 260, 272, 1072, 1079, 1139, 1140, 1235, 1241, 1255 (2)
- `templates/brain/AGENTS.md`: 9 (2)

### Changes to package: package-name (15)

The npm package, as npm or the program calls it.

- `docs/releasing.md`: 3, 56
- `spec/cli.md`: 84
- `spec/cli/lint.md`: 69
- `spec/cli/pinned-skills.md`: 30, 31, 35, 43
- `spec/cli/status.md`: 31, 204
- `spec/cli/upgrade.md`: 14
- `spec/skills-delivery.md`: 468, 738, 801, 802

### Stays: old-studies (21)

The past: each is dated and tells what was found or run then.

- `docs/acceptance-0.10.0.md`: 12, 18
- `docs/acceptance-0.9.0.md`: 3, 11, 12, 35, 41, 42 (3), 43, 51
- `docs/skills-inventory.md`: 16, 25, 77, 83, 110
- `docs/staged-publication.md`: 32, 178
- `docs/v2-ideas.md`: 179, 238

### Stays: another-product (34)

Ultimate Brain for Notion is Thomas Frank's template, another product; the studies of it are research.

- `docs/easlo-second-brain-factual-architecture-appendix.md`: 8
- `docs/notion-second-brain-template-comparison.md`: 1, 4, 9 (2), 13, 17, 56, 96, 100, 106, 108, 128, 166, 170, 211, 216, 218, 234 (2), 235
- `docs/ultimate-brain-for-notion-factual-architecture-appendix.md`: its name, 1, 9, 19, 67, 87, 595, 618, 639, 716, 742, 844, 890

### Stays: file-markers (22)

The marks around the product's blocks in a brain's and a linked repo's files: with another text, an upgrade finds no block and leaves the old rules. Read or written by `src/commands/upgrade.ts`, `src/lib/lint.ts`, `src/lib/managed-block.ts`, `src/lib/my-rules.ts`, `src/lib/setup.ts`, `src/lib/structure.ts`, `src/lib/style.ts`, `scripts/word-budget.mjs`.

- `spec/cli/config.md`: 76, 82, 85
- `spec/cli/index.md`: 88, 98
- `spec/cli/link.md`: 18 (2), 23, 43, 67
- `spec/cli/upgrade.md`: 40 (2)
- `spec/eligibility.md`: 206
- `spec/setup.md`: 102 (3), 129
- `templates/README.md`: 23, 25, 33
- `templates/brain/AGENTS.md`: 1, 121

### Stays: hook-marker (4)

The line that says the pre-commit hook is the product's: without it an upgrade takes the hook for the user's own and never updates it. Read or written by `src/lib/secret-scan.ts`.

- `docs/setup.md`: 1209, 1216
- `spec/cli/secrets.md`: 62, 102

### Stays: hook-log (3)

The file in a clone's Git folder where passed commits are written down; the hook appends to it. Read or written by `src/lib/secret-scan.ts`.

- `spec/cli/secrets.md`: 83, 99, 109

### Stays: settings-folder (8)

Where a computer keeps which brain is the default one; also the author's list of words the leak check stops. Read or written by `src/lib/brain-path.ts`, `src/lib/setup.ts`, `src/commands/init.ts`, `scripts/leak-check.mjs`, `scripts/task.mjs`.

- `docs/setup.md`: 1261
- `spec/cli.md`: 392
- `spec/cli/init.md`: 37 (2), 49
- `spec/cli/status.md`: 216
- `spec/setup.md`: 354, 372

### Stays: state-folder (23)

Where the weekly review's files, a schedule test's request and Linux logs are; a scheduled run's allow rules and the skills name it. Read or written by `src/lib/weekly-state.ts`, `src/lib/schedule-test.ts`, `src/commands/schedule.ts`.

- `docs/setup.md`: 1262
- `spec/cli/run-due.md`: 8, 48
- `spec/cli/schedule.md`: 66, 82, 117 (2), 267, 403, 505
- `spec/cli/status.md`: 55 (3), 98
- `spec/cli/weekly.md`: 31, 64 (2)
- `spec/examples/weekly/invalid/planSummary-quiet-with-file.json`: 15
- `spec/examples/weekly/valid/planSummary.json`: 15
- `spec/weekly-review.md`: 447 (2), 449 (2)

### Stays: logs-folder (14)

Where a scheduled run's output and Windows' copies of the tasks are; an entry already installed holds the path. On Windows only these two folders: the rest of that folder is the install's. Read or written by `src/commands/schedule.ts`, `src/lib/schedule.ts`.

- `docs/setup.md`: 1252, 1262 (3)
- `spec/cli/schedule.md`: 99, 109, 111, 140
- `spec/cli/status.md`: 59, 216
- `spec/weekly-review.md`: 470 (2), 485 (2)

### Stays: job-and-token-ids (26)

The name of each scheduled job and of each saved token: another name would leave the old job running beside a new one, and the token not found. Read or written by `src/lib/schedule.ts`, `src/lib/secure-store.ts`, `src/lib/notion-access.ts`.

- `docs/setup.md`: 1184, 1252 (2), 1253, 1254
- `spec/cli.md`: 368 (2)
- `spec/cli/notion-token.md`: 22 (2), 23 (2)
- `spec/cli/schedule.md`: 96, 102, 112, 117, 139, 140, 166, 221, 227 (2), 305 (2), 306
- `spec/cli/status.md`: 216 (2)

### Stays: job-record (5)

The mark before what a scheduled job says about itself, in the entry's own file. Read or written by `src/lib/schedule.ts`, `src/commands/schedule.ts`.

- `spec/cli/schedule.md`: 100, 105, 166
- `spec/cli/status.md`: 216
- `spec/cli/upgrade.md`: 63

### Stays: token-label (8)

The title a saved token has in the system's password store (0164 §3). Nothing finds it by this text, but the guide tells people to look for it, and a saved one keeps the old title. Read or written by `src/text/access.ts`.

- `docs/setup.md`: 1184, 1253, 1254
- `spec/cli/notion-token.md`: 22 (2), 23
- `spec/cli/schedule.md`: 305 (2)

### Stays: before-the-scripts (1)

The package the install script takes a version before 0.25.0 from (spec/install.md §8).

- `spec/install.md`: 133

### Stays: retired-plugin (6)

The ids of the plugin of before 0.2.3, which an upgrade takes out of old settings. Read or written by `src/lib/agent-settings.ts`, `src/lib/skills-competing.ts`.

- `spec/cli/upgrade.md`: 63 (2)
- `spec/skills-delivery.md`: 191 (3), 286

### Stays: snapshot-name (55)

The name of the set of skills, written in each brain's skills.lock.json and checked by the schema: the same words as the skills' repository, which changes. Read or written by `src/lib/skills-snapshot.ts`, `src/lib/problem-report.ts`, `scripts/skills-snapshot.mjs`, `spec/schemas/skills-snapshot.schema.json`.

- `docs/releasing.md`: 441
- `spec/assistant.md`: 383
- `spec/cli/init.md`: 50
- `spec/cli/link.md`: 110
- `spec/cli/lint.md`: 69
- `spec/cli/pinned-skills.md`: 66, 69
- `spec/cli/problem-report.md`: 18
- `spec/cli/status.md`: 30
- `spec/cli/upgrade.md`: 129 (2)
- `spec/examples/skills/invalid/lock-installed-by-not-semver.json`: 6
- `spec/examples/skills/invalid/lock-invalid-snapshot.json`: 6
- `spec/examples/skills/invalid/snapshot-bad-integrity.json`: 3
- `spec/examples/skills/invalid/snapshot-bundled-with-commit.json`: 3
- `spec/examples/skills/invalid/snapshot-bundled-with-upstream.json`: 3
- `spec/examples/skills/invalid/snapshot-fork-without-commit.json`: 3
- `spec/examples/skills/invalid/snapshot-fork-without-upstream.json`: 3
- `spec/examples/skills/invalid/snapshot-format-2.json`: 3
- `spec/examples/skills/invalid/snapshot-no-skills.json`: 3
- `spec/examples/skills/invalid/snapshot-npm-style-range.json`: 3
- `spec/examples/skills/invalid/snapshot-path-absolute.json`: 3
- `spec/examples/skills/invalid/snapshot-path-escapes.json`: 3
- `spec/examples/skills/invalid/snapshot-range-with-or.json`: 3
- `spec/examples/skills/invalid/snapshot-release-without-integrity.json`: 3
- `spec/examples/skills/invalid/snapshot-skill-name-case.json`: 3
- `spec/examples/skills/invalid/snapshot-skill-without-skill-md.json`: 3
- `spec/examples/skills/invalid/snapshot-targets-without-brain.json`: 3
- `spec/examples/skills/invalid/snapshot-unknown-key.json`: 3
- `spec/examples/skills/invalid/snapshot-version-not-semver.json`: 3
- `spec/examples/skills/valid/lock-bundled.json`: 6
- `spec/examples/skills/valid/lock.json`: 6
- `spec/examples/skills/valid/snapshot-bundled.json`: 3
- `spec/examples/skills/valid/snapshot-development-without-integrity.json`: 3
- `spec/examples/skills/valid/snapshot-fork.json`: 3
- `spec/examples/skills/valid/snapshot-prerelease-range.json`: 3
- `spec/schemas/skills-snapshot.schema.json`: 38, 39, 168
- `spec/setup.md`: 517, 533
- `spec/skills-delivery.md`: 51, 126, 273, 409, 470, 504, 515, 517, 518, 542, 550, 606, 638, 833

### Stays: snapshot-name-in-its-contract (34)

The same name, in the contract of the skills and of how brains came to it.

- `spec/skills-delivery.md`: 16, 70 (2), 73 (2), 74 (2), 247 (2), 408, 413, 416, 467 (2), 480, 517 (2), 540, 542, 551 (2), 552, 554, 613, 686, 813, 848 (2), 890, 892, 894 (2), 895, 902

### Stays: snapshot-name-switch (2)

The same name: a brain of before 0.9.2 changes from the first to the second.

- `spec/cli/upgrade.md`: 34 (2)

### Stays: made-up-example (26)

A made-up repository in an example.

- `spec/examples/skills/invalid/lock-installed-by-not-semver.json`: 10
- `spec/examples/skills/invalid/lock-invalid-snapshot.json`: 10
- `spec/examples/skills/invalid/snapshot-bad-integrity.json`: 7
- `spec/examples/skills/invalid/snapshot-bundled-with-commit.json`: 7
- `spec/examples/skills/invalid/snapshot-bundled-with-upstream.json`: 7
- `spec/examples/skills/invalid/snapshot-fork-without-commit.json`: 7
- `spec/examples/skills/invalid/snapshot-fork-without-upstream.json`: 7
- `spec/examples/skills/invalid/snapshot-format-2.json`: 7
- `spec/examples/skills/invalid/snapshot-no-skills.json`: 7
- `spec/examples/skills/invalid/snapshot-npm-style-range.json`: 7
- `spec/examples/skills/invalid/snapshot-path-absolute.json`: 7
- `spec/examples/skills/invalid/snapshot-path-escapes.json`: 7
- `spec/examples/skills/invalid/snapshot-range-with-or.json`: 7
- `spec/examples/skills/invalid/snapshot-release-without-integrity.json`: 7
- `spec/examples/skills/invalid/snapshot-skill-name-case.json`: 7
- `spec/examples/skills/invalid/snapshot-skill-without-skill-md.json`: 7
- `spec/examples/skills/invalid/snapshot-targets-without-brain.json`: 7
- `spec/examples/skills/invalid/snapshot-unknown-key.json`: 7
- `spec/examples/skills/invalid/snapshot-version-not-semver.json`: 7
- `spec/examples/skills/valid/lock-bundled.json`: 10
- `spec/examples/skills/valid/lock.json`: 10
- `spec/examples/skills/valid/snapshot-bundled.json`: 7
- `spec/examples/skills/valid/snapshot-development-without-integrity.json`: 7
- `spec/examples/skills/valid/snapshot-fork.json`: 7
- `spec/examples/skills/valid/snapshot-prerelease-range.json`: 7
- `spec/skills-delivery.md`: 54

### Stays: commit-subject (9)

The subject of an upgrade's commit: going back reads the version before from it, and the guide finds the commit by it. Read or written by `src/commands/upgrade.ts`, `src/commands/init.ts`.

- `docs/releasing.md`: 486, 490
- `docs/setup.md`: 1116, 1132
- `spec/cli/init.md`: 35
- `spec/cli/upgrade.md`: 92
- `spec/skills-delivery.md`: 255, 256, 517

### Stays: run-folder (2)

The folder a scheduled run works in; the guard on what a run may write knows it by name. Read or written by `src/lib/run-folder.ts`, `src/commands/run-reply.ts`.

- `spec/cli/schedule.md`: 71, 372

### Stays: schema-id (14)

The id of each JSON schema: an identifier, no page is read from it. Read or written by `spec/schemas/brain.schema.json`.

- `spec/schemas/agreed.schema.json`: 3
- `spec/schemas/assistant.schema.json`: 3
- `spec/schemas/brain.schema.json`: 3
- `spec/schemas/connected.schema.json`: 3
- `spec/schemas/link-kit.schema.json`: 3
- `spec/schemas/migration-record.schema.json`: 3
- `spec/schemas/note.schema.json`: 3
- `spec/schemas/notion-manifest.schema.json`: 3
- `spec/schemas/proposal.schema.json`: 3
- `spec/schemas/skill-baseline.schema.json`: 3
- `spec/schemas/skills-lock.schema.json`: 3
- `spec/schemas/skills-snapshot.schema.json`: 3
- `spec/schemas/weekly.schema.json`: 3
- `spec/schemas/workflow.schema.json`: 3

### Stays: old-version (4)

A version before 0.25.0 is only under the old package's name. Read or written by `src/text/upgrade.ts`.

- `docs/releasing.md`: 481
- `spec/cli/upgrade.md`: 24
- `spec/skills-delivery.md`: 902 (2)

### Stays: own-checkout (5)

The author's own folder: a repository renamed on GitHub leaves it as it is.

- `docs/releasing.md`: 17, 122, 144, 152, 280

## notion (CC-622): 77 change, 13 stay

### Changes to the published page's own link: notion-link (1)

Notion writes the page's title in its link; the author renames the page, and the id in the link stays.

- `notion/TEMPLATE.md`: 9

### Changes to skills_repository: skills-repository (1)

The skills' public repository, its files and its releases.

- `notion/brain-assistant.md`: 314

### Changes to product: product-name (75)

The product's name, read by a person or an agent.

- `docs/notion-space-design.md`: 614, 726 (3), 727, 728, 744, 752
- `notion/CHECKLIST.md`: 3
- `notion/TEMPLATE.md`: 1, 22 (3), 62, 79, 82 (2), 116
- `notion/brain-assistant.md`: 3, 11, 19, 25, 29 (2), 49 (2), 54, 83, 86, 100, 133, 150, 184, 202, 219, 249, 273, 293
- `notion/es/brain-assistant.md`: 16, 45, 48, 62, 95, 112, 146, 164, 181, 211, 235, 255
- `notion/es/template.md`: 54, 67, 413 (2), 414 (2), 437
- `notion/modules/documents.md`: 30
- `notion/modules/planning.md`: 26
- `notion/modules/tasks.md`: 34, 35
- `notion/prompts/01-pages.md`: 7, 18 (3), 22, 24, 29
- `notion/prompts/07-spaces-views.md`: 9
- `notion/prompts/07a-home.md`: 3, 12
- `notion/prompts/08-navigation.md`: 9, 12 (2)
- `notion/views-guide.md`: 41

### Stays: old-migrations (6)

Migrations already released: a space may still run them, and they quote the text a page holds.

- `notion/migrations/0004-ai-prompts-and-guide.md`: 18
- `notion/migrations/0027-one-place-to-decide.md`: 17
- `notion/migrations/0030-your-fields-after-your-yes-the-path-without-notion-ai-and-the-weekly-row.md`: 96, 97 (2), 217

### Stays: another-product-named (7)

Thomas Frank's template again: the space's design says which idea came from it.

- `docs/notion-space-design.md`: 5 (3), 49, 50, 51, 52

## skills (CC-616): 143 change, 34 stay

### Changes to repository: repository-link (24)

The product's repository; GitHub sends an old link on while nobody takes the old name.

- `.agents/skills/brain-howto/references/es/guide.md`: 706 (2), 708, 851, 855, 916
- `.agents/skills/brain-howto/references/guide.md`: 706 (2), 708, 851, 855, 916
- `brain/brain-howto/references/es/guide.md`: 706 (2), 708, 851, 855, 916
- `brain/brain-howto/references/guide.md`: 706 (2), 708, 851, 855, 916

### Changes to skills_repository: skills-repository (9)

The skills' public repository, its files and its releases.

- `.agents/skills/LICENSE`: 23
- `.agents/skills/NOTICE.md`: 3, 37 (2)
- `.agents/skills/snapshot.json`: 7
- `skills-provenance/LICENSE`: 23
- `skills-provenance/NOTICE.md`: 3, 37 (2)

### Changes to package: install-line (6)

What a person or an agent installs; with a version in it, the name depends on the version (spec/product-name.md §5).

- `.agents/skills/brain-howto/references/es/guide.md`: 1056
- `.agents/skills/brain-howto/references/guide.md`: 1056
- `.agents/skills/brain-setup/references/own-skills.md`: 42
- `brain/brain-howto/references/es/guide.md`: 1056
- `brain/brain-howto/references/guide.md`: 1056
- `brain/brain-setup/references/own-skills.md`: 42

### Changes to package: file-name (4)

The name of a file that a release attaches or npm packs.

- `.agents/skills/brain-howto/references/es/guide.md`: 916
- `.agents/skills/brain-howto/references/guide.md`: 916
- `brain/brain-howto/references/es/guide.md`: 916
- `brain/brain-howto/references/guide.md`: 916

### Changes to product: product-name (78)

The product's name, read by a person or an agent.

- `.agents/skills/LICENSE`: 23
- `.agents/skills/NOTICE.md`: 3, 13, 16, 24, 35
- `.agents/skills/brain-connect-notion/SKILL.md`: 57
- `.agents/skills/brain-howto/references/es/everyday-guide.md`: 1, 112, 195
- `.agents/skills/brain-howto/references/es/guide.md`: 364, 1001, 1013, 1133
- `.agents/skills/brain-howto/references/everyday-guide.md`: 1, 112, 195
- `.agents/skills/brain-howto/references/guide.md`: 364, 1001, 1013, 1133
- `.agents/skills/brain-howto/references/problem-report.md`: 3
- `.agents/skills/brain-query/SKILL.md`: 3, 15, 70
- `.agents/skills/brain-query/references/memory.md`: 7
- `.agents/skills/brain-setup/SKILL.md`: 8
- `.agents/skills/brain-setup/references/backup.md`: 3
- `.agents/skills/brain-setup/references/es.md`: 24, 536, 590
- `.agents/skills/brain-setup/references/notion.md`: 156, 185, 250
- `.agents/skills/brain-setup/references/own-skills.md`: 3, 32
- `.agents/skills/brain-setup/references/report.md`: 3, 10
- `.agents/skills/ultimate-assistant/references/ramble.md`: 36
- `brain/brain-connect-notion/SKILL.md`: 57
- `brain/brain-howto/references/es/everyday-guide.md`: 1, 112, 195
- `brain/brain-howto/references/es/guide.md`: 364, 1001, 1013, 1133
- `brain/brain-howto/references/everyday-guide.md`: 1, 112, 195
- `brain/brain-howto/references/guide.md`: 364, 1001, 1013, 1133
- `brain/brain-howto/references/problem-report.md`: 3
- `brain/brain-query/SKILL.md`: 3, 15, 70
- `brain/brain-query/references/memory.md`: 7
- `brain/brain-setup/SKILL.md`: 8
- `brain/brain-setup/references/backup.md`: 3
- `brain/brain-setup/references/es.md`: 24, 536, 590
- `brain/brain-setup/references/notion.md`: 156, 185, 250
- `brain/brain-setup/references/own-skills.md`: 3, 32
- `brain/brain-setup/references/report.md`: 3, 10
- `brain/ultimate-assistant/references/ramble.md`: 36
- `skills-provenance/LICENSE`: 23
- `skills-provenance/NOTICE.md`: 3, 13, 16, 24, 35

### Changes to package: install-folder (20)

The folder the install script makes: it takes its name from the package (`productNames` in scripts/build-installer.mjs), and no release before 0.25.0 made one.

- `.agents/skills/brain-connect-notion/SKILL.md`: 10 (2)
- `.agents/skills/brain-howto/references/es/guide.md`: 1047, 1053
- `.agents/skills/brain-howto/references/guide.md`: 1047, 1053
- `.agents/skills/brain-setup/SKILL.md`: 10 (2)
- `.agents/skills/brain-setup/references/prerequisites.md`: 25 (2)
- `brain/brain-connect-notion/SKILL.md`: 10 (2)
- `brain/brain-howto/references/es/guide.md`: 1047, 1053
- `brain/brain-howto/references/guide.md`: 1047, 1053
- `brain/brain-setup/SKILL.md`: 10 (2)
- `brain/brain-setup/references/prerequisites.md`: 25 (2)

### Changes to package: package-name (2)

The npm package, as npm or the program calls it.

- `.agents/skills/brain-notion-change/SKILL.md`: 11
- `brain/brain-notion-change/SKILL.md`: 11

### Stays: file-markers (6)

The marks around the product's blocks in a brain's and a linked repo's files: with another text, an upgrade finds no block and leaves the old rules. Read or written by `src/commands/upgrade.ts`, `src/lib/lint.ts`, `src/lib/managed-block.ts`, `src/lib/my-rules.ts`, `src/lib/setup.ts`, `src/lib/structure.ts`, `src/lib/style.ts`, `scripts/word-budget.mjs`.

- `.agents/skills/brain-setup/references/settings.md`: 161, 166 (2)
- `brain/brain-setup/references/settings.md`: 161, 166 (2)

### Stays: settings-folder (2)

Where a computer keeps which brain is the default one; also the author's list of words the leak check stops. Read or written by `src/lib/brain-path.ts`, `src/lib/setup.ts`, `src/commands/init.ts`, `scripts/leak-check.mjs`, `scripts/task.mjs`.

- `.agents/skills/brain-query/SKILL.md`: 15
- `brain/brain-query/SKILL.md`: 15

### Stays: state-folder (10)

Where the weekly review's files, a schedule test's request and Linux logs are; a scheduled run's allow rules and the skills name it. Read or written by `src/lib/weekly-state.ts`, `src/lib/schedule-test.ts`, `src/commands/schedule.ts`.

- `.agents/skills/brain-catch-up/references/schedule.md`: 41 (2)
- `.agents/skills/brain-weekly-review/SKILL.md`: 18
- `.agents/skills/brain-weekly-review/references/schedule.md`: 7 (2)
- `brain/brain-catch-up/references/schedule.md`: 41 (2)
- `brain/brain-weekly-review/SKILL.md`: 18
- `brain/brain-weekly-review/references/schedule.md`: 7 (2)

### Stays: logs-folder (12)

Where a scheduled run's output and Windows' copies of the tasks are; an entry already installed holds the path. On Windows only these two folders: the rest of that folder is the install's. Read or written by `src/commands/schedule.ts`, `src/lib/schedule.ts`.

- `.agents/skills/brain-catch-up/references/schedule.md`: 100 (2)
- `.agents/skills/brain-howto/references/es/guide.md`: 572 (2)
- `.agents/skills/brain-howto/references/guide.md`: 572 (2)
- `brain/brain-catch-up/references/schedule.md`: 100 (2)
- `brain/brain-howto/references/es/guide.md`: 572 (2)
- `brain/brain-howto/references/guide.md`: 572 (2)

### Stays: snapshot-name (3)

The name of the set of skills, written in each brain's skills.lock.json and checked by the schema: the same words as the skills' repository, which changes. Read or written by `src/lib/skills-snapshot.ts`, `src/lib/problem-report.ts`, `scripts/skills-snapshot.mjs`, `spec/schemas/skills-snapshot.schema.json`.

- `.agents/skills/brain-setup/references/report.md`: 11
- `.agents/skills/snapshot.json`: 3
- `brain/brain-setup/references/report.md`: 11

### Stays: import-record (1)

The record of where the skills were taken from, at that commit. Read or written by `skills-provenance/import.json`.

- `skills-provenance/import.json`: 2

## readme (CC-615): 16 change, 0 stay

### Changes to the published page's own link: notion-link (1)

Notion writes the page's title in its link; the author renames the page, and the id in the link stays.

- `README.md`: 160

### Changes to repository: repository-link (1)

The product's repository; GitHub sends an old link on while nobody takes the old name.

- `README.md`: 153

### Changes to skills_repository: skills-repository (1)

The skills' public repository, its files and its releases.

- `README.md`: 153

### Changes to package: install-line (3)

What a person or an agent installs; with a version in it, the name depends on the version (spec/product-name.md §5).

- `README.md`: 153, 167, 257

### Changes to product: product-name (9)

The product's name, read by a person or an agent.

- `README.md`: 1, 13, 20, 26, 30, 153, 160, 246, 269

### Changes to package: package-name (1)

The npm package, as npm or the program calls it.

- `README.md`: 153

## tests (the task of the file each one tests): 98 change, 313 stay

### Changes to repository: repository-link (6)

The product's repository; GitHub sends an old link on while nobody takes the old name.

- `tests/fixtures/github-mock.mjs`: 7 · CC-620
- `tests/guides-es.test.ts`: 180 · CC-616
- `tests/mcp-reads.test.ts`: 388 · CC-620
- `tests/skills-release-fixture.mjs`: 59 · CC-620
- `tests/skills-release.test.mjs`: 147, 166 · CC-620

### Changes to skills_repository: skills-repository (8)

The skills' public repository, its files and its releases.

- `tests/fixtures/github-mock.mjs`: 8 · CC-620
- `tests/scripts-skills-release.test.mjs`: 56, 74 · CC-620
- `tests/skills-release-fixture.mjs`: 59, 60 · CC-620
- `tests/skills-release.test.mjs`: 62, 111, 135 · CC-620

### Changes to package: install-line (17)

What a person or an agent installs; with a version in it, the name depends on the version (spec/product-name.md §5).

- `tests/fixtures/earlier-hooks/0.24.0-en`: 18 · CC-620
- `tests/fixtures/earlier-hooks/0.24.0-es`: 18 · CC-620
- `tests/guides-0-20-0.test.ts`: 82 · CC-621
- `tests/guides-0-25-0.test.ts`: 125 · CC-621
- `tests/installer.test.mjs`: 206 · CC-620
- `tests/knowledge-retired.test.ts`: 222 · CC-620
- `tests/migration-record.test.ts`: 106 (2) · CC-620
- `tests/product-path.test.ts`: 11 · CC-620
- `tests/schedule.test.ts`: 474 · CC-620
- `tests/setup-told.test.ts`: 212 · CC-616
- `tests/text-access.test.ts`: 123 (2) · CC-620
- `tests/text-schedule.test.ts`: 141 · CC-620
- `tests/upgrade-0-12-fixture.ts`: 69, 71, 108 · CC-620

### Changes to package: file-name (3)

The name of a file that a release attaches or npm packs.

- `tests/native-run.test.mjs`: 180 · CC-620
- `tests/upgrade-0-12-fixture.ts`: 64, 70 · CC-620

### Changes to product: product-name (33)

The product's name, read by a person or an agent.

- `tests/factory-starter.test.ts`: 46, 136, 183 · CC-621
- `tests/first-hour.test.ts`: 20 · CC-620
- `tests/link-recall.test.ts`: 13 · CC-620
- `tests/mcp-protocol.test.ts`: 198 · CC-620
- `tests/mcp-reads.test.ts`: 392, 395 · CC-620
- `tests/notion-brain-assistant-es.test.ts`: 84, 186 · CC-622
- `tests/notion-brain-assistant-name.test.ts`: 54, 104 (2), 111 · CC-622
- `tests/notion-es-template.test.ts`: 40 · CC-622
- `tests/notion-migration-0033.test.ts`: 251 · CC-622
- `tests/notion-token.test.ts`: 257 · CC-620
- `tests/problem-report.test.ts`: 26, 37, 123 · CC-620
- `tests/repo-kit.test.ts`: 1211, 1226 · CC-621
- `tests/setup-spanish.test.ts`: 24 · CC-616
- `tests/setup-steps.test.ts`: 368 · CC-616
- `tests/setup.test.ts`: 83 · CC-620
- `tests/skill-commits.test.ts`: 75, 116, 119, 123 · CC-620
- `tests/skills-link.test.ts`: 100 · CC-620
- `tests/style.test.ts`: 191 · CC-620
- `tests/text-access.test.ts`: 85 · CC-620
- `tests/text-remaining.test.ts`: 253 · CC-620

### Changes to package: install-folder (4)

The folder the install script makes: it takes its name from the package (`productNames` in scripts/build-installer.mjs), and no release before 0.25.0 made one.

- `tests/guides-0-25-0.test.ts`: 31, 32 · CC-621
- `tests/setup-told.test.ts`: 166 (2) · CC-616

### Changes to package: package-name (27)

The npm package, as npm or the program calls it.

- `tests/assistant-subagent.test.ts`: 46 · CC-620
- `tests/e2e-run.test.mjs`: 1473 · CC-620
- `tests/fixtures/github-mock.mjs`: 140, 154 · CC-620
- `tests/mcp-protocol.test.ts`: 98 · CC-620
- `tests/native-run.test.mjs`: 191 · CC-620
- `tests/run-reply.test.ts`: 58, 59 · CC-620
- `tests/saved-replies-world.ts`: 92 · CC-620
- `tests/schedule.test.ts`: 333 · CC-620
- `tests/scripts-skills-release.test.mjs`: 53 · CC-620
- `tests/scripts-touched.test.mjs`: 156 · CC-620
- `tests/skills-link.test.ts`: 80 · CC-620
- `tests/skills-lint.test.ts`: 45 · CC-620
- `tests/skills-pin.test.ts`: 37, 98, 103 · CC-620
- `tests/skills-release.test.mjs`: 11, 64, 80, 166 · CC-620
- `tests/skills-upgrade.test.ts`: 86, 105, 202 (2) · CC-620
- `tests/upgrade-0-12-fixture.ts`: 15 · CC-620
- `tests/upgrade.test.ts`: 199 · CC-620

### Stays: file-markers (72)

The marks around the product's blocks in a brain's and a linked repo's files: with another text, an upgrade finds no block and leaves the old rules. Read or written by `src/commands/upgrade.ts`, `src/lib/lint.ts`, `src/lib/managed-block.ts`, `src/lib/my-rules.ts`, `src/lib/setup.ts`, `src/lib/structure.ts`, `src/lib/style.ts`, `scripts/word-budget.mjs`.

- `tests/drop-folder.test.ts`: 151
- `tests/e2e-factory-starter-skills.test.mjs`: 126
- `tests/e2e-gateway-answers.test.mjs`: 85
- `tests/e2e-spanish.test.mjs`: 182
- `tests/link-recall.test.ts`: 13, 19
- `tests/link.test.ts`: 46, 70, 72, 93, 122, 179
- `tests/lint.test.ts`: 25 (4)
- `tests/native-run.test.mjs`: 230 (2), 232 (3)
- `tests/recall-list.test.ts`: 89
- `tests/scripts-word-budget.test.mjs`: 16, 30
- `tests/secret-scan.test.ts`: 408
- `tests/setup-told.test.ts`: 158 (2)
- `tests/setup.test.ts`: 408
- `tests/skills-link.test.ts`: 100, 105, 123, 131
- `tests/structure.test.ts`: 14, 136, 137 (2), 143, 273 (2)
- `tests/style.test.ts`: 15, 27, 29, 43, 89 (3), 148, 150 (2), 191, 200, 314 (2), 331, 347 (2)
- `tests/upgrade-0-12-fixture.ts`: 21, 22
- `tests/upgrade-linked.test.ts`: 88 (2)
- `tests/upgrade-uncommitted.test.ts`: 129, 187
- `tests/upgrade.test.ts`: 13, 14, 36 (2), 113 (2)
- `tests/where-things-go.test.mjs`: 10 (2)
- `tests/write-path.test.mjs`: 15 (2)

### Stays: hook-marker (5)

The line that says the pre-commit hook is the product's: without it an upgrade takes the hook for the user's own and never updates it. Read or written by `src/lib/secret-scan.ts`.

- `tests/fixtures/earlier-hooks/0.24.0-en`: 2
- `tests/fixtures/earlier-hooks/0.24.0-es`: 2
- `tests/guides-0-20-0.test.ts`: 105
- `tests/secret-scan.test.ts`: 25
- `tests/skill-commits.test.ts`: 195

### Stays: hook-log (8)

The file in a clone's Git folder where passed commits are written down; the hook appends to it. Read or written by `src/lib/secret-scan.ts`.

- `tests/fixtures/earlier-hooks/0.24.0-en`: 23
- `tests/fixtures/earlier-hooks/0.24.0-es`: 23
- `tests/secret-scan.test.ts`: 370, 380, 390, 425
- `tests/text-access.test.ts`: 170, 176

### Stays: settings-folder (20)

Where a computer keeps which brain is the default one; also the author's list of words the leak check stops. Read or written by `src/lib/brain-path.ts`, `src/lib/setup.ts`, `src/commands/init.ts`, `scripts/leak-check.mjs`, `scripts/task.mjs`.

- `tests/brain-path.test.ts`: 16, 38
- `tests/drop-folder.test.ts`: 152, 153
- `tests/init.test.ts`: 178, 180
- `tests/leak-check.test.mjs`: 64
- `tests/robustness.test.ts`: 108
- `tests/setup.test.ts`: 432, 433, 483, 484
- `tests/text-desktop.test.ts`: 54, 55
- `tests/text-upgrade.test.ts`: 145, 146
- `tests/unattended-guard.test.ts`: 146, 147
- `tests/wrong-brain.test.ts`: 23, 24

### Stays: state-folder (20)

Where the weekly review's files, a schedule test's request and Linux logs are; a scheduled run's allow rules and the skills name it. Read or written by `src/lib/weekly-state.ts`, `src/lib/schedule-test.ts`, `src/commands/schedule.ts`.

- `tests/agent-start.test.ts`: 140, 141
- `tests/e2e-scheduled.test.mjs`: 81, 129, 264, 306, 309
- `tests/run-due.test.ts`: 155, 188, 350
- `tests/schedule-guided.test.ts`: 265
- `tests/schedule.test.ts`: 543 (2)
- `tests/unattended.test.ts`: 372 (2), 379
- `tests/weekly-row-token.test.ts`: 87
- `tests/weekly.test.ts`: 514, 574, 594

### Stays: logs-folder (3)

Where a scheduled run's output and Windows' copies of the tasks are; an entry already installed holds the path. On Windows only these two folders: the rest of that folder is the install's. Read or written by `src/commands/schedule.ts`, `src/lib/schedule.ts`.

- `tests/schedule.test.ts`: 306, 327
- `tests/setup.test.ts`: 497

### Stays: job-and-token-ids (33)

The name of each scheduled job and of each saved token: another name would leave the old job running beside a new one, and the token not found. Read or written by `src/lib/schedule.ts`, `src/lib/secure-store.ts`, `src/lib/notion-access.ts`.

- `tests/agent-start.test.ts`: 168, 170, 178, 180, 181, 185
- `tests/guides-0-22-0.test.ts`: 85, 88
- `tests/notion-token.test.ts`: 211 (2), 234 (2), 430, 432
- `tests/notion-weekly-row.test.ts`: 61
- `tests/schedule-guided.test.ts`: 112, 227, 296, 470
- `tests/schedule.test.ts`: 543, 618, 713, 772
- `tests/setup.test.ts`: 440, 486, 500
- `tests/text-access.test.ts`: 336 (2), 337
- `tests/unattended.test.ts`: 313, 372
- `tests/weekly.test.ts`: 554, 574

### Stays: job-record (6)

The mark before what a scheduled job says about itself, in the entry's own file. Read or written by `src/lib/schedule.ts`, `src/commands/schedule.ts`.

- `tests/schedule.test.ts`: 86, 162, 309
- `tests/setup.test.ts`: 440, 486, 500

### Stays: token-label (4)

The title a saved token has in the system's password store (0164 §3). Nothing finds it by this text, but the guide tells people to look for it, and a saved one keeps the old title. Read or written by `src/text/access.ts`.

- `tests/guides-0-22-0.test.ts`: 85, 87
- `tests/notion-token.test.ts`: 431
- `tests/text-access.test.ts`: 326

### Stays: retired-plugin (12)

The ids of the plugin of before 0.2.3, which an upgrade takes out of old settings. Read or written by `src/lib/agent-settings.ts`, `src/lib/skills-competing.ts`.

- `tests/skills-lint.test.ts`: 75 (2), 77 (2), 82, 85
- `tests/upgrade.test.ts`: 199 (2), 205 (2), 348 (2)

### Stays: snapshot-name (43)

The name of the set of skills, written in each brain's skills.lock.json and checked by the schema: the same words as the skills' repository, which changes. Read or written by `src/lib/skills-snapshot.ts`, `src/lib/problem-report.ts`, `scripts/skills-snapshot.mjs`, `spec/schemas/skills-snapshot.schema.json`.

- `tests/e2e-run.test.mjs`: 1473
- `tests/failed-upgrade.test.ts`: 212
- `tests/fixtures/github-mock.mjs`: 147
- `tests/fixtures/skills-snapshots/a/snapshot.json`: 3
- `tests/fixtures/skills-snapshots/b/snapshot.json`: 3
- `tests/native-run.test.mjs`: 182, 194
- `tests/own-skills.test.ts`: 595
- `tests/query.test.ts`: 135
- `tests/scripts-helpers.mjs`: 17
- `tests/scripts-skills-release.test.mjs`: 27, 45, 124
- `tests/skills-fixtures.ts`: 21, 76
- `tests/skills-link.test.ts`: 22, 40, 41, 57, 112
- `tests/skills-lint.test.ts`: 21 (2), 33, 45, 147
- `tests/skills-pin.test.ts`: 26, 71, 73, 88, 98, 99, 103
- `tests/skills-source.test.mjs`: 209
- `tests/skills-upgrade.test.ts`: 44 (2), 53, 70, 71, 211, 212, 219, 220, 228

### Stays: made-up-example (12)

A made-up repository in an example.

- `tests/fixtures/skills-snapshots/a/snapshot.json`: 7
- `tests/fixtures/skills-snapshots/b/snapshot.json`: 7
- `tests/scripts-skills-release.test.mjs`: 42
- `tests/skills-fixtures.ts`: 24
- `tests/skills-release-fixture.mjs`: 42, 50
- `tests/skills-source.test.mjs`: 42, 47, 84, 164, 236, 243

### Stays: commit-subject (7)

The subject of an upgrade's commit: going back reads the version before from it, and the guide finds the commit by it. Read or written by `src/commands/upgrade.ts`, `src/commands/init.ts`.

- `tests/failed-upgrade.test.ts`: 202
- `tests/skills-upgrade.test.ts`: 53, 101, 105, 117, 220
- `tests/text-upgrade.test.ts`: 98

### Stays: run-folder (39)

The folder a scheduled run works in; the guard on what a run may write knows it by name. Read or written by `src/lib/run-folder.ts`, `src/commands/run-reply.ts`.

- `tests/agent-start.test.ts`: 140 (2), 141 (2)
- `tests/e2e-scheduled.test.mjs`: 253, 254, 306 (2), 309
- `tests/run-due.test.ts`: 154, 161, 249 (2), 251 (2), 263
- `tests/run-reply.test.ts`: 20, 58 (3), 59 (3), 97 (2), 100 (2), 109 (2), 110, 215, 216, 217, 218, 220, 221, 258, 264, 269

### Stays: schema-id (5)

The id of each JSON schema: an identifier, no page is read from it. Read or written by `spec/schemas/brain.schema.json`.

- `tests/fixtures/brain-0.21.0.schema.json`: 3
- `tests/fixtures/brain-0.22.0.schema.json`: 3
- `tests/fixtures/brain-0.23.0.schema.json`: 3
- `tests/link-kit-and-workflow-schemas.test.ts`: 9, 10

### Stays: old-version (10)

A version before 0.25.0 is only under the old package's name. Read or written by `src/text/upgrade.ts`.

- `tests/installer-macos.test.mjs`: 509
- `tests/migration-record.test.ts`: 104 (2)
- `tests/skills-lint.test.ts`: 45
- `tests/skills-pin.test.ts`: 37, 98, 103
- `tests/skills-release.test.mjs`: 115
- `tests/skills-upgrade.test.ts`: 70, 86

### Stays: scratch-folder (14)

A temporary folder of a script or a test; nobody reads its name.

- `tests/leak-check.test.mjs`: 17
- `tests/scripts-ci-parts.test.mjs`: 31
- `tests/scripts-comments.test.mjs`: 16
- `tests/scripts-helpers.mjs`: 20, 139
- `tests/scripts-hooks.test.mjs`: 11, 23, 53, 74
- `tests/scripts-task.test.mjs`: 11, 36
- `tests/scripts-tick-box.test.mjs`: 13
- `tests/scripts-word-budget.test.mjs`: 41
- `tests/upgrade-0-12-fixture.ts`: 53

## record (none): 0 change, 205 stay

### Stays: record (205)

The past, and the plan that names both: decisions, tasks, the published changelog, research.

- `CHANGELOG.md`: 53, 58, 63, 68, 126, 131, 136, 141, 189, 194, 199, 204, 257, 262, 267, 346, 351, 356, 361, 366, 371, 418, 423, 428, 433, 438, 443, 468, 492, 511, 526, 555, 572, 582, 600, 640, 658, 663, 668, 673, 705, 725, 731, 750, 755, 759, 761, 766, 784, 790 (2), 796, 809, 818, 836
- `build/HISTORY.md`: 44, 49, 56, 114, 148 (2), 313, 343, 844, 893, 895, 896 (2), 935, 945, 1096 (2), 1167, 1216, 1217, 1218, 1523, 1526, 1539, 1572, 1918, 1993, 1995, 2227 (2), 2242, 2395, 2486, 2693, 2882, 3474, 3719, 3886, 4123, 4372, 4475, 4662, 4709 (2), 5070 (2), 5198, 5280, 5302 (2), 5316, 5369, 5572, 5591, 5592 (2), 5599, 5600, 5608 (2), 5615, 5755, 5786, 5799, 5821, 5947, 6029, 6127
- `build/TASKS.md`: 92, 95, 98, 103, 104, 105, 107, 328, 335, 369, 371 (2), 376, 377, 383, 392, 393, 594, 664, 776, 913, 916, 956, 961, 962, 963, 966 (2)
- `decisions/0014-product-repo-vs-brain-repo.md`: 10
- `decisions/0016-typescript-on-node.md`: 10
- `decisions/0020-planning-layer.md`: 17
- `decisions/0029-skills-installed-into-repos.md`: 7
- `decisions/0038-delivery-lanes-and-release-gates.md`: 11, 27, 32, 37, 38, 48, 53, 59, 60, 69
- `decisions/0042-repos-and-notion-attachments-as-sources.md`: 29
- `decisions/0050-area-homes.md`: 8
- `decisions/0059-shared-skills-and-connected-workflows.md`: 20 (2)
- `decisions/0060-hermes-operator-and-learning.md`: 22
- `decisions/0069-skills-from-the-fork-in-0-9-2.md`: 11, 14
- `decisions/0078-onboarding-and-early-access-in-0-14-0.md`: 35, 83 (2)
- `decisions/0081-response-style-working-principles-and-plain-writing.md`: 24
- `decisions/0084-the-notion-template-is-the-authors-emptied-space-with-example-rows.md`: 8, 29
- `decisions/0085-the-template-keeps-a-system-callout-and-a-skills-database.md`: 13
- `decisions/0086-the-brain-works-on-main-and-early-access-requires-gh.md`: 16, 17
- `decisions/0089-the-brains-structure-in-agents-md.md`: 26 (2)
- `decisions/0095-the-skills-repo-has-its-own-readme.md`: 14, 20
- `decisions/0097-easy-setup-on-windows-and-mac-and-markitdown-required.md`: 16
- `decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md`: 32
- `decisions/0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md`: 48
- `decisions/0146-staged-publication-your-changes-saved-first-an-unsure-task-asked-one-retry-after-an-hour-and-sessions-alike.md`: 38, 44
- `decisions/0147-how-the-tests-build-isolate-and-run-their-fixtures.md`: 32
- `decisions/0152-the-local-server-s-contract-three-marks-names-pass-captures-wait-and-the-version-range.md`: 59
- `decisions/0153-sign-in-files-denied-in-the-brain-and-a-scheduled-claude-code-run-limited-on-its-command.md`: 21, 30
- `decisions/0164-the-product-is-called-sentina-from-0-25-0.md`: 12, 24, 40
- `decisions/0168-where-the-product-s-skills-live.md`: 12
- `decisions/0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md`: 67
- `decisions/0188-the-scope-review-of-0-25-0.md`: 146
- `reviews/08-operator-and-optimizer.md`: 3
- `synthesis/synthesis.md`: 1, 27, 56, 274
