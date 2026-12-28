# The move, run on darwin: npm 10.9.11, Node v26.5.0

Written by `node eval/rename-0.25/move.mjs`. `ultimate-brain` is the old package and `renamed-brain-trial` stands for the new one, whatever its name will be. Each numbered group starts with only ultimate-brain@0.24.0 installed.

## What npm does

| Group | Command | Exit | What npm said | `brain --version` then | Commands | Packages |
|---|---|---|---|---|---|---|
| 1. Install the new one over the old one | `npm install -g renamed-brain-trial` | 1 | npm error code EEXIST ⏎ npm error EEXIST: file already exists | 0.24.0 | brain → ultimate-brain, ultimate-brain → ultimate-brain | ultimate-brain |
| 2. Uninstall the old one, then install the new one | `npm uninstall -g ultimate-brain` | 0 | removed 7 packages in 155ms | no brain command | none | none |
| 2. Uninstall the old one, then install the new one | `npm install -g renamed-brain-trial` | 0 | added 7 packages in 358ms | 0.25.0 | brain → renamed-brain-trial | renamed-brain-trial |
| 2. Uninstall the old one, then install the new one | `npm uninstall -g ultimate-brain` | 0 | up to date in 91ms | 0.25.0 | brain → renamed-brain-trial | renamed-brain-trial |
| 2. Uninstall the old one, then install the new one | `npm install -g renamed-brain-trial` | 0 | changed 7 packages in 416ms | 0.25.0 | brain → renamed-brain-trial | renamed-brain-trial |
| 3. Force the new one, then uninstall the old one | `npm install -g --force renamed-brain-trial` | 0 | added 7 packages in 326ms | 0.25.0 | brain → renamed-brain-trial, ultimate-brain → ultimate-brain | renamed-brain-trial, ultimate-brain |
| 3. Force the new one, then uninstall the old one | `npm uninstall -g ultimate-brain` | 0 | removed 7 packages in 140ms | no brain command | none | renamed-brain-trial |
| 3. Force the new one, then uninstall the old one; the network is gone | `npm install -g --offline renamed-brain-trial` | 0 | changed 7 packages in 2s | 0.25.0 | brain → renamed-brain-trial | renamed-brain-trial |
| 4. Force the new one and keep the old one | `npm install -g --force renamed-brain-trial` | 0 | added 7 packages in 3s | 0.25.0 | brain → renamed-brain-trial, ultimate-brain → ultimate-brain | renamed-brain-trial, ultimate-brain |
| 4. Force the new one and keep the old one; the old one publishes 0.24.1 | `npm update -g` | 0 | changed 14 packages in 8s | 0.25.0 | brain → renamed-brain-trial, ultimate-brain → ultimate-brain | renamed-brain-trial, ultimate-brain |
| 4. Force the new one and keep the old one | `npm install -g ultimate-brain@latest` | 0 | changed 7 packages in 6s | 0.24.1 | brain → ultimate-brain, ultimate-brain → ultimate-brain | renamed-brain-trial, ultimate-brain |
| 5. The way back | `npm install -g ultimate-brain@0.24.0` | 1 | npm error code EEXIST ⏎ npm error EEXIST: file already exists | 0.25.0 | brain → renamed-brain-trial | renamed-brain-trial |
| 5. The way back | `npm install -g renamed-brain-trial@0.24.0` | 1 | npm error code ETARGET ⏎ npm error notarget No matching version found for renamed-brain-trial@0.24.0. ⏎ npm error notarget In most cases you or one of your dependencies are requesting ⏎ npm error notarget a package version that doesn't exist. | 0.25.0 | brain → renamed-brain-trial | renamed-brain-trial |
| 5. The way back | `npm uninstall -g renamed-brain-trial` | 0 | removed 7 packages in 656ms | no brain command | none | none |
| 5. The way back | `npm install -g ultimate-brain@0.24.0` | 0 | added 7 packages in 5s | 0.24.0 | brain → ultimate-brain, ultimate-brain → ultimate-brain | ultimate-brain |
| 6. Stopped halfway: the new one can't be downloaded | `npm uninstall -g ultimate-brain` | 0 | removed 7 packages in 907ms | no brain command | none | none |
| 6. Stopped halfway: the new one can't be downloaded | `npm install -g renamed-brain-trial` | 1 | npm error code E503 ⏎ npm error 503 Service Unavailable - GET &lt;registry>/-files/renamed-brain-trial-0.25.0.tgz - stopped by the trial | no brain command | none | none |
| 6. Stopped halfway: the new one can't be downloaded; later | `npm install -g renamed-brain-trial` | 0 | added 7 packages in 2s | 0.25.0 | brain → renamed-brain-trial | renamed-brain-trial |
| 7. Stopped halfway: forced, and the new one can't be downloaded | `npm install -g --force renamed-brain-trial` | 1 | npm error code E503 ⏎ npm error 503 Service Unavailable - GET &lt;registry>/-files/renamed-brain-trial-0.25.0.tgz - stopped by the trial | 0.24.0 | brain → ultimate-brain, ultimate-brain → ultimate-brain | ultimate-brain |
| 8. A last version of the old package that only says where to go | `npm install -g ultimate-brain@latest` | 0 | removed 6 packages, and changed 1 package in 1s | no brain command | brain → ultimate-brain, ultimate-brain → ultimate-brain | ultimate-brain |
| 8. A last version of the old package that only says where to go | `npm install -g renamed-brain-trial` | 1 | npm error code EEXIST ⏎ npm error EEXIST: file already exists | no brain command | brain → ultimate-brain, ultimate-brain → ultimate-brain | ultimate-brain |
| 8. A last version of the old package that only says where to go | `npm uninstall -g ultimate-brain` | 0 | removed 1 package in 399ms | no brain command | none | none |
| 8. A last version of the old package that only says where to go | `npm install -g renamed-brain-trial` | 0 | added 7 packages in 2s | 0.25.0 | brain → renamed-brain-trial | renamed-brain-trial |
| 8. A last version of the old package that only says where to go; an old guide's line afterwards | `npm install -g ultimate-brain@latest` | 1 | npm error code EEXIST ⏎ npm error EEXIST: file already exists | 0.25.0 | brain → renamed-brain-trial | renamed-brain-trial |
| 8. A last version of the old package that only says where to go; somebody updates everything | `npm update -g` | 0 | removed 6 packages, and changed 1 package in 969ms | no brain command | brain → ultimate-brain, ultimate-brain → ultimate-brain | ultimate-brain |
| 9. The old package with a notice (npm deprecate) | `npm install -g ultimate-brain` | 0 | npm warn deprecated ultimate-brain@0.24.0: This package has a new name: npm uninstall -g ultimate-brain, then npm install -g renamed-brain-trial ⏎ added 7 packages in 2s | 0.24.0 | brain → ultimate-brain, ultimate-brain → ultimate-brain | ultimate-brain |

