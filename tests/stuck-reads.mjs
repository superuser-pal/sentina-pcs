import { appendFileSync } from "node:fs";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { resolve, sep } from "node:path";
import { Readable } from "node:stream";

const { UB_TEST_STUCK: stuck, UB_TEST_FIFO: fifo, UB_TEST_STUCK_PIDS: pids, UB_TEST_STUCK_STAT: whole, UB_TEST_SLOW: slow } = process.env;

if (stuck !== undefined) {
  const held = (path) => {
    const given = resolve(String(path));
    return given === stuck || given.startsWith(`${stuck}${sep}`);
  };
  const { createReadStream } = fs;
  const { lstat, open, readdir, readFile, realpath, stat } = fs.promises;
  const never = () => {
    appendFileSync(pids, `${process.pid}\n`);
    if (fifo !== undefined) return readFile(fifo);
    return new Promise(() => { setInterval(() => undefined, 1_000_000); });
  };
  fs.promises.readdir = (path, ...rest) => (held(path) ? never() : readdir(path, ...rest));
  fs.promises.readFile = (path, ...rest) => (held(path) ? never() : readFile(path, ...rest));
  if (whole !== undefined) {
    fs.promises.stat = (path, ...rest) => (held(path) ? never() : stat(path, ...rest));
    fs.promises.lstat = (path, ...rest) => (held(path) ? never() : lstat(path, ...rest));
    fs.promises.realpath = (path, ...rest) => (held(path) ? never() : realpath(path, ...rest));
  }
  fs.promises.open = (path, ...rest) => (held(path) ? never() : open(path, ...rest));
  fs.createReadStream = (path, ...rest) => {
    if (!held(path)) return createReadStream(path, ...rest);
    void never();
    return fifo === undefined ? new Readable({ read() {} }) : createReadStream(fifo);
  };
  syncBuiltinESMExports();
}

if (slow !== undefined) {
  const { createReadStream } = fs;
  const pieces = async function* (path) {
    for (const piece of (await fs.promises.readFile(path, "utf8")).split(/(?<=\n)/)) {
      await new Promise((done) => setTimeout(done, 200));
      yield Buffer.from(piece);
    }
  };
  fs.createReadStream = (path, ...rest) => (resolve(String(path)) === slow ? Readable.from(pieces(path)) : createReadStream(path, ...rest));
  syncBuiltinESMExports();
}
