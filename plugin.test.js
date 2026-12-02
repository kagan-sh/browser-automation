// The files the plugin ships as its contract: the manifest is the grant, and
// the lockfile is the runtime pin.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PLAYWRIGHT_VERSION } from "./core.js";

const root = dirname(fileURLToPath(import.meta.url));

/** @param {string} file */
function json(file) {
  return JSON.parse(readFileSync(join(root, file), "utf8"));
}

test("the plugin runs node and inherits no environment", () => {
  assert.deepEqual(json("kagan.json").powers.run, [{ program: "node" }]);
});

test("the plugin asks for only the areas its jobs use", () => {
  assert.deepEqual(json("kagan.json").powers.areas, ["process", "threads"]);
});

test("the shipped lockfile pins the runtime version, with an integrity hash", () => {
  assert.equal(json("runtime/package.json").dependencies["playwright-core"], PLAYWRIGHT_VERSION);
  const entry = json("runtime/package-lock.json").packages["node_modules/playwright-core"];
  assert.equal(entry.version, PLAYWRIGHT_VERSION);
  assert.match(entry.integrity, /^sha512-/);
});
