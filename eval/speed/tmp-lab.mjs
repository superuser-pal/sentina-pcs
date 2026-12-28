import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, readFile, open, read, close } from "node:fs";
import { readFile as readPromise } from "node:fs/promises";
import { tmpdir, availableParallelism } from "node:os";
import { join, resolve } from "node:path";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";

const self = import.meta.filename;
const [brain, variant] = [process.argv[2], process.argv[3]];
const FOLDERS = ["areas", "domains", "goals", "projects", "archive", "knowledge", "sources", "reports", "memories", "_proposals"];
const list = (root) => FOLDERS.flatMap((folder) => { try { return readdirSync(join(root, folder), { recursive: true }).filter((n) => n.endsWith(".md")).map((n) => join(root, folder, n)); } catch { return []; } });

if (!isMainThread) {
  parentPort.postMessage(workerData.map((p) => readFileSync(p, "utf8")));
} else if (variant !== undefined) {
  if (variant.includes("-set")) process.env.UV_THREADPOOL_SIZE = "16";
  const t0 = performance.now();
  const paths = list(resolve(brain));
  const t1 = performance.now();
  const pooled = async (n, one) => { let next = 0; await Promise.all(Array.from({ length: n }, async () => { for (let i = next++; i < paths.length; i = next++) await one(paths[i]); })); };
  const raw = (p) => new Promise((ok, no) => open(p, "r", (e, fd) => { if (e) return no(e); const b = Buffer.allocUnsafe(65536); read(fd, b, 0, 65536, 0, (e2, n) => { close(fd, () => ok(b.toString("utf8", 0, n))); }); }));
  const kind = variant.split("-")[0];
  if (kind === "promises") await pooled(16, (p) => readPromise(p, "utf8"));
  if (kind === "callback") await pooled(16, (p) => new Promise((ok, no) => readFile(p, "utf8", (e, t) => e ? no(e) : ok(t))));
  if (kind === "raw") await pooled(16, raw);
  if (kind === "sync") for (const p of paths) readFileSync(p, "utf8");
  if (kind.startsWith("workers")) {
    const n = Number(kind.slice(7));
    const size = Math.ceil(paths.length / n);
    await Promise.all(Array.from({ length: n }, (_, i) => new Promise((ok, no) => { const w = new Worker(self, { workerData: paths.slice(i * size, (i + 1) * size) }); w.on("message", ok); w.on("error", no); })));
  }
  console.log(JSON.stringify([t1 - t0, performance.now() - t1]));
  process.exit(0);
} else {
  const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)].toFixed(0);
  const variants = ["promises", "promises-env", "promises-set", "callback", "callback-env", "raw", "raw-env", "sync", "workers2", "workers3", "workers4"];
  const rounds = Number(process.env.ROUNDS ?? 5);
  const times = new Map(variants.map((v) => [v, []]));
  const listing = [];
  for (let round = 0; round < rounds; round += 1) for (const v of variants) {
    const out = spawnSync(process.execPath, [self, brain, v], { encoding: "utf8", env: { ...process.env, ...(v.endsWith("-env") ? { UV_THREADPOOL_SIZE: "16" } : {}) } });
    if (out.status !== 0) { console.log(v, out.stderr); continue; }
    const [listed, readIn] = JSON.parse(out.stdout);
    listing.push(listed);
    times.get(v).push(readIn);
  }
  console.log(`cores ${availableParallelism()} · listing ${median(listing)} ms`);
  for (const [v, xs] of times) console.log(`READ ${v.padEnd(14)} median ${median(xs)} ms, all ${xs.map((x) => x.toFixed(0)).join(" ")}`);

  const bin = resolve(import.meta.dirname, "../../bin/brain.js");
  const cache = mkdtempSync(join(tmpdir(), "compile-cache-"));
  const start = { "node -e 0": [["-e", "0"], {}], "--version": [[bin, "--version"], {}], "--version, compile cache": [[bin, "--version"], { NODE_COMPILE_CACHE: cache }] };
  for (const [name, [args, env]] of Object.entries(start)) {
    const xs = [];
    for (let i = 0; i < 8; i += 1) { const t = performance.now(); spawnSync(process.execPath, args, { env: { ...process.env, ...env } }); xs.push(performance.now() - t); }
    console.log(`START ${name.padEnd(26)} median ${median(xs)} ms, all ${xs.map((x) => x.toFixed(0)).join(" ")}`);
  }

  const profiles = mkdtempSync(join(tmpdir(), "speed-prof-"));
  for (const [name, args] of [["query", ["query", "--candidates"]], ["recall", ["recall", "--search"]]]) {
    spawnSync(process.execPath, ["--cpu-prof", `--cpu-prof-dir=${profiles}`, `--cpu-prof-name=${name}`, bin, ...args, "What is the budget for the website migration?", "--json", "--brain", resolve(brain)]);
    const p = JSON.parse(readFileSync(join(profiles, name), "utf8"));
    const byId = new Map(p.nodes.map((n) => [n.id, n]));
    const parent = new Map();
    for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
    const label = (n) => `${n.callFrame.functionName || "(anon)"} ${n.callFrame.url.split("/").slice(-2).join("/")}:${n.callFrame.lineNumber + 1}`;
    const own = new Map(); const all = new Map();
    p.samples.forEach((s, i) => {
      const ms = p.timeDeltas[i] / 1000;
      own.set(label(byId.get(s)), (own.get(label(byId.get(s))) ?? 0) + ms);
      const seen = new Set();
      for (let c = s; c !== undefined; c = parent.get(c)) { const l = label(byId.get(c)); if (!seen.has(l)) { seen.add(l); all.set(l, (all.get(l) ?? 0) + ms); } }
    });
    const top = (m, k) => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([l, ms]) => `  ${ms.toFixed(0).padStart(6)} ${l}`).join("\n");
    console.log(`PROFILE ${name}, own time\n${top(own, 25)}\nPROFILE ${name}, with what it calls\n${top(all, 70)}`);
  }
}
