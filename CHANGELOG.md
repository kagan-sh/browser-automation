# Changelog

## 0.3.0

- The plugin runs the host with `node` and no other program. The plugin's own
  environment is empty, and the node program gets a short allowlist.
- Chrome keeps its sandbox. On a Linux system without namespaces, the plugin
  starts Chrome with `--no-sandbox` and shows a warning in the Browser tab.
- The Chrome debugger accepts no page origin.
- Windows: the host runs on argv, Chrome is stopped with `taskkill`, and the
  runtime install uses `cmd.exe` for npm.
- The runtime install uses a lockfile with an integrity hash.
- The Browser tab follows the kagan theme.
- New CI workflow for macOS, Windows, and Linux.

## 0.2.0

- One Chrome with one profile. Sessions are tabs, and a login survives a close.
- The Browser tab in the right sidebar shows the page and forwards input.
- Commands, agent tools, and the `browser-automation` skill.
