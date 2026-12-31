import assert from "node:assert/strict";
import { fork, type ChildProcess } from "node:child_process";
import { join } from "node:path";
import type { TestContext } from "node:test";

type Json = Record<string, any>;
export interface Said { event: string; record?: string; code?: number; json?: Json; error?: { code?: string } }

const RACER = join(import.meta.dirname, "records-racer.ts");

export class Racer {
  readonly child: ChildProcess;
  private said: Said[] = [];
  private used = new Set<number>();
  private wake: () => void = () => undefined;

  constructor(args: string[]) {
    this.child = fork(RACER, args, { execArgv: ["--experimental-strip-types", "--no-warnings"], stdio: ["ignore", "ignore", "inherit", "ipc"] });
    this.child.on("message", (message) => {
      this.said.push(message as Said);
      this.wake();
    });
  }

  async next(...events: string[]): Promise<Said> {
    for (;;) {
      const index = this.said.findIndex((said, at) => !this.used.has(at) && events.includes(said.event));
      if (index !== -1) {
        this.used.add(index);
        return this.said[index]!;
      }
      await new Promise<void>((resolve) => { this.wake = resolve; });
    }
  }

  tell(word: string): void {
    this.child.send(word);
  }
}

export async function race(context: TestContext, first: string[], second: string[]): Promise<[Said, Said]> {
  const racers = [new Racer(first), new Racer(second)];
  context.after(() => racers.forEach((racer) => racer.child.kill()));
  const read = await Promise.all(racers.map((racer) => racer.next("read", "done")));
  assert.deepEqual(read.map((said) => said.event), ["read", "read"], `both are held once each has read the record: ${JSON.stringify(read)}`);
  racers.forEach((racer) => racer.tell("go"));
  const done = await Promise.all(racers.map((racer) => racer.next("done")));
  return [done[0]!, done[1]!];
}
