# Security

## Powers

| Power | Why |
| --- | --- |
| `run`: `node` | Start `host.mjs`, one process for each call |
| `areas`: `process`, `threads` | Run the host; close sessions of an archived thread |

The plugin inherits no environment. `process.run` gives only the login-shell
`PATH` and a short list of variables.

The install card says "runs node". The plugin cannot run `bash`, `gh`, `git`,
or any other program.

## Chrome

- Chrome uses a port on `127.0.0.1` only. The host reads the port from
  `DevToolsActivePort`.
- Chrome starts without `--remote-allow-origins`. Thus a WebSocket from a page
  cannot attach to the debugger. The local node client sends no origin.
- The profile at `<kagan data>/plugins/dev.kagan.browser-automation/data/profile`
  keeps cookies, history and logins. Delete that folder to remove the data.
- A script has full access to the pages it opens. A script is code that the
  person runs. Read a script before you run it.
- The agent can open any address that the network of this computer allows.
  The plugin does not filter addresses.

## Sandbox

Chrome runs with its sandbox on macOS and Windows. On Linux, Chrome needs
namespaces for the sandbox. If the system has no namespaces, the host starts
Chrome again with `--no-sandbox`. In that case:

- a renderer escape is not contained;
- the Browser tab shows a warning;
- the open result has `sandboxed: false`.

Start kagan on a system with namespaces to keep the sandbox.

## Report a vulnerability

Use GitHub Security Advisories for this repository.
