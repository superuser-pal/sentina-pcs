# Results on the speed brain

A person reads these numbers; no check does. How they are taken: [README.md](README.md).

## CC-707: notes are read faster (2026-12-24)

Apple M4 Pro, 12 cores, 24 GB, macOS, Node 26.5.0. A made-up brain of 10,000 notes. Seven pairs of each command: the build without CC-707 and the build with it in turn, each run in a new process.

| Command | Before, median ms | After, median ms | After ÷ before, median of pairs | Lowest to highest | Load before and after |
|---|---|---|---|---|---|
| `query --candidates` | 6276 | 2676 | 0.42 | 0.36 to 0.43 | 4.9 · 4.2 |
| `recall --search` | 2628 | 697 | 0.27 | 0.26 to 0.27 | 4.2 · 4.7 |
| `recall --pack` | 2724 | 733 | 0.27 | 0.26 to 0.28 | 4.7 · 4.5 |
| `status` | 17024 | 6387 | 0.38 | 0.36 to 0.39 | 4.5 · 4.0 |

- **Output:** `compare.mjs` found the 19 commands' output the same before and after, at 1,000 and at 10,000 notes.
- **Not measured:** Windows; the first search after a restart; the 95th percentile, which seven runs can't give; and `status-line`, which is off in the made-up brain and so ends before it reads a note.

## CC-708: a search within 3 seconds (2026-12-24)

Apple M4 Pro, 12 cores, 24 GB, macOS 26.6.2, Node 26.5.0. A made-up brain of 10,000 notes, each run in a new process (`search.mjs`). English is "What is the budget for the website migration?", Spanish "¿Cuál es el presupuesto de la migración del sitio web?".

**The limit is met on this Mac** ([spec/retrieval.md](../../spec/retrieval.md) §7.1). Ten runs of each search, load 4.0 to 5.0:

| Search | Median ms | p95 ms |
|---|---|---|
| `query --candidates`, English | 1596 | 1775 |
| `query --candidates`, Spanish | 1657 | 1721 |
| `recall --search`, English | 703 | 721 |
| `recall --search`, Spanish | 697 | 722 |
| `recall --pack` | 695 | 703 |

**What CC-708 changes,** with CC-706 and CC-707 already in the build before. Ten pairs, load 2.8 to 3.3:

| Search | Before, median ms | Before, p95 ms | After, median ms | After, p95 ms |
|---|---|---|---|---|
| `query --candidates`, English | 2455 | 2491 | 1583 | 1603 |
| `query --candidates`, Spanish | 2489 | 2516 | 1642 | 1683 |

- **`recall`** doesn't change: medians of 694 to 698 ms on both sides.
- **Left out: skipping the folding of accents in plain ASCII text.** In 20 pairs (load 2.6 to 4.2) it took 9 ms off the English query's median and 15 ms off the Spanish one's, while `recall --pack`, which reads no question, moved 12 ms between the same two builds. That is no measurable gain.
- **Output:** `same-search.mjs` found the candidates, order, scores and snippets of 560 questions, English and Spanish, the same before and after at 1,000 and at 10,000 notes, and on the brains of `eval/retrieval-0.24-es` with the Spanish originals too. `compare.mjs` found the 19 commands' output the same at both sizes.
- **Not measured: Windows.** A runner's number needs `speed.yml` on `main`, and would be the runner's. A typical user's Windows computer stays unmeasured until someone runs `search.mjs` on one.
- **Not measured on this build:** the gateway in Claude Desktop, which is outside the limit (decision [0181](../../decisions/0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) §11), and the first search after a restart, which is slower.

## CC-709: the status line reads your notes once (2026-12-24)

Apple M4 Pro, 12 cores, 24 GB, macOS, Node 26.5.0. A made-up brain of 10,000 notes with its status line on. Ten pairs of each command: the build without CC-709 (CC-707 and CC-708 included) and the build with it in turn, each run in a new process. Light tests ran beside it.

| Command | Before, median ms | After, median ms | After ÷ before, median of pairs | Lowest to highest | Load before and after |
|---|---|---|---|---|---|
| `status-line` | 1752 | 1388 | 0.79 | 0.77 to 0.93 | 5.3 · 4.9 |
| `status` | 6414 | 5082 | 0.79 | 0.78 to 0.81 | 4.9 · 5.8 |
| `lint` | 5031 | 3836 | 0.76 | 0.75 to 0.77 | 5.8 · 4.4 |

