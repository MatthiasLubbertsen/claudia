# Testing Claudia

## Unit tests

```sh
npm test                      # everything in test/unit
npm test -- tabs              # only files whose name contains "tabs"
CLAUDIA_MAINVIEW=/path/to/.vite/build/mainView.js npm test   # also check the real Claude preload
```

`scripts/test.mjs` bundles each `test/unit/*.test.ts` with esbuild. It swaps `electron` for
a stub, so plugin `main.ts` files can be imported, and then runs them with `node --test`.

## The harness (Linux, real Claude code)

`test/harness/` runs Claudia under Xvfb against the **real Windows Claude Desktop code**
(the `app.asar` from Claude's installer). It runs in Claude's "gateway" (third-party) mode,
with `mock-gateway.mjs` standing in for the model API on `127.0.0.1:8787`. That way the
whole UI, chats, MCP servers and plugins can be driven without a claude.ai login.

- `harness.sh steps.json [shots-dir]` starts a fresh profile and runs the steps.
  - `SEED=<dir>` copies a profile in first. `seed-3p` turns on gateway mode.
  - `KEEP_HOME=1` keeps the last profile.
- `hook.cjs` is loaded through `CLAUDIA_TEST_HOOK` and runs the steps. Step types:
  - `wait`, `waitFor`, `waitText`
  - `click`, `type`, `key`
  - `eval` (in the page), `mainEval` (in the main process), `rpc` (a plugin's main.ts call)
  - `plugin` (change a setting), `mode` (light/dark)
  - `shot` (screenshot), `settings`, `spawn` (a second instance, like a `claude://` link)
  - `quit`
- `mcp-echo.mjs` is a tiny stdio MCP server. `seed-mcp` registers it, to check that local
  MCP servers still start and show up in Claude.
- `steps/` holds the step files used so far. Each one checks one plugin or flow (tabs,
  autosend, rowmenu, streamer, slim, noupsell, oneko, mcp...).
  - `steps-pane.json`, `steps-pane-open.json`, `steps-claudia-tabs.json`: the three Claudia tabs in Claude's Settings dialog.
  - `steps-code-selection.json`: starts a real Claude Code session (the mock gateway answers) and
    selects the reply, to check the theme's selection color in the Code view. It stubs the folder
    picker (`dialog.showOpenDialog`) in the main process.
  - `steps-sidebar-more.json`: the Chat sidebar's More menu and Edit sidebar dialog. `steps-tidy.json`: the account menu and its moved entries.
  - `steps-user-plugins.json` with `SEED=seed-user-plugins` (gateway mode plus a working and a broken user plugin): the Your plugins tab, turning a user plugin on and off.
  - `steps-kit.json`: dumps what `readKit()` reads from Claude's Settings, to refresh
    `src/renderer/kit.snapshot.json` after a Claude update (merge the Desktop app and Appearance dumps).

## Updater

`mock-github.mjs` is a fake GitHub that serves real commits out of a git repository (only
the endpoints the updater uses). Start it on a scratch clone with a few test commits on
branches (a newer build, one whose `app/main.js` doesn't parse, one that exits at start),
point Claudia at it, and drive the Updates page with `steps-upd1` to `steps-upd5`:

```
node mock-github.mjs <scratch-clone> config.json 8899 &
export CLAUDIA_UPDATE_API=http://127.0.0.1:8899 CLAUDIA_UPDATE_RAW=http://127.0.0.1:8899/raw
SEED=seed-3p ./harness.sh steps/steps-upd1.json      # switch to main, download
KEEP_HOME=1 ./harness.sh steps/steps-upd2.json       # runs the download; switch to a PR
```

`KEEP_HOME=1` keeps `home/` (and `home/versions/`) between runs, so restarts, the
three-strikes rollback and Back to stable can be checked one start at a time. The test
builds have to contain the updater (so `claudiaUpdater` in their `app/package.json`).

`setup.sh` fetches Claude and builds the Linux Electron; see [docs/RUNNING_CLAUDE.md](../docs/RUNNING_CLAUDE.md) for the full guide.

## Installer

`test/install-dryrun.ps1` runs `install.ps1` under PowerShell 7 on any OS. It does the real
download, checksum, staging, update-over-install and repair. Registry, shortcuts and the
icon are stubbed. Point `LOCALAPPDATA`, `APPDATA`, `USERPROFILE` and `SystemRoot` at
scratch folders and `CLAUDIA_CLAUDE_RESOURCES` at an extracted Claude first.
