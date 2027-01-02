Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.57 `brain notion token`: your Notion token, in the secure store (0.22.0, CC-647; 0.26.0, CC-803)

```text
brain notion token set [--window]
brain notion token remove [--json]
```

**Decisions:** [0169](../../decisions/0169-the-brain-s-program-reads-and-writes-notion-properties-with-your-own-token.md) (the program reads Notion and writes its properties with your own token, kept in the secure store; the workspace's owner sets it up, anyone else keeps today's path); [0137](../../decisions/0137-scheduled-runs-sign-in-from-the-secure-store-and-nothing-wakes-the-computer.md) §1 as amended by 0169 (the store, its second secret); [0160](../../decisions/0160-the-command-that-saves-the-scheduled-sign-in-checks-it-first.md) (a token is checked before it replaces the one in use); [0015](../../decisions/0015-notion-access-via-mcp.md) as amended (page bodies and every judgement stay with the agent); [0104](../../decisions/0104-product-design-principles.md) §4 and §7; [0199](../../decisions/0199-the-notion-token-is-a-setup-step-and-the-program-writes-what-the-agent-retypes.md) §1 and §2 (a step of setup, a password window, and a personal access token for someone who isn't the owner).

**Two kinds of token** pass the same checks and are stored in the same way. Their names are those of Notion's own pages, read on 2026-12-31:
- **The API token of an [internal connection](https://developers.notion.com/guides/connections-and-tokens/internal-connections)** (before, an "internal integration" and its "Internal Integration Secret"). The workspace's owner makes it and adds the connection to the brain's **top page**, so it reaches that page and what is under it, and nothing else.
- **A [personal access token](https://developers.notion.com/guides/connections-and-tokens/personal-access-tokens)** (0.26.0), for someone who doesn't own the workspace. It reaches everything its creator can see, needs no page shared with it, and lasts one year at most. **Nobody has tried one with the program's calls yet,** and Notion's page gives no beginning for it. `ntn_` is an example on Notion's [page on keeping tokens safe](https://developers.notion.com/guides/authorization/credential-security), so a token isn't refused for another beginning.

Nothing in the brain records which kind it is, and one that Notion refuses can't be asked, so the messages name both.

**The top page** is Brain Data's topmost parent page: "Sentina PCS" in a fresh duplicate, or "Ultimate Brain" in one from before 0.25.0, "Segundo Cerebro" if its template was the Spanish one ([setup.md](../setup.md) §6.4). The brain's program uses the token for its own reads and writes. It is the product's second secret, and §3.10's rules hold for it word for word: one item per brain on each computer, never in a file, in the brain, in `brain.json`, in a log, in `_runs/`, on a command line or in any output; the brain holds its name only; the agent sees a name and a state.

A brain with no token is on **today's path** (0015 as amended): the program calls nothing. What the agent can do then depends on its own connection (0199, Context). With the local connection's tools (`API-…`) it reads and writes Notion by hand, as before 0.22.0. On Notion's hosted connection it can't read a database whole, so little comes in or goes out. The program can't tell which one the agent has, so its messages say what **the program** couldn't do, name what each connection can do, and never promise that the agent does it (§5.57.7).

#### 5.57.1 The item, and its name in the brain

The store, the commands that write, read and delete, and the locked and missing cases are §5.21.8's table, with this item:

| | macOS | Windows |
|---|---|---|
| In use | service `eu.ultimate-brain.notion-token`, account `<folder>-<hash>`, label `Ultimate Brain: your Notion token` | target `eu.ultimate-brain/notion-token/<folder>-<hash>`, comment `Ultimate Brain: your Notion token` |
| Being checked | service `eu.ultimate-brain.notion-token.new`, label `Ultimate Brain: your Notion token (being checked)` | target `eu.ultimate-brain/notion-token.new/<folder>-<hash>` |

**Its name in the brain** is `notion.token`, the constant `"notion-token"` (schema §12), written by `set` once the token is saved and removed by `remove`. It says every computer that the brain expects a token, so a computer without one is told (§5.57.5); it is never the token.

#### 5.57.2 `token set`

The user gives the token in one of two ways, and never to the agent:
- **`--window`** (0.26.0): the system's own password window, which the agent's command opens (§5.57.2.1). It is what setup uses ([setup.md](../setup.md) §17).
- **Without it, in a terminal of the user's own:** `brain notion token set --brain <brain folder>`, and the paste when asked. The steps below are this way's; the window's differ only where §5.57.2.1 says.

1. **Before anything is asked:** `UB_TEST_NOTION_API` must be unset (`NOTION_TEST_API_SET`, exit 2: `brain notion token set doesn't run while UB_TEST_NOTION_API is set: a token is checked only with Notion itself, never sent to a test address. Unset it and run the command again.`; 0.22.0, from #777's review); `notion.databases` must hold at least one id (`USAGE`: `Connect the brain to Notion first: say "connect the brain to Notion".`); the system must have a store (`SECRET_STORE_UNAVAILABLE`, as §5.21.8); without `--window`, standard input and output must be a terminal (`NOT_A_TERMINAL`: `Run brain notion token set in a terminal of your own, not through an agent: you paste the token there, and it never passes through the session. An agent runs it with --window, which asks you in a password window`). Nothing is written.
2. **What to paste**, on standard error before the system's own prompt. On macOS:

   ```text
   Paste your Notion token: the API token of the connection you added to your brain's top page, or your personal access token. Most start with ntn_. It is not your computer's password.
   macOS asks for it twice and calls it a password: first "password data for new item", then "retype password for new item".
   Nothing shows while you paste. Paste it and press Enter, then paste it again and press Enter.
   ```

   and on Windows:

   ```text
   Paste your Notion token: the API token of the connection you added to your brain's top page, or your personal access token. Most start with ntn_. It is not your computer's password.
   Windows asks for it once: "Paste your Notion token".
   Only asterisks show while you paste. Paste it and press Enter.
   ```

3. **The prompt writes the item being checked,** never the one in use, on both systems: on macOS `security add-generic-password -U … -w` as §5.21.8; on Windows the prompt's script (`Read-Host -AsSecureString`) checks the shape (step 4) before `CredWriteW` writes the target being checked, and ends with an exit code that names the reason.
4. **The shape.** The value, without the spaces around it, is refused for the first of these reasons that holds, the same list on both systems:

   | `reason` | Refused |
   |---|---|
   | `empty` | nothing was pasted |
   | `characters` | a space, a line break, or a character no access token has (anything but letters, digits and `._~+/=-`); or hexadecimal digits only, which is how `security` prints a value that isn't plain text |
   | `not-notion` | another service's key, by its beginning: `sk-`, `ghp_`, `gho_`, `github_pat_` or `xox…-` |
   | `too-short` | fewer than 40 characters, a computer's password included, so it is never sent |

   **An unknown beginning isn't refused** (0.26.0): Notion gives none for a personal access token, so its own answer decides (step 5). The secret scan (§5.45.1) still knows only `ntn_` and `secret_`.

5. **Notion is asked, once** (the only network calls the command makes). The CLI reads the item being checked into memory (`find-generic-password -w` on macOS, `CredReadW` on Windows), and reads each database id in `notion.databases`, each id once, in the keys' order, with `GET /v1/databases/<id>` (§5.57.4), stopping at a `401` or at the first that can't be answered (the last row below). The value is never an argument of a process and never printed, logged or put in an error.

   | Notion answers | Then |
   |---|---|
   | `200` for every database | the token reaches the brain's top page: step 6 |
   | `401` | `refused-by-notion`: Notion doesn't accept this token |
   | `403`, `404` or another `4xx` for a database | `top-page-not-shared`, `details.unreached` the keys of every database not reached, since every one is read |
   | `429`, `5xx`, no answer within 10 seconds, or no network | `NOTION_UNREACHABLE` (exit 3): `Notion couldn't be reached to check the token, so it wasn't saved, and a token you saved before is still the one in use. Run brain notion token set again in a moment.` |

6. **Saved.** The checked value is written to the item in use (macOS: `add-generic-password -U` through `security -i`, the command on its standard input, as §5.21.8; Windows: `CredWriteW` from a script that reads the value on its standard input), read back, and the item being checked is deleted, also after a refusal or a failure. "Saved" needs the read-back to equal the value. Then `notion.token` is written `"notion-token"`, and a refusal record (§5.57.5) is deleted. `data` = `{ "name": "notion-token", "state": "saved", "databases": <n read> }`, never the value. Human: `Saved. On this computer, the brain's own program now reads and updates your Notion with it.`
7. **Refused** (steps 4 and 5) → `INPUT_INVALID`, exit 4, `details` `{ "reason" }` (with `unreached` for `top-page-not-shared`), never the value, its length or a part of it. The item in use and `notion.token` stay as they were, so a token saved before keeps working, and the message says so. `top-page-not-shared` names the page: `That token can't open your brain's top page in Notion, the page Brain Data is in ("Sentina PCS" in a fresh duplicate, or "Ultimate Brain" in one from before 0.25.0): it couldn't read <n> of your brain's databases. With a connection's token: in Notion, open that page, choose ••• › Connections › Add connection, and add yours. With a personal access token: your own Notion account must be able to open that page. Then run brain notion token set again. Nothing was saved, and a token you saved before is still the one in use.`
8. **Failures of the store** are §5.21.8's: `SECRET_STORE_UNAVAILABLE`, exit 3, nothing in use changed; a read-back that doesn't hold the value says it isn't known which token is in use and to run the command again; a copy being checked that can't be deleted is the warning `SIGN_IN_COPY_LEFT`, which names the item, and the next `set` or `remove` deletes it.

Running `set` again **replaces** the token, only once the new one passed: that is how a token that stopped working, or one moved from the agent's own connection, is put in.

##### 5.57.2.1 `--window` (0.26.0, CC-803)

**The window** is the system's own: AppleScript's `display dialog … with hidden answer` through `/usr/bin/osascript` on macOS; [`PromptForCredential`](https://learn.microsoft.com/en-us/dotnet/api/system.management.automation.host.pshostuserinterface.promptforcredential) of Windows PowerShell 5.1 on Windows, the window of `Get-Credential` with a title of ours. Its title is `Sentina PCS: your brain's Notion token`. It says that it isn't asking for the computer's password, what to paste, where the token goes, and that it closes by itself. On Windows it also has a name field, already filled in with `notion`.

**The value** goes from that process to the command through a pipe, in memory, and from there to Notion's check and the store. It is written to no item before Notion accepted it, so there is no copy being checked; one that a terminal's `set` left behind is deleted once the new token is saved. The value is in no argument, output, error, log or file. What was typed and refused is dropped, and its message never holds it.

**Windows PowerShell is started without `PSModulePath`,** here, for the secure store and for the scheduled task. An app started from PowerShell 7 hands its own on, and then Windows PowerShell's own commands may not load ([about_PSModulePath](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_psmodulepath)).

**Before it opens,** step 1's checks are made, except the terminal's. It never opens:
- in a scheduled run: `NOT_IN_A_JOB` (cli.md §4.2), before anything else;
- in an app's sandbox (`CODEX_SANDBOX` or `CODEX_SANDBOX_NETWORK_DISABLED` is set), where no window can open and Notion can't be reached;
- in a session from another computer (`SSH_CONNECTION` or `SSH_TTY` is set), where nobody would see it.

**It waits 90 seconds,** then closes by itself, since an agent's app may stop a command at two minutes. The user copies the token first.

| The window | The command |
|---|---|
| a token that passes steps 4 and 5 | saved as step 6, exit 0 |
| something else, an empty text included | refused as step 7 |
| was closed | exit 1, `data` `{ "name", "state": "not-saved", "reason": "closed", "says" }` |
| closed by itself | the same, `reason` `no-answer`; a text typed and not confirmed is dropped |
| the command was told to stop (`SIGTERM`, `SIGINT`, `SIGHUP`) at the window or during the check | the same, `reason` `stopped`, and the window closes. A stop that comes once the save began lets it finish |
| couldn't open | `WINDOW_NOT_OPENED`, exit 3, `details` `{ "reason": "sandbox" \| "remote" \| "system", "error" }`, `error` the system's number or `null` |

In every row but the first, the token in use and `brain.json` stay as they were. **A command killed by force** answers nothing and saves nothing it hadn't begun to save: on Windows its window closes with it; on macOS the window may stay until its 90 seconds end, and what is typed there goes nowhere. So with no answer the skill reads `brain status` for a first token. For a token that replaces another, `status` says `saved` for the old one too, so the skill says that it doesn't know and offers the window again. Killed between the store's write and `brain.json`'s, the token is in the store and the brain doesn't name it, so nothing uses it: the next `set` replaces it and `remove` deletes it.

**Where the window was seen** (0199, Evidence, by a trial with a made-up word): on a Mac, from the Claude desktop app, from Claude Code and Codex in a terminal app, and in the ChatGPT desktop app outside its sandbox. **On Windows nobody has seen it open yet:** the program tries it there, and every text gives the terminal's command beside it.

#### 5.57.3 `token remove`

Deletes this computer's item (and a copy being checked that a stopped `set` left), removes `notion.token` and the refusal record. `data` = `{ "name": "notion-token", "removed": true | false }`, `false` when this computer had none. The brain is then on today's path on every computer: the program no longer reads or updates Notion.

**Each table read when asked is turned off with it** (0.26.0, CC-814; capture-and-review §14.11.3). Your yes was for the program, and with no token the agent's own connection would read the table, which can open more. So in the same write of `brain.json` that takes `notion.token` out, the switch `database:<name>` of every Notion table in state `reference` that was on becomes `off`. The table stays connected with its fields, `database read` gives `SWITCH_OFF`, and the agent asks the yes question again, with who reads it now, before it turns the table on. `data` then also has `tables_off` (their names) and `says`, which names the tables and why, for the agent to give as it is; both are absent when none was on. A table that was on before the token came is turned off too: the brain doesn't keep which way a yes was for. A table that brings in marked rows (`source`) keeps its switch, and so does every table when `brain.json` had no token's name. `set`, which puts a token in place of another, changes no table.

A store that refuses the delete → `SECRET_STORE_UNAVAILABLE`, nothing changes. `brain schedule remove --here` (§5.21) leaves this item: it isn't the schedule's.

#### 5.57.4 How another command reads the token

**One function**, `notionAccess(root, config, store)` in `src/lib/notion-access.ts` (re-exported by `src/lib/notion-token.ts`; its own module imports no network module, so `brain run-due` can ask it which path a Codex job would take, §5.21.3 step 6, CC-552), is the only reader of the item besides `set`'s check. Every command that calls Notion takes its token from it, at the moment of use, and from nowhere else (no environment variable, no file, no argument):

```ts
type NotionAccess =
  | { path: "program"; token: string; base: string }
  | { path: "agent"; reason: "not-set" | "no-store" | "missing" | "unreadable" | "refused"; says: string };
```

- `program` when `notion.token` is set, the store holds the item and it can be read, and no refusal record stands. `base` is `https://api.notion.com/v1`. (With the test API, below, always `program`.)
- `agent` otherwise, with the reason and one sentence for the run to say: `not-set` (no `notion.token`: today's path, and `says` is empty, since nothing is wrong), `no-store` (a system with no store), `missing` (the store answered that it has no item), `unreadable` (the store gave no answer about the item, from 0.26.0, or failed its read, a locked keychain included), `refused` (a refusal record stands). A command on `agent` makes no Notion call; the skill takes today's path and, unless the reason is `not-set`, says `says`: `The brain's program couldn't use Notion this time: <the reason in words>.`
- **The calls** go through `notionCall(root, access, method, path, body?)`, with `Authorization: Bearer <token>` (none with the test API) and `Notion-Version: 2026-03-11` (the guard's, eval/guard). A `401` answer writes the refusal record (§5.57.5) and stops the command with `NOTION_TOKEN_REFUSED` (exit 3) before any other call, so a refused token writes nothing; the run then takes today's path and says so. No other answer touches the record. It returns `{ status, headers, body }` for every other answer, `2xx` or not (`body` the parsed JSON, or `null`), and throws only when no answer came (no network, none within 10 seconds, or 50 for a call that sends or reads a page's text (the read since 0.26.0), or a redirect, which is never followed, so the token is sent only to `base`): `NOTION_UNREACHABLE`, `details` `{ method, path }`, since it isn't known whether the call reached Notion. It **never retries** and never waits: pacing, a `429`'s `retry-after` and every retry are the caller's, so a write is never sent twice without the caller deciding it (CC-592).
- **The test API.** `UB_TEST_NOTION_API`, when set, must be an `http://127.0.0.1:<port>/v1` address, as `eval/reference-brain/reset.mjs` takes it; any other value is refused, by `notionAccess`, `notion token set` and `status` alike, with `USAGE` (`UB_TEST_NOTION_API must be http://127.0.0.1:<port>/v1`), and nothing is called. Set to such an address, it is the end-to-end run's guard or a test's stand-in, which authenticates every call itself: `notionAccess` gives `{ path: "program", token: "", base: <that address> }` without reading the store or `notion.token`, `notionCall` sends no `Authorization` header, and `status`'s `notion_token.path` is `program`. So the CLI never holds the test space's real token in the end-to-end run (0118, 0137). `notion token set` refuses to run while it is set (§5.57.2 step 1), so a pasted token is never sent to a test address; its own tests reach their stand-in through the run environment's `notionApi`, which only code passes and no variable sets. Only `notionAccess` and `notionCall` take the test path, with no token. Unset, the store is the only source, and no token in it gives `agent`.
- The token is held only in the memory of the command that reads it, for the calls it makes, and never passed to another process.
- **The modules that open a connection.** `src/lib/notion-token.ts` is the only file of `src/` that calls Notion's API (0169 amends 0015's "the brain's program calls no service"), and from 0.25.0 `src/lib/notion-file.ts` downloads a file attached in Notion from the hosts of §5.50.12, without the token: every Notion call goes through `notionCall`, or `set`'s check, in that module, and no other file imports a network module or calls `fetch`. `brain run-due` (§5.21: it "makes no network call itself") still makes none: it imports none of these modules, directly or through what it imports. `run-due` reads the token's path through `src/lib/notion-access.ts` only, which reads the secure store and the refusal record and opens no connection. A test holds both.

#### 5.57.5 A token that stopped working, and `brain status`

**The refusal record** is `_runs/notion-token.json`, this computer's (gitignored, `_runs/` added to `.gitignore` as §5.15 step 1c): `{ "refused": "<UTC>", "status": 401 }`. It holds no token, no part of one and no Notion id. It is written by `notionCall` on a `401`, except for `brain notion save` and `compare`, which change no file of the brain (§5.61), and deleted by a `set` that passes and by `remove`. While it stands, `notionAccess` gives `agent` with `refused`, so each run takes today's path until the user fixes the token, and none sends the refused token again.

**`brain status`** gains `notion_token` (always present), offline and without reading the value:

```json
"notion_token": { "name": "notion-token", "state": "saved", "path": "program", "refused": null }
```

- `name` `"notion-token"` when `notion.token` is set, else `null`.
- `state`: the item's presence on this computer, as §5.21.8's presence check (`saved`, `missing`, from 0.26.0 `unreadable` when the store didn't answer, or `unavailable` with no store); `null` when `name` is `null`.
- `path`: `program` when `state` is `saved` and `refused` is `null`, or with the test API (§5.57.4), else `agent`. It is what `notionAccess` would give, short of the read itself.
- `refused`: the record's `refused`, or `null`.

**The warning `notion-token`** (§5.2's closed list) stands while `name` is set and `refused` is set, or `state` is `missing` or, from 0.26.0, `unreadable`:
- refused: `Notion stopped accepting the brain's token, so the brain's own program can't read or update your Notion. Your notes are safe on this computer. A personal access token runs out within a year, and then you need a new one. To fix it, say "set up my Notion token".`
- missing: `Your Notion token isn't saved on this computer, so here the brain's own program can't read or update your Notion. Your notes are safe. To add it, say "set up my Notion token".`
- unreadable: `This computer's password store didn't answer, so it isn't known whether your Notion token is there, and the brain's own program can't read or update your Notion for now. Your notes are safe. Unlock the store or restart your computer and try again, before you set up a new token.`

It is acknowledgeable (nothing on the computer is lost), about this computer: its fingerprint is of the key, the message's facts (`refused`, `missing` or `unreadable`, and the record's time) and the host name. Its words changed in 0.26.0, and the English ones are part of the fingerprint (cli/status.md §5.2), so an "I know" from before is asked for once more. It is withdrawn by a `set` that passes or by `remove`. A brain with no `notion.token` never has it.

**Language** (0.24.0, [language.md](../language.md)). What to paste, the refusals, the warnings, `says` and the results are in the brain's language. So is the item's label (or comment) in the store: the item is found by its service and account, or its target, so an item saved in one language is read, replaced and removed in the other. On macOS what `security` itself prints (`password data for new item`) is quoted as it prints it. `reason`, `name`, `state` and every command are the same in both. A Spanish label holds only ASCII characters, since it is an argument of the system's own command.

#### 5.57.6 Tests

On a stand-in Notion (a local HTTP server through `UB_TEST_NOTION_API`) and a stand-in store, never the real Notion and never a new token or connection (0118): a token is checked before it replaces the one in use, and a refused one leaves the earlier token and `brain.json` as they were; one that can't reach a database is refused with `top-page-not-shared`, the page named and the databases counted; `remove` leaves today's path (`notionAccess` gives `agent`, `not-set`); a `401` in a command gives one record, one `notion-token` warning however many times it happens, and no write sent; a brain without `notion.token` shows no warning and no setup step; a redirect is never followed and no request reaches where it points; `notion token set` refuses while `UB_TEST_NOTION_API` is set, asks nothing and calls nothing; `UB_TEST_NOTION_API` set to an address other than `127.0.0.1` is refused, and with it unset no token in the store gives `agent`; the token is in no output, file, record or log, and the secret scan finds one planted in a note; the macOS and Windows stores give the same outcome, with the Windows CI job.

**The window** (0.26.0, `tests/token-window.test.ts` and `tests/notion-token.test.ts`): no test opens one. With a stand-in for it: the value is in no output, argument or file, on both systems; every ending above, in both languages; no window in a job; a stop at the window, at the check and at the save. Through the real `osascript` and the real Windows PowerShell, with a stand-in for the dialog alone: each ending, the time running out, and the stop. The dialog's own script is compiled on macOS and parsed on Windows, where the test also looks for the method it calls. On Windows CI, the Credential Manager's round trip under a name only the test uses, for an item of each kind (missing, saved, removed), and the window closing with a command killed by force. **What no test shows:** that the window appears, on either system, and what a person does with it.

#### 5.57.7 With no token: what each connection does, and what you are told

(0.26.0, CC-805; [0199](../../decisions/0199-the-notion-token-is-a-setup-step-and-the-program-writes-what-the-agent-retypes.md) §4.) With `notion_token.path` `agent`, **the skill chooses by its own tools**, since the program can't see them:
- **With the local connection's tools** (named `API-…`) the agent reads and writes Notion by hand, as in 0.25.0, and nothing of this section is said.
- **With none named `API-…`** (Notion's hosted connection) it doesn't try: no pull, no snapshot of Notion, no publication, no brief, no week's row, no marked rows of a connected Notion database, no minutes on a meeting's page, no meeting file made a row, and no live read for a review of your work or a daily skill. What needs no whole read goes on: the drop folder, linked repos, files and text you give (a meeting file in a session, as a document, once you choose it; a scheduled run leaves it in the folder), a review of what the brain holds, the notes, and what 0199 says works there (setup's first publication, the tasks an input makes).

**One line for each request,** whatever it was going to do, in the brain's language. It says what wasn't done, that it needs a Notion token, and where the text is. It never says that nothing waits, that Notion is up to date, or that a later run will send it. It ends with the words "set up my Notion token" only when no no is recorded (`setup.recorded["notion-token"]` isn't `declined`). For a token that is `missing`, `unreadable` or `refused`, it gives that reason in place of "which this brain doesn't have", in a scheduled run's report and outcome line too. A scheduled run's line offers nothing, so it stays as it is after a no. brain-sync's `references/no-token.md` holds the lines.

**The sentences of the other skills** (CC-812) are true on that connection too: a page that shows a note kept on the computer isn't changed at "the next publish"; a capture put in the Inbox doesn't come in at "the next catch-up"; a changed document can't be put in the Inbox to check; what stayed in Notion can't be listed again. Setup's first publication, stopped halfway, goes on there (§5.14.4, `--first`).

**`no-token`** is what the skill gives the program in that case, in place of a read of Notion: `inputs list --notion-failed no-token` (§5.50) and `weekly snapshot --notion-failed no-token` ([weekly.md](weekly.md)). **The program checks its half:** unless `notionAccess` gives `agent`, `not-set`, it is refused (`USAGE`) and nothing is written. **The other half is the agent's word:** it gives `no-token` only when it has no `API-…` tool, so a run with the local connection stays as it was, and one that couldn't read Notion there still fails. For a token that is there and can't be used, both take `login`, which stays a failure.

**The outcome lines** of these runs, for each reason and in both languages, are in the same file; a test gives each one to `run-due`. A catch-up's says `nothing` when nothing else waited, never `incomplete`, which is the weekly review's word alone. It counts the meeting files left in the drop folder, which no list holds.

**A scheduled run** on that path is recorded by what the program finds, not by the run's word (schedule.md §5.21.1): when `no-token` was accepted in this run and the brain still has no token, the run has `notion` `no-token` beside its outcome. The Inbox and Meetings it couldn't read, and the week's row it couldn't publish, then don't make it fail. Every other failure does: a place that couldn't be read, an input left open, a failed step, a file outside its list, a missing report.
