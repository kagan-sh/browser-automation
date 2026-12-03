# Design notes

This file records how the plugin works and why. The README is the guide for a
person. This file is for an engineer who reads the code.

## One Chrome, sessions are tabs

The plugin keeps one Chrome on one profile at
`<kagan data>/plugins/dev.kagan.browser-automation/data/profile`. A session is
a tab in that browser. A tab has a CDP target id, and the id stays the same
after navigation. The plugin writes the id in the session record, so every
later call finds the tab again.

A login therefore survives a close in two ways:

- A persistent cookie and `localStorage` always stay in the profile.
- A session-only cookie stays while Chrome runs. Chrome runs for ten minutes
  after the last session ends. A detached process stops it after that time.

## Processes

kagan gives a plugin no long-lived child. Every call is one short-lived node
process, `host.mjs`, and the plugin starts it with `process.run`:

```text
node host.mjs <command> [flags] --data <plugin data folder>
```

The plugin asks for a grant for `node` only. The plugin's own environment is
empty, and `process.run` gives the node program a short allowlist. It gives the
login-shell `PATH` on macOS and Linux, and kagan's own `PATH` on Windows, so
node and npm are found as in a terminal.

A script runs in its own process, `runner.mjs`, so a script that never returns
can be killed. The host stops the whole process group. On Windows the host
starts Chrome with `detached: true` and stops the tree with `taskkill /T`.

The panel input and the scripts share one lock for each session. A click waits
for no script: a busy session refuses the click at once.

## The runtime

The runtime is `playwright-core`. The plugin ships `runtime/package.json` and
`runtime/package-lock.json`. At the first open, the host copies both files into
the data folder and runs `npm ci --ignore-scripts`. Thus npm installs the exact
version and checks the integrity hash of the tarball. The plugin does not use a
global package, and a system Chrome is the only browser binary.

## Panel and host

`ui/index.html` is a web panel. It has no server and no powers. It sends JSON
to the plugin with `window.kagan.post`, and the plugin answers with
`kagan/panel`. The panel asks for one frame at a time and paints the JPEG. A
click, a wheel event or a keystroke becomes one input call to the same page.

The theme link comes after `panel.css` in the HTML, so the theme tokens win
over the fallback colors. A browser outside kagan keeps the fallbacks.

## Compared with the built-in Browser tab

| Item | Built-in Browser tab | This plugin |
| --- | --- | --- |
| Profile | Private. Gone when the page closes. | Persistent. A login stays. |
| Pages | One | Many named tabs |
| Steps | Fixed set. No `evaluate`. | Full Playwright API |
| Capture | None | JPEG from a script or a command |
| Window | In the sidebar | Headless, or a real window |
| Remote host | No | No |
| Install | None | Chrome, Node.js, and npm |

The Browser tab and this plugin use the same page host in kagan. A plugin with
the `browser` area can drive the tab. This plugin does not ask for that area,
because it needs tabs, a profile and arbitrary scripts, which the tab does not
give.

## Limits

| Limit | Value | Why |
| --- | --- | --- |
| Session lifetime | 30 minutes | A session is for one task. A stale tab must not hold Chrome. |
| Idle stop | 5 minutes | `run`, `pages` and `screenshot` count as use. Watching the panel does not. |
| Browser grace | 10 minutes | A quick reopen keeps a session-only cookie. |
| Sessions per thread | 64 | Bounds the number of tabs. |
| Script length | 128,000 characters | Bounds one job. |
| Text result | 160,000 characters | Bounds one reply. |
| Captures | 4 JPEG files, 500 KB | Bounds one reply with images. |
| Timeout | 1 to 120 seconds | Bounds one script. A timeout stops the session. |

## Not in this plugin

- A remote or enrolled host. kagan is single-machine, and the plugin API has no
  host transport.
- A cloud CDP endpoint. `powers.fetch` never reaches a WebSocket.
- A chat preview. kagan has no message directives. The right panel is the
  surface.

## The demo media

`docs/assets/demo.gif` is a recording of the real `ui/index.html` with fixture
data, not of a kagan window. `docs/demo/build.mjs` builds it with headless
Chrome and `ffmpeg`. Read `docs/demo/README.md`.
