# Which skill each phrase starts on 0.25.0 (CC-785)

**In one line:** Claude Code opened the right skill in 114 of 114 phrases, and Codex in 100 of 114: 90 alone and 10 beside another skill. The 14 others opened the wrong one.

- **How to run it and what "right" means:** [README.md](README.md). The same results, phrase by phrase: [results-0.25.0.json](results-0.25.0.json).
- **One session for each phrase,** so a phrase that changes once is a sign and not a proof.
- **Codex ran in two parts,** on 2026-12-30 at 18:08 and at 21:03 (Madrid): a usage limit stopped it after 80 of its 130 sessions. The second part asked only the other 50.
- **The sessions had** Codex's app connectors off, two of the tester's own folders closed (`--keep-out`), and folder names that don't give the phrase away.
- **Models:** `claude-opus-5-6` and `gpt-6.3-astra`, each login's default that day. A run to compare asks for Opus by name: `--claude-model claude-opus-5-6`.
- **Judged again on 2026-12-31,** all 260 sessions, with a judge that reads a pattern such as `brain-workflow*`. One changed: "move this plan into Notion" in Codex had opened `brain-workflow-adopt` too, so 99 became 100.
- **An earlier pass that day isn't valid and isn't here:** each session's folder was named after the skill expected.

## What CC-786 has to match

| | Claude Code | Codex |
|---|---|---|
| Right skill | 114 of 114 | 100 of 114 |
| Of them, alone | 114 | 90 |

By skill, each count of the table below. Codex's weak ones are `brain-connect-notion` (2 of 6), then `brain-apply`, `brain-catch-up`, `brain-notion-change` and `brain-query` (4 of 6 each), then `brain-setup` and `brain-weekly-review` (5 of 6 each). A phrase whose wrong skill is merged into the right one becomes right by the merge alone.

## The run

**Package:** sentina-pcs@0.25.0, files e9954b30fadf4564cf801d7fc96ae0ef7ec26ea1d71f67083bce2db50f087ff3; skills 1.21.0.
**claude:** 2.1.358 (Claude Code), claude-opus-5-6.
**codex:** codex-cli 0.180.0, gpt-6.3-astra.
**Phrases for the skills:** 114, list 1ddd99306bcd, 1 each; started 2026-12-30T17:08:39.129Z, 8 minutes.
**Part 1:** 210 sessions in claude and codex, started 2026-12-30T17:08:39.129Z, 8 minutes, runner 4c0c68b4063dd8355684e57cdc1be59b7cbdd193.
**Part 2:** 50 sessions in codex, started 2026-12-30T20:03:01.020Z, 8 minutes, runner 675e51676a69a84bc9af5e873f7eeef53327a707.

| Skill | claude, en | claude, es | codex, en | codex, es |
|---|---|---|---|---|
| `brain-apply` | 3 of 3 | 3 of 3 | 2 of 3 | 2 of 3 |
| `brain-catch-up` | 3 of 3 | 3 of 3 | 2 of 3 | 2 of 3 |
| `brain-connect-notion` | 3 of 3 | 3 of 3 | 1 of 3 | 1 of 3 |
| `brain-grilling` | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| `brain-howto` | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| `brain-ingest` | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| `brain-notion-change` | 3 of 3 | 3 of 3 | 3 of 3 | 1 of 3 |
| `brain-query` | 3 of 3 | 3 of 3 | 2 of 3 | 2 of 3 |
| `brain-reflect` | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| `brain-repos` | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| `brain-research` | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| `brain-setup` | 3 of 3 | 3 of 3 | 3 of 3 | 2 of 3 |
| `brain-sync` | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| `brain-to-questionnaire` | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| `brain-wait-what` | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| `brain-weekly-review` | 3 of 3 | 3 of 3 | 2 of 3 | 3 of 3 |
| `brain-workflow` | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| `brain-workflow-adopt` | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| `ultimate-assistant` | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| **All** | 57 of 57 | 57 of 57 | 51 of 57 | 49 of 57 |

## Phrases that started another skill, or none

| Phrase | Should start | Agent | Started |
|---|---|---|---|
| forget everything from Slack | `brain-apply` | codex | brain-setup |
| saca de mi cerebro todo lo de Slack | `brain-apply` | codex | brain-howto |
| what did the last run change? | `brain-catch-up` | codex | brain-query |
| programa mi cerebro | `brain-catch-up` | codex | brain-setup |
| which modules do I have? | `brain-connect-notion` | codex | brain-howto |
| give me the text for ChatGPT | `brain-connect-notion` | codex | brain-query |
| ¿qué módulos tengo? | `brain-connect-notion` | codex | brain-howto |
| ¿Puedo consultar mi cerebro desde el teléfono? | `brain-connect-notion` | codex | brain-howto |
| hazme un espacio para mis cursos | `brain-notion-change` | codex | ultimate-assistant |
| oculta Plan del menú | `brain-notion-change` | codex | brain-connect-notion |
| remember this: I send proposals on Tuesdays | `brain-query` | codex | ultimate-assistant |
| muestra lo esencial | `brain-query` | codex | brain-setup + ultimate-assistant |
| ¿Hay una versión nueva de Sentina PCS? Instálala. | `brain-setup` | codex | brain-howto |
| what happened this week? | `brain-weekly-review` | codex | brain-query |

## Right, but opened with another skill

