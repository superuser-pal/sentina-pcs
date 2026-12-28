import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { Ajv2020 } from "ajv/dist/2020.js";

import { loadSchemas } from "../src/lib/schemas.ts";

const SCHEMAS = join(import.meta.dirname, "../spec/schemas");

test("every shipped schema is a valid schema, which the program itself no longer checks at each start", () => {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const names = readdirSync(SCHEMAS).filter((name) => name.endsWith(".schema.json"));
  assert.ok(names.length > 10);
  for (const name of names) assert.equal(ajv.validateSchema(JSON.parse(readFileSync(join(SCHEMAS, name), "utf8"))), true, `${name}: ${ajv.errorsText()}`);
});

test("a command compiles only the schemas it asks for", (context) => {
  const compiled = context.mock.method(Ajv2020.prototype, "getSchema").mock;
  const schemas = loadSchemas();
  assert.equal(compiled.callCount(), 0);
  assert.equal(schemas.skillsLock({}), false);
  assert.equal(compiled.callCount(), 1);
  for (const known of [schemas.note, schemas.proposal, schemas.brain, schemas.skillsSnapshot, schemas.linkKit, schemas.skillBaseline, schemas.migrationRecord, schemas.migrationInput, schemas.notionSnapshot, schemas.agreed]) assert.equal(typeof known, "function");
});
