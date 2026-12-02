// @ts-check
/**
 * Chrome for one session: find a binary, start it with its own profile, learn
 * its debugger endpoint, and stop the whole process tree again.
 */
import { spawn, spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync } from "node:fs";
import { join, win32 } from "node:path";
import { BrowserError, messageOf } from "./core.js";
import { alive, sleep } from "./store.js";

const ENDPOINT_TIMEOUT_MS = 20_000;
const WINDOWS = "win32";

/**
 * Chrome's usual place on this system, most likely first. A chosen path comes
 * before all of them. Only names are listed: an absent one fails at once.
 * @param {string|undefined} chosen
 * @param {NodeJS.ProcessEnv} [env]
 * @param {NodeJS.Platform} [platform]
 */
export function candidates(chosen, env = process.env, platform = process.platform) {
  const paths = chosen ? [chosen] : [];
  if (platform === WINDOWS) {
    const local = env.LOCALAPPDATA ?? "";
    const program = env.ProgramFiles ?? env.PROGRAMFILES ?? "C:\\Program Files";
    const older = env["ProgramFiles(x86)"] ?? env["PROGRAMFILES(X86)"] ?? "C:\\Program Files (x86)";
    const localApp = (/** @type {string} */ rest) => (local === "" ? "" : win32.join(local, rest));
    paths.push(
      localApp("Google/Chrome/Application/chrome.exe"),
      win32.join(program, "Google", "Chrome", "Application", "chrome.exe"),
      win32.join(older, "Google", "Chrome", "Application", "chrome.exe"),
      localApp("Chromium/Application/chrome.exe"),
      win32.join(program, "Chromium", "Application", "chrome.exe"),
      "chrome.exe",
    );
  } else if (platform === "darwin") {
    paths.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
    );
  } else {
    paths.push(
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/snap/bin/chromium",
      "google-chrome",
      "google-chrome-stable",
      "chromium",
      "chromium-browser",
    );
  }
  return paths.filter((path) => path !== "");
}

/**
 * The flags Chrome starts with. The debugger takes the local client, which
 * sends no origin, and not a page: with no `--remote-allow-origins` a page's
 * WebSocket is refused. `sandboxed` is false only where Linux has no
 * namespaces; the open result and the panel say so.
 * @param {string} profile
 * @param {boolean} headless
 * @param {boolean} sandboxed
 */
export function launchFlags(profile, headless, sandboxed) {
  return [
    `--user-data-dir=${profile}`,
    "--remote-debugging-port=0",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-features=Translate,MediaRouter",
    "--disable-sync",
    "--window-size=1280,800",
    ...(sandboxed ? [] : ["--no-sandbox"]),
    ...(headless ? ["--headless=new"] : []),
    "about:blank",
  ];
}

/**
 * @param {string} profile
 * @param {boolean} headless
 * @param {string|undefined} chosen
 */
export async function launch(profile, headless, chosen) {
  mkdirSync(profile, { recursive: true });
  if (chosen && !existsSync(chosen)) {
    throw new BrowserError(
      `the Chrome executable set in settings does not exist: ${chosen}`,
      "setup_failed",
    );
  }
  const failures = [];
  // Only Linux can lack the namespaces Chrome's sandbox needs, so only there
  // is a second try without it. The launch says which one it got.
  for (const sandboxed of process.platform === "linux" ? [true, false] : [true]) {
    const started = await attempt(profile, headless, chosen, sandboxed, failures);
    if (started) return started;
  }
  throw new BrowserError(
    `Chrome or Chromium was not found. Tried: ${failures.join("; ") || "nothing"}`,
    "setup_failed",
    "Install Google Chrome, or set its path in the plugin settings.",
  );
}

/**
 * @param {string} profile
 * @param {boolean} headless
 * @param {string|undefined} chosen
 * @param {boolean} sandboxed
 * @param {string[]} failures
 */
