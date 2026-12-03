#!/usr/bin/env node
// @ts-check
/**
 * Builds docs/assets/demo.gif and docs/assets/social-preview.png.
 *
 * The frames are the real panel: `ui/index.html`, `ui/panel.css` and
 * `ui/panel.js`, inlined into one file and driven with fixture data. Nothing
 * here captures the screen or opens a window: Chrome runs headless and writes
 * a PNG, and ffmpeg assembles the GIF.
 *
 * Needs Google Chrome (or Chromium) and ffmpeg on PATH.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const assets = join(root, "docs", "assets");
const WIDTH = 900;

/** @param {string} program @param {string[]} args */
function run(program, args) {
  const result = spawnSync(program, args, { encoding: "utf8" });
  if (result.error) throw new Error(`${program}: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${program} exited ${result.status}: ${result.stderr}`);
  return result.stdout;
}

function chromePath() {
  const found = [
    process.env.CHROME,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  ].find((path) => path && existsSync(path));
  if (!found) throw new Error("set CHROME to a Chrome or Chromium executable");
  return found;
}

/**
 * One headless frame of an HTML file. Chrome writes the PNG and can then hang
 * while it tears down, so this waits for the file and kills the process group.
 * @param {string} chrome
 * @param {string} file
 * @param {{ width: number, height: number, budget?: number }} size
 * @param {string} out
 */
function shot(chrome, file, size, out) {
  rmSync(out, { force: true });
  const args = [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--no-first-run",
    "--force-device-scale-factor=1",
    `--window-size=${size.width},${size.height}`,
    ...(size.budget === undefined ? [] : [`--virtual-time-budget=${size.budget}`]),
    `--screenshot=${out}`,
    pathToFileURL(file).href,
  ];
  for (const extra of [[], ["--no-sandbox"]]) {
    capture(chrome, [...args, ...extra], out);
    if (existsSync(out)) return;
  }
  throw new Error(`Chrome wrote no screenshot for ${file}`);
}

/**
 * @param {string} chrome
 * @param {string[]} args
 * @param {string} out
 */
function capture(chrome, args, out) {
  const child = spawn(chrome, args, { detached: true, stdio: "ignore" });
  try {
    const started = Date.now();
    let last = -1;
    while (Date.now() - started < 30_000) {
      const size = existsSync(out) ? statSync(out).size : 0;
      // A file that stops growing is complete: Chrome writes it in one pass.
      if (size > 0 && size === last) return;
      last = size;
      nap();
    }
  } finally {
    if (child.pid) {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        // The group is already gone.
      }
      try {
        process.kill(child.pid, "SIGKILL");
      } catch {
        // The process is already gone.
      }
    }
  }
}

/**
 * A short synchronous pause, so a screenshot can settle without a timer.
 */
function nap() {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
}

/** @param {string} png @param {string} jpg */
function toJpeg(png, jpg) {
  run("ffmpeg", ["-y", "-loglevel", "error", "-i", png, "-q:v", "3", jpg]);
}

/** @param {string} file @param {string} text */
function write(file, text) {
  writeFileSync(file, text);
}

/** @param {string} file */
function read(file) {
  return readFileSync(file, "utf8");
}

