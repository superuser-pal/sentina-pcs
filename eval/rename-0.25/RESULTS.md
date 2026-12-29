# The move between two npm packages: what was found

CC-619, on macOS, 2026-12-27, from commit `d3fe841c`. The outputs: [npm 11.17.0](runs/darwin-npm-11.md) and [npm 10.9.11](runs/darwin-npm-10.md), both on Node 26.5.0, with the same results. **Two things were not tried here: the move on Windows, and the extension in the real app** ([how](README.md)). On 2026-12-28, with the author's yes, both became conditions of CC-620: it can't merge before CI's package test makes the move on Windows and the author has installed the renamed extension by hand on macOS and Windows (U-66). On 2026-12-29 the author took the second one out: it is seen when they update their own Claude Desktop to 0.25.0. The rules that follow from this are in [spec/product-name.md](../../spec/product-name.md).

## The order that works

`npm uninstall -g ultimate-brain`, then `npm install -g <new>`, then `brain upgrade`. The same brain, settings, schedule and token names go on working, and doing it all again changes nothing.

| Order | Result |
|---|---|
| Install the new one over the old one | npm refuses (`EEXIST`); the old one goes on working. npm itself suggests `--force` |
| **Uninstall the old one, install the new one** | **Works.** Between the two there is no `brain` command |
| `--force` the new one, then uninstall the old one | `brain` disappears, with exit 0, although the new package is installed. Installing the new one again repairs it |
| `--force` the new one, keep both | Works, until somebody installs the old package again: it takes `brain` back without a word |
| Go back: old over new | `EEXIST`. Uninstalling the new one first works |

## Stopped halfway

- After the uninstall, with no network: no `brain` command. A scheduled run fails (exit 127), and a commit in the brain is stopped with the hook's message, which says how to go on. The same install command repairs it later.
- npm killed during a forced install, at 12 moments on each npm (20 of the 24 before npm had finished): `brain` always worked, as the old version or, once npm had finished, the new one, and the same command again always finished. No kill landed in the short time in which npm changes the command, so that case isn't proved.

## What breaks if only the name is replaced

1. **The program,** if `package.json` is renamed and `src/lib/skills.ts` isn't: it doesn't find its own package.
2. **The hook is never updated.** The upgrade compares the hook with the texts it knows. If the last old text isn't in `EARLIER_HOOKS`, it takes the hook for the user's own.
3. **The line for going back.** `npm install -g <new>@0.24.0` names a version that doesn't exist (`ETARGET`).
4. **A second computer.** Its old program says `npm install -g ultimate-brain@<version that upgraded the brain>`. Released programs can't be changed. That version exists only if it is 0.25.0, the old package's last one; for a later one npm stops with `ETARGET`.
5. **The Claude Desktop extension** becomes a second one, without the brain's folder.

## The old package's last version

It only says where to go (the author's choice of 2026-12-27). Tried with a made-up message:

- `npm install -g ultimate-brain@latest` and `npm update -g` both bring it. The program is gone from that moment, and every command gives the message, with exit 3.
- A commit in the brain is stopped, with the message first. A scheduled run does nothing and writes the message in its log.
- With it installed, `npm install -g <new>` still stops with `EEXIST`. Uninstalling first works.
- **The repair:** `npm uninstall -g ultimate-brain`, `npm install -g <new>`, `brain upgrade`. On a second computer the upgrade changed no file, and commands worked again.

Tried first, and not chosen: a last version that depends on the new package and starts it. `npm install -g ultimate-brain@latest` then gave a program that works, with no moment without one. It would need a new version at each release. Its output is in commit `9a433535`.

## What doesn't break

- The schedule's entry isn't written again. It calls `<npm's folder>/bin/brain`, which both packages give. No job was loaded: the trial ran the entry's command by hand.
- The saved token is looked for under the same names. No token was saved or read.
- The product's rules in the brain name the new package after `brain upgrade`, and a line the user wrote about Ultimate Brain is left alone.
- Going back works: undo the upgrade's commits, uninstall the new one, install the old one. The hook keeps the new package's text and still works.

## Claude Desktop

Read in the app's own code, version 20.3155.1 for macOS, and not tried:

- An extension's id is `local.mcpb.<author's name>.<name>`, from the manifest. Ours is built from `package.json`, so a renamed package has another id.
- With the same id the app removes the old version and keeps its settings and whether it is on. With another id it adds a second extension. The brain's folder is required, so the second one isn't turned on.
- `display_name` and `version` take no part in it.

Claude's documentation says none of this. It calls `name` "Machine-readable name (used for CLI, APIs)" ([MANIFEST.md](https://github.com/modelcontextprotocol/mcpb/blob/main/MANIFEST.md)), and says "For privately distributed extensions, users will need to install updated .mcpb files manually" ([help article](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop)). A later version of the app could change it.

An old extension on an upgraded brain answers SKILLS_INCOMPATIBLE with a link to the release.
