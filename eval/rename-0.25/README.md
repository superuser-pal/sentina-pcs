# The move between two npm packages, tried

CC-619's trial for [spec/product-name.md](../../spec/product-name.md). What was found: [RESULTS.md](RESULTS.md). Every place the old name is in: [INVENTORY.md](INVENTORY.md).

**It has done its work.** The move that was built (CC-620) is tried by `scripts/package-move.mjs`, on Linux, macOS and Windows at each push, as part of `npm run test:package`. It starts from `ultimate-brain` 0.24.0 as npm has it.

## Run it

These scripts make both packages from the checkout, as it was before the rename. So run them on a commit from before CC-620, such as `d3fe841c`.


```
npm ci
npm run build
node eval/rename-0.25/move.mjs --out eval/rename-0.25/runs/<system>-npm-<version>.md
```

It takes about a minute. It needs the network once, for the packages the product depends on. `--npm <npm-cli.js>` uses another version of npm, and `--keep` leaves the temporary folder.

The two packages are made from this checkout: `ultimate-brain`, and `renamed-brain-trial` for the new one, whatever its name will be. A registry on this computer gives them to npm. Nothing is published. The npm folder, the home folder, the brain, its remote and the folder for scheduled jobs are all in a temporary folder. No job is loaded, and the real settings, tokens, npm folder and Claude Desktop aren't touched.

## Windows

Never run by hand: CC-620 tries the move on Windows in CI instead, before it merges, and `scripts/package-move.mjs` now covers the first three points below, but for the forced install, which no text gives. On a Windows computer with Git and Node 22.6 or later, in Windows PowerShell 5.1, one line at a time:

```
git clone https://github.com/superuser-pal/ultimate-brain
cd ultimate-brain
npm ci
npm run build
node eval/rename-0.25/move.mjs --out eval/rename-0.25/runs/win32-npm-11.md
```

It is the same script, and until it runs there, a part of it that is only for Windows can still be wrong. It uses `brain.cmd` and writes no task into the Task Scheduler. Look at these in its output:

1. Group 1: npm refuses with `EEXIST`, or replaces the three files of the command (`brain`, `brain.cmd`, `brain.ps1`).
2. Group 3: whether the `brain` command is lost, as on macOS.
3. The kills: whether a half-written `brain.cmd` is left, and whether the same command repairs it.
4. A locked file: npm can't replace a program that is running. Close Claude Desktop and any `brain` command first; then try once with one open, by hand.

## The extension, by hand

Not needed before CC-620 merges: on 2026-12-29 the author decided to see it when updating their own Claude Desktop to 0.25.0 (U-66). These are the full steps, for whoever wants to try it apart: on a computer or a user account of its own, with a made-up brain. Write down the version of Claude Desktop.

1. **Make three files.** The first is the old extension: `ultimate-brain-0.24.0.mcpb`, from the 0.24.0 release. The third is the new one: `npm run build`, then `node scripts/build-extension.mjs`. The second is only to see the difference: the third with another `name` in its `manifest.json`.
2. **Install the old one:** Settings → Extensions, or open the file. Choose the brain's folder, turn it on, and set one tool to "Always allow".
3. **Install the third.** Expected: one extension, with the new name; the folder is kept, it is on, and the tool's permission is kept. Ask a question that uses the brain.
4. **Install the second.** Expected: two extensions; the new one asks for the folder and is off.
5. **Look in the app's data folder,** `Claude Extensions` and `Claude Extensions Settings`: one folder and one settings file for each extension.
6. **Remove both,** and look whether anything is left.

If step 3 doesn't keep the folder, `docs/setup.md` needs the steps for choosing it again, and spec/product-name.md §7 changes.