/** The page the agent drives in the demo. */
function page(title, body) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>
<style>
  *{box-sizing:border-box} body{margin:0;height:100vh;display:flex;align-items:center;
  justify-content:center;background:#f4f1e8;color:#1c1f27;
  font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
  .card{width:520px;padding:40px;background:#fff;border:1px solid #e3ded1;border-radius:16px}
  .mark{width:36px;height:36px;border-radius:10px;background:#ec8c61;margin-bottom:24px}
  h1{margin:0 0 6px;font-size:26px;letter-spacing:-.02em} p{margin:0 0 24px;color:#6b6a63}
  label{display:block;margin:16px 0 6px;font-size:13px;color:#6b6a63}
  input{width:100%;padding:11px 12px;border:1px solid #d8d3c6;border-radius:9px;font:inherit}
  .button{margin-top:24px;width:100%;padding:12px;border:0;border-radius:9px;
  background:#1c1f27;color:#f4f1e8;font:inherit;font-weight:600}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:24px}
  .tile{padding:16px;border:1px solid #e3ded1;border-radius:12px}
  .tile b{display:block;font-size:22px} .tile span{font-size:13px;color:#6b6a63}
</style></head><body><main class="card">${body}</main></body></html>`;
}

const SIGN_IN = page(
  "Sign in",
  `<div class="mark"></div>
   <h1>Sign in</h1><p>Use your work email to continue.</p>
   <label for="email">Email</label><input id="email" type="email" value="agent@example.com" />
   <label for="password">Password</label><input id="password" type="password" value="correct horse" />
   <button class="button">Continue</button>`,
);

const ACCOUNT = page(
  "Account",
  `<div class="mark"></div>
   <h1>Signed in</h1><p>The session keeps this login after a close.</p>
   <div class="grid">
     <div class="tile"><b>3</b><span>open pages</span></div>
     <div class="tile"><b>1</b><span>profile</span></div>
     <div class="tile"><b>30 m</b><span>session lifetime</span></div>
     <div class="tile"><b>5 m</b><span>idle stop</span></div>
   </div>`,
);

/** @param {string} jpeg */
function base64(jpeg) {
  return readFileSync(jpeg).toString("base64");
}

/**
 * The real panel with a stub host: the panel posts a message, this fixture
 * answers like the plugin does, and a short timeline clicks the buttons.
 * @param {string} html the real ui/index.html
 * @param {string} css the real ui/panel.css
 * @param {string} js the real ui/panel.js
 * @param {{a: string, b: string}} frames
 */
function demoPage(html, css, js, frames) {
  const fixture = `(() => {
const SESSION = "9b1f5c2e-8d4a-4f7b-a1c3-2e6d9f0b7a41";
const FRAMES = { a: ${JSON.stringify(frames.a)}, b: ${JSON.stringify(frames.b)} };
const SIGNS = {
  a: { url: "https://example.com/sign-in", title: "Sign in — Example" },
  b: { url: "https://example.com/account", title: "Signed in — Example" },
};
let opened = false;
let signedIn = false;
let sequence = 0;
const send = (detail) => window.dispatchEvent(new CustomEvent("kagan", { detail }));
const sessions = () => opened
  ? [{
      id: SESSION,
      state: "ready",
      url: SIGNS[signedIn ? "b" : "a"].url,
      title: SIGNS[signedIn ? "b" : "a"].title,
      headless: true,
      sandboxed: true,
      createdAt: Date.now(),
      expiresAt: Date.now() + 1800000,
    }]
  : [];
const frame = (request) => {
  sequence += 1;
  const sign = SIGNS[signedIn ? "b" : "a"];
  return {
    type: "frame",
    request,
    id: SESSION,
    sequence,
    mimeType: "image/jpeg",
    data: FRAMES[signedIn ? "b" : "a"],
    width: 1280,
    height: 800,
    scale: 1,
    url: sign.url,
    title: sign.title,
  };
};
window.kagan = {
  post(message) {
    if (message.type === "state") setTimeout(() => send({ type: "state", threadId: "thr_demo", sessions: sessions() }), 40);
    if (message.type === "open") {
      opened = true;
      setTimeout(() => {
        send({ type: "selected", id: SESSION });
        send({ type: "state", threadId: "thr_demo", sessions: sessions() });
      }, 320);
    }
    if (message.type === "frame") setTimeout(() => send(frame(message.request)), 60);
    if (message.type === "press") {
      signedIn = true;
      setTimeout(() => send({ type: "state", threadId: "thr_demo", sessions: sessions() }), 100);
    }
  },
};
addEventListener("load", () => {
  setTimeout(() => document.getElementById("open").click(), 650);
  setTimeout(() => { document.getElementById("text").value = "agent@example.com"; }, 2800);
  setTimeout(() => document.getElementById("enter").click(), 3300);
});
})();
`;
  const withStyle = html
    .replace(/<link id="kagan-theme"[^>]*>\n?/, "")
    .replace('<link rel="stylesheet" href="panel.css" />', `<style>\n${css}\n</style>`);
  return withStyle.replace("<script src=\"panel.js\"></script>", `<script>\n${fixture}\n${js}\n</script>`);
}

function socialPreview(logo) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box}
  body{margin:0;width:1280px;height:640px;background:#1c1f27;color:#f4f1e8;
  font:20px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  display:flex;flex-direction:column;justify-content:center;padding:96px}
  .row{display:flex;align-items:center;gap:28px}
  svg{width:104px;height:104px;border-radius:24px}
  svg rect{fill:#262b36}
  h1{margin:0;font-size:64px;letter-spacing:-.03em}
  p{margin:24px 0 0;font-size:28px;color:#b9b4a6;max-width:900px}
  .rule{width:96px;height:4px;background:#ec8c61;margin:36px 0 0;border-radius:2px}
  .for{margin-top:28px;font-size:22px;color:#ec8c61;letter-spacing:.02em}
</style></head><body>
  <div class="row">${logo.trim()}<h1>Browser Automation</h1></div>
  <p>Drive a real Chrome from kagan, and watch it live.</p>
  <div class="rule"></div>
  <div class="for">A plugin for kagan.sh</div>
</body></html>`;
}

function main() {
  const chrome = chromePath();
  for (const tool of ["ffmpeg"]) {
    try {
      run(tool, ["-version"]);
    } catch {
      throw new Error(`${tool} is not on PATH`);
    }
  }
  const work = mkdtempSync(join(tmpdir(), "browser-automation-demo-"));
  try {
    const signIn = join(work, "sign-in");
    const account = join(work, "account");
    write(`${signIn}.html`, SIGN_IN);
    write(`${account}.html`, ACCOUNT);
    shot(chrome, `${signIn}.html`, { width: 1280, height: 800 }, `${signIn}.png`);
    shot(chrome, `${account}.html`, { width: 1280, height: 800 }, `${account}.png`);
    toJpeg(`${signIn}.png`, `${signIn}.jpg`);
    toJpeg(`${account}.png`, `${account}.jpg`);

    const panel = join(work, "panel.html");
    write(
      panel,
      demoPage(read(join(root, "ui", "index.html")), read(join(root, "ui", "panel.css")), read(join(root, "ui", "panel.js")), {
        a: base64(`${signIn}.jpg`),
        b: base64(`${account}.jpg`),
      }),
    );

    // The virtual clock: the panel waits, the fixture answers, the person acts.
    const steps = [
      { budget: 400, hold: 0.6 },
      { budget: 900, hold: 0.6 },
      { budget: 1900, hold: 1.0 },
      { budget: 2600, hold: 0.8 },
      { budget: 3150, hold: 1.0 },
      { budget: 4100, hold: 0.8 },
      { budget: 5150, hold: 1.2 },
      { budget: 5800, hold: 1.6 },
    ];
    const frames = [];
    steps.forEach((step, index) => {
      const file = join(work, `frame-${String(index + 1).padStart(2, "0")}.png`);
      shot(chrome, panel, { width: WIDTH, height: 760, budget: step.budget }, file);
      frames.push({ file, hold: step.hold });
    });

    const list = join(work, "frames.txt");
    write(
      list,
      frames.map((frame) => `file '${frame.file}'\nduration ${frame.hold}`).join("\n") +
        `\nfile '${frames.at(-1)?.file}'\nduration 0.2\n`,
    );
    const palette = join(work, "palette.png");
    run("ffmpeg", [
      "-y",
      "-loglevel",
      "error",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      list,
      "-vf",
      "palettegen=stats_mode=diff",
      palette,
    ]);
    run("ffmpeg", [
      "-y",
      "-loglevel",
      "error",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      list,
      "-i",
      palette,
      "-lavfi",
      "paletteuse=dither=bayer:bayer_scale=3",
      "-loop",
      "0",
      join(assets, "demo.gif"),
    ]);

    const share = join(work, "social.html");
    write(share, socialPreview(read(join(assets, "logo.svg"))));
    shot(chrome, share, { width: 1280, height: 640 }, join(assets, "social-preview.png"));
    process.stdout.write(`wrote ${join(assets, "demo.gif")} and ${join(assets, "social-preview.png")}\n`);
  } finally {
    if (process.env.DEMO_KEEP === "1") process.stdout.write(`kept ${work}\n`);
    else rmSync(work, { recursive: true, force: true });
  }
}

main();