**npm killed during `npm install -g --force renamed-brain-trial`,** after 422, 845, 1056, 1267, 1373, 1478, 1584, 1689, 1795, 1900, 2006, 2112 ms. What `brain --version` said next: 0.24.0 (killed at 422, 845, 1056, 1267, 1373, 1478, 1584, 1689, 1795, 1900, 2006, 2112 ms). npm had already finished at: none. The same command again gave 0.25.0 in 12 of 12.

## What happens to a brain

| What | Command or file | Result |
|---|---|---|
| Before the move: the schedule's entry starts | `<temp>/program/prefix/bin/brain run-due --brain <temp>/program/brain` | exit 0: Nothing due. |
| Halfway, with no package: a commit in the brain | `git commit` | the commit is stopped: The brain's secret scan couldn't run, so it stopped this commit: the brain command isn't on PATH here. ⏎ Fix it: commit from a terminal where brain --version works, or add the folder brain is in to this app's PATH. Then commit again. ⏎ Or pass this one commit unchecked: run git config brain.secretScan pass-once in the brain's folder, then commit again. The pass is recorded in .git/ultimate-brain-scan-passes.log. |
| Halfway: the schedule's entry | `<temp>/program/prefix/bin/brain run-due --brain <temp>/program/brain` | exit 127: no such program |
| After the move: the entry's file | `<temp>/program/home/launch-agents/eu.ultimate-brain.brain-56569c2c.run-due.plist` | the same bytes |
| After the move: the schedule's entry | `<temp>/program/prefix/bin/brain run-due --brain <temp>/program/brain` | exit 0: Nothing due. |
| After the move: where a saved token is looked for | `tokenItem, notionTokenItem` | the same service, account and target |
| After the move, before brain upgrade: a commit | `git commit` | the commit is made |
| After the move, before brain upgrade: a command | `brain index` | SKILLS_INCOMPATIBLE: This brain's skills (ultimate-brain-skills 1.20.0) need ultimate-brain >=0.24.0-0 &lt;0.25.0; this CLI is 0.25.0. Run brain upgrade to install the skills this CLI ships, or keep these skills with npm install -g renamed-brain-trial@0.24.0. |
| The line that message gives, with only the package's name changed | `npm install -g renamed-brain-trial@0.24.0` | exit 1: npm error code ETARGET ⏎ npm error notarget No matching version found for renamed-brain-trial@0.24.0. ⏎ npm error notarget In most cases you or one of your dependencies are requesting ⏎ npm error notarget a package version that doesn't exist. |
| brain upgrade, when the new program doesn't know the old hook's text | `brain upgrade (0.25.0)` | ok; the hook names the old package; PUSH_SKIPPED: Git branch has no upstream; commit was not pushed.; SECRET_SCAN_NOT_INSTALLED: The brain's secret scan hook was changed in this clone, so it was left as it is: .git/hooks/pre-commit. To get this version's hook, delete that file and run brain upgrade. |
| brain upgrade, when it does | `brain upgrade (0.25.1)` | ok; the hook names the new package; PUSH_SKIPPED |
| After brain upgrade: the program finds the entry | `brain schedule list` | eu.ultimate-brain.brain-56569c2c.run-due, as the brain's settings say |
| The rules in the brain | `AGENTS.md` | name the new package; the user's own line is kept |
| The whole move again | `both npm commands, brain upgrade` | ok; 0 files changed |
| After it all: the entry's file, and what it starts | `<temp>/program/prefix/bin/brain run-due --brain <temp>/program/brain` | the same bytes; exit 0: Nothing due. |
| The extension: what the app would call each one | `manifest.json` | local.mcpb.sentina.ultimate-brain; local.mcpb.sentina.renamed-brain-trial |
| The old extension, on the brain after the move | `tools/call list_current_work` | Ultimate Brain 0.24.0: SKILLS_INCOMPATIBLE: This brain needs Ultimate Brain >=0.25.0-0 &lt;0.26.0; this Claude Desktop extension is 0.24.0. Install the extension of version 0.25.1: https://github.com/superuser-pal/ultimate-brain/releases/tag/v0.25.1 |
| The new extension | `tools/call list_current_work` | Ultimate Brain 0.25.1: answers |
| Another computer still on the old package, with this brain | `brain index` | SKILLS_INCOMPATIBLE: This brain's skills (ultimate-brain-skills 1.21.0) need ultimate-brain >=0.25.0-0 &lt;0.26.0; this CLI is 0.24.0. Install the version that pinned them: npm install -g ultimate-brain@0.25.1. |
| The line that message gives | `npm install -g ultimate-brain@0.25.1` | exit 1: npm error code ETARGET ⏎ npm error notarget No matching version found for ultimate-brain@0.25.1. ⏎ npm error notarget In most cases you or one of your dependencies are requesting ⏎ npm error notarget a package version that doesn't exist. |
| The same computer: what the hook runs before a commit | `brain secrets scan` | exit 0: nothing found |
| The old package's last version, which says where to go | `npm install -g ultimate-brain@latest` | exit 0: removed 6 packages, and changed 1 package in 823ms |
| With it: a command | `brain index` | exit 3: ultimate-brain has a new name: renamed-brain-trial. Your brain, settings and schedule stay as they are. Run these, one at a time: npm uninstall -g ultimate-brain, then npm install -g renamed-brain-trial, then brain upgrade. |
| With it: a command an agent runs | `brain index --json` | PACKAGE_MOVED: ultimate-brain has a new name: renamed-brain-trial. Your brain, settings and schedule stay as they are. Run these, one at a time: npm uninstall -g ultimate-brain, then npm install -g renamed-brain-trial, then brain upgrade. |
| With it: a scheduled run | `brain run-due` | exit 3: ultimate-brain has a new name: renamed-brain-trial. Your brain, settings and schedule stay as they are. Run these, one at a time: npm uninstall -g ultimate-brain, then npm install -g renamed-brain-trial, then brain upgrade. |
| With it: a commit in the brain | `git commit` | exit 1: ultimate-brain has a new name: renamed-brain-trial. Your brain, settings and schedule stay as they are. Run these, one at a time: npm uninstall -g ultimate-brain, then npm install -g renamed-brain-trial, then brain upgrade. ⏎ The brain's secret scan couldn't run, so it stopped this commit: brain secrets scan failed with exit 3. ⏎ Fix it: run npm install -g renamed-brain-trial, then brain upgrade. Then commit again. ⏎ Or pass this one commit unchecked: run git config brain.secretScan pass-once in the brain's folder, then commit again. The pass is recorded in .git/ultimate-brain-scan-passes.log. |
| The repair on that computer | `npm uninstall -g ultimate-brain, npm install -g renamed-brain-trial, brain upgrade` | upgrade: ok, 0 files changed; brain index: ok |
| The way back: undo the upgrade commits, uninstall the new one, install the old one | `brain index` | git revert exit 0; ok; the hook names the new package; the commit is made |
| The way back: the schedule's entry | `<temp>/program/prefix/bin/brain run-due --brain <temp>/program/brain` | the same bytes; exit 0: Nothing due. |
