# The speed brain

A made-up brain of any size from 600 notes, and two scripts that use it. Nothing in it comes from a real brain: the words are invented, English and Spanish mixed. The same number of notes always gives the same notes. Its status line is on.

Build the product first (`npm run build`). `brain` must also be on PATH, from an installed version or, as `speed.yml` does, from `npm link`: `make-brain.mjs` commits, and the brain's secret scan stops a commit without it. Then:

```sh
node eval/speed/make-brain.mjs <new folder> 10000
node eval/speed/measure.mjs <brain> --runs 10
node eval/speed/compare.mjs <product folder before> <product folder after> <brain>...
```

- **`measure.mjs`** runs each command in new processes, one at a time, and prints the median, the 95th percentile, the peak memory, the computer, the Node version and the load. Take a number only on a quiet computer: under a load of about 8 on 12 cores. `--only "query --candidates,status"` picks commands and `--bin` another build. With `--before <brain.js>` it runs that build and the current one in turn, so that other work on the computer slows both alike, and prints the ratio of each pair: its median, lowest and highest. That ratio holds on a busy computer; the milliseconds don't.
- **`compare.mjs`** runs 20 commands on both builds (`query`, `recall`, `status`, `status-line` and `lint`, with English, Spanish, Japanese and empty searches) and names each output that differs.
- **`speed.yml`** runs `measure.mjs` and `search.mjs` on GitHub's macOS and Windows runners, by hand (`gh workflow run speed.yml`, with `--ref <branch>` for a branch). With `-f before=<branch or tag>`, such as `v0.24.0`, it also times that version's searches in turn with this one's and runs `compare.mjs` on both: runners differ from run to run, so only that tells what a change does. GitHub allows that only once the file is on `main`.

No PR waits for a time: CI counts the work instead (`tests/scan-work.test.ts`, decision [0143](../../decisions/0143-one-test-run-per-push-done-before-the-review-and-only-serious-findings-block.md) §4). The numbers are in [RESULTS.md](RESULTS.md).

**Profiling a search** with `node --cpu-prof` on 2,000 notes or more can hang: Node 26.5.0's profiler sometimes locks up beside threads that are ending, in a script with none of our code too (4 of 40 runs). Stop it and run it again. Without the profiler, 520 searches of 10,000 notes ran and none hung.
