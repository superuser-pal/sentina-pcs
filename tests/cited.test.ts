import assert from "node:assert/strict";
import { test } from "node:test";

import { citedIn, newestOf } from "../src/lib/cited.ts";
import type { Note } from "../src/lib/notes.ts";

const note = (id: string, type: string, attributes: Record<string, unknown> = {}): Note => ({ id, type, path: `${id}.md`, attributes, body: "", raw: "" });
const KEY = "file:sha256:aa";
const first = note("src-1a2b3c4d", "source", { source_key: KEY });
const second = note("src-2a2b3c4d", "source", { source_key: KEY, replaces: first.id });
const meeting = note("mtg-3a2b3c4d", "meeting", { source_key: "url:https://example.com" });

test("an entry of sources names a note by its id, or every version of a source by its key (schema.md §1)", () => {
  const cited = citedIn([first, second, meeting]);
  assert.deepEqual(cited(first.id), [first]);
  assert.deepEqual(cited(meeting.id), [meeting]);
  assert.deepEqual(cited(KEY), [first, second]);
  assert.deepEqual(cited("agent:claude-code/2027-01-10-setup-seeding"), []);
  assert.deepEqual(cited("url:https://example.com"), [], "only a source is named by a key");
});

test("the newest of several versions is the one no other replaces, in any order", () => {
  assert.equal(newestOf([first, second]), second);
  assert.equal(newestOf([second, first]), second);
  assert.equal(newestOf([]), undefined);
});