async function attempt(profile, headless, chosen, sandboxed, failures) {
  // An endpoint file from the last attempt would name a port that has gone.
  for (const file of [join(profile, "DevToolsActivePort"), join(profile, "Default", "DevToolsActivePort")]) {
    rmSync(file, { force: true });
  }
  for (const binary of candidates(chosen)) {
    let child;
    let logFd;
    try {
      logFd = openSync(join(profile, "chrome.err"), "a");
      child = spawn(binary, launchFlags(profile, headless, sandboxed), {
        detached: true,
        stdio: ["ignore", "ignore", logFd],
        windowsHide: true,
      });
      // A missing binary reports asynchronously; the exit check below sees it.
      child.on("error", () => undefined);
    } catch (error) {
      failures.push(`${binary}: ${messageOf(error)}`);
      continue;
    } finally {
      // The child holds its own copy; this one would leak into the next attempt.
      if (logFd !== undefined) closeSync(logFd);
    }
    await sleep(150);
    if (!child.pid || !alive(child.pid)) {
      failures.push(`${binary}: exited at once${sandboxed ? "" : " (unsandboxed)"}`);
      continue;
    }
    try {
      const endpoint = await waitForEndpoint(profile, child.pid);
      child.unref();
      return { pid: child.pid, endpoint, binary, sandboxed };
    } catch (error) {
      await stop(child.pid);
      failures.push(`${binary}: ${messageOf(error)}${sandboxed ? "" : " (unsandboxed)"}`);
    }
  }
  return null;
}

/**
 * @param {string} profile
 * @param {number|undefined} pid
 */
async function waitForEndpoint(profile, pid) {
  const started = Date.now();
  while (Date.now() - started < ENDPOINT_TIMEOUT_MS) {
    if (!alive(pid)) throw new Error("Chrome exited before it opened its debugger");
    for (const file of [join(profile, "DevToolsActivePort"), join(profile, "Default", "DevToolsActivePort")]) {
      if (!existsSync(file)) continue;
      const port = readFileSync(file, "utf8").trim().split("\n")[0];
      if (/^\d+$/.test(port)) return `http://127.0.0.1:${port}`;
    }
    await sleep(100);
  }
  throw new Error("timed out waiting for Chrome's debugger");
}

/**
 * Stops Chrome and everything it started. Windows has no signal for a group,
 * so `taskkill /T` walks the tree there.
 * @param {number|undefined} pid
 */
export async function stop(pid) {
  if (!pid) return;
  if (process.platform === WINDOWS) {
    taskkill(pid, false);
    const started = Date.now();
    while (alive(pid) && Date.now() - started < 2_000) await sleep(50);
    if (alive(pid)) taskkill(pid, true);
    return;
  }
  signal(pid, "SIGTERM");
  signalGroup(pid, "SIGTERM");
  const started = Date.now();
  while (alive(pid) && Date.now() - started < 2_000) await sleep(50);
  signalGroup(pid, "SIGKILL");
  if (alive(pid)) signal(pid, "SIGKILL");
}

/**
 * @param {number} pid
 * @param {boolean} force
 */
function taskkill(pid, force) {
  spawnSync("taskkill", ["/pid", String(pid), "/t", ...(force ? ["/f"] : [])], {
    stdio: "ignore",
    windowsHide: true,
  });
}

/**
 * A group signal is best effort: the group can be gone, or macOS can refuse a
 * negative pid, and neither means the process itself is still running.
 * @param {number} pid
 * @param {NodeJS.Signals} name
 */
function signalGroup(pid, name) {
  try {
    process.kill(-pid, name);
  } catch (error) {
    if (error instanceof Error && "code" in error && (error.code === "ESRCH" || error.code === "EPERM")) {
      return;
    }
    throw error;
  }
}

/**
 * A process that is already gone is not an error; anything else is.
 * @param {number} target
 * @param {NodeJS.Signals} name
 */
function signal(target, name) {
  try {
    process.kill(target, name);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ESRCH") return;
    throw error;
  }
}

/**
 * Kills one process and the tree it leads, without waiting.
 * @param {number|undefined} pid
 */
export function terminate(pid) {
  if (!pid) return;
  if (process.platform === WINDOWS) {
    taskkill(pid, true);
    return;
  }
  signalGroup(pid, "SIGKILL");
  if (alive(pid)) signal(pid, "SIGKILL");
}
