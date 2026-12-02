// The manifest is the plugin's grant. It asks for the least a browser needs:
// node to run the host, nothing inherited, and the two areas the jobs use.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));

function manifest() {
  return JSON.parse(readFileSync(join(root, "kagan.json"), "utf8"));
}

test("the plugin runs node and inherits no environment", () => {
  assert.deepEqual(manifest().powers.run, [{ program: "node" }]);
});

test("the plugin asks for only the areas its jobs use", () => {
  assert.deepEqual(manifest().powers.areas, ["process", "threads"]);
});