- **Output:** `compare.mjs` found the 20 commands' output the same before and after, at 1,000 and at 10,000 notes. `status-line`, `status` and `lint` also printed the same in English and Spanish, as text and as JSON, on the test fixture and on copies of both brains with stale reports, a broken note, a wrong branch, an interrupted write and unreadable exclusions.
- **Not measured:** Windows, and `lint` on reports that record what they rest on: the made-up brain's reports don't.

## 0.24.0's candidates (2026-12-27)

**The limit is met on an Apple M4 Pro and missed on GitHub's runners** ([spec/retrieval.md](../../spec/retrieval.md) §7.1). The author accepted the miss for 0.24.0 on 2026-12-27, with a line in the release notes; the limit stays, and the follow-up is item 77 of issue #856.

A made-up brain of 10,000 notes, ten runs of each search, each in a new process (`search.mjs`). Each cell is the 95th percentile in ms, with the median in brackets.

| Search | M4 Pro, rc.2 | macOS runner, rc.2 | macOS runner, rc.3 | Windows runner, rc.2 | Windows runner, rc.3 |
|---|---|---|---|---|---|
| `query --candidates`, English | 1658 (1575) | **5810** (4441) | **4942** (3482) | **6057** (4826) | **6086** (5978) |
| `query --candidates`, Spanish | 1728 (1650) | **5691** (4785) | **6210** (4715) | **6051** (5818) | **6484** (6410) |
| `recall --search`, English | 711 (707) | 1799 (1604) | 2550 (1697) | **3527** (3245) | **3814** (3762) |
| `recall --search`, Spanish | 724 (709) | 1677 (1493) | 2088 (1587) | 2844 (2717) | **4870** (3752) |
| `recall --pack` | 732 (710) | 2414 (1638) | 2008 (1702) | 2788 (2759) | **4521** (3784) |

Bold is over 3,000 ms.

| Column | Machine | Node | Load |
|---|---|---|---|
| M4 Pro | Apple M4 Pro, 12 cores, 24 GB, macOS | 26.5.0 | 4.3 before, 3.4 to 3.9 during |
| macOS runner, rc.2 | Apple M1 (virtual), 3 cores, 7 GB | 22.24.0 | 5.9 before, 3.5 to 4.5 during |
| macOS runner, rc.3 | Apple M1 (virtual), 3 cores, 7 GB | 22.24.0 | 9.7 before, 5.1 to 9.5 during |
| Windows runner, rc.2 | Intel Xeon Platinum 8573C, 4 cores, 16 GB | 22.24.0 | not given by Windows |
| Windows runner, rc.3 | AMD EPYC 7763, 4 cores, 16 GB | 22.24.0 | not given by Windows |

- **Where the runners' numbers come from:** `speed.yml`, runs 52170218249 (rc.2) and 52184681662 (rc.3). The first ran on CC-750's branch, whose product code is rc.2's: it changes the workflow, the live test and texts only.
- **The two candidates aren't a before and after.** The runners differ from run to run, the Windows ones in processor too, and the macOS ones were loaded.
- **Not measured:** an ordinary Windows computer, and rc.3 on the M4 Pro.

## CC-742: a search within 3 seconds on slower computers (2026-12-28)

**The limit is met on GitHub's macOS and Windows runners** ([spec/retrieval.md](../../spec/retrieval.md) §7.1), the Windows one on the processor that missed it in 0.24.0-rc.3.

A made-up brain of 10,000 notes, ten runs of each search, each in a new process, 0.24.0 and this change in turn on the same computer (`speed.yml` with `before=v0.24.0`; Windows in run 52270228606, macOS in run 52274263523). Each cell is the 95th percentile in ms, with the median in brackets; bold is over 3,000 ms.

| Search | macOS runner, 0.24.0 | macOS runner, CC-742 | Windows runner, 0.24.0 | Windows runner, CC-742 | Windows with the virus scan on, 0.24.0 | Windows with the virus scan on, CC-742 |
|---|---|---|---|---|---|---|
| `query --candidates`, English | **4173** (3325) | 1343 (1143) | **7367** (5983) | 2500 (1949) | **22829** (3558) | 1744 (1500) |
| `query --candidates`, Spanish | **4166** (3481) | 1630 (1180) | **7933** (6808) | 2676 (2217) | **3837** (3641) | 1623 (1527) |
| `recall --search`, English | 2758 (1535) | 916 (665) | **3831** (3743) | 1354 (1278) | 2017 (1837) | 1040 (978) |
| `recall --search`, Spanish | 1819 (1411) | 783 (622) | **3791** (3726) | 1316 (1261) | **3063** (1890) | 1607 (986) |
| `recall --pack` | 1718 (1482) | 880 (668) | **3832** (3758) | 1311 (1287) | 2285 (2139) | 1447 (1279) |

