// Chrome's launch: the flags the sandbox and the debugger depend on, and the
// binary names each system uses. No browser is started here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { candidates, launchFlags } from "./chrome.js";

const flags = (/** @type {boolean} */ sandboxed) => launchFlags("/p", true, sandboxed);

test("a page cannot attach to Chrome's debugger", () => {
  const list = flags(true);
  assert.ok(list.includes("--remote-debugging-port=0"));
  assert.ok(!list.some((flag) => flag.startsWith("--remote-allow-origins")));
});

test("Chrome keeps its sandbox unless the system has none", () => {
  assert.ok(!flags(true).includes("--no-sandbox"));
  assert.ok(flags(false).includes("--no-sandbox"));
});

test("a headed session drops the headless flag and keeps the window size", () => {
  assert.ok(!launchFlags("/p", false, true).includes("--headless=new"));
  assert.ok(launchFlags("/p", true, true).includes("--headless=new"));
  assert.ok(launchFlags("/p", true, true).includes("--window-size=1280,800"));
});

test("windows finds Chrome in the per-user and machine folders", () => {
  const found = candidates(undefined, { LOCALAPPDATA: "C:\\Users\\a\\AppData\\Local" }, "win32");
  assert.ok(found.includes("C:\\Users\\a\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe"));
  assert.ok(found.includes("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"));
  assert.ok(found.includes("C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"));
  assert.ok(found.includes("chrome.exe"));
});

test("windows reads the Program Files variables when a setting passes them", () => {
  // kagan does not pass these variables to a program. A machine-wide Chrome on
  // another drive needs the Chrome executable setting; the default folders in
  // the test above cover the usual install.
  const found = candidates(undefined, { ProgramFiles: "D:\\Programs", "ProgramFiles(x86)": "D:\\Programs32" }, "win32");
  assert.ok(found.includes("D:\\Programs\\Google\\Chrome\\Application\\chrome.exe"));
  assert.ok(found.includes("D:\\Programs32\\Google\\Chrome\\Application\\chrome.exe"));
});

test("each system looks where its Chrome is installed", () => {
  assert.ok(candidates(undefined, {}, "darwin").includes("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"));
  assert.ok(candidates(undefined, {}, "linux").includes("google-chrome"));
  assert.equal(candidates("/my/chrome", {}, "darwin")[0], "/my/chrome");
});
