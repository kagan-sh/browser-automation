<h3 align="center">
  <img src="docs/assets/logo.svg" width="80" alt="Browser Automation" /><br />
  Browser Automation
</h3>

<p align="center">Drive a real Chrome from kagan, and watch it live.</p>

<p align="center">
  <a href="#install">Install</a> · <a href="#usage">Guide</a> · <a href="https://kagan.sh">kagan.sh</a>
</p>

<p align="center">
  <img src="docs/assets/demo.gif" alt="Browser Automation in kagan" width="900" />
</p>

---

Browser Automation is a plugin for [kagan](https://kagan.sh). It gives an agent a local Chrome with named tabs that keep a login. The Browser tab in the right sidebar shows the page, and a click or a keystroke there reaches it. The built-in Browser tab is private and has a fixed set of steps. This plugin adds a persistent profile, page scripts, a headed mode, and JPEG captures.

## Install

Install kagan, Google Chrome, and Node.js 20 or later with npm.

```sh
kg plugin install git:https://github.com/kagan-sh/browser-automation@main
```

Approve the `node` program and the `process` and `threads` areas. Set **Chrome executable** in Settings when Chrome is not in its usual folder.

At the first open, the plugin installs `playwright-core` into its data folder. The install uses a lockfile that ships with the plugin. No package goes to the system.

## Usage

| Command | Result |
| --- | --- |
| `prepare` | Install the browser runtime |
| `open [--headed]` | Open a session for this thread |
| `list` | List the sessions of this thread |
| `run <id> --script <js>` | Run a script in the session |
| `pages <id>` | List the pages of the session |
| `screenshot <id> [--page main]` | Save a JPEG of a page |
| `preview <id>` | Describe the live frame |
| `stop <id>` | Stop the tab and keep the record |
| `close <id>` | Stop the tab and remove the captures |

```sh
kg browser-automation open --json
kg browser-automation run <id> --script 'const p = await browser.getPage("main"); await p.goto("https://example.com"); return await p.title()' --json
kg browser-automation screenshot <id> --json
kg browser-automation close <id> --json
```

Each script gets a `browser` object. Use `await browser.getPage("main")` for the first tab. Any other name is a named tab that stays between runs. Outside a thread, add `--thread <id>` to a session command.

| Page call | Result |
| --- | --- |
| `goto`, `title`, `url`, `content` | Read the page, or go to an address |
| `snapshot` | ARIA snapshot with refs such as `e12` |
| `click`, `fill`, `type`, `press` | Act on the page |
| `shot` | Save a JPEG in the session folder |
| `evaluate`, `locator`, `raw` | Full Playwright access |

Limits:

| Limit | Value |
| --- | --- |
| Session lifetime | 30 minutes after open |
| Idle session | Stops after 5 quiet minutes |
| Sessions per thread | 64 |
| Script length | 128,000 characters |
| Text result | 160,000 characters |
| Captures per run | 4 JPEG files, 500 KB in total |

Add `--json` for machine output. Add `--help` for the flags of a command. With `--json`, a failure prints `{"ok":false,"error":{code,message,hint}}` and exits with a non-zero code.

## For agents

The plugin gives seven tools: `browser_open`, `browser_run`, `browser_screenshot`, `browser_pages`, `browser_list`, `browser_stop`, and `browser_close`. It also gives the `browser-automation` skill.

Use these tools for a page that needs a login or many tabs. For one page with no login, use the built-in Browser tab (`kagan/browser`, or `kg browser`). It needs no install.

The plugin runs Chrome only on this computer. It cannot use a remote host or a cloud browser.

## Platforms

| Platform | State |
| --- | --- |
| macOS | Works |
| Windows | Tested by CI |
| Linux | Tested by CI. Headless Chrome needs no X11 window. |

Chrome runs with its sandbox. Some Linux systems have no namespaces for the sandbox. There, Chrome starts with `--no-sandbox`, and the Browser tab shows a warning. Read [Security](SECURITY.md) before you use the plugin on such a system.

Headed mode opens a real Chrome window. It needs a desktop session on the system.

The CI workflow runs the tests on macOS, Windows, and Linux. It also runs one real-Chrome test on each system.

## Docs

- [Design notes](DESIGN.md): the parts that differ from the built-in Browser tab
- [Security](SECURITY.md): powers, the Chrome sandbox, and the profile
- [Changelog](CHANGELOG.md)

## License

MIT. See [LICENSE](LICENSE).