| Column | Machine | Node |
|---|---|---|
| macOS runner | Apple M1 (virtual), 3 cores, 7 GB, load 14.8 before, 6.2 to 13.5 during | 22.24.0 |
| Windows runner | AMD EPYC 7763, 4 cores, 16 GB | 22.24.0 |
| Windows with the virus scan on | AMD EPYC 9V45, 4 cores, 16 GB, run 52270740791 | 22.24.0 |

- **A second run on the same Windows processor** (52274263523, the finished code): p95 of 2028 for the English `query`, 2896 for the Spanish one (median 2624) and at most 1354 for `recall`. The Spanish one is within the limit with little to spare on this processor.
- **The virus scan.** GitHub's Windows runners have Windows Defender's real-time scan off, and an ordinary computer has it on, so one run turned it on. The first search after that took 22.8 s, on 0.24.0's side: Windows scans each file the first time it is opened. It isn't measured by the limit, like the first search after a restart.
- **Where 0.24.0's time went,** `query --candidates` on a Windows runner, from a profile of 4.4 s and the trial of reading below: listing every word of every note and counting them 1.4 s; reading and listing the files 0.9 s; the YAML of the notes 0.5 s, half of it for the 9% of the notes that have a list with quotes; loading the program 0.4 s; preparing 11 JSON schemas to use one 0.3 s; exclusions and links 0.3 s. The rest is memory clean-up and the small steps.
- **Reading 10,000 files, tried apart** on two Windows runners, median ms of five runs: 0.24.0's way 763 to 910, one call for each file 260 to 298, the same in four threads 224 to 334; with the virus scan on 901, 618 and 543. On the M4 Pro, with files the computer hadn't read lately, about 600, 2,200 and 750: that is why one thread alone wasn't kept.
- **On the M4 Pro,** seven pairs under other work (load 9 to 13): `query --candidates` 0.48 of 0.24.0's time (0.38 to 0.58), `recall --search` 0.60, `recall --pack` 0.56.
- **Output:** `compare.mjs` found the 20 commands' output the same before and after at 1,000 and at 10,000 notes on the M4 Pro, and at 10,000 on both runners. `same-search.mjs` found the same candidates, order, scores and snippets for 593 questions at both sizes.
- **Tried and left out:** Node's compile cache took 57 to 89 ms off the start on Windows, and writes a folder outside the brain. A bigger thread pool for reading changed nothing.
- **Not measured:** an ordinary Windows computer.

## 0.25.0's second candidate (2026-12-30)

**The limit is met on an Apple M4 Pro and on GitHub's macOS and Windows runners** ([spec/retrieval.md](../../spec/retrieval.md) §7.1). 0.25.0 itself wasn't measured: it is rc.2 with another version.

A made-up brain of 10,000 notes, ten runs of each search, each in a new process (`search.mjs`). Each cell is the 95th percentile in ms, with the median in brackets.

| Search | M4 Pro | macOS runner | Windows runner |
|---|---|---|---|
| `query --candidates`, English | 1031 (715) | 2009 (1661) | 2056 (1976) |
| `query --candidates`, Spanish | 1875 (830) | 2671 (2090) | 2123 (2096) |
| `recall --search`, English | 597 (422) | 1641 (989) | 1303 (1287) |
| `recall --search`, Spanish | 510 (404) | 1872 (1232) | 1548 (1307) |
| `recall --pack` | 673 (402) | 1460 (1125) | 1909 (1551) |

| Column | Machine | Node | Load |
|---|---|---|---|
| M4 Pro | Apple M4 Pro, 12 cores, 24 GB, macOS | 26.5.0 | 5.1 before, 4.9 to 5.6 during |
| macOS runner | Apple M1 (virtual), 3 cores, 7 GB | 22.24.0 | 17.7 before, 9.1 to 14.2 during |
| Windows runner | AMD EPYC 7763, 4 cores, 16 GB | 22.24.0 | not given by Windows |

- **Where the runners' numbers come from:** `speed.yml`, run 52732387050, on the tag `v0.25.0-rc.2`.
- **It isn't a before and after** with 0.24.0's candidates or with CC-742's: the runners differ from run to run, and the macOS one was loaded.
- **Not measured:** an ordinary Windows computer.
