# The repository's page on GitHub

What the page needs besides the [README](../README.md), ready to paste (0163 §2, 0188 §6 and §15). The author sets it (U-58). It is in English only; the README is in English and in [Spanish](es/README.md).

## The page's settings

| Field | Text |
|---|---|
| Description | Sentina PCS is your personal context system. It keeps what you know in your brain: a folder on your computer that you ask in Claude or ChatGPT and see in Notion. |
| Homepage | https://sentina.net |
| Topics | `personal-context` `second-brain` `personal-knowledge-management` `knowledge-base` `notion` `markdown` `claude` `claude-code` `chatgpt` `codex` `ai-agents` |

- **Where:** on the repository's page, the gear beside **About**. The image is in **Settings** › **General** › **Social preview**.
- **Before setting the homepage,** open the address and check that it leads to the README's [Start here](../README.md#start-here).
- **GitHub's rules for topics** ([read on 2026-12-27](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/classifying-your-repository-with-topics)): at most 20, each with lowercase letters, numbers and hyphens, up to 50 characters.

## The social image

What someone sees when the link is shared. PNG, JPG or GIF, under 1 MB, 1280 by 640 pixels ([GitHub](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview), read on 2026-12-27). Its text, and nothing else:

```text
Sentina PCS
Your personal context system

When does the client need the final plan?
By 8 May. It's in Launch plan.docx.
```

## The release page's opening

It opens the page of each finished version from 0.25.0 to 1.0.0 ([spec/product-name.md](../spec/product-name.md) §6.3), with the version's own section of `CHANGELOG.md` below it. A candidate's page doesn't have it.

````md
Sentina PCS (formerly Ultimate Brain) is your personal context system. It keeps what you know in your brain.

**New here?** [Start here](https://github.com/superuser-pal/sentina-pcs#start-here).

**Already have a brain, from 0.25.0 or later?** Say "upgrade my brain" to your agent.

**From an earlier version?** The package has a new name. In a terminal, in your brain's folder, run these one at a time:

```sh
npm uninstall -g ultimate-brain
npm install -g sentina-pcs
brain upgrade --brain .
```

Your brain, its settings and its schedule stay as they are.
````

## The places left in the README

Each is a line `<!-- place: name -->` in both READMEs, which the page doesn't show. Whoever has the piece puts it there, takes the line out in both languages, and takes its row out of this table.

Every picture and the demo hold **invented data only**: the brain of Sam Rivera and the Harbor Lane renovation from setup's own examples, a computer's account with a made-up name, and no real email, client, Notion address or file on screen. The README in Spanish gets its own, with the app and the brain in Spanish. Each picture has a text that says what it shows, for a person who can't see it. The pictures go in `docs/images/`, as `<place>-en.png` and `<place>-es.png`.

| Place | What goes there | Who |
|---|---|---|
| `demo` | 30 to 45 seconds: someone tells their work in the chat, the map appears in Notion, and a question gets its answer with its source. The file is kept outside this repository (0107) and linked | U-57 |
| `free-plan-measure` | How much of Notion's Free plan the template and setup used, as measured, and no more | CC-738 |
| `time` | How long the three steps and the six of setup took, on each system | CC-738 |
| `folder-mac` | The Claude app on a Mac, in Code, with the empty folder `Brain` open and nothing written yet | CC-738 |
| `folder-windows` | The same on Windows | CC-738 |
| `no-password` | "Our install asks for no password." That sentence and nothing wider, and only if the run showed it on both systems | CC-738 |
| `allow-mac` | The app asking to allow the install, with the button to choose in sight, on a Mac. Left out if the app asked nothing | CC-738 |
| `allow-windows` | The same on Windows | CC-738 |
| `first-answer` | An answer in the chat with the name of its file, and "What your brain knows" in Notion beside it | CC-738 |

**If the ChatGPT app fails in a way we can't fix** (0188 §5), the README's opening, "What you need", step 1 and "What happens to your data", and the description above, stop naming it.

## How many people reached their first answer

Success is a brain that reaches its first answer, counted only from the setup reports people agree to send (0163 §2). Each is a public issue whose text holds the report's first line, "Sentina PCS setup report", and its last step, "an answer you use", says `done`:

```sh
gh issue list --state all --limit 1000 --json author,body --jq '[.[] | select(.body | split("\n") | any(test("^Sentina PCS setup report")) and any(test("^6 an answer you use: (failed.*, then )?done"))) | .author.login] | unique | length'
```

- **No label is used:** GitHub drops the one a person without write access sets ([read on 2026-12-28](https://docs.github.com/en/rest/issues/issues#create-an-issue)).
- **It counts people, not reports:** someone who sends two counts once.
- **It is the least there can be.** Whoever says no to the report isn't in it, and nothing else is sent. A report from before 0.25.0 has no such line.
- **Beside it,** the number of people who sent any setup report (the same line without ` and any(…)`), so that the two are read together. Stars and the waitlist come second.