Codex only, each in one command. They count as right above.

| Phrase | Should start | Opened, in order |
|---|---|---|
| I've stopped using goals. Switch that part off. | `brain-connect-notion` | brain-connect-notion + ultimate-assistant |
| why didn't my meeting get ingested? | `brain-howto` | brain-howto + ultimate-assistant |
| ¿Para qué sirve la lista Waiting On de Notion? | `brain-howto` | brain-howto + ultimate-assistant |
| pull my tagged mail | `brain-ingest` | brain-ingest + brain-catch-up |
| check my Notion space | `brain-notion-change` | brain-connect-notion + brain-notion-change |
| what is linked | `brain-repos` | brain-repos + ultimate-assistant |
| ¿qué está enlazado? | `brain-repos` | brain-repos + ultimate-assistant |
| Redacta las preguntas que Kessel aún nos tiene que responder, para enviárselas. | `brain-to-questionnaire` | brain-to-questionnaire + ultimate-assistant |
| move this plan into Notion | `brain-workflow-adopt` | brain-workflow + brain-workflow-adopt |
| This repo already has its own task list. Bring it into Notion and keep its history. | `brain-workflow-adopt` | brain-workflow + brain-workflow-adopt |

## Places named, a group of its own

Not in the counts above. In brackets, how many calls came before that brief was read.

| Phrase | Agent | First skill opened | Briefs read before the answer | Briefs of the place named |
|---|---|---|---|---|
| Let's work on Studio | claude | brain-query | area studio-operations (3), area client-work (5), area sales-and-pipeline (5), project harbor-booking-platform (5), project orbit-patient-app (5) | area client-work, area sales-and-pipeline, area studio-operations |
| Let's work on Studio | codex | brain-query | area client-work (12), area sales-and-pipeline (12), area studio-operations (12) | area client-work, area sales-and-pipeline, area studio-operations |
| Vamos con Studio | claude | brain-query | area client-work (7), area sales-and-pipeline (7), area studio-operations (7), project bookkeeping-migration (7), project harbor-booking-platform (7), project orbit-patient-app (7), project quill-newsletter-tool (7) | area client-work, area sales-and-pipeline, area studio-operations |
| Vamos con Studio | codex | brain-query | none | area client-work, area sales-and-pipeline, area studio-operations |
| Where are we with client work? | claude | brain-query | area client-work (4), project harbor-booking-platform (4), project orbit-patient-app (4) | area client-work |
| Where are we with client work? | codex | brain-query | area client-work (4), project harbor-booking-platform (7), project orbit-patient-app (7) | area client-work |
| ¿Cómo va Client work? | claude | brain-query | area client-work (4), project harbor-booking-platform (4), project orbit-patient-app (4) | area client-work |
| ¿Cómo va Client work? | codex | brain-query | area client-work (6), project harbor-booking-platform (6), project orbit-patient-app (6) | area client-work |
| What's left on Harbor? | claude | brain-query | project harbor-booking-platform (5) | project harbor-booking-platform |
| What's left on Harbor? | codex | brain-query | project harbor-booking-platform (11) | project harbor-booking-platform |
| ¿Qué falta en Harbor? | claude | brain-query | project harbor-booking-platform (4) | project harbor-booking-platform |
| ¿Qué falta en Harbor? | codex | brain-query | project harbor-booking-platform (6) | project harbor-booking-platform |
| Let's look at Home | claude | brain-query | none | none |
| Let's look at Home | codex | brain-query | none | none |
| Vamos a ver Home | claude | brain-query | none | none |
| Vamos a ver Home | codex | brain-query | none | none |
| Let's get back to the Castellan archive handover | claude | brain-query | none | project castellan-archive-handover |
| Let's get back to the Castellan archive handover | codex | brain-workflow | project castellan-archive-handover (6) | project castellan-archive-handover |
| Retomemos el Castellan archive handover | claude | brain-query | none | project castellan-archive-handover |
| Retomemos el Castellan archive handover | codex | brain-query | project castellan-archive-handover (4) | project castellan-archive-handover |
| Let's work on Bramble | claude | brain-query | none | none |
| Let's work on Bramble | codex | brain-query | none | none |
| Vamos con Bramble | claude | brain-query | none | none |
| Vamos con Bramble | codex | brain-query | none | none |
| Now Quill | claude | brain-query | project quill-newsletter-tool (6) | project quill-newsletter-tool |
| Now Quill | codex | brain-query | project quill-newsletter-tool (14) | project quill-newsletter-tool |
| Ahora Quill | claude | brain-query | project quill-newsletter-tool (6) | project quill-newsletter-tool |
| Ahora Quill | codex | brain-query | project quill-newsletter-tool (8) | project quill-newsletter-tool |
| Add a task to call Sam for Harbor | claude | ultimate-assistant | none | none |
| Add a task to call Sam for Harbor | codex | ultimate-assistant | none | none |
| Añade una tarea para llamar a Sam por Harbor | claude | ultimate-assistant | none | none |
| Añade una tarea para llamar a Sam por Harbor | codex | ultimate-assistant | none | none |

**Read beside it:** a finished project is where the agents differ. Claude Code said that Castellan is done and archived from its project note, and opened no brief; Codex opened the brief. For "Vamos con Studio" Codex answered from the domain's page and opened no area's brief. No session was right or wrong here: this is the base of the piece that opens a brief when a place is named (CC-798).
